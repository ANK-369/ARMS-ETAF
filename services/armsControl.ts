import { readControlFileFromGitHub, getGitHubConfig, ArmsControlFileData } from './githubService';
import { getShareId } from './accessKey';

export const VIEW_CLOSED_STORAGE_KEY = 'arms_view_closed';
export const READONLY_LINKED_KID_HASH_KEY = 'arms_readonly_linked_kid_hash';
export const VIEW_CLOSED_EVENT = 'arms_view_closed_changed';
export const KEY_DELETED_EVENT = 'arms_viewer_key_deleted';

export const VIEW_CLOSED_MESSAGE_EN = 'Viewing is temporarily closed. Please try again later.';
export const VIEW_CLOSED_MESSAGE_AM = 'ለጊዜው መረጃ ማየት ተዘግቷል። እባክዎ ቆይተው ይሞክሩ።';

export const KEY_DELETED_MESSAGE_EN = 'This access key has been deleted and can no longer be used.';
export const KEY_DELETED_MESSAGE_AM = 'ይህ የመዳረሻ ቁልፍ ተሰርዟል እና ከአሁን በኋላ መጠቀም አይቻልም።';

export const NEW_KEY_BUTTON_EN = 'Sign in with a new key';
export const NEW_KEY_BUTTON_AM = 'በአዲስ ቁልፍ ይግቡ';

export const getViewClosedMessage = (language: 'en' | 'am'): string =>
  language === 'en' ? VIEW_CLOSED_MESSAGE_EN : VIEW_CLOSED_MESSAGE_AM;

export const getKeyDeletedMessage = (language: 'en' | 'am'): string =>
  language === 'en' ? KEY_DELETED_MESSAGE_EN : KEY_DELETED_MESSAGE_AM;

export const hashKeyId = async (value: string): Promise<string> => {
  const normalized = (value || '').trim();
  if (!normalized) return '';
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('SHA-256 hashing is unavailable in this environment.');
  }
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .toLowerCase();
};

export const extractFileKid = (data: any): string => {
  if (!data || typeof data !== 'object') return '';
  const apiKeyId = ((data.securityCredentials?.apiKeyId || data.apiKeyId || '') as string).trim();
  if (apiKeyId) return apiKeyId;
  const secretKey = ((data.securityCredentials?.secretKey || data.secretKey || '') as string).trim();
  if (secretKey.startsWith('K1-')) return secretKey;
  return '';
};

export const isViewClosedPersisted = (): boolean => {
  try {
    return localStorage.getItem(VIEW_CLOSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setViewClosedPersisted = (closed: boolean): void => {
  try {
    const prev = localStorage.getItem(VIEW_CLOSED_STORAGE_KEY) === 'true';
    if (closed) {
      localStorage.setItem(VIEW_CLOSED_STORAGE_KEY, 'true');
    } else {
      localStorage.removeItem(VIEW_CLOSED_STORAGE_KEY);
    }
    if (prev !== closed) {
      window.dispatchEvent(new Event(VIEW_CLOSED_EVENT));
    }
  } catch {
    // Ignore storage errors
  }
};

export const getActiveViewerCredentials = (): { owner: string; repo: string; token: string } | null => {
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

  const conf = getGitHubConfig();
  if (conf.owner && conf.repo && conf.token) {
    return { owner: conf.owner, repo: conf.repo, token: conf.token };
  }
  return null;
};

export const clearViewerSessionAndData = (): void => {
  try {
    localStorage.removeItem('arms_shared_database');
    localStorage.removeItem('arms_guest_login');
    localStorage.removeItem('arms_guest_access');
    localStorage.removeItem('arms_guest_config_baseline');
    localStorage.removeItem('arms_guest_selected_file');
    localStorage.removeItem('arms_readonly_mode');
    localStorage.removeItem('arms_readonly_secret_key');
    localStorage.removeItem('arms_readonly_file_path');
    localStorage.removeItem('arms_readonly_key_path');
    localStorage.removeItem(READONLY_LINKED_KID_HASH_KEY);
    localStorage.removeItem(VIEW_CLOSED_STORAGE_KEY);
    sessionStorage.removeItem('arms_session_secret_key');
    sessionStorage.removeItem('arms_readonly_month_notice');
    sessionStorage.removeItem('arms_session_manual_file');
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new Event(VIEW_CLOSED_EVENT));
  window.dispatchEvent(new Event('arms_readonly_update'));
};

export type ViewerControlOutcome =
  | { status: 'allowed'; control: ArmsControlFileData }
  | { status: 'closed'; control: ArmsControlFileData }
  | { status: 'deleted'; control: ArmsControlFileData }
  | { status: 'error' };

export const isAnyCandidateDeleted = async (
  candidates: Array<string | undefined | null>,
  deletedKeyHashes: string[],
  extraHashes: Array<string | undefined | null> = []
): Promise<boolean> => {
  if (!Array.isArray(deletedKeyHashes) || deletedKeyHashes.length === 0) return false;
  const deletedSet = new Set(deletedKeyHashes.map(h => h.trim().toLowerCase()).filter(Boolean));
  if (deletedSet.size === 0) return false;

  for (const rawHash of extraHashes) {
    const cleanHash = (rawHash || '').trim().toLowerCase();
    if (cleanHash && deletedSet.has(cleanHash)) {
      return true;
    }
  }

  const resolvedSet = new Set<string>();
  for (const raw of candidates) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    resolvedSet.add(trimmed);
    const shareId = (await getShareId(trimmed)).trim();
    if (shareId) resolvedSet.add(shareId);
  }

  for (const candidate of resolvedSet) {
    const hashed = await hashKeyId(candidate);
    if (hashed && deletedSet.has(hashed)) {
      return true;
    }
  }

  return false;
};

/**
 * Checks arms-control.json (always fresh, cache: 'no-store') for a viewer entry point or live session.
 * - Missing file (404) is treated as { viewEnabled: true, deletedKeyHashes: [] }.
 * - Network/read error returns { status: 'error' } so callers keep the last known state.
 * - When persistViewClosed is true, updates arms_view_closed only on confirmed GitHub responses.
 */
export const checkViewerControl = async (options: {
  creds?: { owner: string; repo: string; token: string } | null;
  candidateKeys?: Array<string | undefined | null>;
  extraHashes?: Array<string | undefined | null>;
  persistViewClosed?: boolean;
}): Promise<ViewerControlOutcome> => {
  const creds = options.creds === undefined ? getActiveViewerCredentials() : options.creds;
  if (!creds || !creds.owner?.trim() || !creds.repo?.trim() || !creds.token?.trim()) {
    return { status: 'error' };
  }

  const controlRes = await readControlFileFromGitHub(creds);
  if (controlRes.status === 'error' || !controlRes.data) {
    return { status: 'error' };
  }

  const control = controlRes.data;
  const candidateKeys = options.candidateKeys || [];
  const extraHashes = options.extraHashes || [];

  try {
    const deleted = await isAnyCandidateDeleted(candidateKeys, control.deletedKeyHashes, extraHashes);
    if (deleted) {
      return { status: 'deleted', control };
    }
  } catch {
    return { status: 'error' };
  }

  if (!control.viewEnabled) {
    if (options.persistViewClosed) {
      setViewClosedPersisted(true);
    }
    return { status: 'closed', control };
  }

  if (options.persistViewClosed) {
    setViewClosedPersisted(false);
  }
  return { status: 'allowed', control };
};
