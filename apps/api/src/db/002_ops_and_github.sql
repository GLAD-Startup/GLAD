-- Expand users with operational availability & contact info
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'busy', 'away', 'inactive')),
  ADD COLUMN IF NOT EXISTS focus_area TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';

-- Optional linked GitHub repo full name on projects
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS github_repo_full_name TEXT;

-- Studio & Project Tasks
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'in_review', 'done')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
  assignee_name TEXT NOT NULL DEFAULT 'Unassigned',
  due_date DATE,
  client_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Daily Standups / Studio Daily Updates
CREATE TABLE IF NOT EXISTS daily_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT '',
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  update_date DATE NOT NULL DEFAULT CURRENT_DATE,
  yesterday_summary TEXT NOT NULL DEFAULT '',
  today_plan TEXT NOT NULL DEFAULT '',
  blockers TEXT NOT NULL DEFAULT '',
  mood TEXT NOT NULL DEFAULT 'on_track' CHECK (mood IN ('on_track', 'shipping', 'blocked')),
  client_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cached GitHub Organization Repositories (https://github.com/GLAD-Startup)
CREATE TABLE IF NOT EXISTS github_repos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_name TEXT NOT NULL DEFAULT 'GLAD-Startup',
  repo_name TEXT NOT NULL,
  full_name TEXT NOT NULL UNIQUE,
  html_url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private',
  default_branch TEXT NOT NULL DEFAULT 'main',
  language TEXT NOT NULL DEFAULT '',
  open_issues_count INT NOT NULL DEFAULT 0,
  open_prs_count INT NOT NULL DEFAULT 0,
  last_commit_sha TEXT NOT NULL DEFAULT '',
  last_commit_message TEXT NOT NULL DEFAULT '',
  last_commit_author TEXT NOT NULL DEFAULT '',
  last_commit_at TIMESTAMPTZ,
  ci_status TEXT NOT NULL DEFAULT 'unknown' CHECK (ci_status IN ('passing', 'failing', 'running', 'unknown')),
  ci_workflow_name TEXT NOT NULL DEFAULT '',
  ci_run_url TEXT,
  linked_project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  pushed_at TIMESTAMPTZ,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_status_project ON tasks(status, project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id, status);
CREATE INDEX IF NOT EXISTS idx_daily_updates_date ON daily_updates(update_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_github_repos_pushed ON github_repos(pushed_at DESC NULLS LAST);
