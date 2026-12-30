import { pool } from './db/pool.js';

export const STUDIO_MAILBOXES = [
  'hello@gladstudio.net',
  'contact@gladstudio.net',
] as const;

export const ZOHO_OAUTH_SCOPES =
  'ZohoMail.accounts.READ,ZohoMail.folders.READ,ZohoMail.messages.ALL';

export type StudioMailboxAddress = (typeof STUDIO_MAILBOXES)[number];
export type MailFolderName = 'Inbox' | 'Sent' | 'Drafts' | 'Trash';

export interface ZohoMailConfig {
  configured: boolean;
  region: string;
  accountsBaseUrl: string;
  mailBaseUrl: string;
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasDefaultRefreshToken: boolean;
  hasHelloRefreshToken: boolean;
  hasContactRefreshToken: boolean;
}

export interface MailboxBinding {
  address: StudioMailboxAddress;
  configured: boolean;
  accountId: string | null;
  displayName: string;
  sendFromAddress: string;
  mode: 'dedicated' | 'alias' | 'unconfigured';
}

export interface ZohoFolderInfo {
  folderId: string;
  folderName: string;
  folderType: string;
  unreadCount: number;
  messageCount: number;
}

export interface ZohoAttachmentInfo {
  attachmentId: string;
  attachmentName: string;
  attachmentSize: number;
}

