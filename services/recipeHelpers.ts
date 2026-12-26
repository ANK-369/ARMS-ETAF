import { MealIngredient, MealIngredientsMap } from '../types';

export const COMMON_RECIPE_KEY = '__common__';

export type RecipeIngredientSource = 'day' | 'common';

export interface EffectiveMealIngredient extends MealIngredient {
  source: RecipeIngredientSource;
}

const normalizeIngredientName = (name?: string): string =>
  (name || '').trim().toLowerCase();

const normalizeMealTag = (meal?: MealIngredient['meal']): 'all' | 'breakfast' | 'lunch' | 'dinner' =>
  meal === 'breakfast' || meal === 'lunch' || meal === 'dinner' ? meal : 'all';

const getOverrideKey = (ing: Pick<MealIngredient, 'itemName' | 'meal'>): string =>
  `${normalizeIngredientName(ing.itemName)}|${normalizeMealTag(ing.meal)}`;

/**
 * Returns the ingredients stored under the reserved "__common__" key.
 */
export const getCommonIngredients = (map?: MealIngredientsMap | null): MealIngredient[] => {
  if (!map || !Array.isArray(map[COMMON_RECIPE_KEY])) return [];
  return map[COMMON_RECIPE_KEY];
};

/**
 * Returns only the ingredients written directly for a specific weekday.
 * Never returns the reserved common key list.
 */
export const getDayIngredients = (map: MealIngredientsMap | null | undefined, day: string): MealIngredient[] => {
  if (!map || !day || day === COMMON_RECIPE_KEY) return [];
  return Array.isArray(map[day]) ? map[day] : [];
};

/**
 * Returns true if the given day ingredient list overrides the common item
 * (same trimmed lowercase item name AND same meal tag).
 */
export const isCommonIngredientOverridden = (
  dayItems: MealIngredient[],
  commonItem: MealIngredient
): boolean => {
  const targetKey = getOverrideKey(commonItem);
  for (let i = 0; i < dayItems.length; i++) {
    if (getOverrideKey(dayItems[i]) === targetKey) return true;
  }
  return false;
};

/**
 * Returns true if a common item exists with the same trimmed lowercase name
 * but a DIFFERENT meal tag (so both the day item and the common item count).
 */
export const hasCommonWithDifferentMeal = (
  commonItems: MealIngredient[],
  dayItem: Pick<MealIngredient, 'itemName' | 'meal'>
): boolean => {
  const targetName = normalizeIngredientName(dayItem.itemName);
  if (!targetName) return false;
  const targetMeal = normalizeMealTag(dayItem.meal);

  for (let i = 0; i < commonItems.length; i++) {
    const c = commonItems[i];
    if (normalizeIngredientName(c.itemName) === targetName && normalizeMealTag(c.meal) !== targetMeal) {
      return true;
    }
  }
  return false;
};

/**
 * Merges a weekday's own ingredients with the common ingredients.
 * Day items win over common items with the same trimmed lowercase name AND
 * the same meal tag (no double counting).
 */
export const getEffectiveIngredients = (
  map: MealIngredientsMap | null | undefined,
  day: string
): EffectiveMealIngredient[] => {
  if (!map || !day || day === COMMON_RECIPE_KEY) return [];

  const dayItems = getDayIngredients(map, day);
  const commonItems = getCommonIngredients(map);

  const dayKeys = new Set<string>();
  const result: EffectiveMealIngredient[] = [];

  for (let i = 0; i < dayItems.length; i++) {
    const item = dayItems[i];
    dayKeys.add(getOverrideKey(item));
    result.push({ ...item, source: 'day' });
  }

  for (let i = 0; i < commonItems.length; i++) {
    const item = commonItems[i];
    if (!dayKeys.has(getOverrideKey(item))) {
      result.push({ ...item, source: 'common' });
    }
  }

  return result;
};

/**
 * Builds a map of day -> effective ingredients for the given program days,
 * without including the reserved "__common__" key.
 */
export const buildEffectiveMap = (
  map: MealIngredientsMap | null | undefined,
  days: string[]
): Record<string, EffectiveMealIngredient[]> => {
  const out: Record<string, EffectiveMealIngredient[]> = {};
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (!day || day === COMMON_RECIPE_KEY) continue;
    out[day] = getEffectiveIngredients(map, day);
  }
  return out;
};

export type MealTag = 'all' | 'breakfast' | 'lunch' | 'dinner';
export type CopySourceMeal = MealTag | 'any';
export type DishMealSlot = 'breakfast' | 'lunch' | 'dinner';

