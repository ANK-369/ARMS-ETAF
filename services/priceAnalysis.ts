import { Expense } from '../types';
import { getEthiopianYearMonth, normalizeEthiopianDateString } from './db';

export interface ImpactGroupLine {
  diff: number;
  qty: number;
  amount: number;
}

export interface PriceHistoryPoint {
  date: string;
  label: string;
  price: number;
  qty: number;
  isLow: boolean;
  isHigh: boolean;
}

export interface PriceAuditRow {
  key: string;
  itemName: string;
  measurement: string;
  firstPrice: number;
  firstDate: string;
  latestPrice: number;
  latestDate: string;
  prevPrice: number;
  prevDate: string;
  netDiff: number;
  netPct: number;
  direction: 'rising' | 'falling' | 'unchanged';
  lastStepDiff: number;
  lastStepPct: number;
  lowPrice: number;
  lowDate: string;
  highPrice: number;
  highDate: string;
  rangeDiff: number;
  avgPrice: number;
  latestVsAvgDiff: number;
  latestVsAvgPct: number;
  purchaseCount: number;
  boughtInMonth: boolean;
  extraCost: number;
  saving: number;
  netImpact: number;
  extraGroups: ImpactGroupLine[];
  savingGroups: ImpactGroupLine[];
  history: PriceHistoryPoint[];
}

export interface MarketVolatilityMonthSummary {
  comparedCount: number;
  risingCount: number;
  fallingCount: number;
  unchangedCount: number;
  avgRisingPct: number | null;
  avgFallingPct: number | null;
  weightedRisePct: number | null;
  weightedFallPct: number | null;
  extraCost: number;
  saving: number;
  net: number;
}

export interface PriceAnalysisOptions {
  search?: string;
  scope?: 'thisMonth' | 'untilMonth';
  direction?: 'ALL' | 'rising' | 'falling' | 'unchanged';
  sort?: 'extraCost' | 'pct' | 'name';
}

export interface PriceAnalysisResult {
  rows: PriceAuditRow[];
  allRowsByKey: Map<string, PriceAuditRow>;
  singlePurchaseCount: number;
  totalExtraCost: number;
  totalSaving: number;
  totalNetImpact: number;
  topExtraItems: PriceAuditRow[];
  risingCount: number;
  fallingCount: number;
  unchangedCount: number;
  monthSummary: MarketVolatilityMonthSummary;
  untilMonthSummary: MarketVolatilityMonthSummary;
}

export interface MarketVolatilityComparison {
  itemName: string;
  measurement: string;
  prevPrice: number;
  prevDate: string;
  newPrice: number;
  date: string;
  changeBirr: number;
  changePct: number;
  direction: 'rising' | 'falling';
}

export interface MarketVolatilityChartPoint {
  name: string;
  displayName: string;
  inflation: number | null;
  deflation: number | null;
  comparisons: MarketVolatilityComparison[];
}

const normalizeDateOrRaw = (dateStr: string): string =>
  normalizeEthiopianDateString(dateStr) || (dateStr || '').trim();

const normalizeText = (value: string | undefined | null): string =>
  (value || '').trim().toLowerCase();

