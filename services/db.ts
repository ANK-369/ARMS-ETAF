
import { AppData, Manpower, IncomeItem, Subsidy, Transfer, Expense, Refund, StoreItem, RationLog, CommitteeMember, MarketBuyerRecord, CostOfLivingLevel, MealPlannerData, MealPlannerLevelThresholds, AccessKeyHistoryEntry } from '../types';
import { MealTag, normalizeRationMeals, deriveRationMealSummary } from './recipeHelpers';
import { getCurrentEthiopianDate, getDaysInEthiopianMonth, addDaysToEthiopianDate, addMonthsToEthiopianDate, getRemainingEthiopianDays } from './ethiopianDate';
import { pushToGitHub, getFolderName, isSameMonthFolder } from './githubService';

const DB_KEY = 'arms_database';
const LEGACY_COMMITTEE_KEY = 'arms_committee_members';
const LEGACY_ROLE_MODE_KEY = 'arms_committee_role_mode';

export const DEFAULT_COST_OF_LIVING_LEVELS: CostOfLivingLevel[] = [
  { level: 1, name: 'መደበኛ', description: '', reductionPercent: 0 },
  { level: 2, name: 'ትንሽ ከባድ', description: '', reductionPercent: 0 },
  { level: 3, name: 'ከባድ', description: '', reductionPercent: 0 },
  { level: 4, name: 'በጣም ከባድ', description: '', reductionPercent: 0 },
  { level: 5, name: 'እጅግ አስቸጋሪ', description: '', reductionPercent: 0 }
];

export const createDefaultMealPlanner = (): MealPlannerData => ({
  levels: DEFAULT_COST_OF_LIVING_LEVELS.map(l => ({ ...l })),
  working: {
    selectedLevel: 1,
    items: [],
    substitutions: [],
    levelThresholds: {}
  },
  savedPlans: []
});

export const normalizeMealPlanner = (raw?: any): MealPlannerData => {
  const defaults = createDefaultMealPlanner();
  if (!raw || typeof raw !== 'object') return defaults;

  const rawLevels = Array.isArray(raw.levels) ? raw.levels : [];
  const levels: CostOfLivingLevel[] = DEFAULT_COST_OF_LIVING_LEVELS.map(def => {
    const found = rawLevels.find((l: any) => Number(l?.level) === def.level);
    const pct = Number(found?.reductionPercent);
    return {
      level: def.level,
      name: typeof found?.name === 'string' && found.name.trim() !== '' ? found.name : def.name,
      description: typeof found?.description === 'string' ? found.description : def.description,
      reductionPercent: Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0
    };
  });

  const normalizeWorking = (w: any) => {
    const rawLevel = Number(w?.selectedLevel);
    const selectedLevel = ([1, 2, 3, 4, 5].includes(rawLevel) ? rawLevel : 1) as 1 | 2 | 3 | 4 | 5;
    const rawHeadcount = w?.headcount;
    const headcount =
      rawHeadcount !== undefined && rawHeadcount !== null && Number.isFinite(Number(rawHeadcount))
        ? Math.max(0, Number(rawHeadcount))
        : undefined;
    const items = Array.isArray(w?.items)
      ? w.items
          .filter((it: any) => it && typeof it.itemName === 'string' && it.itemName.trim() !== '')
          .map((it: any) => ({
            key:
              typeof it.key === 'string' && it.key.trim() !== ''
                ? it.key
                : `${String(it.itemName).trim().toLowerCase()}|${String(it.unit || '').trim().toLowerCase()}`,
            itemName: String(it.itemName).trim(),
            unit: typeof it.unit === 'string' ? it.unit.trim() : '',
            source: it.source === 'inventory' ? ('inventory' as const) : ('recipe' as const),
            ...(it.perPersonPerDay !== undefined && it.perPersonPerDay !== null && Number.isFinite(Number(it.perPersonPerDay))
              ? { perPersonPerDay: Math.max(0, Number(it.perPersonPerDay)) }
              : {}),
            ...(it.doNotReduce ? { doNotReduce: true } : {})
          }))
      : [];

    const rawSubs = Array.isArray(w?.substitutions) ? w.substitutions : [];
    const subMap = new Map<string, any>();
    rawSubs.forEach((s: any) => {
      if (!s || typeof s.day !== 'string' || s.day.trim() === '') return;
      const day = s.day.trim();
      const meal = (['all', 'breakfast', 'lunch', 'dinner'].includes(s.meal) ? s.meal : 'all') as 'all' | 'breakfast' | 'lunch' | 'dinner';
      const subItems = Array.isArray(s.items)
        ? s.items
            .filter((si: any) => si && typeof si.itemName === 'string' && si.itemName.trim() !== '')
            .map((si: any) => {
              const cleanName = String(si.itemName).trim();
              const cleanUnit = typeof si.unit === 'string' ? si.unit.trim() : '';
              const perPerson = Number(si.perPersonPerDay);
              return {
                id: typeof si.id === 'string' && si.id.trim() !== '' ? si.id : Math.random().toString(36).substr(2, 9),
                ...(typeof si.originalIngredientId === 'string' && si.originalIngredientId ? { originalIngredientId: si.originalIngredientId } : {}),
                ...(typeof si.replacesItemName === 'string' && si.replacesItemName ? { replacesItemName: si.replacesItemName } : {}),
                key: typeof si.key === 'string' && si.key.trim() !== ''
                  ? si.key
                  : `${cleanName.toLowerCase()}|${cleanUnit.toLowerCase()}`,
                itemName: cleanName,
                unit: cleanUnit,
                source: si.source === 'inventory' ? ('inventory' as const) : ('recipe' as const),
                perPersonPerDay: Number.isFinite(perPerson) ? Math.max(0, perPerson) : 0,
                ...(si.doNotReduce !== undefined ? { doNotReduce: Boolean(si.doNotReduce) } : {})
              };
            })
        : [];
      const mapKey = `${day.toLowerCase()}|${meal}`;
      if (subMap.has(mapKey)) subMap.delete(mapKey);
      subMap.set(mapKey, {
        id: typeof s.id === 'string' && s.id.trim() !== '' ? s.id : Math.random().toString(36).substr(2, 9),
        day,
        meal,
        items: subItems
      });
    });

    const levelThresholds: MealPlannerLevelThresholds = {};
    if (w?.levelThresholds && typeof w.levelThresholds === 'object') {
      ([1, 2, 3, 4, 5] as const).forEach(lvl => {
        const rawVal = w.levelThresholds[lvl] ?? w.levelThresholds[String(lvl)];
        if (rawVal !== undefined && rawVal !== null && rawVal !== '') {
          const parsed = Number(rawVal);
          if (Number.isFinite(parsed) && parsed >= 0) {
            levelThresholds[lvl] = parsed;
          }
        }
      });
    }

    return {
      ...(headcount !== undefined ? { headcount } : {}),
      selectedLevel,
      items,
      substitutions: Array.from(subMap.values()),
      levelThresholds
    };
  };

  const savedPlans = Array.isArray(raw.savedPlans)
    ? raw.savedPlans
        .filter((p: any) => p && typeof p.name === 'string' && p.name.trim() !== '')
        .map((p: any) => ({
          id: typeof p.id === 'string' && p.id.trim() !== '' ? p.id : Math.random().toString(36).substr(2, 9),
          name: p.name.trim(),
          savedDate: typeof p.savedDate === 'string' ? p.savedDate : getCurrentEthiopianDate(),
          state: normalizeWorking(p.state)
        }))
    : [];

  return {
    levels,
    working: normalizeWorking(raw.working),
    savedPlans
  };
};

const initialData: AppData = {
  manpower: [],
  incomeItems: [],
  subsidies: [],
  transfers: [],
  expenses: [],
  refunds: [],
  notes: [],
  storeItems: [],
  storeOrders: [],
  foodProgram: [
    { id: 'mon', day: 'Monday', breakfast: '', lunch: '', dinner: '' },
    { id: 'tue', day: 'Tuesday', breakfast: '', lunch: '', dinner: '' },
    { id: 'wed', day: 'Wednesday', breakfast: '', lunch: '', dinner: '' },
    { id: 'thu', day: 'Thursday', breakfast: '', lunch: '', dinner: '' },
    { id: 'fri', day: 'Friday', breakfast: '', lunch: '', dinner: '' },
    { id: 'sat', day: 'Saturday', breakfast: '', lunch: '', dinner: '' },
    { id: 'sun', day: 'Sunday', breakfast: '', lunch: '', dinner: '' },
  ],
  programSettings: {
    title: 'ሳምንታዊ የምግብ ፕሮግራም',
    subtitle: 'የኢትዮጵያ አየር ኃይል - ሎጅስቲክስ ኮማንድ',
    footerLeft: 'ያዘጋጀው',
    footerRight: 'ያጸደቀው'
  },
  foodProgramArchive: [],
  mealIngredients: {}, // CRITICAL: Ensures recipes are saved
  rationHistory: [],   // CRITICAL: Ensures deduction logs are saved
  mealPlanner: createDefaultMealPlanner(),
  committeeMembers: [],
  committeeRoleMode: 'mixed',
  accessKeyHistory: []
};

const migrateLegacyCommitteeKeys = (
  targetDb: AppData,
  hasParsedCommitteeMembers: boolean,
  hasParsedRoleMode: boolean
): boolean => {
  const rawMembers = localStorage.getItem(LEGACY_COMMITTEE_KEY);
  const rawRoleMode = localStorage.getItem(LEGACY_ROLE_MODE_KEY);
  if (rawMembers === null && rawRoleMode === null) return false;

  if (rawMembers !== null) {
    try {
      const legacyMembers = JSON.parse(rawMembers);
      if (Array.isArray(legacyMembers)) {
        if (!hasParsedCommitteeMembers || (legacyMembers.length > 0 && (!Array.isArray(targetDb.committeeMembers) || targetDb.committeeMembers.length === 0))) {
          targetDb.committeeMembers = legacyMembers;
        }
      }
    } catch {}
    localStorage.removeItem(LEGACY_COMMITTEE_KEY);
  }

  if (rawRoleMode !== null) {
    if (!hasParsedRoleMode && (rawRoleMode === 'strict' || rawRoleMode === 'mixed')) {
      targetDb.committeeRoleMode = rawRoleMode;
    }
    localStorage.removeItem(LEGACY_ROLE_MODE_KEY);
  }

  return true;
};

export const normalizeAccessKeyHistory = (raw: any): AccessKeyHistoryEntry[] => {
  if (!Array.isArray(raw)) return [];
  const entries: AccessKeyHistoryEntry[] = [];
  raw.forEach((item: any) => {
    if (!item || typeof item !== 'object') return;
    const kid = typeof item.kid === 'string' ? item.kid.trim() : '';
    if (!kid) return;
    const status: 'active' | 'abandoned' | 'deleted' =
      item.status === 'deleted'
        ? 'deleted'
        : item.status === 'abandoned'
          ? 'abandoned'
          : 'active';
    const createdAt = typeof item.createdAt === 'string' ? item.createdAt.trim() : '';
    const abandonedAt = typeof item.abandonedAt === 'string' && item.abandonedAt.trim()
      ? item.abandonedAt.trim()
      : undefined;
    const deletedAt = typeof item.deletedAt === 'string' && item.deletedAt.trim()
      ? item.deletedAt.trim()
      : undefined;
    const rawHint = typeof item.tokenHint === 'string' ? item.tokenHint.trim() : '';
    const tokenHint = rawHint.length > 4 ? rawHint.slice(-4) : rawHint;
    const note = typeof item.note === 'string' && item.note.trim() ? item.note.trim() : undefined;

    const entry: AccessKeyHistoryEntry = {
      kid,
      createdAt,
      status,
      tokenHint
    };
    if (abandonedAt && (status === 'abandoned' || status === 'deleted')) entry.abandonedAt = abandonedAt;
    if (deletedAt && status === 'deleted') entry.deletedAt = deletedAt;
    if (note) entry.note = note;
    entries.push(entry);
  });
  return entries;
};

