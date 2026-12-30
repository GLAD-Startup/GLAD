import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { File, Paths } from 'expo-file-system';

const RAW_API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4002';
const API_URL_STORAGE_KEY = 'glad_api_url_override_v1';

function isPrivateOrLocalUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
    url.trim()
  );
}

function readPersistedApiUrl(): string | null {
  try {
    let saved: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        saved = window.localStorage.getItem(API_URL_STORAGE_KEY);
      }
    } else {
      const file = new File(Paths.document, 'glad-api-url.txt');
      if (file.exists) {
        saved = file.textSync().trim() || null;
      }
    }
    if (!saved) return null;
    const rawIsRemote = !isPrivateOrLocalUrl(RAW_API_URL);
    if (rawIsRemote && isPrivateOrLocalUrl(saved)) {
      // Ignore leftover dev-build LAN/localhost overrides when running a remote build.
      return null;
    }
    return saved;
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writePersistedApiUrl(url: string | null): void {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (url) window.localStorage.setItem(API_URL_STORAGE_KEY, url);
        else window.localStorage.removeItem(API_URL_STORAGE_KEY);
      }
      return;
    }
    const file = new File(Paths.document, 'glad-api-url.txt');
    if (url) {
      if (!file.exists) {
        file.create({ intermediates: true, overwrite: true });
      }
      file.writeSync(url);
    } else if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore storage write errors
  }
}

let apiBaseUrlOverride: string | null = readPersistedApiUrl();

function extractExpoHostIp(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
      .manifest2?.extra?.expoClient?.hostUri ??
    null;
  if (!hostUri) return null;
  const host = hostUri.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.exp.direct')) {
    return null;
  }
  return host;
}

export function normalizeApiUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) return getDefaultApiBaseUrl();
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

export function getDefaultApiBaseUrl(): string {
  const raw = RAW_API_URL.trim().replace(/\/+$/, '');
  const isLocalhost = raw.includes('localhost') || raw.includes('127.0.0.1');

  if (isLocalhost) {
    // When running via Expo Dev Client / Metro on a physical device on LAN,
    // reuse Metro's host IP so the device reaches the API on the same machine.
    const metroHost = extractExpoHostIp();
    if (metroHost) {
      return raw.replace(/localhost|127\.0\.0\.1/, metroHost);
    }

    // Android emulators (not physical phones) reach host localhost via 10.0.2.2
    if (Platform.OS === 'android' && !Device.isDevice) {
      return raw.replace(/localhost|127\.0\.0\.1/, '10.0.2.2');
    }
  }

  return raw;
}

export function setApiBaseUrlOverride(url: string | null): void {
  apiBaseUrlOverride = url ? normalizeApiUrl(url) : null;
  writePersistedApiUrl(apiBaseUrlOverride);
}

export function getApiBaseUrlOverride(): string | null {
  return apiBaseUrlOverride;
}

export function getApiBaseUrl(): string {
  return apiBaseUrlOverride ?? getDefaultApiBaseUrl();
}

export type UserRole = 'founder' | 'client';
export type StudioMailboxAddress = 'hello@gladstudio.net' | 'contact@gladstudio.net';
export type MailFolderName = 'Inbox' | 'Sent' | 'Drafts' | 'Trash';

export interface MailMailboxBinding {
  address: StudioMailboxAddress;
  configured: boolean;
  accountId: string | null;
  displayName: string;
  sendFromAddress: string;
  mode: 'dedicated' | 'alias' | 'unconfigured';
}

export interface MailStatusResponse {
  configured: boolean;
  region: string;
  mailboxes: MailMailboxBinding[];
  warning: string | null;
}

export interface MailAttachmentInfo {
  attachmentId: string;
  attachmentName: string;
  attachmentSize: number;
}

export interface MailMessageSummary {
  messageId: string;
  folderId: string;
  accountId: string;
  threadId: string | null;
  mailbox: StudioMailboxAddress;
  folderName: string;
  subject: string;
  senderName: string;
  fromAddress: string;
  toAddress: string;
  ccAddress: string;
  summary: string;
  receivedTime: string | null;
  isUnread: boolean;
  hasAttachment: boolean;
}

export interface MailMessageDetail extends MailMessageSummary {
  htmlContent: string;
  textContent: string;
  attachments: MailAttachmentInfo[];
}

