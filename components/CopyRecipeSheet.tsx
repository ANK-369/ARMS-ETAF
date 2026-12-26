import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Info, X } from 'lucide-react';
import CustomSelect from './CustomSelect';
import { MealIngredient, MealIngredientsMap } from '../types';
import {
  CopySourceMeal,
  MealTag,
  getCopyableSourceDays,
  getDayIngredients,
  prepareCopiedIngredients,
  PreparedCopyResult
} from '../services/recipeHelpers';
import { useLanguage } from '../contexts/LanguageContext';

interface CopyRecipeSheetProps {
  isOpen: boolean;
  mealIngredients: MealIngredientsMap;
  programDays: string[];
  targetDay: string;
  targetMeal: MealTag;
  targetBaseManpower: number;
  currentDayIngredients: MealIngredient[];
  initialSourceDay?: string;
  initialSourceMeal?: CopySourceMeal;
  onClose: () => void;
  onApplyCopy: (result: PreparedCopyResult, sourceMeal: CopySourceMeal, mode: 'replace' | 'add') => void;
}

const MEAL_ORDER: MealTag[] = ['breakfast', 'lunch', 'dinner', 'all'];

const CopyRecipeSheet: React.FC<CopyRecipeSheetProps> = ({
  isOpen,
  mealIngredients,
  programDays,
  targetDay,
  targetMeal,
  targetBaseManpower,
  currentDayIngredients,
  initialSourceDay,
  initialSourceMeal,
  onClose,
  onApplyCopy
}) => {
  const { t } = useLanguage();
  const sourceDays = useMemo(
    () => getCopyableSourceDays(mealIngredients, targetDay, programDays),
    [mealIngredients, targetDay, programDays]
  );

  const [sourceDay, setSourceDay] = useState<string>('');
  const [sourceMeal, setSourceMeal] = useState<CopySourceMeal>(targetMeal);
  const [mode, setMode] = useState<'replace' | 'add'>('replace');

  const pushedHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Manage phone Back button cleanly so only this sheet closes with no leftover entries
  useEffect(() => {
    if (!isOpen) return;

    pushedHistoryRef.current = true;
    window.history.pushState({ armsCopyRecipeSheet: true }, '', window.location.href);

    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        window.history.back();
      }
    };
  }, [isOpen]);

  const handleCloseClick = () => {
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
    }
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const defaultDay = initialSourceDay && sourceDays.includes(initialSourceDay)
      ? initialSourceDay
      : (sourceDays[0] || '');
    setSourceDay(defaultDay);
    setSourceMeal(initialSourceMeal || targetMeal);
    setMode('replace');
  }, [isOpen, initialSourceDay, initialSourceMeal, targetMeal, sourceDays]);

  const existingIdsAcrossMap = useMemo(() => {
    const ids = new Set<string>();
    Object.values(mealIngredients || {}).forEach((list) => {
      if (!Array.isArray(list)) return;
      list.forEach((ing) => {
        if (ing?.id) ids.add(ing.id);
      });
    });
    return ids;
  }, [mealIngredients]);

  const sourceDayItems = useMemo(
    () => (sourceDay ? getDayIngredients(mealIngredients, sourceDay) : []),
    [mealIngredients, sourceDay]
  );

  const prepared = useMemo(
    () =>
      prepareCopiedIngredients(
        sourceDayItems,
        sourceMeal,
        targetMeal,
        targetBaseManpower,
        currentDayIngredients,
        mode,
        existingIdsAcrossMap
      ),
    [sourceDayItems, sourceMeal, targetMeal, targetBaseManpower, currentDayIngredients, mode, existingIdsAcrossMap]
  );

  if (!isOpen) return null;

  const mealLabel = (m: MealTag) => {
    if (m === 'breakfast') return t('breakfast');
    if (m === 'lunch') return t('lunch');
    if (m === 'dinner') return t('dinner');
    return t('mealAllDay');
  };

  const sourceDayOptions = sourceDays.map((day) => ({ value: day, label: t(day) }));
  const sourceMealOptions = [
    { value: 'breakfast', label: t('breakfast') },
    { value: 'lunch', label: t('lunch') },
    { value: 'dinner', label: t('dinner') },
    { value: 'all', label: t('mealAllDay') },
    { value: 'any', label: t('copySourceMealAny') }
  ];

  const groupedPreview = sourceMeal === 'any'
    ? MEAL_ORDER.map((m) => ({
        meal: m,
        items: prepared.items.filter((it) => (it.copied.meal || 'all') === m)
      })).filter((g) => g.items.length > 0)
    : [];

  const canConfirm = sourceDays.length > 0 && prepared.toApply.length > 0;

  return (
    <div
      className="fixed inset-0 z-[230] h-[100dvh] w-full bg-slate-900/95 backdrop-blur-sm flex flex-col overflow-hidden"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)'
      }}
    >
      {/* Fixed Header */}
      <header className="shrink-0 bg-military-800 border-b border-military-700 px-4 py-3 flex items-center justify-between gap-3 shadow-md">
        <div className="min-w-0 flex-1">
          <h3 className="text-white font-bold text-base sm:text-lg flex items-center gap-2 leading-snug break-words">
            <Copy size={18} className="text-gold-400 shrink-0" />
            <span>
              {t('copySheetTitle')}: {t(targetDay)}
              {sourceMeal !== 'any' ? ` • ${mealLabel(targetMeal)}` : ''}
            </span>
          </h3>
        </div>
        <button
          type="button"
          onClick={handleCloseClick}
          aria-label={t('close')}
          className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg text-gray-300 hover:text-white hover:bg-white/10 transition"
        >
          <X size={20} />
        </button>
      </header>

      {/* Scrolling Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 custom-scrollbar">
        {sourceDays.length === 0 ? (
          <div className="bg-military-900 border border-gray-700 rounded-xl p-6 text-center space-y-2">
            <Info size={24} className="text-gray-400 mx-auto" />
            <p className="text-sm font-semibold text-gray-200 leading-relaxed">
              {t('copyNoOtherRecipes')}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2 min-w-0">
                <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block">
                  {t('copySourceDay')}
                </label>
                <CustomSelect
                  value={sourceDay}
                  onChange={(val) => setSourceDay(val)}
                  options={sourceDayOptions}
                />
              </div>

              <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2 min-w-0">
                <label className="text-xs font-bold text-gold-400 uppercase tracking-wide block">
                  {t('copySourceMeal')}
                </label>
                <CustomSelect
                  value={sourceMeal}
                  onChange={(val) => setSourceMeal(val as CopySourceMeal)}
                  options={sourceMealOptions}
                />
              </div>
            </div>

            {sourceMeal === 'any' && sourceDay && (
              <div className="text-xs font-semibold text-blue-200 bg-blue-950/45 border border-blue-500/40 rounded-lg px-3 py-2 leading-snug break-words">
                {t('copyAllMealsBanner').replace('{day}', t(sourceDay))}
              </div>
            )}

            {/* Replace / Add Mode */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`min-h-[40px] flex-1 px-3 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                  mode === 'replace'
                    ? 'bg-gold-500 text-black border-gold-400'
                    : 'bg-military-900 text-gray-300 border-gray-700 hover:border-gray-500'
                }`}
              >
                {t('copyModeReplace')}
              </button>
              <button
                type="button"
                onClick={() => setMode('add')}
                className={`min-h-[40px] flex-1 px-3 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                  mode === 'add'
                    ? 'bg-gold-500 text-black border-gold-400'
                    : 'bg-military-900 text-gray-300 border-gray-700 hover:border-gray-500'
                }`}
              >
                {t('copyModeAdd')}
              </button>
            </div>

            {prepared.anyScaled && targetBaseManpower > 0 && (
              <p className="text-xs text-gray-300 bg-slate-800/80 border border-gray-700 rounded-lg px-3 py-2 leading-snug break-words">
                {t('copyScaledNotice').replace('{targetBase}', String(targetBaseManpower))}
              </p>
            )}

            {mode === 'add' && prepared.skippedCount > 0 && (
              <p className="text-xs font-semibold text-amber-200 bg-amber-950/45 border border-amber-500/40 rounded-lg px-3 py-2 leading-snug break-words">
                {t('copySkippedNotice').replace('{k}', String(prepared.skippedCount))}
              </p>
            )}

            {/* Preview */}
            {prepared.items.length === 0 ? (
              <div className="bg-military-900/70 border border-gray-700 rounded-xl p-4 text-center text-xs text-gray-400">
                {t('copyNoItemsInMeal')}
              </div>
            ) : sourceMeal === 'any' ? (
              <div className="space-y-3">
                {groupedPreview.map((group) => (
                  <div key={group.meal} className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2">
                    <div className="text-xs font-bold text-gold-300 border-b border-white/10 pb-1.5">
                      {mealLabel(group.meal)} ({group.items.length})
                    </div>
                    <div className="space-y-1.5">
                      {group.items.map((it) => (
                        <div
                          key={it.copied.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                            it.skipped
                              ? 'bg-slate-900/60 border-gray-700 text-gray-400 opacity-75'
                              : 'bg-black/25 border-gray-700 text-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-semibold break-words">{it.copied.itemName}</span>
                            {it.skipped && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-900/60 border border-amber-500/40 text-[10px] font-bold text-amber-200">
                                {t('copySkippedBadge')}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-gray-200 whitespace-nowrap">
                            {it.copied.totalAmount} {t(it.copied.unit)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {prepared.items.map((it) => (
                  <div
                    key={it.copied.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                      it.skipped
                        ? 'bg-slate-900/60 border-gray-700 text-gray-400 opacity-75'
                        : 'bg-military-900 border-military-700 text-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="font-bold break-words">{it.copied.itemName}</span>
                      {it.skipped && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-900/60 border border-amber-500/40 text-[10px] font-bold text-amber-200">
                          {t('copySkippedBadge')}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-gray-200 whitespace-nowrap">
                      {it.copied.totalAmount} {t(it.copied.unit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Fixed Footer */}
      <footer className="shrink-0 bg-military-800 border-t border-military-700 px-4 py-3 flex items-center justify-end gap-2 shadow-[0_-4px_20px_rgba(0,0,0,0.4)]">
        <button
          type="button"
          onClick={handleCloseClick}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs sm:text-sm font-bold text-gray-200 transition whitespace-nowrap"
        >
          {t('cancel')}
        </button>
        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => {
            onApplyCopy(prepared, sourceMeal, mode);
            handleCloseClick();
          }}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition whitespace-nowrap ${
            canConfirm
              ? 'bg-gold-500 hover:bg-gold-600 text-black border border-gold-400 shadow-lg'
              : 'bg-gray-700 text-gray-400 border border-gray-600 cursor-not-allowed'
          }`}
        >
          {t('copyConfirmBtn').replace('{m}', String(prepared.toApply.length))}
        </button>
      </footer>
    </div>
  );
};

export default CopyRecipeSheet;
