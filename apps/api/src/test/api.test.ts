import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../app.js';
import { runMigrations } from '../db/migrate.js';
import { seedDatabase } from '../db/seed.js';
import { pool } from '../db/pool.js';

let founderToken = '';
let createdLeadId = '';
let createdFeedbackId = '';
let createdTaskId = '';
let createdDailyId = '';
let createdUserId = '';
let createdProjectId = '';

test.before(async () => {
  await runMigrations();
  await seedDatabase();
});

test.after(async () => {
  if (createdLeadId) {
    await pool.query(`DELETE FROM leads WHERE id = $1`, [createdLeadId]);
  }
  if (createdFeedbackId) {
    await pool.query(`DELETE FROM feedback_items WHERE id = $1`, [createdFeedbackId]);
  }
  if (createdTaskId) {
    await pool.query(`DELETE FROM tasks WHERE id = $1`, [createdTaskId]);
  }
  if (createdDailyId) {
    await pool.query(`DELETE FROM daily_updates WHERE id = $1`, [createdDailyId]);
  }
  if (createdUserId) {
    await pool.query(`DELETE FROM users WHERE id = $1`, [createdUserId]);
  }
  if (createdProjectId) {
    await pool.query(`DELETE FROM projects WHERE id = $1`, [createdProjectId]);
  }
  await pool.end();
});

test('health endpoint confirms live PostgreSQL connection', async () => {
  const app = buildApp();
  const res = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.db, true);
  await app.close();
});

