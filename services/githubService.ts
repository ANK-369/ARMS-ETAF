import { AppData, GitHubConfig } from '../types';
import { getCurrentEthiopianDate } from './ethiopianDate';
import { getShareId } from './accessKey';

export const getGitHubConfig = (): GitHubConfig => {
  const stored = localStorage.getItem('arms_github_config');
  return stored ? JSON.parse(stored) : { token: '', owner: '', repo: '', path: 'arms_db.json', enabled: false };
};

export const isGitHubConfigured = (config?: GitHubConfig): boolean => {
  const cfg = config || getGitHubConfig();
  return Boolean(cfg && cfg.enabled && cfg.token?.trim() && cfg.owner?.trim() && cfg.repo?.trim() && cfg.path?.trim());
};

export const saveGitHubConfig = (config: GitHubConfig) => {
  localStorage.setItem('arms_github_config', JSON.stringify(config));
};

// --- UTF-8 Safe Base64 Encoders ---
function toBase64(str: string) {
    const bytes = new TextEncoder().encode(str);
    const binString = Array.from(bytes, (byte) =>
        String.fromCodePoint(byte)
    ).join("");
    return btoa(binString);
}

function fromBase64(base64: string) {
    const binString = atob(base64);
    const bytes = Uint8Array.from(binString, (m) => m.codePointAt(0)!);
    return new TextDecoder().decode(bytes);
}

/**
 * Maps Ethiopian Month Number to Ethiopian Month Name (Latin letters, lowercase) for GitHub Folder Naming
 */
export const getFolderName = (year: string, month: string): string => {
  const monthMap: Record<string, string> = {
    "01": "meskerem", "1": "meskerem",
    "02": "tikimt", "2": "tikimt",
    "03": "hidar", "3": "hidar",
    "04": "tahsas", "4": "tahsas",
    "05": "tir", "5": "tir",
    "06": "yekatit", "6": "yekatit",
    "07": "megabit", "7": "megabit",
    "08": "miazia", "8": "miazia",
    "09": "genbot", "9": "genbot",
    "10": "sene",
    "11": "hamle",
    "12": "nehasse",
    "13": "pagume"
  };
  const mName = monthMap[month] || `month_${month}`;
  return `${mName}${year}`;
};

/**
 * Maps Ethiopian Month Number to English Month Name (Legacy for backwards compatibility matching)
 */
export const getLegacyFolderName = (year: string, month: string): string => {
  const monthMap: Record<string, string> = {
    "01": "september", "1": "september",
    "02": "october", "2": "october",
    "03": "november", "3": "november",
    "04": "december", "4": "december",
    "05": "january", "5": "january",
    "06": "february", "6": "february",
    "07": "march", "7": "march",
    "08": "april", "8": "april",
    "09": "may", "9": "may",
    "10": "june",
    "11": "july",
    "12": "august",
    "13": "pagume"
  };
  const mName = monthMap[month] || `month_${month}`;
  return `${mName}${year}`;
};

/**
 * Returns true if the folder (case-insensitive) equals the new Ethiopian name OR the old English name for that month and year.
 * For reading/matching old folders only and must never be used to create new paths.
 */
export const isSameMonthFolder = (folderName: string, year: string, month: string): boolean => {
  if (!folderName) return false;
  const targetNew = getFolderName(year, month).toLowerCase();
  const targetLegacy = getLegacyFolderName(year, month).toLowerCase();
  const lowerFolder = folderName.trim().toLowerCase();
  return lowerFolder === targetNew || lowerFolder === targetLegacy;
};

const checkIfNewUser = (): boolean => {
  const adminCust = localStorage.getItem('arms_admin_customized');
  const userCust = localStorage.getItem('arms_user_customized');
  const adminHash = localStorage.getItem('arms_admin_password_hash');
  const userHash = localStorage.getItem('arms_user_password_hash');
  const DEFAULT_ADMIN_PASSWORD_HASH = '89950db85e13d5cf42017fe7003c4a243fe614b6bc6be869fbf793c9d7494f6f';
  const DEFAULT_USER_PASSWORD_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918';

  const hasChangedAdmin = (adminCust === 'true') || (adminHash && adminHash !== DEFAULT_ADMIN_PASSWORD_HASH);
  const hasChangedUser = (userCust === 'true') || (userHash && userHash !== DEFAULT_USER_PASSWORD_HASH);

  return !(hasChangedAdmin || hasChangedUser);
};

/**
 * Dynamically resolves the current backup folder and filename.
 * Implements the auto-allocation sequence (arms001.json, arms002.json, etc.).
 */
export const getActiveFolderAndFile = async (customConfig?: GitHubConfig): Promise<{ folder: string, filename: string }> => {
  const selectedMonth = localStorage.getItem('arms_selected_month');
  const selectedYear = localStorage.getItem('arms_selected_year');
  
  let m = selectedMonth;
  let y = selectedYear;
  
  if (!m || !y) {
    const currentEth = getCurrentEthiopianDate(); // e.g. "2018-11-15"
    const parts = currentEth.split('-');
    y = parts[0];
    m = parts[1];
  }
  
  const folder = getFolderName(y, m);
  
  // Try to read cached assignment for this specific folder
  const savedFolder = localStorage.getItem('arms_assigned_filename_folder');
  const savedFile = localStorage.getItem('arms_assigned_filename');
  
  if (savedFolder === folder && savedFile && !customConfig) {
    return { folder, filename: savedFile };
  }
  
  // No file assigned for this folder/month yet, scan GitHub directory to allocate next sequence number
  const config = customConfig || getGitHubConfig();
  if (!config.token || !config.owner || !config.repo) {
    return { folder, filename: 'arms001.json' };
  }
  
  try {
    const listUrl = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${folder}`;
    const response = await fetch(listUrl, {
      headers: {
        'Authorization': `token ${config.token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });
    
    let filename = 'arms001.json';
    
    if (response.ok) {
      const files = await response.json();
      if (Array.isArray(files)) {
        let maxNum = 0;
        files.forEach(f => {
          const match = f.name.match(/^arms(\d+)\.json$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxNum) {
              maxNum = num;
            }
          }
        });
        
        const isNew = checkIfNewUser();
        if (isNew) {
          filename = `arms${String(maxNum + 1).padStart(3, '0')}.json`;
        } else {
          filename = `arms${String(maxNum > 0 ? maxNum : 1).padStart(3, '0')}.json`;
        }
      }
    } else if (response.status === 404) {
      // Folder does not exist, start with arms001.json
      filename = 'arms001.json';
    }
    
    if (!customConfig) {
      // Save assignment cache to prevent subsequent re-allocation
      localStorage.setItem('arms_assigned_filename_folder', folder);
      localStorage.setItem('arms_assigned_filename', filename);
    }
    
    return { folder, filename };
  } catch (err) {
    console.error("Failed to dynamically allocate backup filename from GitHub. Falling back:", err);
    return { folder, filename: 'arms001.json' };
  }
};

