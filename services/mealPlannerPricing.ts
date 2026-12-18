import { Expense, StoreItem } from '../types';

export interface PlannerPriceItemInput {
  key: string;
  itemName: string;
  unit: string;
  monthlyAmount: number;
}

export interface PriceChangeItemDetail {
  key: string;
  itemName: string;
  unit: string;
  monthlyAmount: number;
  previousPrice: number;
  previousDate: string;
  latestPrice: number;
  latestDate: string;
  percentChange: number;
  previousMonthlyCost: number;
  latestMonthlyCost: number;
  monthlyCostDiff: number;
}

export interface MealPlannerPriceChangeSummary {
  includedItems: PriceChangeItemDetail[];
  topMovers: PriceChangeItemDetail[];
  excludedCount: number;
  excludedNoOrOnePurchaseCount: number;
  excludedUnitMismatchCount: number;
  totalPreviousMonthlyCost: number;
  totalLatestMonthlyCost: number;
  overallBirrDiff: number;
  overallPercentChange: number | null;
}

export const normalizePlannerItemName = (name?: string): string =>
  (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

export const normalizePlannerUnit = (unit?: string): string =>
  (unit || '').trim().toLowerCase();

export const normalizePlannerDateForSort = (dateStr?: string): string => {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.trim().split('-');
  if (parts.length !== 3) return dateStr.trim();
  const y = parts[0].padStart(4, '0');
  const m = parts[1].padStart(2, '0');
  const d = parts[2].padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Pure price lookup rule used everywhere in the Meal Planner:
 * 1. Most recent Market purchase (expenses with category 'Market', matched by normalized name, singlePrice > 0, no mismatched unit).
 * 2. Only if no matching Market purchase exists, weighted average from storeItems inventory with the same measurement.
 * 3. Never convert units; returns null when neither exists.
 */
export const getPlannerItemUnitPrice = (
  itemName: string,
  unit: string,
  expenses: Expense[] = [],
  storeItems: StoreItem[] = []
): number | null => {
  const cleanName = normalizePlannerItemName(itemName);
  const cleanUnit = normalizePlannerUnit(unit);
  if (!cleanName) return null;

  // 1. Most recent Market purchase
  const marketMatches = expenses
    .map((e, idx) => ({ e, idx }))
    .filter(({ e }) => {
      if (e.category !== 'Market') return false;
      if (normalizePlannerItemName(e.itemName) !== cleanName) return false;
      if (!(Number(e.singlePrice) > 0)) return false;
      const expUnit = normalizePlannerUnit(e.measurement);
      if (cleanUnit && expUnit && expUnit !== cleanUnit) return false;
      return true;
    });

  if (marketMatches.length > 0) {
    marketMatches.sort((a, b) => {
      const dA = normalizePlannerDateForSort(a.e.date);
      const dB = normalizePlannerDateForSort(b.e.date);
      const cmp = dB.localeCompare(dA);
      if (cmp !== 0) return cmp;
      return b.idx - a.idx;
    });
    return Number(marketMatches[0].e.singlePrice);
  }

  // 2. Fallback: weighted average from storeItems inventory with the same measurement
  const invMatches = storeItems.filter(
    item =>
      item.category === 'inventory' &&
      normalizePlannerItemName(item.name) === cleanName &&
      normalizePlannerUnit(item.measurement) === cleanUnit &&
      Number(item.singlePrice) > 0
  );

  if (invMatches.length > 0) {
    let totalWeight = 0;
    let weightedSum = 0;
    let simpleSum = 0;
    invMatches.forEach(item => {
      const price = Number(item.singlePrice) || 0;
      const qty = Math.max(0, Number(item.amount) || 0);
      totalWeight += qty;
      weightedSum += qty * price;
      simpleSum += price;
    });
    return totalWeight > 0 ? weightedSum / totalWeight : simpleSum / invMatches.length;
  }

  return null;
};

/**
 * Separate pure price-change computation comparing each item's two most recent Market purchases.
 * Does not use a reference month; compares only when both exist and units are compatible.
 */
export const analyzeMealPlannerPriceChanges = (
  items: PlannerPriceItemInput[],
  expenses: Expense[] = []
): MealPlannerPriceChangeSummary => {
  const includedItems: PriceChangeItemDetail[] = [];
  let excludedNoOrOnePurchaseCount = 0;
  let excludedUnitMismatchCount = 0;

  // Group valid positive-price Market purchases by normalized item name
  const purchasesByName = new Map<string, Array<{ e: Expense; idx: number; sortDate: string }>>();
  expenses.forEach((e, idx) => {
    if (e.category !== 'Market') return;
    if (!(Number(e.singlePrice) > 0)) return;
    const normName = normalizePlannerItemName(e.itemName);
    if (!normName) return;
    const list = purchasesByName.get(normName) || [];
    list.push({ e, idx, sortDate: normalizePlannerDateForSort(e.date) });
    purchasesByName.set(normName, list);
  });

  purchasesByName.forEach(list => {
    list.sort((a, b) => {
      const cmp = b.sortDate.localeCompare(a.sortDate);
      if (cmp !== 0) return cmp;
      return b.idx - a.idx;
    });
  });

  items.forEach(item => {
    const normName = normalizePlannerItemName(item.itemName);
    if (!normName) return;

    const history = purchasesByName.get(normName) || [];
    if (history.length < 2) {
      excludedNoOrOnePurchaseCount += 1;
      return;
    }

    const latest = history[0].e;
    const previous = history[1].e;

    const itemUnit = normalizePlannerUnit(item.unit);
    const latestUnit = normalizePlannerUnit(latest.measurement);
    const previousUnit = normalizePlannerUnit(previous.measurement);

    // If both purchases store a unit and they differ, exclude due to unit mismatch.
    if (latestUnit && previousUnit && latestUnit !== previousUnit) {
      excludedUnitMismatchCount += 1;
      return;
    }

    // If the plan/recipe item has a unit and a stored purchase unit conflicts with it, exclude (never convert units).
    if (itemUnit && ((latestUnit && latestUnit !== itemUnit) || (previousUnit && previousUnit !== itemUnit))) {
      excludedUnitMismatchCount += 1;
      return;
    }

    const prevPrice = Number(previous.singlePrice);
    const currPrice = Number(latest.singlePrice);
    if (!(prevPrice > 0) || !(currPrice > 0)) {
      excludedNoOrOnePurchaseCount += 1;
      return;
    }

    const percentChange = ((currPrice - prevPrice) / prevPrice) * 100;
    const monthlyAmt = Math.max(0, Number(item.monthlyAmount) || 0);
    const previousMonthlyCost = monthlyAmt * prevPrice;
    const latestMonthlyCost = monthlyAmt * currPrice;
    const monthlyCostDiff = latestMonthlyCost - previousMonthlyCost;

    includedItems.push({
      key: item.key,
      itemName: item.itemName,
      unit: item.unit,
      monthlyAmount: monthlyAmt,
      previousPrice: prevPrice,
      previousDate: previous.date || '',
      latestPrice: currPrice,
      latestDate: latest.date || '',
      percentChange,
      previousMonthlyCost,
      latestMonthlyCost,
      monthlyCostDiff
    });
  });

  const totalPreviousMonthlyCost = includedItems.reduce((acc, it) => acc + it.previousMonthlyCost, 0);
  const totalLatestMonthlyCost = includedItems.reduce((acc, it) => acc + it.latestMonthlyCost, 0);
  const overallBirrDiff = totalLatestMonthlyCost - totalPreviousMonthlyCost;
  const overallPercentChange =
    includedItems.length > 0 && totalPreviousMonthlyCost > 0
      ? (overallBirrDiff / totalPreviousMonthlyCost) * 100
      : null;

  const topMovers = [...includedItems]
    .filter(it => Math.abs(it.percentChange) > 0.0001)
    .sort((a, b) => Math.abs(b.percentChange) - Math.abs(a.percentChange))
    .slice(0, 5);

  return {
    includedItems,
    topMovers,
    excludedCount: excludedNoOrOnePurchaseCount + excludedUnitMismatchCount,
    excludedNoOrOnePurchaseCount,
    excludedUnitMismatchCount,
    totalPreviousMonthlyCost,
    totalLatestMonthlyCost,
    overallBirrDiff,
    overallPercentChange
  };
};
