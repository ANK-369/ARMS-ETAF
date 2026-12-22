import { fetchFileConditionalFromGitHub, parseGitHubJsonText } from './githubService';
import { prepareSharedDatabaseJson } from './db';
import {
  checkViewerControl,
  clearViewerSessionAndData,
  extractFileKid,
  getActiveViewerCredentials,
  hashKeyId,
  isAnyCandidateDeleted,
  KEY_DELETED_EVENT,
  READONLY_LINKED_KID_HASH_KEY,
} from './armsControl';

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
  return getActiveViewerCredentials();
};

const getViewerKeyCandidates = (): { candidateKeys: string[]; extraHashes: string[] } => {
  const candidates: string[] = [];
  const extraHashes: string[] = [];

  try {
    const rawGuest = localStorage.getItem('arms_guest_access');
    if (rawGuest) {
      const parsed = JSON.parse(rawGuest);
      if (parsed && typeof parsed.k === 'string' && parsed.k.trim()) {
        candidates.push(parsed.k.trim());
      }
    }
  } catch {
    // Ignore parse errors
  }

  const roKey = (localStorage.getItem('arms_readonly_secret_key') || '').trim();
  if (roKey) candidates.push(roKey);

  const sessionKey = (sessionStorage.getItem('arms_session_secret_key') || '').trim();
  if (sessionKey) candidates.push(sessionKey);

  const linkedHash = (localStorage.getItem(READONLY_LINKED_KID_HASH_KEY) || '').trim();
  if (linkedHash) extraHashes.push(linkedHash);

  return { candidateKeys: candidates, extraHashes };
};

let controlInFlight = false;

export const runLiveViewerControlCheck = async (): Promise<'allowed' | 'closed' | 'deleted' | 'error' | 'skipped'> => {
  if (localStorage.getItem('arms_readonly_mode') !== 'true') return 'skipped';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'error';
  if (controlInFlight) return 'skipped';

  const creds = getReadOnlyCredentials();
  if (!creds) return 'skipped';

  const { candidateKeys, extraHashes } = getViewerKeyCandidates();
  controlInFlight = true;
  try {
    const res = await checkViewerControl({
      creds,
      candidateKeys,
      extraHashes,
      persistViewClosed: true,
    });
    if (res.status === 'deleted') {
      resetReadOnlyRefreshState();
      clearViewerSessionAndData();
      window.dispatchEvent(new Event(KEY_DELETED_EVENT));
    }
    return res.status;
  } finally {
    controlInFlight = false;
  }
};

export const refreshReadOnlyData = async (options?: { manual?: boolean; respectingCooldown?: boolean }): Promise<void> => {
  const manual = Boolean(options?.manual);
  const respectingCooldown = Boolean(options?.respectingCooldown);

  if (localStorage.getItem('arms_readonly_mode') !== 'true') return;
  if (typeof document !== 'undefined' && document.hidden && !manual) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (inFlight) return;

  const now = Date.now();
  if (respectingCooldown && now - lastAttemptAt < READONLY_FOCUS_COOLDOWN_MS) {
    return;
  }

  const creds = getReadOnlyCredentials();
  if (!creds) return;

  const targetPath = (localStorage.getItem('arms_readonly_file_path') || '').trim();
  const { candidateKeys, extraHashes } = getViewerKeyCandidates();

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
    // Always check arms-control.json fresh BEFORE fetching ledger data
    const controlRes = await checkViewerControl({
      creds,
      candidateKeys,
      extraHashes,
      persistViewClosed: true,
    });

    if (controlRes.status === 'deleted') {
      resetReadOnlyRefreshState();
      clearViewerSessionAndData();
      window.dispatchEvent(new Event(KEY_DELETED_EVENT));
      return;
    }

    if (controlRes.status === 'closed') {
      return;
    }

    if (!targetPath) return;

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
    const fileKid = extractFileKid(parsedData);
    const fileShortSecret = ((parsedData.securityCredentials?.secretKey || parsedData.secretKey || '') as string).trim();

    if (controlRes.status === 'allowed') {
      const blockedByFileKey = await isAnyCandidateDeleted(
        [fileKid, fileShortSecret],
        controlRes.control.deletedKeyHashes
      );
      if (blockedByFileKey) {
        resetReadOnlyRefreshState();
        clearViewerSessionAndData();
        window.dispatchEvent(new Event(KEY_DELETED_EVENT));
        return;
      }
    }

    if (fileKid) {
      try {
        const linkedHash = await hashKeyId(fileKid);
        if (linkedHash) {
          localStorage.setItem(READONLY_LINKED_KID_HASH_KEY, linkedHash);
        }
      } catch {
        // Ignore hashing errors
      }
    }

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
    void runLiveViewerControlCheck();
    void refreshReadOnlyData({ respectingCooldown: true });
  };

  const handleOnline = () => {
    void runLiveViewerControlCheck();
    void refreshReadOnlyData();
  };

  document.addEventListener('visibilitychange', handleVisibilityOrFocus);
  window.addEventListener('focus', handleVisibilityOrFocus);
  window.addEventListener('online', handleOnline);

  const intervalId = window.setInterval(() => {
    if (document.hidden || navigator.onLine === false) return;
    void refreshReadOnlyData();
  }, READONLY_REFRESH_INTERVAL_MS);

  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    window.removeEventListener('focus', handleVisibilityOrFocus);
    window.removeEventListener('online', handleOnline);
    window.clearInterval(intervalId);
  };
};