export interface ZohoMailSummary {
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

export interface ZohoMailDetail extends ZohoMailSummary {
  htmlContent: string;
  textContent: string;
  attachments: ZohoAttachmentInfo[];
}

interface TokenCacheEntry {
  accessToken: string;
  expiresAt: number;
}

interface StoredDbTokenRow {
  mailbox_email: string;
  account_id: string;
  region: string;
  refresh_token: string;
  display_name: string;
  aliases: string[];
}

interface ZohoRawAccount {
  accountId?: string | number;
  primaryEmailAddress?: string;
  accountDisplayName?: string;
  incomingUserName?: string;
  emailAddress?: Array<{ mailId?: string; isAlias?: boolean } | string>;
  sendMailDetails?: Array<{ fromAddress?: string; displayName?: string }>;
}

interface ZohoRawFolder {
  folderId?: string | number;
  folderName?: string;
  folderType?: string;
  unreadMessageCount?: number | string;
  messageCount?: number | string;
}

interface ZohoRawMessage {
  messageId?: string | number;
  folderId?: string | number;
  threadId?: string | number;
  subject?: string;
  sender?: string;
  fromAddress?: string;
  toAddress?: string;
  ccAddress?: string;
  summary?: string;
  receivedTime?: string | number;
  sentDateInGMT?: string | number;
  status?: string | number;
  status2?: string | number;
  hasAttachment?: string | number | boolean;
}

const tokenCache = new Map<string, TokenCacheEntry>();
const foldersCache = new Map<
  string,
  { expiresAt: number; folders: ZohoFolderInfo[] }
>();

const REQUEST_TIMEOUT_MS = 15_000;

function normalizeRegion(raw: string | undefined): string {
  const cleaned = (raw ?? 'in').trim().replace(/^\.+/, '').toLowerCase();
  return cleaned || 'in';
}

export function getZohoMailConfig(): ZohoMailConfig {
  const region = normalizeRegion(process.env.ZOHO_REGION);
  const accountsBaseUrl = (
    process.env.ZOHO_ACCOUNTS_URL?.trim() || `https://accounts.zoho.${region}`
  ).replace(/\/+$/, '');
  const mailBaseUrl = (
    process.env.ZOHO_MAIL_BASE_URL?.trim() || `https://mail.zoho.${region}`
  ).replace(/\/+$/, '');

  const hasClientId = Boolean(process.env.ZOHO_CLIENT_ID?.trim());
  const hasClientSecret = Boolean(process.env.ZOHO_CLIENT_SECRET?.trim());
  const hasDefaultRefreshToken = Boolean(process.env.ZOHO_REFRESH_TOKEN?.trim());
  const hasHelloRefreshToken = Boolean(process.env.ZOHO_REFRESH_TOKEN_HELLO?.trim());
  const hasContactRefreshToken = Boolean(process.env.ZOHO_REFRESH_TOKEN_CONTACT?.trim());

  const configured =
    hasClientId &&
    hasClientSecret &&
    (hasDefaultRefreshToken || hasHelloRefreshToken || hasContactRefreshToken);

  return {
    configured,
    region,
    accountsBaseUrl,
    mailBaseUrl,
    hasClientId,
    hasClientSecret,
    hasDefaultRefreshToken,
    hasHelloRefreshToken,
    hasContactRefreshToken,
  };
}

function getRefreshTokenForMailbox(address?: StudioMailboxAddress): string | null {
  if (address === 'hello@gladstudio.net' && process.env.ZOHO_REFRESH_TOKEN_HELLO?.trim()) {
    return process.env.ZOHO_REFRESH_TOKEN_HELLO.trim();
  }
  if (address === 'contact@gladstudio.net' && process.env.ZOHO_REFRESH_TOKEN_CONTACT?.trim()) {
    return process.env.ZOHO_REFRESH_TOKEN_CONTACT.trim();
  }
  return process.env.ZOHO_REFRESH_TOKEN?.trim() || null;
}

async function listDbStoredTokens(): Promise<StoredDbTokenRow[]> {
  try {
    const res = await pool.query<StoredDbTokenRow>(
      `SELECT mailbox_email, account_id, region, refresh_token, display_name, aliases
       FROM zoho_mail_tokens
       ORDER BY updated_at DESC`
    );
    return res.rows;
  } catch {
    return [];
  }
}

export function buildZohoOAuthAuthorizeUrl(params: {
  redirectUri: string;
  state: string;
  loginHint?: string;
}): string {
  const cfg = getZohoMailConfig();
  const clientId = process.env.ZOHO_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error('ZOHO_CLIENT_ID is not configured');
  }
  const qs = new URLSearchParams({
    scope: ZOHO_OAUTH_SCOPES,
    client_id: clientId,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    redirect_uri: params.redirectUri,
    state: params.state,
  });
  if (params.loginHint) {
    qs.set('login_id', params.loginHint);
  }
  return `${cfg.accountsBaseUrl}/oauth/v2/auth?${qs.toString()}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getAccessToken(refreshToken: string): Promise<string> {
  const cfg = getZohoMailConfig();
  const clientId = process.env.ZOHO_CLIENT_ID?.trim();
  const clientSecret = process.env.ZOHO_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Zoho Mail OAuth credentials are not configured');
  }

  const cached = tokenCache.get(refreshToken);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.accessToken;
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
  });

  const res = await fetchWithTimeout(`${cfg.accountsBaseUrl}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };

  if (!res.ok || !json.access_token) {
    throw new Error(
      json.error
        ? `Zoho OAuth error: ${json.error}`
        : `Zoho OAuth token refresh failed (${res.status})`
    );
  }

  const ttlMs = Math.max(300, Number(json.expires_in ?? 3600)) * 1000;
  tokenCache.set(refreshToken, {
    accessToken: json.access_token,
    expiresAt: Date.now() + ttlMs,
  });
  return json.access_token;
}

async function zohoApiRequest<T>(
  path: string,
  refreshToken: string,
  init: RequestInit = {}
): Promise<T> {
  const cfg = getZohoMailConfig();
  const token = await getAccessToken(refreshToken);

  const run = async (bearer: string) =>
    fetchWithTimeout(`${cfg.mailBaseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Zoho-oauthtoken ${bearer}`,
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...((init.headers as Record<string, string>) ?? {}),
      },
    });

  let res = await run(token);
  if (res.status === 401) {
    tokenCache.delete(refreshToken);
    const freshToken = await getAccessToken(refreshToken);
    res = await run(freshToken);
  }

  const json = (await res.json().catch(() => ({}))) as {
    data?: T;
    status?: { code?: number; description?: string };
    errorCode?: string;
    message?: string;
  };

  if (!res.ok) {
    const detail =
      json.status?.description ||
      json.message ||
      json.errorCode ||
      `Zoho Mail API error (${res.status})`;
    throw new Error(detail);
  }

  return (json.data !== undefined ? json.data : json) as T;
}

