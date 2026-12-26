import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import EthiopianDatePicker from './EthiopianDatePicker';
import CustomSelect from './CustomSelect';
import { formatRankDisplay } from './GroupedRankSelect';
import { AppData, Manpower } from '../types';
import {
  findSamePersonOverlap,
  getEthiopianYearMonth,
  normalizeEthiopianDateString,
  validateManpowerDateRange
} from '../services/db';
import {
  getCreditAmount,
  getCreditDays,
  getCreditPeriod,
  getDailyRate,
  hasCreditPortion,
  isCreditCancelled
} from '../services/creditEaters';
import {
  ETHIOPIAN_MONTHS,
  ETHIOPIAN_MONTHS_AMHARIC,
  addDaysToEthiopianDate,
  formatEthiopianDate,
  getCurrentEthiopianDate,
  getDaysInEthiopianMonth
} from '../services/ethiopianDate';
import { useLanguage } from '../contexts/LanguageContext';

export interface ContinueCreditPayload {
  source: Manpower;
  startDate: string;
  endDate: string;
}

export interface ContinueCreditPreview {
  days: number;
  rate: number | null;
  rateKnown: boolean;
  amount: number | null;
}

interface ContinueOnCreditDialogProps {
  isOpen: boolean;
  source: Manpower | null;
  data: AppData | null;
  onClose: () => void;
  onConfirm: (payload: ContinueCreditPayload) => void;
}

export interface StartCreditSectionProps {
  source: Manpower;
  data: AppData;
  todayEthiopian?: string;
  onStartCredit: (payload: ContinueCreditPayload) => void;
  onClearCreditDates?: (source: Manpower) => void;
}

const formatRate = (rate: number): string =>
  Number.isInteger(rate) ? String(rate) : rate.toFixed(2);

export const validateContinueCreditDates = (
  source: Manpower | null,
  startDate: string,
  endDate: string,
  manpowerList: Manpower[],
  t: (key: string) => string
): string => {
  if (!source) return '';
  if (!startDate || !startDate.trim()) {
    return t('de_startCreditStartRequiredError');
  }
  const sourceYM = getEthiopianYearMonth(source.endDate) || getEthiopianYearMonth(source.startDate);
  const normSourceEnd = normalizeEthiopianDateString(source.endDate);
  const normStart = normalizeEthiopianDateString(startDate);
  const normEnd = normalizeEthiopianDateString(endDate);

  if (!normSourceEnd || !normStart || !normEnd) {
    return t('de_continueCreditInvalidRangeError');
  }

  const rangeErr = validateManpowerDateRange(normStart, normEnd);
  if (rangeErr === 'cross_month') {
    return t('de_continueCreditSameMonthError');
  }
  if (rangeErr !== null) {
    return t('de_continueCreditInvalidRangeError');
  }

  if (sourceYM && (normStart.slice(0, 7) !== sourceYM || normEnd.slice(0, 7) !== sourceYM)) {
    return t('de_continueCreditSameMonthError');
  }

  if (normStart <= normSourceEnd) {
    return t('de_continueCreditStartAfterSourceError');
  }

  const overlap = findSamePersonOverlap(
    manpowerList || [],
    source.id,
    source.firstName,
    source.lastName,
    normStart,
    normEnd
  );
  if (overlap) {
    return t('de_continueCreditOverlapError');
  }

  return '';
};

export const computeContinueCreditPreview = (
  source: Manpower | null,
  data: AppData | null,
  startDate: string,
  endDate: string,
  todayEthiopian?: string
): ContinueCreditPreview => {
  const sourceYM = source ? getEthiopianYearMonth(source.endDate) || getEthiopianYearMonth(source.startDate) : null;
  if (!source || !data || !sourceYM || !startDate || !endDate) {
    return { days: 0, rate: null, rateKnown: false, amount: null };
  }
  const [yStr, mStr] = sourceYM.split('-');
  const rateInfo = getDailyRate(data, yStr, mStr);
  const tempMember: Manpower = {
    ...source,
    id: '__preview__',
    amount: 0,
    startDate,
    endDate,
    creditStartDate: undefined,
    creditEndDate: undefined,
    creditCancelledAt: undefined,
    creditCancelNote: undefined
  };
  const today = todayEthiopian || getCurrentEthiopianDate();
  const days = getCreditDays(tempMember, today);
  const amount = getCreditAmount(tempMember, rateInfo.rate, today);
  return {
    days,
    rate: rateInfo.rate,
    rateKnown: rateInfo.rateKnown,
    amount
  };
};

