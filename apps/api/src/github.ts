import { pool } from './db/pool.js';

export interface GithubRepoRecord {
  id: string;
  org_name: string;
  repo_name: string;
  full_name: string;
  html_url: string;
  description: string;
  visibility: string;
  default_branch: string;
  language: string;
  open_issues_count: number;
  open_prs_count: number;
  last_commit_sha: string;
  last_commit_message: string;
  last_commit_author: string;
  last_commit_at: string | null;
  ci_status: 'passing' | 'failing' | 'running' | 'unknown';
  ci_workflow_name: string;
  ci_run_url: string | null;
  linked_project_id: string | null;
  linked_project_name?: string | null;
  pushed_at: string | null;
  synced_at: string;
}

export function getGithubConfig() {
  const org = (process.env.GITHUB_ORG ?? 'GLAD-Startup').trim() || 'GLAD-Startup';
  const token = (process.env.GITHUB_TOKEN ?? '').trim();
  return { org, token, hasToken: token.length > 0 };
}

async function githubFetch<T>(url: string, token: string): Promise<{ ok: boolean; status: number; data: T | null }> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'glad-studio-ops',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    return { ok: false, status: res.status, data: null };
  }
  const data = (await res.json()) as T;
  return { ok: true, status: res.status, data };
}

interface RawGithubRepo {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  visibility?: string;
  private: boolean;
  default_branch: string;
  language: string | null;
  open_issues_count: number;
  pushed_at: string | null;
}

interface RawCommit {
  sha: string;
  commit: {
    message: string;
    author?: { name?: string; date?: string } | null;
  };
}

interface RawPull {
  id: number;
}

interface RawWorkflowRuns {
  workflow_runs?: {
    name?: string;
    status?: string;
    conclusion?: string | null;
    html_url?: string;
  }[];
}

function mapCiStatus(status?: string, conclusion?: string | null): 'passing' | 'failing' | 'running' | 'unknown' {
  if (!status) return 'unknown';
  if (status === 'queued' || status === 'in_progress' || status === 'waiting') {
    return 'running';
  }
  if (status === 'completed') {
    if (conclusion === 'success') return 'passing';
    if (conclusion === 'failure' || conclusion === 'timed_out' || conclusion === 'cancelled') {
      return 'failing';
    }
  }
  return 'unknown';
}

export async function listCachedGithubRepos(): Promise<GithubRepoRecord[]> {
  const res = await pool.query(
    `SELECT r.*, p.name AS linked_project_name
     FROM github_repos r
     LEFT JOIN projects p ON p.id = r.linked_project_id
     ORDER BY r.pushed_at DESC NULLS LAST, r.repo_name ASC`
  );
  return res.rows;
}

export async function syncGithubOrgRepos(): Promise<{
  org: string;
  hasToken: boolean;
  syncedCount: number;
  warning: string | null;
  repos: GithubRepoRecord[];
}> {
  const { org, token, hasToken } = getGithubConfig();
  const listRes = await githubFetch<RawGithubRepo[]>(
    `https://api.github.com/orgs/${encodeURIComponent(org)}/repos?per_page=100&type=all&sort=pushed`,
    token
  );

  if (!listRes.ok || !listRes.data) {
    const cached = await listCachedGithubRepos();
    const warning =
      listRes.status === 401 || listRes.status === 403
        ? `GitHub API returned ${listRes.status}. Check GITHUB_TOKEN permissions in .env.`
        : `GitHub API returned ${listRes.status} while querying ${org}.`;
    return { org, hasToken, syncedCount: 0, warning, repos: cached };
  }

  const rawRepos = listRes.data;
  if (rawRepos.length === 0) {
    const cached = await listCachedGithubRepos();
    const warning = hasToken
      ? `No repositories returned for ${org}. Verify token access to the organization.`
      : `No public repositories found for ${org}. Add GITHUB_TOKEN in .env to sync private org repositories.`;
    return { org, hasToken, syncedCount: 0, warning, repos: cached };
  }

  // Enrich repos in bounded batches of 5
  for (let i = 0; i < rawRepos.length; i += 5) {
    const batch = rawRepos.slice(i, i + 5);
    await Promise.all(
      batch.map(async (repo) => {
        const [commitRes, pullsRes, runsRes] = await Promise.all([
          githubFetch<RawCommit[]>(
            `https://api.github.com/repos/${repo.full_name}/commits?sha=${encodeURIComponent(repo.default_branch)}&per_page=1`,
            token
          ),
          githubFetch<RawPull[]>(
            `https://api.github.com/repos/${repo.full_name}/pulls?state=open&per_page=100`,
            token
          ),
          githubFetch<RawWorkflowRuns>(
            `https://api.github.com/repos/${repo.full_name}/actions/runs?per_page=1`,
            token
          ),
        ]);

        const topCommit = commitRes.data?.[0];
        const openPrsCount = pullsRes.data ? pullsRes.data.length : 0;
        const openIssuesOnly = Math.max(0, (repo.open_issues_count ?? 0) - openPrsCount);
        const latestRun = runsRes.data?.workflow_runs?.[0];
        const ciStatus = mapCiStatus(latestRun?.status, latestRun?.conclusion);

        await pool.query(
          `INSERT INTO github_repos (
             org_name, repo_name, full_name, html_url, description, visibility,
             default_branch, language, open_issues_count, open_prs_count,
             last_commit_sha, last_commit_message, last_commit_author, last_commit_at,
             ci_status, ci_workflow_name, ci_run_url, pushed_at, synced_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW())
           ON CONFLICT (full_name) DO UPDATE SET
             org_name = EXCLUDED.org_name,
             repo_name = EXCLUDED.repo_name,
             html_url = EXCLUDED.html_url,
             description = EXCLUDED.description,
             visibility = EXCLUDED.visibility,
             default_branch = EXCLUDED.default_branch,
             language = EXCLUDED.language,
             open_issues_count = EXCLUDED.open_issues_count,
             open_prs_count = EXCLUDED.open_prs_count,
             last_commit_sha = EXCLUDED.last_commit_sha,
             last_commit_message = EXCLUDED.last_commit_message,
             last_commit_author = EXCLUDED.last_commit_author,
             last_commit_at = EXCLUDED.last_commit_at,
             ci_status = EXCLUDED.ci_status,
             ci_workflow_name = EXCLUDED.ci_workflow_name,
             ci_run_url = EXCLUDED.ci_run_url,
             pushed_at = EXCLUDED.pushed_at,
             synced_at = NOW()`,
          [
            org,
            repo.name,
            repo.full_name,
            repo.html_url,
            repo.description ?? '',
            repo.visibility ?? (repo.private ? 'private' : 'public'),
            repo.default_branch ?? 'main',
            repo.language ?? '',
            openIssuesOnly,
            openPrsCount,
            topCommit?.sha ? topCommit.sha.slice(0, 7) : '',
            topCommit?.commit?.message?.split('\n')[0]?.slice(0, 180) ?? '',
            topCommit?.commit?.author?.name ?? '',
            topCommit?.commit?.author?.date ?? null,
            ciStatus,
            latestRun?.name ?? '',
            latestRun?.html_url ?? null,
            repo.pushed_at ?? null,
          ]
        );
      })
    );
  }

  const repos = await listCachedGithubRepos();
  return {
    org,
    hasToken,
    syncedCount: rawRepos.length,
    warning: null,
    repos,
  };
}