function collectAccountAddresses(acc: ZohoRawAccount): string[] {
  const set = new Set<string>();
  const add = (val: string | undefined) => {
    const cleaned = val?.trim().toLowerCase();
    if (cleaned && cleaned.includes('@')) set.add(cleaned);
  };
  add(acc.primaryEmailAddress);
  add(acc.incomingUserName);
  if (Array.isArray(acc.emailAddress)) {
    for (const item of acc.emailAddress) {
      add(typeof item === 'string' ? item : item?.mailId);
    }
  }
  if (Array.isArray(acc.sendMailDetails)) {
    for (const detail of acc.sendMailDetails) {
      add(detail?.fromAddress);
    }
  }
  return Array.from(set);
}

function accountOwnsAddress(acc: ZohoRawAccount, address: string): boolean {
  return collectAccountAddresses(acc).includes(address.toLowerCase());
}

export async function completeZohoOAuthCallback(params: {
  code: string;
  redirectUri: string;
  accountsServer?: string;
  location?: string;
}): Promise<{
  primaryEmail: string;
  accountId: string;
  aliases: string[];
  region: string;
}> {
  const cfg = getZohoMailConfig();
  const clientId = process.env.ZOHO_CLIENT_ID?.trim();
  const clientSecret = process.env.ZOHO_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET not configured on server');
  }

  const region = normalizeRegion(params.location || cfg.region);
  const accountsUrl = (
    params.accountsServer?.trim() || `https://accounts.zoho.${region}`
  ).replace(/\/+$/, '');
  const mailUrl = `https://mail.zoho.${region}`;

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: params.redirectUri,
    code: params.code,
  });

  const tokenRes = await fetchWithTimeout(`${accountsUrl}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  };

  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(
      tokenJson.error
        ? `Zoho OAuth exchange failed: ${tokenJson.error}`
        : `Zoho OAuth exchange failed (${tokenRes.status})`
    );
  }

  if (!tokenJson.refresh_token) {
    throw new Error(
      'Zoho did not return a refresh_token. Revoke previous app consent in Zoho Accounts or ensure prompt=consent.'
    );
  }

  const accRes = await fetchWithTimeout(`${mailUrl}/api/accounts`, {
    headers: {
      Authorization: `Zoho-oauthtoken ${tokenJson.access_token}`,
      Accept: 'application/json',
    },
  });
  const accJson = (await accRes.json().catch(() => ({}))) as {
    data?: ZohoRawAccount[];
  };
  const accounts = Array.isArray(accJson.data) ? accJson.data : [];
  if (accounts.length === 0 || !accounts[0]?.accountId) {
    throw new Error('Authorized Zoho account has no Zoho Mail mailbox enabled');
  }

  const primary = accounts[0];
  const accountId = String(primary.accountId);
  const aliases = collectAccountAddresses(primary);
  const primaryEmail = (
    primary.primaryEmailAddress ||
    aliases[0] ||
    'hello@gladstudio.net'
  )
    .trim()
    .toLowerCase();
  const displayName = primary.accountDisplayName?.trim() || primaryEmail;

  await pool.query(
    `INSERT INTO zoho_mail_tokens (mailbox_email, account_id, region, refresh_token, display_name, aliases, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (mailbox_email) DO UPDATE
     SET account_id = EXCLUDED.account_id,
         region = EXCLUDED.region,
         refresh_token = EXCLUDED.refresh_token,
         display_name = EXCLUDED.display_name,
         aliases = EXCLUDED.aliases,
         updated_at = NOW()`,
    [
      primaryEmail,
      accountId,
      region,
      tokenJson.refresh_token,
      displayName,
      aliases,
    ]
  );

  tokenCache.set(tokenJson.refresh_token, {
    accessToken: tokenJson.access_token,
    expiresAt: Date.now() + Math.max(300, Number(tokenJson.expires_in ?? 3600)) * 1000,
  });

  return { primaryEmail, accountId, aliases, region };
}

interface ResolvedAccountBinding {
  mailbox: StudioMailboxAddress;
  accountId: string;
  refreshToken: string;
  displayName: string;
  mode: 'dedicated' | 'alias';
}

async function resolveBindings(): Promise<{
  bindings: ResolvedAccountBinding[];
  hasCredentials: boolean;
  warning: string | null;
}> {
  const cfg = getZohoMailConfig();
  const dbTokens = await listDbStoredTokens();
  const hasCredentials =
    cfg.hasClientId &&
    cfg.hasClientSecret &&
    (cfg.configured || dbTokens.length > 0);

  if (!hasCredentials) {
    return {
      bindings: [],
      hasCredentials: false,
      warning:
        'Authorize Zoho Mail for hello@gladstudio.net and contact@gladstudio.net to enable live inbox sync and sending.',
    };
  }

  const bindings: ResolvedAccountBinding[] = [];

  // 1. Prefer tokens persisted via OAuth callback in PostgreSQL
  if (dbTokens.length > 0) {
    for (const mailbox of STUDIO_MAILBOXES) {
      const needle = mailbox.toLowerCase();
      const exact = dbTokens.find((row) => row.mailbox_email.toLowerCase() === needle);
      const aliased =
        exact ??
        dbTokens.find((row) =>
          row.aliases.some((a) => a.toLowerCase() === needle)
        );

      if (aliased) {
        bindings.push({
          mailbox,
          accountId: aliased.account_id,
          refreshToken: aliased.refresh_token,
          displayName:
            aliased.display_name ||
            (mailbox === 'hello@gladstudio.net' ? 'GLAD Hello' : 'GLAD Contact'),
          mode:
            aliased.mailbox_email.toLowerCase() === needle ? 'dedicated' : 'alias',
        });
      }
    }
    return { bindings, hasCredentials: true, warning: null };
  }

  // 2. Fallback to env-supplied refresh tokens
  const tokenList = Array.from(
    new Set(
      [
        process.env.ZOHO_REFRESH_TOKEN?.trim(),
        process.env.ZOHO_REFRESH_TOKEN_HELLO?.trim(),
        process.env.ZOHO_REFRESH_TOKEN_CONTACT?.trim(),
      ].filter((v): v is string => Boolean(v))
    )
  );

  const accountsByToken = new Map<string, ZohoRawAccount[]>();
  const errors: string[] = [];

  for (const rt of tokenList) {
    try {
      const list = await zohoApiRequest<ZohoRawAccount[]>('/api/accounts', rt);
      accountsByToken.set(rt, Array.isArray(list) ? list : []);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Unable to fetch Zoho accounts');
    }
  }

  for (const mailbox of STUDIO_MAILBOXES) {
    const preferredToken = getRefreshTokenForMailbox(mailbox);
    const explicitId =
      mailbox === 'hello@gladstudio.net'
        ? process.env.ZOHO_ACCOUNT_ID_HELLO?.trim()
        : process.env.ZOHO_ACCOUNT_ID_CONTACT?.trim();

    let chosenAccount: ZohoRawAccount | undefined;
    let chosenToken: string | undefined;

    if (preferredToken) {
      const poolAccounts = accountsByToken.get(preferredToken) ?? [];
      if (explicitId) {
        chosenAccount = poolAccounts.find(
          (a) => String(a.accountId ?? '') === explicitId
        );
      }
      if (!chosenAccount) {
        chosenAccount = poolAccounts.find((a) => accountOwnsAddress(a, mailbox));
      }
      if (!chosenAccount && poolAccounts.length > 0) {
        chosenAccount = poolAccounts[0];
      }
      if (chosenAccount) {
        chosenToken = preferredToken;
      }
    }

    if (!chosenAccount) {
      for (const [rt, list] of accountsByToken.entries()) {
        const hit = explicitId
          ? list.find((a) => String(a.accountId ?? '') === explicitId)
          : list.find((a) => accountOwnsAddress(a, mailbox));
        if (hit) {
          chosenAccount = hit;
          chosenToken = rt;
          break;
        }
      }
    }

    if (chosenAccount?.accountId && chosenToken) {
      const isPrimary =
        chosenAccount.primaryEmailAddress?.toLowerCase() === mailbox.toLowerCase();
      bindings.push({
        mailbox,
        accountId: String(chosenAccount.accountId),
        refreshToken: chosenToken,
        displayName:
          chosenAccount.accountDisplayName ||
          (mailbox === 'hello@gladstudio.net' ? 'GLAD Hello' : 'GLAD Contact'),
        mode: isPrimary ? 'dedicated' : 'alias',
      });
    }
  }

  return {
    bindings,
    hasCredentials: true,
    warning: bindings.length === 0 && errors.length > 0 ? errors[0] : null,
  };
}

async function getFoldersForAccount(
  accountId: string,
  refreshToken: string
): Promise<ZohoFolderInfo[]> {
  const cached = foldersCache.get(accountId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.folders;
  }

  const raw = await zohoApiRequest<ZohoRawFolder[]>(
    `/api/accounts/${encodeURIComponent(accountId)}/folders`,
    refreshToken
  );

  const folders: ZohoFolderInfo[] = (Array.isArray(raw) ? raw : []).map((f) => ({
    folderId: String(f.folderId ?? ''),
    folderName: f.folderName || 'Folder',
    folderType: (f.folderType || f.folderName || '').toLowerCase(),
    unreadCount: Number(f.unreadMessageCount ?? 0),
    messageCount: Number(f.messageCount ?? 0),
  }));

  foldersCache.set(accountId, {
    expiresAt: Date.now() + 5 * 60_000,
    folders,
  });
  return folders;
}

function findFolder(
  folders: ZohoFolderInfo[],
  target: MailFolderName
): ZohoFolderInfo | null {
  const needle = target.toLowerCase();
  return (
    folders.find((f) => f.folderName.toLowerCase() === needle) ??
    folders.find((f) => f.folderType.includes(needle)) ??
    folders[0] ??
    null
  );
}

function stripAddressText(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
}

function parseTimestamp(raw: string | number | undefined): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  const d = !Number.isNaN(num) && num > 1_000_000_000 ? new Date(num) : new Date(String(raw));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function inferMailbox(
  msg: ZohoRawMessage,
  fallback: StudioMailboxAddress
): StudioMailboxAddress {
  const haystack = `${msg.toAddress ?? ''} ${msg.ccAddress ?? ''} ${msg.fromAddress ?? ''}`.toLowerCase();
  const hasContact = haystack.includes('contact@gladstudio.net');
  const hasHello = haystack.includes('hello@gladstudio.net');
  if (hasContact && !hasHello) return 'contact@gladstudio.net';
  if (hasHello && !hasContact) return 'hello@gladstudio.net';
  return fallback;
}

function messageMatchesMailbox(
  msg: ZohoRawMessage,
  mailbox: StudioMailboxAddress
): boolean {
  const haystack = `${msg.toAddress ?? ''} ${msg.ccAddress ?? ''} ${msg.fromAddress ?? ''}`.toLowerCase();
  return haystack.includes(mailbox.toLowerCase());
}

export function htmlToReadableText(html: string): string {
  if (!html) return '';
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>\s*<(td|th)[^>]*>/gi, ': ')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'");

  return stripped
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n')
    .replace(/^(•\s*\n)+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function getZohoMailStatus(): Promise<{
  configured: boolean;
  region: string;
  mailboxes: MailboxBinding[];
  warning: string | null;
}> {
  const cfg = getZohoMailConfig();
  const { bindings, hasCredentials, warning } = await resolveBindings();

  if (!hasCredentials || bindings.length === 0) {
    return {
      configured: false,
      region: cfg.region,
      mailboxes: STUDIO_MAILBOXES.map((address) => ({
        address,
        configured: false,
        accountId: null,
        displayName:
          address === 'hello@gladstudio.net' ? 'GLAD Hello' : 'GLAD Contact',
        sendFromAddress: address,
        mode: 'unconfigured',
      })),
      warning:
        warning ||
        'Authorize Zoho Mail for hello@gladstudio.net and contact@gladstudio.net.',
    };
  }

  const mailboxes: MailboxBinding[] = STUDIO_MAILBOXES.map((address) => {
    const match = bindings.find((b) => b.mailbox === address);
    if (!match) {
      return {
        address,
        configured: false,
        accountId: null,
        displayName:
          address === 'hello@gladstudio.net' ? 'GLAD Hello' : 'GLAD Contact',
        sendFromAddress: address,
        mode: 'unconfigured',
      };
    }
    return {
      address,
      configured: true,
      accountId: match.accountId,
      displayName: match.displayName,
      sendFromAddress: address,
      mode: match.mode,
    };
  });

  return {
    configured: bindings.length > 0,
    region: cfg.region,
    mailboxes,
    warning,
  };
}

export async function listZohoMessages(params: {
  mailbox?: 'all' | StudioMailboxAddress;
  folder?: MailFolderName;
  search?: string;
  start?: number;
  limit?: number;
}): Promise<{
  configured: boolean;
  region: string;
  warning: string | null;
  messages: ZohoMailSummary[];
}> {
  const cfg = getZohoMailConfig();
  const mailboxFilter = params.mailbox ?? 'all';
  const folderName = params.folder ?? 'Inbox';
  const search = params.search?.trim() ?? '';
  const start = Math.max(1, params.start ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 25));

  const { bindings, hasCredentials, warning } = await resolveBindings();
  if (!hasCredentials || bindings.length === 0) {
    return {
      configured: false,
      region: cfg.region,
      warning:
        warning ||
        'Zoho Mail is not connected yet. Authorize your Zoho account to sync messages.',
      messages: [],
    };
  }

  const selectedBindings =
    mailboxFilter === 'all'
      ? bindings
      : bindings.filter((b) => b.mailbox === mailboxFilter);

  const uniqueAccounts = new Map<string, ResolvedAccountBinding>();
  for (const b of selectedBindings) {
    if (!uniqueAccounts.has(b.accountId)) {
      uniqueAccounts.set(b.accountId, b);
    }
  }

  const sharedAccountMode = uniqueAccounts.size === 1 && bindings.length > 1;

  const perAccountLists = await Promise.all(
    Array.from(uniqueAccounts.values()).map(async (binding) => {
      const folders = await getFoldersForAccount(
        binding.accountId,
        binding.refreshToken
      );
      const folder = findFolder(folders, folderName);
      if (!folder) return [] as ZohoMailSummary[];

      const query = new URLSearchParams({
        start: String(start),
        limit: String(limit),
      });

      let endpoint: string;
      if (search) {
        query.set('searchKey', `entire:${search}`);
        endpoint = `/api/accounts/${encodeURIComponent(
          binding.accountId
        )}/messages/search?${query.toString()}`;
      } else {
        query.set('folderId', folder.folderId);
        endpoint = `/api/accounts/${encodeURIComponent(
          binding.accountId
        )}/messages/view?${query.toString()}`;
      }

      const rawList = await zohoApiRequest<ZohoRawMessage[]>(
        endpoint,
        binding.refreshToken
      );

      const list = Array.isArray(rawList) ? rawList : [];
      const mapped: ZohoMailSummary[] = [];
      for (const item of list) {
        if (
          mailboxFilter !== 'all' &&
          sharedAccountMode &&
          !messageMatchesMailbox(item, mailboxFilter)
        ) {
          continue;
        }

        const resolvedMailbox =
          mailboxFilter !== 'all'
            ? mailboxFilter
            : inferMailbox(item, binding.mailbox);

        const statusFlag = String(item.status ?? item.status2 ?? '');
        const isUnread = statusFlag === '0' || statusFlag.toLowerCase() === 'unread';

        mapped.push({
          messageId: String(item.messageId ?? ''),
          folderId: String(item.folderId ?? folder.folderId),
          accountId: binding.accountId,
          threadId: item.threadId ? String(item.threadId) : null,
          mailbox: resolvedMailbox,
          folderName: folder.folderName,
          subject: (item.subject || '(No subject)').trim(),
          senderName: stripAddressText(item.sender || item.fromAddress || 'Unknown'),
          fromAddress: stripAddressText(item.fromAddress),
          toAddress: stripAddressText(item.toAddress),
          ccAddress: stripAddressText(item.ccAddress),
          summary: (item.summary || '').trim(),
          receivedTime: parseTimestamp(item.receivedTime ?? item.sentDateInGMT),
          isUnread,
          hasAttachment:
            item.hasAttachment === true ||
            item.hasAttachment === 1 ||
            item.hasAttachment === '1',
        });
      }
      return mapped;
    })
  );

  const allMessages: ZohoMailSummary[] = perAccountLists.flat();

  allMessages.sort((a, b) => {
    const ta = a.receivedTime ? new Date(a.receivedTime).getTime() : 0;
    const tb = b.receivedTime ? new Date(b.receivedTime).getTime() : 0;
    return tb - ta;
  });

  return {
    configured: true,
    region: cfg.region,
    warning: null,
    messages: allMessages.slice(0, limit),
  };
}

export async function getZohoMessageDetail(params: {
  accountId: string;
  folderId: string;
  messageId: string;
  markRead?: boolean;
}): Promise<ZohoMailDetail> {
  const { bindings } = await resolveBindings();
  const binding =
    bindings.find((b) => b.accountId === params.accountId) ?? bindings[0];
  if (!binding) {
    throw new Error('Zoho Mail account not found');
  }

  const base = `/api/accounts/${encodeURIComponent(
    params.accountId
  )}/folders/${encodeURIComponent(params.folderId)}/messages/${encodeURIComponent(
    params.messageId
  )}`;

  const [contentRes, detailsRes] = await Promise.allSettled([
    zohoApiRequest<{ content?: string } & ZohoRawMessage>(
      `${base}/content`,
      binding.refreshToken
    ),
    zohoApiRequest<
      ZohoRawMessage & {
        attachments?: Array<{
          attachmentId?: string | number;
          attachmentName?: string;
          attachmentSize?: number | string;
        }>;
      }
    >(`${base}/details`, binding.refreshToken),
  ]);

  if (contentRes.status === 'rejected' && detailsRes.status === 'rejected') {
    throw contentRes.reason instanceof Error
      ? contentRes.reason
      : new Error('Unable to load email content');
  }

  const contentObj =
    contentRes.status === 'fulfilled'
      ? contentRes.value
      : ({} as { content?: string } & ZohoRawMessage);
  const detailObj =
    detailsRes.status === 'fulfilled' ? detailsRes.value : ({} as ZohoRawMessage);

  const merged: ZohoRawMessage = { ...contentObj, ...detailObj };
  const htmlContent = contentObj.content ?? '';

  if (params.markRead) {
    zohoApiRequest(
      `/api/accounts/${encodeURIComponent(params.accountId)}/updatemessage`,
      binding.refreshToken,
      {
        method: 'PUT',
        body: JSON.stringify({
          mode: 'markAsRead',
          messageId: [params.messageId],
        }),
      }
    ).catch(() => {});
  }

  const rawAttachments =
    detailsRes.status === 'fulfilled' && Array.isArray(detailsRes.value.attachments)
      ? detailsRes.value.attachments
      : [];

  return {
    messageId: params.messageId,
    folderId: params.folderId,
    accountId: params.accountId,
    threadId: merged.threadId ? String(merged.threadId) : null,
    mailbox: inferMailbox(merged, binding.mailbox),
    folderName: 'Inbox',
    subject: (merged.subject || '(No subject)').trim(),
    senderName: stripAddressText(merged.sender || merged.fromAddress || 'Unknown'),
    fromAddress: stripAddressText(merged.fromAddress),
    toAddress: stripAddressText(merged.toAddress),
    ccAddress: stripAddressText(merged.ccAddress),
    summary: (merged.summary || '').trim(),
    receivedTime: parseTimestamp(merged.receivedTime ?? merged.sentDateInGMT),
    isUnread: false,
    hasAttachment: rawAttachments.length > 0,
    htmlContent,
    textContent: htmlToReadableText(htmlContent) || (merged.summary || '').trim(),
    attachments: rawAttachments.map((att) => ({
      attachmentId: String(att.attachmentId ?? ''),
      attachmentName: att.attachmentName || 'Attachment',
      attachmentSize: Number(att.attachmentSize ?? 0),
    })),
  };
}

export async function sendZohoMessage(params: {
  fromAddress: StudioMailboxAddress;
  toAddress: string;
  ccAddress?: string;
  subject: string;
  content: string;
}): Promise<{ sent: boolean; messageId: string | null }> {
  const { bindings } = await resolveBindings();
  const binding =
    bindings.find((b) => b.mailbox === params.fromAddress) ?? bindings[0];
  if (!binding) {
    throw new Error('Zoho Mail is not connected');
  }

  const data = await zohoApiRequest<{ messageId?: string | number }>(
    `/api/accounts/${encodeURIComponent(binding.accountId)}/messages`,
    binding.refreshToken,
    {
      method: 'POST',
      body: JSON.stringify({
        fromAddress: params.fromAddress,
        toAddress: params.toAddress.trim(),
        ...(params.ccAddress?.trim()
          ? { ccAddress: params.ccAddress.trim() }
          : {}),
        subject: params.subject.trim(),
        content: params.content,
        mailFormat: 'plaintext',
      }),
    }
  );

  return {
    sent: true,
    messageId: data?.messageId ? String(data.messageId) : null,
  };
}

export async function replyZohoMessage(params: {
  accountId: string;
  messageId: string;
  action?: 'Reply' | 'ReplyAll';
  fromAddress: StudioMailboxAddress;
  toAddress: string;
  ccAddress?: string;
  subject: string;
  content: string;
}): Promise<{ sent: boolean; messageId: string | null }> {
  const { bindings } = await resolveBindings();
  const binding =
    bindings.find((b) => b.accountId === params.accountId) ??
    bindings.find((b) => b.mailbox === params.fromAddress) ??
    bindings[0];
  if (!binding) {
    throw new Error('Zoho Mail is not connected');
  }

  const data = await zohoApiRequest<{ messageId?: string | number }>(
    `/api/accounts/${encodeURIComponent(
      binding.accountId
    )}/messages/${encodeURIComponent(params.messageId)}`,
    binding.refreshToken,
    {
      method: 'POST',
      body: JSON.stringify({
        action: params.action ?? 'Reply',
        fromAddress: params.fromAddress,
        toAddress: params.toAddress.trim(),
        ...(params.ccAddress?.trim()
          ? { ccAddress: params.ccAddress.trim() }
          : {}),
        subject: params.subject.trim(),
        content: params.content,
        mailFormat: 'plaintext',
      }),
    }
  );

  return {
    sent: true,
    messageId: data?.messageId ? String(data.messageId) : null,
  };
}
