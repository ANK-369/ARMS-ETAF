import { sanitizeSharedData } from './db';
import {
  getGitHubConfig,
  fetchFromGitHub,
  findFilesBySecretKey,
  isSameMonthFolder,
  getFolderName,
  GitHubLookupErrorCode,
  FindFilesProgress,
} from './githubService';
import { getCurrentEthiopianDate } from './ethiopianDate';
import { decodeAccessKey } from './accessKey';
import {
  checkViewerControl,
  extractFileKid,
  getKeyDeletedMessage,
  getViewClosedMessage,
  hashKeyId,
  isAnyCandidateDeleted,
  READONLY_LINKED_KID_HASH_KEY,
  setViewClosedPersisted,
} from './armsControl';

export type SupportedLanguage = 'en' | 'am';

export const formatSecretLookupError = (
  language: SupportedLanguage,
  errorCode?: GitHubLookupErrorCode | null,
  fallbackError?: string | null,
  unreadablePaths?: string[]
): string => {
  switch (errorCode) {
    case 'NOT_CONFIGURED':
      return language === 'en'
        ? "Short ARMS- secret keys work only on devices that already have the GitHub setup. Use a long ARMS1- access key to open records on any device."
        : "አጭር ARMS- የሚስጥር ቁልፎች የGitHub ማዋቀር ባላቸው መሣሪያዎች ላይ ብቻ ይሰራሉ። በማንኛውም መሣሪያ ላይ መረጃ ለመክፈት ረጅም ARMS1- የመዳረሻ ቁልፍ ይጠቀሙ።";
    case 'AUTH':
      return language === 'en'
        ? "The token in this key is expired, revoked, or does not have permission to read this repository (401/403)."
        : "በዚህ ቁልፍ ውስጥ ያለው ቶክን ጊዜው አልፏል፣ ተሰርዟል፣ ወይም ይህንን ሪፖዚቶሪ የማንበብ ፈቃድ የለውም (401/403)።";
    case 'NOT_FOUND':
      return language === 'en'
        ? "Repository not found (404). Check that the repository still exists and the key belongs to it."
        : "ሪፖዚቶሪው አልተገኘም (404)። ሪፖዚቶሪው መኖሩን እና ቁልፉ የእሱ መሆኑን ያረጋግጡ።";
    case 'RATE_LIMIT':
      return language === 'en'
        ? "GitHub request rate limit reached. Please wait a few minutes and try again."
        : "የGitHub ጥያቄ ገደብ ተደርሷል። እባክዎ ጥቂት ደቂቃዎች ቆይተው እንደገና ይሞክሩ።";
    case 'TIMEOUT':
      return language === 'en'
        ? "The connection to GitHub timed out. Check your internet speed and try again."
        : "ከGitHub ጋር ያለው ግንኙነት ጊዜው አልቋል። የኢንተርኔት ፍጥነትዎን አረጋግጠው እንደገና ይሞክሩ።";
    case 'NETWORK':
      return language === 'en'
        ? "No internet connection. Please reconnect and try again."
        : "የኢንተርኔት ግንኙነት የለም። እባክዎ ተገናኝተው እንደገና ይሞክሩ።";
    case 'READ_ERROR':
      if (unreadablePaths && unreadablePaths.length > 0) {
        return language === 'en'
          ? `Could not read ${unreadablePaths.length} file(s) in the repository. Please try again.`
          : `በሪፖዚቶሪው ውስጥ ${unreadablePaths.length} ፋይል(ሎች) ማንበብ አልተቻለም። እባክዎ እንደገና ይሞክሩ።`;
      }
      return language === 'en'
        ? "A data file could not be read properly from GitHub. Please try again."
        : "የመረጃ ፋይል ከGitHub በትክክል ማንበብ አልተቻለም። እባክዎ እንደገና ይሞክሩ።";
    default:
      return fallbackError || (language === 'en' ? "Connection failed while searching." : "በመፈለግ ላይ እያለ ግንኙነቱ ተቋርጧል።");
  }
};