export const analyzeMarketPriceChanges = (
  expenses: Expense[],
  selectedYear: string | number,
  selectedMonth: string | number,
  options: PriceAnalysisOptions = {}
): PriceAnalysisResult => {
  const {
    search = '',
    scope = 'thisMonth',
    direction: directionFilter = 'ALL',
    sort = 'extraCost',
  } = options;

  const targetYM = `${String(selectedYear).padStart(4, '0')}-${String(selectedMonth).padStart(2, '0')}`;

  interface NormalizedMarketPurchase {
    key: string;
    displayName: string;
    measurement: string;
    date: string;
    ym: string;
    qty: number;
    price: number;
    idx: number;
  }

  const sorted: NormalizedMarketPurchase[] = [];
  (expenses || []).forEach((e, idx) => {
    if (e.category !== 'Market') return;
    const price = Number(e.singlePrice);
    if (!Number.isFinite(price) || price <= 0) return;
    const trimmedName = (e.itemName || '').trim();
    if (!trimmedName) return;
    const normDate = normalizeDateOrRaw(e.date);
    const ym = getEthiopianYearMonth(normDate) || '';
    if (!ym || ym > targetYM) return;
    const trimmedUnit = (e.measurement || '').trim();
    const qtyRaw = Number(e.amount);
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 0;

    sorted.push({
      key: `${trimmedName.toLowerCase()}||${trimmedUnit.toLowerCase()}`,
      displayName: trimmedName,
      measurement: trimmedUnit,
      date: normDate,
      ym,
      qty,
      price,
      idx,
    });
  });

  sorted.sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return a.idx - b.idx;
  });

  const byItem = new Map<string, NormalizedMarketPurchase[]>();
  sorted.forEach((p) => {
    const existing = byItem.get(p.key);
    if (existing) existing.push(p);
    else byItem.set(p.key, [p]);
  });

  const q = normalizeText(search);
  let singlePurchaseCount = 0;
  const allCompared: PriceAuditRow[] = [];
  const allRowsByKey = new Map<string, PriceAuditRow>();

  // Month-scoped accumulators (Home tiles & money line: boughtInMonth && purchaseCount >= 2)
  let monthComparedCount = 0;
  let monthRisingCount = 0;
  let monthFallingCount = 0;
  let monthUnchangedCount = 0;
  let monthRisingPctSum = 0;
  let monthFallingPctAbsSum = 0;
  let monthExtraCostSum = 0;
  let monthSavingSum = 0;
  let monthRiseBaseSpendSum = 0;
  let monthFallBaseSpendSum = 0;

  // Until-month accumulators (Home monthly view tiles & net line: all compared series up to end of targetYM)
  let untilComparedCount = 0;
  let untilRisingCount = 0;
  let untilFallingCount = 0;
  let untilUnchangedCount = 0;
  let untilRisingPctSum = 0;
  let untilFallingPctAbsSum = 0;
  let untilExtraCostSum = 0;
  let untilSavingSum = 0;
  let untilRiseBaseSpendSum = 0;
  let untilFallBaseSpendSum = 0;

  byItem.forEach((purchases, key) => {
    if (purchases.length < 2) {
      singlePurchaseCount += 1;
      return;
    }

    const first = purchases[0];
    const latest = purchases[purchases.length - 1];
    const prev = purchases[purchases.length - 2];

    const netDiff = latest.price - first.price;
    const netPct = first.price !== 0 ? (netDiff / first.price) * 100 : 0;
    const direction: 'rising' | 'falling' | 'unchanged' =
      netDiff > 0 ? 'rising' : netDiff < 0 ? 'falling' : 'unchanged';

    const lastStepDiff = latest.price - prev.price;
    const lastStepPct = prev.price !== 0 ? (lastStepDiff / prev.price) * 100 : 0;

    let low = purchases[0];
    let high = purchases[0];
    let priceSum = 0;
    purchases.forEach((p) => {
      priceSum += p.price;
      if (p.price < low.price) low = p;
      if (p.price > high.price) high = p;
    });
    const avgPrice = priceSum / purchases.length;
    const latestVsAvgDiff = latest.price - avgPrice;
    const latestVsAvgPct = avgPrice !== 0 ? (latestVsAvgDiff / avgPrice) * 100 : 0;
    const rangeDiff = high.price - low.price;

    const boughtInMonth = purchases.some((p) => p.ym === targetYM);
    const monthPurchases = purchases.filter((p) => p.ym === targetYM);
    const inScope = scope === 'thisMonth' ? monthPurchases : purchases;

    const extraMap = new Map<number, number>();
    const savingMap = new Map<number, number>();
    let extraCost = 0;
    let saving = 0;

    inScope.forEach((p) => {
      const diffPerUnit = p.price - first.price;
      const impact = p.qty * diffPerUnit;
      if (impact > 0) {
        extraCost += impact;
        const roundedDiff = Math.round(diffPerUnit * 10000) / 10000;
        extraMap.set(roundedDiff, (extraMap.get(roundedDiff) || 0) + p.qty);
      } else if (impact < 0) {
        const absDiff = first.price - p.price;
        saving += Math.abs(impact);
        const roundedAbsDiff = Math.round(absDiff * 10000) / 10000;
        savingMap.set(roundedAbsDiff, (savingMap.get(roundedAbsDiff) || 0) + p.qty);
      }
    });

    if (boughtInMonth) {
      monthComparedCount += 1;
      if (direction === 'rising') {
        monthRisingCount += 1;
        monthRisingPctSum += netPct;
      } else if (direction === 'falling') {
        monthFallingCount += 1;
        monthFallingPctAbsSum += Math.abs(netPct);
      } else {
        monthUnchangedCount += 1;
      }
      monthPurchases.forEach((p) => {
        const impact = p.qty * (p.price - first.price);
        if (impact > 0) {
          monthExtraCostSum += impact;
          monthRiseBaseSpendSum += p.qty * first.price;
        } else if (impact < 0) {
          monthSavingSum += Math.abs(impact);
          monthFallBaseSpendSum += p.qty * first.price;
        }
      });
    }

    untilComparedCount += 1;
    if (direction === 'rising') {
      untilRisingCount += 1;
      untilRisingPctSum += netPct;
    } else if (direction === 'falling') {
      untilFallingCount += 1;
      untilFallingPctAbsSum += Math.abs(netPct);
    } else {
      untilUnchangedCount += 1;
    }
    purchases.forEach((p) => {
      const impact = p.qty * (p.price - first.price);
      if (impact > 0) {
        untilExtraCostSum += impact;
        untilRiseBaseSpendSum += p.qty * first.price;
      } else if (impact < 0) {
        untilSavingSum += Math.abs(impact);
        untilFallBaseSpendSum += p.qty * first.price;
      }
    });

    const extraGroups: ImpactGroupLine[] = Array.from(extraMap.entries())
      .map(([diff, qty]) => ({ diff, qty, amount: qty * diff }))
      .sort((a, b) => b.amount - a.amount);
    const savingGroups: ImpactGroupLine[] = Array.from(savingMap.entries())
      .map(([diff, qty]) => ({ diff, qty, amount: qty * diff }))
      .sort((a, b) => b.amount - a.amount);

    const uniqueYears = new Set(purchases.map((p) => p.date.split('-')[0]));
    const multiYear = uniqueYears.size > 1;
    let lowMarked = false;
    let highMarked = false;
    const history: PriceHistoryPoint[] = purchases.map((p) => {
      const parts = p.date.split('-');
      const label =
        parts.length === 3
          ? multiYear
            ? `${parts[0].slice(-2)}/${parts[1]}/${parts[2]}`
            : `${parts[1]}/${parts[2]}`
          : p.date;
      const isLow = !lowMarked && p.price === low.price;
      if (isLow) lowMarked = true;
      const isHigh = !highMarked && p.price === high.price;
      if (isHigh) highMarked = true;
      return { date: p.date, label, price: p.price, qty: p.qty, isLow, isHigh };
    });

    const row: PriceAuditRow = {
      key,
      itemName: latest.displayName,
      measurement: latest.measurement,
      firstPrice: first.price,
      firstDate: first.date,
      latestPrice: latest.price,
      latestDate: latest.date,
      prevPrice: prev.price,
      prevDate: prev.date,
      netDiff,
      netPct,
      direction,
      lastStepDiff,
      lastStepPct,
      lowPrice: low.price,
      lowDate: low.date,
      highPrice: high.price,
      highDate: high.date,
      rangeDiff,
      avgPrice,
      latestVsAvgDiff,
      latestVsAvgPct,
      purchaseCount: purchases.length,
      boughtInMonth,
      extraCost,
      saving,
      netImpact: extraCost - saving,
      extraGroups,
      savingGroups,
      history,
    };

    allRowsByKey.set(key, row);
    if (q && !latest.displayName.toLowerCase().includes(q)) return;
    allCompared.push(row);
  });

  let totalExtraCost = 0;
  let totalSaving = 0;
  let risingCount = 0;
  let fallingCount = 0;
  let unchangedCount = 0;
  allCompared.forEach((r) => {
    totalExtraCost += r.extraCost;
    totalSaving += r.saving;
    if (r.direction === 'rising') risingCount += 1;
    else if (r.direction === 'falling') fallingCount += 1;
    else unchangedCount += 1;
  });
  const totalNetImpact = totalExtraCost - totalSaving;

  const topExtraItems = allCompared
    .filter((r) => r.extraCost > 0)
    .sort((a, b) => b.extraCost - a.extraCost || b.netPct - a.netPct)
    .slice(0, 3);

  const visibleRows = allCompared.filter((r) =>
    directionFilter === 'ALL' ? true : r.direction === directionFilter
  );

  visibleRows.sort((a, b) => {
    if (sort === 'extraCost') {
      if (scope === 'thisMonth' && a.boughtInMonth !== b.boughtInMonth) {
        return a.boughtInMonth ? -1 : 1;
      }
      return (
        b.extraCost - a.extraCost ||
        b.netPct - a.netPct ||
        a.itemName.localeCompare(b.itemName)
      );
    }
    if (sort === 'pct') {
      return Math.abs(b.netPct) - Math.abs(a.netPct) || b.extraCost - a.extraCost;
    }
    return (
      a.itemName.localeCompare(b.itemName) ||
      a.measurement.localeCompare(b.measurement)
    );
  });

  const roundedMonthExtra = Math.round(monthExtraCostSum);
  const roundedMonthSaving = Math.round(monthSavingSum);
  const roundedUntilExtra = Math.round(untilExtraCostSum);
  const roundedUntilSaving = Math.round(untilSavingSum);

  return {
    rows: visibleRows,
    allRowsByKey,
    singlePurchaseCount,
    totalExtraCost,
    totalSaving,
    totalNetImpact,
    topExtraItems,
    risingCount,
    fallingCount,
    unchangedCount,
    monthSummary: {
      comparedCount: monthComparedCount,
      risingCount: monthRisingCount,
      fallingCount: monthFallingCount,
      unchangedCount: monthUnchangedCount,
      avgRisingPct: monthRisingCount > 0 ? monthRisingPctSum / monthRisingCount : null,
      avgFallingPct: monthFallingCount > 0 ? monthFallingPctAbsSum / monthFallingCount : null,
      weightedRisePct: monthRiseBaseSpendSum > 0 ? (monthExtraCostSum / monthRiseBaseSpendSum) * 100 : null,
      weightedFallPct: monthFallBaseSpendSum > 0 ? (monthSavingSum / monthFallBaseSpendSum) * 100 : null,
      extraCost: roundedMonthExtra,
      saving: roundedMonthSaving,
      net: roundedMonthExtra - roundedMonthSaving,
    },
    untilMonthSummary: {
      comparedCount: untilComparedCount,
      risingCount: untilRisingCount,
      fallingCount: untilFallingCount,
      unchangedCount: untilUnchangedCount,
      avgRisingPct: untilRisingCount > 0 ? untilRisingPctSum / untilRisingCount : null,
      avgFallingPct: untilFallingCount > 0 ? untilFallingPctAbsSum / untilFallingCount : null,
      weightedRisePct: untilRiseBaseSpendSum > 0 ? (untilExtraCostSum / untilRiseBaseSpendSum) * 100 : null,
      weightedFallPct: untilFallBaseSpendSum > 0 ? (untilSavingSum / untilFallBaseSpendSum) * 100 : null,
      extraCost: roundedUntilExtra,
      saving: roundedUntilSaving,
      net: roundedUntilExtra - roundedUntilSaving,
    },
  };
};

