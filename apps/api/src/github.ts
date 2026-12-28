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

export interface GithubBranchInfo {
  name: string;
  protected: boolean;
  commitSha: string;
}

export interface GithubCommitInfo {
  sha: string;
  shortSha: string;
  title: string;
  body: string;
  authorName: string;
  authorEmail: string;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  authoredAt: string | null;
  htmlUrl: string;
}

export interface GithubContributorInfo {
  login: string;
  avatarUrl: string | null;
  contributions: number;
  htmlUrl: string;
}

export interface GithubLanguageInfo {
  name: string;
  bytes: number;
  percent: number;
}

export interface GithubPullInfo {
  number: number;
  title: string;
  state: 'open' | 'merged' | 'closed';
  authorLogin: string;
  headBranch: string;
  baseBranch: string;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
}

export interface GithubWorkflowRunInfo {
  id: number;
  name: string;
  headBranch: string;
  status: 'passing' | 'failing' | 'running' | 'unknown';
  rawStatus: string;
  conclusion: string | null;
  actorLogin: string | null;
  createdAt: string;
  htmlUrl: string;
}

export interface GithubTagInfo {
  name: string;
  commitSha: string;
}

export interface GithubRepoMetadata {
  visibility: string;
  private: boolean;
  archived: boolean;
  stars: number;
  forks: number;
  watchers: number;
  sizeKb: number;
  openIssuesCount: number;
  defaultBranch: string;
  homepage: string | null;
  license: string | null;
  topics: string[];
  createdAt: string | null;
  updatedAt: string | null;
  pushedAt: string | null;
}

export interface GithubRepoDetailsResult {
  repo: GithubRepoRecord;
  selectedBranch: string;
  page: number;
  hasMoreCommits: boolean;
  warning: string | null;
  metadata: GithubRepoMetadata;
  branches: GithubBranchInfo[];
  commits: GithubCommitInfo[];
  contributors: GithubContributorInfo[];
  languages: GithubLanguageInfo[];
  pulls: GithubPullInfo[];
  workflowRuns: GithubWorkflowRunInfo[];
  tags: GithubTagInfo[];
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
  archived?: boolean;
  default_branch: string;
  language: string | null;
  open_issues_count: number;
  stargazers_count?: number;
  forks_count?: number;
  watchers_count?: number;
  subscribers_count?: number;
  size?: number;
  homepage?: string | null;
  license?: { name?: string; spdx_id?: string } | null;
  topics?: string[];
  created_at?: string | null;
  updated_at?: string | null;
  pushed_at: string | null;
}

interface RawCommit {
  sha: string;
  html_url?: string;
  commit: {
    message: string;
    author?: { name?: string; email?: string; date?: string } | null;
  };
  author?: { login?: string; avatar_url?: string } | null;
}

interface RawBranch {
  name: string;
  protected?: boolean;
  commit?: { sha?: string };
}

interface RawContributor {
  login?: string;
  avatar_url?: string;
  contributions?: number;
  html_url?: string;
}

interface RawTag {
  name: string;
  commit?: { sha?: string };
}

interface RawPull {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  merged_at?: string | null;
  created_at: string;
  updated_at: string;
  html_url: string;
  user?: { login?: string } | null;
  head?: { ref?: string } | null;
  base?: { ref?: string } | null;
}

