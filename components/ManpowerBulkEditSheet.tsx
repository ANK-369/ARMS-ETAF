import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import CustomSelect from './CustomSelect';
import { formatRankDisplay } from './GroupedRankSelect';
import { Manpower, Refund } from '../types';
import { getDaysInEthiopianMonth } from '../services/ethiopianDate';
import {
  findSamePersonOverlap,
  getEthiopianYearMonth,
  isRefundForManpower,
  normalizeEthiopianDateString,
  validateManpowerDateRange
} from '../services/db';
import { canStartCredit, hasCreditPortion } from '../services/creditEaters';
import { useLanguage } from '../contexts/LanguageContext';

export type BulkEndDateMode = 'none' | 'set_day' | 'extend_days';
export type BulkAmountMode = 'none' | 'set' | 'add';

export interface BulkEndDateRule {
  mode: BulkEndDateMode;
  value: string;
}

export interface BulkAmountRule {
  mode: BulkAmountMode;
  value: string;
}

export interface BulkPreviewRow {
  record: Manpower;
  oldEndDate: string;
  newEndDate: string;
  oldAmount: number;
  newAmount: number;
  oldCreditCancelledAt?: string;
  oldCreditCancelNote?: string;
  fieldsToApply: Partial<Manpower>;
  restoreFields: Partial<Manpower>;
  snapshot: {
    endDate: string;
    amount: number | undefined;
    creditCancelledAt?: string;
    creditCancelNote?: string;
  };
  isValid: boolean;
  hasChange: boolean;
  errorKey?: string;
}

export interface BulkApplyPayload {
  rows: BulkPreviewRow[];
  oldTotal: number;
  newTotal: number;
  diff: number;
}

export interface BulkStartCreditRow {
  record: Manpower;
  baseEligible: boolean;
  validForDates: boolean;
  creditStartDate: string;
  creditEndDate: string;
  reasonKey?: string;
}

export interface BulkStartCreditApplyItem {
  id: string;
  creditStartDate: string;
  creditEndDate: string;
}

export interface BulkStartCreditApplyPayload {
  items: BulkStartCreditApplyItem[];
}

const parseIntegerStrict = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  return Number.isSafeInteger(num) ? num : null;
};

const parseNumberStrict = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
};

const parseEthiopianDateParts = (dateStr?: string): { year: number; month: number; day: number } | null => {
  const normalized = normalizeEthiopianDateString(dateStr);
  if (!normalized) return null;
  const parts = normalized.split('-');
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 13 || day < 1) return null;
  return { year, month, day };
};

const formatDateYMD = (year: number, month: number, day: number): string =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export const isBulkRuleConfigured = (
  endDateRule: BulkEndDateRule,
  amountRule: BulkAmountRule
): boolean => {
  const endActive = endDateRule.mode !== 'none';
  const amountActive = amountRule.mode !== 'none';
  if (!endActive && !amountActive) return false;

  if (endActive) {
    const val = parseIntegerStrict(endDateRule.value);
    if (val === null) return false;
    if (endDateRule.mode === 'set_day' && val < 1) return false;
    if (endDateRule.mode === 'extend_days' && val < 0) return false;
  }

  if (amountActive) {
    const val = parseNumberStrict(amountRule.value);
    if (val === null) return false;
    if (amountRule.mode === 'set' && val <= 0) return false;
  }

  return true;
};