export const StartCreditSection: React.FC<StartCreditSectionProps> = ({
  source,
  data,
  todayEthiopian,
  onStartCredit,
  onClearCreditDates
}) => {
  const { t, language } = useLanguage();

  const existingPortion = useMemo(
    () => (hasCreditPortion(source) ? getCreditPeriod(source) : null),
    [source]
  );

  const sourceYM = useMemo(
    () => getEthiopianYearMonth(source.endDate) || getEthiopianYearMonth(source.startDate),
    [source.endDate, source.startDate]
  );

  const monthMeta = useMemo(() => {
    if (!sourceYM) return null;
    const [yStr, mStr] = sourceYM.split('-');
    const yearNum = parseInt(yStr, 10);
    const monthNum = parseInt(mStr, 10);
    if (!Number.isFinite(yearNum) || !Number.isFinite(monthNum) || monthNum < 1 || monthNum > 13) {
      return null;
    }
    const lastDayNum = getDaysInEthiopianMonth(yearNum, monthNum);
    const monthLastDate = `${yStr}-${mStr}-${String(lastDayNum).padStart(2, '0')}`;
    const monthName = language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[monthNum - 1] : ETHIOPIAN_MONTHS[monthNum - 1];
    return { yStr, mStr, yearNum, monthNum, lastDayNum, monthLastDate, monthName };
  }, [sourceYM, language]);

  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [startDate, setStartDate] = useState(() => existingPortion?.start || '');
  const [endDate, setEndDate] = useState(() => existingPortion?.end || monthMeta?.monthLastDate || '');

  useEffect(() => {
    setIsEditingExisting(false);
    setStartDate(existingPortion?.start || '');
    setEndDate(existingPortion?.end || monthMeta?.monthLastDate || '');
  }, [source.id, existingPortion?.start, existingPortion?.end, monthMeta?.monthLastDate]);

  const dayOptions = useMemo(() => {
    if (!monthMeta) return [];
    const opts: { value: string; label: string }[] = [];
    for (let d = 1; d <= monthMeta.lastDayNum; d++) {
      const dStr = String(d).padStart(2, '0');
      opts.push({
        value: `${monthMeta.yStr}-${monthMeta.mStr}-${dStr}`,
        label: `${dStr} ${monthMeta.monthName} ${monthMeta.yStr}`
      });
    }
    return opts;
  }, [monthMeta]);

  const validationError = useMemo(
    () => validateContinueCreditDates(source, startDate, endDate, data.manpower || [], t),
    [source, startDate, endDate, data.manpower, t]
  );

  const preview = useMemo(
    () => computeContinueCreditPreview(source, data, startDate, endDate, todayEthiopian),
    [source, data, startDate, endDate, todayEthiopian]
  );

  const existingSummary = useMemo(() => {
    if (!existingPortion) return null;
    const prev = computeContinueCreditPreview(
      source,
      data,
      existingPortion.start,
      existingPortion.end,
      todayEthiopian
    );
    return {
      ...prev,
      cancelled: isCreditCancelled(source),
      start: existingPortion.start,
      end: existingPortion.end
    };
  }, [existingPortion, source, data, todayEthiopian]);

  const canSubmit = validationError === '';
  const hasStartDate = Boolean(startDate && startDate.trim());
  const paidStartLabel = source.startDate ? formatEthiopianDate(source.startDate, language) : '—';
  const paidEndLabel = source.endDate ? formatEthiopianDate(source.endDate, language) : '—';
  const paidAmountLabel = Number(source.amount || 0).toLocaleString();

  if (existingSummary && !isEditingExisting) {
    return (
      <section
        data-testid="existing-credit-section"
        className="mt-4 pt-4 border-t border-amber-500/40 bg-amber-950/20 border rounded-xl p-3 sm:p-4 space-y-3 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-amber-900/50 text-amber-300 border border-amber-500/40 text-xs font-semibold leading-snug">
              {existingSummary.cancelled ? t('ce_badgeCreditCancelled') : t('ce_badgeCredit')}
            </span>
            <h4 className="text-sm font-bold text-amber-200 leading-snug break-words">
              {t('de_startCreditBtn')}
            </h4>
          </div>
        </div>

        <div className="text-xs text-amber-100 leading-relaxed break-words">
          {!existingSummary.cancelled && existingSummary.rateKnown && existingSummary.rate !== null && existingSummary.amount !== null
            ? t('de_creditPortionLine')
                .replace('{start}', existingSummary.start)
                .replace('{end}', existingSummary.end)
                .replace('{days}', String(existingSummary.days))
                .replace('{rate}', formatRate(existingSummary.rate))
                .replace('{amount}', existingSummary.amount.toLocaleString())
            : t('de_creditPortionLineUnknown')
                .replace('{start}', existingSummary.start)
                .replace('{end}', existingSummary.end)
                .replace('{days}', String(existingSummary.days))}
        </div>

        <button
          type="button"
          onClick={() => setIsEditingExisting(true)}
          className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-500/50 text-xs font-bold text-amber-200 transition leading-snug"
        >
          {t('de_editCreditDatesLink')}
        </button>
      </section>
    );
  }

  return (
    <section
      data-testid="start-credit-section"
      className="mt-4 pt-4 border-t border-amber-500/40 bg-amber-950/20 border rounded-xl p-3 sm:p-4 space-y-3 min-w-0"
    >
      <div className="space-y-1 min-w-0">
        <h4 className="text-sm font-bold text-amber-300 leading-snug break-words">
          {existingSummary ? t('de_editCreditDatesLink') : t('de_startCreditBtn')}
        </h4>
        <p className="text-xs text-gray-300 leading-snug break-words">
          {t('de_startCreditPaidPeriodLine')
            .replace('{startDate}', paidStartLabel)
            .replace('{endDate}', paidEndLabel)
            .replace('{amount}', paidAmountLabel)}
        </p>
      </div>

      <div className="space-y-1.5 min-w-0">
        <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block break-words">
          {t('de_continueCreditStartLabel')}
        </label>
        <CustomSelect
          value={startDate}
          onChange={(val) => setStartDate(String(val || ''))}
          options={dayOptions}
          placeholder={t('de_startCreditDayPlaceholder')}
          usePortal
          ariaLabel={t('de_continueCreditStartLabel')}
          className="w-full min-w-0"
        />
      </div>

      <div className="space-y-1.5 min-w-0">
        <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block break-words">
          {t('de_startCreditEndLabel')}
        </label>
        <CustomSelect
          value={endDate}
          onChange={(val) => setEndDate(String(val || ''))}
          options={dayOptions}
          placeholder={t('de_startCreditDayPlaceholder')}
          usePortal
          ariaLabel={t('de_startCreditEndLabel')}
          className="w-full min-w-0"
        />
      </div>

      {hasStartDate && validationError && (
        <div
          role="alert"
          className="flex items-start gap-2 text-xs font-semibold text-red-200 bg-red-950/50 border border-red-500/50 rounded-lg px-3 py-2 leading-snug break-words"
        >
          <AlertTriangle size={15} className="text-red-400 shrink-0 mt-0.5" />
          <span>{validationError}</span>
        </div>
      )}

      {!hasStartDate && (
        <p className="text-xs text-gray-400 leading-snug break-words">
          {t('de_startCreditStartRequiredError')}
        </p>
      )}

      {hasStartDate && (
        <div className="bg-amber-950/35 border border-amber-500/40 rounded-lg px-3 py-2.5 text-xs font-semibold text-amber-100 leading-relaxed break-words">
          {preview.rateKnown && preview.rate !== null && preview.amount !== null
            ? t('de_continueCreditPreviewLine')
                .replace('{days}', String(preview.days))
                .replace('{rate}', formatRate(preview.rate))
                .replace('{amount}', preview.amount.toLocaleString())
            : t('ce_rateUnknown')}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => {
            if (!canSubmit) return;
            onStartCredit({
              source,
              startDate: normalizeEthiopianDateString(startDate) || startDate,
              endDate: normalizeEthiopianDateString(endDate) || endDate
            });
            setIsEditingExisting(false);
          }}
          className={`flex-1 min-h-[40px] px-4 py-2 rounded-lg text-sm font-bold transition leading-snug ${
            canSubmit
              ? 'bg-gold-500 hover:bg-gold-600 text-black border border-gold-400 shadow-lg'
              : 'bg-gray-700 text-gray-400 border border-gray-600 cursor-not-allowed'
          }`}
        >
          {existingSummary ? t('saveChanges') : t('de_startCreditBtn')}
        </button>

        {existingSummary && onClearCreditDates && (
          <button
            type="button"
            onClick={() => {
              onClearCreditDates(source);
              setIsEditingExisting(false);
            }}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-transparent hover:bg-red-950/60 text-red-300 border border-red-500/70 text-xs font-bold transition leading-snug"
          >
            {t('de_clearCreditDatesBtn')}
          </button>
        )}

        {existingSummary && (
          <button
            type="button"
            onClick={() => {
              setStartDate(existingSummary.start);
              setEndDate(existingSummary.end);
              setIsEditingExisting(false);
            }}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-bold text-gray-200 transition leading-snug"
          >
            {t('cancel')}
          </button>
        )}
      </div>
    </section>
  );
};

const ContinueOnCreditDialog: React.FC<ContinueOnCreditDialogProps> = ({
  isOpen,
  source,
  data,
  onClose,
  onConfirm
}) => {
  const { t, language } = useLanguage();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    if (!isOpen || !source) return;
    const normEnd = normalizeEthiopianDateString(source.endDate);
    if (!normEnd) {
      setStartDate('');
      setEndDate('');
      return;
    }
    const [yStr, mStr] = normEnd.split('-');
    const yearNum = parseInt(yStr, 10);
    const monthNum = parseInt(mStr, 10);
    const lastDayNum = getDaysInEthiopianMonth(yearNum, monthNum);
    const monthLastDate = `${yStr}-${mStr}-${String(lastDayNum).padStart(2, '0')}`;
    const nextDay = addDaysToEthiopianDate(normEnd, 1);
    setStartDate(nextDay <= monthLastDate ? nextDay : monthLastDate);
    setEndDate(monthLastDate);
  }, [isOpen, source]);

  const validationError = useMemo(
    () => validateContinueCreditDates(source, startDate, endDate, data?.manpower || [], t),
    [source, startDate, endDate, data, t]
  );

  const preview = useMemo(
    () => computeContinueCreditPreview(source, data, startDate, endDate),
    [source, data, startDate, endDate]
  );

  if (!isOpen || !source) return null;

  const fullName = `${source.firstName || ''} ${source.lastName || ''}`.trim();
  const canConfirm = validationError === '';

  return (
    <div
      className="fixed inset-0 z-[220] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))'
      }}
    >
      <div className="bg-slate-900 border border-amber-500/60 rounded-xl shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
        {/* Fixed Header */}
        <header className="shrink-0 px-4 py-3 border-b border-gray-700 bg-amber-950/25 flex items-center justify-between gap-3">
          <h3 className="text-base sm:text-lg font-bold text-amber-300 leading-snug break-words min-w-0">
            {t('de_continueCreditConfirm')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg text-gray-300 hover:text-white hover:bg-white/10 transition"
          >
            <X size={20} />
          </button>
        </header>

        {/* Scrolling Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar">
          {/* Source Summary */}
          <div className="bg-military-800 border border-gray-700 rounded-xl p-3 space-y-1.5 text-sm">
            <div className="font-bold text-white break-words">{fullName}</div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-300">
              {source.rank && (
                <span>
                  <strong className="text-gray-400">{t('rank')}:</strong> {formatRankDisplay(source.rank, language)}
                </span>
              )}
              <span>
                <strong className="text-gray-400">{t('type')}:</strong> {t(source.type)}
              </span>
            </div>
            <div className="text-xs text-gray-300 pt-0.5 break-words">
              <strong className="text-gray-400">{t('de_continueCreditExistingPeriod')}:</strong>{' '}
              <span className="font-mono text-white">
                {source.startDate ? formatEthiopianDate(source.startDate, language) : '—'} –{' '}
                {source.endDate ? formatEthiopianDate(source.endDate, language) : '—'}
              </span>
            </div>
          </div>

          {/* Start Date */}
          <div className="bg-black/25 border border-gray-700 rounded-xl p-3 space-y-2">
            <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block">
              {t('de_continueCreditStartLabel')}
            </label>
            <EthiopianDatePicker value={startDate} onChange={setStartDate} />
          </div>

          {/* End Date */}
          <div className="bg-black/25 border border-gray-700 rounded-xl p-3 space-y-2">
            <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block">
              {t('de_continueCreditEndLabel')}
            </label>
            <EthiopianDatePicker value={endDate} onChange={setEndDate} />
          </div>

          {/* Validation Error */}
          {validationError && (
            <div className="flex items-start gap-2 text-xs font-semibold text-red-200 bg-red-950/50 border border-red-500/50 rounded-lg px-3 py-2 leading-snug break-words">
              <AlertTriangle size={15} className="text-red-400 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Live Credit Preview */}
          <div className="bg-amber-950/35 border border-amber-500/40 rounded-lg px-3 py-2.5 text-xs font-semibold text-amber-100 leading-relaxed break-words">
            {preview.rateKnown && preview.rate !== null && preview.amount !== null
              ? t('de_continueCreditPreviewLine')
                  .replace('{days}', String(preview.days))
                  .replace('{rate}', formatRate(preview.rate))
                  .replace('{amount}', preview.amount.toLocaleString())
              : t('ce_rateUnknown')}
          </div>
        </div>

        {/* Fixed Footer */}
        <footer className="shrink-0 px-4 py-3 border-t border-gray-700 bg-black/25 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs sm:text-sm font-bold text-gray-200 transition whitespace-nowrap"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => {
              if (!canConfirm) return;
              onConfirm({
                source,
                startDate: normalizeEthiopianDateString(startDate) || startDate,
                endDate: normalizeEthiopianDateString(endDate) || endDate
              });
            }}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap ${
              canConfirm
                ? 'bg-gold-500 hover:bg-gold-600 text-black border border-gold-400 shadow-lg'
                : 'bg-gray-700 text-gray-400 border border-gray-600 cursor-not-allowed'
            }`}
          >
            {t('de_continueCreditConfirm')}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default ContinueOnCreditDialog;