interface RawWorkflowRuns {
  workflow_runs?: {
    id?: number;
    name?: string;
    head_branch?: string;
    status?: string;
    conclusion?: string | null;
    created_at?: string;
    html_url?: string;
    actor?: { login?: string } | null;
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

function mapRawCommit(c: RawCommit): GithubCommitInfo {
  const lines = (c.commit?.message ?? '').split('\n');
  const title = lines[0]?.trim() || '(no commit message)';
  const body = lines.slice(1).join('\n').trim();
  return {
    sha: c.sha,
    shortSha: c.sha.slice(0, 7),
    title,
    body,
    authorName: c.commit?.author?.name ?? c.author?.login ?? 'Unknown',
    authorEmail: c.commit?.author?.email ?? '',
    authorLogin: c.author?.login ?? null,
    authorAvatarUrl: c.author?.avatar_url ?? null,
    authoredAt: c.commit?.author?.date ?? null,
    htmlUrl: c.html_url ?? '',
  };
}

export async function getGithubRepoDetails(
  repoId: string,
  options?: { branch?: string; page?: number }
): Promise<GithubRepoDetailsResult | null> {
  const dbRes = await pool.query(
    `SELECT r.*, p.name AS linked_project_name
     FROM github_repos r
     LEFT JOIN projects p ON p.id = r.linked_project_id
     WHERE r.id = $1`,
    [repoId]
  );
  if (dbRes.rowCount === 0) return null;

  const repo = dbRes.rows[0] as GithubRepoRecord;
  const { token, hasToken } = getGithubConfig();
  const selectedBranch = options?.branch?.trim() || repo.default_branch || 'main';
  const page = Math.max(1, options?.page ?? 1);
  const perPage = 30;
  const baseRepoUrl = `https://api.github.com/repos/${repo.full_name}`;

  if (page > 1) {
    const commitsRes = await githubFetch<RawCommit[]>(
      `${baseRepoUrl}/commits?sha=${encodeURIComponent(selectedBranch)}&per_page=${perPage}&page=${page}`,
      token
    );
    const commits = (commitsRes.data ?? []).map(mapRawCommit);
    return {
      repo,
      selectedBranch,
      page,
      hasMoreCommits: commits.length === perPage,
      warning:
        !commitsRes.ok && (commitsRes.status === 401 || commitsRes.status === 403)
          ? `GitHub API returned ${commitsRes.status}. Check GITHUB_TOKEN permissions.`
          : null,
      metadata: {
        visibility: repo.visibility,
        private: repo.visibility === 'private',
        archived: false,
        stars: 0,
        forks: 0,
        watchers: 0,
        sizeKb: 0,
        openIssuesCount: repo.open_issues_count,
        defaultBranch: repo.default_branch,
        homepage: null,
        license: null,
        topics: [],
        createdAt: null,
        updatedAt: null,
        pushedAt: repo.pushed_at,
      },
      branches: [],
      commits,
      contributors: [],
      languages: [],
      pulls: [],
      workflowRuns: [],
      tags: [],
    };
  }

  const [
    metaRes,
    branchesRes,
    commitsRes,
    contributorsRes,
    languagesRes,
    pullsRes,
    runsRes,
    tagsRes,
  ] = await Promise.all([
    githubFetch<RawGithubRepo>(baseRepoUrl, token),
    githubFetch<RawBranch[]>(`${baseRepoUrl}/branches?per_page=100`, token),
    githubFetch<RawCommit[]>(
      `${baseRepoUrl}/commits?sha=${encodeURIComponent(selectedBranch)}&per_page=${perPage}&page=1`,
      token
    ),
    githubFetch<RawContributor[]>(`${baseRepoUrl}/contributors?per_page=20`, token),
    githubFetch<Record<string, number>>(`${baseRepoUrl}/languages`, token),
    githubFetch<RawPull[]>(
      `${baseRepoUrl}/pulls?state=all&sort=updated&direction=desc&per_page=20`,
      token
    ),
    githubFetch<RawWorkflowRuns>(`${baseRepoUrl}/actions/runs?per_page=15`, token),
    githubFetch<RawTag[]>(`${baseRepoUrl}/tags?per_page=15`, token),
  ]);

  let warning: string | null = null;
  if (!metaRes.ok) {
    if (metaRes.status === 401 || metaRes.status === 403) {
      warning = `GitHub API returned ${metaRes.status}. Check GITHUB_TOKEN permissions.`;
    } else if (metaRes.status === 404 && !hasToken) {
      warning = 'Add GITHUB_TOKEN in .env to view full details for private repositories.';
    } else {
      warning = `Could not fetch live telemetry from GitHub (status ${metaRes.status}).`;
    }
  }

  const rawMeta = metaRes.data;
  const pulls: GithubPullInfo[] = (pullsRes.data ?? []).map((pr) => ({
    number: pr.number,
    title: pr.title,
    state: pr.merged_at ? 'merged' : pr.state,
    authorLogin: pr.user?.login ?? 'unknown',
    headBranch: pr.head?.ref ?? '',
    baseBranch: pr.base?.ref ?? '',
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    htmlUrl: pr.html_url,
  }));

  const openPrsCount = pulls.filter((p) => p.state === 'open').length;
  const totalOpenIssues = rawMeta?.open_issues_count ?? repo.open_issues_count;
  const metadata: GithubRepoMetadata = {
    visibility: rawMeta?.visibility ?? (rawMeta?.private ? 'private' : repo.visibility),
    private: rawMeta?.private ?? repo.visibility === 'private',
    archived: rawMeta?.archived ?? false,
    stars: rawMeta?.stargazers_count ?? 0,
    forks: rawMeta?.forks_count ?? 0,
    watchers: rawMeta?.subscribers_count ?? rawMeta?.watchers_count ?? 0,
    sizeKb: rawMeta?.size ?? 0,
    openIssuesCount: Math.max(0, totalOpenIssues - openPrsCount),
    defaultBranch: rawMeta?.default_branch ?? repo.default_branch,
    homepage: rawMeta?.homepage?.trim() ? rawMeta.homepage.trim() : null,
    license: rawMeta?.license?.spdx_id ?? rawMeta?.license?.name ?? null,
    topics: rawMeta?.topics ?? [],
    createdAt: rawMeta?.created_at ?? null,
    updatedAt: rawMeta?.updated_at ?? null,
    pushedAt: rawMeta?.pushed_at ?? repo.pushed_at,
  };

  const branches: GithubBranchInfo[] = (branchesRes.data ?? []).map((b) => ({
    name: b.name,
    protected: Boolean(b.protected),
    commitSha: b.commit?.sha?.slice(0, 7) ?? '',
  }));

  const commits = (commitsRes.data ?? []).map(mapRawCommit);

  const contributors: GithubContributorInfo[] = (contributorsRes.data ?? [])
    .filter((c) => Boolean(c.login))
    .map((c) => ({
      login: c.login ?? 'contributor',
      avatarUrl: c.avatar_url ?? null,
      contributions: c.contributions ?? 0,
      htmlUrl: c.html_url ?? '',
    }));

  const langEntries = Object.entries(languagesRes.data ?? {});
  const totalBytes = langEntries.reduce((sum, [, bytes]) => sum + bytes, 0);
  const languages: GithubLanguageInfo[] = langEntries
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({
      name,
      bytes,
      percent: totalBytes > 0 ? Math.round((bytes / totalBytes) * 1000) / 10 : 0,
    }));

  const workflowRuns: GithubWorkflowRunInfo[] = (runsRes.data?.workflow_runs ?? []).map(
    (run, idx) => ({
      id: run.id ?? idx,
      name: run.name ?? 'Workflow',
      headBranch: run.head_branch ?? '',
      status: mapCiStatus(run.status, run.conclusion),
      rawStatus: run.status ?? 'unknown',
      conclusion: run.conclusion ?? null,
      actorLogin: run.actor?.login ?? null,
      createdAt: run.created_at ?? '',
      htmlUrl: run.html_url ?? repo.html_url,
    })
  );

  const tags: GithubTagInfo[] = (tagsRes.data ?? []).map((t) => ({
    name: t.name,
    commitSha: t.commit?.sha?.slice(0, 7) ?? '',
  }));

  return {
    repo,
    selectedBranch,
    page,
    hasMoreCommits: commits.length === perPage,
    warning,
    metadata,
    branches,
    commits,
    contributors,
    languages,
    pulls,
    workflowRuns,
    tags,
  };
}
