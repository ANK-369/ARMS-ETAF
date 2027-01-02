import {
  getGitHubConfig,
  getActiveFolderAndFile,
  pushToGitHub,
  LAST_SYNC_SUCCESS_KEY,
  LAST_SYNC_FAILED_KEY,
  LAST_SYNC_ERROR_KEY,
  UNSYNCED_SINCE_KEY,
  SYNC_STATUS_CHANGED_EVENT,
  emitSyncStatusChanged,
  LastSyncErrorRecord,
  SyncErrorKind
} from './githubService';
import { decodeAccessKey, isAccessKey } from './accessKey';
import type { AppData } from '../types';

export {
  LAST_SYNC_SUCCESS_KEY,
  LAST_SYNC_FAILED_KEY,
  LAST_SYNC_ERROR_KEY,
  UNSYNCED_SINCE_KEY,
  SYNC_STATUS_CHANGED_EVENT
};
export type { LastSyncErrorRecord, SyncErrorKind };

export const STATUS_CHECK_INTERVAL_MS = 5 * 60 * 1000;
export const STATUS_CHECK_COOLDOWN_MS = 30 * 1000;
export const STATUS_TIMEOUT_MS = 15 * 1000;
export const TOKEN_EXPIRY_WARNING_DAYS = 14;
export const RATE_LIMIT_WARNING_THRESHOLD = 100;
export const STORAGE_LIMIT_BYTES = 5 * 1024 * 1024;
export const STORAGE_WARNING_RATIO = 0.8;

export const TOKEN_EXPIRY_STORAGE_KEY = 'arms_token_expiry_date';
export const TOKEN_EXPIRY_MODE_STORAGE_KEY = 'arms_token_expiry_mode';
export const MONTH_MISMATCH_WARNING_KEY = 'arms_month_mismatch_warning';
export const SYNC_RETRY_BACKOFF_MS = [30_000, 60_000, 120_000, 300_000];

export type TokenExpiryMode = 'date' | 'none';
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
  tokenExpirySource: 'header' | 'manual' | 'none' | null;
}