/**
 * Auto-detects/generates the correct folder and file path on GitHub for a given set of credentials.
 */
export const autoDetectGitHubPath = async (owner: string, repo: string, token: string): Promise<string> => {
  const selectedMonth = localStorage.getItem('arms_selected_month');
  const selectedYear = localStorage.getItem('arms_selected_year');
  
  let m = selectedMonth;
  let y = selectedYear;
  
  if (!m || !y) {
    const currentEth = getCurrentEthiopianDate(); // e.g. "2018-11-15"
    const parts = currentEth.split('-');
    y = parts[0];
    m = parts[1];
  }
  
  const folder = getFolderName(y, m);
  
  try {
    const listUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${folder}`;
    const response = await fetch(listUrl, {
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });
    
    let filename = 'arms001.json';
    
    if (response.ok) {
      const files = await response.json();
      if (Array.isArray(files)) {
        let maxNum = 0;
        files.forEach(f => {
          const match = f.name.match(/^arms(\d+)\.json$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxNum) {
              maxNum = num;
            }
          }
        });
        
        filename = `arms${String(maxNum + 1).padStart(3, '0')}.json`;
      }
    }
    
    return `${folder}/${filename}`;
  } catch (err) {
    console.error("Auto-detect path failed:", err);
    return `${folder}/arms001.json`;
  }
};

const GITHUB_META_TIMEOUT_MS = 15000;
const GITHUB_CONTENT_TIMEOUT_MS = 60000;

export type GitHubLookupErrorCode =
  | 'NOT_CONFIGURED'
  | 'AUTH'
  | 'NOT_FOUND'
  | 'RATE_LIMIT'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'READ_ERROR';

const fetchWithTimeout = async (
  url: string,
  init: RequestInit = {},
  timeoutMs: number = GITHUB_META_TIMEOUT_MS
): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const classifyGitHubStatus = (res: Response): GitHubLookupErrorCode => {
  const remaining = res.headers.get('x-ratelimit-remaining');
  if (res.status === 429 || (res.status === 403 && remaining === '0')) return 'RATE_LIMIT';
  if (res.status === 401 || res.status === 403) return 'AUTH';
  if (res.status === 404) return 'NOT_FOUND';
  return 'READ_ERROR';
};

const classifyFetchError = (err: unknown): GitHubLookupErrorCode => {
  if (err && typeof err === 'object' && (err as any).name === 'AbortError') return 'TIMEOUT';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'NETWORK';
  if (err instanceof TypeError) return 'NETWORK';
  return 'READ_ERROR';
};

export const parseGitHubJsonText = (text: string): AppData => JSON.parse(text) as AppData;

export const ARMS_CONTROL_FILE_PATH = 'arms-control.json';

export interface ArmsControlFileData {
  viewEnabled: boolean;
  deletedKeyHashes: string[];
  updatedAt: string;
}

const normalizeControlData = (raw: any): ArmsControlFileData => {
  const viewEnabled = typeof raw?.viewEnabled === 'boolean' ? raw.viewEnabled : true;
  const deletedKeyHashes: string[] = Array.isArray(raw?.deletedKeyHashes)
    ? Array.from(
        new Set<string>(
          raw.deletedKeyHashes
            .filter((item: unknown): item is string => typeof item === 'string')
            .map((item: string) => item.trim().toLowerCase())
            .filter(Boolean)
        )
      )
    : [];
  const updatedAt = typeof raw?.updatedAt === 'string' ? raw.updatedAt : '';
  return { viewEnabled, deletedKeyHashes, updatedAt };
};

export const readControlFileFromGitHub = async (
  creds?: { owner: string; repo: string; token: string }
): Promise<{
  status: 'ok' | 'missing' | 'error';
  data: ArmsControlFileData | null;
  sha: string | null;
  error: string | null;
  errorCode: GitHubLookupErrorCode | null;
}> => {
  const config = creds
    ? { owner: creds.owner, repo: creds.repo, token: creds.token, enabled: true }
    : getGitHubConfig();

  if ((!config.enabled && !creds) || !config.token?.trim() || !config.owner?.trim() || !config.repo?.trim()) {
    return { status: 'error', data: null, sha: null, error: 'GitHub Sync not configured', errorCode: 'NOT_CONFIGURED' };
  }

  const fileRes = await fetchFileTextFromGitHub(
    config.owner.trim(),
    config.repo.trim(),
    config.token.trim(),
    ARMS_CONTROL_FILE_PATH,
    { noStore: true }
  );

  if (fileRes.errorCode === 'NOT_FOUND') {
    return {
      status: 'missing',
      data: { viewEnabled: true, deletedKeyHashes: [], updatedAt: '' },
      sha: null,
      error: null,
      errorCode: null
    };
  }

  if (fileRes.error || fileRes.text === null) {
    return {
      status: 'error',
      data: null,
      sha: null,
      error: fileRes.error || 'Unable to read control file',
      errorCode: fileRes.errorCode || 'READ_ERROR'
    };
  }

  try {
    const parsed = JSON.parse(fileRes.text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        status: 'error',
        data: null,
        sha: fileRes.sha,
        error: 'Control file format is invalid',
        errorCode: 'READ_ERROR'
      };
    }
    return {
      status: 'ok',
      data: normalizeControlData(parsed),
      sha: fileRes.sha,
      error: null,
      errorCode: null
    };
  } catch (err) {
    return {
      status: 'error',
      data: null,
      sha: fileRes.sha,
      error: err instanceof Error ? err.message : 'Failed to parse control file',
      errorCode: 'READ_ERROR'
    };
  }
};

export const writeControlFileToGitHub = async (
  patch: {
    viewEnabled?: boolean;
    addDeletedKeyHashes?: string[];
  }
): Promise<{
  success: boolean;
  data: ArmsControlFileData | null;
  error: string | null;
  errorCode?: GitHubLookupErrorCode | null;
}> => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') {
    return {
      success: false,
      data: null,
      error: 'Control file cannot be modified in view-only mode.',
      errorCode: 'AUTH'
    };
  }

  const config = getGitHubConfig();
  if (!config.enabled || !config.token?.trim() || !config.owner?.trim() || !config.repo?.trim()) {
    return {
      success: false,
      data: null,
      error: 'GitHub Sync not configured',
      errorCode: 'NOT_CONFIGURED'
    };
  }

  const owner = config.owner.trim();
  const repo = config.repo.trim();
  const token = config.token.trim();
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${ARMS_CONTROL_FILE_PATH}`;

  const addHashes = (patch.addDeletedKeyHashes || [])
    .filter((h): h is string => typeof h === 'string')
    .map(h => h.trim().toLowerCase())
    .filter(Boolean);

  const MAX_RETRIES = 3;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const backoffDelay = Math.pow(2, attempt) * 250 + Math.floor(Math.random() * 100);
      await new Promise(resolve => setTimeout(resolve, backoffDelay));
    }

    const latest = await readControlFileFromGitHub({ owner, repo, token });
    if (latest.status === 'error') {
      return {
        success: false,
        data: null,
        error: latest.error || 'Could not read current control file from GitHub.',
        errorCode: latest.errorCode
      };
    }

    const base: ArmsControlFileData = latest.data || {
      viewEnabled: true,
      deletedKeyHashes: [],
      updatedAt: ''
    };

    const mergedHashes = Array.from(new Set([...base.deletedKeyHashes, ...addHashes]));
    const nextData: ArmsControlFileData = {
      viewEnabled: typeof patch.viewEnabled === 'boolean' ? patch.viewEnabled : base.viewEnabled,
      deletedKeyHashes: mergedHashes,
      updatedAt: new Date().toISOString()
    };

    const body: Record<string, unknown> = {
      message: `ARMS Control Update: ${nextData.updatedAt}`,
      content: toBase64(JSON.stringify(nextData, null, 2))
    };
    if (latest.sha) {
      body.sha = latest.sha;
    }

    try {
      const response = await fetchWithTimeout(
        url,
        {
          method: 'PUT',
          cache: 'no-store',
          headers: {
            'Authorization': `token ${token}`,
            'Content-Type': 'application/json',
            'Accept': 'application/vnd.github.v3+json'
          },
          body: JSON.stringify(body)
        },
        GITHUB_META_TIMEOUT_MS
      );

      if ((response.status === 409 || response.status === 422) && attempt < MAX_RETRIES) {
        continue;
      }

      if (!response.ok) {
        const errText = await response.text();
        let errMsg = `GitHub Error ${response.status}: `;
        try {
          const parsed = JSON.parse(errText);
          errMsg += parsed.message || errText;
        } catch {
          errMsg += errText || response.statusText;
        }
        return {
          success: false,
          data: null,
          error: errMsg,
          errorCode: classifyGitHubStatus(response)
        };
      }

      return { success: true, data: nextData, error: null, errorCode: null };
    } catch (err) {
      return {
        success: false,
        data: null,
        error: err instanceof Error ? err.message : String(err),
        errorCode: classifyFetchError(err)
      };
    }
  }

  return {
    success: false,
    data: null,
    error: 'Conflict updating control file on GitHub. Please try again.',
    errorCode: 'READ_ERROR'
  };
};