export const formatSearchProgress = (
  language: SupportedLanguage,
  info: FindFilesProgress
): string | null => {
  if (info.phase === 'checking_target') {
    return language === 'en' ? "Checking target ledger file..." : "የተጠቀሰውን የመዝገብ ፋይል በመፈተሽ ላይ...";
  }
  if (info.phase === 'listing') {
    return language === 'en' ? "Listing repository data files..." : "በሪፖዚቶሪው ውስጥ ያሉትን ፋይሎች በመዘርዘር ላይ...";
  }
  if (info.phase === 'scanning') {
    const checked = info.checked ?? 0;
    const total = info.total ?? 0;
    return language === 'en'
      ? `Scanning repository files (${checked}/${total})...`
      : `የሪፖዚቶሪ ፋይሎችን በመፈለግ ላይ (${checked}/${total})...`;
  }
  return null;
};

export interface AccessKeySignInResult {
  ok: boolean;
  chosenPath?: string;
  errorMessage?: string;
  usedFallbackMonth?: boolean;
  fallbackNotice?: string;
}

const FOLDER_MONTH_MAP: Record<string, string> = {
  "september": "01", "meskerem": "01",
  "october": "02", "tikimt": "02",
  "november": "03", "hidar": "03",
  "december": "04", "tahsas": "04",
  "january": "05", "tir": "05",
  "february": "06", "yekatit": "06",
  "march": "07", "megabit": "07",
  "april": "08", "miazia": "08",
  "may": "09", "genbot": "09",
  "june": "10", "sene": "10",
  "july": "11", "hamle": "11",
  "august": "12", "nehasse": "12",
  "pagume": "13",
};

const parseFolderYearMonth = (folderName: string): { year: string; month: string; sortKey: number } | null => {
  const match = (folderName || '').trim().toLowerCase().match(/^([a-z]+)(\d{4})$/);
  if (!match || !FOLDER_MONTH_MAP[match[1]]) return null;
  const month = FOLDER_MONTH_MAP[match[1]];
  const year = match[2];
  return { year, month, sortKey: Number(year) * 100 + Number(month) };
};

const pickByPreferredFilename = (candidates: string[], preferredFileName: string): string => {
  if (preferredFileName) {
    const exactName = candidates.find(p => (p.split('/').pop() || '').trim().toLowerCase() === preferredFileName);
    if (exactName) return exactName;
  }
  return candidates[0];
};

interface YearMonthEntry {
  year: string;
  month: string;
  sortKey: number;
}

const extractYearMonth = (dateStr?: string): YearMonthEntry | null => {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 13) return null;
  const year = String(y).padStart(4, '0');
  const month = String(m).padStart(2, '0');
  return { year, month, sortKey: y * 100 + m };
};

const findLatestDataMonth = (
  data: any,
  currentYear: string,
  currentMonth: string
): { year: string; month: string; usedFallbackMonth: boolean } => {
  const cYear = String(currentYear).padStart(4, '0');
  const cMonth = String(currentMonth).padStart(2, '0');
  const allEntries: YearMonthEntry[] = [];

  const pushDate = (value: unknown) => {
    if (typeof value !== 'string') return;
    const parsed = extractYearMonth(value);
    if (parsed) allEntries.push(parsed);
  };

  if (data && typeof data === 'object') {
    if (Array.isArray(data.manpower)) {
      data.manpower.forEach((m: any) => pushDate(m?.startDate));
    }
    if (Array.isArray(data.incomeItems)) {
      data.incomeItems.forEach((i: any) => pushDate(i?.date));
    }
    if (Array.isArray(data.subsidies)) {
      data.subsidies.forEach((s: any) => pushDate(s?.date));
    }
    if (Array.isArray(data.expenses)) {
      data.expenses.forEach((e: any) => pushDate(e?.date));
    }
    if (Array.isArray(data.storeItems)) {
      data.storeItems.forEach((si: any) => pushDate(si?.date));
    }
    if (Array.isArray(data.storeOrders)) {
      data.storeOrders.forEach((so: any) => pushDate(so?.date));
    }
    if (Array.isArray(data.refunds)) {
      data.refunds.forEach((r: any) => {
        pushDate(r?.stopDate);
        pushDate(r?.returnDate);
      });
    }
  }

  if (allEntries.some(e => e.year === cYear && e.month === cMonth)) {
    return { year: cYear, month: cMonth, usedFallbackMonth: false };
  }

  if (allEntries.length === 0) {
    return { year: cYear, month: cMonth, usedFallbackMonth: false };
  }

  const latest = allEntries.reduce((best, cur) => (cur.sortKey > best.sortKey ? cur : best));
  return { year: latest.year, month: latest.month, usedFallbackMonth: true };
};