export const computeManpowerBulkPreview = (
  records: Manpower[],
  endDateRule: BulkEndDateRule,
  amountRule: BulkAmountRule
): BulkPreviewRow[] => {
  return records.map((record) => {
    const oldEndDate = normalizeEthiopianDateString(record.endDate) || record.endDate || '';
    const oldAmountRaw = record.amount;
    const oldAmount = Number.isFinite(Number(oldAmountRaw)) ? Number(oldAmountRaw) : 0;
    const oldCreditCancelledAt = record.creditCancelledAt;
    const oldCreditCancelNote = record.creditCancelNote;

    let newEndDate = oldEndDate;
    let newAmount = oldAmount;
    let errorKey: string | undefined;

    const fieldsToApply: Partial<Manpower> = {};
    const restoreFields: Partial<Manpower> = {};

    // 1. Validate / compute End Date (startDate is never changed)
    if (endDateRule.mode !== 'none') {
      const parsedEnd = parseEthiopianDateParts(oldEndDate);
      const startYM = getEthiopianYearMonth(record.startDate);
      const targetYear = parsedEnd?.year ?? (startYM ? parseInt(startYM.split('-')[0], 10) : NaN);
      const targetMonth = parsedEnd?.month ?? (startYM ? parseInt(startYM.split('-')[1], 10) : NaN);

      if (!Number.isInteger(targetYear) || !Number.isInteger(targetMonth) || targetMonth < 1 || targetMonth > 13) {
        errorKey = 'de_bulkInvalidDate';
      } else {
        const maxDays = getDaysInEthiopianMonth(targetYear, targetMonth);

        if (endDateRule.mode === 'set_day') {
          const desiredDay = parseIntegerStrict(endDateRule.value);
          if (desiredDay === null || desiredDay < 1) {
            errorKey = 'de_bulkDayInvalid';
          } else if (desiredDay > maxDays) {
            errorKey = 'de_bulkExceedsMonthEnd';
          } else {
            newEndDate = formatDateYMD(targetYear, targetMonth, desiredDay);
          }
        } else if (endDateRule.mode === 'extend_days') {
          const deltaDays = parseIntegerStrict(endDateRule.value);
          if (deltaDays === null || deltaDays < 0) {
            errorKey = 'de_bulkDaysInvalid';
          } else if (!parsedEnd) {
            errorKey = 'de_bulkInvalidDate';
          } else if (parsedEnd.day + deltaDays > maxDays) {
            errorKey = 'de_bulkExceedsMonthEnd';
          } else {
            newEndDate = formatDateYMD(parsedEnd.year, parsedEnd.month, parsedEnd.day + deltaDays);
          }
        }

        if (!errorKey) {
          const dateErr = validateManpowerDateRange(record.startDate, newEndDate);
          if (dateErr === 'cross_month') errorKey = 'de_bulkCrossMonth';
          else if (dateErr === 'end_before_start') errorKey = 'de_bulkEndBeforeStart';
          else if (dateErr === 'invalid') errorKey = 'de_bulkInvalidDate';
        }

        if (!errorKey && newEndDate !== oldEndDate) {
          fieldsToApply.endDate = newEndDate;
          restoreFields.endDate = record.endDate;
        }
      }
    }

    // 2. Validate / compute Amount
    if (!errorKey && amountRule.mode !== 'none') {
      const val = parseNumberStrict(amountRule.value);
      if (val === null) {
        errorKey = 'de_bulkAmountInvalid';
      } else {
        const candidate = amountRule.mode === 'set' ? val : oldAmount + val;
        if (!Number.isFinite(candidate) || candidate <= 0) {
          errorKey = 'de_bulkAmountInvalid';
        } else {
          newAmount = candidate;
          if (newAmount !== oldAmount || record.amount === undefined) {
            fieldsToApply.amount = newAmount;
            restoreFields.amount = oldAmountRaw;
          }
          // Same rule as Confirm Payment: clearing creditCancelledAt/creditCancelNote when setting amount > 0
          if (record.creditCancelledAt && String(record.creditCancelledAt).trim() !== '') {
            fieldsToApply.creditCancelledAt = '';
            fieldsToApply.creditCancelNote = '';
            restoreFields.creditCancelledAt = oldCreditCancelledAt;
            restoreFields.creditCancelNote = oldCreditCancelNote;
          } else if (record.creditCancelNote && String(record.creditCancelNote).trim() !== '') {
            fieldsToApply.creditCancelNote = '';
            restoreFields.creditCancelNote = oldCreditCancelNote;
          }
        }
      }
    }

    const isValid = !errorKey;
    const hasChange = Object.keys(fieldsToApply).length > 0;

    return {
      record,
      oldEndDate,
      newEndDate,
      oldAmount,
      newAmount,
      oldCreditCancelledAt,
      oldCreditCancelNote,
      fieldsToApply,
      restoreFields,
      snapshot: {
        endDate: record.endDate || '',
        amount: oldAmountRaw,
        creditCancelledAt: oldCreditCancelledAt,
        creditCancelNote: oldCreditCancelNote
      },
      isValid,
      hasChange,
      errorKey
    };
  });
};