export interface AccessKeyTokenExpiryResult {
  hasHeaderExpiry: boolean;
  date: string | null;
  daysLeft: number | null;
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

export const readTokenExpiryMode = (): TokenExpiryMode | null => {
  try {
    const val = (localStorage.getItem(TOKEN_EXPIRY_MODE_STORAGE_KEY) || '').trim();
    if (val === 'none' || val === 'date') return val;
    return null;
  } catch {
    return null;
  }
};

export const setTokenExpiryMode = (mode: TokenExpiryMode) => {
  try {
    localStorage.setItem(TOKEN_EXPIRY_MODE_STORAGE_KEY, mode);
    if (mode === 'none') {
      localStorage.removeItem(TOKEN_EXPIRY_STORAGE_KEY);
    }
  } catch {}
};

export const readManualTokenExpiry = (): string | null => {
  try {
    const val = (localStorage.getItem(TOKEN_EXPIRY_STORAGE_KEY) || '').trim();
    return val || null;
  } catch {
    return null;
  }
};

export const setManualTokenExpiry = (date: string) => {
  try {
    const trimmed = date.trim();
    if (trimmed) {
      localStorage.setItem(TOKEN_EXPIRY_STORAGE_KEY, trimmed);
      localStorage.setItem(TOKEN_EXPIRY_MODE_STORAGE_KEY, 'date');
    } else {
      localStorage.removeItem(TOKEN_EXPIRY_STORAGE_KEY);
    }
  } catch {}
};

export const resolveTokenExpiryFromLocal = (): {
  tokenExpiryDate: string | null;
  tokenExpirySource: 'manual' | 'none' | null;
} => {
  const mode = readTokenExpiryMode();
  if (mode === 'none') {
    return { tokenExpiryDate: null, tokenExpirySource: 'none' };
  }
  const manualExpiry = readManualTokenExpiry();
  if (manualExpiry) {
    return { tokenExpiryDate: manualExpiry, tokenExpirySource: 'manual' };
  }
  return { tokenExpiryDate: null, tokenExpirySource: null };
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

export const readLastSyncError = (): LastSyncErrorRecord | null => {
  try {
    const raw = localStorage.getItem(LAST_SYNC_ERROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as LastSyncErrorRecord;
  } catch {
    return null;
  }
};

export const readUnsyncedSince = (): string | null => {
  try {
    const val = (localStorage.getItem(UNSYNCED_SINCE_KEY) || '').trim();
    return val || null;
  } catch {
    return null;
  }
};

export const clearUnsyncedAndSyncError = () => {
  try {
    localStorage.removeItem(UNSYNCED_SINCE_KEY);
    localStorage.removeItem(LAST_SYNC_ERROR_KEY);
    localStorage.setItem(LAST_SYNC_FAILED_KEY, 'false');
  } catch {}
  retryAttempt = 0;
  clearRetryTimer();
  emitSyncStatusChanged();
};

export const readMonthMismatchWarning = (): boolean => {
  try {
    return localStorage.getItem(MONTH_MISMATCH_WARNING_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setMonthMismatchWarning = (active: boolean) => {
  try {
    const prev = localStorage.getItem(MONTH_MISMATCH_WARNING_KEY) === 'true';
    if (active) {
      localStorage.setItem(MONTH_MISMATCH_WARNING_KEY, 'true');
    } else {
      localStorage.removeItem(MONTH_MISMATCH_WARNING_KEY);
    }
    if (prev !== active) {
      emitSyncStatusChanged();
    }
  } catch {
    // Ignore storage errors
  }
};

// --- Single-flight push queue, cross-tab lock, and retry scheduler ---
const MASTER_DB_KEY = 'arms_database';
let pushQueueInFlight = false;
let pushQueuePending = false;
let pushQueuePromise: Promise<{ success: boolean; error: string | null; errorInfo?: LastSyncErrorRecord | null }> | null = null;
let retryAttempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryLoopActive = false;

export const isSyncPushInFlight = (): boolean => pushQueueInFlight;

const clearRetryTimer = () => {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
};

const readMasterDbFromLocalStorage = (): AppData | null => {
  try {
    const raw = localStorage.getItem(MASTER_DB_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppData;
  } catch {
    return null;
  }
};

export const getNextRetryDelayMs = (attemptIndex: number, retryAfterMs?: number | null): number => {
  const idx = Math.max(0, Math.min(attemptIndex, SYNC_RETRY_BACKOFF_MS.length - 1));
  const backoff = SYNC_RETRY_BACKOFF_MS[idx];
  if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return Math.max(backoff, Math.min(retryAfterMs, 15 * 60 * 1000));
  }
  return backoff;
};

const scheduleNextRetry = (errorInfo?: LastSyncErrorRecord | null) => {
  clearRetryTimer();
  if (!retryLoopActive) return;
  if (typeof localStorage !== 'undefined' && localStorage.getItem('arms_readonly_mode') === 'true') return;
  if (!readUnsyncedSince()) return;
  if (errorInfo && !errorInfo.retryable) return;

  const delay = getNextRetryDelayMs(retryAttempt, errorInfo?.retryAfterMs);
  retryAttempt++;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('arms_readonly_mode') === 'true') return;
    if (!readUnsyncedSince()) return;
    void enqueueMasterSync();
  }, delay);
};

const runWithCrossTabLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
  const locks = typeof navigator !== 'undefined' ? (navigator as any).locks : undefined;
  if (locks && typeof locks.request === 'function') {
    return locks.request('arms-sync', async () => fn());
  }
  return fn();
};

const executeQueuedPush = async (
  customPushFn?: () => Promise<{ success: boolean; error: string | null; errorInfo?: LastSyncErrorRecord | null }>
): Promise<{ success: boolean; error: string | null; errorInfo?: LastSyncErrorRecord | null }> => {
  let lastResult: { success: boolean; error: string | null; errorInfo?: LastSyncErrorRecord | null } = {
    success: false,
    error: 'No master database available.',
    errorInfo: null
  };

  do {
    pushQueuePending = false;
    if (typeof localStorage !== 'undefined' && localStorage.getItem('arms_readonly_mode') === 'true') {
      return { success: false, error: 'Read-only mode active.', errorInfo: null };
    }
    if (customPushFn) {
      lastResult = await customPushFn();
    } else {
      const masterDb = readMasterDbFromLocalStorage();
      if (!masterDb) {
        return lastResult;
      }
      lastResult = await pushToGitHub(masterDb);
    }

    if (lastResult.success) {
      retryAttempt = 0;
      clearRetryTimer();
    } else {
      // Stop draining further queued duplicates on failure; let retry scheduler handle it
      pushQueuePending = false;
      scheduleNextRetry(lastResult.errorInfo);
    }
  } while (pushQueuePending);

  return lastResult;
};

export const enqueueMasterSync = (
  customPushFn?: () => Promise<{ success: boolean; error: string | null; errorInfo?: LastSyncErrorRecord | null }>
): Promise<{ success: boolean; error: string | null; errorInfo?: LastSyncErrorRecord | null }> => {
  if (typeof localStorage !== 'undefined' && localStorage.getItem('arms_readonly_mode') === 'true') {
    return Promise.resolve({ success: false, error: 'Read-only mode active.', errorInfo: null });
  }
  if (pushQueueInFlight && pushQueuePromise) {
    pushQueuePending = true;
    return pushQueuePromise;
  }

  pushQueueInFlight = true;
  emitSyncStatusChanged();
  const promise = runWithCrossTabLock(() => executeQueuedPush(customPushFn)).finally(() => {
    pushQueueInFlight = false;
    pushQueuePromise = null;
    emitSyncStatusChanged();
  });
  pushQueuePromise = promise;
  return promise;
};

export const retryPendingSyncNow = (): Promise<{
  success: boolean;
  error: string | null;
  errorInfo?: LastSyncErrorRecord | null;
}> => {
  clearRetryTimer();
  return enqueueMasterSync();
};

export const resetSyncRetryStateForTests = () => {
  clearRetryTimer();
  pushQueueInFlight = false;
  pushQueuePending = false;
  pushQueuePromise = null;
  retryAttempt = 0;
  retryLoopActive = false;
};

export const startSyncRetryLoop = (): (() => void) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  if (localStorage.getItem('arms_readonly_mode') === 'true') {
    return () => {};
  }

  retryLoopActive = true;

  const attemptImmediateIfRetryable = () => {
    if (localStorage.getItem('arms_readonly_mode') === 'true') {
      clearRetryTimer();
      return;
    }
    if (!readUnsyncedSince()) {
      clearRetryTimer();
      return;
    }
    const err = readLastSyncError();
    if (err && !err.retryable) return;
    clearRetryTimer();
    void enqueueMasterSync();
  };

  const handleOnline = () => {
    attemptImmediateIfRetryable();
  };

  const handleVisibility = () => {
    if (document.hidden) return;
    attemptImmediateIfRetryable();
  };

  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisibility);