const isControlFilePath = (filePath: string): boolean => {
  const normalized = (filePath || '').trim().replace(/^\/+/, '').toLowerCase();
  return normalized === ARMS_CONTROL_FILE_PATH.toLowerCase();
};

const fetchFileTextFromGitHub = async (
  owner: string,
  repo: string,
  token: string,
  filePath: string,
  options?: {
    ifNoneMatch?: string;
    cachedSha?: string;
    shortConditionalTimeout?: boolean;
    noStore?: boolean;
  }
): Promise<{
  text: string | null;
  sha: string | null;
  etag: string | null;
  notModified?: boolean;
  status?: number;
  error: string | null;
  errorCode: GitHubLookupErrorCode | null;
}> => {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;
  const ifNoneMatch = options?.ifNoneMatch || '';
  const cachedSha = options?.cachedSha || '';
  const initialTimeoutMs = (options?.shortConditionalTimeout || options?.noStore)
    ? GITHUB_META_TIMEOUT_MS
    : GITHUB_CONTENT_TIMEOUT_MS;
  const headers: Record<string, string> = {
    'Authorization': `token ${token}`,
    'Accept': 'application/vnd.github.v3+json'
  };
  if (ifNoneMatch && !options?.noStore) {
    headers['If-None-Match'] = ifNoneMatch;
  }

  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), initialTimeoutMs);
  try {
    const fetchInit: RequestInit = { headers, signal: controller.signal };
    if (options?.noStore) {
      fetchInit.cache = 'no-store';
    }
    const res = await fetch(url, fetchInit);

    if (res.status === 304) {
      return {
        text: null,
        sha: cachedSha || null,
        etag: res.headers.get('etag') || ifNoneMatch || null,
        notModified: true,
        status: 304,
        error: null,
        errorCode: null
      };
    }

    if (!res.ok) {
      return {
        text: null,
        sha: null,
        etag: null,
        status: res.status,
        error: res.statusText || `HTTP ${res.status}`,
        errorCode: classifyGitHubStatus(res)
      };
    }

    // 200 OK with body: switch to the 60s content timeout for downloading the body.
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), GITHUB_CONTENT_TIMEOUT_MS);

    const etag = res.headers.get('etag');
    const json = await res.json();
    const sha = typeof json?.sha === 'string' ? json.sha : null;
    if (cachedSha && sha && sha === cachedSha) {
      return { text: null, sha, etag, notModified: true, status: res.status, error: null, errorCode: null };
    }
    if (typeof json?.content === 'string' && json.content.trim().length > 0 && json.encoding !== 'none') {
      return { text: fromBase64(json.content), sha, etag, status: res.status, error: null, errorCode: null };
    }

    // Large files (> 1 MB): fetch raw content first (works on private repos), fall back to download_url
    const rawRes = await fetchWithTimeout(
      url,
      {
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github.v3.raw'
        }
      },
      GITHUB_CONTENT_TIMEOUT_MS
    );
    if (rawRes.ok) {
      const rawText = await rawRes.text();
      if (rawText.trim().length > 0) {
        return { text: rawText, sha, etag, status: rawRes.status, error: null, errorCode: null };
      }
    } else if (classifyGitHubStatus(rawRes) !== 'NOT_FOUND' && !json?.download_url) {
      return {
        text: null,
        sha,
        etag,
        status: rawRes.status,
        error: rawRes.statusText || `HTTP ${rawRes.status}`,
        errorCode: classifyGitHubStatus(rawRes)
      };
    }

    if (typeof json?.download_url === 'string' && json.download_url) {
      const dlRes = await fetchWithTimeout(json.download_url, {}, GITHUB_CONTENT_TIMEOUT_MS);
      if (dlRes.ok) {
        const dlText = await dlRes.text();
        if (dlText.trim().length > 0) {
          return { text: dlText, sha, etag, status: dlRes.status, error: null, errorCode: null };
        }
      } else {
        return {
          text: null,
          sha,
          etag,
          status: dlRes.status,
          error: dlRes.statusText || `HTTP ${dlRes.status}`,
          errorCode: classifyGitHubStatus(dlRes)
        };
      }
    }

    return { text: null, sha, etag, error: 'File content could not be read', errorCode: 'READ_ERROR' };
  } catch (err) {
    return {
      text: null,
      sha: null,
      etag: null,
      error: err instanceof Error ? err.message : String(err),
      errorCode: classifyFetchError(err)
    };
  } finally {
    clearTimeout(timer);
  }
};