export interface DishMatch {
  day: string;
  meal: DishMealSlot;
  dishText: string;
  distance: number;
}

export interface PreparedCopyItem {
  original: MealIngredient;
  copied: MealIngredient;
  scaled: boolean;
  skipped: boolean;
}

export interface PreparedCopyResult {
  items: PreparedCopyItem[];
  toApply: MealIngredient[];
  nextDayIngredients: MealIngredient[];
  skippedCount: number;
  skippedNames: string[];
  anyScaled: boolean;
}

const WEEKDAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DISH_SLOTS: DishMealSlot[] = ['breakfast', 'lunch', 'dinner'];

export const normalizeDishText = (text?: string): string =>
  (text || '').trim().toLowerCase().replace(/\s+/g, ' ');

const generateRecipeItemId = (usedIds: Set<string>): string => {
  let candidate = '';
  do {
    candidate = Math.random().toString(36).substr(2, 9);
  } while (!candidate || usedIds.has(candidate));
  usedIds.add(candidate);
  return candidate;
};

const getCircularDayDistance = (dayA: string, dayB: string, orderedDays: string[]): number => {
  const stdA = WEEKDAY_ORDER.indexOf(dayA);
  const stdB = WEEKDAY_ORDER.indexOf(dayB);
  if (stdA !== -1 && stdB !== -1) {
    const diff = Math.abs(stdA - stdB);
    return Math.min(diff, 7 - diff);
  }
  const idxA = orderedDays.indexOf(dayA);
  const idxB = orderedDays.indexOf(dayB);
  if (idxA !== -1 && idxB !== -1) {
    return Math.abs(idxA - idxB);
  }
  return 99;
};

/**
 * Returns weekdays (excluding excludeDay and COMMON_RECIPE_KEY) that have
 * at least one day-own recipe ingredient. Common items are never copied.
 */
export const getCopyableSourceDays = (
  map: MealIngredientsMap | null | undefined,
  excludeDay: string,
  programDays?: string[]
): string[] => {
  if (!map) return [];
  const candidateOrder = programDays && programDays.length > 0
    ? [...programDays, ...Object.keys(map)]
    : Object.keys(map);
  const seen = new Set<string>();
  const result: string[] = [];

  for (let i = 0; i < candidateOrder.length; i++) {
    const day = candidateOrder[i];
    if (!day || day === COMMON_RECIPE_KEY || day === excludeDay || seen.has(day)) continue;
    seen.add(day);
    if (getDayIngredients(map, day).length > 0) {
      result.push(day);
    }
  }
  return result;
};

/**
 * Finds up to maxMatches other days whose dish text in ANY meal slot
 * (breakfast/lunch/dinner) matches targetDay's targetMeal dish text,
 * ignoring case and extra spaces, and where that source day has at least
 * one day-own ingredient tagged with that SAME meal slot.
 * Ordered nearest by weekday distance first.
 */
export const findSimilarDishMatches = (
  foodProgram: { day: string; breakfast?: string; lunch?: string; dinner?: string }[],
  map: MealIngredientsMap | null | undefined,
  targetDay: string,
  targetMeal: MealTag,
  maxMatches = 3
): DishMatch[] => {
  if (targetMeal === 'all' || !Array.isArray(foodProgram) || !map) return [];
  const targetRow = foodProgram.find((fp) => fp.day === targetDay);
  if (!targetRow) return [];

  const targetDishNorm = normalizeDishText(targetRow[targetMeal]);
  if (!targetDishNorm) return [];

  const orderedDays = foodProgram.map((fp) => fp.day);
  const matches: DishMatch[] = [];

  for (let i = 0; i < foodProgram.length; i++) {
    const otherRow = foodProgram[i];
    if (!otherRow || !otherRow.day || otherRow.day === targetDay || otherRow.day === COMMON_RECIPE_KEY) {
      continue;
    }
    const otherDayItems = getDayIngredients(map, otherRow.day);
    if (otherDayItems.length === 0) continue;

    for (let s = 0; s < DISH_SLOTS.length; s++) {
      const slot = DISH_SLOTS[s];
      const otherDishRaw = otherRow[slot] || '';
      if (normalizeDishText(otherDishRaw) !== targetDishNorm) continue;

      const hasRecipeForSlot = otherDayItems.some((ing) => normalizeMealTag(ing.meal) === slot);
      if (!hasRecipeForSlot) continue;

      matches.push({
        day: otherRow.day,
        meal: slot,
        dishText: otherDishRaw.trim(),
        distance: getCircularDayDistance(targetDay, otherRow.day, orderedDays)
      });
    }
  }

  matches.sort((a, b) => a.distance - b.distance);
  return matches.slice(0, Math.max(0, maxMatches));
};