export const getBulkSelectionTotals = (rows: BulkPreviewRow[]): { oldTotal: number; newTotal: number; diff: number } => {
  let oldTotal = 0;
  let newTotal = 0;
  for (let i = 0; i < rows.length; i++) {
    oldTotal += rows[i].oldAmount;
    newTotal += rows[i].newAmount;
  }
  return { oldTotal, newTotal, diff: newTotal - oldTotal };
};

export const formatSignedBirrDiff = (diff: number): string => {
  const formatted = Math.abs(diff).toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (diff > 0) return `+${formatted}`;
  if (diff < 0) return `−${formatted}`;
  return '0';
};

export const evaluateBulkStartCreditRows = (
  records: Manpower[],
  allManpower: Manpower[],
  refunds: Refund[],
  todayEthiopian: string,
  commonStartDay: string,
  commonEndDay: string,
  rowStartDayOverrides: Record<string, string> = {},
  isReadOnly: boolean = false
): BulkStartCreditRow[] => {
  const normToday = normalizeEthiopianDateString(todayEthiopian);
  return records.map((record) => {
    const amt = Number(record.amount);
    const ym = getEthiopianYearMonth(record.endDate) || getEthiopianYearMonth(record.startDate);
    const [yStr, mStr] = ym ? ym.split('-') : ['', ''];
    const yNum = parseInt(yStr, 10);
    const mNum = parseInt(mStr, 10);
    const maxDays =
      Number.isFinite(yNum) && Number.isFinite(mNum) && mNum >= 1 && mNum <= 13
        ? getDaysInEthiopianMonth(yNum, mNum)
        : 30;

    // Determine base eligibility reason (regardless of chosen start day)
    let baseReasonKey: string | undefined;
    if (!Number.isFinite(amt) || amt <= 0) {
      baseReasonKey = 'de_bulkCreditReasonNotPaid';
    } else if (hasCreditPortion(record)) {
      baseReasonKey = 'de_bulkCreditReasonHasCreditPortion';
    } else {
      const normEnd = normalizeEthiopianDateString(record.endDate);
      if (!normEnd || !normToday || !(normEnd < normToday)) {
        baseReasonKey = 'de_bulkCreditReasonNotEnded';
      } else {
        const hasOpenRefund = (refunds || []).some((r) => {
          if (!isRefundForManpower(r, record)) return false;
          const normReturn = normalizeEthiopianDateString(r.returnDate) || (r.returnDate ? r.returnDate.trim() : '');
          return !normReturn;
        });
        if (hasOpenRefund) {
          baseReasonKey = 'de_bulkCreditReasonOpenRefund';
        }
      }
    }

    const baseEligible = !baseReasonKey && canStartCredit(record, todayEthiopian, refunds, allManpower, isReadOnly);
    if (!baseEligible) {
      return {
        record,
        baseEligible: false,
        validForDates: false,
        creditStartDate: '',
        creditEndDate: '',
        reasonKey: baseReasonKey || 'de_bulkCreditReasonNotEnded'
      };
    }

    const overrideRaw = rowStartDayOverrides[record.id];
    const startDayStr = overrideRaw !== undefined && overrideRaw.trim() !== '' ? overrideRaw : commonStartDay;
    const endDayStr = commonEndDay.trim() !== '' ? commonEndDay : String(maxDays);

    const startDayNum = parseIntegerStrict(startDayStr);
    const endDayNum = parseIntegerStrict(endDayStr);

    if (startDayNum === null) {
      return {
        record,
        baseEligible: true,
        validForDates: false,
        creditStartDate: '',
        creditEndDate: '',
        reasonKey: 'de_bulkCreditReasonStartRequired'
      };
    }

    if (endDayNum === null || startDayNum < 1 || endDayNum < 1 || startDayNum > maxDays || endDayNum > maxDays) {
      return {
        record,
        baseEligible: true,
        validForDates: false,
        creditStartDate: '',
        creditEndDate: '',
        reasonKey: 'de_bulkExceedsMonthEnd'
      };
    }

    const creditStartDate = formatDateYMD(yNum, mNum, startDayNum);
    const creditEndDate = formatDateYMD(yNum, mNum, endDayNum);

    const rangeErr = validateManpowerDateRange(creditStartDate, creditEndDate);
    if (rangeErr === 'end_before_start') {
      return {
        record,
        baseEligible: true,
        validForDates: false,
        creditStartDate,
        creditEndDate,
        reasonKey: 'de_bulkEndBeforeStart'
      };
    }
    if (rangeErr !== null) {
      return {
        record,
        baseEligible: true,
        validForDates: false,
        creditStartDate,
        creditEndDate,
        reasonKey: 'de_bulkInvalidDate'
      };
    }

    const normPaidEnd = normalizeEthiopianDateString(record.endDate) || '';
    if (!(creditStartDate > normPaidEnd)) {
      return {
        record,
        baseEligible: true,
        validForDates: false,
        creditStartDate,
        creditEndDate,
        reasonKey: 'de_bulkCreditReasonStartNotAfterEnd'
      };
    }

    const overlap = findSamePersonOverlap(
      allManpower || [],
      record.id,
      record.firstName,
      record.lastName,
      creditStartDate,
      creditEndDate
    );
    if (overlap) {
      return {
        record,
        baseEligible: true,
        validForDates: false,
        creditStartDate,
        creditEndDate,
        reasonKey: 'de_bulkCreditReasonOverlap'
      };
    }

    return {
      record,
      baseEligible: true,
      validForDates: true,
      creditStartDate,
      creditEndDate
    };
  });
};

