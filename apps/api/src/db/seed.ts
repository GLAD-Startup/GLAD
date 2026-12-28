import { pool } from './pool.js';

export async function seedDatabase(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Studio Founders + Client Stakeholders
    const users = [
      {
        email: 'arjun@gladstudio.net',
        name: 'Arjun Singh Rajput',
        role: 'founder',
        title: 'CEO & Head of Strategy',
        orgName: 'GLAD Studio',
        focusArea: 'Client Strategy, SettleDesk & Inbound SLAs',
      },
      {
        email: 'somesh@gladstudio.net',
        name: 'Somesh Rajput',
        role: 'founder',
        title: 'CTO & Head of Engineering',
        orgName: 'GLAD Studio',
        focusArea: 'Yamuna CRM APIs, PostgreSQL & Mobile Systems',
      },
      {
        email: 'jatin@gladstudio.net',
        name: 'Jatin Khetan',
        role: 'founder',
        title: 'CFO & Head of Product & Design',
        orgName: 'GLAD Studio',
        focusArea: 'Prayas v2 Prototype & Material 3 Design System',
      },
      {
        email: 'parth@gladstudio.net',
        name: 'Parth Garg',
        role: 'founder',
        title: 'COO & Head of Operations',
        orgName: 'GLAD Studio',
        focusArea: 'Delivery Ops, QA Gates & Broker Settlements',
      },
      {
        email: 'ops@shriyamunainfra.com',
        name: 'Shri Yamuna Infra Team',
        role: 'client',
        title: 'Partner Stakeholder',
        orgName: 'Shri Yamuna Infra',
        focusArea: 'Staging Gate Sign-off & Field Agent Rollout',
      },
      {
        email: 'team@prayasngo.org',
        name: 'Prayas NGO Coordinators',
        role: 'client',
        title: 'Program Admin',
        orgName: 'Prayas NGO',
        focusArea: 'Week 2 Prototype Review',
      },
      {
        email: 'brokers@settledesk.in',
        name: 'SettleDesk Operations',
        role: 'client',
        title: 'Brokerage Network Lead',
        orgName: 'Commercial Brokerage Networks',
        focusArea: 'Production Settlement Batches',
      },
    ];

    for (const u of users) {
      await client.query(
        `INSERT INTO users (email, name, role, title, org_name, focus_area)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, title = EXCLUDED.title, org_name = EXCLUDED.org_name, focus_area = CASE WHEN users.focus_area = '' THEN EXCLUDED.focus_area ELSE users.focus_area END`,
        [u.email, u.name, u.role, u.title, u.orgName, u.focusArea]
      );
    }

    // 2. Projects with authentic GLAD Studio gates, tiers & partners
    const seedProjects = [
      {
        slug: 'yamuna-infra-crm',
        name: 'Yamuna Infra Real Estate CRM',
        clientOrg: 'Shri Yamuna Infra',
        clientEmail: 'ops@shriyamunainfra.com',
        tier: 'Dedicated Build',
        status: 'staging',
        currentWeek: 'Week 04',
        stagingUrl: 'https://gladstudio.net/work/settledesk',
        prototypeUrl: 'https://gladstudio.net/process',
        repoUrl: 'https://github.com/GLAD-Startup',
        leadPartnerName: 'Somesh Rajput',
        summary: 'Lead pipeline CRM, plot inventory tracking, and broker commission settlement mobile/web workspace.',
        gates: [
          {
            order: 1,
            phase: 'Week 01',
            title: 'Product Scope & Technical Blueprint',
            description: 'Signed written brief, entity-relationship PostgreSQL schema, and fixed-scope milestone plan.',
            status: 'approved',
            url: 'https://gladstudio.net/process',
            approvedBy: 'Shri Yamuna Infra Team',
          },
          {
            order: 2,
            phase: 'Week 02',
            title: 'Interactive Clickable Prototype',
            description: 'Full mobile & web UI flow sign-off for site-visit check-ins, lead capture, and commission ledgers.',
            status: 'approved',
            url: 'https://gladstudio.net/process',
            approvedBy: 'Shri Yamuna Infra Team',
          },
          {
            order: 3,
            phase: 'Week 03 – 06',
            title: 'Live Working Staging Build',
            description: 'Multi-role APIs, automated WhatsApp follow-up alerts, and Postgres ledger reconciliation live on staging.',
            status: 'in_review',
            url: 'https://gladstudio.net/work/settledesk',
            approvedBy: null,
          },
          {
            order: 4,
            phase: 'Launch + 30d',
            title: '100% IP Transfer & 30-Day Warranty',
            description: 'Full GitHub repository ownership, cloud credential handover, and 30-day SOW bug warranty.',
            status: 'pending',
            url: null,
            approvedBy: null,
          },
        ],
        updates: [
          {
            authorName: 'Somesh Rajput',
            authorRole: 'CTO & Head of Engineering',
            summary: 'Staging build v0.4 deployed: PostgreSQL row-level scoping for branch agents and commission split preview ready for review.',
          },
          {
            authorName: 'Jatin Khetan',
            authorRole: 'CFO & Head of Product & Design',
            summary: 'Polished compact site-visit cards for 375px phones and added 1-tap call triggers.',
          },
        ],
        feedback: [
          {
            kind: 'change',
            screenRef: 'Lead Detail Sheet',
            title: 'Show plot block & unit size in sticky header',
            notes: 'Agents need plot dimensions visible without scrolling when calling buyers from the field.',
            status: 'open',
            authorName: 'Shri Yamuna Infra Team',
          },
          {
            kind: 'bug',
            screenRef: 'Commission Ledger',
            title: 'CSV export filename should include financial quarter',
            notes: 'Currently downloads as ledger.csv; append Q4-2026 for accounting.',
            status: 'in_progress',
            authorName: 'Shri Yamuna Infra Team',
          },
        ],
      },
      {
        slug: 'settledesk-mobile-ops',
        name: 'SettleDesk Brokerage OS',
        clientOrg: 'Commercial Brokerage Networks',
        clientEmail: 'brokers@settledesk.in',
        tier: 'Full Lifecycle',
        status: 'launched',
        currentWeek: 'Week 12 · Live',
        stagingUrl: 'https://gladstudio.net/products/settledesk',
        prototypeUrl: 'https://gladstudio.net/work/settledesk',
        repoUrl: 'https://github.com/GLAD-Startup',
        leadPartnerName: 'Arjun Singh Rajput',
        summary: 'Unified real estate brokerage operating system & commission settlement engine (500+ brokers onboarded).',
        gates: [
          {
            order: 1,
            phase: 'Week 01',
            title: 'Product Scope & Technical Blueprint',
            description: 'Tiered commission split rules, escrow reconciliation schema, and API contracts locked.',
            status: 'approved',
            url: 'https://gladstudio.net/products/settledesk',
            approvedBy: 'SettleDesk Operations',
          },
          {
            order: 2,
            phase: 'Week 02',
            title: 'Interactive Clickable Prototype',
            description: 'Approved split calculator and multi-office ledger approval UI.',
            status: 'approved',
            url: 'https://gladstudio.net/products/settledesk',
            approvedBy: 'SettleDesk Operations',
          },
          {
            order: 3,
            phase: 'Week 03 – 10',
            title: 'Live Working Staging Build',
            description: 'Production load testing across 10,000+ units and automated payout batching verified.',
            status: 'approved',
            url: 'https://gladstudio.net/products/settledesk',
            approvedBy: 'SettleDesk Operations',
          },
          {
            order: 4,
            phase: 'Launch + 30d',
            title: '100% IP Transfer & 30-Day Warranty',
            description: 'All GitHub repos, database migrations, and 30-day post-launch warranty transferred.',
            status: 'approved',
            url: 'https://gladstudio.net/products/settledesk',
            approvedBy: 'SettleDesk Operations',
          },
        ],
        updates: [
          {
            authorName: 'Parth Garg',
            authorRole: 'COO & Head of Operations',
            summary: 'Monthly settlement batch cleared smoothly across 500+ active commercial brokers.',
          },
        ],
        feedback: [
          {
            kind: 'question',
            screenRef: 'Payout Audit',
            title: 'Can regional heads download GST summary per branch?',
            notes: 'Planning Q1 reporting enhancement.',
            status: 'resolved',
            authorName: 'SettleDesk Operations',
          },
        ],
      },
      {
        slug: 'prayas-field-v2',
        name: 'Prayas Health Logistics v2',
        clientOrg: 'Prayas NGO',
        clientEmail: 'team@prayasngo.org',
        tier: 'MVP Sprint',
        status: 'prototype',
        currentWeek: 'Week 02',
        stagingUrl: 'https://gladstudio.net/work/prayas-app',
        prototypeUrl: 'https://gladstudio.net/work/prayas-app',
        repoUrl: 'https://github.com/GLAD-Startup',
        leadPartnerName: 'Jatin Khetan',
        summary: 'Offline-first volunteer camp check-in and blood donor dispatch module supporting 10,000+ community reach.',
        gates: [
          {
            order: 1,
            phase: 'Week 01',
            title: 'Product Scope & Technical Blueprint',
            description: 'Field camp offline sync schema and volunteer permission tiers signed off.',
            status: 'approved',
            url: 'https://gladstudio.net/work/prayas-app',
            approvedBy: 'Prayas NGO Coordinators',
          },
          {
            order: 2,
            phase: 'Week 02',
            title: 'Interactive Clickable Prototype',
            description: 'Clickable volunteer donor-search & camp queue screens ready for coordinator review.',
            status: 'in_review',
            url: 'https://gladstudio.net/work/prayas-app',
            approvedBy: null,
          },
          {
            order: 3,
            phase: 'Week 03 – 05',
            title: 'Live Working Staging Build',
            description: 'PostgreSQL + mobile offline queue deployment.',
            status: 'pending',
            url: null,
            approvedBy: null,
          },
          {
            order: 4,
            phase: 'Launch + 30d',
            title: '100% IP Transfer & 30-Day Warranty',
            description: 'Source code handover and 30-day warranty coverage.',
            status: 'pending',
            url: null,
            approvedBy: null,
          },
        ],
        updates: [
          {
            authorName: 'Jatin Khetan',
            authorRole: 'CFO & Head of Product & Design',
            summary: 'Week 2 clickable prototype is ready for sign-off — includes Hindi labels and low-connectivity empty states.',
          },
        ],
        feedback: [],
      },
    ];

    for (const p of seedProjects) {
      const projRes = await client.query(
        `INSERT INTO projects (slug, name, client_org, client_email, tier, status, current_week, staging_url, prototype_url, repo_url, lead_partner_name, summary)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, status = EXCLUDED.status, current_week = EXCLUDED.current_week, summary = EXCLUDED.summary
         RETURNING id`,
        [
          p.slug,
          p.name,
          p.clientOrg,
          p.clientEmail,
          p.tier,
          p.status,
          p.currentWeek,
          p.stagingUrl,
          p.prototypeUrl,
          p.repoUrl,
          p.leadPartnerName,
          p.summary,
        ]
      );
      const projectId = projRes.rows[0].id;

      for (const g of p.gates) {
        await client.query(
          `INSERT INTO milestones (project_id, gate_order, phase_label, title, description, status, deliverable_url, approved_by_name, approved_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $6 = 'approved' THEN NOW() ELSE NULL END)
           ON CONFLICT (project_id, gate_order) DO NOTHING`,
          [projectId, g.order, g.phase, g.title, g.description, g.status, g.url, g.approvedBy]
        );
      }

      const vaultDefaults = [
        { label: 'GitHub Repository Ownership & Branch Protections', category: 'repo', url: p.repoUrl, completed: p.status === 'launched' },
        { label: 'PostgreSQL / Supabase Credentials Under Client Org', category: 'cloud', url: p.stagingUrl, completed: p.status === 'launched' },
        { label: 'Architecture Diagrams & API Runbook', category: 'docs', url: p.prototypeUrl, completed: p.status !== 'scoping' },
        { label: '30-Day Post-Launch SOW Bug Warranty Active', category: 'warranty', url: null, completed: p.status === 'launched' },
      ];
      for (const v of vaultDefaults) {
        await client.query(
          `INSERT INTO vault_items (project_id, label, category, value_url, completed)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (project_id, label) DO NOTHING`,
          [projectId, v.label, v.category, v.url, v.completed]
        );
      }

      const existingUpdates = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM partner_updates WHERE project_id = $1`,
        [projectId]
      );
      if (existingUpdates.rows[0].cnt === 0) {
        for (const upd of p.updates) {
          await client.query(
            `INSERT INTO partner_updates (project_id, author_name, author_role, summary)
             VALUES ($1, $2, $3, $4)`,
            [projectId, upd.authorName, upd.authorRole, upd.summary]
          );
        }
      }

      const existingFeedback = await client.query(
        `SELECT COUNT(*)::int AS cnt FROM feedback_items WHERE project_id = $1`,
        [projectId]
      );
      if (existingFeedback.rows[0].cnt === 0) {
        for (const fb of p.feedback) {
          await client.query(
            `INSERT INTO feedback_items (project_id, kind, screen_ref, title, notes, status, author_name)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [projectId, fb.kind, fb.screenRef, fb.title, fb.notes, fb.status, fb.authorName]
          );
        }
      }
    }

    // 3. Inbound Leads (matching /contact & Cal flow)
    const existingLeads = await client.query(`SELECT COUNT(*)::int AS cnt FROM leads`);
    if (existingLeads.rows[0].cnt === 0) {
      await client.query(
        `INSERT INTO leads (name, email, company, budget_range, desired_timeline, project_description, source, status, assigned_partner, scope_notes, sla_deadline_at)
         VALUES
           ($1, $2, $3, $4, $5, $6, 'website_contact', 'new', 'Arjun Singh Rajput', '', NOW() + INTERVAL '18 hours'),
           ($7, $8, $9, $10, $11, $12, 'cal_booking', 'contacted', 'Somesh Rajput', 'Discovery call done; Week 1 ERD scoping next.', NOW() + INTERVAL '9 hours')`,
        [
          'Raghavendra Sharma',
          'raghav@brijhospitality.example',
          'Brij Heritage Stays',
          '$15k – $40k',
          '6 – 8 weeks',
          'Multi-property booking engine and GST folio portal for 3 boutique Vrindavan properties.',
          'Meera Gupta',
          'meera@quick2learn.example',
          'Quick2Learn',
          '$40k – $100k',
          'Q1 2027 Launch',
          'AI assessment workflow and cohort analytics dashboard upgrade.',
        ]
      );
    }

    // 4. Proprietary Product Pulses
    const pulses = [
      {
        slug: 'glad-hms',
        name: 'GLAD HMS',
        category: 'Hospitality SaaS',
        status: 'operational',
        uptimeLabel: '99.9% Uptime',
        keyMetric: 'Zero double-booking row locks active',
        endpointUrl: 'https://gladstudio.net/products/glad-hms',
        notes: 'Multi-property PMS, housekeeping dispatch & GST folio API nominal.',
      },
      {
        slug: 'settledesk',
        name: 'SettleDesk',
        category: 'Real Estate OS',
        status: 'operational',
        uptimeLabel: '99.95% Uptime',
        keyMetric: '500+ Brokers · 10,000+ Units',
        endpointUrl: 'https://gladstudio.net/products/settledesk',
        notes: 'Tiered commission split ledgers and escrow tracking green.',
      },
    ];

    for (const pulse of pulses) {
      await client.query(
        `INSERT INTO product_pulses (slug, name, category, status, uptime_label, key_metric, endpoint_url, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, status = EXCLUDED.status, uptime_label = EXCLUDED.uptime_label, key_metric = EXCLUDED.key_metric, notes = EXCLUDED.notes`,
        [
          pulse.slug,
          pulse.name,
          pulse.category,
          pulse.status,
          pulse.uptimeLabel,
          pulse.keyMetric,
          pulse.endpointUrl,
          pulse.notes,
        ]
      );
    }

    // 5. Studio & Project Tasks (seeded once if empty)
    const existingTasks = await client.query(`SELECT COUNT(*)::int AS cnt FROM tasks`);
    if (existingTasks.rows[0].cnt === 0) {
      const userRows = await client.query(`SELECT id, email, name FROM users`);
      const projRows = await client.query(`SELECT id, slug FROM projects`);
      const userByEmail = new Map(userRows.rows.map((r) => [r.email, r]));
      const projBySlug = new Map(projRows.rows.map((r) => [r.slug, r.id]));

      const somesh = userByEmail.get('somesh@gladstudio.net');
      const jatin = userByEmail.get('jatin@gladstudio.net');
      const arjun = userByEmail.get('arjun@gladstudio.net');
      const parth = userByEmail.get('parth@gladstudio.net');

      const seedTasks = [
        {
          projectId: projBySlug.get('yamuna-infra-crm') ?? null,
          title: 'Add plot dimensions to Lead Detail sticky header',
          description: 'Surface plot block and unit area in sticky call sheet for field agents.',
          status: 'in_progress',
          priority: 'high',
          assigneeId: somesh?.id ?? null,
          assigneeName: somesh?.name ?? 'Somesh Rajput',
          clientVisible: true,
          createdByName: 'Arjun Singh Rajput',
        },
        {
          projectId: projBySlug.get('yamuna-infra-crm') ?? null,
          title: 'Append financial quarter to Commission Ledger CSV',
          description: 'Format export filenames as commission-ledger-Q4-2026.csv.',
          status: 'in_review',
          priority: 'medium',
          assigneeId: parth?.id ?? null,
          assigneeName: parth?.name ?? 'Parth Garg',
          clientVisible: true,
          createdByName: 'Somesh Rajput',
        },
        {
          projectId: projBySlug.get('prayas-field-v2') ?? null,
          title: 'Finalize offline donor camp sync conflict UI',
          description: 'Ensure low-connectivity volunteer queues recover cleanly.',
          status: 'todo',
          priority: 'high',
          assigneeId: jatin?.id ?? null,
          assigneeName: jatin?.name ?? 'Jatin Khetan',
          clientVisible: true,
          createdByName: 'Jatin Khetan',
        },
        {
          projectId: null,
          title: 'Follow up with Brij Heritage Stays discovery scope',
          description: 'Prepare Week 1 ERD & fixed-scope sprint proposal within 24h SLA.',
          status: 'todo',
          priority: 'urgent',
          assigneeId: arjun?.id ?? null,
          assigneeName: arjun?.name ?? 'Arjun Singh Rajput',
          clientVisible: false,
          createdByName: 'Arjun Singh Rajput',
        },
      ];

      for (const t of seedTasks) {
        await client.query(
          `INSERT INTO tasks (project_id, title, description, status, priority, assignee_id, assignee_name, due_date, client_visible, created_by_name)
           VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE + 2, $8, $9)`,
          [
            t.projectId,
            t.title,
            t.description,
            t.status,
            t.priority,
            t.assigneeId,
            t.assigneeName,
            t.clientVisible,
            t.createdByName,
          ]
        );
      }
    }

    // 6. Daily Standups / Daily Updates (seeded once if empty)
    const existingDaily = await client.query(`SELECT COUNT(*)::int AS cnt FROM daily_updates`);
    if (existingDaily.rows[0].cnt === 0) {
      const userRows = await client.query(`SELECT id, email, name, title FROM users`);
      const projRows = await client.query(`SELECT id, slug FROM projects`);
      const userByEmail = new Map(userRows.rows.map((r) => [r.email, r]));
      const projBySlug = new Map(projRows.rows.map((r) => [r.slug, r.id]));

      const somesh = userByEmail.get('somesh@gladstudio.net');
      const jatin = userByEmail.get('jatin@gladstudio.net');
      const arjun = userByEmail.get('arjun@gladstudio.net');

      const seedDaily = [
        {
          author: somesh,
          projectId: projBySlug.get('yamuna-infra-crm') ?? null,
          yesterday: 'Shipped PostgreSQL row-level branch scoping & staging build v0.4.',
          today: 'Wiring Lead Detail sticky plot header and running API regression tests.',
          blockers: '',
          mood: 'shipping',
          clientVisible: true,
        },
        {
          author: jatin,
          projectId: projBySlug.get('prayas-field-v2') ?? null,
          yesterday: 'Completed Hindi labels and offline empty states for Week 2 prototype.',
          today: 'Reviewing coordinator sign-off feedback and refining camp check-in flow.',
          blockers: 'Waiting on final blood-bank camp list from Prayas coordinators.',
          mood: 'on_track',
          clientVisible: true,
        },
        {
          author: arjun,
          projectId: null,
          yesterday: 'Closed discovery call with Quick2Learn and reviewed SettleDesk Q4 metrics.',
          today: 'Preparing Brij Heritage Stays scope brief and updating GLAD-Startup repo statuses.',
          blockers: '',
          mood: 'on_track',
          clientVisible: false,
        },
      ];

      for (const d of seedDaily) {
        if (!d.author) continue;
        await client.query(
          `INSERT INTO daily_updates (author_id, author_name, author_role, project_id, yesterday_summary, today_plan, blockers, mood, client_visible)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            d.author.id,
            d.author.name,
            d.author.title,
            d.projectId,
            d.yesterday,
            d.today,
            d.blockers,
            d.mood,
            d.clientVisible,
          ]
        );
      }
    }

    await client.query('COMMIT');
    console.log('Seed completed cleanly.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seed.ts')) {
  seedDatabase()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
