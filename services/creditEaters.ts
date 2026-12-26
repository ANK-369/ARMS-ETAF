import { AppData, Manpower, ManpowerType, Refund } from '../types';
import { getEthiopianYearMonth, isManpowerInMonth, isRefundForManpower, normalizeEthiopianDateString } from './db';
import {
  ethiopianDateToDayNumber,
  getCurrentEthiopianDate,
  getDaysInEthiopianMonth
} from './ethiopianDate';

export interface DailyRateResult {
  rate: number | null;
  rateKnown: boolean;
}

export interface CreditSummary {
  people: Manpower[];
  thisMonthAmount: number | null;
  earlierMonthsAmount: number;
  earlierPeople: Manpower[];
  rate: number | null;
  rateKnown: boolean;
  earlierRateKnown: boolean;
  earlierUnknownCount: number;
}

export const isCreditEater = (m: Manpower): boolean => {
  const amt = Number(m.amount);
  return !Number.isFinite(amt) || amt <= 0;
};

export const isCreditCancelled = (m: Manpower): boolean => {
  return Boolean(m.creditCancelledAt && m.creditCancelledAt.trim());
};

const getModeAmount = (amounts: number[]): number | null => {
  if (amounts.length === 0) return null;
  const counts = new Map<number, number>();
  for (const amt of amounts) {
    counts.set(amt, (counts.get(amt) || 0) + 1);
  }
  let bestAmount = -Infinity;
  let bestCount = -1;
  for (const [amt, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && amt > bestAmount)) {
      bestCount = count;
      bestAmount = amt;
    }
  }
  return bestCount > 0 ? bestAmount : null;
};

const getDailyRateForExactMonth = (
  manpower: Manpower[],
  yearNum: number,
  monthNum: number
): number | null => {
  const yStr = String(yearNum).padStart(4, '0');
  const mStr = String(monthNum).padStart(2, '0');
  const lastDayStr = String(getDaysInEthiopianMonth(yearNum, monthNum)).padStart(2, '0');
  const fullMonthStart = `${yStr}-${mStr}-01`;
  const fullMonthEnd = `${yStr}-${mStr}-${lastDayStr}`;

  const positiveInMonth = manpower.filter(m => {
    if (!isManpowerInMonth(m, yStr, mStr)) return false;
    const amt = Number(m.amount);
    return Number.isFinite(amt) && amt > 0;
  });

  if (positiveInMonth.length === 0) return null;

  // Primary: Payroll or Full Cash, positive amount, covering the full month
  const primaryAmounts = positiveInMonth
    .filter(m => {
      if (m.type !== ManpowerType.PAYROLL && m.type !== ManpowerType.FULL_CASH) return false;
      return (
        normalizeEthiopianDateString(m.startDate) === fullMonthStart &&
        normalizeEthiopianDateString(m.endDate) === fullMonthEnd
      );
    })
    .map(m => Number(m.amount));

  const primaryMode = getModeAmount(primaryAmounts);
  if (primaryMode !== null) {
    return primaryMode / 30;
  }

  // Fallback 1: mode among all positive-amount records of that month
  const fallbackAmounts = positiveInMonth.map(m => Number(m.amount));
  const fallbackMode = getModeAmount(fallbackAmounts);
  if (fallbackMode !== null) {
    return fallbackMode / 30;
  }

  return null;
};