export const signInWithAccessKey = async (
  rawKey: string,
  language: SupportedLanguage,
  onProgress?: (message: string) => void,
  onSearchProgress?: (info: FindFilesProgress) => void
): Promise<AccessKeySignInResult> => {
  const cleanInput = rawKey.replace(/\s+/g, "");
  const payload = await decodeAccessKey(cleanInput);
  if (!payload) {
    return {
      ok: false,
      errorMessage: language === 'en'
        ? "Wrong or damaged Access Key. Check that you copied the full ARMS1- key."
        : "የተሳሳተ ወይም የተበላሸ የመዳረሻ ቁልፍ። ሙሉውን ARMS1- ቁልፍ በትክክል መቅዳትዎን ያረጋግጡ።",
    };
  }

  try {
    const creds = { owner: payload.o, repo: payload.r, token: payload.t };
    const kid = payload.k;

    onProgress?.(
      language === 'en' ? "Checking access status..." : "የመዳረሻ ሁኔታን በመፈተሽ ላይ..."
    );
    const controlCheck = await checkViewerControl({
      creds,
      candidateKeys: [kid],
      persistViewClosed: false,
    });
    if (controlCheck.status === 'deleted') {
      return {
        ok: false,
        errorMessage: getKeyDeletedMessage(language),
      };
    }
    if (controlCheck.status === 'closed') {
      return {
        ok: false,
        errorMessage: getViewClosedMessage(language),
      };
    }

    const currentEth = getCurrentEthiopianDate();
    const [cYear, cMonth] = currentEth.split('-');
    const currentMonthFolder = getFolderName(cYear, cMonth);

    const { paths, error, errorCode, unreadablePaths, prefetchedMatch } = await findFilesBySecretKey(
      kid,
      creds,
      {
        preferredPath: payload.p,
        currentMonthFolder,
        currentYear: cYear,
        currentMonth: cMonth,
        onProgress: (info) => {
          if (onSearchProgress) {
            onSearchProgress(info);
          } else if (onProgress) {
            const msg = formatSearchProgress(language, info);
            if (msg) onProgress(msg);
          }
        },
      }
    );

    if (error) {
      return {
        ok: false,
        errorMessage: formatSecretLookupError(language, errorCode, error, unreadablePaths),
      };
    }

    if (paths.length === 0) {
      return {
        ok: false,
        errorMessage: language === 'en'
          ? "This key is valid, but no matching data file was found (it may have been replaced)."
          : "ይህ ቁልፍ ትክክል ነው፣ ነገር ግን የሚዛመድ የመረጃ ፋይል አልተገኘም (ምናልባት ተተክቶ ሊሆን ይችላል)።",
      };
    }

    // Choose file in strict priority order:
    // (a) Current Ethiopian month's folder (prefer matching basename of payload.p)
    // (b) Most recent earlier month (numeric year/month, prefer matching basename of payload.p)
    // (c) payload.p only if nothing else matches
    const preferredFileName = payload.p
      ? (payload.p.split('/').pop() || '').trim().toLowerCase()
      : '';
    const currentSortKey = Number(cYear) * 100 + Number(cMonth);

    let chosenPath: string | undefined;

    const currentMonthCandidates = paths.filter(p => {
      const folder = p.split('/')[0] || '';
      return isSameMonthFolder(folder, cYear, cMonth);
    });

    if (currentMonthCandidates.length > 0) {
      chosenPath = pickByPreferredFilename(currentMonthCandidates, preferredFileName);
    } else {
      const earlierWithKeys = paths
        .map(p => ({ path: p, ym: parseFolderYearMonth(p.split('/')[0] || '') }))
        .filter((item): item is { path: string; ym: { year: string; month: string; sortKey: number } } =>
          Boolean(item.ym && item.ym.sortKey < currentSortKey)
        );

      if (earlierWithKeys.length > 0) {
        const latestSortKey = Math.max(...earlierWithKeys.map(item => item.ym.sortKey));
        const latestEarlierPaths = earlierWithKeys
          .filter(item => item.ym.sortKey === latestSortKey)
          .map(item => item.path);
        chosenPath = pickByPreferredFilename(latestEarlierPaths, preferredFileName);
      } else if (payload.p && paths.includes(payload.p)) {
        chosenPath = payload.p;
      } else {
        chosenPath = paths[0];
      }
    }

    let data: any = null;
    if (prefetchedMatch && prefetchedMatch.path === chosenPath) {
      data = prefetchedMatch.data;
    } else {
      onProgress?.(
        language === 'en' ? "Downloading matched ledger..." : "የተገኘውን መዝገብ በማውረድ ላይ..."
      );
      const { data: fetchedData, error: fetchErr, errorCode: fetchErrCode } = await fetchFromGitHub(chosenPath, false, creds);
      if (fetchErr) {
        return {
          ok: false,
          errorMessage: formatSecretLookupError(language, fetchErrCode, fetchErr),
        };
      }
      data = fetchedData;
    }

    if (!data) {
      return {
        ok: false,
        errorMessage: language === 'en' ? "Authorized file content empty." : "የተፈቀደው የፋይል ይዘት ባዶ ነው።",
      };
    }

    const fileKid = extractFileKid(data);
    const fileShortSecret = ((data.securityCredentials?.secretKey || data.secretKey || '') as string).trim();
    if (controlCheck.status === 'allowed') {
      const blockedByFileKey = await isAnyCandidateDeleted(
        [kid, fileKid, fileShortSecret],
        controlCheck.control.deletedKeyHashes
      );
      if (blockedByFileKey) {
        return {
          ok: false,
          errorMessage: getKeyDeletedMessage(language),
        };
      }
    }

    // Clear any stale view-closed flag only after a confirmed allowed check
    if (controlCheck.status === 'allowed') {
      setViewClosedPersisted(false);
    }

    localStorage.setItem('arms_shared_database', JSON.stringify(sanitizeSharedData(data)));
    localStorage.setItem('arms_guest_login', 'true');
    localStorage.setItem('arms_guest_access', JSON.stringify({
      o: payload.o,
      r: payload.r,
      t: payload.t,
      g: payload.g || '',
      k: kid,
      ...(payload.p ? { p: payload.p } : {}),
    }));

    const conf = getGitHubConfig();
    const baseline = `${conf.owner || ''}|${conf.repo || ''}|${conf.token || ''}|${conf.path || ''}`;
    localStorage.setItem('arms_guest_config_baseline', baseline);
    localStorage.setItem('arms_guest_selected_file', chosenPath);

    localStorage.setItem('arms_readonly_mode', 'true');
    localStorage.setItem('arms_readonly_secret_key', kid);
    localStorage.setItem('arms_readonly_file_path', chosenPath);
    sessionStorage.setItem('arms_session_secret_key', kid);

    const linkedKid = fileKid || kid;
    if (linkedKid) {
      try {
        const linkedHash = await hashKeyId(linkedKid);
        if (linkedHash) {
          localStorage.setItem(READONLY_LINKED_KID_HASH_KEY, linkedHash);
        }
      } catch {
        // Ignore hashing errors
      }
    }

    const resolvedMonth = findLatestDataMonth(data, cYear, cMonth);
    const selMonth = resolvedMonth.month;
    const selYear = resolvedMonth.year;
    const usedFallbackMonth = resolvedMonth.usedFallbackMonth;

    localStorage.setItem('arms_selected_month', selMonth);
    localStorage.setItem('arms_selected_year', selYear);

    const fallbackNotice = usedFallbackMonth
      ? (language === 'en'
          ? 'No data for the current month yet; showing the latest month with data.'
          : 'ለአሁኑ ወር ገና ምንም መረጃ የለም፤ መረጃ ያለውን የቅርብ ጊዜ ወር እያሳየን ነው።')
      : undefined;

    if (usedFallbackMonth) {
      sessionStorage.setItem('arms_readonly_month_notice', 'true');
    } else {
      sessionStorage.removeItem('arms_readonly_month_notice');
    }

    window.dispatchEvent(new Event('arms_readonly_update'));

    return { ok: true, chosenPath, usedFallbackMonth, fallbackNotice };
  } catch {
    return {
      ok: false,
      errorMessage: formatSecretLookupError(
        language,
        typeof navigator !== 'undefined' && navigator.onLine === false ? 'NETWORK' : undefined
      ),
    };
  }
};
