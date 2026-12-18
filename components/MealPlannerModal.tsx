import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, Plus, Trash2, Save, Edit, Check, RotateCcw,
  Calculator, FolderOpen, AlertTriangle, ChevronDown, ChevronUp, Lock, ArrowLeftRight, TrendingUp
} from 'lucide-react';
import {
  AppData, FoodProgramEntry, MealIngredientsMap, MealPlannerData,
  MealPlannerItemSelection, MealPlannerWorkingState, SavedMealPlan,
  MealPlannerMealTag, MealPlannerSubstituteItem, MealPlannerSubstitution,
  MEASUREMENT_OPTIONS
} from '../types';
import { normalizeMealPlanner } from '../services/db';
import { getCurrentEthiopianDate, getDaysInEthiopianMonth, ETHIOPIAN_MONTHS, ETHIOPIAN_MONTHS_AMHARIC } from '../services/ethiopianDate';
import { calculateMonthlyFinanceSummary } from '../services/financeSummary';
import {
  getPlannerItemUnitPrice,
  analyzeMealPlannerPriceChanges,
  normalizePlannerItemName,
  normalizePlannerUnit,
  PlannerPriceItemInput
} from '../services/mealPlannerPricing';
import { useLanguage } from '../contexts/LanguageContext';

interface MealPlannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  dbData: AppData;
  manpowerCount: number;
  selectedMonth: string;
  selectedYear: string;
  mealIngredients: MealIngredientsMap;
  foodProgram: FoodProgramEntry[];
  plannerData: MealPlannerData;
  isReadOnly: boolean;
  onUpdatePlanner: (nextPlanner: MealPlannerData) => void;
}

interface CatalogItem {
  key: string;
  itemName: string;
  unit: string;
  source: 'recipe' | 'inventory';
}

const DEFAULT_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const normalizeKey = (name: string, unit: string): string =>
  `${normalizePlannerItemName(name)}|${normalizePlannerUnit(unit)}`;

const formatQty = (val: number): string => {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
};

const formatMoney = (val: number): string => {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString(undefined, { maximumFractionDigits: 0 });
};

const sanitizeIntegerInput = (raw: string): string => raw.replace(/[^\d]/g, '');

const sanitizeDecimalInput = (raw: string): string => {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
};

const stripLeadingZerosOnBlur = (raw: string): string => {
  const trimmed = raw.trim();
  if (trimmed === '') return '';
  if (trimmed.includes('.')) {
    const [intPart, decPart] = trimmed.split('.');
    const cleanInt = intPart.replace(/^0+(?=\d)/, '') || '0';
    return decPart === '' ? cleanInt : `${cleanInt}.${decPart}`;
  }
  return trimmed.replace(/^0+(?=\d)/, '') || '0';
};