test('auth issues founder tokens, excludes clients from login, and blocks unauthenticated calls', async () => {
  const app = buildApp();

  const unauth = await app.inject({ method: 'GET', url: '/api/projects' });
  assert.equal(unauth.statusCode, 401);

  const accountsRes = await app.inject({ method: 'GET', url: '/api/auth/accounts' });
  assert.equal(accountsRes.statusCode, 200);
  const accountsList = accountsRes.json().accounts as { role: string }[];
  assert.ok(accountsList.length >= 4);
  assert.ok(accountsList.every((a) => a.role === 'founder'));

  const founderRes = await app.inject({
    method: 'POST',
    url: '/api/auth/session',
    payload: { email: 'somesh@gladstudio.net' },
  });
  assert.equal(founderRes.statusCode, 200);
  founderToken = founderRes.json().token;

  const clientRes = await app.inject({
    method: 'POST',
    url: '/api/auth/session',
    payload: { email: 'ops@shriyamunainfra.com' },
  });
  assert.equal(clientRes.statusCode, 403);

  const founderProjs = await app.inject({
    method: 'GET',
    url: '/api/projects',
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(founderProjs.statusCode, 200);
  assert.ok(founderProjs.json().projects.length >= 3);

  await app.close();
});

test('lead ingest & founder triage persist in PostgreSQL', async () => {
  const app = buildApp();

  const ingest = await app.inject({
    method: 'POST',
    url: '/api/leads',
    payload: {
      name: 'QA Lead Check',
      email: 'qa-lead@example.com',
      company: 'Test Corp',
      budgetRange: '$15k – $40k',
      desiredTimeline: '4 – 8 weeks',
      projectDescription: 'MVP portal build with PostgreSQL and mobile review.',
      source: 'mobile_app',
    },
  });
  assert.equal(ingest.statusCode, 201);
  createdLeadId = ingest.json().lead.id;

  const unauthLeads = await app.inject({
    method: 'GET',
    url: '/api/leads',
  });
  assert.equal(unauthLeads.statusCode, 401);

  // Founder triages & edits unassigned lead, claiming ownership
  const triage = await app.inject({
    method: 'PATCH',
    url: `/api/leads/${createdLeadId}`,
    headers: { authorization: `Bearer ${founderToken}` },
    payload: {
      status: 'contacted',
      company: 'Test Corp Global',
      assignedPartner: 'Somesh Rajput',
      scopeNotes: 'Discovery scheduled for Monday.',
      logoUrl: 'https://example.com/logo.png',
    },
  });
  assert.equal(triage.statusCode, 200);
  assert.equal(triage.json().lead.status, 'contacted');
  assert.equal(triage.json().lead.company, 'Test Corp Global');
  assert.equal(triage.json().lead.logo_url, 'https://example.com/logo.png');

  // Another founder cannot edit or delete a lead owned by Somesh Rajput
  const arjunSession = await app.inject({
    method: 'POST',
    url: '/api/auth/session',
    payload: { email: 'arjun@gladstudio.net' },
  });
  assert.equal(arjunSession.statusCode, 200);
  const arjunToken = arjunSession.json().token as string;

  const blockedEdit = await app.inject({
    method: 'PATCH',
    url: `/api/leads/${createdLeadId}`,
    headers: { authorization: `Bearer ${arjunToken}` },
    payload: { status: 'won' },
  });
  assert.equal(blockedEdit.statusCode, 403);

  const blockedDelete = await app.inject({
    method: 'DELETE',
    url: `/api/leads/${createdLeadId}`,
    headers: { authorization: `Bearer ${arjunToken}` },
  });
  assert.equal(blockedDelete.statusCode, 403);

  // Owner (Somesh) can delete their own lead
  const ownerDelete = await app.inject({
    method: 'DELETE',
    url: `/api/leads/${createdLeadId}`,
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(ownerDelete.statusCode, 200);
  assert.equal(ownerDelete.json().deleted, true);
  createdLeadId = '';

  await app.close();
});

test('founder can submit feedback and inspect project details', async () => {
  const app = buildApp();

  const projRes = await app.inject({
    method: 'GET',
    url: '/api/projects/yamuna-infra-crm',
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(projRes.statusCode, 200);
  const { project } = projRes.json();

  const fb = await app.inject({
    method: 'POST',
    url: `/api/projects/${project.id}/feedback`,
    headers: { authorization: `Bearer ${founderToken}` },
    payload: {
      kind: 'change',
      screenRef: 'Mobile Header',
      title: 'Increase contrast on secondary action',
      notes: 'Test persistence from API integration check.',
    },
  });
  assert.equal(fb.statusCode, 201);
  createdFeedbackId = fb.json().feedback.id;

  await app.close();
});

test('founder can manage users, projects, tasks, daily updates, and client visibility', async () => {
  const app = buildApp();

  // Users directory + create + patch
  const usersRes = await app.inject({
    method: 'GET',
    url: '/api/users',
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(usersRes.statusCode, 200);
  assert.ok(usersRes.json().users.length >= 7);

  const newUserRes = await app.inject({
    method: 'POST',
    url: '/api/users',
    headers: { authorization: `Bearer ${founderToken}` },
    payload: {
      email: 'qa-client-check@example.com',
      name: 'QA Client Contact',
      role: 'client',
      title: 'Product Lead',
      orgName: 'QA Org',
      status: 'active',
      focusArea: 'Testing new client management',
    },
  });
  assert.equal(newUserRes.statusCode, 201);
  createdUserId = newUserRes.json().user.id;

  const updUserRes = await app.inject({
    method: 'PATCH',
    url: `/api/users/${createdUserId}`,
    headers: { authorization: `Bearer ${founderToken}` },
    payload: { status: 'busy', focusArea: 'Updated focus' },
  });
  assert.equal(updUserRes.statusCode, 200);
  assert.equal(updUserRes.json().user.status, 'busy');

  // Create & update project
  const projCreate = await app.inject({
    method: 'POST',
    url: '/api/projects',
    headers: { authorization: `Bearer ${founderToken}` },
    payload: {
      name: 'QA Test Build',
      clientOrg: 'QA Org',
      clientEmail: 'ops@shriyamunainfra.com',
      tier: 'MVP Sprint',
      summary: 'Temporary integration test project.',
    },
  });
  assert.equal(projCreate.statusCode, 201);
  createdProjectId = projCreate.json().project.id;

  const projPatch = await app.inject({
    method: 'PATCH',
    url: `/api/projects/${createdProjectId}`,
    headers: { authorization: `Bearer ${founderToken}` },
    payload: { name: 'QA Test Build v2', status: 'prototype', currentWeek: 'Week 02' },
  });
  assert.equal(projPatch.statusCode, 200);
  assert.equal(projPatch.json().project.status, 'prototype');
  assert.equal(projPatch.json().project.name, 'QA Test Build v2');

  // Non-lead founder cannot edit, update, or delete someone else's build
  const arjunRes = await app.inject({
    method: 'POST',
    url: '/api/auth/session',
    payload: { email: 'arjun@gladstudio.net' },
  });
  assert.equal(arjunRes.statusCode, 200);
  const arjunToken = arjunRes.json().token as string;

  const nonLeadPatch = await app.inject({
    method: 'PATCH',
    url: `/api/projects/${createdProjectId}`,
    headers: { authorization: `Bearer ${arjunToken}` },
    payload: { status: 'staging' },
  });
  assert.equal(nonLeadPatch.statusCode, 403);

  const nonLeadDelete = await app.inject({
    method: 'DELETE',
    url: `/api/projects/${createdProjectId}`,
    headers: { authorization: `Bearer ${arjunToken}` },
  });
  assert.equal(nonLeadDelete.statusCode, 403);

  // Tasks CRUD + client scoping
  const taskCreate = await app.inject({
    method: 'POST',
    url: '/api/tasks',
    headers: { authorization: `Bearer ${founderToken}` },
    payload: {
      projectId: createdProjectId,
      title: 'Verify client-visible task scoping',
      priority: 'high',
      clientVisible: true,
    },
  });
  assert.equal(taskCreate.statusCode, 201);
  createdTaskId = taskCreate.json().task.id;

  const founderTasks = await app.inject({
    method: 'GET',
    url: '/api/tasks',
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(founderTasks.statusCode, 200);
  assert.ok(founderTasks.json().tasks.some((t: { id: string }) => t.id === createdTaskId));

  const taskPatch = await app.inject({
    method: 'PATCH',
    url: `/api/tasks/${createdTaskId}`,
    headers: { authorization: `Bearer ${founderToken}` },
    payload: { status: 'done' },
  });
  assert.equal(taskPatch.statusCode, 200);
  assert.equal(taskPatch.json().task.status, 'done');

  // Daily updates
  const dailyCreate = await app.inject({
    method: 'POST',
    url: '/api/daily-updates',
    headers: { authorization: `Bearer ${founderToken}` },
    payload: {
      projectId: createdProjectId,
      yesterdaySummary: 'Completed API migrations.',
      todayPlan: 'Shipping mobile ops screens.',
      mood: 'shipping',
      clientVisible: true,
    },
  });
  assert.equal(dailyCreate.statusCode, 201);
  createdDailyId = dailyCreate.json().update.id;

  const dailyEdit = await app.inject({
    method: 'PATCH',
    url: `/api/daily-updates/${createdDailyId}`,
    headers: { authorization: `Bearer ${founderToken}` },
    payload: { todayPlan: 'Shipping task & update editing.', mood: 'on_track' },
  });
  assert.equal(dailyEdit.statusCode, 200);
  assert.equal(dailyEdit.json().update.today_plan, 'Shipping task & update editing.');

  // Reuse non-lead Arjun token to verify task & update creator isolation too
  const otherTaskEdit = await app.inject({
    method: 'PATCH',
    url: `/api/tasks/${createdTaskId}`,
    headers: { authorization: `Bearer ${arjunToken}` },
    payload: { title: 'Unauthorized rename' },
  });
  assert.equal(otherTaskEdit.statusCode, 403);

  const otherTaskStatus = await app.inject({
    method: 'PATCH',
    url: `/api/tasks/${createdTaskId}`,
    headers: { authorization: `Bearer ${arjunToken}` },
    payload: { status: 'todo' },
  });
  assert.equal(otherTaskStatus.statusCode, 403);

  const otherDailyDel = await app.inject({
    method: 'DELETE',
    url: `/api/daily-updates/${createdDailyId}`,
    headers: { authorization: `Bearer ${arjunToken}` },
  });
  assert.equal(otherDailyDel.statusCode, 403);

  const ghUnauth = await app.inject({
    method: 'GET',
    url: '/api/github/repos',
  });
  assert.equal(ghUnauth.statusCode, 401);

  const ghRes = await app.inject({
    method: 'GET',
    url: '/api/github/repos',
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(ghRes.statusCode, 200);
  assert.equal(ghRes.json().org, 'GLAD-Startup');

  // Zoho Mail endpoints (founder only)
  const mailUnauth = await app.inject({
    method: 'GET',
    url: '/api/mail/status',
  });
  assert.equal(mailUnauth.statusCode, 401);

  const mailStatusRes = await app.inject({
    method: 'GET',
    url: '/api/mail/status',
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(mailStatusRes.statusCode, 200);
  const mailStatus = mailStatusRes.json();
  assert.equal(mailStatus.mailboxes.length, 2);
  assert.deepEqual(
    mailStatus.mailboxes.map((m: { address: string }) => m.address),
    ['hello@gladstudio.net', 'contact@gladstudio.net']
  );

  const invalidSendRes = await app.inject({
    method: 'POST',
    url: '/api/mail/send',
    headers: { authorization: `Bearer ${founderToken}` },
    payload: {
      fromAddress: 'unknown@gladstudio.net',
      toAddress: 'test@example.com',
      subject: 'Hi',
      content: 'Body',
    },
  });
  assert.equal(invalidSendRes.statusCode, 400);

  // Build lead (Somesh) can delete their own build
  const leadDeleteBuild = await app.inject({
    method: 'DELETE',
    url: `/api/projects/${createdProjectId}`,
    headers: { authorization: `Bearer ${founderToken}` },
  });
  assert.equal(leadDeleteBuild.statusCode, 200);
  assert.equal(leadDeleteBuild.json().deleted, true);
  createdProjectId = '';
  createdTaskId = '';
  createdDailyId = '';

  await app.close();
});
