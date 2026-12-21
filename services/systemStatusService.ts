import { getGitHubConfig, getActiveFolderAndFile } from './githubService';

export const STATUS_CHECK_INTERVAL_MS = 5 * 60 * 1000;
export const STATUS_CHECK_COOLDOWN_MS = 30 * 1000;
export const STATUS_TIMEOUT_MS = 15 * 1000;
export const TOKEN_EXPIRY_WARNING_DAYS = 14;
export const RATE_LIMIT_WARNING_THRESHOLD = 100;
export const STORAGE_LIMIT_BYTES = 5 * 1024 * 1024;
export const STORAGE_WARNING_RATIO = 0.8;

export const TOKEN_EXPIRY_STORAGE_KEY = 'arms_token_expiry_date';
export const LAST_SYNC_SUCCESS_KEY = 'arms_last_sync_success_at';
export const LAST_SYNC_FAILED_KEY = 'arms_last_sync_failed';

export type HealthSeverity = 'ok' | 'warning' | 'problem' | 'neutral';

export type GitHubRepoStatusCode =
  | 'NOT_CONFIGURED'
  | 'OFFLINE'
  | 'OK'
  | 'UNAUTHORIZED'
  | 'RATE_LIMIT'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'ERROR';

export type DataFileStatusCode =
  | 'SKIPPED'
  | 'OK'
  | 'NOT_FOUND'
  | 'READ_ERROR';

export interface RemoteHealthSnapshot {
  checkedAt: number | null;
  configured: boolean;
  repoStatus: GitHubRepoStatusCode;
  canPush: boolean | null;
  syncEnabled: boolean;
  fileStatus: DataFileStatusCode;
  rateLimitRemaining: number | null;
  tokenExpiryDate: string | null;
  tokenExpirySource: 'header' | 'manual' | null;
}

export interface LocalStorageUsage {
  bytes: number;
  ratio: number;
  percent: number;
  isWarning: boolean;
}

export interface LastSyncStatus {
  lastSuccessAt: string | null;
  lastFailed: boolean;
}

let inFlight = false;
let lastAttemptAt = 0;
let cachedFileEtagPath = '';
let cachedFileEtag: string | null = null;
let lastSnapshot: RemoteHealthSnapshot | null = null;

export const getLastRemoteHealthSnapshot = (): RemoteHealthSnapshot | null => lastSnapshot;

export const readManualTokenExpiry = (): string | null => {
  try {
    const val = (localStorage.getItem(TOKEN_EXPIRY_STORAGE_KEY) || '').trim();
    return val || null;
  } catch {
    return null;
  }
};

export const readLastSyncStatus = (): LastSyncStatus => {
  try {
    const lastSuccessAt = localStorage.getItem(LAST_SYNC_SUCCESS_KEY) || null;
    const lastFailed = localStorage.getItem(LAST_SYNC_FAILED_KEY) === 'true';
    return { lastSuccessAt, lastFailed };
  } catch {
    return { lastSuccessAt: null, lastFailed: false };
  }
};

export const estimateAppLocalStorageUsage = (): LocalStorageUsage => {
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (!key.startsWith('arms_')) continue;
      const val = localStorage.getItem(key) || '';
      bytes += (key.length + val.length) * 2;
    }
  } catch {
    bytes = 0;
  }
  const ratio = bytes / STORAGE_LIMIT_BYTES;
  const percent = Math.min(100, Math.round(ratio * 100));
  return {
    bytes,
    ratio,
    percent,
    isWarning: ratio > STORAGE_WARNING_RATIO
  };
};

export const getDaysUntilExpiry = (expiryRaw: string): number | null => {
  const datePart = expiryRaw.trim().slice(0, 10);
  const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    const parsed = new Date(expiryRaw);
    if (Number.isNaN(parsed.getTime())) return null;
    const now = new Date();
    const diffMs = parsed.getTime() - now.getTime();
    return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  }
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999);
  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  return Math.floor(diffMs / (24 * 60 * 60 * 1000));
};

const fetchWithTimeout = async (url: string, init: RequestInit): Promise<Response> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), STATUS_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
};

