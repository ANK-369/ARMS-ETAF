import { fetchFileConditionalFromGitHub, getGitHubConfig, parseGitHubJsonText } from './githubService';
import { prepareSharedDatabaseJson } from './db';

export const READONLY_REFRESH_INTERVAL_MS = 3 * 60 * 1000;
export const READONLY_FOCUS_COOLDOWN_MS = 60 * 1000;
export const READONLY_REFRESH_STATUS_EVENT = 'arms_readonly_refresh_status';
export const DATA_REFRESHED_EVENT = 'arms_data_refreshed';

export interface ReadOnlyRefreshState {
  lastCheckedAt: number | null;
  isManualRefreshing: boolean;
  authError: boolean;
}

let inFlight = false;
let lastAttemptAt = 0;
let lastCheckedAt: number | null = null;
let isManualRefreshing = false;
let authError = false;
let cachedPath = '';
let cachedEtag: string | null = null;
let cachedSha: string | null = null;

const emitStatus = () => {
  window.dispatchEvent(new Event(READONLY_REFRESH_STATUS_EVENT));
};

export const getReadOnlyRefreshState = (): ReadOnlyRefreshState => ({
  lastCheckedAt,
  isManualRefreshing,
  authError
});

export const resetReadOnlyRefreshState = () => {
  inFlight = false;
  lastAttemptAt = 0;
  lastCheckedAt = null;
  isManualRefreshing = false;
  authError = false;
  cachedPath = '';
  cachedEtag = null;
  cachedSha = null;
  emitStatus();
};

const getReadOnlyCredentials = (): { owner: string; repo: string; token: string } | null => {
  if (localStorage.getItem('arms_guest_login') === 'true') {
    const raw = localStorage.getItem('arms_guest_access');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.o && parsed.r && parsed.t) {
          return { owner: parsed.o, repo: parsed.r, token: parsed.t };
        }
      } catch {
        return null;
      }
      return null;
    }
  }

  // Matches Login.tsx secret-key sign-in and DB Administration view-only mode,
  // which both fetch via getGitHubConfig() when arms_guest_access is absent.
  const conf = getGitHubConfig();
  if (conf.owner && conf.repo && conf.token) {
    return { owner: conf.owner, repo: conf.repo, token: conf.token };
  }
  return null;
};

export const refreshReadOnlyData = async (options?: { manual?: boolean; respectingCooldown?: boolean }): Promise<void> => {
  const manual = Boolean(options?.manual);
  const respectingCooldown = Boolean(options?.respectingCooldown);

  if (localStorage.getItem('arms_readonly_mode') !== 'true') return;
  const targetPath = (localStorage.getItem('arms_readonly_file_path') || '').trim();
  if (!targetPath) return;
  if (typeof document !== 'undefined' && document.hidden && !manual) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (inFlight) return;

  const now = Date.now();
  if (respectingCooldown && now - lastAttemptAt < READONLY_FOCUS_COOLDOWN_MS) {
    return;
  }

  const creds = getReadOnlyCredentials();
  if (!creds) return;

  if (cachedPath !== targetPath) {
    cachedPath = targetPath;
    cachedEtag = null;
    cachedSha = null;
  }

  inFlight = true;
  lastAttemptAt = now;
  if (manual) {
    isManualRefreshing = true;
    emitStatus();
  }

  try {
    const fileRes = await fetchFileConditionalFromGitHub(
      creds.owner,
      creds.repo,
      creds.token,
      targetPath,
      cachedEtag || undefined,
      cachedSha || undefined
    );

    if (fileRes.notModified) {
      if (fileRes.etag) cachedEtag = fileRes.etag;
      if (fileRes.sha) cachedSha = fileRes.sha;
      lastCheckedAt = Date.now();
      authError = false;
      return;
    }

    if (fileRes.error || fileRes.text === null) {
      if (fileRes.errorCode === 'AUTH' && (fileRes.status === 401 || fileRes.status === 403)) {
        authError = true;
      }
      return;
    }

    if (fileRes.etag) cachedEtag = fileRes.etag;
    if (fileRes.sha) cachedSha = fileRes.sha;

    // Abort write if read-only mode was exited or file path switched while in flight
    if (
      localStorage.getItem('arms_readonly_mode') !== 'true' ||
      (localStorage.getItem('arms_readonly_file_path') || '').trim() !== targetPath
    ) {
      return;
    }

    const parsedData = parseGitHubJsonText(fileRes.text);
    const nextJson = prepareSharedDatabaseJson(parsedData);
    const currentJson = localStorage.getItem('arms_shared_database');

    lastCheckedAt = Date.now();
    authError = false;

    if (currentJson !== nextJson) {
      localStorage.setItem('arms_shared_database', nextJson);
      window.dispatchEvent(new Event('arms_readonly_update'));
      window.dispatchEvent(new Event(DATA_REFRESHED_EVENT));
    }
  } catch {
    // Keep last good data silently on network, timeout, or parse failures.
  } finally {
    inFlight = false;
    isManualRefreshing = false;
    emitStatus();
  }
};

export const startReadOnlyAutoRefresh = (): (() => void) => {
  void refreshReadOnlyData();

  const handleVisibilityOrFocus = () => {
    if (document.hidden) return;
    void refreshReadOnlyData({ respectingCooldown: true });
  };

  document.addEventListener('visibilitychange', handleVisibilityOrFocus);
  window.addEventListener('focus', handleVisibilityOrFocus);

  const intervalId = window.setInterval(() => {
    if (document.hidden || navigator.onLine === false) return;
    void refreshReadOnlyData();
  }, READONLY_REFRESH_INTERVAL_MS);

  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    window.removeEventListener('focus', handleVisibilityOrFocus);
    window.clearInterval(intervalId);
  };
};
