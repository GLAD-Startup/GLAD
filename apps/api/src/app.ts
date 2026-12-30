import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import { z } from 'zod';
import { pool } from './db/pool.js';
import {
  getGithubConfig,
  getGithubRepoDetails,
  listCachedGithubRepos,
  syncGithubOrgRepos,
} from './github.js';
import {
  buildZohoOAuthAuthorizeUrl,
  completeZohoOAuthCallback,
  getZohoMailStatus,
  getZohoMessageDetail,
  listZohoMessages,
  replyZohoMessage,
  sendZohoMessage,
  STUDIO_MAILBOXES,
} from './zohoMail.js';
import {
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from './auth.js';

declare module 'fastify' {
  interface FastifyRequest {
    session?: SessionPayload;
  }
}

function extractSession(req: FastifyRequest): SessionPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const session = verifySessionToken(authHeader.slice(7).trim());
  if (!session || session.role !== 'founder') return null;
  return session;
}

const getOAuthStateSecret = (): string =>
  `${process.env.APP_AUTH_SECRET ?? 'glad-studio-local-dev-secret-change-in-prod'}:zoho-oauth`;

function signZohoOAuthState(userId: string, ttlSeconds = 60 * 30): string {
  const payload = Buffer.from(
    JSON.stringify({
      purpose: 'zoho_oauth',
      userId,
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyZohoOAuthState(state: string): boolean {
  const parts = state.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      purpose?: string;
      exp?: number;
    };
    return (
      parsed.purpose === 'zoho_oauth' &&
      Boolean(parsed.exp) &&
      (parsed.exp as number) >= Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: false,
    keepAliveTimeout: 65_000,
    requestTimeout: 30_000,
  });

  app.register(cors, { origin: true });

  app.get('/health', async () => {
    const res = await pool.query('SELECT 1 AS ok');
    return { status: 'ok', db: res.rows[0]?.ok === 1 };
  });

  // List available founder accounts & sign in by email
  app.get('/api/auth/accounts', async () => {
    const res = await pool.query(
      `SELECT id, email, name, role, title, org_name FROM users WHERE role = 'founder' ORDER BY name ASC`
    );
    return { accounts: res.rows };
  });

  app.post('/api/auth/session', async (req, reply) => {
    const body = z
      .object({
        email: z.string().email(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Valid email is required' });
    }

    const res = await pool.query(
      `SELECT id, email, name, role, title, org_name FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [body.data.email]
    );

    if (res.rowCount === 0) {
      return reply.status(404).send({ error: 'Founder account not found' });
    }

    const user = res.rows[0];
    if (user.role !== 'founder') {
      return reply
        .status(403)
        .send({ error: 'Founder access only. Client login is disabled.' });
    }

    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      orgName: user.org_name,
    });

    return { token, user };
  });

  app.get('/api/auth/me', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    return { user: session };
  });

  let leadsSchemaPromise: Promise<void> | null = null;
  const ensureLeadsSchema = async (): Promise<void> => {
    if (!leadsSchemaPromise) {
      leadsSchemaPromise = pool
        .query(`ALTER TABLE leads ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT ''`)
        .then(() => undefined)
        .catch((err) => {
          leadsSchemaPromise = null;
          throw err;
        });
    }
    return leadsSchemaPromise;
  };

  // Cockpit Dashboard Summary (founder only)
  app.get('/api/dashboard', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    await ensureLeadsSchema();

    const [
      projCount,
      newLeadsCount,
      openFeedbackCount,
      openTasksCount,
      todayStandupsCount,
      reposCount,
      urgentLeads,
      updates,
      recentDaily,
      recentTasks,
    ] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS cnt FROM projects`),
      pool.query(`SELECT COUNT(*)::int AS cnt FROM leads WHERE status = 'new'`),
      pool.query(`SELECT COUNT(*)::int AS cnt FROM feedback_items WHERE status <> 'resolved'`),
      pool.query(`SELECT COUNT(*)::int AS cnt FROM tasks WHERE status <> 'done'`),
      pool.query(`SELECT COUNT(*)::int AS cnt FROM daily_updates WHERE update_date = CURRENT_DATE`),
      pool.query(`SELECT COUNT(*)::int AS cnt FROM github_repos`),
      pool.query(
        `SELECT id, name, email, company, budget_range, desired_timeline, source, status, assigned_partner, logo_url, sla_deadline_at, created_at
         FROM leads
         WHERE status IN ('new', 'contacted')
         ORDER BY sla_deadline_at ASC
         LIMIT 4`
      ),
      pool.query(
        `SELECT u.id, u.project_id, p.name AS project_name, u.author_name, u.author_role, u.summary, u.created_at
         FROM partner_updates u
         JOIN projects p ON p.id = u.project_id
         ORDER BY u.created_at DESC
         LIMIT 4`
      ),
      pool.query(
        `SELECT d.*, p.name AS project_name
         FROM daily_updates d
         LEFT JOIN projects p ON p.id = d.project_id
         ORDER BY d.update_date DESC, d.created_at DESC
         LIMIT 3`
      ),
      pool.query(
        `SELECT t.*, p.name AS project_name
         FROM tasks t
         LEFT JOIN projects p ON p.id = t.project_id
         ORDER BY
           CASE WHEN t.status = 'done' THEN 1 ELSE 0 END,
           CASE t.priority
             WHEN 'urgent' THEN 0
             WHEN 'high' THEN 1
             WHEN 'medium' THEN 2
             ELSE 3
           END,
           t.created_at DESC
         LIMIT 5`
      ),
    ]);

    return {
      role: 'founder',
      metrics: {
        activeProjects: projCount.rows[0].cnt,
        newLeads: newLeadsCount.rows[0].cnt,
        openFeedback: openFeedbackCount.rows[0].cnt,
        openTasks: openTasksCount.rows[0].cnt,
        todayStandups: todayStandupsCount.rows[0].cnt,
        syncedRepos: reposCount.rows[0].cnt,
      },
      urgentLeads: urgentLeads.rows,
      recentUpdates: updates.rows,
      recentDailyUpdates: recentDaily.rows,
      recentTasks: recentTasks.rows,
    };
  });

  // Projects list (scoped by role)
  app.get('/api/projects', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const res =
      session.role === 'founder'
        ? await pool.query(
            `SELECT p.*,
              (SELECT COUNT(*)::int FROM milestones m WHERE m.project_id = p.id AND m.status = 'approved') AS approved_gates,
              (SELECT COUNT(*)::int FROM milestones m WHERE m.project_id = p.id) AS total_gates,
              (SELECT COUNT(*)::int FROM feedback_items f WHERE f.project_id = p.id AND f.status <> 'resolved') AS open_feedback
             FROM projects p
             ORDER BY p.created_at DESC`
          )
        : await pool.query(
            `SELECT p.*,
              (SELECT COUNT(*)::int FROM milestones m WHERE m.project_id = p.id AND m.status = 'approved') AS approved_gates,
              (SELECT COUNT(*)::int FROM milestones m WHERE m.project_id = p.id) AS total_gates,
              (SELECT COUNT(*)::int FROM feedback_items f WHERE f.project_id = p.id AND f.status <> 'resolved') AS open_feedback
             FROM projects p
             WHERE LOWER(p.client_email) = LOWER($1)
             ORDER BY p.created_at DESC`,
            [session.email]
          );

    return { projects: res.rows };
  });

  // Project Detail (milestones + feedback + IP vault + partner updates)
  app.get('/api/projects/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const { id } = req.params as { id: string };
    const projRes = await pool.query(
      `SELECT * FROM projects WHERE id::text = $1 OR slug = $1 LIMIT 1`,
      [id]
    );
    if (projRes.rowCount === 0) {
      return reply.status(404).send({ error: 'Project not found' });
    }
    const project = projRes.rows[0];
    if (
      session.role !== 'founder' &&
      project.client_email.toLowerCase() !== session.email.toLowerCase()
    ) {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const [milestones, feedback, vault, updates, tasks, dailyUpdates, linkedRepo] =
      await Promise.all([
        pool.query(
          `SELECT * FROM milestones WHERE project_id = $1 ORDER BY gate_order ASC`,
          [project.id]
        ),
        pool.query(
          `SELECT * FROM feedback_items WHERE project_id = $1 ORDER BY CASE WHEN status = 'open' THEN 0 WHEN status = 'in_progress' THEN 1 ELSE 2 END, created_at DESC`,
          [project.id]
        ),
        pool.query(
          `SELECT * FROM vault_items WHERE project_id = $1 ORDER BY label ASC`,
          [project.id]
        ),
        pool.query(
          `SELECT * FROM partner_updates WHERE project_id = $1 ORDER BY created_at DESC`,
          [project.id]
        ),
        pool.query(
          session.role === 'founder'
            ? `SELECT * FROM tasks WHERE project_id = $1 ORDER BY CASE WHEN status = 'done' THEN 1 ELSE 0 END, created_at DESC`
            : `SELECT * FROM tasks WHERE project_id = $1 AND client_visible = TRUE ORDER BY CASE WHEN status = 'done' THEN 1 ELSE 0 END, created_at DESC`,
          [project.id]
        ),
        pool.query(
          session.role === 'founder'
            ? `SELECT * FROM daily_updates WHERE project_id = $1 ORDER BY update_date DESC, created_at DESC`
            : `SELECT * FROM daily_updates WHERE project_id = $1 AND client_visible = TRUE ORDER BY update_date DESC, created_at DESC`,
          [project.id]
        ),
        session.role === 'founder'
          ? pool.query(
              `SELECT * FROM github_repos WHERE linked_project_id = $1 OR full_name = $2 LIMIT 1`,
              [project.id, project.github_repo_full_name ?? '']
            )
          : Promise.resolve({ rows: [] }),
      ]);

    return {
      project,
      milestones: milestones.rows,
      feedback: feedback.rows,
      vault: vault.rows,
      updates: updates.rows,
      tasks: tasks.rows,
      dailyUpdates: dailyUpdates.rows,
      linkedRepo: linkedRepo.rows[0] ?? null,
    };
  });

  // Create or update a project (founder only)
  app.post('/api/projects', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const body = z
      .object({
        name: z.string().min(2).max(120),
        clientOrg: z.string().min(2).max(120),
        clientEmail: z.string().email(),
        tier: z.enum(['MVP Sprint', 'Dedicated Build', 'Full Lifecycle']).default('Dedicated Build'),
        status: z.enum(['scoping', 'prototype', 'staging', 'launched']).default('scoping'),
        currentWeek: z.string().max(40).default('Week 01'),
        leadPartnerName: z.string().max(100).default(session.name),
        summary: z.string().max(1000).default(''),
        repoUrl: z.string().max(500).optional(),
        stagingUrl: z.string().max(500).optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid project payload' });
    }

    const baseSlug = body.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const slug = `${baseSlug || 'project'}-${Date.now().toString(36).slice(-4)}`;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const projRes = await client.query(
        `INSERT INTO projects (slug, name, client_org, client_email, tier, status, current_week, staging_url, repo_url, lead_partner_name, summary)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          slug,
          body.data.name.trim(),
          body.data.clientOrg.trim(),
          body.data.clientEmail.trim().toLowerCase(),
          body.data.tier,
          body.data.status,
          body.data.currentWeek.trim(),
          body.data.stagingUrl?.trim() || null,
          body.data.repoUrl?.trim() || null,
          body.data.leadPartnerName.trim(),
          body.data.summary.trim(),
        ]
      );
      const project = projRes.rows[0];

      const defaultGates = [
        [1, 'Week 01', 'Product Scope & Technical Blueprint', 'Signed written brief and PostgreSQL schema.'],
        [2, 'Week 02', 'Interactive Clickable Prototype', 'Full mobile & web UI flow sign-off.'],
        [3, 'Week 03+', 'Live Working Staging Build', 'Multi-role APIs & live staging preview.'],
        [4, 'Launch + 30d', '100% IP Transfer & 30-Day Warranty', 'GitHub ownership, cloud handover, and 30-day warranty.'],
      ] as const;

      for (const [order, phase, title, desc] of defaultGates) {
        await client.query(
          `INSERT INTO milestones (project_id, gate_order, phase_label, title, description)
           VALUES ($1, $2, $3, $4, $5)`,
          [project.id, order, phase, title, desc]
        );
      }

      const defaultVault = [
        ['GitHub Repository Ownership & Branch Protections', 'repo', body.data.repoUrl?.trim() || null],
        ['PostgreSQL / Cloud Credentials Under Client Org', 'cloud', null],
        ['Architecture Diagrams & API Runbook', 'docs', null],
        ['30-Day Post-Launch SOW Bug Warranty Active', 'warranty', null],
      ] as const;

      for (const [label, category, url] of defaultVault) {
        await client.query(
          `INSERT INTO vault_items (project_id, label, category, value_url)
           VALUES ($1, $2, $3, $4)`,
          [project.id, label, category, url]
        );
      }

      await client.query('COMMIT');
      return reply.status(201).send({ project });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  const isProjectLead = (
    leadPartnerName: string | null | undefined,
    sessionName: string
  ): boolean => {
    const lead = (leadPartnerName ?? '').trim().toLowerCase();
    if (!lead) return true;
    return lead === sessionName.trim().toLowerCase();
  };

  app.patch('/api/projects/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const body = z
      .object({
        name: z.string().min(2).max(120).optional(),
        clientOrg: z.string().min(2).max(120).optional(),
        clientEmail: z.string().email().optional(),
        tier: z.enum(['MVP Sprint', 'Dedicated Build', 'Full Lifecycle']).optional(),
        status: z.enum(['scoping', 'prototype', 'staging', 'launched']).optional(),
        currentWeek: z.string().max(40).optional(),
        leadPartnerName: z.string().max(100).optional(),
        stagingUrl: z.string().max(500).nullable().optional(),
        prototypeUrl: z.string().max(500).nullable().optional(),
        repoUrl: z.string().max(500).nullable().optional(),
        summary: z.string().max(1000).optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid project update payload' });
    }

    const existing = await pool.query(`SELECT * FROM projects WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Project not found' });
    }
    const row = existing.rows[0];
    if (!isProjectLead(row.lead_partner_name as string | undefined, session.name)) {
      return reply
        .status(403)
        .send({ error: 'Only the build lead can edit or update this build' });
    }

    const upd = await pool.query(
      `UPDATE projects
       SET name = $1,
           client_org = $2,
           client_email = $3,
           tier = $4,
           status = $5,
           current_week = $6,
           lead_partner_name = $7,
           staging_url = $8,
           prototype_url = $9,
           repo_url = $10,
           summary = $11
       WHERE id = $12
       RETURNING *`,
      [
        body.data.name?.trim() ?? row.name,
        body.data.clientOrg?.trim() ?? row.client_org,
        body.data.clientEmail?.trim().toLowerCase() ?? row.client_email,
        body.data.tier ?? row.tier,
        body.data.status ?? row.status,
        body.data.currentWeek?.trim() ?? row.current_week,
        body.data.leadPartnerName?.trim() || row.lead_partner_name,
        body.data.stagingUrl !== undefined ? body.data.stagingUrl : row.staging_url,
        body.data.prototypeUrl !== undefined ? body.data.prototypeUrl : row.prototype_url,
        body.data.repoUrl !== undefined ? body.data.repoUrl : row.repo_url,
        body.data.summary !== undefined ? body.data.summary.trim() : row.summary,
        id,
      ]
    );
    return { project: upd.rows[0] };
  });

  app.delete('/api/projects/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const existing = await pool.query(
      `SELECT id, lead_partner_name FROM projects WHERE id = $1`,
      [id]
    );
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Project not found' });
    }
    if (!isProjectLead(existing.rows[0].lead_partner_name as string | undefined, session.name)) {
      return reply
        .status(403)
        .send({ error: 'Only the build lead can delete this build' });
    }

    await pool.query(`DELETE FROM projects WHERE id = $1`, [id]);
    return { deleted: true, id };
  });

  // Approve or move milestone status
  app.patch('/api/milestones/:id/status', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const { id } = req.params as { id: string };
    const body = z
      .object({
        status: z.enum(['pending', 'in_review', 'approved']),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid status' });
    }

    const mRes = await pool.query(
      `SELECT m.*, p.client_email, p.lead_partner_name FROM milestones m JOIN projects p ON p.id = m.project_id WHERE m.id = $1`,
      [id]
    );
    if (mRes.rowCount === 0) {
      return reply.status(404).send({ error: 'Milestone not found' });
    }
    const existing = mRes.rows[0];
    if (
      session.role === 'founder' &&
      !isProjectLead(existing.lead_partner_name as string | undefined, session.name)
    ) {
      return reply
        .status(403)
        .send({ error: 'Only the build lead can update milestone gates' });
    }
    if (
      session.role !== 'founder' &&
      existing.client_email.toLowerCase() !== session.email.toLowerCase()
    ) {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const nextStatus = body.data.status;
    const updRes = await pool.query(
      `UPDATE milestones
       SET status = $1,
           approved_by_name = CASE WHEN $1 = 'approved' THEN $2 ELSE NULL END,
           approved_at = CASE WHEN $1 = 'approved' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [nextStatus, session.name, id]
    );

    return { milestone: updRes.rows[0] };
  });

  // Post a partner sprint/staging update (founder only)
  app.post('/api/projects/:id/updates', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Only founders can post updates' });
    }

    const { id } = req.params as { id: string };
    const body = z
      .object({
        summary: z.string().min(4).max(800),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Update summary is required' });
    }

    const projCheck = await pool.query(
      `SELECT lead_partner_name FROM projects WHERE id = $1`,
      [id]
    );
    if (projCheck.rowCount === 0) {
      return reply.status(404).send({ error: 'Project not found' });
    }
    if (!isProjectLead(projCheck.rows[0].lead_partner_name as string | undefined, session.name)) {
      return reply
        .status(403)
        .send({ error: 'Only the build lead can publish build updates' });
    }

    const uRes = await pool.query(
      `SELECT title FROM users WHERE id = $1`,
      [session.userId]
    );
    const authorRole = uRes.rows[0]?.title || 'Partner';

    const ins = await pool.query(
      `INSERT INTO partner_updates (project_id, author_name, author_role, summary)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, session.name, authorRole, body.data.summary.trim()]
    );

    return reply.status(201).send({ update: ins.rows[0] });
  });

  // Submit feedback / QA item on a project
  app.post('/api/projects/:id/feedback', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const { id } = req.params as { id: string };
    const body = z
      .object({
        kind: z.enum(['bug', 'change', 'question']).default('bug'),
        screenRef: z.string().max(120).default('General'),
        title: z.string().min(3).max(160),
        notes: z.string().max(1200).default(''),
        screenshotUrl: z.string().max(1000).optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Feedback title is required' });
    }

    const projRes = await pool.query(
      `SELECT id, client_email, lead_partner_name FROM projects WHERE id = $1`,
      [id]
    );
    if (projRes.rowCount === 0) {
      return reply.status(404).send({ error: 'Project not found' });
    }
    if (
      session.role === 'founder' &&
      !isProjectLead(projRes.rows[0].lead_partner_name as string | undefined, session.name)
    ) {
      return reply
        .status(403)
        .send({ error: 'Only the build lead can log feedback on this build' });
    }
    if (
      session.role !== 'founder' &&
      projRes.rows[0].client_email.toLowerCase() !== session.email.toLowerCase()
    ) {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const ins = await pool.query(
      `INSERT INTO feedback_items (project_id, author_id, author_name, kind, screen_ref, title, notes, screenshot_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        id,
        session.userId,
        session.name,
        body.data.kind,
        body.data.screenRef.trim() || 'General',
        body.data.title.trim(),
        body.data.notes.trim(),
        body.data.screenshotUrl ?? null,
      ]
    );

    return reply.status(201).send({ feedback: ins.rows[0] });
  });

  app.patch('/api/feedback/:id/status', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const { id } = req.params as { id: string };
    const body = z
      .object({
        status: z.enum(['open', 'in_progress', 'resolved']),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid feedback status' });
    }

    const existing = await pool.query(
      `SELECT f.id, p.client_email, p.lead_partner_name FROM feedback_items f JOIN projects p ON p.id = f.project_id WHERE f.id = $1`,
      [id]
    );
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Feedback not found' });
    }
    if (
      session.role === 'founder' &&
      !isProjectLead(existing.rows[0].lead_partner_name as string | undefined, session.name)
    ) {
      return reply
        .status(403)
        .send({ error: 'Only the build lead can update feedback status' });
    }
    if (
      session.role !== 'founder' &&
      existing.rows[0].client_email.toLowerCase() !== session.email.toLowerCase()
    ) {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const upd = await pool.query(
      `UPDATE feedback_items SET status = $1 WHERE id = $2 RETURNING *`,
      [body.data.status, id]
    );
    return { feedback: upd.rows[0] };
  });

  // Toggle Handover / IP Vault checklist item (founder only)
  app.patch('/api/vault/:id/toggle', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Only founders update handover status' });
    }

    const { id } = req.params as { id: string };
    const existing = await pool.query(
      `SELECT v.id, p.lead_partner_name FROM vault_items v JOIN projects p ON p.id = v.project_id WHERE v.id = $1`,
      [id]
    );
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Vault item not found' });
    }
    if (!isProjectLead(existing.rows[0].lead_partner_name as string | undefined, session.name)) {
      return reply
        .status(403)
        .send({ error: 'Only the build lead can update handover items' });
    }

    const upd = await pool.query(
      `UPDATE vault_items SET completed = NOT completed, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );
    return { vaultItem: upd.rows[0] };
  });

  // Leads — Founder list + open POST ingest (used by website /contact, Cal webhooks, and mobile client scope requests)
  app.get('/api/leads', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    await ensureLeadsSchema();
    const res = await pool.query(
      `SELECT * FROM leads ORDER BY CASE WHEN status = 'new' THEN 0 WHEN status = 'contacted' THEN 1 WHEN status = 'scoped' THEN 2 WHEN status = 'won' THEN 3 ELSE 4 END, created_at DESC`
    );
    return { leads: res.rows };
  });

  const isLeadOwner = (assignedPartner: string | null | undefined, sessionName: string) => {
    const owner = (assignedPartner ?? '').trim().toLowerCase();
    if (!owner || owner === 'unassigned') return true;
    return owner === sessionName.trim().toLowerCase();
  };

  app.post('/api/leads', async (req, reply) => {
    const session = extractSession(req);
    const body = z
      .object({
        name: z.string().min(2).max(120),
        email: z.string().email(),
        company: z.string().max(120).default(''),
        budgetRange: z.string().max(60).default('Not sure yet'),
        desiredTimeline: z.string().max(80).default('Flexible'),
        projectDescription: z.string().min(4).max(2000),
        source: z
          .enum(['website_contact', 'cal_booking', 'mobile_app', 'manual'])
          .default('mobile_app'),
        assignedPartner: z.string().max(100).optional(),
        logoUrl: z.string().max(500).default(''),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid lead payload' });
    }

    await ensureLeadsSchema();
    const defaultOwner =
      body.data.assignedPartner?.trim() ||
      (session?.role === 'founder' ? session.name : 'Unassigned');

    const ins = await pool.query(
      `INSERT INTO leads (name, email, company, budget_range, desired_timeline, project_description, source, assigned_partner, logo_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        body.data.name.trim(),
        body.data.email.trim(),
        body.data.company.trim(),
        body.data.budgetRange.trim(),
        body.data.desiredTimeline.trim(),
        body.data.projectDescription.trim(),
        body.data.source,
        defaultOwner,
        body.data.logoUrl.trim(),
      ]
    );

    return reply.status(201).send({ lead: ins.rows[0] });
  });

  app.patch('/api/leads/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const body = z
      .object({
        name: z.string().min(2).max(120).optional(),
        email: z.string().email().optional(),
        company: z.string().max(120).optional(),
        budgetRange: z.string().max(60).optional(),
        desiredTimeline: z.string().max(80).optional(),
        projectDescription: z.string().min(4).max(2000).optional(),
        status: z.enum(['new', 'contacted', 'scoped', 'won', 'archived']).optional(),
        assignedPartner: z.string().max(100).optional(),
        scopeNotes: z.string().max(2000).optional(),
        logoUrl: z.string().max(500).optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid update payload' });
    }

    await ensureLeadsSchema();
    const existing = await pool.query(`SELECT * FROM leads WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Lead not found' });
    }
    const row = existing.rows[0];
    if (!isLeadOwner(row.assigned_partner as string | undefined, session.name)) {
      return reply
        .status(403)
        .send({ error: 'Only the lead owner can edit or update this lead' });
    }

    const upd = await pool.query(
      `UPDATE leads
       SET name = $1,
           email = $2,
           company = $3,
           budget_range = $4,
           desired_timeline = $5,
           project_description = $6,
           status = $7,
           assigned_partner = $8,
           scope_notes = $9,
           logo_url = $10
       WHERE id = $11
       RETURNING *`,
      [
        body.data.name?.trim() ?? row.name,
        body.data.email?.trim() ?? row.email,
        body.data.company !== undefined ? body.data.company.trim() : row.company,
        body.data.budgetRange?.trim() ?? row.budget_range,
        body.data.desiredTimeline?.trim() ?? row.desired_timeline,
        body.data.projectDescription?.trim() ?? row.project_description,
        body.data.status ?? row.status,
        body.data.assignedPartner !== undefined
          ? body.data.assignedPartner.trim() || 'Unassigned'
          : row.assigned_partner,
        body.data.scopeNotes !== undefined ? body.data.scopeNotes.trim() : row.scope_notes,
        body.data.logoUrl !== undefined ? body.data.logoUrl.trim() : (row.logo_url ?? ''),
        id,
      ]
    );

    return { lead: upd.rows[0] };
  });

  app.delete('/api/leads/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const existing = await pool.query(`SELECT id, assigned_partner FROM leads WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Lead not found' });
    }
    const assignedPartner = existing.rows[0].assigned_partner as string | undefined;
    if (!isLeadOwner(assignedPartner, session.name)) {
      return reply
        .status(403)
        .send({ error: 'Only the lead owner can delete this lead' });
    }

    await pool.query(`DELETE FROM leads WHERE id = $1`, [id]);
    return { deleted: true, id };
  });

  // Product Pulses (GLAD HMS & SettleDesk)
  app.get('/api/products/pulse', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const res = await pool.query(
      `SELECT * FROM product_pulses ORDER BY name ASC`
    );
    return { pulses: res.rows };
  });

  app.post('/api/products/:slug/ping', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const { slug } = req.params as { slug: string };
    const upd = await pool.query(
      `UPDATE product_pulses SET checked_at = NOW() WHERE slug = $1 RETURNING *`,
      [slug]
    );
    if (upd.rowCount === 0) {
      return reply.status(404).send({ error: 'Product not found' });
    }
    return { pulse: upd.rows[0] };
  });

  // People Management (Founders & Clients)
  app.get('/api/users', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const querySql =
      session.role === 'founder'
        ? `SELECT u.*,
            (SELECT COUNT(*)::int FROM tasks t WHERE t.assignee_id = u.id AND t.status <> 'done') AS open_tasks,
            (SELECT COUNT(*)::int FROM projects p WHERE LOWER(p.client_email) = LOWER(u.email) OR p.lead_partner_name = u.name) AS project_count
           FROM users u
           ORDER BY CASE WHEN u.role = 'founder' THEN 0 ELSE 1 END, u.name ASC`
        : `SELECT u.id, u.email, u.name, u.role, u.title, u.org_name, u.status, u.focus_area, u.created_at,
            0 AS open_tasks, 0 AS project_count
           FROM users u
           WHERE u.role = 'founder' OR LOWER(u.email) = LOWER($1)
           ORDER BY CASE WHEN u.role = 'founder' THEN 0 ELSE 1 END, u.name ASC`;

    const res =
      session.role === 'founder'
        ? await pool.query(querySql)
        : await pool.query(querySql, [session.email]);

    return { users: res.rows };
  });

  app.post('/api/users', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const body = z
      .object({
        email: z.string().email(),
        name: z.string().min(2).max(120),
        role: z.enum(['founder', 'client']),
        title: z.string().max(120).default(''),
        orgName: z.string().max(120).default('GLAD Studio'),
        status: z.enum(['active', 'busy', 'away', 'inactive']).default('active'),
        focusArea: z.string().max(240).default(''),
        phone: z.string().max(40).default(''),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid user payload' });
    }

    const existing = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [body.data.email]
    );
    if ((existing.rowCount ?? 0) > 0) {
      return reply.status(409).send({ error: 'A user with this email already exists' });
    }

    const ins = await pool.query(
      `INSERT INTO users (email, name, role, title, org_name, status, focus_area, phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        body.data.email.trim().toLowerCase(),
        body.data.name.trim(),
        body.data.role,
        body.data.title.trim(),
        body.data.orgName.trim(),
        body.data.status,
        body.data.focusArea.trim(),
        body.data.phone.trim(),
      ]
    );
    return reply.status(201).send({ user: ins.rows[0] });
  });

  app.patch('/api/users/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const { id } = req.params as { id: string };
    if (session.role !== 'founder' && session.userId !== id) {
      return reply.status(403).send({ error: 'Forbidden' });
    }

    const body = z
      .object({
        name: z.string().min(2).max(120).optional(),
        title: z.string().max(120).optional(),
        orgName: z.string().max(120).optional(),
        status: z.enum(['active', 'busy', 'away', 'inactive']).optional(),
        focusArea: z.string().max(240).optional(),
        phone: z.string().max(40).optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid user update payload' });
    }

    const existing = await pool.query(`SELECT * FROM users WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'User not found' });
    }
    const row = existing.rows[0];

    const upd = await pool.query(
      `UPDATE users
       SET name = $1,
           title = $2,
           org_name = $3,
           status = $4,
           focus_area = $5,
           phone = $6
       WHERE id = $7
       RETURNING *`,
      [
        session.role === 'founder' ? (body.data.name ?? row.name) : row.name,
        session.role === 'founder' ? (body.data.title ?? row.title) : row.title,
        session.role === 'founder' ? (body.data.orgName ?? row.org_name) : row.org_name,
        body.data.status ?? row.status,
        body.data.focusArea ?? row.focus_area,
        body.data.phone ?? row.phone,
        id,
      ]
    );
    return { user: upd.rows[0] };
  });

  // Tasks Management
  app.get('/api/tasks', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const { status, projectId, assigneeId } = (req.query ?? {}) as {
      status?: string;
      projectId?: string;
      assigneeId?: string;
    };

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (session.role !== 'founder') {
      params.push(session.email);
      conditions.push(
        `t.client_visible = TRUE AND EXISTS (SELECT 1 FROM projects cp WHERE cp.id = t.project_id AND LOWER(cp.client_email) = LOWER($${params.length}))`
      );
    }
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`t.status = $${params.length}`);
    }
    if (projectId) {
      params.push(projectId);
      conditions.push(`t.project_id = $${params.length}::uuid`);
    }
    if (assigneeId) {
      params.push(assigneeId);
      conditions.push(`t.assignee_id = $${params.length}::uuid`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await pool.query(
      `SELECT t.*, p.name AS project_name
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       ${where}
       ORDER BY CASE WHEN t.status = 'done' THEN 1 ELSE 0 END,
                CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
                t.created_at DESC`,
      params
    );
    return { tasks: res.rows };
  });

  app.post('/api/tasks', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const body = z
      .object({
        projectId: z.string().uuid().nullable().optional(),
        title: z.string().min(2).max(180),
        description: z.string().max(1200).default(''),
        status: z.enum(['todo', 'in_progress', 'in_review', 'done']).default('todo'),
        priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
        assigneeId: z.string().uuid().nullable().optional(),
        dueDate: z.string().nullable().optional(),
        clientVisible: z.boolean().default(true),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid task payload' });
    }

    let assigneeName = 'Unassigned';
    if (body.data.assigneeId) {
      const uRes = await pool.query(`SELECT name FROM users WHERE id = $1`, [
        body.data.assigneeId,
      ]);
      if (uRes.rows[0]?.name) assigneeName = uRes.rows[0].name;
    }

    const ins = await pool.query(
      `INSERT INTO tasks (project_id, title, description, status, priority, assignee_id, assignee_name, due_date, client_visible, created_by_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        body.data.projectId ?? null,
        body.data.title.trim(),
        body.data.description.trim(),
        body.data.status,
        body.data.priority,
        body.data.assigneeId ?? null,
        assigneeName,
        body.data.dueDate || null,
        body.data.clientVisible,
        session.name,
      ]
    );

    const enriched = await pool.query(
      `SELECT t.*, p.name AS project_name FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE t.id = $1`,
      [ins.rows[0].id]
    );
    return reply.status(201).send({ task: enriched.rows[0] });
  });

  app.patch('/api/tasks/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const body = z
      .object({
        title: z.string().min(2).max(180).optional(),
        description: z.string().max(1200).optional(),
        status: z.enum(['todo', 'in_progress', 'in_review', 'done']).optional(),
        priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
        assigneeId: z.string().uuid().nullable().optional(),
        projectId: z.string().uuid().nullable().optional(),
        clientVisible: z.boolean().optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid task update payload' });
    }

    const existing = await pool.query(`SELECT * FROM tasks WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Task not found' });
    }
    const row = existing.rows[0];
    const isTaskCreator =
      Boolean(row.created_by_name) &&
      String(row.created_by_name).trim().toLowerCase() ===
        session.name.trim().toLowerCase();

    if (!isTaskCreator) {
      return reply
        .status(403)
        .send({ error: 'Only the founder who created this task can edit it' });
    }

    let nextAssigneeId = row.assignee_id as string | null;
    let nextAssigneeName = row.assignee_name as string;
    if (body.data.assigneeId !== undefined) {
      nextAssigneeId = body.data.assigneeId;
      if (nextAssigneeId) {
        const uRes = await pool.query(`SELECT name FROM users WHERE id = $1`, [
          nextAssigneeId,
        ]);
        nextAssigneeName = uRes.rows[0]?.name ?? 'Unassigned';
      } else {
        nextAssigneeName = 'Unassigned';
      }
    }

    await pool.query(
      `UPDATE tasks
       SET title = $1,
           description = $2,
           status = $3,
           priority = $4,
           assignee_id = $5,
           assignee_name = $6,
           project_id = $7,
           client_visible = $8,
           updated_at = NOW()
       WHERE id = $9`,
      [
        body.data.title?.trim() ?? row.title,
        body.data.description?.trim() ?? row.description,
        body.data.status ?? row.status,
        body.data.priority ?? row.priority,
        nextAssigneeId,
        nextAssigneeName,
        body.data.projectId !== undefined ? body.data.projectId : row.project_id,
        body.data.clientVisible ?? row.client_visible,
        id,
      ]
    );

    const enriched = await pool.query(
      `SELECT t.*, p.name AS project_name FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE t.id = $1`,
      [id]
    );
    return { task: enriched.rows[0] };
  });

  app.delete('/api/tasks/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const existing = await pool.query(`SELECT id, created_by_name FROM tasks WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Task not found' });
    }
    const createdBy = existing.rows[0].created_by_name as string | undefined;
    const isTaskCreator =
      Boolean(createdBy) &&
      String(createdBy).trim().toLowerCase() === session.name.trim().toLowerCase();
    if (!isTaskCreator) {
      return reply.status(403).send({ error: 'Only the task creator can delete it' });
    }

    await pool.query(`DELETE FROM tasks WHERE id = $1`, [id]);
    return { deleted: true, id };
  });

  // Daily Updates / Standups
  app.get('/api/daily-updates', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });

    const res =
      session.role === 'founder'
        ? await pool.query(
            `SELECT d.*, p.name AS project_name
             FROM daily_updates d
             LEFT JOIN projects p ON p.id = d.project_id
             ORDER BY d.update_date DESC, d.created_at DESC
             LIMIT 60`
          )
        : await pool.query(
            `SELECT d.*, p.name AS project_name
             FROM daily_updates d
             LEFT JOIN projects p ON p.id = d.project_id
             WHERE d.client_visible = TRUE
               AND (d.project_id IS NULL OR EXISTS (SELECT 1 FROM projects cp WHERE cp.id = d.project_id AND LOWER(cp.client_email) = LOWER($1)))
             ORDER BY d.update_date DESC, d.created_at DESC
             LIMIT 40`,
            [session.email]
          );

    return { updates: res.rows };
  });

  app.post('/api/daily-updates', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const body = z
      .object({
        projectId: z.string().uuid().nullable().optional(),
        yesterdaySummary: z.string().max(1000).default(''),
        todayPlan: z.string().min(3).max(1000),
        blockers: z.string().max(600).default(''),
        mood: z.enum(['on_track', 'shipping', 'blocked']).default('on_track'),
        clientVisible: z.boolean().default(true),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Today plan is required' });
    }

    const uRes = await pool.query(`SELECT title FROM users WHERE id = $1`, [session.userId]);
    const authorRole = uRes.rows[0]?.title || 'Founding Partner';

    const ins = await pool.query(
      `INSERT INTO daily_updates (author_id, author_name, author_role, project_id, yesterday_summary, today_plan, blockers, mood, client_visible)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        session.userId,
        session.name,
        authorRole,
        body.data.projectId ?? null,
        body.data.yesterdaySummary.trim(),
        body.data.todayPlan.trim(),
        body.data.blockers.trim(),
        body.data.mood,
        body.data.clientVisible,
      ]
    );

    const enriched = await pool.query(
      `SELECT d.*, p.name AS project_name FROM daily_updates d LEFT JOIN projects p ON p.id = d.project_id WHERE d.id = $1`,
      [ins.rows[0].id]
    );
    return reply.status(201).send({ update: enriched.rows[0] });
  });

  app.patch('/api/daily-updates/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const body = z
      .object({
        projectId: z.string().uuid().nullable().optional(),
        yesterdaySummary: z.string().max(1000).optional(),
        todayPlan: z.string().min(3).max(1000).optional(),
        blockers: z.string().max(600).optional(),
        mood: z.enum(['on_track', 'shipping', 'blocked']).optional(),
        clientVisible: z.boolean().optional(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid daily update payload' });
    }

    const existing = await pool.query(`SELECT * FROM daily_updates WHERE id = $1`, [id]);
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Update not found' });
    }
    const row = existing.rows[0];
    const isAuthor = row.author_id
      ? row.author_id === session.userId
      : String(row.author_name).trim().toLowerCase() ===
        session.name.trim().toLowerCase();
    if (!isAuthor) {
      return reply.status(403).send({ error: 'Only the author can edit this update' });
    }

    await pool.query(
      `UPDATE daily_updates
       SET project_id = $1,
           yesterday_summary = $2,
           today_plan = $3,
           blockers = $4,
           mood = $5,
           client_visible = $6
       WHERE id = $7`,
      [
        body.data.projectId !== undefined ? body.data.projectId : row.project_id,
        body.data.yesterdaySummary !== undefined
          ? body.data.yesterdaySummary.trim()
          : row.yesterday_summary,
        body.data.todayPlan !== undefined
          ? body.data.todayPlan.trim()
          : row.today_plan,
        body.data.blockers !== undefined ? body.data.blockers.trim() : row.blockers,
        body.data.mood ?? row.mood,
        body.data.clientVisible ?? row.client_visible,
        id,
      ]
    );

    const enriched = await pool.query(
      `SELECT d.*, p.name AS project_name FROM daily_updates d LEFT JOIN projects p ON p.id = d.project_id WHERE d.id = $1`,
      [id]
    );
    return { update: enriched.rows[0] };
  });

  app.delete('/api/daily-updates/:id', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const existing = await pool.query(
      `SELECT id, author_id, author_name FROM daily_updates WHERE id = $1`,
      [id]
    );
    if (existing.rowCount === 0) {
      return reply.status(404).send({ error: 'Update not found' });
    }
    const row = existing.rows[0];
    const isAuthor = row.author_id
      ? row.author_id === session.userId
      : String(row.author_name).trim().toLowerCase() ===
        session.name.trim().toLowerCase();
    if (!isAuthor) {
      return reply.status(403).send({ error: 'Only the author can delete this update' });
    }

    await pool.query(`DELETE FROM daily_updates WHERE id = $1`, [id]);
    return { deleted: true, id };
  });

  // GitHub Organization Repositories (https://github.com/GLAD-Startup)
  app.get('/api/github/repos', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const cfg = getGithubConfig();
    const repos = await listCachedGithubRepos();
    return {
      org: cfg.org,
      hasToken: cfg.hasToken,
      repos,
    };
  });

  app.post('/api/github/sync', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const result = await syncGithubOrgRepos();
    return result;
  });

  app.get('/api/github/repos/:id/details', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const idCheck = z.string().uuid().safeParse(id);
    if (!idCheck.success) {
      return reply.status(400).send({ error: 'Invalid repository id' });
    }

    const query = z
      .object({
        branch: z.string().min(1).max(160).optional(),
        page: z.coerce.number().int().min(1).max(50).optional(),
      })
      .safeParse(req.query);
    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid query parameters' });
    }

    const details = await getGithubRepoDetails(idCheck.data, {
      branch: query.data.branch,
      page: query.data.page,
    });
    if (!details) {
      return reply.status(404).send({ error: 'Repository not found' });
    }
    return details;
  });

  app.patch('/api/github/repos/:id/link', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const { id } = req.params as { id: string };
    const body = z
      .object({
        projectId: z.string().uuid().nullable(),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Invalid projectId' });
    }

    const repoUpd = await pool.query(
      `UPDATE github_repos SET linked_project_id = $1 WHERE id = $2 RETURNING *`,
      [body.data.projectId, id]
    );
    if (repoUpd.rowCount === 0) {
      return reply.status(404).send({ error: 'Repository not found' });
    }

    const repo = repoUpd.rows[0];
    if (body.data.projectId) {
      await pool.query(
        `UPDATE projects SET github_repo_full_name = $1, repo_url = COALESCE(repo_url, $2) WHERE id = $3`,
        [repo.full_name, repo.html_url, body.data.projectId]
      );
    }

    const enriched = await pool.query(
      `SELECT r.*, p.name AS linked_project_name FROM github_repos r LEFT JOIN projects p ON p.id = r.linked_project_id WHERE r.id = $1`,
      [id]
    );
    return { repo: enriched.rows[0] };
  });

  // Zoho Mail (hello@gladstudio.net & contact@gladstudio.net — founder only)
  app.get('/api/mail/oauth/url', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const query = z
      .object({
        mailbox: z.enum(STUDIO_MAILBOXES).optional(),
      })
      .safeParse(req.query);

    const state = signZohoOAuthState(session.userId, 60 * 30);
    const redirectUri =
      process.env.ZOHO_REDIRECT_URI?.trim() ||
      'https://glad-studio-api.vercel.app/api/mail/callback';

    try {
      const url = buildZohoOAuthAuthorizeUrl({
        redirectUri,
        state,
        loginHint: query.success ? query.data.mailbox : undefined,
      });
      return { url, redirectUri };
    } catch (err) {
      return reply.status(400).send({
        error: err instanceof Error ? err.message : 'Unable to build Zoho OAuth URL',
      });
    }
  });

  app.get('/api/mail/callback', async (req, reply) => {
    const q = req.query as {
      code?: string;
      state?: string;
      location?: string;
      'accounts-server'?: string;
      error?: string;
    };

    const renderPage = (title: string, message: string, ok: boolean) => {
      const accent = ok ? '#059669' : '#DC2626';
      return reply
        .type('text/html; charset=utf-8')
        .send(
          `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#F4F6FB;color:#0B1120;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}.card{background:#fff;border-radius:20px;padding:28px;max-width:440px;width:100%;box-shadow:0 12px 32px rgba(11,17,32,.08)}.badge{display:inline-block;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;color:#fff;background:${accent};margin-bottom:14px}h1{margin:0 0 10px;font-size:22px}p{margin:0;color:#475569;line-height:1.55;font-size:14px}</style></head><body><div class="card"><span class="badge">${ok ? 'CONNECTED' : 'ERROR'}</span><h1>${title}</h1><p>${message}</p></div></body></html>`
        );
    };

    if (q.error) {
      return renderPage('Zoho Authorization Cancelled', `Zoho returned: ${q.error}`, false);
    }
    if (!q.code || !q.state) {
      return renderPage('Missing OAuth Parameters', 'Missing authorization code or state.', false);
    }
    if (!verifyZohoOAuthState(q.state)) {
      return renderPage('Session State Expired', 'Please tap Connect Zoho Mail again to get a fresh link.', false);
    }

    const redirectUri =
      process.env.ZOHO_REDIRECT_URI?.trim() ||
      'https://glad-studio-api.vercel.app/api/mail/callback';

    try {
      const saved = await completeZohoOAuthCallback({
        code: q.code,
        redirectUri,
        accountsServer: q['accounts-server'],
        location: q.location,
      });
      return renderPage(
        'Zoho Mail Connected',
        `${saved.primaryEmail} (Account ID ${saved.accountId}) is now connected to GLAD Studio. You can return to the app and refresh Studio Mail.`,
        true
      );
    } catch (err) {
      return renderPage(
        'Connection Failed',
        err instanceof Error ? err.message : 'Unable to complete Zoho OAuth',
        false
      );
    }
  });

  app.get('/api/mail/status', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }
    try {
      return await getZohoMailStatus();
    } catch (err) {
      return reply.status(502).send({
        error: err instanceof Error ? err.message : 'Unable to reach Zoho Mail',
      });
    }
  });

  app.get('/api/mail/messages', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const query = z
      .object({
        mailbox: z
          .enum(['all', 'hello@gladstudio.net', 'contact@gladstudio.net'])
          .default('all'),
        folder: z.enum(['Inbox', 'Sent', 'Drafts', 'Trash']).default('Inbox'),
        search: z.string().max(120).optional(),
        start: z.coerce.number().int().min(1).max(500).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(25),
      })
      .safeParse(req.query);

    if (!query.success) {
      return reply.status(400).send({ error: 'Invalid mail query parameters' });
    }

    try {
      return await listZohoMessages(query.data);
    } catch (err) {
      return reply.status(502).send({
        error: err instanceof Error ? err.message : 'Unable to load Zoho messages',
      });
    }
  });

  app.get('/api/mail/messages/:accountId/:folderId/:messageId', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const params = req.params as {
      accountId: string;
      folderId: string;
      messageId: string;
    };
    const query = z
      .object({
        markRead: z.coerce.boolean().default(true),
      })
      .safeParse(req.query);

    try {
      const detail = await getZohoMessageDetail({
        accountId: params.accountId,
        folderId: params.folderId,
        messageId: params.messageId,
        markRead: query.success ? query.data.markRead : true,
      });
      return { message: detail };
    } catch (err) {
      return reply.status(502).send({
        error: err instanceof Error ? err.message : 'Unable to load email content',
      });
    }
  });

  app.post('/api/mail/send', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const body = z
      .object({
        fromAddress: z.enum(STUDIO_MAILBOXES),
        toAddress: z.string().min(3).max(320),
        ccAddress: z.string().max(320).optional(),
        subject: z.string().min(1).max(240),
        content: z.string().min(1).max(20000),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Valid recipient, subject, and message are required' });
    }

    try {
      return await sendZohoMessage(body.data);
    } catch (err) {
      return reply.status(502).send({
        error: err instanceof Error ? err.message : 'Unable to send email',
      });
    }
  });

  app.post('/api/mail/reply', async (req, reply) => {
    const session = extractSession(req);
    if (!session) return reply.status(401).send({ error: 'Unauthorized' });
    if (session.role !== 'founder') {
      return reply.status(403).send({ error: 'Founder access required' });
    }

    const body = z
      .object({
        accountId: z.string().min(1).max(120),
        messageId: z.string().min(1).max(120),
        action: z.enum(['Reply', 'ReplyAll']).default('Reply'),
        fromAddress: z.enum(STUDIO_MAILBOXES),
        toAddress: z.string().min(3).max(320),
        ccAddress: z.string().max(320).optional(),
        subject: z.string().min(1).max(240),
        content: z.string().min(1).max(20000),
      })
      .safeParse(req.body);

    if (!body.success) {
      return reply.status(400).send({ error: 'Valid reply fields are required' });
    }

    try {
      return await replyZohoMessage(body.data);
    } catch (err) {
      return reply.status(502).send({
        error: err instanceof Error ? err.message : 'Unable to send reply',
      });
    }
  });

  return app;
}

let vercelApp: FastifyInstance | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!vercelApp) {
    vercelApp = buildApp();
    await vercelApp.ready();
  }
  vercelApp.server.emit('request', req, res);
}