export interface AppUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  title: string;
  org_name: string;
  status?: 'active' | 'busy' | 'away' | 'inactive';
  focus_area?: string;
  phone?: string;
  open_tasks?: number;
  project_count?: number;
}

export interface TaskItem {
  id: string;
  project_id: string | null;
  project_name?: string | null;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'in_review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignee_id: string | null;
  assignee_name: string;
  due_date: string | null;
  client_visible: boolean;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface DailyUpdateItem {
  id: string;
  author_id: string | null;
  author_name: string;
  author_role: string;
  project_id: string | null;
  project_name?: string | null;
  update_date: string;
  yesterday_summary: string;
  today_plan: string;
  blockers: string;
  mood: 'on_track' | 'shipping' | 'blocked';
  client_visible: boolean;
  created_at: string;
}

export interface GithubRepoItem {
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

export interface GithubRepoDetailsResponse {
  repo: GithubRepoItem;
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

export interface ProjectSummary {
  id: string;
  slug: string;
  name: string;
  client_org: string;
  client_email: string;
  tier: 'MVP Sprint' | 'Dedicated Build' | 'Full Lifecycle';
  status: 'scoping' | 'prototype' | 'staging' | 'launched';
  current_week: string;
  staging_url: string | null;
  prototype_url: string | null;
  repo_url: string | null;
  lead_partner_name: string;
  summary: string;
  github_repo_full_name?: string | null;
  approved_gates?: number;
  total_gates?: number;
  open_feedback?: number;
}

export interface MilestoneItem {
  id: string;
  project_id: string;
  gate_order: number;
  phase_label: string;
  title: string;
  description: string;
  status: 'pending' | 'in_review' | 'approved';
  deliverable_url: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
}

export interface FeedbackItem {
  id: string;
  project_id: string;
  author_name: string;
  kind: 'bug' | 'change' | 'question';
  screen_ref: string;
  title: string;
  notes: string;
  status: 'open' | 'in_progress' | 'resolved';
  created_at: string;
}

export interface VaultItem {
  id: string;
  project_id: string;
  label: string;
  category: 'repo' | 'cloud' | 'docs' | 'warranty';
  value_url: string | null;
  completed: boolean;
}

export interface PartnerUpdate {
  id: string;
  project_id: string;
  project_name?: string;
  author_name: string;
  author_role: string;
  summary: string;
  created_at: string;
}

export interface LeadItem {
  id: string;
  name: string;
  email: string;
  company: string;
  budget_range: string;
  desired_timeline: string;
  project_description: string;
  source: 'website_contact' | 'cal_booking' | 'mobile_app' | 'manual';
  status: 'new' | 'contacted' | 'scoped' | 'won' | 'archived';
  assigned_partner: string;
  scope_notes: string;
  logo_url?: string;
  sla_deadline_at: string;
  created_at: string;
}

export interface ProductPulse {
  id: string;
  slug: string;
  name: string;
  category: string;
  status: 'operational' | 'degraded';
  uptime_label: string;
  key_metric: string;
  endpoint_url: string;
  notes: string;
  checked_at: string;
}

export interface FounderDashboardResponse {
  role: 'founder';
  metrics: {
    activeProjects: number;
    newLeads: number;
    openFeedback: number;
    openTasks?: number;
    todayStandups?: number;
    syncedRepos?: number;
  };
  urgentLeads: LeadItem[];
  recentUpdates: PartnerUpdate[];
  recentDailyUpdates?: DailyUpdateItem[];
  recentTasks?: TaskItem[];
}

export type DashboardResponse = FounderDashboardResponse;

export class ApiHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isRetryableRequest(path: string, method: string): boolean {
  const upper = method.toUpperCase();
  if (upper === 'GET' || upper === 'HEAD') return true;
  if (upper === 'POST') {
    return (
      path === '/api/auth/session' ||
      path === '/api/github/sync' ||
      /^\/api\/products\/[^/]+\/ping$/.test(path)
    );
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestOnce<T>(
  baseUrl: string,
  path: string,
  options: RequestInit,
  headers: Record<string, string>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Network error';
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Request timed out reaching ${baseUrl}`);
    }
    if (
      rawMsg.includes('ConnectException') ||
      rawMsg.includes('Network request failed') ||
      rawMsg.includes('fetch failed') ||
      rawMsg.includes('ECONNREFUSED') ||
      rawMsg.includes('ECONNRESET')
    ) {
      throw new Error(`Cannot reach API server at ${baseUrl}`);
    }
    throw new Error(rawMsg);
  } finally {
    clearTimeout(timer);
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiHttpError(
      json.error || `Request failed (${res.status})`,
      res.status
    );
  }
  return json as T;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const baseHeaders: Record<string, string> = {
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (options.body !== undefined && !baseHeaders['Content-Type']) {
    baseHeaders['Content-Type'] = 'application/json';
  }
  if (token) {
    baseHeaders.Authorization = `Bearer ${token}`;
  }

  const baseUrl = getApiBaseUrl();
  const method = options.method ?? 'GET';
  const timeoutMs = path.includes('/github/') ? 30000 : 15000;
  const maxAttempts = isRetryableRequest(path, method) && !options.signal ? 3 : 1;

  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const headers =
      attempt === 0
        ? baseHeaders
        : {
            ...baseHeaders,
            // Force a fresh socket on retry so OkHttp bypasses stale keep-alive connections.
            Connection: 'close',
          };
    try {
      return await requestOnce<T>(baseUrl, path, options, headers, timeoutMs);
    } catch (err) {
      lastError = err;
      const isTransientHttp =
        err instanceof ApiHttpError && [502, 503, 504].includes(err.status);
      const isTransientNet = !(err instanceof ApiHttpError);
      if (attempt + 1 < maxAttempts && (isTransientNet || isTransientHttp)) {
        await sleep(attempt === 0 ? 250 : 650);
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Cannot reach API server at ${baseUrl}`);
}

export const gladApi = {
  health: () => request<{ status: string; db: boolean }>('/health'),
  getAccounts: () => request<{ accounts: AppUser[] }>('/api/auth/accounts'),
  login: (email: string) =>
    request<{ token: string; user: AppUser }>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  me: (token: string) =>
    request<{ user: { userId: string; email: string; role: UserRole } }>(
      '/api/auth/me',
      {},
      token
    ),
  getDashboard: (token: string) =>
    request<DashboardResponse>('/api/dashboard', {}, token),
  getProjects: (token: string) =>
    request<{ projects: ProjectSummary[] }>('/api/projects', {}, token),
  getProjectDetail: (id: string, token: string) =>
    request<{
      project: ProjectSummary;
      milestones: MilestoneItem[];
      feedback: FeedbackItem[];
      vault: VaultItem[];
      updates: PartnerUpdate[];
      tasks?: TaskItem[];
      dailyUpdates?: DailyUpdateItem[];
      linkedRepo?: GithubRepoItem | null;
    }>(`/api/projects/${id}`, {}, token),
  createProject: (
    payload: {
      name: string;
      clientOrg: string;
      clientEmail: string;
      tier?: 'MVP Sprint' | 'Dedicated Build' | 'Full Lifecycle';
      status?: 'scoping' | 'prototype' | 'staging' | 'launched';
      currentWeek?: string;
      leadPartnerName?: string;
      summary?: string;
      repoUrl?: string;
      stagingUrl?: string;
    },
    token: string
  ) =>
    request<{ project: ProjectSummary }>(
      '/api/projects',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateProject: (
    id: string,
    payload: {
      name?: string;
      clientOrg?: string;
      clientEmail?: string;
      tier?: ProjectSummary['tier'];
      status?: ProjectSummary['status'];
      currentWeek?: string;
      leadPartnerName?: string;
      stagingUrl?: string | null;
      prototypeUrl?: string | null;
      repoUrl?: string | null;
      summary?: string;
    },
    token: string
  ) =>
    request<{ project: ProjectSummary }>(
      `/api/projects/${id}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  deleteProject: (id: string, token: string) =>
    request<{ deleted: boolean; id: string }>(
      `/api/projects/${id}`,
      { method: 'DELETE' },
      token
    ),
  updateMilestoneStatus: (
    id: string,
    status: 'pending' | 'in_review' | 'approved',
    token: string
  ) =>
    request<{ milestone: MilestoneItem }>(
      `/api/milestones/${id}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token
    ),
  postUpdate: (projectId: string, summary: string, token: string) =>
    request<{ update: PartnerUpdate }>(
      `/api/projects/${projectId}/updates`,
      { method: 'POST', body: JSON.stringify({ summary }) },
      token
    ),
  createFeedback: (
    projectId: string,
    payload: {
      kind: 'bug' | 'change' | 'question';
      screenRef: string;
      title: string;
      notes: string;
    },
    token: string
  ) =>
    request<{ feedback: FeedbackItem }>(
      `/api/projects/${projectId}/feedback`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateFeedbackStatus: (
    feedbackId: string,
    status: 'open' | 'in_progress' | 'resolved',
    token: string
  ) =>
    request<{ feedback: FeedbackItem }>(
      `/api/feedback/${feedbackId}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      token
    ),
  toggleVaultItem: (vaultId: string, token: string) =>
    request<{ vaultItem: VaultItem }>(
      `/api/vault/${vaultId}/toggle`,
      { method: 'PATCH', body: '{}' },
      token
    ),
  getLeads: (token: string) =>
    request<{ leads: LeadItem[] }>('/api/leads', {}, token),
  createLead: (
    payload: {
      name: string;
      email: string;
      company?: string;
      budgetRange?: string;
      desiredTimeline?: string;
      projectDescription: string;
      source?: 'website_contact' | 'cal_booking' | 'mobile_app' | 'manual';
      assignedPartner?: string;
      logoUrl?: string;
    },
    token?: string
  ) =>
    request<{ lead: LeadItem }>(
      '/api/leads',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),
  updateLead: (
    leadId: string,
    payload: {
      name?: string;
      email?: string;
      company?: string;
      budgetRange?: string;
      desiredTimeline?: string;
      projectDescription?: string;
      status?: LeadItem['status'];
      assignedPartner?: string;
      scopeNotes?: string;
      logoUrl?: string;
    },
    token: string
  ) =>
    request<{ lead: LeadItem }>(
      `/api/leads/${leadId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  deleteLead: (leadId: string, token: string) =>
    request<{ deleted: boolean; id: string }>(
      `/api/leads/${leadId}`,
      { method: 'DELETE' },
      token
    ),
  getProductPulses: (token: string) =>
    request<{ pulses: ProductPulse[] }>('/api/products/pulse', {}, token),
  pingProduct: (slug: string, token: string) =>
    request<{ pulse: ProductPulse }>(
      `/api/products/${slug}/ping`,
      { method: 'POST', body: '{}' },
      token
    ),
  getUsers: (token: string) =>
    request<{ users: AppUser[] }>('/api/users', {}, token),
  createUser: (
    payload: {
      email: string;
      name: string;
      role: UserRole;
      title?: string;
      orgName?: string;
      status?: 'active' | 'busy' | 'away' | 'inactive';
      focusArea?: string;
      phone?: string;
    },
    token: string
  ) =>
    request<{ user: AppUser }>(
      '/api/users',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateUser: (
    userId: string,
    payload: {
      name?: string;
      title?: string;
      orgName?: string;
      status?: 'active' | 'busy' | 'away' | 'inactive';
      focusArea?: string;
      phone?: string;
    },
    token: string
  ) =>
    request<{ user: AppUser }>(
      `/api/users/${userId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  getTasks: (
    token: string,
    filters?: { status?: string; projectId?: string; assigneeId?: string }
  ) => {
    const qs = new URLSearchParams();
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.projectId) qs.set('projectId', filters.projectId);
    if (filters?.assigneeId) qs.set('assigneeId', filters.assigneeId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ tasks: TaskItem[] }>(`/api/tasks${suffix}`, {}, token);
  },
  createTask: (
    payload: {
      projectId?: string | null;
      title: string;
      description?: string;
      status?: TaskItem['status'];
      priority?: TaskItem['priority'];
      assigneeId?: string | null;
      dueDate?: string | null;
      clientVisible?: boolean;
    },
    token: string
  ) =>
    request<{ task: TaskItem }>(
      '/api/tasks',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateTask: (
    taskId: string,
    payload: {
      title?: string;
      description?: string;
      status?: TaskItem['status'];
      priority?: TaskItem['priority'];
      assigneeId?: string | null;
      projectId?: string | null;
      clientVisible?: boolean;
    },
    token: string
  ) =>
    request<{ task: TaskItem }>(
      `/api/tasks/${taskId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  deleteTask: (taskId: string, token: string) =>
    request<{ deleted: boolean; id: string }>(
      `/api/tasks/${taskId}`,
      { method: 'DELETE' },
      token
    ),
  getDailyUpdates: (token: string) =>
    request<{ updates: DailyUpdateItem[] }>('/api/daily-updates', {}, token),
  createDailyUpdate: (
    payload: {
      projectId?: string | null;
      yesterdaySummary?: string;
      todayPlan: string;
      blockers?: string;
      mood?: DailyUpdateItem['mood'];
      clientVisible?: boolean;
    },
    token: string
  ) =>
    request<{ update: DailyUpdateItem }>(
      '/api/daily-updates',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateDailyUpdate: (
    updateId: string,
    payload: {
      projectId?: string | null;
      yesterdaySummary?: string;
      todayPlan?: string;
      blockers?: string;
      mood?: DailyUpdateItem['mood'];
      clientVisible?: boolean;
    },
    token: string
  ) =>
    request<{ update: DailyUpdateItem }>(
      `/api/daily-updates/${updateId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  deleteDailyUpdate: (updateId: string, token: string) =>
    request<{ deleted: boolean; id: string }>(
      `/api/daily-updates/${updateId}`,
      { method: 'DELETE' },
      token
    ),
  getGithubRepos: (token: string) =>
    request<{ org: string; hasToken: boolean; repos: GithubRepoItem[] }>(
      '/api/github/repos',
      {},
      token
    ),
  getGithubRepoDetails: (
    repoId: string,
    token: string,
    options?: { branch?: string; page?: number }
  ) => {
    const qs = new URLSearchParams();
    if (options?.branch) qs.set('branch', options.branch);
    if (options?.page) qs.set('page', String(options.page));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<GithubRepoDetailsResponse>(
      `/api/github/repos/${repoId}/details${suffix}`,
      {},
      token
    );
  },
  syncGithubRepos: (token: string) =>
    request<{
      org: string;
      hasToken: boolean;
      syncedCount: number;
      warning: string | null;
      repos: GithubRepoItem[];
    }>('/api/github/sync', { method: 'POST', body: '{}' }, token),
  linkGithubRepo: (repoId: string, projectId: string | null, token: string) =>
    request<{ repo: GithubRepoItem }>(
      `/api/github/repos/${repoId}/link`,
      { method: 'PATCH', body: JSON.stringify({ projectId }) },
      token
    ),
  getMailStatus: (token: string) =>
    request<MailStatusResponse>('/api/mail/status', {}, token),
  getMailOAuthUrl: (token: string, mailbox?: StudioMailboxAddress) =>
    request<{ url: string; redirectUri: string }>(
      `/api/mail/oauth/url${mailbox ? `?mailbox=${encodeURIComponent(mailbox)}` : ''}`,
      {},
      token
    ),
  getMailMessages: (
    token: string,
    options?: {
      mailbox?: 'all' | StudioMailboxAddress;
      folder?: MailFolderName;
      search?: string;
      start?: number;
      limit?: number;
    }
  ) => {
    const qs = new URLSearchParams();
    if (options?.mailbox) qs.set('mailbox', options.mailbox);
    if (options?.folder) qs.set('folder', options.folder);
    if (options?.search?.trim()) qs.set('search', options.search.trim());
    if (options?.start) qs.set('start', String(options.start));
    if (options?.limit) qs.set('limit', String(options.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      configured: boolean;
      region: string;
      warning: string | null;
      messages: MailMessageSummary[];
    }>(`/api/mail/messages${suffix}`, {}, token);
  },
  getMailMessageDetail: (
    accountId: string,
    folderId: string,
    messageId: string,
    token: string
  ) =>
    request<{ message: MailMessageDetail }>(
      `/api/mail/messages/${encodeURIComponent(accountId)}/${encodeURIComponent(
        folderId
      )}/${encodeURIComponent(messageId)}`,
      {},
      token
    ),
  sendMail: (
    payload: {
      fromAddress: StudioMailboxAddress;
      toAddress: string;
      ccAddress?: string;
      subject: string;
      content: string;
    },
    token: string
  ) =>
    request<{ sent: boolean; messageId: string | null }>(
      '/api/mail/send',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  replyMail: (
    payload: {
      accountId: string;
      messageId: string;
      action?: 'Reply' | 'ReplyAll';
      fromAddress: StudioMailboxAddress;
      toAddress: string;
      ccAddress?: string;
      subject: string;
      content: string;
    },
    token: string
  ) =>
    request<{ sent: boolean; messageId: string | null }>(
      '/api/mail/reply',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
};