export const mergeAccessKeyHistories = (
  localRaw: any,
  incomingRaw: any
): AccessKeyHistoryEntry[] => {
  const localList = normalizeAccessKeyHistory(localRaw);
  const incomingList = normalizeAccessKeyHistory(incomingRaw);
  const merged = new Map<string, AccessKeyHistoryEntry>();

  const pickEarliest = (a: string, b: string): string => {
    if (!a) return b;
    if (!b) return a;
    return a <= b ? a : b;
  };

  const pickLatest = (a?: string, b?: string): string | undefined => {
    if (!a) return b;
    if (!b) return a;
    return a >= b ? a : b;
  };

  const upsert = (entry: AccessKeyHistoryEntry) => {
    const existing = merged.get(entry.kid);
    if (!existing) {
      merged.set(entry.kid, { ...entry });
      return;
    }
    const status: 'active' | 'abandoned' | 'deleted' =
      existing.status === 'deleted' || entry.status === 'deleted'
        ? 'deleted'
        : existing.status === 'abandoned' || entry.status === 'abandoned'
          ? 'abandoned'
          : 'active';
    const createdAt = pickEarliest(existing.createdAt, entry.createdAt);
    const abandonedAt = (status === 'abandoned' || status === 'deleted')
      ? pickLatest(existing.abandonedAt, entry.abandonedAt)
      : undefined;
    const deletedAt = status === 'deleted'
      ? pickLatest(existing.deletedAt, entry.deletedAt)
      : undefined;
    const tokenHint = existing.tokenHint || entry.tokenHint || '';
    const note = entry.note || existing.note;

    const next: AccessKeyHistoryEntry = {
      kid: entry.kid,
      createdAt,
      status,
      tokenHint
    };
    if (abandonedAt) next.abandonedAt = abandonedAt;
    if (deletedAt) next.deletedAt = deletedAt;
    if (note) next.note = note;
    merged.set(entry.kid, next);
  };

  localList.forEach(upsert);
  incomingList.forEach(upsert);

  const result = Array.from(merged.values());
  const activeIndices = result
    .map((entry, idx) => (entry.status === 'active' ? idx : -1))
    .filter(idx => idx !== -1);

  if (activeIndices.length > 1) {
    let winnerIdx = activeIndices[0];
    for (let i = 1; i < activeIndices.length; i++) {
      const idx = activeIndices[i];
      if ((result[idx].createdAt || '') > (result[winnerIdx].createdAt || '')) {
        winnerIdx = idx;
      }
    }
    const nowIso = new Date().toISOString();
    activeIndices.forEach(idx => {
      if (idx !== winnerIdx) {
        result[idx] = {
          ...result[idx],
          status: 'abandoned',
          abandonedAt: result[idx].abandonedAt || nowIso
        };
      }
    });
  }

  return result;
};

const normalizeAppData = (parsed: any): AppData => {
  const rawSecretKey = parsed.securityCredentials?.secretKey || parsed.secretKey || '';
  const rawApiKeyId = parsed.securityCredentials?.apiKeyId || parsed.apiKeyId || '';

  let migratedSecretKey = rawSecretKey;
  let migratedApiKeyId = rawApiKeyId;

  if (rawSecretKey && rawSecretKey.startsWith('K1-') && !rawApiKeyId) {
    migratedApiKeyId = rawSecretKey;
    migratedSecretKey = '';
  }

  return {
    ...initialData,
    ...parsed,
    secretKey: migratedSecretKey || undefined,
    apiKeyId: migratedApiKeyId || undefined,
    securityCredentials: parsed.securityCredentials ? {
      ...parsed.securityCredentials,
      secretKey: migratedSecretKey || undefined,
      apiKeyId: migratedApiKeyId || undefined
    } : parsed.securityCredentials,
    manpower: Array.isArray(parsed.manpower) ? parsed.manpower : [],
    incomeItems: Array.isArray(parsed.incomeItems) ? parsed.incomeItems : [],
    subsidies: Array.isArray(parsed.subsidies) ? parsed.subsidies : [],
    transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    refunds: Array.isArray(parsed.refunds) ? parsed.refunds : [],
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    storeItems: Array.isArray(parsed.storeItems) ? parsed.storeItems : [],
    storeOrders: Array.isArray(parsed.storeOrders) ? parsed.storeOrders : [],
    foodProgram: Array.isArray(parsed.foodProgram) ? parsed.foodProgram : initialData.foodProgram,
    programSettings: parsed.programSettings || initialData.programSettings,
    foodProgramArchive: Array.isArray(parsed.foodProgramArchive) ? parsed.foodProgramArchive : [],
    mealIngredients: parsed.mealIngredients || {},
    rationHistory: Array.isArray(parsed.rationHistory) ? parsed.rationHistory : [],
    mealPlanner: normalizeMealPlanner(parsed.mealPlanner),
    committeeMembers: Array.isArray(parsed.committeeMembers) ? parsed.committeeMembers : [],
    committeeRoleMode: parsed.committeeRoleMode === 'strict' ? 'strict' : 'mixed',
    accessKeyHistory: normalizeAccessKeyHistory(parsed.accessKeyHistory)
  };
};

const readMasterDBFromStorage = (): AppData | null => {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const safeData = normalizeAppData(parsed);
    const didMigrate = migrateLegacyCommitteeKeys(
      safeData,
      Array.isArray(parsed.committeeMembers),
      parsed.committeeRoleMode === 'strict' || parsed.committeeRoleMode === 'mixed'
    );
    if (didMigrate) {
      localStorage.setItem(DB_KEY, JSON.stringify(safeData));
    }
    return safeData;
  } catch {
    return null;
  }
};

export const getCommitteeEffectiveEndDate = (member: CommitteeMember): string | undefined => {
  if (!member || member.termType === 'permanent') return undefined;
  if (member.endDate && member.endDate.trim() !== '') {
    return member.endDate.trim();
  }
  if (member.termType === 'months' && member.termMonths && member.termMonths > 0 && member.startDate) {
    return addMonthsToEthiopianDate(member.startDate, member.termMonths);
  }
  return undefined;
};

export const getCommitteeMemberRemainingDays = (
  member: CommitteeMember,
  referenceDate: string = getCurrentEthiopianDate()
): number | null => {
  if (!member || member.termType === 'permanent') return null;
  const effectiveEnd = getCommitteeEffectiveEndDate(member);
  if (!effectiveEnd) return null;
  return getRemainingEthiopianDays(effectiveEnd, referenceDate);
};

export const isCommitteeMemberExpired = (member: CommitteeMember, referenceDate: string = getCurrentEthiopianDate()): boolean => {
  if (!member) return true;
  if (member.expired === true) return true;
  if (member.termType === 'permanent') return false;
  const effectiveEnd = getCommitteeEffectiveEndDate(member);
  if (effectiveEnd) {
    const remaining = getRemainingEthiopianDays(effectiveEnd, referenceDate);
    if (remaining !== null) return remaining <= 0;
    return referenceDate >= effectiveEnd;
  }
  return false;
};

export const getCurrentCommitteeMemberByRole = (
  members: CommitteeMember[],
  role: string,
  referenceDate: string = getCurrentEthiopianDate()
): { member: CommitteeMember | null; allExpired: boolean } => {
  if (!Array.isArray(members) || members.length === 0) {
    return { member: null, allExpired: false };
  }
  const roleMembers = members
    .map((member, idx) => ({ member, idx }))
    .filter((entry) => (entry.member?.role || '').trim() === role);

  if (roleMembers.length === 0) {
    return { member: null, allExpired: false };
  }

  const activeMembers = roleMembers.filter((entry) => !isCommitteeMemberExpired(entry.member, referenceDate));
  if (activeMembers.length > 0) {
    activeMembers.sort((a, b) => {
      const dateCmp = (b.member.startDate || '').localeCompare(a.member.startDate || '');
      if (dateCmp !== 0) return dateCmp;
      return b.idx - a.idx;
    });
    return { member: activeMembers[0].member, allExpired: false };
  }

  roleMembers.sort((a, b) => {
    const aKey = getCommitteeEffectiveEndDate(a.member) || a.member.startDate || '';
    const bKey = getCommitteeEffectiveEndDate(b.member) || b.member.startDate || '';
    const dateCmp = bKey.localeCompare(aKey);
    if (dateCmp !== 0) return dateCmp;
    return b.idx - a.idx;
  });
  return { member: roleMembers[0].member, allExpired: true };
};

export const formatExpenseBuyer = (buyer: string | MarketBuyerRecord): string => {
  if (typeof buyer === 'string') return buyer.trim();
  if (!buyer || typeof buyer !== 'object') return '';
  const name = (buyer.name || '').trim();
  const role = (buyer.role || '').trim();
  if (!name) return '';
  return role ? `${name} (${role})` : name;
};