export const fetchFileConditionalFromGitHub = async (
  owner: string,
  repo: string,
  token: string,
  filePath: string,
  ifNoneMatch?: string,
  cachedSha?: string
) => {
  return fetchFileTextFromGitHub(owner, repo, token, filePath, {
    ifNoneMatch,
    cachedSha,
    shortConditionalTimeout: true
  });
};

export const fetchCloudFileLastUpdated = async (
  owner: string,
  repo: string,
  token: string,
  filePath: string
): Promise<string | null> => {
  try {
    const url = `https://api.github.com/repos/${owner}/${repo}/commits?path=${encodeURIComponent(filePath)}&per_page=1`;
    const res = await fetchWithTimeout(
      url,
      {
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      },
      GITHUB_META_TIMEOUT_MS
    );
    if (!res.ok) return null;
    const commits = await res.json();
    if (!Array.isArray(commits) || commits.length === 0) return null;
    const date = commits[0]?.commit?.committer?.date || commits[0]?.commit?.author?.date;
    return typeof date === 'string' && date.trim() ? date : null;
  } catch {
    return null;
  }
};

export const fetchFromGitHub = async (
  customPath?: string,
  force: boolean = false,
  creds?: { owner: string; repo: string; token: string }
): Promise<{ data: AppData | null, sha: string | null, error: string | null, errorCode?: GitHubLookupErrorCode | null }> => {
  const config = creds
    ? { owner: creds.owner, repo: creds.repo, token: creds.token, path: customPath || 'arms_db.json', enabled: true }
    : getGitHubConfig();

  if ((!config.enabled && !force && !creds) || !config.token || !config.owner || !config.repo) {
    return { data: null, sha: null, error: 'GitHub Sync not configured', errorCode: 'NOT_CONFIGURED' };
  }

  try {
    // 1. Verify repository access first to differentiate between "empty repo/new file" and "wrong repo/invalid token"
    const repoUrl = `https://api.github.com/repos/${config.owner}/${config.repo}`;
    const repoResponse = await fetchWithTimeout(
      repoUrl,
      {
        headers: {
          'Authorization': `token ${config.token}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      },
      GITHUB_META_TIMEOUT_MS
    );

    if (!repoResponse.ok) {
      const statusCode = classifyGitHubStatus(repoResponse);
      if (statusCode === 'RATE_LIMIT') {
        return { data: null, sha: null, error: 'GitHub API rate limit reached. Please wait and try again.', errorCode: 'RATE_LIMIT' };
      } else if (statusCode === 'AUTH') {
        return { data: null, sha: null, error: 'Invalid GitHub token or insufficient permissions (check repository access/scopes).', errorCode: 'AUTH' };
      } else if (statusCode === 'NOT_FOUND') {
        return { data: null, sha: null, error: 'Repository not found. Double check repository owner, repository name, and token scopes.', errorCode: 'NOT_FOUND' };
      } else {
        return { data: null, sha: null, error: `GitHub API Error verifying repository: ${repoResponse.statusText}`, errorCode: statusCode };
      }
    }

    // Determine target path dynamically if not specified
    let targetPath = customPath || config.path;
    if (!targetPath || targetPath === 'arms_db.json') {
      const { folder, filename } = await getActiveFolderAndFile(creds ? (config as GitHubConfig) : undefined);
      targetPath = `${folder}/${filename}`;
    }

    // 2. Fetch file contents (supports files > 1 MB with 60s timeout).
    const fileRes = await fetchFileTextFromGitHub(config.owner, config.repo, config.token, targetPath);

    if (fileRes.errorCode === 'NOT_FOUND') {
      // File doesn't exist yet, not an error per se, just needs initial push
      return { data: null, sha: null, error: null };
    }
    if (fileRes.error || fileRes.text === null) {
      return {
        data: null,
        sha: null,
        error: `GitHub API Error: ${fileRes.error || 'Unable to read file'}`,
        errorCode: fileRes.errorCode || 'READ_ERROR'
      };
    }

    const data = parseGitHubJsonText(fileRes.text);
    
    // Update local config with SHA if it matches the main config path (backwards compatibility)
    if (!creds && targetPath === config.path) {
      saveGitHubConfig({ ...config, sha: fileRes.sha || undefined });
    }

    return { data, sha: fileRes.sha, error: null };
  } catch (error) {
    return {
      data: null,
      sha: null,
      error: error instanceof Error ? error.message : String(error),
      errorCode: classifyFetchError(error)
    };
  }
};

export const LAST_SYNC_SUCCESS_KEY = 'arms_last_sync_success_at';
export const LAST_SYNC_FAILED_KEY = 'arms_last_sync_failed';
export const LAST_SYNC_ERROR_KEY = 'arms_last_sync_error';
export const UNSYNCED_SINCE_KEY = 'arms_unsynced_since';
export const SYNC_STATUS_CHANGED_EVENT = 'arms_sync_status_changed';
export const GITHUB_PUSH_TIMEOUT_MS = 20000;

export type SyncErrorKind =
  | 'offline'
  | 'timeout'
  | 'rate_limit'
  | 'server'
  | 'auth'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'not_configured'
  | 'unknown';

export interface LastSyncErrorRecord {
  message: string;
  status: number | null;
  at: string;
  path: string;
  kind: SyncErrorKind;
  retryable: boolean;
  retryAfterMs?: number | null;
}

export const emitSyncStatusChanged = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SYNC_STATUS_CHANGED_EVENT));
  }
};

export const parseRetryAfterMs = (headerValue: string | null | undefined): number | null => {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
};

export const classifyPushHttpError = (
  status: number,
  message: string,
  headers?: Pick<Headers, 'get'> | null
): { kind: SyncErrorKind; retryable: boolean; retryAfterMs: number | null; plainMessage: string } => {
  const remaining = headers?.get('x-ratelimit-remaining') ?? null;
  const retryAfterHeader = headers?.get('retry-after') ?? null;
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
  const lowerMsg = (message || '').toLowerCase();

  if (status === 401) {
    return {
      kind: 'auth',
      retryable: false,
      retryAfterMs: null,
      plainMessage: message || 'Invalid GitHub token or unauthorized (401).'
    };
  }

  if (status === 403) {
    const isRateOrSecondary =
      remaining === '0' ||
      Boolean(retryAfterHeader && retryAfterHeader.trim() !== '') ||
      lowerMsg.includes('rate limit') ||
      lowerMsg.includes('secondary');
    if (isRateOrSecondary) {
      return {
        kind: 'rate_limit',
        retryable: true,
        retryAfterMs,
        plainMessage: message || 'GitHub rate or secondary limit reached (403).'
      };
    }
    return {
      kind: 'forbidden',
      retryable: false,
      retryAfterMs: null,
      plainMessage: message || 'Invalid GitHub token or insufficient permissions (403).'
    };
  }

  if (status === 429) {
    return {
      kind: 'rate_limit',
      retryable: true,
      retryAfterMs,
      plainMessage: message || 'GitHub rate limit reached (429).'
    };
  }

  if (status === 404) {
    return {
      kind: 'not_found',
      retryable: false,
      retryAfterMs: null,
      plainMessage: message || 'Repository or file path not found (404).'
    };
  }

  if (status === 409 || status === 422) {
    return {
      kind: 'conflict',
      retryable: true,
      retryAfterMs: null,
      plainMessage: message || `GitHub conflict (${status}).`
    };
  }

  if (status >= 500) {
    return {
      kind: 'server',
      retryable: true,
      retryAfterMs,
      plainMessage: message || `GitHub server error (${status}).`
    };
  }

  return {
    kind: 'unknown',
    retryable: true,
    retryAfterMs,
    plainMessage: message || `GitHub error (${status}).`
  };
};

const recordPushFailure = (
  record: LastSyncErrorRecord,
  options?: { markUnsynced?: boolean }
) => {
  try {
    localStorage.setItem(LAST_SYNC_FAILED_KEY, 'true');
    localStorage.setItem(LAST_SYNC_ERROR_KEY, JSON.stringify(record));
    if (options?.markUnsynced !== false && !localStorage.getItem(UNSYNCED_SINCE_KEY)) {
      localStorage.setItem(UNSYNCED_SINCE_KEY, record.at);
    }
  } catch {
    // Ignore storage quota errors
  }
  emitSyncStatusChanged();
};

const recordPushSuccess = () => {
  try {
    localStorage.setItem(LAST_SYNC_SUCCESS_KEY, new Date().toISOString());
    localStorage.setItem(LAST_SYNC_FAILED_KEY, 'false');
    localStorage.removeItem(LAST_SYNC_ERROR_KEY);
    localStorage.removeItem(UNSYNCED_SINCE_KEY);
  } catch {
    // Ignore storage quota errors
  }
  emitSyncStatusChanged();
};

export const pushToGitHub = async (
  data: AppData,
  customPath?: string,
  force: boolean = false
): Promise<{ success: boolean; error: string | null; errorInfo?: LastSyncErrorRecord | null }> => {
  const config = getGitHubConfig();
  if ((!config.enabled && !force) || !config.token || !config.owner || !config.repo) {
    const errorInfo: LastSyncErrorRecord = {
      message: 'GitHub Sync not configured',
      status: null,
      at: new Date().toISOString(),
      path: customPath || config.path || '',
      kind: 'not_configured',
      retryable: false,
      retryAfterMs: null
    };
    if (config.enabled) {
      recordPushFailure(errorInfo, { markUnsynced: false });
    } else {
      try {
        localStorage.setItem(LAST_SYNC_FAILED_KEY, 'true');
      } catch {}
      emitSyncStatusChanged();
    }
    return { success: false, error: errorInfo.message, errorInfo };
  }

  // Determine target path dynamically if not specified
  let targetPath = customPath || config.path;
  if (!targetPath || targetPath === 'arms_db.json') {
    const { folder, filename } = await getActiveFolderAndFile();
    targetPath = `${folder}/${filename}`;
  }

  const url = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${targetPath}`;
  const content = toBase64(JSON.stringify(data, null, 2));

  // Helper to perform the PUT request with 20s timeout
  const performPut = async (sha?: string) => {
    const body: Record<string, unknown> = {
      message: `ARMS Auto-Sync [${targetPath}]: ${new Date().toISOString()}`,
      content
    };
    if (sha) body.sha = sha;

    return fetchWithTimeout(
      url,
      {
        method: 'PUT',
        headers: {
          'Authorization': `token ${config.token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/vnd.github.v3+json'
        },
        body: JSON.stringify(body)
      },
      GITHUB_PUSH_TIMEOUT_MS
    );
  };

  try {
    // Single GET to fetch current remote SHA (no separate repo-check GET; PUT reports 401/403/404 directly)
    let currentSha: string | undefined = undefined;
    const checkRes = await fetchWithTimeout(
      url,
      {
        headers: {
          'Authorization': `token ${config.token}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      },
      GITHUB_PUSH_TIMEOUT_MS
    );
    if (checkRes.ok) {
      const checkJson = await checkRes.json();
      currentSha = checkJson.sha;
    } else if (checkRes.status !== 404) {
      // Fail fast on auth/forbidden/rate-limit/server errors returned by the SHA GET
      const errText = await checkRes.text();
      let errDetail = '';
      try {
        const parsed = JSON.parse(errText);
        errDetail = parsed.message || errText;
      } catch {
        errDetail = errText || checkRes.statusText;
      }
      const classified = classifyPushHttpError(checkRes.status, errDetail, checkRes.headers);
      const errorInfo: LastSyncErrorRecord = {
        message: `GitHub Error ${checkRes.status}: ${classified.plainMessage}`,
        status: checkRes.status,
        at: new Date().toISOString(),
        path: targetPath,
        kind: classified.kind,
        retryable: classified.retryable,
        retryAfterMs: classified.retryAfterMs
      };
      recordPushFailure(errorInfo);
      return { success: false, error: errorInfo.message, errorInfo };
    }

    // Try PUT with detected SHA (if file exists)
    let response = await performPut(currentSha);

    // Existing exponential backoff retry loop for Conflict (409) or SHA mismatch (422).
    // Note: retries re-send the local snapshot (can overwrite a remote edit made on another device).
    const MAX_RETRIES = 3;
    let attempt = 0;

    while ((response.status === 409 || response.status === 422) && attempt < MAX_RETRIES) {
      attempt++;
      const backoffDelay = Math.pow(2, attempt) * 250 + Math.floor(Math.random() * 100);
      await new Promise(resolve => setTimeout(resolve, backoffDelay));

      const getRes = await fetchWithTimeout(
        url,
        {
          headers: {
            'Authorization': `token ${config.token}`,
            'Accept': 'application/vnd.github.v3+json'
          }
        },
        GITHUB_PUSH_TIMEOUT_MS
      );

      let freshSha: string | undefined = undefined;
      if (getRes.ok) {
        const getJson = await getRes.json();
        freshSha = getJson.sha;
      }

      response = await performPut(freshSha);
    }

    if (!response.ok) {
      const errText = await response.text();
      let errDetail = '';
      try {
        const parsed = JSON.parse(errText);
        errDetail = parsed.message || errText;
      } catch {
        errDetail = errText || response.statusText;
      }
      const classified = classifyPushHttpError(response.status, errDetail, response.headers);
      const errorInfo: LastSyncErrorRecord = {
        message: `GitHub Error ${response.status}: ${classified.plainMessage}`,
        status: response.status,
        at: new Date().toISOString(),
        path: targetPath,
        kind: classified.kind,
        retryable: classified.retryable,
        retryAfterMs: classified.retryAfterMs
      };
      recordPushFailure(errorInfo);
      return { success: false, error: errorInfo.message, errorInfo };
    }

    const json = await response.json();
    if (targetPath === config.path && json?.content?.sha) {
      saveGitHubConfig({ ...config, sha: json.content.sha });
    }

    recordPushSuccess();
    return { success: true, error: null, errorInfo: null };
  } catch (error) {
    const code = classifyFetchError(error);
    const kind: SyncErrorKind =
      code === 'TIMEOUT' ? 'timeout' : code === 'NETWORK' ? 'offline' : 'unknown';
    const rawMsg = error instanceof Error ? error.message : String(error);
    const errorInfo: LastSyncErrorRecord = {
      message: rawMsg || (kind === 'timeout' ? 'Request timed out (20s).' : 'Network error.'),
      status: null,
      at: new Date().toISOString(),
      path: targetPath,
      kind,
      retryable: true,
      retryAfterMs: null
    };
    recordPushFailure(errorInfo);
    return { success: false, error: errorInfo.message, errorInfo };
  }
};

export const deleteFromGitHub = async (customPath?: string, force: boolean = false): Promise<{ success: boolean, error: string | null }> => {
  const config = getGitHubConfig();
  if ((!config.enabled && !force) || !config.token || !config.owner || !config.repo) {
    return { success: false, error: 'GitHub Sync not configured' };
  }

  let targetPath = customPath || config.path;
  if (!targetPath || targetPath === 'arms_db.json') {
    const { folder, filename } = await getActiveFolderAndFile();
    targetPath = `${folder}/${filename}`;
  }

  const url = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${targetPath}`;

  try {
    const checkRes = await fetch(url, {
      headers: {
        'Authorization': `token ${config.token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    if (!checkRes.ok) {
      if (checkRes.status === 404) {
        return { success: true, error: null };
      }
      throw new Error(`GitHub API Error: ${checkRes.statusText}`);
    }

    const checkJson = await checkRes.json();
    const sha = checkJson.sha;

    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Authorization': `token ${config.token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/vnd.github.v3+json'
      },
      body: JSON.stringify({
        message: `ARMS Factory Reset Delete [${targetPath}]: ${new Date().toISOString()}`,
        sha: sha
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      let errMsg = `GitHub Error ${response.status}: `;
      try {
        const parsed = JSON.parse(errText);
        errMsg += parsed.message || errText;
      } catch {
        errMsg += errText || response.statusText;
      }
      throw new Error(errMsg);
    }

    return { success: true, error: null };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
};

export interface GitHubUserBackup {
  filename: string;
  folder: string;
  path: string;
  sha: string;
  size: number;
}

/**
 * Scans a folder in GitHub to list all registered user backup JSON files.
 */
export const listUserBackups = async (folderName: string): Promise<{ backups: GitHubUserBackup[], error: string | null }> => {
  const config = getGitHubConfig();
  if (!config.enabled || !config.token || !config.owner || !config.repo) {
    return { backups: [], error: 'GitHub Sync not configured' };
  }

  try {
    const url = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${folderName}`;
    const response = await fetch(url, {
      headers: {
        'Authorization': `token ${config.token}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    if (!response.ok) {
      if (response.status === 404) {
        return { backups: [], error: null }; // Folder doesn't exist yet (no users have saved)
      }
      throw new Error(`GitHub API Error: ${response.statusText}`);
    }

    const files = await response.json();
    if (!Array.isArray(files)) {
      return { backups: [], error: 'Target path is not a folder.' };
    }

    const backups: GitHubUserBackup[] = [];
    files.forEach(f => {
      if (f.name.match(/^arms\d+\.json$/)) {
        backups.push({
          filename: f.name,
          folder: folderName,
          path: f.path,
          sha: f.sha,
          size: f.size
        });
      }
    });

    return { backups, error: null };
  } catch (error) {
    return { backups: [], error: error instanceof Error ? error.message : String(error) };
  }
};

export interface RepoFileDetail {
  path: string;
  name: string;
  folder: string;
}

export const listAllRepositoryBackups = async (
  creds?: { owner: string; repo: string; token: string }
): Promise<{ files: RepoFileDetail[], error: string | null, errorCode?: GitHubLookupErrorCode | null }> => {
  const config = creds
    ? { owner: creds.owner, repo: creds.repo, token: creds.token, path: 'arms_db.json', enabled: true }
    : getGitHubConfig();

  if ((!config.enabled && !creds) || !config.token || !config.owner || !config.repo) {
    return { files: [], error: 'GitHub Sync not configured', errorCode: 'NOT_CONFIGURED' };
  }

  try {
    const rootUrl = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/`;
    const response = await fetchWithTimeout(
      rootUrl,
      {
        headers: {
          'Authorization': `token ${config.token}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      },
      GITHUB_META_TIMEOUT_MS
    );

    if (!response.ok) {
      const code = classifyGitHubStatus(response);
      return {
        files: [],
        error: `GitHub API Error: ${response.statusText || response.status}`,
        errorCode: code
      };
    }

    const rootItems = await response.json();
    if (!Array.isArray(rootItems)) {
      return { files: [], error: 'Root is not a directory.', errorCode: 'READ_ERROR' };
    }

    const filesList: RepoFileDetail[] = [];
    const folderPromises: Promise<any>[] = [];

    for (const item of rootItems) {
      if (item.type === 'dir') {
        const folderName = item.name;
        const folderUrl = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${folderName}`;
        const folderPromise = fetchWithTimeout(
          folderUrl,
          {
            headers: {
              'Authorization': `token ${config.token}`,
              'Accept': 'application/vnd.github.v3+json'
            }
          },
          GITHUB_META_TIMEOUT_MS
        ).then(async (res) => {
          if (res.ok) {
            const subItems = await res.json();
            if (Array.isArray(subItems)) {
              subItems.forEach((sub) => {
                if (sub.type === 'file' && sub.name.endsWith('.json')) {
                  filesList.push({
                    path: sub.path,
                    name: sub.name,
                    folder: folderName
                  });
                }
              });
            }
          }
        }).catch((err) => {
          console.error(`Error scanning folder ${folderName}:`, err);
        });
        folderPromises.push(folderPromise);
      } else if (item.type === 'file' && item.name.endsWith('.json') && !isControlFilePath(item.path)) {
        filesList.push({
          path: item.path,
          name: item.name,
          folder: 'root'
        });
      }
    }

    await Promise.all(folderPromises);
    filesList.sort((a, b) => a.path.localeCompare(b.path));

    return { files: filesList, error: null };
  } catch (error) {
    return {
      files: [],
      error: error instanceof Error ? error.message : String(error),
      errorCode: classifyFetchError(error)
    };
  }
};

export interface FindFilesProgress {
  phase: 'checking_target' | 'listing' | 'scanning';
  checked?: number;
  total?: number;
}

export interface FindFilesOptions {
  preferredPath?: string;
  currentMonthFolder?: string;
  currentYear?: string;
  currentMonth?: string;
  onProgress?: (info: FindFilesProgress) => void;
}

/**
 * Searches files in the repository to find those that contain any of the given secret/API keys.
 */
export const findFilesBySecretKey = async (
  secretKey: string | string[],
  creds?: { owner: string; repo: string; token: string },
  options?: FindFilesOptions
): Promise<{
  paths: string[];
  error: string | null;
  errorCode?: GitHubLookupErrorCode | null;
  unreadablePaths?: string[];
  prefetchedMatch?: { path: string; data: AppData };
}> => {
  const config = creds
    ? { owner: creds.owner, repo: creds.repo, token: creds.token, path: 'arms_db.json', enabled: true }
    : getGitHubConfig();

  if ((!config.enabled && !creds) || !config.token || !config.owner || !config.repo) {
    return { paths: [], error: 'GitHub Sync not configured', errorCode: 'NOT_CONFIGURED' };
  }

  try {
    const rawKeys = Array.isArray(secretKey) ? secretKey : [secretKey];
    const resolvedKeys = await Promise.all(
      rawKeys
        .map(k => (typeof k === 'string' ? k.trim() : ''))
        .filter(Boolean)
        .map(k => getShareId(k))
    );
    const targetKeys = Array.from(new Set(resolvedKeys.map(k => k.trim()).filter(Boolean)));
    if (targetKeys.length === 0) {
      return { paths: [], error: null };
    }

    const unreadablePaths: string[] = [];
    const isFatalCode = (code?: GitHubLookupErrorCode | null) =>
      code === 'AUTH' || code === 'RATE_LIMIT' || code === 'TIMEOUT' || code === 'NETWORK';

    const checkFile = async (
      filePath: string
    ): Promise<{
      matched: boolean;
      parsedData?: AppData;
      fatalError?: string;
      fatalCode?: GitHubLookupErrorCode;
      unreadable?: boolean;
    }> => {
      const fileRes = await fetchFileTextFromGitHub(config.owner, config.repo, config.token, filePath);
      if (fileRes.errorCode === 'NOT_FOUND') {
        return { matched: false };
      }
      if (fileRes.error || fileRes.text === null) {
        if (isFatalCode(fileRes.errorCode)) {
          return { matched: false, fatalError: fileRes.error || 'GitHub request failed', fatalCode: fileRes.errorCode! };
        }
        return { matched: false, unreadable: true };
      }
      try {
        const parsed = parseGitHubJsonText(fileRes.text);
        const fileSecretKey = ((parsed as any).secretKey || parsed.securityCredentials?.secretKey || '').trim();
        const fileApiKeyId = ((parsed as any).apiKeyId || parsed.securityCredentials?.apiKeyId || '').trim();
        const matched = Boolean(
          (fileSecretKey && targetKeys.includes(fileSecretKey)) ||
          (fileApiKeyId && targetKeys.includes(fileApiKeyId))
        );
        return matched ? { matched: true, parsedData: parsed } : { matched: false };
      } catch (e) {
        console.error(`Error parsing JSON in file ${filePath}:`, e);
        return { matched: false, unreadable: true };
      }
    };

    const isCurrentMonthFolder = (folder: string): boolean => {
      if (!folder) return false;
      if (options?.currentYear && options?.currentMonth) {
        return isSameMonthFolder(folder, options.currentYear, options.currentMonth);
      }
      if (options?.currentMonthFolder) {
        return folder.trim().toLowerCase() === options.currentMonthFolder.trim().toLowerCase();
      }
      return false;
    };

    const preferredPath = options?.preferredPath?.trim();
    const preferredFolder = preferredPath && preferredPath.includes('/')
      ? preferredPath.split('/')[0]
      : '';
    const preferredFileName = preferredPath
      ? (preferredPath.split('/').pop() || '').trim().toLowerCase()
      : '';

    // Fast path: check preferredPath (payload.p) ONLY when it belongs to the current month's folder
    let fastPathChecked = false;
    if (preferredPath && !isControlFilePath(preferredPath) && isCurrentMonthFolder(preferredFolder)) {
      fastPathChecked = true;
      options?.onProgress?.({ phase: 'checking_target' });
      const fastRes = await checkFile(preferredPath);
      if (fastRes.fatalCode) {
        return { paths: [], error: fastRes.fatalError || 'GitHub request failed', errorCode: fastRes.fatalCode };
      }
      if (fastRes.matched && fastRes.parsedData) {
        return {
          paths: [preferredPath],
          error: null,
          prefetchedMatch: { path: preferredPath, data: fastRes.parsedData }
        };
      }
      if (fastRes.unreadable) {
        unreadablePaths.push(preferredPath);
      }
    }

    // Full scan fallback with concurrency capped at 5
    options?.onProgress?.({ phase: 'listing' });
    const { files, error, errorCode: listErrCode } = await listAllRepositoryBackups(creds);
    if (error) {
      return { paths: [], error, errorCode: listErrCode || 'READ_ERROR' };
    }

    const baseFiles = (fastPathChecked && preferredPath
      ? files.filter(f => f.path !== preferredPath)
      : files
    ).filter(f => !isControlFilePath(f.path));

    const getPriorityTier = (f: RepoFileDetail): number => {
      if (isCurrentMonthFolder(f.folder)) {
        if (preferredFileName && f.name.trim().toLowerCase() === preferredFileName) {
          return 0;
        }
        return 1;
      }
      return 2;
    };

    const filesToScan = [...baseFiles].sort((a, b) => getPriorityTier(a) - getPriorityTier(b));
    let preferredInCurrentMonthPending = filesToScan.filter(f => getPriorityTier(f) === 0).length;

    const total = filesToScan.length;
    const matchingPaths: string[] = [];
    let currentMonthMatch: { path: string; data: AppData } | undefined;
    let currentMonthMatchIsPreferred = false;
    let fatalError: string | null = null;
    let fatalCode: GitHubLookupErrorCode | null = null;
    let checked = 0;
    let nextIdx = 0;
    let stopEarly = false;

    const concurrency = 5;
    const worker = async () => {
      while (!stopEarly && nextIdx < filesToScan.length) {
        const idx = nextIdx++;
        const file = filesToScan[idx];
        const tier = getPriorityTier(file);
        const res = await checkFile(file.path);
        checked++;
        if (tier === 0 && preferredInCurrentMonthPending > 0) {
          preferredInCurrentMonthPending--;
        }
        options?.onProgress?.({ phase: 'scanning', checked, total });

        if (res.fatalCode) {
          fatalError = res.fatalError || 'GitHub request failed';
          fatalCode = res.fatalCode;
          stopEarly = true;
          return;
        }
        if (res.unreadable) {
          unreadablePaths.push(file.path);
        } else if (res.matched) {
          matchingPaths.push(file.path);
          if (tier === 0) {
            currentMonthMatch = res.parsedData ? { path: file.path, data: res.parsedData } : undefined;
            currentMonthMatchIsPreferred = true;
            stopEarly = true;
            return;
          }
          if (tier === 1 && !currentMonthMatchIsPreferred) {
            if (!currentMonthMatch && res.parsedData) {
              currentMonthMatch = { path: file.path, data: res.parsedData };
            }
            if (preferredInCurrentMonthPending === 0) {
              stopEarly = true;
              return;
            }
          }
        } else if (tier === 0 && preferredInCurrentMonthPending === 0 && currentMonthMatch) {
          stopEarly = true;
          return;
        }
      }
    };

    if (filesToScan.length > 0) {
      options?.onProgress?.({ phase: 'scanning', checked: 0, total });
      const workers = Array.from({ length: Math.min(concurrency, filesToScan.length) }, () => worker());
      await Promise.all(workers);
    }

    if (fatalCode) {
      return { paths: [], error: fatalError, errorCode: fatalCode };
    }

    if (matchingPaths.length === 0 && unreadablePaths.length > 0) {
      return {
        paths: [],
        error: `Could not read ${unreadablePaths.length} repository file(s).`,
        errorCode: 'READ_ERROR',
        unreadablePaths
      };
    }

    return {
      paths: matchingPaths,
      error: null,
      ...(unreadablePaths.length > 0 ? { unreadablePaths } : {}),
      ...(currentMonthMatch ? { prefetchedMatch: currentMonthMatch } : {})
    };
  } catch (err) {
    return {
      paths: [],
      error: err instanceof Error ? err.message : String(err),
      errorCode: classifyFetchError(err)
    };
  }
};