interface ManpowerBulkEditSheetProps {
  isOpen: boolean;
  records: Manpower[];
  allManpower?: Manpower[];
  refunds?: Refund[];
  todayEthiopian?: string;
  isReadOnly?: boolean;
  onClose: () => void;
  onRequestApply: (payload: BulkApplyPayload) => void;
  onRequestStartCreditApply?: (payload: BulkStartCreditApplyPayload) => void;
}

const ManpowerBulkEditSheet: React.FC<ManpowerBulkEditSheetProps> = ({
  isOpen,
  records,
  allManpower = [],
  refunds = [],
  todayEthiopian = '',
  isReadOnly = false,
  onClose,
  onRequestApply,
  onRequestStartCreditApply
}) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'edit' | 'start_credit'>('edit');
  const [endDateRule, setEndDateRule] = useState<BulkEndDateRule>({ mode: 'none', value: '' });
  const [amountRule, setAmountRule] = useState<BulkAmountRule>({ mode: 'none', value: '' });
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());

  // Start credit segment state (NOBODY selected by default; start day empty/required)
  const [commonStartDay, setCommonStartDay] = useState('');
  const [commonEndDay, setCommonEndDay] = useState('');
  const [rowStartOverrides, setRowStartOverrides] = useState<Record<string, string>>({});
  const [selectedCreditIds, setSelectedCreditIds] = useState<Set<string>>(() => new Set());

  const defaultMonthMaxDay = useMemo(() => {
    for (let i = 0; i < records.length; i++) {
      const ym = getEthiopianYearMonth(records[i].endDate) || getEthiopianYearMonth(records[i].startDate);
      if (ym) {
        const [y, m] = ym.split('-');
        const yNum = parseInt(y, 10);
        const mNum = parseInt(m, 10);
        if (Number.isFinite(yNum) && Number.isFinite(mNum) && mNum >= 1 && mNum <= 13) {
          return getDaysInEthiopianMonth(yNum, mNum);
        }
      }
    }
    return 30;
  }, [records]);

  const hasAnyStartCreditEligible = useMemo(
    () =>
      Boolean(
        onRequestStartCreditApply &&
          todayEthiopian &&
          records.some((r) => canStartCredit(r, todayEthiopian, refunds, allManpower, isReadOnly))
      ),
    [records, allManpower, refunds, todayEthiopian, isReadOnly, onRequestStartCreditApply]
  );

  useEffect(() => {
    if (isOpen) {
      setActiveTab('edit');
      setEndDateRule({ mode: 'none', value: '' });
      setAmountRule({ mode: 'none', value: '' });
      setExcludedIds(new Set());
      setCommonStartDay('');
      setCommonEndDay(String(defaultMonthMaxDay));
      setRowStartOverrides({});
      setSelectedCreditIds(new Set());
    }
  }, [isOpen, defaultMonthMaxDay]);

  useEffect(() => {
    if (activeTab === 'start_credit' && !hasAnyStartCreditEligible) {
      setActiveTab('edit');
    }
  }, [activeTab, hasAnyStartCreditEligible]);

  const previewRows = useMemo(
    () => computeManpowerBulkPreview(records, endDateRule, amountRule),
    [records, endDateRule, amountRule]
  );

  const selectedValidRows = useMemo(
    () => previewRows.filter((row) => row.isValid && !excludedIds.has(row.record.id)),
    [previewRows, excludedIds]
  );

  const totals = useMemo(() => getBulkSelectionTotals(selectedValidRows), [selectedValidRows]);

  const creditRows = useMemo(
    () =>
      evaluateBulkStartCreditRows(
        records,
        allManpower,
        refunds,
        todayEthiopian,
        commonStartDay,
        commonEndDay,
        rowStartOverrides,
        isReadOnly
      ),
    [records, allManpower, refunds, todayEthiopian, commonStartDay, commonEndDay, rowStartOverrides, isReadOnly]
  );

  const selectedValidCreditRows = useMemo(
    () => creditRows.filter((row) => row.validForDates && selectedCreditIds.has(row.record.id)),
    [creditRows, selectedCreditIds]
  );

  const rulesReady = isBulkRuleConfigured(endDateRule, amountRule);
  const canApply = rulesReady && selectedValidRows.length > 0;
  const canApplyCredit = selectedValidCreditRows.length > 0;

  if (!isOpen) return null;

  const endDateOptions = [
    { value: 'none', label: t('de_bulkNoChange') },
    { value: 'set_day', label: t('de_bulkSetEndDay') },
    { value: 'extend_days', label: t('de_bulkExtendEndDays') }
  ];

  const amountOptions = [
    { value: 'none', label: t('de_bulkNoChange') },
    { value: 'set', label: t('de_bulkSetAmount') },
    { value: 'add', label: t('de_bulkAddAmount') }
  ];

  const toggleRecord = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllValid = () => {
    setExcludedIds(new Set());
  };

  const selectNone = () => {
    setExcludedIds(new Set(records.map((r) => r.id)));
  };

  const formatMoney = (val: number) => val.toLocaleString('en-US', { maximumFractionDigits: 2 });

  return (
    <div
      className="fixed inset-0 z-[220] h-[100dvh] w-full bg-slate-900 flex flex-col overflow-hidden"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)'
      }}
    >
      {/* Fixed Header */}
      <header className="shrink-0 bg-military-800 border-b border-military-700 px-4 py-3 shadow-md space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-white font-bold text-base sm:text-lg leading-snug break-words">
              {t('de_bulkTitle')} ({records.length})
            </h3>
            <p className="mt-1 text-xs text-gray-300 leading-relaxed break-words whitespace-normal">
              {t('de_bulkSafetyLine')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg text-gray-300 hover:text-white hover:bg-white/10 transition"
          >
            <X size={20} />
          </button>
        </div>

        {hasAnyStartCreditEligible && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                activeTab === 'edit'
                  ? 'bg-gold-500 text-black border-gold-400'
                  : 'bg-slate-900 text-gray-300 border-gray-700 hover:border-gray-500'
              }`}
            >
              {t('de_bulkTabEdit')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('start_credit')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                activeTab === 'start_credit'
                  ? 'bg-amber-400 text-black border-amber-300'
                  : 'bg-slate-900 text-amber-300 border-amber-500/40 hover:border-amber-400'
              }`}
            >
              {t('de_startCreditBtn')}
            </button>
          </div>
        )}
      </header>

      {/* Scrolling Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 custom-scrollbar">
        {activeTab === 'edit' ? (
        <>
        {/* Field Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
            <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block">
              {t('de_bulkEndDateLabel')}
            </label>
            <CustomSelect
              value={endDateRule.mode}
              onChange={(val) => setEndDateRule({ mode: val as BulkEndDateMode, value: val === 'none' ? '' : endDateRule.value })}
              options={endDateOptions}
            />
            {endDateRule.mode !== 'none' && (
              <input
                type="number"
                inputMode="numeric"
                min={endDateRule.mode === 'set_day' ? 1 : 0}
                step={1}
                value={endDateRule.value}
                onChange={(e) => setEndDateRule((prev) => ({ ...prev, value: e.target.value }))}
                placeholder={endDateRule.mode === 'set_day' ? t('de_bulkDayPlaceholder') : t('de_bulkDaysPlaceholder')}
                className="w-full min-h-[40px] bg-black/40 border border-gray-600 focus:border-gold-500 rounded-lg px-3 py-2 text-sm text-white font-mono outline-none"
              />
            )}
          </div>

          <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
            <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block">
              {t('de_bulkAmountLabel')}
            </label>
            <CustomSelect
              value={amountRule.mode}
              onChange={(val) => setAmountRule({ mode: val as BulkAmountMode, value: val === 'none' ? '' : amountRule.value })}
              options={amountOptions}
            />
            {amountRule.mode !== 'none' && (
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={amountRule.value}
                onChange={(e) => setAmountRule((prev) => ({ ...prev, value: e.target.value }))}
                placeholder={t('de_bulkBirrPlaceholder')}
                className="w-full min-h-[40px] bg-black/40 border border-gray-600 focus:border-gold-500 rounded-lg px-3 py-2 text-sm text-white font-mono outline-none"
              />
            )}
          </div>
        </div>

        {/* Summary & Selection Controls */}
        <div className="bg-military-900/90 border border-gold-500/35 rounded-xl p-3 space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-white leading-snug">
              {t('de_bulkWillChange').replace('{m}', String(selectedValidRows.length))}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllValid}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-semibold text-gray-200 transition whitespace-nowrap"
              >
                {t('de_bulkSelectAll')}
              </button>
              <button
                type="button"
                onClick={selectNone}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-semibold text-gray-200 transition whitespace-nowrap"
              >
                {t('de_bulkSelectNone')}
              </button>
            </div>
          </div>
          <div className="text-xs sm:text-sm font-mono text-gold-300 leading-relaxed break-words whitespace-normal">
            {t('de_bulkTotalSummary')
              .replace('{old}', formatMoney(totals.oldTotal))
              .replace('{new}', formatMoney(totals.newTotal))
              .replace('{diff}', formatSignedBirrDiff(totals.diff))}
          </div>
        </div>

        {/* Preview List */}
        <div className="space-y-2 min-w-0 pb-2">
          {previewRows.map((row) => {
            const { record } = row;
            const fullName = `${record.firstName || ''} ${record.lastName || ''}`.trim() || '—';
            const rankText = record.rank ? formatRankDisplay(record.rank, record.command, t) : '';
            const isChecked = row.isValid && !excludedIds.has(record.id);
            const dateChanged = row.newEndDate !== row.oldEndDate;
            const amountChanged = row.newAmount !== row.oldAmount;

            return (
              <div
                key={record.id}
                className={`rounded-xl border p-2.5 flex items-start gap-2 min-w-0 transition ${
                  !row.isValid
                    ? 'bg-red-950/35 border-red-500/60'
                    : isChecked
                      ? 'bg-military-900 border-military-700'
                      : 'bg-slate-900/60 border-gray-800 opacity-65'
                }`}
              >
                <label className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={!row.isValid}
                    onChange={() => toggleRecord(record.id)}
                    className="w-5 h-5 accent-gold-500 cursor-pointer disabled:cursor-not-allowed"
                  />
                </label>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    <span className="text-sm font-bold text-white leading-snug break-words">{fullName}</span>
                    {rankText && rankText !== '--' && (
                      <span className="text-[11px] text-gray-300 leading-snug break-words">{rankText}</span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-blue-900/50 text-blue-200 border border-blue-500/40 text-[10px] font-bold leading-snug">
                      {t(record.type)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono leading-snug min-w-0">
                    <span className="break-words text-gray-300">
                      {row.oldEndDate || '—'}
                      {dateChanged && (
                        <>
                          <span className="mx-1 text-gray-500">→</span>
                          <span className="text-gold-300 font-bold">{row.newEndDate}</span>
                        </>
                      )}
                    </span>
                    <span className="break-words text-gray-300">
                      {formatMoney(row.oldAmount)} {t('birr')}
                      {amountChanged && (
                        <>
                          <span className="mx-1 text-gray-500">→</span>
                          <span className="text-emerald-300 font-bold">
                            {formatMoney(row.newAmount)} {t('birr')}
                          </span>
                        </>
                      )}
                    </span>
                  </div>

                  {!row.isValid && row.errorKey && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-red-300 leading-snug break-words">
                      <AlertTriangle size={14} className="shrink-0" />
                      <span>{t(row.errorKey)}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        </>
        ) : (
        <>
          {/* Start Credit Common Date Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-military-900 border border-amber-500/35 rounded-xl p-3 space-y-2 min-w-0">
              <label className="text-xs font-bold text-amber-300 uppercase tracking-wide block break-words">
                {t('de_bulkCreditCommonStartLabel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={defaultMonthMaxDay}
                step={1}
                value={commonStartDay}
                onChange={(e) => setCommonStartDay(e.target.value)}
                placeholder={t('de_startCreditDayPlaceholder')}
                className="w-full min-h-[40px] bg-black/40 border border-gray-600 focus:border-amber-400 rounded-lg px-3 py-2 text-sm text-white font-mono outline-none"
              />
            </div>

            <div className="bg-military-900 border border-amber-500/35 rounded-xl p-3 space-y-2 min-w-0">
              <label className="text-xs font-bold text-amber-300 uppercase tracking-wide block break-words">
                {t('de_bulkCreditCommonEndLabel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={defaultMonthMaxDay}
                step={1}
                value={commonEndDay}
                onChange={(e) => setCommonEndDay(e.target.value)}
                placeholder={String(defaultMonthMaxDay)}
                className="w-full min-h-[40px] bg-black/40 border border-gray-600 focus:border-amber-400 rounded-lg px-3 py-2 text-sm text-white font-mono outline-none"
              />
            </div>
          </div>

          {/* Selection Controls */}
          <div className="bg-military-900/90 border border-amber-500/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span className="text-xs font-bold text-white leading-snug">
              {selectedValidCreditRows.length} / {creditRows.length}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedCreditIds(
                    new Set(creditRows.filter((r) => r.validForDates).map((r) => r.record.id))
                  )
                }
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-semibold text-gray-200 transition whitespace-nowrap"
              >
                {t('de_bulkCreditSelectAllEligible')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedCreditIds(new Set())}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-semibold text-gray-200 transition whitespace-nowrap"
              >
                {t('de_bulkCreditClearSelection')}
              </button>
            </div>
          </div>

          {/* Rows */}
          <div className="space-y-2 min-w-0 pb-2">
            {creditRows.map((row) => {
              const { record } = row;
              const fullName = `${record.firstName || ''} ${record.lastName || ''}`.trim() || '—';
              const isChecked = row.validForDates && selectedCreditIds.has(record.id);
              const overrideVal = rowStartOverrides[record.id] ?? '';

              return (
                <div
                  key={record.id}
                  className={`rounded-xl border p-2.5 flex items-start gap-2 min-w-0 transition ${
                    !row.baseEligible
                      ? 'bg-slate-900/50 border-gray-800 opacity-55'
                      : !row.validForDates
                        ? 'bg-amber-950/20 border-amber-500/35'
                        : isChecked
                          ? 'bg-military-900 border-amber-400/70'
                          : 'bg-military-900/80 border-military-700'
                  }`}
                >
                  <label className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={!row.validForDates}
                      onChange={() => {
                        if (!row.validForDates) return;
                        setSelectedCreditIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(record.id)) next.delete(record.id);
                          else next.add(record.id);
                          return next;
                        });
                      }}
                      className="w-5 h-5 accent-amber-400 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </label>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <span className="text-sm font-bold text-white leading-snug break-words">{fullName}</span>
                      <span className="text-xs font-mono text-gray-300 whitespace-nowrap">
                        {formatMoney(Number(record.amount) || 0)} {t('birr')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-gray-300">
                      <span>{record.startDate} - {record.endDate}</span>
                      {row.validForDates && (
                        <span className="text-amber-300 font-bold">
                          → {row.creditStartDate} - {row.creditEndDate}
                        </span>
                      )}
                    </div>

                    {row.baseEligible && (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-[11px] text-gray-400 font-semibold">
                          {t('de_bulkCreditRowStartLabel')}:
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={defaultMonthMaxDay}
                          step={1}
                          value={overrideVal}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRowStartOverrides((prev) => ({ ...prev, [record.id]: val }));
                          }}
                          placeholder={commonStartDay || t('de_startCreditDayPlaceholder')}
                          className="w-24 min-h-[40px] bg-black/40 border border-gray-600 focus:border-amber-400 rounded-lg px-2 py-1 text-xs text-white font-mono outline-none"
                        />
                      </div>
                    )}

                    {row.reasonKey && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200/90 leading-snug break-words">
                        <AlertTriangle size={14} className="shrink-0 text-amber-400" />
                        <span>{t(row.reasonKey)}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
        )}
      </div>

      {/* Fixed Footer */}
      <footer className="shrink-0 bg-military-800 border-t border-military-700 px-4 py-3 flex flex-wrap items-center justify-end gap-2 shadow-[0_-4px_20px_rgba(0,0,0,0.4)]">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs sm:text-sm font-bold text-gray-200 transition whitespace-nowrap"
        >
          {t('cancel')}
        </button>
        {activeTab === 'edit' ? (
          <button
            type="button"
            disabled={!canApply}
            onClick={() =>
              onRequestApply({
                rows: selectedValidRows,
                oldTotal: totals.oldTotal,
                newTotal: totals.newTotal,
                diff: totals.diff
              })
            }
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap ${
              canApply
                ? 'bg-gold-500 hover:bg-gold-600 text-black border border-gold-400 shadow-lg'
                : 'bg-gray-700 text-gray-400 border border-gray-600 cursor-not-allowed'
            }`}
          >
            {t('de_bulkApplyBtn').replace('{m}', String(selectedValidRows.length))}
          </button>
        ) : (
          <button
            type="button"
            disabled={!canApplyCredit}
            onClick={() => {
              if (!canApplyCredit || !onRequestStartCreditApply) return;
              onRequestStartCreditApply({
                items: selectedValidCreditRows.map((r) => ({
                  id: r.record.id,
                  creditStartDate: r.creditStartDate,
                  creditEndDate: r.creditEndDate
                }))
              });
            }}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap ${
              canApplyCredit
                ? 'bg-amber-400 hover:bg-amber-300 text-black border border-amber-300 shadow-lg'
                : 'bg-gray-700 text-gray-400 border border-gray-600 cursor-not-allowed'
            }`}
          >
            {t('de_startCreditBtn')} ({selectedValidCreditRows.length})
          </button>
        )}
      </footer>
    </div>
  );
};

export default ManpowerBulkEditSheet;
