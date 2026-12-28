CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('founder', 'client')),
  title TEXT NOT NULL DEFAULT '',
  org_name TEXT NOT NULL DEFAULT 'GLAD Studio',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  client_org TEXT NOT NULL,
  client_email TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('MVP Sprint', 'Dedicated Build', 'Full Lifecycle')),
  status TEXT NOT NULL CHECK (status IN ('scoping', 'prototype', 'staging', 'launched')),
  current_week TEXT NOT NULL DEFAULT 'Week 03',
  staging_url TEXT,
  prototype_url TEXT,
  repo_url TEXT,
  lead_partner_name TEXT NOT NULL DEFAULT 'Somesh Rajput',
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  gate_order INT NOT NULL CHECK (gate_order BETWEEN 1 AND 10),
  phase_label TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'in_review', 'approved')) DEFAULT 'pending',
  deliverable_url TEXT,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, gate_order)
);

CREATE TABLE IF NOT EXISTS feedback_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('bug', 'change', 'question')) DEFAULT 'bug',
  screen_ref TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  screenshot_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'resolved')) DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vault_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('repo', 'cloud', 'docs', 'warranty')),
  value_url TEXT,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, label)
);

CREATE TABLE IF NOT EXISTS partner_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  budget_range TEXT NOT NULL DEFAULT 'Not sure yet',
  desired_timeline TEXT NOT NULL DEFAULT 'Flexible',
  project_description TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL CHECK (source IN ('website_contact', 'cal_booking', 'mobile_app', 'manual')) DEFAULT 'website_contact',
  status TEXT NOT NULL CHECK (status IN ('new', 'contacted', 'scoped', 'won', 'archived')) DEFAULT 'new',
  assigned_partner TEXT NOT NULL DEFAULT 'Arjun Singh Rajput',
  scope_notes TEXT NOT NULL DEFAULT '',
  sla_deadline_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_pulses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('operational', 'degraded')) DEFAULT 'operational',
  uptime_label TEXT NOT NULL DEFAULT '99.9%',
  key_metric TEXT NOT NULL DEFAULT '',
  endpoint_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_milestones_project ON milestones(project_id, gate_order);
CREATE INDEX IF NOT EXISTS idx_feedback_project_status ON feedback_items(project_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_status_created ON leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_updates_project_created ON partner_updates(project_id, created_at DESC);