const MealPlannerModal: React.FC<MealPlannerModalProps> = ({
  isOpen,
  onClose,
  dbData,
  manpowerCount,
  selectedMonth,
  selectedYear,
  mealIngredients,
  foodProgram,
  plannerData,
  isReadOnly,
  onUpdatePlanner
}) => {
  const { t, language } = useLanguage();

  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showAllLevelsEditor, setShowAllLevelsEditor] = useState(false);
  const [plannerTab, setPlannerTab] = useState<'plan' | 'substitute'>('plan');
  const [selectedSubDay, setSelectedSubDay] = useState<string>(DEFAULT_WEEKDAYS[0]);
  const [selectedSubMeal, setSelectedSubMeal] = useState<MealPlannerMealTag>('breakfast');
  const [subSearchTerm, setSubSearchTerm] = useState('');
  const [isSubSearchOpen, setIsSubSearchOpen] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [draftSubAmounts, setDraftSubAmounts] = useState<Record<string, string>>({});
  const [draftPlanAmounts, setDraftPlanAmounts] = useState<Record<string, string>>({});
  const [draftLevelPercents, setDraftLevelPercents] = useState<Record<number, string>>({});

  const [showPriceChangeSection, setShowPriceChangeSection] = useState(false);
  const [draftThresholds, setDraftThresholds] = useState<Record<number, string>>({});

  const [saveAsName, setSaveAsName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, message: '', onConfirm: () => {} });

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const subSearchContainerRef = useRef<HTMLDivElement>(null);
  const subSearchInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  const safePlanner = useMemo(() => normalizeMealPlanner(plannerData), [plannerData]);
  const working = safePlanner.working;
  const levels = safePlanner.levels;
  const savedPlans = safePlanner.savedPlans;
  const activeSubstitutions = working.substitutions || [];

  const effectiveHeadcount = working.headcount !== undefined ? working.headcount : manpowerCount;
  const [headcountText, setHeadcountText] = useState<string>(String(effectiveHeadcount));

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setHeadcountText(String(working.headcount !== undefined ? working.headcount : manpowerCount));
      setDraftPlanAmounts({});
      setDraftLevelPercents({});
      setDraftSubAmounts({});
      setDraftThresholds({});
    } else if (isOpen && working.headcount === undefined) {
      setHeadcountText(String(manpowerCount));
    }
    wasOpenRef.current = isOpen;
  }, [working.headcount, manpowerCount, isOpen]);

  useEffect(() => {
    if (!isSearchOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSearchOpen]);

  useEffect(() => {
    if (!isSubSearchOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (subSearchContainerRef.current && !subSearchContainerRef.current.contains(e.target as Node)) {
        setIsSubSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSubSearchOpen]);

  const weekdays = useMemo(() => {
    if (Array.isArray(foodProgram) && foodProgram.length > 0) {
      return foodProgram.map(fp => fp.day);
    }
    return DEFAULT_WEEKDAYS;
  }, [foodProgram]);

  useEffect(() => {
    if (weekdays.length > 0 && !weekdays.includes(selectedSubDay)) {
      setSelectedSubDay(weekdays[0]);
    }
  }, [weekdays, selectedSubDay]);

  const { catalogItems, recipeKeysSet } = useMemo(() => {
    const map = new Map<string, CatalogItem>();
    const rKeys = new Set<string>();

    weekdays.forEach(day => {
      const list = Array.isArray(mealIngredients?.[day]) ? mealIngredients[day] : [];
      list.forEach(ing => {
        const cleanName = (ing.itemName || '').trim();
        const cleanUnit = (ing.unit || '').trim();
        if (!cleanName) return;
        const key = normalizeKey(cleanName, cleanUnit);
        rKeys.add(key);
        if (!map.has(key)) {
          map.set(key, {
            key,
            itemName: cleanName,
            unit: cleanUnit,
            source: 'recipe'
          });
        }
      });
    });

    (dbData.storeItems || []).forEach(item => {
      if (item.category !== 'inventory') return;
      const cleanName = (item.name || '').trim();
      const cleanUnit = (item.measurement || '').trim();
      if (!cleanName) return;
      const key = normalizeKey(cleanName, cleanUnit);
      if (!map.has(key)) {
        map.set(key, {
          key,
          itemName: cleanName,
          unit: cleanUnit,
          source: 'inventory'
        });
      }
    });

    const items = Array.from(map.values()).sort((a, b) => a.itemName.localeCompare(b.itemName));
    return { catalogItems: items, recipeKeysSet: rKeys };
  }, [weekdays, mealIngredients, dbData.storeItems]);

  const filteredCatalog = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return catalogItems;
    return catalogItems.filter(it => it.itemName.toLowerCase().includes(q));
  }, [catalogItems, searchTerm]);

  const filteredSubCatalog = useMemo(() => {
    const q = subSearchTerm.trim().toLowerCase();
    if (!q) return catalogItems;
    return catalogItems.filter(it => it.itemName.toLowerCase().includes(q));
  }, [catalogItems, subSearchTerm]);

  const selectedKeySet = useMemo(
    () => new Set(working.items.map(i => normalizeKey(i.itemName, i.unit))),
    [working.items]
  );
  const workingDoNotReduceKeys = useMemo(
    () => new Set(working.items.filter(i => i.doNotReduce).map(i => normalizeKey(i.itemName, i.unit))),
    [working.items]
  );

  const getItemUnitPrice = useMemo(() => {
    const expenses = dbData.expenses || [];
    const storeItems = dbData.storeItems || [];
    return (itemName: string, unit: string): number | null =>
      getPlannerItemUnitPrice(itemName, unit, expenses, storeItems);
  }, [dbData.expenses, dbData.storeItems]);

  const daysInSelectedMonth = getDaysInEthiopianMonth(selectedYear, selectedMonth);
  const selectedLevelObj = levels.find(l => l.level === working.selectedLevel) || levels[0];
  const reductionPct = Math.min(100, Math.max(0, Number(selectedLevelObj?.reductionPercent) || 0));

  const calculations = useMemo(() => {
    const mealWeeklyCostTotals = {
      all: 0,
      breakfast: 0,
      lunch: 0,
      dinner: 0
    };

    let totalDailyCost = 0;
    let totalWeeklyCost = 0;
    let totalMonthlyCost = 0;
    let unpricedCount = 0;

    const rows = working.items.map(sel => {
      const normSelKey = normalizeKey(sel.itemName, sel.unit);
      const inRecipe = recipeKeysSet.has(normSelKey);
      const factor = sel.doNotReduce ? 1 : (1 - reductionPct / 100);
      const unitPrice = getItemUnitPrice(sel.itemName, sel.unit);

      let weeklyAmount = 0;
      const mealWeeklyAmounts = {
        all: 0,
        breakfast: 0,
        lunch: 0,
        dinner: 0
      };

      if (inRecipe) {
        weekdays.forEach(day => {
          const dayList = Array.isArray(mealIngredients?.[day]) ? mealIngredients[day] : [];
          dayList.forEach(ing => {
            const key = normalizeKey(ing.itemName, ing.unit);
            if (key !== normSelKey) return;
            const baseM = Number(ing.baseManpower) > 0 ? Number(ing.baseManpower) : 1;
            const perPerson = Number(ing.totalAmount) / baseM;
            const dayPlanned = perPerson * Math.max(0, effectiveHeadcount) * factor;
            weeklyAmount += dayPlanned;
            const mealKey =
              ing.meal === 'breakfast' || ing.meal === 'lunch' || ing.meal === 'dinner'
                ? ing.meal
                : 'all';
            mealWeeklyAmounts[mealKey] += dayPlanned;
          });
        });
      } else {
        const perPerson = Math.max(0, Number(sel.perPersonPerDay) || 0);
        const dayPlanned = perPerson * Math.max(0, effectiveHeadcount) * factor;
        weeklyAmount = dayPlanned * 7;
        mealWeeklyAmounts.all = weeklyAmount;
      }

      const dailyAvgAmount = weeklyAmount / 7;
      const monthlyAmount = dailyAvgAmount * daysInSelectedMonth;

      const dailyCost = unitPrice !== null ? dailyAvgAmount * unitPrice : null;
      const weeklyCost = unitPrice !== null ? weeklyAmount * unitPrice : null;
      const monthlyCost = unitPrice !== null ? monthlyAmount * unitPrice : null;

      if (unitPrice !== null && dailyCost !== null && weeklyCost !== null && monthlyCost !== null) {
        totalDailyCost += dailyCost;
        totalWeeklyCost += weeklyCost;
        totalMonthlyCost += monthlyCost;
        mealWeeklyCostTotals.all += mealWeeklyAmounts.all * unitPrice;
        mealWeeklyCostTotals.breakfast += mealWeeklyAmounts.breakfast * unitPrice;
        mealWeeklyCostTotals.lunch += mealWeeklyAmounts.lunch * unitPrice;
        mealWeeklyCostTotals.dinner += mealWeeklyAmounts.dinner * unitPrice;
      } else {
        unpricedCount += 1;
      }

      return {
        sel,
        inRecipe,
        unitPrice,
        dailyAvgAmount,
        weeklyAmount,
        monthlyAmount,
        dailyCost,
        weeklyCost,
        monthlyCost
      };
    });

    const mealDailyAvgCosts = {
      all: mealWeeklyCostTotals.all / 7,
      breakfast: mealWeeklyCostTotals.breakfast / 7,
      lunch: mealWeeklyCostTotals.lunch / 7,
      dinner: mealWeeklyCostTotals.dinner / 7
    };

    return {
      rows,
      totalDailyCost,
      totalWeeklyCost,
      totalMonthlyCost,
      unpricedCount,
      mealDailyAvgCosts
    };
  }, [
    working.items,
    recipeKeysSet,
    reductionPct,
    getItemUnitPrice,
    weekdays,
    mealIngredients,
    effectiveHeadcount,
    daysInSelectedMonth
  ]);

  const dashboardFinance = useMemo(
    () => calculateMonthlyFinanceSummary(dbData, selectedYear, selectedMonth),
    [dbData, selectedYear, selectedMonth]
  );

  // --- PRICE CHANGE & LEVEL SUGGESTION (SEPARATE PURE ANALYSIS) ---
  const priceChangeSummary = useMemo(() => {
    let inputs: PlannerPriceItemInput[] = [];
    if (calculations.rows.length > 0) {
      inputs = calculations.rows.map(r => ({
        key: r.sel.key,
        itemName: r.sel.itemName,
        unit: r.sel.unit,
        monthlyAmount: r.monthlyAmount
      }));
    } else {
      const recipeMap = new Map<string, { itemName: string; unit: string; weeklyAmount: number }>();
      const factor = 1 - reductionPct / 100;
      weekdays.forEach(day => {
        const dayList = Array.isArray(mealIngredients?.[day]) ? mealIngredients[day] : [];
        dayList.forEach(ing => {
          const cleanName = (ing.itemName || '').trim();
          const cleanUnit = (ing.unit || '').trim();
          if (!cleanName) return;
          const k = normalizeKey(cleanName, cleanUnit);
          const baseM = Number(ing.baseManpower) > 0 ? Number(ing.baseManpower) : 1;
          const perPerson = Number(ing.totalAmount) / baseM;
          const dayPlanned = perPerson * Math.max(0, effectiveHeadcount) * factor;
          const existing = recipeMap.get(k);
          if (existing) {
            existing.weeklyAmount += dayPlanned;
          } else {
            recipeMap.set(k, { itemName: cleanName, unit: cleanUnit, weeklyAmount: dayPlanned });
          }
        });
      });
      inputs = Array.from(recipeMap.entries()).map(([k, v]) => ({
        key: k,
        itemName: v.itemName,
        unit: v.unit,
        monthlyAmount: (v.weeklyAmount / 7) * daysInSelectedMonth
      }));
    }
    return analyzeMealPlannerPriceChanges(inputs, dbData.expenses || []);
  }, [calculations.rows, reductionPct, weekdays, mealIngredients, effectiveHeadcount, daysInSelectedMonth, dbData.expenses]);

  const activeThresholds = working.levelThresholds || {};
  const levelSuggestion = useMemo(() => {
    const filled = ([1, 2, 3, 4, 5] as const)
      .map(lvl => ({ level: lvl, threshold: activeThresholds[lvl] }))
      .filter((x): x is { level: 1 | 2 | 3 | 4 | 5; threshold: number } =>
        x.threshold !== undefined && Number.isFinite(Number(x.threshold))
      );

    const hasAnyThreshold = filled.length > 0;
    const pct = priceChangeSummary.overallPercentChange;
    if (!hasAnyThreshold || pct === null) {
      return { hasAnyThreshold, suggestedLevelObj: null };
    }

    const matching = filled.filter(x => pct >= x.threshold);
    if (matching.length === 0) {
      return { hasAnyThreshold, suggestedLevelObj: null };
    }

    matching.sort((a, b) => {
      if (b.threshold !== a.threshold) return b.threshold - a.threshold;
      return b.level - a.level;
    });

    const chosen = levels.find(l => l.level === matching[0].level) || null;
    return { hasAnyThreshold, suggestedLevelObj: chosen };
  }, [activeThresholds, priceChangeSummary.overallPercentChange, levels]);

  // --- SUBSTITUTION HELPERS & EVALUATIONS ---
  const getOriginalIngredientsFor = useMemo(() => {
    return (day: string, meal: MealPlannerMealTag) => {
      const dayList = Array.isArray(mealIngredients?.[day]) ? mealIngredients[day] : [];
      if (meal === 'all') return dayList;
      return dayList.filter(ing => (ing.meal || 'all') === meal);
    };
  }, [mealIngredients]);

  const evaluateOriginalSide = useMemo(() => {
    return (day: string, meal: MealPlannerMealTag) => {
      const ingredients = getOriginalIngredientsFor(day, meal);
      let totalCost = 0;
      const unpricedNames: string[] = [];

      const rows = ingredients.map((ing, idx) => {
        const cleanName = (ing.itemName || '').trim();
        const cleanUnit = (ing.unit || '').trim();
        const key = normalizeKey(cleanName, cleanUnit);
        const baseM = Number(ing.baseManpower) > 0 ? Number(ing.baseManpower) : 1;
        const perPersonPerDay = Number(ing.totalAmount) / baseM;
        const doNotReduce = workingDoNotReduceKeys.has(key);
        const factor = doNotReduce ? 1 : (1 - reductionPct / 100);
        const plannedAmount = perPersonPerDay * Math.max(0, effectiveHeadcount) * factor;
        const unitPrice = getItemUnitPrice(cleanName, cleanUnit);
        const cost = unitPrice !== null ? plannedAmount * unitPrice : null;

        if (cost !== null) {
          totalCost += cost;
        } else if (cleanName) {
          unpricedNames.push(cleanName);
        }

        return {
          id: ing.id || `orig-${idx}`,
          key,
          itemName: cleanName,
          unit: cleanUnit,
          perPersonPerDay,
          doNotReduce,
          plannedAmount,
          unitPrice,
          cost
        };
      });

      return {
        rows,
        totalCost,
        unpricedNames,
        isPartial: unpricedNames.length > 0
      };
    };
  }, [getOriginalIngredientsFor, workingDoNotReduceKeys, reductionPct, effectiveHeadcount, getItemUnitPrice]);

  const evaluateSubstituteSide = useMemo(() => {
    return (subItems: MealPlannerSubstituteItem[]) => {
      let totalCost = 0;
      const unpricedNames: string[] = [];

      const rows = subItems.map(si => {
        const doNotReduce =
          si.doNotReduce !== undefined
            ? Boolean(si.doNotReduce)
            : workingDoNotReduceKeys.has(si.key);
        const factor = doNotReduce ? 1 : (1 - reductionPct / 100);
        const plannedAmount =
          Math.max(0, Number(si.perPersonPerDay) || 0) * Math.max(0, effectiveHeadcount) * factor;
        const unitPrice = getItemUnitPrice(si.itemName, si.unit);
        const cost = unitPrice !== null ? plannedAmount * unitPrice : null;

        if (cost !== null) {
          totalCost += cost;
        } else if (si.itemName) {
          unpricedNames.push(si.itemName);
        }

        return {
          item: si,
          doNotReduce,
          plannedAmount,
          unitPrice,
          cost
        };
      });

      return {
        rows,
        totalCost,
        unpricedNames,
        isPartial: unpricedNames.length > 0
      };
    };
  }, [workingDoNotReduceKeys, reductionPct, effectiveHeadcount, getItemUnitPrice]);

  const buildDefaultSubItemsFor = (day: string, meal: MealPlannerMealTag): MealPlannerSubstituteItem[] => {
    return getOriginalIngredientsFor(day, meal).map((ing, idx) => {
      const cleanName = (ing.itemName || '').trim();
      const cleanUnit = (ing.unit || '').trim();
      const key = normalizeKey(cleanName, cleanUnit);
      const baseM = Number(ing.baseManpower) > 0 ? Number(ing.baseManpower) : 1;
      const perPerson = Number(ing.totalAmount) / baseM;
      return {
        id: `sub-${ing.id || idx}-${Math.random().toString(36).substr(2, 5)}`,
        originalIngredientId: ing.id || `orig-${idx}`,
        key,
        itemName: cleanName,
        unit: cleanUnit,
        source: 'recipe',
        perPersonPerDay: Number.isFinite(perPerson) ? perPerson : 0,
        ...(workingDoNotReduceKeys.has(key) ? { doNotReduce: true } : {})
      };
    });
  };

  const committedCurrentSub = useMemo(
    () =>
      activeSubstitutions.find(
        s => s.day.toLowerCase() === selectedSubDay.toLowerCase() && s.meal === selectedSubMeal
      ) || null,
    [activeSubstitutions, selectedSubDay, selectedSubMeal]
  );

  const currentSubItems: MealPlannerSubstituteItem[] = useMemo(() => {
    if (committedCurrentSub) return committedCurrentSub.items;
    return buildDefaultSubItemsFor(selectedSubDay, selectedSubMeal);
  }, [committedCurrentSub, selectedSubDay, selectedSubMeal, mealIngredients, workingDoNotReduceKeys]);

  const currentOrigEval = useMemo(
    () => evaluateOriginalSide(selectedSubDay, selectedSubMeal),
    [evaluateOriginalSide, selectedSubDay, selectedSubMeal]
  );

  const currentSubEval = useMemo(
    () => evaluateSubstituteSide(currentSubItems),
    [evaluateSubstituteSide, currentSubItems]
  );

  const combinedSubstitutionsEval = useMemo(() => {
    let combinedWeeklyDiff = 0;
    let anyPartial = false;

    const entries = activeSubstitutions.map(sub => {
      const oEval = evaluateOriginalSide(sub.day, sub.meal);
      const sEval = evaluateSubstituteSide(sub.items);
      const hasOrig = oEval.rows.length > 0;
      const weeklyDiff = hasOrig ? sEval.totalCost - oEval.totalCost : sEval.totalCost;
      const isPartial = oEval.isPartial || sEval.isPartial;
      combinedWeeklyDiff += weeklyDiff;
      if (isPartial) anyPartial = true;
      return {
        sub,
        hasOrig,
        origTotal: oEval.totalCost,
        subTotal: sEval.totalCost,
        weeklyDiff,
        isPartial
      };
    });

    const combinedMonthlyDiff = (combinedWeeklyDiff * daysInSelectedMonth) / 7;
    const newWeeklyTotal = calculations.totalWeeklyCost + combinedWeeklyDiff;
    const newMonthlyTotal = calculations.totalMonthlyCost + combinedMonthlyDiff;
    const newDailyTotal = calculations.totalDailyCost + combinedWeeklyDiff / 7;

    return {
      entries,
      combinedWeeklyDiff,
      combinedMonthlyDiff,
      newWeeklyTotal,
      newMonthlyTotal,
      newDailyTotal,
      isPartial: anyPartial || calculations.unpricedCount > 0
    };
  }, [
    activeSubstitutions,
    evaluateOriginalSide,
    evaluateSubstituteSide,
    daysInSelectedMonth,
    calculations
  ]);

  if (!isOpen) return null;

  const updateWorking = (updater: (prev: MealPlannerWorkingState) => MealPlannerWorkingState) => {
    const nextWorking = updater(working);
    onUpdatePlanner({
      ...safePlanner,
      working: nextWorking
    });
  };

  const handleHeadcountChange = (raw: string) => {
    const cleaned = sanitizeIntegerInput(raw);
    setHeadcountText(cleaned);
    if (cleaned === '') {
      updateWorking(prev => ({ ...prev, headcount: 0 }));
      return;
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      updateWorking(prev => ({ ...prev, headcount: parsed }));
    }
  };

  const handleLevelChange = (levelNum: 1 | 2 | 3 | 4 | 5) => {
    updateWorking(prev => ({ ...prev, selectedLevel: levelNum }));
  };

  const handleUpdateLevelField = (
    levelNum: 1 | 2 | 3 | 4 | 5,
    field: 'name' | 'description' | 'reductionPercent',
    value: string
  ) => {
    const updatedLevels = levels.map(lvl => {
      if (lvl.level !== levelNum) return lvl;
      if (field === 'reductionPercent') {
        const num = Number(value);
        const clamped = Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 0;
        return { ...lvl, reductionPercent: clamped };
      }
      return { ...lvl, [field]: value };
    });
    onUpdatePlanner({
      ...safePlanner,
      levels: updatedLevels
    });
  };

  const handleLevelPercentInputChange = (levelNum: 1 | 2 | 3 | 4 | 5, raw: string) => {
    const cleaned = sanitizeDecimalInput(raw);
    setDraftLevelPercents(prev => ({ ...prev, [levelNum]: cleaned }));
    handleUpdateLevelField(levelNum, 'reductionPercent', cleaned === '' ? '0' : cleaned);
  };

  const handleLevelPercentBlur = (levelNum: 1 | 2 | 3 | 4 | 5) => {
    setDraftLevelPercents(prev => {
      if (prev[levelNum] === undefined) return prev;
      const normalized = stripLeadingZerosOnBlur(prev[levelNum]);
      if (normalized === '') {
        return { ...prev, [levelNum]: '' };
      }
      const num = Number(normalized);
      const finalStr = Number.isFinite(num) ? (num > 100 ? '100' : num < 0 ? '0' : normalized) : '0';
      return { ...prev, [levelNum]: finalStr };
    });
  };

  const handleAddItem = (item: CatalogItem) => {
    if (selectedKeySet.has(item.key)) return;
    const newSel: MealPlannerItemSelection = {
      key: item.key,
      itemName: item.itemName,
      unit: item.unit,
      source: item.source,
      ...(item.source === 'inventory' && !recipeKeysSet.has(item.key) ? { perPersonPerDay: 0 } : {})
    };
    updateWorking(prev => ({
      ...prev,
      items: [...prev.items, newSel]
    }));
  };

  const handleRemoveItem = (key: string) => {
    setDraftPlanAmounts(prev => {
      if (prev[key] === undefined) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    updateWorking(prev => ({
      ...prev,
      items: prev.items.filter(it => it.key !== key)
    }));
  };

  const handleToggleDoNotReduce = (key: string) => {
    updateWorking(prev => ({
      ...prev,
      items: prev.items.map(it => (it.key === key ? { ...it, doNotReduce: !it.doNotReduce } : it))
    }));
  };

  const handlePerPersonChange = (key: string, val: string) => {
    const cleaned = sanitizeDecimalInput(val);
    setDraftPlanAmounts(prev => ({ ...prev, [key]: cleaned }));
    const parsed = Number(cleaned);
    const clean = cleaned === '' ? 0 : Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    updateWorking(prev => ({
      ...prev,
      items: prev.items.map(it => (it.key === key ? { ...it, perPersonPerDay: clean } : it))
    }));
  };

  const handlePerPersonBlur = (key: string) => {
    setDraftPlanAmounts(prev => {
      if (prev[key] === undefined) return prev;
      return { ...prev, [key]: stripLeadingZerosOnBlur(prev[key]) };
    });
  };

  const commitCurrentSubItems = (nextItems: MealPlannerSubstituteItem[]) => {
    updateWorking(prev => {
      const existingList = prev.substitutions || [];
      const existing = existingList.find(
        s => s.day.toLowerCase() === selectedSubDay.toLowerCase() && s.meal === selectedSubMeal
      );
      const filtered = existingList.filter(
        s => !(s.day.toLowerCase() === selectedSubDay.toLowerCase() && s.meal === selectedSubMeal)
      );
      const updatedEntry: MealPlannerSubstitution = {
        id: existing?.id || Math.random().toString(36).substr(2, 9),
        day: selectedSubDay,
        meal: selectedSubMeal,
        items: nextItems
      };
      return {
        ...prev,
        substitutions: [...filtered, updatedEntry]
      };
    });
  };

  const handleSubReplaceStart = (targetId: string) => {
    if (replaceTargetId === targetId) {
      setReplaceTargetId(null);
      return;
    }
    setReplaceTargetId(targetId);
    setIsSubSearchOpen(true);
    setTimeout(() => subSearchInputRef.current?.focus(), 20);
  };

  const handleSubPickCatalogItem = (catItem: CatalogItem) => {
    if (replaceTargetId) {
      const nextItems = currentSubItems.map(si => {
        if (si.id !== replaceTargetId) return si;
        return {
          ...si,
          replacesItemName: si.replacesItemName || si.itemName,
          key: catItem.key,
          itemName: catItem.itemName,
          unit: catItem.unit,
          source: catItem.source,
          doNotReduce: workingDoNotReduceKeys.has(catItem.key) ? true : undefined
        };
      });
      commitCurrentSubItems(nextItems);
      setReplaceTargetId(null);
    } else {
      const newSubItem: MealPlannerSubstituteItem = {
        id: `sub-${Math.random().toString(36).substr(2, 9)}`,
        key: catItem.key,
        itemName: catItem.itemName,
        unit: catItem.unit,
        source: catItem.source,
        perPersonPerDay: 0,
        ...(workingDoNotReduceKeys.has(catItem.key) ? { doNotReduce: true } : {})
      };
      commitCurrentSubItems([...currentSubItems, newSubItem]);
    }
    setSubSearchTerm('');
    setIsSubSearchOpen(false);
  };

  const handleSubAmountChange = (itemId: string, val: string) => {
    setDraftSubAmounts(prev => ({ ...prev, [itemId]: val }));
    const parsed = Number(val);
    const clean = val.trim() === '' ? 0 : Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    const nextItems = currentSubItems.map(si =>
      si.id === itemId ? { ...si, perPersonPerDay: clean } : si
    );
    commitCurrentSubItems(nextItems);
  };

  const handleSubUnitChange = (itemId: string, nextUnit: string) => {
    const nextItems = currentSubItems.map(si =>
      si.id === itemId
        ? { ...si, unit: nextUnit, key: normalizeKey(si.itemName, nextUnit) }
        : si
    );
    commitCurrentSubItems(nextItems);
  };

  const handleSubToggleDoNotReduce = (itemId: string) => {
    const nextItems = currentSubItems.map(si => {
      if (si.id !== itemId) return si;
      const curVal =
        si.doNotReduce !== undefined
          ? Boolean(si.doNotReduce)
          : workingDoNotReduceKeys.has(si.key);
      return { ...si, doNotReduce: !curVal };
    });
    commitCurrentSubItems(nextItems);
  };

  const handleSubRemoveItem = (itemId: string) => {
    if (replaceTargetId === itemId) setReplaceTargetId(null);
    setDraftSubAmounts(prev => {
      const copy = { ...prev };
      delete copy[itemId];
      return copy;
    });
    const nextItems = currentSubItems.filter(si => si.id !== itemId);
    commitCurrentSubItems(nextItems);
  };

  const handleResetCurrentSubstitution = () => {
    setReplaceTargetId(null);
    setDraftSubAmounts({});
    updateWorking(prev => ({
      ...prev,
      substitutions: (prev.substitutions || []).filter(
        s => !(s.day.toLowerCase() === selectedSubDay.toLowerCase() && s.meal === selectedSubMeal)
      )
    }));
  };

  const handleDeleteSavedSubstitution = (subId: string) => {
    updateWorking(prev => ({
      ...prev,
      substitutions: (prev.substitutions || []).filter(s => s.id !== subId)
    }));
  };

  const handleThresholdChange = (levelNum: 1 | 2 | 3 | 4 | 5, raw: string) => {
    setDraftThresholds(prev => ({ ...prev, [levelNum]: raw }));
    updateWorking(prev => {
      const nextThresholds = { ...(prev.levelThresholds || {}) };
      if (raw.trim() === '') {
        delete nextThresholds[levelNum];
      } else {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0) {
          nextThresholds[levelNum] = parsed;
        }
      }
      return {
        ...prev,
        levelThresholds: nextThresholds
      };
    });
  };

  const handleClearWorkingState = () => {
    setConfirmState({
      isOpen: true,
      message: t('clearWorkingStateConfirm'),
      onConfirm: () => {
        onUpdatePlanner({
          ...safePlanner,
          working: {
            selectedLevel: 1,
            items: [],
            substitutions: [],
            levelThresholds: {}
          }
        });
        setHeadcountText(String(manpowerCount));
        setReplaceTargetId(null);
        setDraftPlanAmounts({});
        setDraftLevelPercents({});
        setDraftSubAmounts({});
        setDraftThresholds({});
        setConfirmState({ isOpen: false, message: '', onConfirm: () => {} });
      }
    });
  };

  const handleSaveAsPlan = () => {
    if (isReadOnly) return;
    const trimmed = saveAsName.trim();
    if (!trimmed) return;
    const clonedState: MealPlannerWorkingState = JSON.parse(
      JSON.stringify({
        headcount: effectiveHeadcount,
        selectedLevel: working.selectedLevel,
        items: working.items,
        substitutions: working.substitutions || [],
        levelThresholds: working.levelThresholds || {}
      })
    );
    const newPlan: SavedMealPlan = {
      id: Math.random().toString(36).substr(2, 9),
      name: trimmed,
      savedDate: getCurrentEthiopianDate(),
      state: clonedState
    };
    onUpdatePlanner({
      ...safePlanner,
      working: clonedState,
      savedPlans: [newPlan, ...savedPlans]
    });
    setSaveAsName('');
  };

  const handleLoadPlan = (plan: SavedMealPlan) => {
    const clonedState: MealPlannerWorkingState = JSON.parse(JSON.stringify(plan.state));
    onUpdatePlanner({
      ...safePlanner,
      working: clonedState
    });
    setHeadcountText(String(clonedState.headcount !== undefined ? clonedState.headcount : manpowerCount));
    setReplaceTargetId(null);
    setDraftPlanAmounts({});
    setDraftLevelPercents({});
    setDraftSubAmounts({});
    setDraftThresholds({});
  };

  const handleStartRename = (plan: SavedMealPlan) => {
    if (isReadOnly) return;
    setRenamingId(plan.id);
    setRenameText(plan.name);
  };

  const handleCommitRename = (planId: string) => {
    if (isReadOnly) return;
    const trimmed = renameText.trim();
    if (!trimmed) return;
    onUpdatePlanner({
      ...safePlanner,
      savedPlans: savedPlans.map(p => (p.id === planId ? { ...p, name: trimmed } : p))
    });
    setRenamingId(null);
    setRenameText('');
  };

  const handleRequestDeletePlan = (plan: SavedMealPlan) => {
    if (isReadOnly) return;
    setConfirmState({
      isOpen: true,
      message: t('deletePlanConfirm').replace('{name}', plan.name),
      onConfirm: () => {
        onUpdatePlanner({
          ...safePlanner,
          savedPlans: savedPlans.filter(p => p.id !== plan.id)
        });
        setConfirmState({ isOpen: false, message: '', onConfirm: () => {} });
      }
    });
  };

  const monthIdx = Math.max(0, (parseInt(selectedMonth, 10) || 1) - 1);
  const selectedMonthLabel =
    language === 'am'
      ? `${ETHIOPIAN_MONTHS_AMHARIC[monthIdx] || ''} ${selectedYear}`
      : `${ETHIOPIAN_MONTHS[monthIdx] || ''} ${selectedYear}`;

  const diffMoneyInHand = dashboardFinance.moneyInHand - calculations.totalMonthlyCost;
  const diffTotalIncome = dashboardFinance.totalIncome - calculations.totalMonthlyCost;

  return createPortal(
    <div className="fixed inset-0 z-[200] bg-black/90 flex items-center justify-center p-2 sm:p-4 backdrop-blur-sm animate-in fade-in arms-modal-backdrop">
      <div className="bg-slate-900 border border-gold-500/70 rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 relative arms-modal-panel">
        {/* Header */}
        <div className="p-3 sm:p-4 border-b border-gray-700 bg-military-900/90 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-gold-500 font-bold text-base sm:text-xl flex items-center gap-2 truncate">
              <Calculator size={20} className="shrink-0" />
              <span className="truncate">{t('mealPlannerTitle')}</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-gray-400">
              <span>{selectedMonthLabel} ({daysInSelectedMonth} {t('days')})</span>
              {!isReadOnly && (
                <span className="text-green-400 font-semibold">• {t('autoSavedLabel')}</span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition shrink-0"
            aria-label={t('close')}
          >
            <X size={22} />
          </button>
        </div>

        {/* Sub-Tabs inside Meal Planner */}
        <div className="px-3 sm:px-5 pt-2 bg-military-900/60 border-b border-gray-700 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPlannerTab('plan')}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-t-lg border-b-2 transition flex items-center gap-1.5 ${
              plannerTab === 'plan'
                ? 'border-gold-500 text-gold-400 bg-slate-900'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <Calculator size={15} />
            <span>{t('plannerMainTabLabel')}</span>
          </button>
          <button
            type="button"
            onClick={() => setPlannerTab('substitute')}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-t-lg border-b-2 transition flex items-center gap-1.5 ${
              plannerTab === 'substitute'
                ? 'border-gold-500 text-gold-400 bg-slate-900'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            <ArrowLeftRight size={15} />
            <span>{t('substituteTabLabel')}</span>
            {activeSubstitutions.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] rounded bg-gold-500/20 text-gold-300 font-mono">
                {activeSubstitutions.length}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-5 custom-scrollbar">
          {isReadOnly && (
            <div className="bg-amber-900/30 border border-amber-500/50 text-amber-300 rounded-lg p-3 text-xs flex items-center gap-2">
              <Lock size={16} className="shrink-0" />
              <span>{t('readOnlyModePlannerNotice')}</span>
            </div>
          )}

          {plannerTab === 'plan' && (
          <>
          {/* Inputs: Headcount + Level Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Planned Headcount */}
            <div className="bg-military-800/70 border border-gray-700 rounded-xl p-3 sm:p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase text-gray-300">
                  {t('plannedHeadcountLabel')}
                </label>
                {effectiveHeadcount !== manpowerCount && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeadcountText(String(manpowerCount));
                      updateWorking(prev => {
                        const copy = { ...prev };
                        delete copy.headcount;
                        return copy;
                      });
                    }}
                    className="text-[11px] text-gold-400 hover:text-gold-300 underline"
                  >
                    {t('useCurrentHeadcountBtn')} ({manpowerCount})
                  </button>
                )}
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={headcountText}
                onChange={e => handleHeadcountChange(e.target.value)}
                onBlur={() => setHeadcountText(prev => stripLeadingZerosOnBlur(prev))}
                className="w-full bg-slate-900 border border-gray-600 focus:border-gold-500 rounded-lg p-2.5 text-white font-mono text-base outline-none"
                placeholder="0"
              />
              <p className="text-[11px] text-gray-400">
                {t('currentHeadcount')}: <span className="text-white font-mono font-bold">{manpowerCount}</span>
              </p>
            </div>

            {/* Cost-of-Living Level 1-5 */}
            <div className="lg:col-span-2 bg-military-800/70 border border-gray-700 rounded-xl p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-gray-300">
                  {t('costOfLivingLevelLabel')}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllLevelsEditor(v => !v)}
                  className="text-[11px] text-gold-400 hover:text-gold-300 flex items-center gap-1 font-semibold"
                >
                  {showAllLevelsEditor ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {showAllLevelsEditor ? t('hideLevelsToggle') : t('editLevelsToggle')}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {levels.map(lvl => {
                  const isActive = lvl.level === working.selectedLevel;
                  return (
                    <button
                      key={lvl.level}
                      type="button"
                      onClick={() => handleLevelChange(lvl.level)}
                      className={`p-2 rounded-lg border text-left transition ${
                        isActive
                          ? 'bg-gold-500 text-black border-gold-400 font-bold shadow'
                          : 'bg-slate-900/80 text-gray-300 border-gray-700 hover:border-gray-500'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold">#{lvl.level}</span>
                        <span className={`font-mono text-[11px] ${isActive ? 'text-black' : 'text-gold-400'}`}>
                          -{lvl.reductionPercent}%
                        </span>
                      </div>
                      <div className="text-xs truncate mt-0.5">{lvl.name}</div>
                    </button>
                  );
                })}
              </div>

              {/* Active Level Quick Editor */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] text-gray-400 uppercase mb-1">{t('levelNameLabel')}</label>
                  <input
                    type="text"
                    value={selectedLevelObj.name}
                    onChange={e => handleUpdateLevelField(selectedLevelObj.level, 'name', e.target.value)}
                    className="w-full bg-slate-900 border border-gray-600 focus:border-gold-500 rounded p-2 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400 uppercase mb-1">{t('levelDescLabel')}</label>
                  <input
                    type="text"
                    value={selectedLevelObj.description}
                    onChange={e => handleUpdateLevelField(selectedLevelObj.level, 'description', e.target.value)}
                    className="w-full bg-slate-900 border border-gray-600 focus:border-gold-500 rounded p-2 text-xs text-white outline-none"
                    placeholder="..."
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400 uppercase mb-1">{t('reductionPercentLabel')}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={
                      draftLevelPercents[selectedLevelObj.level] !== undefined
                        ? draftLevelPercents[selectedLevelObj.level]
                        : String(selectedLevelObj.reductionPercent)
                    }
                    onChange={e => handleLevelPercentInputChange(selectedLevelObj.level, e.target.value)}
                    onBlur={() => handleLevelPercentBlur(selectedLevelObj.level)}
                    placeholder="0"
                    className="w-full bg-slate-900 border border-gray-600 focus:border-gold-500 rounded p-2 text-xs text-white font-mono outline-none"
                  />
                </div>
              </div>

              {showAllLevelsEditor && (
                <div className="border-t border-gray-700 pt-3 space-y-2">
                  {levels.map(lvl => (
                    <div key={lvl.level} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-black/20 p-2 rounded border border-gray-800">
                      <span className="sm:col-span-1 text-xs font-mono font-bold text-gold-400">#{lvl.level}</span>
                      <input
                        type="text"
                        value={lvl.name}
                        onChange={e => handleUpdateLevelField(lvl.level, 'name', e.target.value)}
                        className="sm:col-span-4 bg-slate-900 border border-gray-700 rounded p-1.5 text-xs text-white outline-none"
                        placeholder={t('levelNameLabel')}
                      />
                      <input
                        type="text"
                        value={lvl.description}
                        onChange={e => handleUpdateLevelField(lvl.level, 'description', e.target.value)}
                        className="sm:col-span-5 bg-slate-900 border border-gray-700 rounded p-1.5 text-xs text-white outline-none"
                        placeholder={t('levelDescLabel')}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={
                          draftLevelPercents[lvl.level] !== undefined
                            ? draftLevelPercents[lvl.level]
                            : String(lvl.reductionPercent)
                        }
                        onChange={e => handleLevelPercentInputChange(lvl.level, e.target.value)}
                        onBlur={() => handleLevelPercentBlur(lvl.level)}
                        placeholder="0"
                        className="sm:col-span-2 bg-slate-900 border border-gray-700 rounded p-1.5 text-xs text-white font-mono outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-gray-400 leading-relaxed">{t('costOfLivingExplain')}</p>
            </div>
          </div>

          {/* Search Bar & Dropdown Catalog */}
          <div ref={searchContainerRef} className="relative z-20">
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onFocus={() => setIsSearchOpen(true)}
                  onChange={e => {
                    setSearchTerm(e.target.value);
                    setIsSearchOpen(true);
                  }}
                  placeholder={t('searchItemsPlannerPlaceholder')}
                  className="w-full bg-slate-800 border border-military-600 focus:border-gold-500 rounded-lg pl-9 pr-9 py-2.5 text-sm text-white outline-none"
                />
                {(searchTerm || isSearchOpen) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (searchTerm) setSearchTerm('');
                      else setIsSearchOpen(false);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              {working.items.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearWorkingState}
                  className="px-3 py-2 bg-red-900/30 hover:bg-red-900/50 border border-red-500/40 text-red-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
                >
                  <RotateCcw size={14} />
                  <span>{t('clearWorkingStateBtn')}</span>
                </button>
              )}
            </div>

            {isSearchOpen && (
              <div className="mt-1 bg-slate-950 border border-gold-500/50 rounded-xl shadow-2xl max-h-60 overflow-y-auto custom-scrollbar divide-y divide-gray-800">
                <div className="px-3 py-1.5 bg-black/40 text-[10px] text-gray-400 flex justify-between items-center sticky top-0">
                  <span>{t('tapItemToAddHint')}</span>
                  <button
                    type="button"
                    onClick={() => setIsSearchOpen(false)}
                    className="text-gold-400 hover:text-white font-bold"
                  >
                    {t('close')}
                  </button>
                </div>
                {filteredCatalog.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-500">{t('noMatchingItemsFound')}</div>
                ) : (
                  filteredCatalog.map(item => {
                    const isAdded = selectedKeySet.has(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={isAdded}
                        onClick={() => handleAddItem(item)}
                        className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition ${
                          isAdded ? 'opacity-50 cursor-default bg-black/20' : 'hover:bg-gold-500/10 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <Plus size={14} className={isAdded ? 'text-green-400 shrink-0' : 'text-gold-400 shrink-0'} />
                          <span className="text-white font-semibold truncate">{item.itemName}</span>
                          {item.unit && (
                            <span className="text-gray-400 shrink-0">({t(item.unit)})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.source === 'recipe'
                                ? 'bg-blue-900/50 text-blue-300 border border-blue-700/50'
                                : 'bg-emerald-900/50 text-emerald-300 border border-emerald-700/50'
                            }`}
                          >
                            {item.source === 'recipe' ? t('recipeSourceTag') : t('inventorySourceTag')}
                          </span>
                          {isAdded && (
                            <span className="text-[10px] text-green-400 font-bold">{t('alreadySelectedTag')}</span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Selected Items Table */}
          <div className="bg-military-800/60 border border-gray-700 rounded-xl overflow-hidden">
            {calculations.rows.length === 0 ? (
              <div className="p-6 text-center text-xs sm:text-sm text-gray-400">
                {t('noSelectedPlannerItemsMsg')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-gray-300">
                  <thead className="bg-black/40 text-[10px] uppercase font-bold text-gray-400 border-b border-gray-700">
                    <tr>
                      <th className="p-2.5">{t('item')}</th>
                      <th className="p-2.5 text-center">{t('doNotReduceLabel')}</th>
                      <th className="p-2.5 text-right">{t('dailyAvgColLabel')}</th>
                      <th className="p-2.5 text-right">{t('weeklyColLabel')}</th>
                      <th className="p-2.5 text-right">{t('monthlyColLabel')}</th>
                      <th className="p-2.5 text-right">{t('unitPriceColLabel')}</th>
                      <th className="p-2.5 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700/70">
                    {calculations.rows.map(row => {
                      const unitLabel = row.sel.unit ? t(row.sel.unit) : '';
                      return (
                        <tr key={row.sel.key} className="hover:bg-white/5 align-top">
                          <td className="p-2.5 min-w-[140px]">
                            <div className="font-bold text-white">{row.sel.itemName}</div>
                            <div className="text-[10px] text-gray-400">
                              {unitLabel} • {row.inRecipe ? t('recipeSourceTag') : t('inventorySourceTag')}
                            </div>
                            {!row.inRecipe && (
                              <div className="mt-1.5">
                                <label className="block text-[10px] text-gold-400 mb-0.5">
                                  {t('perPersonPerDayLabel')} ({unitLabel})
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={
                                    draftPlanAmounts[row.sel.key] !== undefined
                                      ? draftPlanAmounts[row.sel.key]
                                      : row.sel.perPersonPerDay !== undefined
                                      ? String(row.sel.perPersonPerDay)
                                      : ''
                                  }
                                  onChange={e => handlePerPersonChange(row.sel.key, e.target.value)}
                                  onBlur={() => handlePerPersonBlur(row.sel.key)}
                                  className="w-28 bg-slate-900 border border-gray-600 focus:border-gold-500 rounded px-2 py-1 text-xs text-white font-mono outline-none"
                                  placeholder="0"
                                />
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-center align-middle">
                            <input
                              type="checkbox"
                              checked={Boolean(row.sel.doNotReduce)}
                              onChange={() => handleToggleDoNotReduce(row.sel.key)}
                              className="w-4 h-4 accent-gold-500 cursor-pointer"
                              aria-label={t('doNotReduceLabel')}
                            />
                          </td>
                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <div className="text-white">{formatQty(row.dailyAvgAmount)} {unitLabel}</div>
                            <div className={`text-[10px] ${row.dailyCost !== null ? 'text-green-400' : 'text-amber-400'}`}>
                              {row.dailyCost !== null ? `${formatMoney(row.dailyCost)} ${t('birr')}` : t('noPriceLabel')}
                            </div>
                          </td>
                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <div className="text-white">{formatQty(row.weeklyAmount)} {unitLabel}</div>
                            <div className={`text-[10px] ${row.weeklyCost !== null ? 'text-green-400' : 'text-amber-400'}`}>
                              {row.weeklyCost !== null ? `${formatMoney(row.weeklyCost)} ${t('birr')}` : t('noPriceLabel')}
                            </div>
                          </td>
                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            <div className="text-white">{formatQty(row.monthlyAmount)} {unitLabel}</div>
                            <div className={`text-[10px] ${row.monthlyCost !== null ? 'text-green-400' : 'text-amber-400'}`}>
                              {row.monthlyCost !== null ? `${formatMoney(row.monthlyCost)} ${t('birr')}` : t('noPriceLabel')}
                            </div>
                          </td>
                          <td className="p-2.5 text-right font-mono whitespace-nowrap">
                            {row.unitPrice !== null ? (
                              <span className="text-gray-200">{formatQty(row.unitPrice)}</span>
                            ) : (
                              <span className="text-amber-400 font-sans text-[11px]">{t('noPriceLabel')}</span>
                            )}
                          </td>
                          <td className="p-2.5 text-center align-middle">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(row.sel.key)}
                              className="text-red-400 hover:text-white p-1"
                              aria-label={t('delete')}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Totals, Meal Breakdown, and Dashboard Money Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Totals */}
            <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-1.5 text-xs">
              <div className="text-gold-400 font-bold uppercase text-[11px]">{t('plannerTotalsTitle')}</div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('dailyAvgColLabel')}</span>
                <span className="text-white font-mono font-bold">{formatMoney(calculations.totalDailyCost)} {t('birr')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('weeklyColLabel')}</span>
                <span className="text-white font-mono font-bold">{formatMoney(calculations.totalWeeklyCost)} {t('birr')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('monthlyColLabel')}</span>
                <span className="text-white font-mono font-bold">{formatMoney(calculations.totalMonthlyCost)} {t('birr')}</span>
              </div>
              {calculations.unpricedCount > 0 && (
                <div className="text-[11px] text-amber-400 pt-1 border-t border-gray-800">
                  {t('unpricedItemsCountLine').replace('{count}', String(calculations.unpricedCount))}
                </div>
              )}
            </div>

            {/* Meal Average Daily Cost */}
            <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-1.5 text-xs">
              <div className="text-gold-400 font-bold uppercase text-[11px]">{t('mealDailyAvgBreakdownTitle')}</div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('breakfast')}</span>
                <span className="text-white font-mono">{formatMoney(calculations.mealDailyAvgCosts.breakfast)} {t('birr')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('lunch')}</span>
                <span className="text-white font-mono">{formatMoney(calculations.mealDailyAvgCosts.lunch)} {t('birr')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('dinner')}</span>
                <span className="text-white font-mono">{formatMoney(calculations.mealDailyAvgCosts.dinner)} {t('birr')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('mealAllDay')}</span>
                <span className="text-white font-mono">{formatMoney(calculations.mealDailyAvgCosts.all)} {t('birr')}</span>
              </div>
            </div>

            {/* Dashboard Money Comparison */}
            <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-1.5 text-xs">
              <div className="text-gold-400 font-bold uppercase text-[11px]">{t('monthlyCostComparisonTitle')}</div>
              <div className="flex justify-between">
                <span className="text-gray-400">{t('plannedMonthlyCostLabel')}</span>
                <span className="text-white font-mono font-bold">{formatMoney(calculations.totalMonthlyCost)} {t('birr')}</span>
              </div>
              <div className="pt-1 border-t border-gray-800 space-y-0.5">
                <div className="flex justify-between">
                  <span className="text-gray-400">{t('moneyInHandLabel')}</span>
                  <span className="text-white font-mono">{formatMoney(dashboardFinance.moneyInHand)} {t('birr')}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-500">{t('differenceLabel')}</span>
                  <span className={`font-mono font-bold ${diffMoneyInHand >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {diffMoneyInHand >= 0 ? `+${formatMoney(diffMoneyInHand)}` : `-${formatMoney(Math.abs(diffMoneyInHand))}`} {t('birr')}
                  </span>
                </div>
              </div>
              <div className="pt-1 border-t border-gray-800 space-y-0.5">
                <div className="flex justify-between">
                  <span className="text-gray-400">{t('totalIncomeLabel')}</span>
                  <span className="text-white font-mono">{formatMoney(dashboardFinance.totalIncome)} {t('birr')}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-500">{t('differenceLabel')}</span>
                  <span className={`font-mono font-bold ${diffTotalIncome >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {diffTotalIncome >= 0 ? `+${formatMoney(diffTotalIncome)}` : `-${formatMoney(Math.abs(diffTotalIncome))}`} {t('birr')}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Collapsible Price Change (የዋጋ ለውጥ) & Level Suggestion */}
          <div className="bg-military-800/60 border border-gray-700 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPriceChangeSection(v => !v)}
              className="w-full px-3 sm:px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-2 min-w-0">
                <TrendingUp size={16} className="text-gold-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-gold-400 truncate">
                  {t('priceChangeSectionTitle')}
                </span>
                {priceChangeSummary.overallPercentChange !== null && (
                  <span
                    className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-black/40 ${
                      priceChangeSummary.overallPercentChange > 0
                        ? 'text-red-400'
                        : priceChangeSummary.overallPercentChange < 0
                        ? 'text-green-400'
                        : 'text-gray-300'
                    }`}
                  >
                    {priceChangeSummary.overallPercentChange > 0 ? '+' : ''}
                    {priceChangeSummary.overallPercentChange.toFixed(1)}%
                  </span>
                )}
              </div>
              {showPriceChangeSection ? (
                <ChevronUp size={16} className="text-gray-400 shrink-0" />
              ) : (
                <ChevronDown size={16} className="text-gray-400 shrink-0" />
              )}
            </button>

            {showPriceChangeSection && (
              <div className="p-3 sm:p-4 border-t border-gray-700 space-y-4 text-xs">
                {/* 1. Overall Change of Plan */}
                <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase text-gold-400">
                    {t('overallPlanPriceChangeLabel')}
                  </div>

                  {priceChangeSummary.includedItems.length === 0 ? (
                    <p className="text-gray-400 italic">{t('noPriceHistoryForChangeMsg')}</p>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-gray-400">{t('previousPricesCostLabel')}</span>
                        <span className="text-white font-mono">
                          {formatMoney(priceChangeSummary.totalPreviousMonthlyCost)} {t('birr')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">{t('latestPricesCostLabel')}</span>
                        <span className="text-white font-mono font-bold">
                          {formatMoney(priceChangeSummary.totalLatestMonthlyCost)} {t('birr')}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-gray-800">
                        <span className="text-gray-300 font-bold">{t('differenceLabel')}</span>
                        <span
                          className={`font-mono font-bold ${
                            priceChangeSummary.overallBirrDiff > 0
                              ? 'text-red-400'
                              : priceChangeSummary.overallBirrDiff < 0
                              ? 'text-green-400'
                              : 'text-gray-300'
                          }`}
                        >
                          {priceChangeSummary.overallBirrDiff > 0
                            ? `+${formatMoney(priceChangeSummary.overallBirrDiff)}`
                            : priceChangeSummary.overallBirrDiff < 0
                            ? `-${formatMoney(Math.abs(priceChangeSummary.overallBirrDiff))}`
                            : '0'}{' '}
                          {t('birr')}
                          {priceChangeSummary.overallPercentChange !== null && (
                            <>
                              {' '}
                              ({priceChangeSummary.overallPercentChange > 0 ? '+' : ''}
                              {priceChangeSummary.overallPercentChange.toFixed(1)}%)
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-gray-400">{t('onlyHistoryIncludedNote')}</p>
                  {priceChangeSummary.excludedCount > 0 && (
                    <p className="text-[11px] text-amber-300">
                      {t('priceChangeExcludedLine').replace('{count}', String(priceChangeSummary.excludedCount))}
                    </p>
                  )}
                </div>

                {/* 2. Top 5 Items by Percentage Change */}
                {priceChangeSummary.includedItems.length > 0 && (
                  <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-gold-400">
                      {t('topPriceMoversTitle')}
                    </div>
                    {priceChangeSummary.topMovers.length === 0 ? (
                      <p className="text-gray-400 italic">{t('noPriceChangeMoversMsg')}</p>
                    ) : (
                      <div className="divide-y divide-gray-800">
                        {priceChangeSummary.topMovers.map(item => {
                          const isUp = item.percentChange > 0;
                          const isDown = item.percentChange < 0;
                          return (
                            <div
                              key={item.key}
                              className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate">
                                  {item.itemName}
                                  {item.unit ? ` (${t(item.unit)})` : ''}
                                </div>
                                <div className="text-[11px] text-gray-400 flex flex-wrap gap-x-3 gap-y-0.5 font-mono">
                                  <span>
                                    {t('previousPriceShortLabel')}: {formatQty(item.previousPrice)} ({item.previousDate})
                                  </span>
                                  <span>
                                    {t('latestPriceShortLabel')}: {formatQty(item.latestPrice)} ({item.latestDate})
                                  </span>
                                </div>
                              </div>
                              <div
                                className={`font-mono font-bold text-sm shrink-0 ${
                                  isUp ? 'text-red-400' : isDown ? 'text-green-400' : 'text-gray-300'
                                }`}
                              >
                                {isUp ? '+' : ''}
                                {item.percentChange.toFixed(1)}%
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Level Suggestion */}
                <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-3">
                  <div className="text-[11px] font-bold uppercase text-gold-400">
                    {t('levelSuggestionTitle')}
                  </div>

                  {/* Suggestion Output Line */}
                  {!levelSuggestion.hasAnyThreshold ? (
                    <p className="text-[11px] text-gray-400 italic">{t('thresholdsEmptyNotice')}</p>
                  ) : priceChangeSummary.overallPercentChange === null ? (
                    <p className="text-[11px] text-gray-400 italic">{t('notEnoughHistoryForSuggestionNotice')}</p>
                  ) : levelSuggestion.suggestedLevelObj ? (
                    <div className="bg-slate-900/90 border border-gold-500/40 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-white font-semibold">
                        <span>
                          {t('suggestedLevelResultLine')
                            .replace('{level}', String(levelSuggestion.suggestedLevelObj.level))
                            .replace('{name}', levelSuggestion.suggestedLevelObj.name)}
                        </span>
                        <span
                          className={`ml-2 font-mono font-bold ${
                            priceChangeSummary.overallPercentChange > 0
                              ? 'text-red-400'
                              : priceChangeSummary.overallPercentChange < 0
                              ? 'text-green-400'
                              : 'text-gray-300'
                          }`}
                        >
                          ({priceChangeSummary.overallPercentChange > 0 ? '+' : ''}
                          {priceChangeSummary.overallPercentChange.toFixed(1)}%)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLevelChange(levelSuggestion.suggestedLevelObj!.level)}
                        className="px-3 py-1.5 bg-gold-500 hover:bg-gold-400 text-black font-bold rounded-lg text-[11px] shrink-0"
                      >
                        {t('useSuggestedLevelBtn')}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-gray-400 italic">
                      {t('noThresholdReachedNotice').replace(
                        '{pct}',
                        `${priceChangeSummary.overallPercentChange > 0 ? '+' : ''}${priceChangeSummary.overallPercentChange.toFixed(1)}%`
                      )}
                    </p>
                  )}

                  {/* Editable Threshold Rows (1-5, empty by default) */}
                  <div className="space-y-1.5">
                    {levels.map(lvl => {
                      const val =
                        draftThresholds[lvl.level] !== undefined
                          ? draftThresholds[lvl.level]
                          : activeThresholds[lvl.level] !== undefined
                          ? String(activeThresholds[lvl.level])
                          : '';
                      return (
                        <div
                          key={lvl.level}
                          className="flex flex-wrap items-center gap-1.5 bg-slate-900/60 border border-gray-800 rounded-lg px-2.5 py-1.5 text-[11px] text-gray-300"
                        >
                          <span>{t('thresholdRowPrefix')}</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={val}
                            onChange={e => handleThresholdChange(lvl.level, sanitizeDecimalInput(e.target.value))}
                            onBlur={() =>
                              setDraftThresholds(prev => {
                                if (prev[lvl.level] === undefined) return prev;
                                const normalized = stripLeadingZerosOnBlur(prev[lvl.level]);
                                const copy = { ...prev };
                                if (normalized === '') {
                                  delete copy[lvl.level];
                                } else {
                                  copy[lvl.level] = normalized;
                                }
                                return copy;
                              })
                            }
                            placeholder="—"
                            className="w-16 bg-slate-950 border border-gray-600 focus:border-gold-500 rounded px-2 py-1 text-xs text-white font-mono text-center outline-none"
                            aria-label={`${t('levelNameLabel')} ${lvl.level}`}
                          />
                          <span>
                            {t('thresholdRowSuffix')} <strong className="text-gold-400">#{lvl.level}</strong> ({lvl.name})
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-gray-400 leading-relaxed">
                    {t('levelSuggestionDisclaimerNote')}
                  </p>
                </div>
              </div>
            )}
          </div>
          </>
          )}

          {plannerTab === 'substitute' && (() => {
            const programRow = foodProgram.find(fp => fp.day === selectedSubDay);
            const hasOrig = currentOrigEval.rows.length > 0;
            const diffBirr = currentSubEval.totalCost - currentOrigEval.totalCost;
            const diffPct = currentOrigEval.totalCost > 0 ? (diffBirr / currentOrigEval.totalCost) * 100 : null;
            const combinedUnpriced = Array.from(new Set([...currentOrigEval.unpricedNames, ...currentSubEval.unpricedNames]));
            const isCompPartial = currentOrigEval.isPartial || currentSubEval.isPartial;
            const singleMonthlyDiff = (diffBirr * daysInSelectedMonth) / 7;
            const newDailyWithSingle = calculations.totalDailyCost + diffBirr / 7;
            const diffColorClass = (v: number) =>
              v > 0 ? 'text-red-400' : v < 0 ? 'text-green-400' : 'text-gray-300';
            const formatSignedBirr = (v: number) =>
              v > 0 ? `+${formatMoney(v)}` : v < 0 ? `-${formatMoney(Math.abs(v))}` : '0';
            const mealLabel = (m: MealPlannerMealTag) =>
              m === 'all' ? t('mealAllDay') : t(m);
            const replaceTargetItem = replaceTargetId
              ? currentSubItems.find(si => si.id === replaceTargetId) || null
              : null;

            const diffNewMoneyInHand =
              dashboardFinance.moneyInHand - combinedSubstitutionsEval.newMonthlyTotal;
            const diffNewTotalIncome =
              dashboardFinance.totalIncome - combinedSubstitutionsEval.newMonthlyTotal;

            return (
              <div className="space-y-4">
                {/* Fair comparison note confirming headcount & level */}
                <div className="bg-blue-950/40 border border-blue-700/50 rounded-lg px-3 py-2 text-[11px] text-blue-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {t('fairComparisonNote')
                      .replace('{headcount}', String(effectiveHeadcount))
                      .replace('{level}', String(selectedLevelObj.level))
                      .replace('{pct}', String(reductionPct))}
                  </span>
                  {committedCurrentSub && (
                    <button
                      type="button"
                      onClick={handleResetCurrentSubstitution}
                      className="text-amber-300 hover:text-amber-200 font-bold flex items-center gap-1 shrink-0"
                    >
                      <RotateCcw size={12} />
                      <span>{t('resetDayMealSubBtn')}</span>
                    </button>
                  )}
                </div>

                {/* Weekday & Meal Selector */}
                <div className="bg-military-800/70 border border-gray-700 rounded-xl p-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                        {t('day')}
                      </label>
                      <select
                        value={selectedSubDay}
                        onChange={e => {
                          setSelectedSubDay(e.target.value);
                          setReplaceTargetId(null);
                        }}
                        className="w-full bg-slate-900 border border-gray-600 focus:border-gold-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                      >
                        {weekdays.map(d => (
                          <option key={d} value={d}>{t(d)}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                        {t('mealTypeLabel')}
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['breakfast', 'lunch', 'dinner', 'all'] as MealPlannerMealTag[]).map(m => {
                          const active = selectedSubMeal === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                setSelectedSubMeal(m);
                                setReplaceTargetId(null);
                              }}
                              className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition truncate ${
                                active
                                  ? 'bg-gold-500 text-black border-gold-400 shadow'
                                  : 'bg-slate-900 text-gray-300 border-gray-700 hover:border-gray-500'
                              }`}
                            >
                              {mealLabel(m)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Current Food Program text */}
                  <div className="bg-black/30 border border-gray-800 rounded-lg p-2.5 text-xs space-y-1">
                    <div className="text-[10px] font-bold uppercase text-gold-400">
                      {t('currentProgramTextLabel')} ({t(selectedSubDay)} • {mealLabel(selectedSubMeal)})
                    </div>
                    {selectedSubMeal === 'all' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        {(['breakfast', 'lunch', 'dinner'] as const).map(mk => {
                          const txt = programRow?.[mk]?.trim();
                          return (
                            <div key={mk} className="bg-slate-900/60 rounded p-2 border border-gray-800">
                              <span className="text-gray-400 font-bold block">{t(mk)}</span>
                              <span className={txt ? 'text-white whitespace-pre-wrap' : 'text-gray-500 italic'}>
                                {txt || t('noProgramTextMsg')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className={programRow?.[selectedSubMeal]?.trim() ? 'text-white whitespace-pre-wrap' : 'text-gray-500 italic'}>
                        {programRow?.[selectedSubMeal]?.trim() || t('noProgramTextMsg')}
                      </p>
                    )}
                  </div>
                </div>

                {!hasOrig && (
                  <p className="text-xs text-gray-400 italic bg-black/20 border border-gray-800 rounded-lg px-3 py-2">
                    {t('noRecipeForDayMealMsg')}
                  </p>
                )}

                {/* Search bar for adding or replacing */}
                <div ref={subSearchContainerRef} className="relative z-20">
                  {replaceTargetItem && (
                    <div className="mb-1.5 bg-blue-900/40 border border-blue-500/50 text-blue-200 rounded-lg px-3 py-1.5 text-xs flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {t('replacingTargetHint').replace('{item}', replaceTargetItem.itemName)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplaceTargetId(null)}
                        className="text-xs text-gray-300 hover:text-white underline shrink-0"
                      >
                        {t('cancel')}
                      </button>
                    </div>
                  )}
                  <div className="relative">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      ref={subSearchInputRef}
                      type="text"
                      value={subSearchTerm}
                      onFocus={() => setIsSubSearchOpen(true)}
                      onChange={e => {
                        setSubSearchTerm(e.target.value);
                        setIsSubSearchOpen(true);
                      }}
                      placeholder={t('addSubstituteItemPlaceholder')}
                      className="w-full bg-slate-800 border border-military-600 focus:border-gold-500 rounded-lg pl-9 pr-9 py-2.5 text-xs sm:text-sm text-white outline-none"
                    />
                    {(subSearchTerm || isSubSearchOpen) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (subSearchTerm) setSubSearchTerm('');
                          else setIsSubSearchOpen(false);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>

                  {isSubSearchOpen && (
                    <div className="mt-1 bg-slate-950 border border-gold-500/50 rounded-xl shadow-2xl max-h-56 overflow-y-auto custom-scrollbar divide-y divide-gray-800">
                      <div className="px-3 py-1.5 bg-black/40 text-[10px] text-gray-400 flex justify-between items-center sticky top-0">
                        <span>{replaceTargetItem ? t('replacingTargetHint').replace('{item}', replaceTargetItem.itemName) : t('tapItemToAddHint')}</span>
                        <button
                          type="button"
                          onClick={() => setIsSubSearchOpen(false)}
                          className="text-gold-400 hover:text-white font-bold"
                        >
                          {t('close')}
                        </button>
                      </div>
                      {filteredSubCatalog.length === 0 ? (
                        <div className="p-4 text-center text-xs text-gray-500">{t('noMatchingItemsFound')}</div>
                      ) : (
                        filteredSubCatalog.map(item => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleSubPickCatalogItem(item)}
                            className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs hover:bg-gold-500/10 cursor-pointer transition"
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              {replaceTargetItem ? (
                                <ArrowLeftRight size={13} className="text-blue-400 shrink-0" />
                              ) : (
                                <Plus size={14} className="text-gold-400 shrink-0" />
                              )}
                              <span className="text-white font-semibold truncate">{item.itemName}</span>
                              {item.unit && (
                                <span className="text-gray-400 shrink-0">({t(item.unit)})</span>
                              )}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                item.source === 'recipe'
                                  ? 'bg-blue-900/50 text-blue-300 border border-blue-700/50'
                                  : 'bg-emerald-900/50 text-emerald-300 border border-emerald-700/50'
                              }`}
                            >
                              {item.source === 'recipe' ? t('recipeSourceTag') : t('inventorySourceTag')}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Side-by-side Original vs Substitute */}
                <div className={`grid grid-cols-1 ${hasOrig ? 'lg:grid-cols-2' : ''} gap-3`}>
                  {hasOrig && (
                    <div className="bg-military-800/60 border border-gray-700 rounded-xl p-3 flex flex-col justify-between space-y-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 border-b border-gray-700 pb-2">
                          <h4 className="text-xs font-bold uppercase text-blue-300">{t('originalRecipeTitle')}</h4>
                          <div className="flex items-center gap-1.5">
                            {currentOrigEval.isPartial && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                                {t('partialTotalBadge')}
                              </span>
                            )}
                            <span className="text-xs font-mono font-bold text-white">
                              {formatMoney(currentOrigEval.totalCost)} {t('birr')}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {currentOrigEval.rows.map(row => {
                            const unitLbl = row.unit ? t(row.unit) : '';
                            return (
                              <div key={row.id} className="bg-black/25 border border-gray-800 rounded-lg p-2.5 text-xs flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-white truncate">{row.itemName}</div>
                                  <div className="text-[11px] text-gray-400">
                                    {formatQty(row.perPersonPerDay)} {unitLbl} / {t('people')}
                                    {row.doNotReduce && (
                                      <span className="ml-1.5 text-gold-400 font-semibold">• {t('doNotReduceLabel')}</span>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right font-mono shrink-0">
                                  <div className="text-white">{formatQty(row.plannedAmount)} {unitLbl}</div>
                                  <div className={`text-[11px] ${row.cost !== null ? 'text-green-400' : 'text-amber-400 font-sans'}`}>
                                    {row.cost !== null ? `${formatMoney(row.cost)} ${t('birr')}` : t('noPriceLabel')}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-gray-700 flex items-center justify-between text-xs">
                        <span className="text-gray-400 font-bold">{t('sideTotalLabel')}</span>
                        <div className="flex items-center gap-1.5">
                          {currentOrigEval.isPartial && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                              {t('partialTotalBadge')}
                            </span>
                          )}
                          <span className="font-mono font-bold text-white">
                            {formatMoney(currentOrigEval.totalCost)} {t('birr')}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Substitute Version */}
                  <div className="bg-military-800/60 border border-gold-500/40 rounded-xl p-3 flex flex-col justify-between space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 border-b border-gray-700 pb-2">
                        <h4 className="text-xs font-bold uppercase text-gold-400">{t('substituteVersionTitle')}</h4>
                        <div className="flex items-center gap-1.5">
                          {currentSubEval.isPartial && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                              {t('partialTotalBadge')}
                            </span>
                          )}
                          <span className="text-xs font-mono font-bold text-white">
                            {formatMoney(currentSubEval.totalCost)} {t('birr')}
                          </span>
                        </div>
                      </div>

                      {currentSubEval.rows.length === 0 ? (
                        <div className="p-4 text-center text-xs text-gray-500 italic">
                          {t('noSelectedPlannerItemsMsg')}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {currentSubEval.rows.map(({ item: si, doNotReduce, plannedAmount, cost }) => {
                            const unitLbl = si.unit ? t(si.unit) : '';
                            const isTargeting = replaceTargetId === si.id;
                            const unitOptions = Array.from(
                              new Set(si.unit ? [si.unit, ...MEASUREMENT_OPTIONS] : MEASUREMENT_OPTIONS)
                            );
                            return (
                              <div
                                key={si.id}
                                className={`bg-black/30 border rounded-lg p-2.5 text-xs space-y-2 ${
                                  isTargeting ? 'border-blue-400 ring-1 ring-blue-400' : 'border-gray-800'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-bold text-white truncate">{si.itemName}</div>
                                    {si.replacesItemName && (
                                      <div className="text-[10px] text-blue-300">
                                        {t('replacedFromLabel').replace('{item}', si.replacesItemName)}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleSubReplaceStart(si.id)}
                                      className={`px-2 py-1 rounded text-[10px] font-bold border transition flex items-center gap-1 ${
                                        isTargeting
                                          ? 'bg-blue-600 text-white border-blue-400'
                                          : 'bg-slate-800 hover:bg-slate-700 text-blue-300 border-gray-600'
                                      }`}
                                    >
                                      <ArrowLeftRight size={11} />
                                      <span>{t('replaceItemBtn')}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSubRemoveItem(si.id)}
                                      className="p-1 text-red-400 hover:text-white"
                                      aria-label={t('delete')}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      value={draftSubAmounts[si.id] !== undefined ? draftSubAmounts[si.id] : String(si.perPersonPerDay)}
                                      onChange={e => handleSubAmountChange(si.id, sanitizeDecimalInput(e.target.value))}
                                      onBlur={() =>
                                        setDraftSubAmounts(prev => {
                                          if (prev[si.id] === undefined) return prev;
                                          return { ...prev, [si.id]: stripLeadingZerosOnBlur(prev[si.id]) };
                                        })
                                      }
                                      placeholder="0"
                                      className="w-20 bg-slate-900 border border-gray-600 focus:border-gold-500 rounded px-2 py-1 text-xs text-white font-mono outline-none"
                                      aria-label={t('perPersonPerDayLabel')}
                                    />
                                    <select
                                      value={si.unit}
                                      onChange={e => handleSubUnitChange(si.id, e.target.value)}
                                      className="bg-slate-900 border border-gray-600 focus:border-gold-500 rounded px-1.5 py-1 text-[11px] text-white outline-none"
                                      aria-label={t('unit')}
                                    >
                                      <option value="">{t('unit')}</option>
                                      {unitOptions.map(opt => (
                                        <option key={opt} value={opt}>
                                          {opt === 'Others' ? t('otherMeasurement') : t(opt)}
                                        </option>
                                      ))}
                                    </select>
                                    <label className="flex items-center gap-1 text-[10px] text-gray-300 cursor-pointer ml-1">
                                      <input
                                        type="checkbox"
                                        checked={doNotReduce}
                                        onChange={() => handleSubToggleDoNotReduce(si.id)}
                                        className="w-3.5 h-3.5 accent-gold-500"
                                      />
                                      <span>{t('doNotReduceLabel')}</span>
                                    </label>
                                  </div>
                                  <div className="text-right font-mono ml-auto">
                                    <div className="text-white">{formatQty(plannedAmount)} {unitLbl}</div>
                                    <div className={`text-[11px] ${cost !== null ? 'text-green-400' : 'text-amber-400 font-sans'}`}>
                                      {cost !== null ? `${formatMoney(cost)} ${t('birr')}` : t('noPriceLabel')}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-gray-700 flex items-center justify-between text-xs">
                      <span className="text-gray-400 font-bold">{t('sideTotalLabel')}</span>
                      <div className="flex items-center gap-1.5">
                        {currentSubEval.isPartial && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                            {t('partialTotalBadge')}
                          </span>
                        )}
                        <span className="font-mono font-bold text-white">
                          {formatMoney(currentSubEval.totalCost)} {t('birr')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Unpriced Excluded Items Line */}
                {combinedUnpriced.length > 0 && (
                  <p className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-lg px-3 py-1.5">
                    {t('excludedUnpricedLine').replace('{items}', combinedUnpriced.join(', '))}
                  </p>
                )}

                {/* Difference + Effect of Current Selection */}
                {hasOrig ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-gold-400 font-bold uppercase text-[11px]">
                          {t('substituteDiffLabel')}
                        </span>
                        {isCompPartial && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                            {t('partialTotalBadge')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className={`font-mono font-bold text-base ${diffColorClass(diffBirr)}`}>
                          {formatSignedBirr(diffBirr)} {t('birr')}
                        </span>
                        <span className={`font-mono font-bold text-sm ${diffColorClass(diffBirr)}`}>
                          {diffPct !== null
                            ? `${diffPct > 0 ? '+' : ''}${diffPct.toFixed(1)}%`
                            : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-gold-400 font-bold uppercase text-[11px]">
                          {t('thisSubEffectTitle')}
                        </span>
                        {(isCompPartial || calculations.unpricedCount > 0) && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                            {t('partialTotalBadge')}
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">{t('weeklyDiffLabel')}</span>
                        <span className={`font-mono font-bold ${diffColorClass(diffBirr)}`}>
                          {formatSignedBirr(diffBirr)} {t('birr')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">{t('monthlyDiffLabel')}</span>
                        <span className={`font-mono font-bold ${diffColorClass(singleMonthlyDiff)}`}>
                          {formatSignedBirr(singleMonthlyDiff)} {t('birr')}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-gray-800">
                        <span className="text-gray-400">{t('currentPlanDailyLabel')}</span>
                        <span className="text-white font-mono">{formatMoney(calculations.totalDailyCost)} {t('birr')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">{t('newPlanDailyLabel')}</span>
                        <span className="text-white font-mono font-bold">{formatMoney(newDailyWithSingle)} {t('birr')}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-gold-400 font-bold uppercase text-[11px]">
                        {t('substituteOnlyCostTitle')}
                      </span>
                      {currentSubEval.isPartial && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                          {t('partialTotalBadge')}
                        </span>
                      )}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">{t('weeklyColLabel')}</span>
                      <span className="text-white font-mono font-bold">{formatMoney(currentSubEval.totalCost)} {t('birr')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">{t('monthlyColLabel')}</span>
                      <span className="text-white font-mono font-bold">
                        {formatMoney((currentSubEval.totalCost * daysInSelectedMonth) / 7)} {t('birr')}
                      </span>
                    </div>
                  </div>
                )}

                {/* Active Substitutions & Combined Effect */}
                <div className="bg-military-800/60 border border-gray-700 rounded-xl p-3 sm:p-4 space-y-3">
                  <h4 className="text-xs font-bold uppercase text-gold-400 flex items-center justify-between gap-2">
                    <span>{t('activeSubstitutionsTitle')} ({activeSubstitutions.length})</span>
                  </h4>

                  {activeSubstitutions.length === 0 ? (
                    <p className="text-xs text-gray-500 italic">{t('noActiveSubstitutionsMsg')}</p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {combinedSubstitutionsEval.entries.map(({ sub, hasOrig, weeklyDiff, isPartial }) => {
                          const isCurrent =
                            sub.day.toLowerCase() === selectedSubDay.toLowerCase() &&
                            sub.meal === selectedSubMeal;
                          return (
                            <div
                              key={sub.id}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                                isCurrent
                                  ? 'bg-gold-500/15 border-gold-500 text-white'
                                  : 'bg-black/30 border-gray-700 text-gray-300'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSubDay(sub.day);
                                  setSelectedSubMeal(sub.meal);
                                  setReplaceTargetId(null);
                                }}
                                className="text-left flex items-center gap-1.5"
                              >
                                <span className="font-bold">{t(sub.day)}</span>
                                <span className="text-gray-400">• {mealLabel(sub.meal)}</span>
                                <span className={`font-mono font-bold ${hasOrig ? diffColorClass(weeklyDiff) : 'text-white'}`}>
                                  {hasOrig ? formatSignedBirr(weeklyDiff) : formatMoney(weeklyDiff)}
                                </span>
                                {isPartial && (
                                  <span className="text-[10px] text-amber-300">({t('partialTotalBadge')})</span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedSubstitution(sub.id)}
                                className="text-red-400 hover:text-white ml-1"
                                aria-label={t('delete')}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {/* Combined Effect on Whole Plan + Dashboard Comparison */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-gray-700">
                        <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gold-400 font-bold uppercase text-[11px]">
                              {t('combinedEffectTitle')}
                            </span>
                            {combinedSubstitutionsEval.isPartial && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-900/50 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
                                {t('partialTotalBadge')}
                              </span>
                            )}
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">{t('weeklyDiffLabel')}</span>
                            <span className={`font-mono font-bold ${diffColorClass(combinedSubstitutionsEval.combinedWeeklyDiff)}`}>
                              {formatSignedBirr(combinedSubstitutionsEval.combinedWeeklyDiff)} {t('birr')}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">{t('monthlyDiffLabel')}</span>
                            <span className={`font-mono font-bold ${diffColorClass(combinedSubstitutionsEval.combinedMonthlyDiff)}`}>
                              {formatSignedBirr(combinedSubstitutionsEval.combinedMonthlyDiff)} {t('birr')}
                            </span>
                          </div>
                          <div className="flex justify-between pt-1 border-t border-gray-800">
                            <span className="text-gray-400">{t('currentPlanWeeklyLabel')}</span>
                            <span className="text-white font-mono">{formatMoney(calculations.totalWeeklyCost)} {t('birr')}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">{t('newPlanWeeklyLabel')}</span>
                            <span className="text-white font-mono font-bold">{formatMoney(combinedSubstitutionsEval.newWeeklyTotal)} {t('birr')}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">{t('currentPlanMonthlyLabel')}</span>
                            <span className="text-white font-mono">{formatMoney(calculations.totalMonthlyCost)} {t('birr')}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">{t('newPlanMonthlyLabel')}</span>
                            <span className="text-white font-mono font-bold">{formatMoney(combinedSubstitutionsEval.newMonthlyTotal)} {t('birr')}</span>
                          </div>
                        </div>

                        <div className="bg-black/30 border border-gray-700 rounded-xl p-3 space-y-1.5 text-xs">
                          <div className="text-gold-400 font-bold uppercase text-[11px]">{t('monthlyCostComparisonTitle')}</div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">{t('newPlanMonthlyLabel')}</span>
                            <span className="text-white font-mono font-bold">{formatMoney(combinedSubstitutionsEval.newMonthlyTotal)} {t('birr')}</span>
                          </div>
                          <div className="pt-1 border-t border-gray-800 space-y-0.5">
                            <div className="flex justify-between">
                              <span className="text-gray-400">{t('moneyInHandLabel')}</span>
                              <span className="text-white font-mono">{formatMoney(dashboardFinance.moneyInHand)} {t('birr')}</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-gray-500">{t('differenceLabel')}</span>
                              <span className={`font-mono font-bold ${diffNewMoneyInHand >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                {diffNewMoneyInHand >= 0 ? `+${formatMoney(diffNewMoneyInHand)}` : `-${formatMoney(Math.abs(diffNewMoneyInHand))}`} {t('birr')}
                              </span>
                            </div>
                          </div>
                          <div className="pt-1 border-t border-gray-800 space-y-0.5">
                            <div className="flex justify-between">
                              <span className="text-gray-400">{t('totalIncomeLabel')}</span>
                              <span className="text-white font-mono">{formatMoney(dashboardFinance.totalIncome)} {t('birr')}</span>
                            </div>
                            <div className="flex justify-between text-[11px]">
                              <span className="text-gray-500">{t('differenceLabel')}</span>
                              <span className={`font-mono font-bold ${diffNewTotalIncome >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                {diffNewTotalIncome >= 0 ? `+${formatMoney(diffNewTotalIncome)}` : `-${formatMoney(Math.abs(diffNewTotalIncome))}`} {t('birr')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Saved Plans */}
          <div className="bg-military-800/60 border border-gray-700 rounded-xl p-3 sm:p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase text-gold-400 flex items-center gap-2">
              <FolderOpen size={15} />
              <span>{t('savedPlansTitle')} ({savedPlans.length})</span>
            </h4>

            {!isReadOnly && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={saveAsName}
                  onChange={e => setSaveAsName(e.target.value)}
                  placeholder={t('savePlanAsPlaceholder')}
                  className="flex-1 bg-slate-900 border border-gray-600 focus:border-gold-500 rounded-lg px-3 py-2 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  disabled={!saveAsName.trim()}
                  onClick={handleSaveAsPlan}
                  className="px-4 py-2 bg-gold-500 hover:bg-gold-400 disabled:opacity-50 text-black font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Save size={14} />
                  <span>{t('saveAsBtn')}</span>
                </button>
              </div>
            )}

            {savedPlans.length === 0 ? (
              <p className="text-xs text-gray-500 italic">{t('noSavedPlansMsg')}</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                {savedPlans.map(plan => {
                  const isRenaming = renamingId === plan.id;
                  return (
                    <div
                      key={plan.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-black/30 border border-gray-700 rounded-lg p-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameText}
                              onChange={e => setRenameText(e.target.value)}
                              className="flex-1 bg-slate-900 border border-gold-500 rounded px-2 py-1 text-xs text-white outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitRename(plan.id)}
                              className="p-1.5 bg-green-600 hover:bg-green-500 text-white rounded"
                              aria-label={t('save')}
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(null);
                                setRenameText('');
                              }}
                              className="p-1.5 bg-gray-700 hover:bg-gray-600 text-white rounded"
                              aria-label={t('cancel')}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="font-bold text-white truncate">{plan.name}</div>
                            <div className="text-[10px] text-gray-400">
                              {plan.savedDate} • {plan.state.items.length} {t('item')} • #{plan.state.selectedLevel}
                              {(plan.state.substitutions?.length || 0) > 0 && (
                                <> • {t('substitutionsCountTag').replace('{count}', String(plan.state.substitutions!.length))}</>
                              )}
                            </div>
                          </>
                        )}
                      </div>

                      {!isRenaming && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadPlan(plan)}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold text-[11px]"
                          >
                            {t('loadPlanBtn')}
                          </button>
                          {!isReadOnly && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartRename(plan)}
                                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-gray-300 hover:text-white rounded border border-gray-600"
                                title={t('renamePlanBtn')}
                              >
                                <Edit size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestDeletePlan(plan)}
                                className="p-1.5 bg-red-900/40 hover:bg-red-700 text-red-300 hover:text-white rounded border border-red-500/40"
                                title={t('delete')}
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-gray-700 bg-black/30 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg font-bold text-xs sm:text-sm"
          >
            {t('close')}
          </button>
        </div>

        {/* In-modal Confirmation Dialog */}
        {confirmState.isOpen && (
          <div className="absolute inset-0 z-[250] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-slate-900 border border-red-500 rounded-xl shadow-2xl w-full max-w-sm max-h-full overflow-y-auto p-5 space-y-4">
              <div className="flex items-center gap-2 text-red-400 font-bold text-base">
                <AlertTriangle size={20} />
                <span>{t('confirm')}</span>
              </div>
              <p className="text-xs sm:text-sm text-gray-200">{confirmState.message}</p>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmState({ isOpen: false, message: '', onConfirm: () => {} })}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-xs font-bold"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={confirmState.onConfirm}
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold"
                >
                  {t('confirm')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default MealPlannerModal;