export const normalizeEthiopianDateString = (dateStr?: string): string => {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.trim().split('-');
  if (parts.length !== 3) return '';
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 13 || d < 1 || d > 30) return '';
  return `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
};

export const getEthiopianYearMonth = (dateStr?: string): string => {
  const norm = normalizeEthiopianDateString(dateStr);
  if (norm) return norm.slice(0, 7);
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.trim().split('-');
  if (parts.length < 2) return '';
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(y) || isNaN(m) || m < 1 || m > 13) return '';
  return `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}`;
};

export type ManpowerDateValidationError = 'invalid' | 'cross_month' | 'end_before_start' | null;

export const validateManpowerDateRange = (startDate?: string, endDate?: string): ManpowerDateValidationError => {
  const normStart = normalizeEthiopianDateString(startDate);
  const normEnd = normalizeEthiopianDateString(endDate);
  if (!normStart || !normEnd) return 'invalid';
  if (normStart.slice(0, 7) !== normEnd.slice(0, 7)) return 'cross_month';
  if (normEnd < normStart) return 'end_before_start';
  return null;
};

export const isManpowerInMonth = (member: Manpower, year: string | number, month: string | number): boolean => {
  if (!member) return false;
  const y = parseInt(String(year), 10);
  const m = parseInt(String(month), 10);
  if (isNaN(y) || isNaN(m)) return false;
  const targetYM = `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}`;
  const startYM = getEthiopianYearMonth(member.startDate);
  if (startYM) {
    return startYM === targetYM;
  }
  const endYM = getEthiopianYearMonth(member.endDate);
  return Boolean(endYM && endYM === targetYM);
};

export interface ManpowerIssueItem {
  member: Manpower;
  reason: 'cross_month' | 'end_before_start' | 'invalid';
}

export interface ManpowerDuplicateGroup {
  monthKey: string;
  fullName: string;
  members: Manpower[];
}

export const hasManpowerPeriodOverlap = (
  aStart?: string,
  aEnd?: string,
  bStart?: string,
  bEnd?: string
): boolean => {
  const nAStart = normalizeEthiopianDateString(aStart);
  const nAEnd = normalizeEthiopianDateString(aEnd);
  const nBStart = normalizeEthiopianDateString(bStart);
  const nBEnd = normalizeEthiopianDateString(bEnd);
  if (!nAStart || !nAEnd || !nBStart || !nBEnd) return false;
  return nAStart <= nBEnd && nBStart <= nAEnd;
};

export const findSamePersonOverlap = (
  manpowerList: Manpower[],
  sourceId: string,
  firstName: string,
  lastName: string,
  startDate: string,
  endDate: string
): Manpower | null => {
  const normF = (firstName || '').trim().toLowerCase();
  const normL = (lastName || '').trim().toLowerCase();
  const normStart = normalizeEthiopianDateString(startDate);
  const normEnd = normalizeEthiopianDateString(endDate);
  if (!normF && !normL) return null;
  if (!normStart || !normEnd) return null;
  const targetYM = normStart.slice(0, 7);

  for (let i = 0; i < (manpowerList || []).length; i++) {
    const other = manpowerList[i];
    if (!other || String(other.id) === String(sourceId)) continue;
    const samePerson =
      (other.firstName || '').trim().toLowerCase() === normF &&
      (other.lastName || '').trim().toLowerCase() === normL;
    if (!samePerson) continue;
    const otherYM = getEthiopianYearMonth(other.startDate) || getEthiopianYearMonth(other.endDate);
    if (otherYM !== targetYM) continue;
    if (hasManpowerPeriodOverlap(normStart, normEnd, other.startDate, other.endDate)) {
      return other;
    }
  }
  return null;
};

export const canContinueOnCredit = (member: Manpower, isReadOnly: boolean): boolean => {
  if (isReadOnly || !member) return false;
  const amt = Number(member.amount);
  if (!Number.isFinite(amt) || amt <= 0) return false;
  const normEnd = normalizeEthiopianDateString(member.endDate);
  if (!normEnd) return false;
  const [yStr, mStr, dStr] = normEnd.split('-');
  const yearNum = parseInt(yStr, 10);
  const monthNum = parseInt(mStr, 10);
  const dayNum = parseInt(dStr, 10);
  if (!Number.isFinite(yearNum) || !Number.isFinite(monthNum) || !Number.isFinite(dayNum)) return false;
  const lastDay = getDaysInEthiopianMonth(yearNum, monthNum);
  return dayNum < lastDay;
};

export type BulkContinueIneligibleReason =
  | 'already_credit'
  | 'invalid_date'
  | 'ends_month_end'
  | 'invalid_end_day'
  | 'overlap'
  | 'later_record_in_batch'
  | null;

export interface BulkContinueCandidate {
  source: Manpower;
  eligible: boolean;
  reason: BulkContinueIneligibleReason;
  newStartDate: string;
  newEndDate: string;
  personMonthKey: string;
}

/**
 * Evaluates filtered manpower records for bulk continue-on-credit.
 * Guarantees at most one eligible record per person (same trimmed lowercase
 * firstName + lastName) per month: when multiple selected/filtered records
 * belong to the same person-month, only the one with the latest endDate is
 * eligible; the others receive reason 'later_record_in_batch'.
 */
export const evaluateBulkContinueCandidates = (
  filteredRecords: Manpower[],
  allManpower: Manpower[],
  endDateMode: 'month_end' | 'custom_day',
  customEndDay?: number | string,
  selectedIdsForDedup?: Set<string>
): BulkContinueCandidate[] => {
  const candidates: BulkContinueCandidate[] = (filteredRecords || []).map((rec) => {
    const fName = (rec.firstName || '').trim().toLowerCase();
    const lName = (rec.lastName || '').trim().toLowerCase();
    const normEnd = normalizeEthiopianDateString(rec.endDate);
    const ym = normEnd ? normEnd.slice(0, 7) : (getEthiopianYearMonth(rec.startDate) || 'unknown');
    const personMonthKey = `${ym}|${fName}|${lName}`;

    const amt = Number(rec.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return { source: rec, eligible: false, reason: 'already_credit', newStartDate: '', newEndDate: '', personMonthKey };
    }
    if (!normEnd) {
      return { source: rec, eligible: false, reason: 'invalid_date', newStartDate: '', newEndDate: '', personMonthKey };
    }

    const [yStr, mStr, dStr] = normEnd.split('-');
    const yearNum = parseInt(yStr, 10);
    const monthNum = parseInt(mStr, 10);
    const dayNum = parseInt(dStr, 10);
    if (!Number.isFinite(yearNum) || !Number.isFinite(monthNum) || !Number.isFinite(dayNum)) {
      return { source: rec, eligible: false, reason: 'invalid_date', newStartDate: '', newEndDate: '', personMonthKey };
    }

    const lastDayNum = getDaysInEthiopianMonth(yearNum, monthNum);
    if (dayNum >= lastDayNum) {
      return { source: rec, eligible: false, reason: 'ends_month_end', newStartDate: '', newEndDate: '', personMonthKey };
    }

    const newStartDate = addDaysToEthiopianDate(normEnd, 1);
    const monthLastDate = `${yStr}-${mStr}-${String(lastDayNum).padStart(2, '0')}`;
    let newEndDate = monthLastDate;

    if (endDateMode === 'custom_day') {
      const parsedDay = typeof customEndDay === 'number' ? customEndDay : parseInt(String(customEndDay || '').trim(), 10);
      if (!Number.isFinite(parsedDay) || parsedDay < 1 || parsedDay > lastDayNum) {
        return { source: rec, eligible: false, reason: 'invalid_end_day', newStartDate, newEndDate: '', personMonthKey };
      }
      newEndDate = `${yStr}-${mStr}-${String(parsedDay).padStart(2, '0')}`;
      if (newEndDate < newStartDate) {
        return { source: rec, eligible: false, reason: 'invalid_end_day', newStartDate, newEndDate, personMonthKey };
      }
    }

    return { source: rec, eligible: true, reason: null, newStartDate, newEndDate, personMonthKey };
  });

  // Batch-level per-person deduplication BEFORE overlap check:
  // when a person has multiple paid splits in the same month (e.g. 1-10 and 11-15),
  // keep only the record with the latest endDate and mark earlier ones 'later_record_in_batch'.
  const groups = new Map<string, number[]>();
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.eligible) continue;
    if (selectedIdsForDedup && !selectedIdsForDedup.has(String(c.source.id))) continue;
    const list = groups.get(c.personMonthKey);
    if (list) list.push(i);
    else groups.set(c.personMonthKey, [i]);
  }

  groups.forEach((indices) => {
    if (indices.length <= 1) return;
    let bestIdx = indices[0];
    let bestEnd = normalizeEthiopianDateString(candidates[bestIdx].source.endDate) || '';
    for (let k = 1; k < indices.length; k++) {
      const idx = indices[k];
      const curEnd = normalizeEthiopianDateString(candidates[idx].source.endDate) || '';
      if (curEnd > bestEnd) {
        bestEnd = curEnd;
        bestIdx = idx;
      }
    }
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      if (idx !== bestIdx) {
        candidates[idx].eligible = false;
        candidates[idx].reason = 'later_record_in_batch';
      }
    }
  });

  // Now check overlap against allManpower for the surviving candidate per person-month
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.eligible) continue;
    const overlap = findSamePersonOverlap(
      allManpower || [],
      c.source.id,
      c.source.firstName,
      c.source.lastName,
      c.newStartDate,
      c.newEndDate
    );
    if (overlap) {
      c.eligible = false;
      c.reason = 'overlap';
    }
  }

  return candidates;
};

export const analyzeManpowerIssues = (manpowerList: Manpower[]): {
  crossMonthRecords: ManpowerIssueItem[];
  duplicateGroups: ManpowerDuplicateGroup[];
} => {
  const crossMonthRecords: ManpowerIssueItem[] = [];
  const groups = new Map<string, { monthKey: string; fullName: string; members: Manpower[] }>();

  (manpowerList || []).forEach((m) => {
    const validationErr = validateManpowerDateRange(m.startDate, m.endDate);
    if (validationErr) {
      crossMonthRecords.push({ member: m, reason: validationErr });
    }

    const fName = (m.firstName || '').trim();
    const lName = (m.lastName || '').trim();
    const normName = `${fName.toLowerCase()} ${lName.toLowerCase()}`.trim();
    const ym = getEthiopianYearMonth(m.startDate) || getEthiopianYearMonth(m.endDate) || 'unknown';
    if (normName) {
      const key = `${ym}|${fName.toLowerCase()}|${lName.toLowerCase()}`;
      const existing = groups.get(key);
      if (existing) {
        existing.members.push(m);
      } else {
        groups.set(key, {
          monthKey: ym,
          fullName: `${fName} ${lName}`.trim(),
          members: [m]
        });
      }
    }
  });

  const duplicateGroups = Array.from(groups.values())
    .filter((g) => {
      if (g.members.length <= 1) return false;
      // Preserve existing behavior if any member in the group has an invalid or missing date range
      const hasInvalid = g.members.some((m) => validateManpowerDateRange(m.startDate, m.endDate) !== null);
      if (hasInvalid) return true;
      // Valid split periods are duplicates only if at least two periods overlap
      for (let i = 0; i < g.members.length; i++) {
        for (let j = i + 1; j < g.members.length; j++) {
          if (hasManpowerPeriodOverlap(g.members[i].startDate, g.members[i].endDate, g.members[j].startDate, g.members[j].endDate)) {
            return true;
          }
        }
      }
      return false;
    })
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey) || a.fullName.localeCompare(b.fullName));

  return { crossMonthRecords, duplicateGroups };
};

export const isRefundForManpower = (refund: Refund, member: Manpower): boolean => {
  if (!refund || !member) return false;
  if (refund.manpowerId && refund.manpowerId.trim() !== '') {
    return String(refund.manpowerId) === String(member.id);
  }
  const sameName =
    (refund.firstName || '').toLowerCase().trim() === (member.firstName || '').toLowerCase().trim() &&
    (refund.lastName || '').toLowerCase().trim() === (member.lastName || '').toLowerCase().trim();
  if (!sameName) return false;
  const stopYM = getEthiopianYearMonth(refund.stopDate);
  if (!stopYM) return false;
  const memberYM = getEthiopianYearMonth(member.startDate) || getEthiopianYearMonth(member.endDate);
  return Boolean(memberYM && memberYM === stopYM);
};

export const isManpowerOnAbsence = (member: Manpower, targetDate: string, refunds: Refund[]): boolean => {
  if (!member || !targetDate || !Array.isArray(refunds) || refunds.length === 0) return false;
  const normTarget = normalizeEthiopianDateString(targetDate) || targetDate.trim();
  return refunds.some((r) => {
    if (!isRefundForManpower(r, member)) return false;
    const normStop = normalizeEthiopianDateString(r.stopDate) || (r.stopDate ? r.stopDate.trim() : '');
    if (!normStop) return false;
    const normReturn = normalizeEthiopianDateString(r.returnDate) || (r.returnDate ? r.returnDate.trim() : '');
    if (normReturn) {
      return normTarget > normStop && normTarget < normReturn;
    }
    return normTarget > normStop;
  });
};

const syncManpowerEndDateFromRefunds = (db: AppData, manpowerIndex: number, fallbackRestoreEndDate?: string) => {
  if (manpowerIndex < 0 || manpowerIndex >= db.manpower.length) return;
  const member = db.manpower[manpowerIndex];
  const memberRefunds = (db.refunds || []).filter((r) => isRefundForManpower(r, member));
  const openRefunds = memberRefunds.filter((r) => !(r.returnDate && r.returnDate.trim() !== ''));

  if (openRefunds.length > 0) {
    const earliestStop = openRefunds
      .map((r) => normalizeEthiopianDateString(r.stopDate) || (r.stopDate ? r.stopDate.trim() : ''))
      .filter((d): d is string => Boolean(d))
      .sort()[0];
    if (earliestStop) {
      db.manpower[manpowerIndex].endDate = earliestStop;
    }
  } else {
    const knownOriginal =
      (fallbackRestoreEndDate && fallbackRestoreEndDate.trim() !== '' ? fallbackRestoreEndDate : undefined) ||
      memberRefunds.map((r) => r.originalEndDate).find((d) => d && d.trim() !== '');
    if (knownOriginal) {
      db.manpower[manpowerIndex].endDate = knownOriginal;
    }
  }
};

export const createEmptyDatabase = (): AppData => JSON.parse(JSON.stringify(initialData));

export const getDB = (): AppData => {
  const isReadOnly = localStorage.getItem('arms_readonly_mode') === 'true';
  const sharedData = localStorage.getItem('arms_shared_database');
  if (isReadOnly && sharedData) {
    try {
      const parsed = JSON.parse(sharedData);
      const isViewingExternal =
        localStorage.getItem('arms_guest_login') === 'true' ||
        Boolean(sessionStorage.getItem('arms_session_secret_key') || localStorage.getItem('arms_readonly_secret_key'));
      const parsedMembers = Array.isArray(parsed.committeeMembers) ? parsed.committeeMembers : [];
      const masterDb = !isViewingExternal ? readMasterDBFromStorage() : null;
      const resolvedMembers = masterDb
        ? (Array.isArray(masterDb.committeeMembers) ? masterDb.committeeMembers : parsedMembers)
        : parsedMembers;
      const resolvedRoleMode = masterDb
        ? (masterDb.committeeRoleMode === 'strict' ? 'strict' : 'mixed')
        : (parsed.committeeRoleMode === 'strict' ? 'strict' : 'mixed');

      return {
        ...initialData,
        ...parsed,
        manpower: Array.isArray(parsed.manpower) ? parsed.manpower : [],
        incomeItems: Array.isArray(parsed.incomeItems) ? parsed.incomeItems : [],
        subsidies: Array.isArray(parsed.subsidies) ? parsed.subsidies : [],
        transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        refunds: Array.isArray(parsed.refunds) ? parsed.refunds : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        storeItems: Array.isArray(parsed.storeItems) ? parsed.storeItems : [],
        storeOrders: Array.isArray(parsed.storeOrders) ? parsed.storeOrders : [],
        foodProgram: Array.isArray(parsed.foodProgram) ? parsed.foodProgram : initialData.foodProgram,
        programSettings: parsed.programSettings || initialData.programSettings,
        foodProgramArchive: Array.isArray(parsed.foodProgramArchive) ? parsed.foodProgramArchive : [],
        mealIngredients: parsed.mealIngredients || {},
        rationHistory: Array.isArray(parsed.rationHistory) ? parsed.rationHistory : [],
        mealPlanner: normalizeMealPlanner(parsed.mealPlanner),
        committeeMembers: resolvedMembers,
        committeeRoleMode: resolvedRoleMode,
        accessKeyHistory: normalizeAccessKeyHistory(parsed.accessKeyHistory)
      };
    } catch (e) {
      console.error("Shared database parsing failed, falling back.", e);
    }
  }

  const data = localStorage.getItem(DB_KEY);
  if (!data) {
    const freshDb = createEmptyDatabase();
    migrateLegacyCommitteeKeys(freshDb, false, false);
    localStorage.setItem(DB_KEY, JSON.stringify(freshDb));
    return freshDb;
  }
  try {
    const parsed = JSON.parse(data);
    
    // EXTRACT security credentials if present and populated in parsed database
    const rawSecretKey = parsed.securityCredentials?.secretKey || parsed.secretKey || '';
    const rawApiKeyId = parsed.securityCredentials?.apiKeyId || parsed.apiKeyId || '';

    let migratedSecretKey = rawSecretKey;
    let migratedApiKeyId = rawApiKeyId;

    // Legacy migration: if loaded secretKey starts with "K1-" and apiKeyId is empty, treat it as apiKeyId
    if (rawSecretKey && rawSecretKey.startsWith('K1-') && !rawApiKeyId) {
      migratedApiKeyId = rawSecretKey;
      migratedSecretKey = '';
      if (localStorage.getItem('arms_secret_key') === rawSecretKey) {
        localStorage.removeItem('arms_secret_key');
      }
      if (localStorage.getItem('arms_original_secret_key') === rawSecretKey) {
        localStorage.removeItem('arms_original_secret_key');
      }
    }

    if (migratedSecretKey) {
      localStorage.setItem('arms_secret_key', migratedSecretKey);
    }
    if (migratedApiKeyId) {
      localStorage.setItem('arms_api_key_id', migratedApiKeyId);
    }

    if (parsed.securityCredentials && typeof parsed.securityCredentials === 'object') {
      const creds = parsed.securityCredentials;
      if (creds.adminUsername) localStorage.setItem('arms_admin_username', creds.adminUsername);
      if (creds.adminPasswordHash) localStorage.setItem('arms_admin_password_hash', creds.adminPasswordHash);
      if (creds.userUsername) localStorage.setItem('arms_user_username', creds.userUsername);
      if (creds.userPasswordHash) localStorage.setItem('arms_user_password_hash', creds.userPasswordHash);
      if (creds.securityQuestion) localStorage.setItem('arms_security_question', creds.securityQuestion);
      if (creds.securityAnswerHash) localStorage.setItem('arms_security_answer_hash', creds.securityAnswerHash);
      if (creds.adminCustomized) localStorage.setItem('arms_admin_customized', creds.adminCustomized);
      if (creds.userCustomized) localStorage.setItem('arms_user_customized', creds.userCustomized);
    }

    // CRITICAL FIX: Merge parsed data with initialData to ensure NO missing keys
    const safeData = normalizeAppData(parsed);
    const didMigrate = migrateLegacyCommitteeKeys(
      safeData,
      Array.isArray(parsed.committeeMembers),
      parsed.committeeRoleMode === 'strict' || parsed.committeeRoleMode === 'mixed'
    );
    if (didMigrate) {
      localStorage.setItem(DB_KEY, JSON.stringify(safeData));
    }

    return safeData;
  } catch (e) {
    console.error("Database corruption detected, reverting to default.", e);
    return initialData;
  }
};

export const sanitizeSharedData = (data: AppData): AppData => {
  if (!data || typeof data !== 'object') return data;
  const sanitized = { ...data };
  delete (sanitized as any).secretKey;
  delete (sanitized as any).apiKeyId;
  delete (sanitized as any).accessKeyHistory;
  delete (sanitized as any).securityCredentials;
  if (Array.isArray(sanitized.manpower)) {
    sanitized.manpower = sanitized.manpower.map(m => {
      if (!m || typeof m !== 'object' || !('creditCancelNote' in m)) return m;
      const { creditCancelNote: _omit, ...rest } = m;
      return rest;
    });
  }
  return sanitized;
};

export const prepareSharedDatabaseJson = (data: AppData): string => {
  return JSON.stringify(sanitizeSharedData(data));
};

const syncCredentialsWithDb = (data: AppData) => {
  const incomingSecret = data.securityCredentials?.secretKey ?? data.secretKey;
  const incomingApiKeyId = data.securityCredentials?.apiKeyId ?? data.apiKeyId;

  if (incomingSecret && incomingSecret.startsWith('K1-') && !incomingApiKeyId) {
    localStorage.setItem('arms_api_key_id', incomingSecret);
    if (localStorage.getItem('arms_secret_key') === incomingSecret) {
      localStorage.removeItem('arms_secret_key');
    }
    if (localStorage.getItem('arms_original_secret_key') === incomingSecret) {
      localStorage.removeItem('arms_original_secret_key');
    }
  } else {
    if (data.secretKey !== undefined) {
      if (data.secretKey) localStorage.setItem('arms_secret_key', data.secretKey);
      else localStorage.removeItem('arms_secret_key');
    }
    if (data.apiKeyId !== undefined) {
      if (data.apiKeyId) localStorage.setItem('arms_api_key_id', data.apiKeyId);
      else localStorage.removeItem('arms_api_key_id');
    }
  }

  if (data.securityCredentials && typeof data.securityCredentials === 'object') {
    const creds = data.securityCredentials;
    if (creds.adminUsername) localStorage.setItem('arms_admin_username', creds.adminUsername);
    if (creds.adminPasswordHash) localStorage.setItem('arms_admin_password_hash', creds.adminPasswordHash);
    if (creds.userUsername) localStorage.setItem('arms_user_username', creds.userUsername);
    if (creds.userPasswordHash) localStorage.setItem('arms_user_password_hash', creds.userPasswordHash);
    if (creds.securityQuestion) localStorage.setItem('arms_security_question', creds.securityQuestion);
    if (creds.securityAnswerHash) localStorage.setItem('arms_security_answer_hash', creds.securityAnswerHash);
    if (creds.adminCustomized) localStorage.setItem('arms_admin_customized', creds.adminCustomized);
    if (creds.userCustomized) localStorage.setItem('arms_user_customized', creds.userCustomized);
    if (creds.secretKey) {
      if (creds.secretKey.startsWith('K1-') && !creds.apiKeyId && !data.apiKeyId) {
        localStorage.setItem('arms_api_key_id', creds.secretKey);
        if (localStorage.getItem('arms_secret_key') === creds.secretKey) {
          localStorage.removeItem('arms_secret_key');
        }
      } else {
        localStorage.setItem('arms_secret_key', creds.secretKey);
      }
    }
    if (creds.apiKeyId) {
      localStorage.setItem('arms_api_key_id', creds.apiKeyId);
    }
  }

  const rawStoredSecret = localStorage.getItem('arms_secret_key') || undefined;
  const rawStoredApiId = localStorage.getItem('arms_api_key_id') || undefined;
  const sKey = (rawStoredSecret && rawStoredSecret.startsWith('K1-') && !rawStoredApiId) ? undefined : rawStoredSecret;
  const aKeyId = (rawStoredSecret && rawStoredSecret.startsWith('K1-') && !rawStoredApiId) ? rawStoredSecret : rawStoredApiId;

  data.secretKey = sKey;
  data.apiKeyId = aKeyId;
  data.securityCredentials = {
    adminUsername: localStorage.getItem('arms_admin_username') || undefined,
    adminPasswordHash: localStorage.getItem('arms_admin_password_hash') || undefined,
    userUsername: localStorage.getItem('arms_user_username') || undefined,
    userPasswordHash: localStorage.getItem('arms_user_password_hash') || undefined,
    securityQuestion: localStorage.getItem('arms_security_question') || undefined,
    securityAnswerHash: localStorage.getItem('arms_security_answer_hash') || undefined,
    adminCustomized: localStorage.getItem('arms_admin_customized') || undefined,
    userCustomized: localStorage.getItem('arms_user_customized') || undefined,
    secretKey: sKey,
    apiKeyId: aKeyId
  };
};

export const prepareIncomingMasterDB = (
  incomingData: AppData,
  preserveWhenIncomingEmpty: boolean = false
): AppData => {
  const currentMaster = readMasterDBFromStorage() || createEmptyDatabase();
  const hasIncomingMembers = Array.isArray(incomingData.committeeMembers);
  const hasIncomingRoleMode = incomingData.committeeRoleMode === 'strict' || incomingData.committeeRoleMode === 'mixed';

  let resolvedMembers: CommitteeMember[];
  if (!hasIncomingMembers) {
    resolvedMembers = Array.isArray(currentMaster.committeeMembers) ? currentMaster.committeeMembers : [];
  } else if (
    preserveWhenIncomingEmpty &&
    incomingData.committeeMembers!.length === 0 &&
    Array.isArray(currentMaster.committeeMembers) &&
    currentMaster.committeeMembers.length > 0
  ) {
    resolvedMembers = currentMaster.committeeMembers;
  } else {
    resolvedMembers = incomingData.committeeMembers!;
  }

  const resolvedRoleMode: 'mixed' | 'strict' = hasIncomingRoleMode
    ? incomingData.committeeRoleMode!
    : (currentMaster.committeeRoleMode === 'strict' ? 'strict' : 'mixed');

  const hasIncomingMealPlanner = incomingData.mealPlanner && typeof incomingData.mealPlanner === 'object';
  const resolvedMealPlanner: MealPlannerData = hasIncomingMealPlanner
    ? normalizeMealPlanner(incomingData.mealPlanner)
    : (preserveWhenIncomingEmpty && currentMaster.mealPlanner
        ? normalizeMealPlanner(currentMaster.mealPlanner)
        : createDefaultMealPlanner());

  const resolvedKeyHistory = mergeAccessKeyHistories(
    currentMaster.accessKeyHistory,
    incomingData.accessKeyHistory
  );

  return {
    ...incomingData,
    committeeMembers: resolvedMembers,
    committeeRoleMode: resolvedRoleMode,
    mealPlanner: resolvedMealPlanner,
    accessKeyHistory: resolvedKeyHistory
  };
};

export const saveDB = (
  data: AppData,
  skipSync: boolean = false,
  forceMaster: boolean = false,
  reactivatedKid?: string
) => {
  try {
      const isReadOnly = localStorage.getItem('arms_readonly_mode') === 'true';
      
      // Enforce path date alignment: saving to master is ONLY allowed when the filtered UI date matches the configured path date (or when forceMaster is set for explicit cloud pull / restore).
      // If there's a mismatch (or we are in read-only mode), we save to arms_shared_database as temporary session state.
      let matches = !isReadOnly;
      if (!isReadOnly && !forceMaster) {
          const confStr = localStorage.getItem('arms_github_config');
          if (confStr) {
              try {
                  const conf = JSON.parse(confStr);
                  if (conf.enabled && conf.path) {
                      const selectedMonth = localStorage.getItem('arms_selected_month');
                      const selectedYear = localStorage.getItem('arms_selected_year');
                      if (selectedMonth && selectedYear) {
                          const confFolder = conf.path.split('/')[0];
                          if (!isSameMonthFolder(confFolder, selectedYear, selectedMonth)) {
                              matches = false;
                          }
                      }
                  }
              } catch (e) {
                  // Fall through
              }
          }
      }

      if (isReadOnly || (!forceMaster && !matches)) {
        // In read-only mode or mismatched date, only update session shared DB in memory, do NOT persist monthly data to master or sync
        localStorage.setItem('arms_shared_database', JSON.stringify(sanitizeSharedData(data)));

        // Committee members & role mode are not monthly data: persist changes to master DB & GitHub even on month mismatch
        if (!isReadOnly) {
          const masterDb = readMasterDBFromStorage() || createEmptyDatabase();
          const incomingMembers = Array.isArray(data.committeeMembers) ? data.committeeMembers : (masterDb.committeeMembers || []);
          const incomingRoleMode: 'mixed' | 'strict' =
            data.committeeRoleMode === 'strict'
              ? 'strict'
              : data.committeeRoleMode === 'mixed'
                ? 'mixed'
                : (masterDb.committeeRoleMode === 'strict' ? 'strict' : 'mixed');

          const membersChanged = JSON.stringify(incomingMembers) !== JSON.stringify(masterDb.committeeMembers || []);
          const roleModeChanged = incomingRoleMode !== (masterDb.committeeRoleMode === 'strict' ? 'strict' : 'mixed');
          const incomingPlanner = data.mealPlanner ? normalizeMealPlanner(data.mealPlanner) : normalizeMealPlanner(masterDb.mealPlanner);
          const plannerChanged = Boolean(data.mealPlanner) && JSON.stringify(incomingPlanner) !== JSON.stringify(normalizeMealPlanner(masterDb.mealPlanner));
          let mergedKeyHistory = mergeAccessKeyHistories(masterDb.accessKeyHistory, data.accessKeyHistory);
          if (reactivatedKid) {
            const targetIsDeleted = mergedKeyHistory.some(e => e.kid === reactivatedKid && e.status === 'deleted');
            if (!targetIsDeleted) {
              const nowIso = new Date().toISOString();
              mergedKeyHistory = mergedKeyHistory.map(entry => {
                if (entry.kid === reactivatedKid) {
                  const next: AccessKeyHistoryEntry = {
                    kid: entry.kid,
                    createdAt: entry.createdAt,
                    status: 'active',
                    tokenHint: entry.tokenHint
                  };
                  if (entry.note) next.note = entry.note;
                  return next;
                }
                if (entry.status === 'active') {
                  return { ...entry, status: 'abandoned', abandonedAt: nowIso };
                }
                return entry;
              });
            }
          }
          const keyHistoryChanged = JSON.stringify(mergedKeyHistory) !== JSON.stringify(normalizeAccessKeyHistory(masterDb.accessKeyHistory));

          if (membersChanged || roleModeChanged || plannerChanged || keyHistoryChanged) {
            masterDb.committeeMembers = incomingMembers;
            masterDb.committeeRoleMode = incomingRoleMode;
            if (plannerChanged) {
              masterDb.mealPlanner = incomingPlanner;
            }
            if (keyHistoryChanged) {
              masterDb.accessKeyHistory = mergedKeyHistory;
            }
            syncCredentialsWithDb(masterDb);
            localStorage.setItem(DB_KEY, JSON.stringify(masterDb));
            if (!skipSync) {
              pushToGitHub(masterDb).catch(err => console.error("Auto-Sync Failed:", err));
            }
          }
        }
        return;
      }

      const existingMaster = readMasterDBFromStorage();
      let mergedKeyHistory = mergeAccessKeyHistories(existingMaster?.accessKeyHistory, data.accessKeyHistory);
      if (reactivatedKid) {
        const targetIsDeleted = mergedKeyHistory.some(e => e.kid === reactivatedKid && e.status === 'deleted');
        if (!targetIsDeleted) {
          const nowIso = new Date().toISOString();
          mergedKeyHistory = mergedKeyHistory.map(entry => {
            if (entry.kid === reactivatedKid) {
              const next: AccessKeyHistoryEntry = {
                kid: entry.kid,
                createdAt: entry.createdAt,
                status: 'active',
                tokenHint: entry.tokenHint
              };
              if (entry.note) next.note = entry.note;
              return next;
            }
            if (entry.status === 'active') {
              return { ...entry, status: 'abandoned', abandonedAt: nowIso };
            }
            return entry;
          });
        }
      }

      syncCredentialsWithDb(data);
      data.committeeMembers = Array.isArray(data.committeeMembers) ? data.committeeMembers : [];
      data.committeeRoleMode = data.committeeRoleMode === 'strict' ? 'strict' : 'mixed';
      data.mealPlanner = normalizeMealPlanner(data.mealPlanner);
      data.accessKeyHistory = mergedKeyHistory;

      // 1. Save to Local Storage (Instant)
      localStorage.setItem(DB_KEY, JSON.stringify(data));
      
      // 2. Backup to GitHub (Async)
      if (!skipSync) {
        pushToGitHub(data).catch(err => console.error("Auto-Sync Failed:", err));
      }
  } catch (e) {
      console.error("Failed to save to localStorage (Quota exceeded?)", e);
      alert("System Warning: Storage Full. Data could not be saved locally.");
  }
};

export const saveCommitteeMembers = (members: CommitteeMember[], skipSync: boolean = false): AppData | null => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return null;
  const masterDb = readMasterDBFromStorage() || createEmptyDatabase();
  masterDb.committeeMembers = Array.isArray(members) ? members : [];
  syncCredentialsWithDb(masterDb);
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(masterDb));
    const sharedRaw = localStorage.getItem('arms_shared_database');
    if (sharedRaw) {
      try {
        const sharedParsed = JSON.parse(sharedRaw);
        sharedParsed.committeeMembers = masterDb.committeeMembers;
        localStorage.setItem('arms_shared_database', JSON.stringify(sanitizeSharedData(sharedParsed)));
      } catch {}
    }
    if (!skipSync) {
      pushToGitHub(masterDb).catch(err => console.error("Auto-Sync Failed:", err));
    }
  } catch (e) {
    console.error("Failed to save committee members", e);
  }
  return masterDb;
};

export const saveCommitteeRoleMode = (mode: 'mixed' | 'strict', skipSync: boolean = false): AppData | null => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return null;
  const masterDb = readMasterDBFromStorage() || createEmptyDatabase();
  const normalizedMode = mode === 'strict' ? 'strict' : 'mixed';
  masterDb.committeeRoleMode = normalizedMode;
  syncCredentialsWithDb(masterDb);
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(masterDb));
    const sharedRaw = localStorage.getItem('arms_shared_database');
    if (sharedRaw) {
      try {
        const sharedParsed = JSON.parse(sharedRaw);
        sharedParsed.committeeRoleMode = normalizedMode;
        localStorage.setItem('arms_shared_database', JSON.stringify(sanitizeSharedData(sharedParsed)));
      } catch {}
    }
    if (!skipSync) {
      pushToGitHub(masterDb).catch(err => console.error("Auto-Sync Failed:", err));
    }
  } catch (e) {
    console.error("Failed to save committee role mode", e);
  }
  return masterDb;
};

export const saveMealPlanner = (mealPlanner: MealPlannerData, skipSync: boolean = false): AppData | null => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return null;
  const masterDb = readMasterDBFromStorage() || createEmptyDatabase();
  const normalizedPlanner = normalizeMealPlanner(mealPlanner);
  masterDb.mealPlanner = normalizedPlanner;
  syncCredentialsWithDb(masterDb);
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(masterDb));
    const sharedRaw = localStorage.getItem('arms_shared_database');
    if (sharedRaw) {
      try {
        const sharedParsed = JSON.parse(sharedRaw);
        sharedParsed.mealPlanner = normalizedPlanner;
        localStorage.setItem('arms_shared_database', JSON.stringify(sanitizeSharedData(sharedParsed)));
      } catch {}
    }
    if (!skipSync) {
      pushToGitHub(masterDb).catch(err => console.error("Auto-Sync Failed:", err));
    }
  } catch (e) {
    console.error("Failed to save meal planner", e);
  }
  return masterDb;
};

// Raw add (legacy support, mostly internal)
export const addItem = <T>(collection: keyof AppData, item: T) => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return;
  const db = getDB();
  if (!db[collection]) {
    // @ts-ignore
    db[collection] = [];
  }
  (db[collection] as T[]).push(item);
  if (collection === 'committeeMembers') {
    saveCommitteeMembers(db.committeeMembers || []);
    return;
  }
  saveDB(db);
};

// Batch add: appends all new records with ONE getDB, ONE saveDB, ONE sync push
export const addItems = <T extends { id?: string }>(collection: keyof AppData, items: T[]): string[] => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return [];
  if (!Array.isArray(items) || items.length === 0) return [];
  const db = getDB();
  if (!db[collection]) {
    // @ts-ignore
    db[collection] = [];
  }
  const target = db[collection] as T[];
  const addedIds: string[] = [];
  for (let i = 0; i < items.length; i++) {
    target.push(items[i]);
    if (items[i]?.id !== undefined) addedIds.push(String(items[i].id));
  }
  if (collection === 'committeeMembers') {
    saveCommitteeMembers(db.committeeMembers || []);
    return addedIds;
  }
  saveDB(db);
  return addedIds;
};

export const updateItem = <T>(collection: keyof AppData, id: string, updatedFields: Partial<T>) => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return;
  const db = getDB();
  const list = db[collection] as any[];
  const index = list.findIndex((item) => String(item.id) === String(id));
  if (index !== -1) {
    const updated = { ...list[index], ...updatedFields };
    if (collection === 'refunds') {
      if (!updated.returnDate || String(updated.returnDate).trim() === '') {
        delete updated.returnDate;
      }
      if (!updated.originalEndDate || String(updated.originalEndDate).trim() === '') {
        delete updated.originalEndDate;
      }
    }
    if (collection === 'committeeMembers') {
      if (!updated.endDate || String(updated.endDate).trim() === '') delete updated.endDate;
      if (!updated.department || String(updated.department).trim() === '') delete updated.department;
      if (!updated.description || String(updated.description).trim() === '') delete updated.description;
      if (updated.termType === 'permanent') {
        delete updated.termMonths;
        delete updated.endDate;
      }
    }
    if (collection === 'manpower') {
      if (!updated.creditStartDate || String(updated.creditStartDate).trim() === '') {
        delete updated.creditStartDate;
      } else {
        updated.creditStartDate = normalizeEthiopianDateString(updated.creditStartDate) || String(updated.creditStartDate).trim();
      }
      if (!updated.creditEndDate || String(updated.creditEndDate).trim() === '') {
        delete updated.creditEndDate;
      } else {
        updated.creditEndDate = normalizeEthiopianDateString(updated.creditEndDate) || String(updated.creditEndDate).trim();
      }
      if (!updated.creditCancelledAt || String(updated.creditCancelledAt).trim() === '') {
        delete updated.creditCancelledAt;
      }
      if (!updated.creditCancelNote || String(updated.creditCancelNote).trim() === '') {
        delete updated.creditCancelNote;
      }
    }
    list[index] = updated;

    if (collection === 'committeeMembers') {
      saveCommitteeMembers(list as CommitteeMember[]);
      return;
    }

    if (collection === 'refunds') {
      const savedRefund: Refund = list[index];
      const manpowerIndex = db.manpower.findIndex((m) => isRefundForManpower(savedRefund, m));
      if (manpowerIndex !== -1) {
        const member = db.manpower[manpowerIndex];
        const hasReturnDate = Boolean(savedRefund.returnDate && savedRefund.returnDate.trim() !== '');
        if (!hasReturnDate && !savedRefund.originalEndDate) {
          const priorOriginal = (db.refunds || [])
            .filter((r) => r.id !== savedRefund.id && isRefundForManpower(r, member))
            .map((r) => r.originalEndDate)
            .find((d) => d && d.trim() !== '');
          savedRefund.originalEndDate = priorOriginal || member.endDate;
        }
        let fallbackRestore = savedRefund.originalEndDate;
        const normMemberEnd = normalizeEthiopianDateString(member.endDate) || member.endDate;
        const normStop = normalizeEthiopianDateString(savedRefund.stopDate) || savedRefund.stopDate;
        if (hasReturnDate && !fallbackRestore && normMemberEnd <= normStop) {
          const restoreYM = getEthiopianYearMonth(member.startDate) || getEthiopianYearMonth(savedRefund.stopDate);
          if (restoreYM) {
            const [rY, rM] = restoreYM.split('-');
            const days = getDaysInEthiopianMonth(rY, rM);
            fallbackRestore = `${rY}-${rM}-${days.toString().padStart(2, '0')}`;
          }
        }
        syncManpowerEndDateFromRefunds(db, manpowerIndex, fallbackRestore);
      }
    }

    saveDB(db);
  }
};

export const updateItems = <T>(
  collection: keyof AppData,
  changes: { id: string; fields: Partial<T> }[]
): string[] => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return [];
  if (!Array.isArray(changes) || changes.length === 0) return [];

  const db = getDB();
  const list = db[collection] as any[];
  if (!Array.isArray(list) || list.length === 0) return [];

  const indexById = new Map<string, number>();
  for (let i = 0; i < list.length; i++) {
    indexById.set(String(list[i].id), i);
  }

  const changedIds: string[] = [];
  const changedRefundIndexes: number[] = [];

  for (let c = 0; c < changes.length; c++) {
    const change = changes[c];
    const index = indexById.get(String(change.id));
    if (index === undefined) continue;

    const updated = { ...list[index], ...change.fields };

    if (collection === 'refunds') {
      if (!updated.returnDate || String(updated.returnDate).trim() === '') {
        delete updated.returnDate;
      }
      if (!updated.originalEndDate || String(updated.originalEndDate).trim() === '') {
        delete updated.originalEndDate;
      }
    }
    if (collection === 'committeeMembers') {
      if (!updated.endDate || String(updated.endDate).trim() === '') delete updated.endDate;
      if (!updated.department || String(updated.department).trim() === '') delete updated.department;
      if (!updated.description || String(updated.description).trim() === '') delete updated.description;
      if (updated.termType === 'permanent') {
        delete updated.termMonths;
        delete updated.endDate;
      }
    }
    if (collection === 'manpower') {
      if (!updated.creditStartDate || String(updated.creditStartDate).trim() === '') {
        delete updated.creditStartDate;
      } else {
        updated.creditStartDate = normalizeEthiopianDateString(updated.creditStartDate) || String(updated.creditStartDate).trim();
      }
      if (!updated.creditEndDate || String(updated.creditEndDate).trim() === '') {
        delete updated.creditEndDate;
      } else {
        updated.creditEndDate = normalizeEthiopianDateString(updated.creditEndDate) || String(updated.creditEndDate).trim();
      }
      if (!updated.creditCancelledAt || String(updated.creditCancelledAt).trim() === '') {
        delete updated.creditCancelledAt;
      }
      if (!updated.creditCancelNote || String(updated.creditCancelNote).trim() === '') {
        delete updated.creditCancelNote;
      }
    }

    list[index] = updated;
    changedIds.push(String(change.id));

    if (collection === 'refunds') {
      changedRefundIndexes.push(index);
    }
  }

  if (changedIds.length === 0) return [];

  if (collection === 'committeeMembers') {
    saveCommitteeMembers(list as CommitteeMember[]);
    return changedIds;
  }

  if (collection === 'refunds') {
    for (let r = 0; r < changedRefundIndexes.length; r++) {
      const savedRefund: Refund = list[changedRefundIndexes[r]];
      const manpowerIndex = db.manpower.findIndex((m) => isRefundForManpower(savedRefund, m));
      if (manpowerIndex !== -1) {
        const member = db.manpower[manpowerIndex];
        const hasReturnDate = Boolean(savedRefund.returnDate && savedRefund.returnDate.trim() !== '');
        if (!hasReturnDate && !savedRefund.originalEndDate) {
          const priorOriginal = (db.refunds || [])
            .filter((ref) => ref.id !== savedRefund.id && isRefundForManpower(ref, member))
            .map((ref) => ref.originalEndDate)
            .find((d) => d && d.trim() !== '');
          savedRefund.originalEndDate = priorOriginal || member.endDate;
        }
        let fallbackRestore = savedRefund.originalEndDate;
        const normMemberEnd = normalizeEthiopianDateString(member.endDate) || member.endDate;
        const normStop = normalizeEthiopianDateString(savedRefund.stopDate) || savedRefund.stopDate;
        if (hasReturnDate && !fallbackRestore && normMemberEnd <= normStop) {
          const restoreYM = getEthiopianYearMonth(member.startDate) || getEthiopianYearMonth(savedRefund.stopDate);
          if (restoreYM) {
            const [rY, rM] = restoreYM.split('-');
            const days = getDaysInEthiopianMonth(rY, rM);
            fallbackRestore = `${rY}-${rM}-${days.toString().padStart(2, '0')}`;
          }
        }
        syncManpowerEndDateFromRefunds(db, manpowerIndex, fallbackRestore);
      }
    }
  }

  saveDB(db);
  return changedIds;
};

export const deleteItem = (collection: keyof AppData, id: string) => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return;
  const db = getDB();
  if (Array.isArray(db[collection])) {
    const removedRefund: Refund | undefined =
      collection === 'refunds'
        ? (db.refunds || []).find((i: any) => String(i.id) === String(id))
        : undefined;
    db[collection] = (db[collection] as any[]).filter((i: any) => String(i.id) !== String(id)) as any;
    if (collection === 'committeeMembers') {
      saveCommitteeMembers(db.committeeMembers || []);
      return;
    }
    if (collection === 'refunds' && removedRefund) {
      const manpowerIndex = db.manpower.findIndex((m) => isRefundForManpower(removedRefund, m));
      if (manpowerIndex !== -1) {
        syncManpowerEndDateFromRefunds(db, manpowerIndex, removedRefund.originalEndDate);
      }
    }
    saveDB(db);
  }
};

// Batch delete by id in one save (used for undo)
export const removeItemsByIds = (collection: keyof AppData, ids: string[]): string[] => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return [];
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const idSet = new Set(ids.map((id) => String(id)));
  const db = getDB();
  if (!Array.isArray(db[collection])) return [];
  const list = db[collection] as any[];
  const removedIds: string[] = [];
  const remaining = list.filter((item) => {
    const match = item && idSet.has(String(item.id));
    if (match) removedIds.push(String(item.id));
    return !match;
  });
  if (removedIds.length === 0) return [];
  // @ts-ignore
  db[collection] = remaining;
  if (collection === 'committeeMembers') {
    saveCommitteeMembers(db.committeeMembers || []);
    return removedIds;
  }
  saveDB(db);
  return removedIds;
};

export interface MergeSplitCreditResult {
  creditSnapshot: Manpower;
  siblingSnapshot: Manpower;
  mergedRecord: Manpower;
}

// Atomically merges an old split credit record (amount 0/empty) into a paid sibling record in one save
export const mergeSplitCreditIntoSibling = (
  creditId: string,
  siblingId: string
): MergeSplitCreditResult | null => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return null;
  if (!creditId || !siblingId || String(creditId) === String(siblingId)) return null;

  const db = getDB();
  const list = db.manpower || [];
  const creditIdx = list.findIndex((m) => String(m.id) === String(creditId));
  const siblingIdx = list.findIndex((m) => String(m.id) === String(siblingId));
  if (creditIdx === -1 || siblingIdx === -1) return null;

  const creditRec = list[creditIdx];
  const siblingRec = list[siblingIdx];

  // Guard: only a pure credit eater (amount empty or <= 0) without its own merged portion can be merged
  const creditAmt = Number(creditRec.amount);
  if (Number.isFinite(creditAmt) && creditAmt > 0) return null;
  if (creditRec.creditStartDate && String(creditRec.creditStartDate).trim() !== '') return null;

  // Guard: sibling must be a paid record (> 0) with no existing credit portion (prevents double merge)
  const siblingAmt = Number(siblingRec.amount);
  if (!Number.isFinite(siblingAmt) || siblingAmt <= 0) return null;
  if (siblingRec.creditStartDate && String(siblingRec.creditStartDate).trim() !== '') return null;

  // Guard: same person, same month, sibling ends strictly before credit starts
  const samePerson =
    (creditRec.firstName || '').trim().toLowerCase() === (siblingRec.firstName || '').trim().toLowerCase() &&
    (creditRec.lastName || '').trim().toLowerCase() === (siblingRec.lastName || '').trim().toLowerCase();
  if (!samePerson) return null;

  const normCreditStart = normalizeEthiopianDateString(creditRec.startDate);
  const normCreditEnd = normalizeEthiopianDateString(creditRec.endDate);
  const normSiblingEnd = normalizeEthiopianDateString(siblingRec.endDate);
  if (!normCreditStart || !normSiblingEnd) return null;

  const creditYM = getEthiopianYearMonth(creditRec.startDate) || getEthiopianYearMonth(creditRec.endDate);
  const siblingYM = getEthiopianYearMonth(siblingRec.endDate) || getEthiopianYearMonth(siblingRec.startDate);
  if (!creditYM || !siblingYM || creditYM !== siblingYM) return null;
  if (!(normSiblingEnd < normCreditStart)) return null;

  const creditSnapshot: Manpower = JSON.parse(JSON.stringify(creditRec));
  const siblingSnapshot: Manpower = JSON.parse(JSON.stringify(siblingRec));

  const mergedRecord: Manpower = {
    ...siblingRec,
    creditStartDate: normCreditStart
  };
  if (normCreditEnd) {
    mergedRecord.creditEndDate = normCreditEnd;
  } else {
    delete mergedRecord.creditEndDate;
  }
  if (creditRec.creditCancelledAt && String(creditRec.creditCancelledAt).trim() !== '') {
    mergedRecord.creditCancelledAt = creditRec.creditCancelledAt;
  }
  if (creditRec.creditCancelNote && String(creditRec.creditCancelNote).trim() !== '') {
    mergedRecord.creditCancelNote = creditRec.creditCancelNote;
  }

  db.manpower[siblingIdx] = mergedRecord;
  db.manpower = db.manpower.filter((m) => String(m.id) !== String(creditId));
  saveDB(db);

  return {
    creditSnapshot,
    siblingSnapshot,
    mergedRecord: JSON.parse(JSON.stringify(mergedRecord))
  };
};

// Restores both records exactly after a merge (in one save), only if unchanged
export const restoreMergedCreditSplit = (
  creditSnapshot: Manpower,
  siblingSnapshot: Manpower,
  expectedMerged: Manpower
): boolean => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return false;
  const db = getDB();
  const list = db.manpower || [];
  if (list.some((m) => String(m.id) === String(creditSnapshot.id))) return false;
  const siblingIdx = list.findIndex((m) => String(m.id) === String(siblingSnapshot.id));
  if (siblingIdx === -1) return false;

  const currentSibling = list[siblingIdx];
  const matches =
    String(currentSibling.creditStartDate || '') === String(expectedMerged.creditStartDate || '') &&
    String(currentSibling.creditEndDate || '') === String(expectedMerged.creditEndDate || '') &&
    String(currentSibling.creditCancelledAt || '') === String(expectedMerged.creditCancelledAt || '') &&
    String(currentSibling.creditCancelNote || '') === String(expectedMerged.creditCancelNote || '') &&
    Number(currentSibling.amount || 0) === Number(expectedMerged.amount || 0) &&
    String(currentSibling.endDate || '') === String(expectedMerged.endDate || '');
  if (!matches) return false;

  db.manpower[siblingIdx] = JSON.parse(JSON.stringify(siblingSnapshot));
  db.manpower.push(JSON.parse(JSON.stringify(creditSnapshot)));
  saveDB(db);
  return true;
};


/**
 * Helper to get unique values for Smart Suggestions
 */
export const getUniqueValues = (collection: keyof AppData, field: string): string[] => {
    const db = getDB();
    const list = db[collection] as any[];
    if (!list) return [];
    
    // Extract values, map to string, trim, lowercase for uniqueness check
    const values = list.map(item => item[field]).filter(val => val !== undefined && val !== null && val !== '');
    
    // Create Set for uniqueness
    return Array.from(new Set(values));
};

/**
 * Check for potential duplicates BEFORE upserting.
 * Returns information about the match to display in a modal.
 */
export const findPotentialMatch = (collection: keyof AppData, newItem: any) => {
  const db = getDB();
  const list = db[collection] as any[];
  
  let match: any = undefined;
  let matchReason = "";

  if (collection === 'manpower') {
      const newYM = getEthiopianYearMonth(newItem.startDate);
      match = list.find(m => {
        if (m.savedAsNew) return false;
        const isSameName = m.firstName?.toLowerCase()?.trim() === newItem.firstName?.toLowerCase()?.trim() &&
                           m.lastName?.toLowerCase()?.trim() === newItem.lastName?.toLowerCase()?.trim();
        if (!isSameName) return false;
        
        const mYM = getEthiopianYearMonth(m.startDate);
        if (!mYM || !newYM) return false;
        return mYM === newYM;
      });
      if (match) matchReason = `${match.firstName} ${match.lastName}`;
  } else if (collection === 'incomeItems' || collection === 'storeItems') {
      match = list.find(i => {
        if (i.savedAsNew) return false;
        const isSameName = i.name?.toLowerCase()?.trim() === newItem.name?.toLowerCase()?.trim();
        if (!isSameName) return false;
        
        if (collection === 'storeItems' && i.category !== newItem.category) return false;
        
        const iDate = i.date;
        const newDate = newItem.date;
        if (!iDate || !newDate) return true;
        return iDate.slice(0, 7) === newDate.slice(0, 7);
      });
      if (match) matchReason = `${match.name} (${match.date})`;
  } else if (collection === 'expenses') {
      match = list.find(e => {
         if (e.savedAsNew) return false;
         if (e.category !== newItem.category) return false;
         
         const isSameMonth = !e.date || !newItem.date || e.date.slice(0, 7) === newItem.date.slice(0, 7);
         if (!isSameMonth) return false;
         
         if (e.category === 'Market') return e.itemName?.toLowerCase()?.trim() === newItem.itemName?.toLowerCase()?.trim();
         if (e.category === 'Wage') return e.workerName?.toLowerCase()?.trim() === newItem.workerName?.toLowerCase()?.trim();
         if (e.category === 'Other') return e.reason?.toLowerCase()?.trim() === newItem.reason?.toLowerCase()?.trim();
         return false;
      });
      if (match) {
          matchReason = match.category === 'Market' ? match.itemName : (match.workerName || match.reason);
      }
  } else if (collection === 'subsidies') {
      match = list.find(s => {
         if (s.savedAsNew) return false;
         if (s.type !== newItem.type) return false;
         
         const isSameMonth = !s.date || !newItem.date || s.date.slice(0, 7) === newItem.date.slice(0, 7);
         if (!isSameMonth) return false;

         if (s.type === 'Food') {
           return (
             (s.itemName || '').toLowerCase().trim() === (newItem.itemName || '').toLowerCase().trim() &&
             (s.source || '').toLowerCase().trim() === (newItem.source || '').toLowerCase().trim() &&
             (s.measurement || '').toLowerCase().trim() === (newItem.measurement || '').toLowerCase().trim()
           );
         }
         
         const key1 = s.itemName || s.source;
         const key2 = newItem.itemName || newItem.source;
         return key1?.toLowerCase()?.trim() === key2?.toLowerCase()?.trim();
      });
      if (match) {
          matchReason = match.type === 'Food' && match.itemName && match.source
            ? `${match.itemName} (${match.source})`
            : (match.itemName || match.source);
      }
  } else if (collection === 'transfers') {
      match = list.find(t => {
         if (t.savedAsNew) return false;
         return !t.dateTo || !newItem.dateTo || t.dateTo.toLowerCase().trim() === newItem.dateTo.toLowerCase().trim();
      });
      if (match) {
          matchReason = match.description || match.dateTo;
      }
  }

  return match ? { found: true, item: match, reason: matchReason } : { found: false, item: null, reason: '' };
};

/**
 * SMART UPSERT: Handles strict normalization and duplicate merging.
 * Added `forceNew` to bypass merging logic and simply add as new entry.
 */
export const smartUpsertItem = (collection: keyof AppData, newItem: any, forceNew: boolean = false) => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') return;
  const db = getDB();
  // @ts-ignore
  if (!db[collection]) db[collection] = [];
  
  const list = db[collection] as any[];
  
  // If Force New, generate ID and push immediately
  if (forceNew) {
      newItem.id = Math.random().toString(36).substr(2, 9); 
      newItem.savedAsNew = true;
      if (collection === 'manpower') {
          if (!newItem.creditStartDate || String(newItem.creditStartDate).trim() === '') {
              delete newItem.creditStartDate;
          } else {
              newItem.creditStartDate = normalizeEthiopianDateString(newItem.creditStartDate) || String(newItem.creditStartDate).trim();
          }
          if (!newItem.creditEndDate || String(newItem.creditEndDate).trim() === '') {
              delete newItem.creditEndDate;
          } else {
              newItem.creditEndDate = normalizeEthiopianDateString(newItem.creditEndDate) || String(newItem.creditEndDate).trim();
          }
      }
      list.push(newItem);
      // @ts-ignore
      db[collection] = list;
      if (collection === 'committeeMembers') {
        saveCommitteeMembers(list as CommitteeMember[]);
        return;
      }
      saveDB(db);
      return;
  }

  let existingIndex = -1;

  // --- 1. IDENTIFY DUPLICATE (Same Logic as Matcher) ---
  if (collection === 'manpower') {
    const newYM = getEthiopianYearMonth(newItem.startDate);
    existingIndex = list.findIndex(m => {
      if (m.savedAsNew) return false;
      const isSameName = m.firstName?.toLowerCase()?.trim() === newItem.firstName?.toLowerCase()?.trim() &&
        m.lastName?.toLowerCase()?.trim() === newItem.lastName?.toLowerCase()?.trim();
      if (!isSameName) return false;
      const mYM = getEthiopianYearMonth(m.startDate);
      return Boolean(mYM && newYM && mYM === newYM);
    });
  } else if (collection === 'refunds') {
    existingIndex = newItem.id
      ? list.findIndex(r => String(r.id) === String(newItem.id))
      : -1;
  } else if (collection === 'incomeItems') {
    existingIndex = list.findIndex(i => 
      !i.savedAsNew &&
      i.name?.toLowerCase()?.trim() === newItem.name?.toLowerCase()?.trim() &&
      i.date === newItem.date
    );
  } else if (collection === 'storeItems') {
    existingIndex = list.findIndex(i => 
      !i.savedAsNew &&
      i.name?.toLowerCase()?.trim() === newItem.name?.toLowerCase()?.trim() &&
      i.category === newItem.category &&
      (!i.date || !newItem.date || i.date.slice(0, 7) === newItem.date.slice(0, 7))
    );
  } else if (collection === 'expenses') {
    existingIndex = list.findIndex(e => {
       if (e.savedAsNew) return false;
       if (e.category !== newItem.category) return false;
       if (e.date !== newItem.date) return false;

       if (e.category === 'Market') return e.itemName?.toLowerCase()?.trim() === newItem.itemName?.toLowerCase()?.trim();
       if (e.category === 'Wage') return e.workerName?.toLowerCase()?.trim() === newItem.workerName?.toLowerCase()?.trim();
       if (e.category === 'Other') return e.reason?.toLowerCase()?.trim() === newItem.reason?.toLowerCase()?.trim();
       return false;
    });
  } else if (collection === 'subsidies') {
    existingIndex = list.findIndex(s => {
       if (s.savedAsNew) return false;
       if (s.type !== newItem.type) return false;
       const isSameMonth = !s.date || !newItem.date || s.date.slice(0, 7) === newItem.date.slice(0, 7);
       if (!isSameMonth) return false;
       if (s.type === 'Food') {
         return (
           (s.itemName || '').toLowerCase().trim() === (newItem.itemName || '').toLowerCase().trim() &&
           (s.source || '').toLowerCase().trim() === (newItem.source || '').toLowerCase().trim() &&
           (s.measurement || '').toLowerCase().trim() === (newItem.measurement || '').toLowerCase().trim()
         );
       }
       const key1 = s.itemName || s.source;
       const key2 = newItem.itemName || newItem.source;
       return key1?.toLowerCase()?.trim() === key2?.toLowerCase()?.trim();
    });
  } else if (collection === 'transfers') {
    existingIndex = list.findIndex(t =>
       !t.savedAsNew &&
       (!t.dateTo || !newItem.dateTo || t.dateTo.toLowerCase().trim() === newItem.dateTo.toLowerCase().trim())
    );
  } else if (collection === 'committeeMembers') {
    existingIndex = list.findIndex(c =>
      (newItem.id && String(c.id) === String(newItem.id)) ||
      (c.fullName?.toLowerCase()?.trim() === newItem.fullName?.toLowerCase()?.trim() &&
       (c.role || '').toLowerCase().trim() === (newItem.role || '').toLowerCase().trim())
    );
  }

  // --- 2. MERGE OR ADD ---
  if (existingIndex !== -1) {
    // MERGE LOGIC
    let existing = list[existingIndex];
    
    // A) MANPOWER / SUBSIDIES / TRANSFERS (Simple Sum)
    if (['manpower', 'subsidies', 'transfers'].includes(collection)) {
        existing.amount = (Number(existing.amount) || 0) + (Number(newItem.amount) || 0);
        
        // Update metadata to latest
        if (newItem.rank) existing.rank = newItem.rank;
        if (newItem.command) existing.command = newItem.command;
        if (newItem.type) existing.type = newItem.type;
        if (newItem.date) existing.date = newItem.date;
        if (newItem.description) existing.description = newItem.description;
        if (collection === 'manpower') {
            if (newItem.creditStartDate && String(newItem.creditStartDate).trim() !== '') {
                existing.creditStartDate = normalizeEthiopianDateString(newItem.creditStartDate) || String(newItem.creditStartDate).trim();
            }
            if (newItem.creditEndDate && String(newItem.creditEndDate).trim() !== '') {
                existing.creditEndDate = normalizeEthiopianDateString(newItem.creditEndDate) || String(newItem.creditEndDate).trim();
            }
            if (newItem.creditCancelledAt && String(newItem.creditCancelledAt).trim() !== '') {
                existing.creditCancelledAt = newItem.creditCancelledAt;
            }
            if (newItem.creditCancelNote && String(newItem.creditCancelNote).trim() !== '') {
                existing.creditCancelNote = newItem.creditCancelNote;
            }
        }
    } 
    else if (collection === 'refunds') {
        const preservedOriginalEndDate = existing.originalEndDate || newItem.originalEndDate;
        const updatedRecord = {
          ...existing,
          ...newItem,
          ...(preservedOriginalEndDate ? { originalEndDate: preservedOriginalEndDate } : {})
        };
        if (!updatedRecord.returnDate || String(updatedRecord.returnDate).trim() === '') {
          delete updatedRecord.returnDate;
        }
        existing = updatedRecord;
    }
    else if (collection === 'committeeMembers') {
        const updatedMember = { ...existing, ...newItem };
        if (updatedMember.termType === 'permanent') {
          delete updatedMember.termMonths;
          delete updatedMember.endDate;
        }
        existing = updatedMember;
    }
    // B) ITEMS (Weighted Average Price)
    else if (['incomeItems', 'storeItems', 'expenses'].includes(collection)) {
        const oldQty = Number(existing.amount) || 0;
        const oldPrice = Number(existing.singlePrice) || 0;
        
        const newQty = Number(newItem.amount) || 0;
        const newPrice = Number(newItem.singlePrice) || 0;

        const totalQty = oldQty + newQty;
        
        let avgPrice = oldPrice;
        if (totalQty > 0) {
            const totalValue = (oldQty * oldPrice) + (newQty * newPrice);
            avgPrice = totalValue / totalQty;
        }

        existing.amount = totalQty;
        existing.singlePrice = parseFloat(avgPrice.toFixed(4)); 
        
        if (newItem.date && !['expenses', 'incomeItems'].includes(collection)) existing.date = newItem.date;
        if (newItem.measurement) existing.measurement = newItem.measurement;
        if (newItem.description) existing.description = newItem.description;

        if (collection === 'expenses' && existing.category === 'Market') {
            const oldBuyers = Array.isArray(existing.buyers) ? existing.buyers : [];
            const newBuyers = Array.isArray(newItem.buyers) ? newItem.buyers : [];
            const combinedBuyers: (string | MarketBuyerRecord)[] = [];
            const seenWithRole = new Map<string, number>();

            const upsertBuyerEntry = (entry: string | MarketBuyerRecord) => {
                let name = '';
                let role = '';
                let isString = false;
                if (typeof entry === 'string') {
                    name = entry.trim();
                    isString = true;
                } else if (entry && typeof entry === 'object') {
                    name = String(entry.name || '').trim();
                    role = String(entry.role || '').trim();
                }
                if (!name) return;

                const exactKey = `${name.toLowerCase()}|${role.toLowerCase()}`;
                if (seenWithRole.has(exactKey)) return;

                const normalizedEntry: string | MarketBuyerRecord = isString
                    ? name
                    : (role ? { name, role } : { name });

                if (role) {
                    const bareKey = `${name.toLowerCase()}|`;
                    const bareIdx = seenWithRole.get(bareKey);
                    if (bareIdx !== undefined) {
                        combinedBuyers[bareIdx] = normalizedEntry;
                        seenWithRole.delete(bareKey);
                        seenWithRole.set(exactKey, bareIdx);
                        return;
                    }
                } else {
                    const prefix = `${name.toLowerCase()}|`;
                    for (const k of seenWithRole.keys()) {
                        if (k.startsWith(prefix)) return;
                    }
                }

                seenWithRole.set(exactKey, combinedBuyers.length);
                combinedBuyers.push(normalizedEntry);
            };

            [...oldBuyers, ...newBuyers].forEach(upsertBuyerEntry);
            if (combinedBuyers.length > 0) {
                existing.buyers = combinedBuyers;
            }
        }
    }

    list[existingIndex] = existing;
  } else {
    // NEW ENTRY
    if (!newItem.id) newItem.id = Math.random().toString(36).substr(2, 9);
    if (collection === 'refunds' && (!newItem.returnDate || String(newItem.returnDate).trim() === '')) {
      delete newItem.returnDate;
    }
    list.push(newItem);
  }

  if (collection === 'refunds') {
      const savedRefund: Refund = existingIndex !== -1 ? list[existingIndex] : newItem;
      const manpowerIndex = db.manpower.findIndex(m => isRefundForManpower(savedRefund, m));
      if (manpowerIndex !== -1) {
          const member = db.manpower[manpowerIndex];
          const hasReturnDate = Boolean(savedRefund.returnDate && savedRefund.returnDate.trim() !== '');
          if (!hasReturnDate && !savedRefund.originalEndDate) {
              const priorOriginal = (db.refunds || [])
                .filter(r => r.id !== savedRefund.id && isRefundForManpower(r, member))
                .map(r => r.originalEndDate)
                .find(d => d && d.trim() !== '');
              savedRefund.originalEndDate = priorOriginal || member.endDate;
          }
          let fallbackRestore = savedRefund.originalEndDate;
          const normMemberEnd = normalizeEthiopianDateString(member.endDate) || member.endDate;
          const normStop = normalizeEthiopianDateString(savedRefund.stopDate) || savedRefund.stopDate;
          if (hasReturnDate && !fallbackRestore && normMemberEnd <= normStop) {
              const restoreYM = getEthiopianYearMonth(member.startDate) || getEthiopianYearMonth(savedRefund.stopDate);
              if (restoreYM) {
                  const [rY, rM] = restoreYM.split('-');
                  const days = getDaysInEthiopianMonth(rY, rM);
                  fallbackRestore = `${rY}-${rM}-${days.toString().padStart(2, '0')}`;
              }
          }
          syncManpowerEndDateFromRefunds(db, manpowerIndex, fallbackRestore);
      }
  }

  // @ts-ignore
  db[collection] = list;
  if (collection === 'committeeMembers') {
    saveCommitteeMembers(list as CommitteeMember[]);
    return;
  }
  saveDB(db);
};

// --- SPECIAL STORE TRANSACTION LOGIC (STOCK IN / RECEIVE) ---
export const processStoreOrder = (orderId: string, actualReceivedAmount: number, finalPrice: number): { success: boolean, msg: string } => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') {
    return { success: false, msg: "View-only mode: changes not allowed" };
  }
  const db = getDB();
  const orderIndex = db.storeOrders.findIndex(o => o.id === orderId);
  
  if (orderIndex === -1) return { success: false, msg: "Order not found" };
  
  const order = db.storeOrders[orderIndex];
  
  // 1. Find Inventory Item (Case Insensitive Match) to ADD STOCK
  let inventoryIndex = db.storeItems.findIndex(i => 
    i.category === 'inventory' && 
    i.name.toLowerCase().trim() === order.itemName.toLowerCase().trim()
  );

  // 2. Logic: STOCK IN (Add to Inventory)
  if (inventoryIndex !== -1) {
    // Item Exists: Update Qty and Weighted Average Price
    const item = db.storeItems[inventoryIndex];
    const oldQty = Number(item.amount);
    const oldPrice = Number(item.singlePrice);
    
    const newQty = oldQty + actualReceivedAmount;
    
    // Weighted Average Price Calculation
    // (OldValue + NewValue) / TotalQty
    let newAvgPrice = oldPrice;
    if (newQty > 0) {
        newAvgPrice = ((oldQty * oldPrice) + (actualReceivedAmount * finalPrice)) / newQty;
    }

    item.amount = newQty;
    item.singlePrice = parseFloat(newAvgPrice.toFixed(4));
    // NOTE: We do NOT append to description to avoid infinite string bloat. 
    // The history is preserved in `storeOrders`.
    item.date = order.date; // Update to latest transaction date

    db.storeItems[inventoryIndex] = item;
  } else {
    // Item Does Not Exist: Create New
    const newItem: StoreItem = {
        id: Math.random().toString(36).substr(2, 9),
        category: 'inventory',
        name: order.itemName,
        measurement: order.measurement,
        amount: actualReceivedAmount,
        singlePrice: finalPrice,
        description: `Initial stock from Order (${order.buyerName || 'Unknown'}). ${order.description}`,
        date: order.date
    };
    db.storeItems.push(newItem);
  }

  // 3. Update Order Status
  order.status = 'Completed';
  // Update order amount to reflect what was ACTUALLY received
  order.amount = actualReceivedAmount; 
  order.description = `${order.description} (Received & Added to Stock @ ${finalPrice} Birr)`;
  db.storeOrders[orderIndex] = order;

  saveDB(db);
  return { success: true, msg: `Received ${actualReceivedAmount} ${order.measurement} of ${order.itemName}. Inventory Updated.` };
};

// --- RATION DEDUCTION LOGIC ---
export const processRationDeduction = (
  day: string,
  manpower: number,
  items: {name: string, amount: number, unit: string}[],
  meals?: MealTag[]
): {success: boolean, msg: string} => {
  if (localStorage.getItem('arms_readonly_mode') === 'true') {
    return { success: false, msg: "View-only mode: changes not allowed" };
  }
  const db = getDB();
  let totalCost = 0;
  const deductedItemsLog = [];

  // Iterate over items to deduct
  for (const reqItem of items) {
    // Find item in inventory
    const inventoryIndex = db.storeItems.findIndex(i => 
      i.category === 'inventory' && 
      i.name.toLowerCase().trim() === reqItem.name.toLowerCase().trim()
    );

    if (inventoryIndex !== -1) {
      const item = db.storeItems[inventoryIndex];
      const price = item.singlePrice || 0;
      const cost = reqItem.amount * price;
      
      // Deduct
      item.amount = Math.max(0, item.amount - reqItem.amount);
      totalCost += cost;

      deductedItemsLog.push({
        itemName: item.name,
        amount: reqItem.amount,
        unit: reqItem.unit,
        priceCalculated: price
      });

      db.storeItems[inventoryIndex] = item;
    } else {
      // Item not found, log it as 0 cost deduction
      deductedItemsLog.push({
        itemName: reqItem.name,
        amount: reqItem.amount,
        unit: reqItem.unit,
        priceCalculated: 0
      });
    }
  }

  // Create Log
  const orderedMeals = normalizeRationMeals(meals);
  const mealSummary = deriveRationMealSummary(orderedMeals);
  const newLog: RationLog = {
    id: Math.random().toString(36).substr(2, 9),
    day,
    dateExecuted: getCurrentEthiopianDate(),
    totalManpower: manpower,
    itemsDeducted: deductedItemsLog,
    totalCost,
    ...(orderedMeals.length > 0 ? { meal: mealSummary, meals: orderedMeals } : {})
  };

  if (!db.rationHistory) db.rationHistory = [];
  db.rationHistory.unshift(newLog); // Add to top

  saveDB(db);
  return { success: true, msg: `Daily Ration for ${day} Processed. Inventory Deducted.` };
};

// --- SECURE AUTHENTICATION CREDENTIALS SERVICES ---
const DEFAULT_USERNAME = 'admin';
const DEFAULT_USER_PASSWORD_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918'; // sha256 of 'admin'

const DEFAULT_ADMIN_USERNAME = 'etaf';
const DEFAULT_ADMIN_PASSWORD_HASH = '89950db85e13d5cf42017fe7003c4a243fe614b6bc6be869fbf793c9d7494f6f'; // sha256 of 'etaf'

export const sha256 = async (message: string): Promise<string> => {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

export const getStoredUsername = (): string => {
    return localStorage.getItem('arms_user_username') || localStorage.getItem('arms_username') || DEFAULT_USERNAME;
};

export const getStoredAdminUsername = (): string => {
    const adminUser = localStorage.getItem('arms_admin_username');
    const userUser = localStorage.getItem('arms_user_username') || localStorage.getItem('arms_username') || DEFAULT_USERNAME;
    if (adminUser && adminUser.toLowerCase() === userUser.toLowerCase() && userUser.toLowerCase() !== DEFAULT_ADMIN_USERNAME) {
        return DEFAULT_ADMIN_USERNAME;
    }
    return adminUser || DEFAULT_ADMIN_USERNAME;
};

export const verifyAdminPassword = async (passwordInput: string): Promise<boolean> => {
    const adminHash = localStorage.getItem('arms_admin_password_hash');
    const isAdminCustomized = localStorage.getItem('arms_admin_customized') === 'true';
    const storedHash = adminHash || (isAdminCustomized ? undefined : DEFAULT_ADMIN_PASSWORD_HASH);
    const inputHash = await sha256(passwordInput);
    return storedHash === inputHash;
};

export const verifyUserPassword = async (passwordInput: string): Promise<boolean> => {
    const userHash = localStorage.getItem('arms_user_password_hash');
    const legacyHash = localStorage.getItem('arms_password_hash');
    const isUserCustomized = localStorage.getItem('arms_user_customized') === 'true';
    const storedHash = userHash || legacyHash || (isUserCustomized ? undefined : DEFAULT_USER_PASSWORD_HASH);
    const inputHash = await sha256(passwordInput);
    return storedHash === inputHash;
};

export const verifyPassword = async (passwordInput: string): Promise<boolean> => {
    const isAdminValid = await verifyAdminPassword(passwordInput);
    const isUserValid = await verifyUserPassword(passwordInput);
    return isAdminValid || isUserValid;
};

export const updateStoredCredentials = async (newUsername: string, newPassword?: string) => {
    localStorage.setItem('arms_user_username', newUsername);
    localStorage.setItem('arms_user_customized', 'true');
    localStorage.setItem('arms_username', newUsername);

    const currentAdminUser = localStorage.getItem('arms_admin_username');
    if (currentAdminUser && currentAdminUser.toLowerCase() === newUsername.toLowerCase() && newUsername.toLowerCase() !== DEFAULT_ADMIN_USERNAME) {
        localStorage.setItem('arms_admin_username', DEFAULT_ADMIN_USERNAME);
        localStorage.removeItem('arms_admin_customized');
        localStorage.removeItem('arms_admin_password_hash');
    }

    if (newPassword) {
        const hash = await sha256(newPassword);
        localStorage.setItem('arms_user_password_hash', hash);
        localStorage.setItem('arms_password_hash', hash);
    }
    const currentDb = getDB();
    saveDB(currentDb, true);
    return await pushToGitHub(currentDb, undefined, true);
};

export const getStoredSecurityQuestion = (): string => {
    return localStorage.getItem('arms_security_question') || 'What is your primary military command / station?';
};

export const verifySecurityAnswer = async (answerInput: string): Promise<boolean> => {
    // Default answer is "air force" (sha256 hash below)
    const defaultAnswerHash = '59cb4a57262112423fe5d9efda47cc320d32b509ef473b64c7df76f1165a26a4';
    const storedHash = localStorage.getItem('arms_security_answer_hash') || defaultAnswerHash;
    const inputHash = await sha256(answerInput.trim().toLowerCase());
    return storedHash === inputHash;
};

export const updateSecurityQuestion = async (question: string, answer?: string) => {
    localStorage.setItem('arms_security_question', question);
    if (answer) {
        const hash = await sha256(answer.trim().toLowerCase());
        localStorage.setItem('arms_security_answer_hash', hash);
    }
    const currentDb = getDB();
    saveDB(currentDb, true);
    return await pushToGitHub(currentDb, undefined, true);
};

export const updateAdminCredentialsDirectly = async (newUsername: string, newPassword?: string) => {
    localStorage.setItem('arms_admin_username', newUsername);
    localStorage.setItem('arms_admin_customized', 'true');
    if (newPassword) {
        const hash = await sha256(newPassword);
        localStorage.setItem('arms_admin_password_hash', hash);
    }
    const currentDb = getDB();
    saveDB(currentDb, true);
    return await pushToGitHub(currentDb, undefined, true);
};

export const resetPasswordDirectly = async (newPassword: string) => {
    const hash = await sha256(newPassword);
    localStorage.setItem('arms_user_password_hash', hash);
    localStorage.setItem('arms_password_hash', hash);
    localStorage.setItem('arms_user_customized', 'true');
    const currentDb = getDB();
    saveDB(currentDb, true);
    return await pushToGitHub(currentDb, undefined, true);
};

export const isNewUser = (): boolean => {
    // If passwords have been customized, they are NOT a new user
    const adminCust = localStorage.getItem('arms_admin_customized');
    const userCust = localStorage.getItem('arms_user_customized');
    
    // Check actual stored hashes to be completely safe
    const adminHash = localStorage.getItem('arms_admin_password_hash');
    const userHash = localStorage.getItem('arms_user_password_hash');
    const DEFAULT_ADMIN_PASSWORD_HASH = '89950db85e13d5cf42017fe7003c4a243fe614b6bc6be869fbf793c9d7494f6f';
    const DEFAULT_USER_PASSWORD_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918';

    const hasChangedAdmin = (adminCust === 'true') || (adminHash && adminHash !== DEFAULT_ADMIN_PASSWORD_HASH);
    const hasChangedUser = (userCust === 'true') || (userHash && userHash !== DEFAULT_USER_PASSWORD_HASH);

    if (hasChangedAdmin || hasChangedUser) {
        return false;
    }

    try {
        const dbRaw = localStorage.getItem('arms_database');
        if (dbRaw) {
            const db = JSON.parse(dbRaw);
            const hasManpower = db.manpower && db.manpower.length > 0;
            const hasExpenses = db.expenses && db.expenses.length > 0;
            const hasIncome = db.incomeItems && db.incomeItems.length > 0;
            const hasNotes = db.notes && db.notes.length > 0;
            const hasStore = db.storeItems && db.storeItems.length > 0;
            if (hasManpower || hasExpenses || hasIncome || hasNotes || hasStore) {
                return false;
            }
        }
    } catch (e) {}

    const ghRaw = localStorage.getItem('arms_github_config');
    if (ghRaw) {
        try {
            const gh = JSON.parse(ghRaw);
            if (gh.owner || gh.repo || gh.token || (gh.path && gh.path !== 'arms_db.json')) {
                return false;
            }
        } catch (e) {}
    }

    return true;
};

export const clearDatabaseDataForFreshStart = () => {
  // Clear the filename assignment cache so a brand-new path gets allocated next time
  localStorage.removeItem('arms_assigned_filename_folder');
  localStorage.removeItem('arms_assigned_filename');
  localStorage.removeItem(LEGACY_COMMITTEE_KEY);
  localStorage.removeItem(LEGACY_ROLE_MODE_KEY);

  // Preserve all credentials in local storage. Do NOT call clearStoredCredentials().
  const secretKey = localStorage.getItem('arms_secret_key') || '';
  const apiKeyId = localStorage.getItem('arms_api_key_id') || '';

  // Preserve the current credentials block to save into the fresh database
  const currentDb = getDB();
  const credentials = currentDb.securityCredentials || {};

  // Create database state with empty transactional data but preserving all credentials
  const freshDb: AppData = {
    ...initialData,
    securityCredentials: credentials,
    secretKey: secretKey || undefined,
    apiKeyId: apiKeyId || undefined,
    accessKeyHistory: normalizeAccessKeyHistory(currentDb.accessKeyHistory)
  };

  localStorage.setItem(DB_KEY, JSON.stringify(freshDb));

  // Reset arms_github_config path to arms_db.json so auto-detect triggers sequence generation
  const storedGh = localStorage.getItem('arms_github_config');
  if (storedGh) {
    try {
      const gh = JSON.parse(storedGh);
      gh.path = 'arms_db.json';
      localStorage.setItem('arms_github_config', JSON.stringify(gh));
    } catch (e) {}
  }
};