/**
 * Prepares copied ingredients with fresh unique IDs, optional scaling,
 * meal-tag assignment rules, and duplicate skipping for 'add' mode.
 *
 * - If sourceMeal === 'any': every item KEEPS its own meal tag; 'replace'
 *   replaces the entire day's own ingredient list, and 'add' adds to it.
 * - Otherwise: every copied item takes targetMeal; 'replace' replaces only
 *   the targetMeal group, and 'add' adds to that group.
 */
export const prepareCopiedIngredients = (
  sourceDayItems: MealIngredient[],
  sourceMeal: CopySourceMeal,
  targetMeal: MealTag,
  targetBaseManpower: number,
  currentDayIngredients: MealIngredient[],
  mode: 'replace' | 'add',
  existingIdsToAvoid?: Set<string>
): PreparedCopyResult => {
  const filteredSource = sourceMeal === 'any'
    ? sourceDayItems
    : sourceDayItems.filter((ing) => normalizeMealTag(ing.meal) === sourceMeal);

  const usedIds = new Set<string>(existingIdsToAvoid ? Array.from(existingIdsToAvoid) : []);
  for (let i = 0; i < currentDayIngredients.length; i++) {
    if (currentDayIngredients[i].id) usedIds.add(currentDayIngredients[i].id);
  }
  for (let i = 0; i < sourceDayItems.length; i++) {
    if (sourceDayItems[i].id) usedIds.add(sourceDayItems[i].id);
  }

  const baseListForAdd = currentDayIngredients;
  const existingKeys = new Set<string>();
  if (mode === 'add') {
    for (let i = 0; i < baseListForAdd.length; i++) {
      existingKeys.add(getOverrideKey(baseListForAdd[i]));
    }
  }

  const items: PreparedCopyItem[] = [];
  const toApply: MealIngredient[] = [];
  const skippedNames: string[] = [];
  let anyScaled = false;

  for (let i = 0; i < filteredSource.length; i++) {
    const orig = filteredSource[i];
    const assignedMeal: MealTag = sourceMeal === 'any' ? normalizeMealTag(orig.meal) : targetMeal;
    const sourceBase = Number(orig.baseManpower) > 0 ? Number(orig.baseManpower) : 0;
    const targetBase = Number(targetBaseManpower) > 0 ? Number(targetBaseManpower) : 0;

    let amount = Number(orig.totalAmount) || 0;
    let scaled = false;
    if (sourceBase > 0 && targetBase > 0 && sourceBase !== targetBase) {
      amount = parseFloat(((amount / sourceBase) * targetBase).toFixed(2));
      scaled = true;
      anyScaled = true;
    }

    const copied: MealIngredient = {
      id: generateRecipeItemId(usedIds),
      itemName: orig.itemName,
      totalAmount: amount,
      baseManpower: targetBase > 0 ? targetBase : sourceBase,
      unit: orig.unit,
      meal: assignedMeal
    };

    const dupKey = getOverrideKey(copied);
    const skipped = mode === 'add' && existingKeys.has(dupKey);

    items.push({ original: orig, copied, scaled, skipped });
    if (skipped) {
      skippedNames.push(orig.itemName);
    } else {
      toApply.push(copied);
      if (mode === 'add') existingKeys.add(dupKey);
    }
  }

  let nextDayIngredients: MealIngredient[];
  if (mode === 'replace') {
    if (sourceMeal === 'any') {
      nextDayIngredients = [...toApply];
    } else {
      const kept = currentDayIngredients.filter((ing) => normalizeMealTag(ing.meal) !== targetMeal);
      nextDayIngredients = [...kept, ...toApply];
    }
  } else {
    nextDayIngredients = [...currentDayIngredients, ...toApply];
  }

  return {
    items,
    toApply,
    nextDayIngredients,
    skippedCount: skippedNames.length,
    skippedNames,
    anyScaled
  };
};

export const RATION_MEAL_ORDER: MealTag[] = ['breakfast', 'lunch', 'dinner', 'all'];

export type RationMealSummary = 'breakfast' | 'lunch' | 'dinner' | 'all' | 'mixed';

