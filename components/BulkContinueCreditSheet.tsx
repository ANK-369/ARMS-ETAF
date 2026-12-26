import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { formatRankDisplay } from './GroupedRankSelect';
import { Manpower } from '../types';
import {
  BulkContinueIneligibleReason,
  evaluateBulkContinueCandidates
} from '../services/db';
import { formatEthiopianDate } from '../services/ethiopianDate';
import { useLanguage } from '../contexts/LanguageContext';

export interface BulkContinueApplyPayload {
  selectedSourceIds: string[];
  endDateMode: 'month_end' | 'custom_day';
  customEndDay: string;
}

interface BulkContinueCreditSheetProps {
  isOpen: boolean;
  filteredRecords: Manpower[];
  allManpower: Manpower[];
  hasActiveSearch: boolean;
  onClose: () => void;
  onRequestApply: (payload: BulkContinueApplyPayload, eligibleCount: number, selectedCount: number) => void;
}

const BulkContinueCreditSheet: React.FC<BulkContinueCreditSheetProps> = ({
  isOpen,
  filteredRecords,
  allManpower,
  hasActiveSearch,
  onClose,
  onRequestApply
}) => {
  const { t, language } = useLanguage();
  const [endDateMode, setEndDateMode] = useState<'month_end' | 'custom_day'>('month_end');
  const [customEndDay, setCustomEndDay] = useState('30');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const evaluated = useMemo(
    () => evaluateBulkContinueCandidates(filteredRecords, allManpower, endDateMode, customEndDay),
    [filteredRecords, allManpower, endDateMode, customEndDay]
  );

  // Initialize selection to all eligible records whenever the sheet opens or rules change
  useEffect(() => {
    if (!isOpen) return;
    const next = new Set<string>();
    for (let i = 0; i < evaluated.length; i++) {
      if (evaluated[i].eligible) {
        next.add(String(evaluated[i].source.id));
      }
    }
    setSelectedIds(next);
  }, [isOpen, endDateMode, customEndDay, filteredRecords.length]);

  useEffect(() => {
    if (isOpen) {
      setEndDateMode('month_end');
      setCustomEndDay('30');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const getReasonLabel = (reason: BulkContinueIneligibleReason): string => {
    if (reason === 'already_credit') return t('de_bulkCreditReasonAlreadyCredit');
    if (reason === 'ends_month_end') return t('de_bulkCreditReasonEndsMonthEnd');
    if (reason === 'invalid_date') return t('de_bulkCreditReasonInvalidDate');
    if (reason === 'invalid_end_day') return t('de_bulkCreditReasonInvalidEndDay');
    if (reason === 'overlap') return t('de_continueCreditOverlapError');
    if (reason === 'later_record_in_batch') return t('de_bulkCreditReasonLaterInBatch');
    return '';
  };

  const eligibleCandidates = evaluated.filter((c) => c.eligible);
  const eligibleIds = eligibleCandidates.map((c) => String(c.source.id));
  const selectedEligibleIds = eligibleIds.filter((id) => selectedIds.has(id));
  const selectedCount = selectedEligibleIds.length;

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => setSelectedIds(new Set(eligibleIds));
  const handleSelectNone = () => setSelectedIds(new Set());

  return (
    <div
      className="fixed inset-0 z-[225] h-[100dvh] w-full bg-slate-900/95 backdrop-blur-sm flex flex-col overflow-hidden"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)'
      }}
    >
      {/* Fixed Header */}
      <header className="shrink-0 bg-military-800 border-b border-military-700 px-4 py-3 flex items-center justify-between gap-3 shadow-md">
        <h3 className="text-base sm:text-lg font-bold text-amber-300 leading-snug break-words min-w-0">
          {t('de_bulkCreditSheetTitle')}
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
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 custom-scrollbar">
        {/* Start & End Date Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-1">
            <div className="text-xs font-bold text-gold-400 uppercase tracking-wide">
              {t('de_bulkCreditStartRuleLabel')}
            </div>
            <div className="text-sm font-semibold text-white leading-snug break-words">
              {t('de_bulkCreditStartRuleValue')}
            </div>
          </div>

          <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2">
            <div className="text-xs font-bold text-gold-400 uppercase tracking-wide">
              {t('de_bulkCreditEndRuleLabel')}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEndDateMode('month_end')}
                className={`min-h-[40px] flex-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                  endDateMode === 'month_end'
                    ? 'bg-gold-500 text-black border-gold-400'
                    : 'bg-slate-800 text-gray-200 border-gray-600 hover:border-gray-400'
                }`}
              >
                {t('de_bulkCreditEndMonthEnd')}
              </button>
              <button
                type="button"
                onClick={() => setEndDateMode('custom_day')}
                className={`min-h-[40px] flex-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                  endDateMode === 'custom_day'
                    ? 'bg-gold-500 text-black border-gold-400'
                    : 'bg-slate-800 text-gray-200 border-gray-600 hover:border-gray-400'
                }`}
              >
                {t('de_bulkCreditEndCustomDay')}
              </button>
            </div>
            {endDateMode === 'custom_day' && (
              <input
                type="number"
                min={1}
                max={30}
                inputMode="numeric"
                value={customEndDay}
                onChange={(e) => setCustomEndDay(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full min-h-[40px] bg-slate-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white font-mono"
              />
            )}
          </div>
        </div>

        {/* Summary + Warning */}
        <div className="bg-amber-950/30 border border-amber-500/40 rounded-xl p-3 space-y-1.5">
          <div className="text-sm font-bold text-amber-200 leading-snug break-words">
            {t('de_bulkCreditSummary').replace('{m}', String(selectedCount))}
          </div>
          <p className="text-xs text-gray-300 leading-relaxed break-words">
            {t('de_bulkCreditMutedNote')}
          </p>
          {!hasActiveSearch && (
            <div className="mt-1 flex items-start gap-2 text-xs font-semibold text-amber-100 bg-amber-900/45 border border-amber-500/50 rounded-lg px-2.5 py-2 leading-snug break-words">
              <AlertTriangle size={14} className="text-amber-300 shrink-0 mt-0.5" />
              <span>
                {t('de_bulkCreditNoFilterWarning').replace('{n}', String(eligibleCandidates.length))}
              </span>
            </div>
          )}
        </div>

        {/* Select All / None */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSelectAll}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-bold text-white transition whitespace-nowrap"
          >
            {t('de_bulkCreditSelectAll')}
          </button>
          <button
            type="button"
            onClick={handleSelectNone}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-bold text-gray-200 transition whitespace-nowrap"
          >
            {t('de_bulkCreditSelectNone')}
          </button>
        </div>

        {/* Preview List */}
        <div className="space-y-2">
          {evaluated.map((c) => {
            const mp = c.source;
            const id = String(mp.id);
            const checked = c.eligible && selectedIds.has(id);
            const fullName = `${mp.firstName || ''} ${mp.lastName || ''}`.trim();
            return (
              <label
                key={id}
                className={`block rounded-xl border p-3 transition ${
                  c.eligible
                    ? checked
                      ? 'bg-military-900 border-amber-500/50 cursor-pointer'
                      : 'bg-military-900/60 border-gray-700 cursor-pointer'
                    : 'bg-slate-900/55 border-gray-800 opacity-60 cursor-not-allowed'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="min-h-[40px] min-w-[28px] flex items-center justify-center shrink-0">
                    <input
                      type="checkbox"
                      disabled={!c.eligible}
                      checked={checked}
                      onChange={() => {
                        if (c.eligible) toggleId(id);
                      }}
                      className="w-4 h-4 accent-gold-500 shrink-0"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className={`font-bold text-sm break-words ${c.eligible ? 'text-white' : 'text-gray-400'}`}>
                        {fullName}
                      </span>
                      {mp.rank && (
                        <span className="text-xs text-gray-400 break-words">
                          {formatRankDisplay(mp.rank, language)}
                        </span>
                      )}
                      <span className="text-xs text-gray-400 break-words">
                        • {t(mp.type)}
                      </span>
                    </div>
                    <div className="text-xs text-gray-300 font-mono break-words leading-snug">
                      {mp.startDate ? formatEthiopianDate(mp.startDate, language) : '—'} –{' '}
                      {mp.endDate ? formatEthiopianDate(mp.endDate, language) : '—'}
                      {c.newStartDate && c.newEndDate && (
                        <span className={c.eligible ? 'text-amber-300 font-semibold' : 'text-gray-400'}>
                          {' '}→ {formatEthiopianDate(c.newStartDate, language)} – {formatEthiopianDate(c.newEndDate, language)}
                        </span>
                      )}
                    </div>
                    {!c.eligible && c.reason && (
                      <div className="text-xs font-semibold text-gray-300 bg-black/30 border border-gray-700 rounded px-2 py-1 inline-block leading-snug break-words">
                        {getReasonLabel(c.reason)}
                      </div>
                    )}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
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
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={() => {
            if (selectedCount === 0) return;
            onRequestApply(
              {
                selectedSourceIds: selectedEligibleIds,
                endDateMode,
                customEndDay
              },
              eligibleCandidates.length,
              selectedCount
            );
          }}
          className={`min-h-[40px] px-5 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap ${
            selectedCount > 0
              ? 'bg-gold-500 hover:bg-gold-600 text-black border border-gold-400 shadow-lg'
              : 'bg-gray-700 text-gray-400 border border-gray-600 cursor-not-allowed'
          }`}
        >
          {t('de_bulkCreditApplyBtn').replace('{m}', String(selectedCount))}
        </button>
      </footer>
    </div>
  );
};

export default BulkContinueCreditSheet;