export const buildMarketVolatilityChart = (
  expenses: Expense[],
  selectedYear: string | number,
  selectedMonth: string | number,
  view: 'monthly' | 'daily'
): MarketVolatilityChartPoint[] => {
  const targetYM = `${String(selectedYear).padStart(4, '0')}-${String(selectedMonth).padStart(2, '0')}`;
  const itemLastPrices = new Map<string, { price: number; date: string }>();
  const volatilityStats: Record<
    string,
    {
      incTotal: number;
      incCount: number;
      decTotal: number;
      decCount: number;
      comparisons: MarketVolatilityComparison[];
    }
  > = {};

  const sortedExpenses = (expenses || [])
    .map((exp, idx) => ({ exp, idx, normDate: normalizeDateOrRaw(exp.date) }))
    .filter(({ exp }) => exp.category === 'Market' && Number(exp.singlePrice) > 0)
    .sort((a, b) => {
      const dateCmp = a.normDate.localeCompare(b.normDate);
      if (dateCmp !== 0) return dateCmp;
      return a.idx - b.idx;
    });

  sortedExpenses.forEach(({ exp, normDate }) => {
    const displayName = (exp.itemName || '').trim();
    const trimmedName = displayName.toLowerCase();
    if (!trimmedName) return;
    const displayUnit = (exp.measurement || '').trim();
    const trimmedUnit = displayUnit.toLowerCase();
    const seriesKey = `${trimmedName}||${trimmedUnit}`;

    const currentPrice = Number(exp.singlePrice) || 0;
    const prevEntry = itemLastPrices.get(seriesKey);

    // Always remember this purchase's price and date before any daily-view month filtering
    itemLastPrices.set(seriesKey, { price: currentPrice, date: normDate });

    const ym = getEthiopianYearMonth(normDate) || normDate.substring(0, 7);
    if (view === 'daily' && ym !== targetYM) return;

    const bucketKey = view === 'monthly' ? normDate.substring(0, 7) : normDate;
    if (!volatilityStats[bucketKey]) {
      volatilityStats[bucketKey] = {
        incTotal: 0,
        incCount: 0,
        decTotal: 0,
        decCount: 0,
        comparisons: [],
      };
    }

    if (prevEntry !== undefined) {
      const prevPrice = prevEntry.price;
      const diff = currentPrice - prevPrice;
      let pct = 0;
      if (prevPrice !== 0) {
        pct = (diff / prevPrice) * 100;
      } else if (diff > 0) {
        pct = 100;
      }

      if (pct > 0) {
        volatilityStats[bucketKey].incTotal += pct;
        volatilityStats[bucketKey].incCount += 1;
        volatilityStats[bucketKey].comparisons.push({
          itemName: displayName,
          measurement: displayUnit,
          prevPrice,
          prevDate: prevEntry.date,
          newPrice: currentPrice,
          date: normDate,
          changeBirr: diff,
          changePct: pct,
          direction: 'rising',
        });
      } else if (pct < 0) {
        volatilityStats[bucketKey].decTotal += Math.abs(pct);
        volatilityStats[bucketKey].decCount += 1;
        volatilityStats[bucketKey].comparisons.push({
          itemName: displayName,
          measurement: displayUnit,
          prevPrice,
          prevDate: prevEntry.date,
          newPrice: currentPrice,
          date: normDate,
          changeBirr: diff,
          changePct: pct,
          direction: 'falling',
        });
      }
    }
  });

  return Object.keys(volatilityStats)
    .sort()
    .filter((k) => volatilityStats[k].incCount > 0 || volatilityStats[k].decCount > 0)
    .map((k) => ({
      name: k,
      displayName: view === 'monthly' ? k : k.split('-').slice(1).join('/'),
      inflation: volatilityStats[k].incCount
        ? parseFloat((volatilityStats[k].incTotal / volatilityStats[k].incCount).toFixed(1))
        : null,
      deflation: volatilityStats[k].decCount
        ? parseFloat((volatilityStats[k].decTotal / volatilityStats[k].decCount).toFixed(1))
        : null,
      comparisons: volatilityStats[k].comparisons,
    }));
};