/**
 * Deduplicates and orders meal tags using RATION_MEAL_ORDER
 * (breakfast, lunch, dinner, all).
 */
export const normalizeRationMeals = (meals?: MealTag[] | null): MealTag[] => {
  if (!Array.isArray(meals) || meals.length === 0) return [];
  const present = new Set<MealTag>();
  for (let i = 0; i < meals.length; i++) {
    present.add(normalizeMealTag(meals[i]));
  }
  return RATION_MEAL_ORDER.filter((m) => present.has(m));
};

/**
 * Summarizes issued meal groups into the optional `meal` field:
 * - 1 group -> that group's tag (whole-day group is 'all')
 * - 2+ groups (including all 4) -> 'mixed'
 * - 0 groups -> undefined
 */
export const deriveRationMealSummary = (meals?: MealTag[] | null): RationMealSummary | undefined => {
  const ordered = normalizeRationMeals(meals);
  if (ordered.length === 0) return undefined;
  if (ordered.length === 1) return ordered[0];
  return 'mixed';
};

/**
 * Resolves which groups a RationLog represents for double-issue warnings.
 * - `meals` array is the single source of truth when present.
 * - Legacy logs with neither `meals` nor `meal` count as ALL groups issued.
 */
export const getLoggedMealsForWarning = (
  log: { meal?: RationMealSummary; meals?: MealTag[] }
): MealTag[] => {
  if (Array.isArray(log.meals) && log.meals.length > 0) {
    return normalizeRationMeals(log.meals);
  }
  if (log.meal === 'breakfast' || log.meal === 'lunch' || log.meal === 'dinner' || log.meal === 'all') {
    return [log.meal];
  }
  // Legacy log (no meals & no meal) or 'mixed' without meals: treat as all groups issued
  return [...RATION_MEAL_ORDER];
};

/**
 * Returns only the selected groups that already appear in earlier logs
 * for the same day name and normalized calendar date.
 */
export const findOverlappingRationMeals = (
  history: { day: string; dateExecuted: string; meal?: RationMealSummary; meals?: MealTag[] }[],
  day: string,
  targetDate: string,
  selectedMeals: MealTag[],
  normalizeDateFn: (dateStr: string) => string
): MealTag[] => {
  const requested = normalizeRationMeals(selectedMeals);
  if (requested.length === 0 || !Array.isArray(history) || history.length === 0) return [];

  const targetNorm = normalizeDateFn(targetDate);
  const alreadyIssued = new Set<MealTag>();

  for (let i = 0; i < history.length; i++) {
    const log = history[i];
    if (!log || log.day !== day) continue;
    if (normalizeDateFn(log.dateExecuted) !== targetNorm) continue;
    const issued = getLoggedMealsForWarning(log);
    for (let j = 0; j < issued.length; j++) {
      alreadyIssued.add(issued[j]);
    }
  }

  return requested.filter((m) => alreadyIssued.has(m));
};

const mealShortLabel = (meal: MealTag, t: (key: string) => string): string => {
  if (meal === 'breakfast') return t('breakfast');
  if (meal === 'lunch') return t('lunch');
  if (meal === 'dinner') return t('dinner');
  return t('commonBadge');
};

/**
 * Formats an explicit list of meal groups for warnings (e.g. "ቁርስ + የጋራ").
 * Lists only the groups passed in (all 4 collapse to "ሙሉ ቀን").
 */
export const formatRationMealsList = (meals: MealTag[], t: (key: string) => string): string => {
  const ordered = normalizeRationMeals(meals);
  if (ordered.length === 0) return '—';
  if (ordered.length === RATION_MEAL_ORDER.length) return t('rationFullDayLabel');
  return ordered.map((m) => mealShortLabel(m, t)).join(' + ');
};

/**
 * Formats a RationLog's issued groups label for the history table.
 * - `meals` array is the single source of truth.
 * - All 4 groups -> "ሙሉ ቀን" / "Full Day".
 * - Legacy logs without `meals` and without `meal` -> "—".
 */
export const formatRationMealsLabel = (
  log: { meal?: RationMealSummary; meals?: MealTag[] },
  t: (key: string) => string
): string => {
  if (Array.isArray(log.meals) && log.meals.length > 0) {
    return formatRationMealsList(log.meals, t);
  }
  if (!log.meal) return '—';
  if (log.meal === 'mixed') return t('rationMixedLabel');
  return mealShortLabel(log.meal, t);
};