export const getDailyRate = (
  data: AppData,
  year: string | number,
  month: string | number
): DailyRateResult => {
  const yearNum = parseInt(String(year), 10);
  const monthNum = parseInt(String(month), 10);
  if (!Number.isFinite(yearNum) || !Number.isFinite(monthNum) || monthNum < 1 || monthNum > 13) {
    return { rate: null, rateKnown: false };
  }

  const allManpower = data.manpower || [];
  const exactRate = getDailyRateForExactMonth(allManpower, yearNum, monthNum);
  if (exactRate !== null) {
    return { rate: exactRate, rateKnown: true };
  }

  // Fallback 2: nearest earlier month that has positive manpower data
  const targetYM = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}`;
  const earlierYMs = new Set<string>();
  for (const m of allManpower) {
    const ym = getEthiopianYearMonth(m.startDate) || getEthiopianYearMonth(m.endDate);
    if (ym && ym < targetYM) {
      earlierYMs.add(ym);
    }
  }

  const sortedEarlierYMs = Array.from(earlierYMs).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  for (const ym of sortedEarlierYMs) {
    const [ey, em] = ym.split('-');
    const prevRate = getDailyRateForExactMonth(
      allManpower,
      parseInt(ey, 10),
      parseInt(em, 10)
    );
    if (prevRate !== null) {
      return { rate: prevRate, rateKnown: true };
    }
  }

  return { rate: null, rateKnown: false };
};

export const getCreditDays = (
  m: Manpower,
  today: string = getCurrentEthiopianDate()
): number => {
  const startNum = ethiopianDateToDayNumber(m.startDate);
  const endNum = ethiopianDateToDayNumber(m.endDate);
  const todayNum = ethiopianDateToDayNumber(today);
  if (startNum === null || endNum === null || todayNum === null) return 0;
  if (endNum < startNum) return 0;

  const effectiveEnd = Math.min(todayNum, endNum);
  if (effectiveEnd < startNum) return 0;
  return effectiveEnd - startNum + 1;
};

export const getCreditAmount = (
  m: Manpower,
  rate: number | null,
  today: string = getCurrentEthiopianDate()
): number | null => {
  if (isCreditCancelled(m)) return 0;
  if (rate === null || !Number.isFinite(rate) || rate <= 0) return null;
  const days = getCreditDays(m, today);
  return Math.round(rate * days);
};

export const summarizeCredit = (
  data: AppData,
  year: string | number,
  month: string | number,
  today: string = getCurrentEthiopianDate()
): CreditSummary => {
  const yearNum = parseInt(String(year), 10);
  const monthNum = parseInt(String(month), 10);
  const yStr = String(Number.isFinite(yearNum) ? yearNum : 0).padStart(4, '0');
  const mStr = String(Number.isFinite(monthNum) ? monthNum : 0).padStart(2, '0');
  const targetYM = `${yStr}-${mStr}`;

  const allManpower = data.manpower || [];
  const { rate, rateKnown } = getDailyRate(data, yStr, mStr);

  const people = allManpower.filter(
    m => isManpowerInMonth(m, yStr, mStr) && isCreditEater(m) && !isCreditCancelled(m)
  );
  const peopleSet = new Set(people);

  const thisMonthAmount = rateKnown
    ? people.reduce((sum, m) => sum + (getCreditAmount(m, rate, today) ?? 0), 0)
    : null;

  const earlierPeople = allManpower.filter(m => {
    if (peopleSet.has(m)) return false;
    if (!isCreditEater(m) || isCreditCancelled(m)) return false;
    if (isManpowerInMonth(m, yStr, mStr)) return false;
    const ym = getEthiopianYearMonth(m.startDate) || getEthiopianYearMonth(m.endDate);
    return Boolean(ym && ym < targetYM);
  });

  const earlierRateCache = new Map<string, DailyRateResult>();
  let earlierMonthsAmount = 0;
  let earlierUnknownCount = 0;

  for (const m of earlierPeople) {
    const ym = getEthiopianYearMonth(m.startDate) || getEthiopianYearMonth(m.endDate);
    let monthRate = earlierRateCache.get(ym);
    if (!monthRate) {
      const [ey, em] = ym.split('-');
      monthRate = getDailyRate(data, ey, em);
      earlierRateCache.set(ym, monthRate);
    }
    if (!monthRate.rateKnown || monthRate.rate === null) {
      earlierUnknownCount += 1;
      continue;
    }
    earlierMonthsAmount += getCreditAmount(m, monthRate.rate, today) ?? 0;
  }

  return {
    people,
    thisMonthAmount,
    earlierMonthsAmount,
    earlierPeople,
    rate,
    rateKnown,
    earlierRateKnown: earlierUnknownCount === 0,
    earlierUnknownCount
  };
};

export const canStartCredit = (
  person: Manpower | null | undefined,
  todayEthiopian: string,
  refunds: Refund[] = [],
  manpowerList: Manpower[] = [],
  isReadOnly: boolean = false
): boolean => {
  if (!person || isReadOnly) return false;
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('arms_readonly_mode') === 'true') {
      return false;
    }
  } catch {
    // ignore storage errors in non-browser contexts
  }

  // Always evaluate against the SAVED record in manpowerList (never unsaved form edits)
  const saved = (manpowerList || []).find((m) => String(m.id) === String(person.id));
  if (!saved) return false;

  const amt = Number(saved.amount);
  if (!Number.isFinite(amt) || amt <= 0) return false;

  const normEnd = normalizeEthiopianDateString(saved.endDate);
  const normToday = normalizeEthiopianDateString(todayEthiopian);
  if (!normEnd || !normToday) return false;
  if (!(normEnd < normToday)) return false;

  const hasOpenRefund = (refunds || []).some((r) => {
    if (!isRefundForManpower(r, saved)) return false;
    const normReturn = normalizeEthiopianDateString(r.returnDate) || (r.returnDate ? r.returnDate.trim() : '');
    return !normReturn;
  });
  if (hasOpenRefund) return false;

  const savedYM = getEthiopianYearMonth(saved.endDate) || getEthiopianYearMonth(saved.startDate);
  const savedFirst = (saved.firstName || '').trim().toLowerCase();
  const savedLast = (saved.lastName || '').trim().toLowerCase();
  if (savedYM && (savedFirst || savedLast)) {
    const hasFollowingCredit = (manpowerList || []).some((m) => {
      if (String(m.id) === String(saved.id)) return false;
      if (!isCreditEater(m)) return false;
      const mFirst = (m.firstName || '').trim().toLowerCase();
      const mLast = (m.lastName || '').trim().toLowerCase();
      if (mFirst !== savedFirst || mLast !== savedLast) return false;
      const mYM = getEthiopianYearMonth(m.startDate) || getEthiopianYearMonth(m.endDate);
      if (!mYM || mYM !== savedYM) return false;
      const mStart = normalizeEthiopianDateString(m.startDate);
      return Boolean(mStart && mStart > normEnd);
    });
    if (hasFollowingCredit) return false;
  }

  return true;
};