  // Schedule backoff retry if unsynced state persisted across reload
  if (readUnsyncedSince()) {
    const err = readLastSyncError();
    if (!err || err.retryable) {
      scheduleNextRetry(err);
    }
  }

  return () => {
    retryLoopActive = false;
    clearRetryTimer();
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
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
    const localExpiry = resolveTokenExpiryFromLocal();
    const snapshot: RemoteHealthSnapshot = {
      checkedAt: now,
      configured: false,
      repoStatus: 'NOT_CONFIGURED',
      canPush: null,
      syncEnabled: Boolean(config?.enabled),
      fileStatus: 'SKIPPED',
      rateLimitRemaining: null,
      tokenExpiryDate: localExpiry.tokenExpiryDate,
      tokenExpirySource: localExpiry.tokenExpirySource
    };
    lastSnapshot = snapshot;
    lastAttemptAt = now;
    return snapshot;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const localExpiry = resolveTokenExpiryFromLocal();
    const snapshot: RemoteHealthSnapshot = {
      checkedAt: now,
      configured: true,
      repoStatus: 'OFFLINE',
      canPush: null,
      syncEnabled: true,
      fileStatus: 'SKIPPED',
      rateLimitRemaining: null,
      tokenExpiryDate: localExpiry.tokenExpiryDate,
      tokenExpirySource: localExpiry.tokenExpirySource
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

  const localExpiry = headerExpiry
    ? { tokenExpiryDate: headerExpiry, tokenExpirySource: 'header' as const }
    : resolveTokenExpiryFromLocal();
  const snapshot: RemoteHealthSnapshot = {
    checkedAt: Date.now(),
    configured: true,
    repoStatus,
    canPush,
    syncEnabled: Boolean(config.enabled),
    fileStatus,
    rateLimitRemaining,
    tokenExpiryDate: localExpiry.tokenExpiryDate,
    tokenExpirySource: localExpiry.tokenExpirySource
  };
  lastSnapshot = snapshot;
  return snapshot;
};

/**
 * Makes ONE lightweight GET to the repository inside an access key solely to read
 * the github-authentication-token-expiration response header.
 * Never stores, logs, or returns the token itself. Returns null if the request fails.
 */
export const fetchTokenExpiryForAccessKey = async (
  fullAccessKey: string
): Promise<AccessKeyTokenExpiryResult | null> => {
  if (!fullAccessKey || !isAccessKey(fullAccessKey)) return null;
  let owner = '';
  let repo = '';
  let token = '';
  try {
    const payload = await decodeAccessKey(fullAccessKey);
    if (!payload || !payload.o || !payload.r || !payload.t) return null;
    owner = payload.o.trim();
    repo = payload.r.trim();
    token = payload.t.trim();
  } catch {
    return null;
  }
  if (!owner || !repo || !token) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      method: 'GET',
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json'
      },
      signal: controller.signal
    });
    if (!res.ok) return null;
    const rawHeader = parseExpiryHeader(res);
    if (!rawHeader) {
      return { hasHeaderExpiry: false, date: null, daysLeft: null };
    }
    const datePart = rawHeader.slice(0, 10);
    return {
      hasHeaderExpiry: true,
      date: datePart,
      daysLeft: getDaysUntilExpiry(rawHeader)
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    // Clear local reference
    token = '';
  }
};