const parseRateLimitHeader = (res: Response): number | null => {
  const raw = res.headers.get('x-ratelimit-remaining');
  if (raw === null || raw.trim() === '') return null;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

const parseExpiryHeader = (res: Response): string | null => {
  try {
    const raw = res.headers.get('github-authentication-token-expiration');
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
};

export const runGitHubHealthCheck = async (options?: {
  respectCooldown?: boolean;
}): Promise<RemoteHealthSnapshot | null> => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return null;
  if (typeof document !== 'undefined' && document.hidden) return null;
  if (inFlight) return lastSnapshot;

  const now = Date.now();
  if (options?.respectCooldown && lastAttemptAt > 0 && now - lastAttemptAt < STATUS_CHECK_COOLDOWN_MS) {
    return lastSnapshot;
  }

  const config = getGitHubConfig();
  const isConfigured = Boolean(
    config &&
    config.enabled &&
    config.owner?.trim() &&
    config.repo?.trim() &&
    config.token?.trim()
  );

  if (!isConfigured) {
    const manualExpiry = readManualTokenExpiry();
    const snapshot: RemoteHealthSnapshot = {
      checkedAt: now,
      configured: false,
      repoStatus: 'NOT_CONFIGURED',
      canPush: null,
      syncEnabled: Boolean(config?.enabled),
      fileStatus: 'SKIPPED',
      rateLimitRemaining: null,
      tokenExpiryDate: manualExpiry,
      tokenExpirySource: manualExpiry ? 'manual' : null
    };
    lastSnapshot = snapshot;
    lastAttemptAt = now;
    return snapshot;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const manualExpiry = readManualTokenExpiry();
    const snapshot: RemoteHealthSnapshot = {
      checkedAt: now,
      configured: true,
      repoStatus: 'OFFLINE',
      canPush: null,
      syncEnabled: true,
      fileStatus: 'SKIPPED',
      rateLimitRemaining: null,
      tokenExpiryDate: manualExpiry,
      tokenExpirySource: manualExpiry ? 'manual' : null
    };
    lastSnapshot = snapshot;
    lastAttemptAt = now;
    return snapshot;
  }

  inFlight = true;
  lastAttemptAt = now;

  const owner = config.owner.trim();
  const repo = config.repo.trim();
  const token = config.token.trim();

  let repoStatus: GitHubRepoStatusCode = 'ERROR';
  let canPush: boolean | null = null;
  let fileStatus: DataFileStatusCode = 'SKIPPED';
  let rateLimitRemaining: number | null = null;
  let headerExpiry: string | null = null;

  try {
    const repoRes = await fetchWithTimeout(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    rateLimitRemaining = parseRateLimitHeader(repoRes);
    headerExpiry = parseExpiryHeader(repoRes);

    if (repoRes.ok) {
      repoStatus = 'OK';
      try {
        const repoJson = await repoRes.json();
        if (repoJson?.permissions && typeof repoJson.permissions.push === 'boolean') {
          canPush = repoJson.permissions.push;
        }
      } catch {
        // Leave canPush null if body cannot be parsed
      }
    } else if (repoRes.status === 401) {
      repoStatus = 'UNAUTHORIZED';
    } else if (repoRes.status === 403) {
      repoStatus = rateLimitRemaining === 0 ? 'RATE_LIMIT' : 'FORBIDDEN';
    } else if (repoRes.status === 404) {
      repoStatus = 'NOT_FOUND';
    } else {
      repoStatus = 'ERROR';
    }

    if (repoStatus === 'OK') {
      let targetPath = (config.path || '').trim();
      if (!targetPath || targetPath === 'arms_db.json') {
        const { folder, filename } = await getActiveFolderAndFile(config);
        targetPath = `${folder}/${filename}`;
      }

      if (cachedFileEtagPath !== targetPath) {
        cachedFileEtagPath = targetPath;
        cachedFileEtag = null;
      }

      const fileHeaders: Record<string, string> = {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json'
      };
      if (cachedFileEtag) {
        fileHeaders['If-None-Match'] = cachedFileEtag;
      }

      const fileRes = await fetchWithTimeout(
        `https://api.github.com/repos/${owner}/${repo}/contents/${targetPath}`,
        { headers: fileHeaders }
      );

      const fileRate = parseRateLimitHeader(fileRes);
      if (fileRate !== null) rateLimitRemaining = fileRate;
      const fileExpiry = parseExpiryHeader(fileRes);
      if (fileExpiry) headerExpiry = fileExpiry;

      if (fileRes.status === 304) {
        fileStatus = 'OK';
        const nextEtag = fileRes.headers.get('etag');
        if (nextEtag) cachedFileEtag = nextEtag;
      } else if (fileRes.ok) {
        fileStatus = 'OK';
        const nextEtag = fileRes.headers.get('etag');
        if (nextEtag) cachedFileEtag = nextEtag;
      } else if (fileRes.status === 404) {
        fileStatus = 'NOT_FOUND';
      } else {
        fileStatus = 'READ_ERROR';
      }
    }
  } catch (err) {
    if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
      repoStatus = 'TIMEOUT';
    } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      repoStatus = 'OFFLINE';
    } else {
      repoStatus = 'NETWORK';
    }
  } finally {
    inFlight = false;
  }

  const manualExpiry = headerExpiry ? null : readManualTokenExpiry();
  const snapshot: RemoteHealthSnapshot = {
    checkedAt: Date.now(),
    configured: true,
    repoStatus,
    canPush,
    syncEnabled: Boolean(config.enabled),
    fileStatus,
    rateLimitRemaining,
    tokenExpiryDate: headerExpiry || manualExpiry,
    tokenExpirySource: headerExpiry ? 'header' : (manualExpiry ? 'manual' : null)
  };
  lastSnapshot = snapshot;
  return snapshot;
};
