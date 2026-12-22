import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ChevronRight,
  ClipboardCheck,
  DollarSign,
  Package,
  Search,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AppData,
  Command,
  Expense,
  IncomeItem,
  Manpower,
  ManpowerType,
  Refund,
  StoreItem,
  StoreOrder,
  Subsidy,
  Transfer,
} from '../types';
import {
  getEthiopianYearMonth,
  isManpowerInMonth,
  normalizeEthiopianDateString,
} from '../services/db';
import {
  getCreditAmount,
  getCreditDays,
  getDailyRate,
  isCreditCancelled,
  isCreditEater,
} from '../services/creditEaters';
import {
  ETHIOPIAN_MONTHS,
  ETHIOPIAN_MONTHS_AMHARIC,
  formatEthiopianDate,
  getCurrentEthiopianDate,
  getDaysInEthiopianMonth,
  isSameMonth,
} from '../services/ethiopianDate';
import { useLanguage } from '../contexts/LanguageContext';
import CustomSelect from './CustomSelect';
import ViewerAudit, { ViewerAuditTab } from './ViewerAudit';

interface ViewerFinderProps {
  isOpen: boolean;
  onClose: () => void;
  data: AppData | null;
  defaultMonth: string;
  defaultYear: string;
}

type CategoryId = 'home' | 'manpower' | 'income' | 'expenses' | 'store' | 'prices' | 'audits';
type IncomeTab = 'sales' | 'subsidies' | 'transfers';
type SubsidyFilter = 'ALL' | 'Financial' | 'Food';
type ExpensesTab = 'expenses' | 'refunds';
type ExpenseCategoryFilter = 'ALL' | 'Market' | 'Wage' | 'Other';
type ExpenseSort = 'high' | 'low';
type StoreTab = 'inventory' | 'transfer' | 'orders';
type OrderStatusFilter = 'ALL' | 'Pending' | 'Completed';
type PeriodStatus = 'current' | 'finished' | 'upcoming' | 'unknown';

const TYPE_OPTIONS: Array<{ value: ManpowerType; labelKey: string }> = [
  { value: ManpowerType.PAYROLL, labelKey: 'Payroll' },
  { value: ManpowerType.FULL_CASH, labelKey: 'vf_typeFullCash' },
  { value: ManpowerType.HALF_CASH, labelKey: 'vf_typeHalfCash' },
  { value: ManpowerType.TRANSIENT, labelKey: 'vf_typeTransient' },
  { value: ManpowerType.PENSION, labelKey: 'vf_typePension' },
  { value: ManpowerType.OTHERS, labelKey: 'vf_typeOthers' },
];

const COMMAND_OPTIONS: Array<{ value: Command; labelKey: string }> = [
  { value: Command.AF, labelKey: 'vf_cmdAirForce' },
  { value: Command.GF, labelKey: 'vf_cmdGroundForce' },
  { value: Command.NV, labelKey: 'vf_cmdNavy' },
  { value: Command.SF, labelKey: 'vf_cmdSpecialForce' },
  { value: Command.COMMANDO, labelKey: 'vf_cmdCommando' },
  { value: Command.CIVIL, labelKey: 'vf_cmdCivil' },
  { value: Command.OTHERS, labelKey: 'vf_cmdOthers' },
];

const TYPE_LABEL_MAP: Record<string, string> = {
  [ManpowerType.PAYROLL]: 'Payroll',
  [ManpowerType.FULL_CASH]: 'vf_typeFullCash',
  [ManpowerType.HALF_CASH]: 'vf_typeHalfCash',
  [ManpowerType.TRANSIENT]: 'vf_typeTransient',
  [ManpowerType.PENSION]: 'vf_typePension',
  [ManpowerType.OTHERS]: 'vf_typeOthers',
};

const COMMAND_LABEL_MAP: Record<string, string> = {
  [Command.AF]: 'vf_cmdAirForce',
  [Command.GF]: 'vf_cmdGroundForce',
  [Command.NV]: 'vf_cmdNavy',
  [Command.SF]: 'vf_cmdSpecialForce',
  [Command.COMMANDO]: 'vf_cmdCommando',
  [Command.CIVIL]: 'vf_cmdCivil',
  [Command.OTHERS]: 'vf_cmdOthers',
};

const normalizeNameSearch = (value: string): string =>
  (value || '').toLowerCase().replace(/\s+/g, '');

const normalizeText = (value: string | undefined | null): string =>
  (value || '').trim().toLowerCase();

const getRecordedManpowerAmount = (m: Manpower): number => Number(m.amount) || 0;

const getPeriodStatus = (m: Manpower, todayEth: string): PeriodStatus => {
  const start = normalizeEthiopianDateString(m.startDate);
  const end = normalizeEthiopianDateString(m.endDate);
  if (!start && !end) return 'unknown';
  if (end && end < todayEth) return 'finished';
  if (start && start > todayEth) return 'upcoming';
  return 'current';
};

const normalizeDateOrRaw = (dateStr: string): string =>
  normalizeEthiopianDateString(dateStr) || (dateStr || '').trim();

const matchesSelectedMonth = (dateStr: string, year: string, month: string): boolean =>
  isSameMonth(normalizeDateOrRaw(dateStr), `${year}-${month}-01`);

const getDayOfMonth = (dateStr: string): number | null => {
  const norm = normalizeDateOrRaw(dateStr);
  const parts = norm.split('-');
  if (parts.length !== 3) return null;
  const day = parseInt(parts[2], 10);
  return Number.isFinite(day) && day >= 1 ? day : null;
};

const getExpenseCost = (e: Expense): number => {
  if (e.category === 'Market') {
    return Number(e.amount || 0) * Number(e.singlePrice || 0);
  }
  return Number(e.amount || 0);
};

const getExpenseBuyers = (e: Expense): string[] => {
  if (!Array.isArray(e.buyers)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  e.buyers.forEach((b) => {
    const name = (typeof b === 'string' ? b : b?.name || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(name);
  });
  return result;
};

const getMonthDisplayName = (monthName: string, language: 'en' | 'am'): string => {
  const idx = ETHIOPIAN_MONTHS.findIndex(
    (m) => m.toLowerCase() === (monthName || '').trim().toLowerCase()
  );
  if (idx >= 0) {
    return language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[idx] : ETHIOPIAN_MONTHS[idx];
  }
  return monthName || '—';
};

const formatNum = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
};

const isValidYearMonth = (ym: string | null): ym is string => {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return false;
  const m = parseInt(ym.slice(5, 7), 10);
  return m >= 1 && m <= 13;
};

const expandPeriodYearMonths = (startDate?: string, endDate?: string): string[] => {
  const sYM = startDate ? getEthiopianYearMonth(startDate) : null;
  const eYM = endDate ? getEthiopianYearMonth(endDate) : null;
  const sOk = isValidYearMonth(sYM);
  const eOk = isValidYearMonth(eYM);
  if (sOk && eOk) {
    let lowY = parseInt(sYM.slice(0, 4), 10);
    let lowM = parseInt(sYM.slice(5, 7), 10);
    let highY = parseInt(eYM.slice(0, 4), 10);
    let highM = parseInt(eYM.slice(5, 7), 10);
    if (lowY > highY || (lowY === highY && lowM > highM)) {
      [lowY, highY] = [highY, lowY];
      [lowM, highM] = [highM, lowM];
    }
    const out: string[] = [];
    let y = lowY;
    let m = lowM;
    let guard = 0;
    while ((y < highY || (y === highY && m <= highM)) && guard < 120) {
      out.push(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`);
      m += 1;
      if (m > 13) {
        m = 1;
        y += 1;
      }
      guard += 1;
    }
    return out;
  }
  if (sOk) return [sYM];
  if (eOk) return [eYM];
  return [];
};

interface GroupedMoneyLine {
  key: string;
  kind: 'item' | 'person' | 'record';
  label?: string;
  unitLabel?: string;
  count: number;
  unitAmount: number;
  subtotal: number;
}

const buildItemPriceGroups = (
  rows: Array<{ itemName: string; measurement: string; qty: number; unitPrice: number }>
): GroupedMoneyLine[] => {
  const map = new Map<
    string,
    { label: string; unitLabel: string; count: number; unitAmount: number; subtotal: number }
  >();
  rows.forEach(({ itemName, measurement, qty, unitPrice }) => {
    const label = (itemName || '—').trim() || '—';
    const unitLabel = (measurement || '').trim();
    const q = Number(qty || 0);
    const p = Number(unitPrice || 0);
    const sub = q * p;
    const key = `i:${label.toLowerCase()}||${unitLabel.toLowerCase()}||${p}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += q;
      existing.subtotal += sub;
    } else {
      map.set(key, { label, unitLabel, count: q, unitAmount: p, subtotal: sub });
    }
  });
  return Array.from(map.entries())
    .map(([key, g]) => ({ key, kind: 'item' as const, ...g }))
    .sort((a, b) => a.label!.localeCompare(b.label!) || a.unitAmount - b.unitAmount);
};

const buildAmountCountGroups = (
  amounts: number[],
  kind: 'person' | 'record' = 'record'
): GroupedMoneyLine[] => {
  const map = new Map<number, { count: number; unitAmount: number; subtotal: number }>();
  amounts.forEach((raw) => {
    const amt = Number(raw || 0);
    const existing = map.get(amt);
    if (existing) {
      existing.count += 1;
      existing.subtotal += amt;
    } else {
      map.set(amt, { count: 1, unitAmount: amt, subtotal: amt });
    }
  });
  return Array.from(map.values())
    .sort((a, b) => a.unitAmount - b.unitAmount)
    .map((g) => ({ key: `a:${kind}:${g.unitAmount}`, kind, ...g }));
};

const buildItemQtyGroups = (
  rows: Array<{ itemName: string; measurement: string; amount: number }>
): Array<{ key: string; itemName: string; measurement: string; count: number; totalQty: number }> => {
  const map = new Map<
    string,
    { itemName: string; measurement: string; count: number; totalQty: number }
  >();
  rows.forEach((row) => {
    const name = (row.itemName || '—').trim() || '—';
    const unit = (row.measurement || '').trim();
    const key = `${name.toLowerCase()}||${unit.toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.totalQty += Number(row.amount || 0);
    } else {
      map.set(key, {
        itemName: name,
        measurement: unit,
        count: 1,
        totalQty: Number(row.amount || 0),
      });
    }
  });
  return Array.from(map.entries())
    .map(([key, v]) => ({ key, ...v }))
    .sort((a, b) => a.itemName.localeCompare(b.itemName));
};

const ViewerFinder: React.FC<ViewerFinderProps> = ({
  isOpen,
  onClose,
  data,
  defaultMonth,
  defaultYear,
}) => {
  const { t, language } = useLanguage();

  const manpower: Manpower[] = data?.manpower || [];
  const incomeItems: IncomeItem[] = data?.incomeItems || [];
  const subsidies: Subsidy[] = data?.subsidies || [];
  const transfers: Transfer[] = data?.transfers || [];
  const expenses: Expense[] = data?.expenses || [];
  const refunds: Refund[] = data?.refunds || [];
  const storeItems: StoreItem[] = data?.storeItems || [];
  const storeOrders: StoreOrder[] = data?.storeOrders || [];

  const [category, setCategory] = useState<CategoryId>('home');
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);

  // Manpower state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedCommand, setSelectedCommand] = useState<string>('ALL');
  const [activePersonId, setActivePersonId] = useState<string | null>(null);
  const [suppressAutoDetail, setSuppressAutoDetail] = useState<boolean>(false);

  // Income state
  const [incomeTab, setIncomeTab] = useState<IncomeTab>('sales');
  const [incomeSearch, setIncomeSearch] = useState<string>('');
  const [subsidyFilter, setSubsidyFilter] = useState<SubsidyFilter>('ALL');
  const [incomeFromDay, setIncomeFromDay] = useState<string>('');
  const [incomeToDay, setIncomeToDay] = useState<string>('');

  // Expenses & Refunds state
  const [expensesTab, setExpensesTab] = useState<ExpensesTab>('expenses');
  const [expCategory, setExpCategory] = useState<ExpenseCategoryFilter>('ALL');
  const [expBuyerQuery, setExpBuyerQuery] = useState<string>('');
  const [expItemQuery, setExpItemQuery] = useState<string>('');
  const [expDayFilter, setExpDayFilter] = useState<string>('');
  const [expSort, setExpSort] = useState<ExpenseSort>('high');
  const [refundSearch, setRefundSearch] = useState<string>('');

  // Store state
  const [storeTab, setStoreTab] = useState<StoreTab>('inventory');
  const [storeSearch, setStoreSearch] = useState<string>('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatusFilter>('ALL');

  // Price Changes state
  const [priceSearch, setPriceSearch] = useState<string>('');
  const [priceScope, setPriceScope] = useState<'thisMonth' | 'untilMonth'>('thisMonth');
  const [priceDirection, setPriceDirection] = useState<'ALL' | 'rising' | 'falling' | 'unchanged'>('ALL');
  const [priceSort, setPriceSort] = useState<'extraCost' | 'pct' | 'name'>('extraCost');
  const [selectedPriceItemKey, setSelectedPriceItemKey] = useState<string | null>(null);
  const priceCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Audit viewer state (local to popup; never mutates DateContext)
  const [auditTab, setAuditTab] = useState<ViewerAuditTab>('automated');

  // History / phone Back button state machine (1:1 invariant: depth 1=home, 2=section, 3=detail/chart)
  const vfDepthRef = useRef<number>(0);
  const vfClosingViaHistoryRef = useRef<boolean>(false);
  const pendingAfterCloseRef = useRef<(() => void) | null>(null);
  const isOpenRef = useRef<boolean>(isOpen);
  const onCloseRef = useRef<() => void>(onClose);
  isOpenRef.current = isOpen;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    setCategory('home');
    setSelectedMonth(defaultMonth.padStart(2, '0'));
    setSelectedYear(defaultYear);

    setSearchQuery('');
    setSelectedType('ALL');
    setSelectedCommand('ALL');
    setActivePersonId(null);
    setSuppressAutoDetail(false);

    setIncomeTab('sales');
    setIncomeSearch('');
    setSubsidyFilter('ALL');
    setIncomeFromDay('');
    setIncomeToDay('');

    setExpensesTab('expenses');
    setExpCategory('ALL');
    setExpBuyerQuery('');
    setExpItemQuery('');
    setExpDayFilter('');
    setExpSort('high');
    setRefundSearch('');

    setStoreTab('inventory');
    setStoreSearch('');
    setOrderStatusFilter('ALL');

    setPriceSearch('');
    setPriceScope('thisMonth');
    setPriceDirection('ALL');
    setPriceSort('extraCost');
    setSelectedPriceItemKey(null);

    setAuditTab('automated');
  }, [isOpen, defaultMonth, defaultYear]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Push initial history entry when popup opens (depth 1 = category home)
    vfClosingViaHistoryRef.current = false;
    pendingAfterCloseRef.current = null;
    vfDepthRef.current = 1;
    window.history.pushState({ armsVF: true, depth: 1 }, '', window.location.href);

    const handlePopState = () => {
      if (vfClosingViaHistoryRef.current) {
        vfClosingViaHistoryRef.current = false;
        vfDepthRef.current = 0;
        const after = pendingAfterCloseRef.current;
        pendingAfterCloseRef.current = null;
        if (after) after();
        return;
      }
      if (!isOpenRef.current) return;

      const nextDepth = Math.max(0, vfDepthRef.current - 1);
      vfDepthRef.current = nextDepth;

      if (nextDepth >= 2) {
        setActivePersonId(null);
        setSuppressAutoDetail(true);
        setSelectedPriceItemKey(null);
      } else if (nextDepth === 1) {
        setActivePersonId(null);
        setSuppressAutoDetail(false);
        setSelectedPriceItemKey(null);
        setCategory('home');
      } else {
        setActivePersonId(null);
        setSuppressAutoDetail(false);
        setSelectedPriceItemKey(null);
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Reset day filters if month/year changes so filters don't hide everything unexpectedly
  useEffect(() => {
    setIncomeFromDay('');
    setIncomeToDay('');
    setExpDayFilter('');
  }, [selectedMonth, selectedYear]);

  // Allow auto-detail again when manpower search or filters change
  useEffect(() => {
    setSuppressAutoDetail(false);
  }, [searchQuery, selectedType, selectedCommand, selectedMonth, selectedYear]);

  const todayEth = useMemo(() => getCurrentEthiopianDate(), []);

  // Build available years & months strictly from loaded records.
  // Transfers NEVER add years; they only add months inside years that already have other records.
  const availablePeriods = useMemo(() => {
    const datedMonthsByYear = new Map<string, Set<string>>();
    const addYearMonth = (ym: string) => {
      if (!isValidYearMonth(ym)) return;
      const y = ym.slice(0, 4);
      const m = ym.slice(5, 7);
      let set = datedMonthsByYear.get(y);
      if (!set) {
        set = new Set<string>();
        datedMonthsByYear.set(y, set);
      }
      set.add(m);
    };
    const addDate = (dateStr?: string) => {
      if (!dateStr) return;
      const ym = getEthiopianYearMonth(dateStr);
      if (ym) addYearMonth(ym);
    };

    manpower.forEach((m) => {
      expandPeriodYearMonths(m.startDate, m.endDate).forEach(addYearMonth);
    });
    incomeItems.forEach((i) => addDate(i.date));
    subsidies.forEach((s) => addDate(s.date));
    expenses.forEach((e) => addDate(e.date));
    refunds.forEach((r) => addDate(r.stopDate));
    storeItems.forEach((i) => addDate(i.date));
    storeOrders.forEach((o) => addDate(o.date));

    const transferMonthNums = new Set<string>();
    transfers.forEach((tr) => {
      const idx = ETHIOPIAN_MONTHS.findIndex(
        (name) => name.toLowerCase() === (tr.dateTo || '').trim().toLowerCase()
      );
      if (idx >= 0) {
        transferMonthNums.add(String(idx + 1).padStart(2, '0'));
      }
    });

    const fallbackYear = String(defaultYear || todayEth.split('-')[0] || '2018');
    const fallbackMonth = String(defaultMonth || todayEth.split('-')[1] || '01').padStart(2, '0');

    if (datedMonthsByYear.size === 0) {
      return {
        years: [fallbackYear],
        monthsByYear: new Map<string, string[]>([[fallbackYear, [fallbackMonth]]]),
      };
    }

    const years = Array.from(datedMonthsByYear.keys()).sort((a, b) => Number(a) - Number(b));
    const monthsByYear = new Map<string, string[]>();
    years.forEach((y) => {
      const set = new Set(datedMonthsByYear.get(y));
      transferMonthNums.forEach((m) => set.add(m));
      monthsByYear.set(
        y,
        Array.from(set).sort((a, b) => Number(a) - Number(b))
      );
    });

    return { years, monthsByYear };
  }, [
    manpower,
    incomeItems,
    subsidies,
    expenses,
    refunds,
    storeItems,
    storeOrders,
    transfers,
    defaultYear,
    defaultMonth,
    todayEth,
  ]);

  const yearOptions = availablePeriods.years;

  const monthOptions = useMemo(() => {
    const names = language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC : ETHIOPIAN_MONTHS;
    const months = availablePeriods.monthsByYear.get(selectedYear) || [];
    return months.map((m) => {
      const idx = parseInt(m, 10) - 1;
      const name = names[idx] || m;
      return { value: m, label: `${idx + 1}. ${name}` };
    });
  }, [availablePeriods, selectedYear, language]);

  // Fall back to the nearest available year/month if the selected value is unavailable
  useEffect(() => {
    if (availablePeriods.years.length === 0) return;
    let targetYear = selectedYear;
    if (!availablePeriods.years.includes(selectedYear)) {
      const curY = parseInt(selectedYear, 10) || parseInt(defaultYear, 10) || 0;
      targetYear = availablePeriods.years.reduce((best, cand) => {
        const dCand = Math.abs(parseInt(cand, 10) - curY);
        const dBest = Math.abs(parseInt(best, 10) - curY);
        return dCand < dBest ? cand : best;
      }, availablePeriods.years[0]);
      setSelectedYear(targetYear);
      return;
    }

    const validMonths = availablePeriods.monthsByYear.get(targetYear) || [];
    if (validMonths.length > 0 && !validMonths.includes(selectedMonth)) {
      const curM = parseInt(selectedMonth, 10) || parseInt(defaultMonth, 10) || 1;
      const nearestMonth = validMonths.reduce((best, cand) => {
        const dCand = Math.abs(parseInt(cand, 10) - curM);
        const dBest = Math.abs(parseInt(best, 10) - curM);
        return dCand < dBest ? cand : best;
      }, validMonths[0]);
      setSelectedMonth(nearestMonth);
    }
  }, [availablePeriods, selectedYear, selectedMonth, defaultYear, defaultMonth]);

  const daysInSelectedMonth = useMemo(
    () => getDaysInEthiopianMonth(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const dayOptions = useMemo(
    () => Array.from({ length: daysInSelectedMonth }, (_, i) => String(i + 1)),
    [daysInSelectedMonth]
  );

  // --- MANPOWER COMPUTATIONS (recorded amounts & Audit single-month ownership) ---
  const manpowerDailyRate = useMemo(
    () => getDailyRate(data || ({ manpower: [] } as AppData), selectedYear, selectedMonth),
    [data, selectedYear, selectedMonth]
  );

  const hasActiveCreditInMonth = useMemo(
    () =>
      manpower.some(
        (m) => isManpowerInMonth(m, selectedYear, selectedMonth) && isCreditEater(m) && !isCreditCancelled(m)
      ),
    [manpower, selectedYear, selectedMonth]
  );

  useEffect(() => {
    if (selectedType === 'UNPAID' && !hasActiveCreditInMonth) {
      setSelectedType('ALL');
    }
  }, [selectedType, hasActiveCreditInMonth]);

  const formatCreditRate = (rate: number): string =>
    rate.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const filteredManpower = useMemo(() => {
    const rawQ = searchQuery.trim();
    const normQ = normalizeNameSearch(rawQ);
    const cleanedNumeric = rawQ.replace(/,/g, '');
    const numericQuery = /^\d+(?:\.\d+)?$/.test(cleanedNumeric) ? Number(cleanedNumeric) : null;

    return manpower.filter((m) => {
      if (!isManpowerInMonth(m, selectedYear, selectedMonth)) return false;
      if (selectedType === 'UNPAID') {
        if (!isCreditEater(m) || isCreditCancelled(m)) return false;
      } else if (selectedType !== 'ALL' && m.type !== selectedType) {
        return false;
      }
      if (selectedCommand !== 'ALL' && m.command !== selectedCommand) return false;

      if (rawQ) {
        const first = normalizeNameSearch(m.firstName);
        const last = normalizeNameSearch(m.lastName);
        const full = first + last;
        const reverse = last + first;
        const nameMatch =
          Boolean(normQ) &&
          (first.includes(normQ) || last.includes(normQ) || full.includes(normQ) || reverse.includes(normQ));
        const amountMatch = numericQuery !== null && getRecordedManpowerAmount(m) === numericQuery;
        if (!nameMatch && !amountMatch) return false;
      }

      return true;
    });
  }, [manpower, selectedYear, selectedMonth, selectedType, selectedCommand, searchQuery]);

  const summary = useMemo(() => {
    let totalAmount = 0;
    let activeCreditCount = 0;
    let activeCreditAmount = 0;
    const groupMap = new Map<number, { amount: number; count: number }>();
    const typeMap = new Map<string, { type: string; count: number; total: number }>();

    filteredManpower.forEach((m) => {
      const amt = getRecordedManpowerAmount(m);
      totalAmount += amt;

      if (isCreditEater(m)) {
        if (!isCreditCancelled(m)) {
          activeCreditCount += 1;
          if (manpowerDailyRate.rateKnown) {
            activeCreditAmount += getCreditAmount(m, manpowerDailyRate.rate, todayEth) ?? 0;
          }
        }
      } else {
        const existingGroup = groupMap.get(amt);
        if (existingGroup) {
          existingGroup.count += 1;
        } else {
          groupMap.set(amt, { amount: amt, count: 1 });
        }
      }

      const existingType = typeMap.get(m.type);
      if (existingType) {
        existingType.count += 1;
        existingType.total += amt;
      } else {
        typeMap.set(m.type, { type: m.type, count: 1, total: amt });
      }
    });

    const groups = Array.from(groupMap.values()).sort((a, b) => a.amount - b.amount);
    const typeBreakdown = Array.from(typeMap.values()).sort((a, b) => b.total - a.total);

    return {
      count: filteredManpower.length,
      totalAmount,
      activeCreditCount,
      activeCreditAmount: manpowerDailyRate.rateKnown ? activeCreditAmount : null,
      groups,
      typeBreakdown,
    };
  }, [filteredManpower, manpowerDailyRate, todayEth]);

  useEffect(() => {
    if (activePersonId && !filteredManpower.some((m) => m.id === activePersonId)) {
      setActivePersonId(null);
    }
  }, [filteredManpower, activePersonId]);

  // --- INCOME COMPUTATIONS ---
  const inDayRange = (dateStr: string, fromStr: string, toStr: string): boolean => {
    if (!fromStr && !toStr) return true;
    const day = getDayOfMonth(dateStr);
    if (day === null) return false;
    const fromDay = fromStr ? parseInt(fromStr, 10) : null;
    const toDay = toStr ? parseInt(toStr, 10) : null;
    if (fromDay !== null && toDay !== null) {
      const low = Math.min(fromDay, toDay);
      const high = Math.max(fromDay, toDay);
      return day >= low && day <= high;
    }
    if (fromDay !== null) return day >= fromDay;
    if (toDay !== null) return day <= toDay;
    return true;
  };

  const filteredSales = useMemo(() => {
    const q = normalizeText(incomeSearch);
    return incomeItems
      .filter((item) => {
        if (!matchesSelectedMonth(item.date, selectedYear, selectedMonth)) return false;
        if (!inDayRange(item.date, incomeFromDay, incomeToDay)) return false;
        if (q) {
          const hay = `${item.name || ''} ${item.description || ''} ${item.measurement || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => normalizeDateOrRaw(b.date).localeCompare(normalizeDateOrRaw(a.date)));
  }, [incomeItems, selectedYear, selectedMonth, incomeFromDay, incomeToDay, incomeSearch]);

  const salesSummary = useMemo(() => {
    const total = filteredSales.reduce(
      (acc, i) => acc + Number(i.amount || 0) * Number(i.singlePrice || 0),
      0
    );
    const groups = buildItemPriceGroups(
      filteredSales.map((i) => ({
        itemName: i.name || '—',
        measurement: i.measurement || '',
        qty: Number(i.amount || 0),
        unitPrice: Number(i.singlePrice || 0),
      }))
    );
    return { count: filteredSales.length, total, groups };
  }, [filteredSales]);

  const filteredSubsidies = useMemo(() => {
    const q = normalizeText(incomeSearch);
    return subsidies
      .filter((sub) => {
        if (!matchesSelectedMonth(sub.date, selectedYear, selectedMonth)) return false;
        if (!inDayRange(sub.date, incomeFromDay, incomeToDay)) return false;
        if (subsidyFilter !== 'ALL' && sub.type !== subsidyFilter) return false;
        if (q) {
          const hay = `${sub.itemName || ''} ${sub.source || ''} ${sub.description || ''} ${sub.measurement || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => normalizeDateOrRaw(b.date).localeCompare(normalizeDateOrRaw(a.date)));
  }, [subsidies, selectedYear, selectedMonth, incomeFromDay, incomeToDay, subsidyFilter, incomeSearch]);

  const subsidiesSummary = useMemo(() => {
    const financialRows = filteredSubsidies.filter((s) => s.type === 'Financial');
    const foodRows = filteredSubsidies.filter((s) => s.type === 'Food');

    const financialTotal = financialRows.reduce((acc, s) => acc + Number(s.amount || 0), 0);
    const financialGroups = buildAmountCountGroups(
      financialRows.map((s) => Number(s.amount || 0)),
      'record'
    );

    const foodGroups = buildItemQtyGroups(
      foodRows.map((s) => ({
        itemName: s.itemName || s.source || '—',
        measurement: s.measurement || '',
        amount: Number(s.amount || 0),
      }))
    );

    return {
      totalCount: filteredSubsidies.length,
      financialCount: financialRows.length,
      financialTotal,
      financialGroups,
      foodCount: foodRows.length,
      foodGroups,
    };
  }, [filteredSubsidies]);

  const filteredTransfers = useMemo(() => {
    const selectedMonthIndex = parseInt(selectedMonth, 10) - 1;
    const selectedMonthName = ETHIOPIAN_MONTHS[selectedMonthIndex] || '';
    const q = normalizeText(incomeSearch);
    return transfers.filter((tr) => {
      if (tr.dateTo !== selectedMonthName) return false;
      if (q) {
        const hay = `${tr.dateFrom || ''} ${tr.dateTo || ''} ${tr.description || ''} ${getMonthDisplayName(tr.dateFrom, 'am')} ${getMonthDisplayName(tr.dateTo, 'am')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transfers, selectedMonth, incomeSearch]);

  const transfersSummary = useMemo(() => {
    const total = filteredTransfers.reduce((acc, tr) => acc + Number(tr.amount || 0), 0);
    const groups = buildAmountCountGroups(
      filteredTransfers.map((tr) => Number(tr.amount || 0)),
      'record'
    );
    return { count: filteredTransfers.length, total, groups };
  }, [filteredTransfers]);

  // --- EXPENSES & REFUNDS COMPUTATIONS ---
  const monthExpenses = useMemo(
    () => expenses.filter((e) => matchesSelectedMonth(e.date, selectedYear, selectedMonth)),
    [expenses, selectedYear, selectedMonth]
  );

  const monthBuyerOptions = useMemo(() => {
    const map = new Map<string, string>();
    monthExpenses.forEach((e) => {
      getExpenseBuyers(e).forEach((name) => {
        const key = name.toLowerCase();
        if (!map.has(key)) map.set(key, name);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [monthExpenses]);

  const monthExpenseDays = useMemo(() => {
    const set = new Set<string>();
    monthExpenses.forEach((e) => {
      const norm = normalizeDateOrRaw(e.date);
      if (norm) set.add(norm);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [monthExpenses]);

  const filteredExpenses = useMemo(() => {
    const buyerQ = normalizeText(expBuyerQuery);
    const itemQ = normalizeText(expItemQuery);

    const list = monthExpenses.filter((e) => {
      if (expCategory !== 'ALL' && e.category !== expCategory) return false;
      if (expDayFilter && normalizeDateOrRaw(e.date) !== expDayFilter) return false;

      if (buyerQ) {
        const buyers = getExpenseBuyers(e);
        if (!buyers.some((b) => b.toLowerCase().includes(buyerQ))) return false;
      }

      if (itemQ) {
        let hay = '';
        if (expCategory === 'Market') {
          hay = (e.itemName || '').toLowerCase();
        } else if (expCategory === 'Wage') {
          hay = `${e.workerName || ''} ${e.reason || ''}`.toLowerCase();
        } else if (expCategory === 'Other') {
          hay = (e.description || '').toLowerCase();
        } else {
          hay = `${e.itemName || ''} ${e.workerName || ''}`.toLowerCase();
        }
        if (!hay.includes(itemQ)) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      const costDiff = getExpenseCost(b) - getExpenseCost(a);
      if (costDiff !== 0) return expSort === 'high' ? costDiff : -costDiff;
      return normalizeDateOrRaw(b.date).localeCompare(normalizeDateOrRaw(a.date));
    });
  }, [monthExpenses, expCategory, expDayFilter, expBuyerQuery, expItemQuery, expSort]);

  const expensesSummary = useMemo(() => {
    let totalCost = 0;
    const catTotals: Record<'Market' | 'Wage' | 'Other', { count: number; total: number }> = {
      Market: { count: 0, total: 0 },
      Wage: { count: 0, total: 0 },
      Other: { count: 0, total: 0 },
    };

    const groupedMap = new Map<string, GroupedMoneyLine>();

    filteredExpenses.forEach((e) => {
      const cost = getExpenseCost(e);
      totalCost += cost;
      catTotals[e.category].count += 1;
      catTotals[e.category].total += cost;

      if (e.category === 'Market' && Number(e.singlePrice || 0) > 0) {
        const label = (e.itemName || '—').trim() || '—';
        const unitLabel = (e.measurement || '').trim();
        const unitPrice = Number(e.singlePrice || 0);
        const qty = Number(e.amount || 0);
        const key = `i:${label.toLowerCase()}||${unitLabel.toLowerCase()}||${unitPrice}`;
        const existing = groupedMap.get(key);
        if (existing) {
          existing.count += qty;
          existing.subtotal += cost;
        } else {
          groupedMap.set(key, {
            key,
            kind: 'item',
            label,
            unitLabel,
            count: qty,
            unitAmount: unitPrice,
            subtotal: cost,
          });
        }
      } else {
        const rawLabel =
          e.category === 'Wage'
            ? (e.workerName || e.reason || '').trim()
            : (e.itemName || e.reason || '').trim();
        const key = `r:${rawLabel.toLowerCase()}||${cost}`;
        const existing = groupedMap.get(key);
        if (existing) {
          existing.count += 1;
          existing.subtotal += cost;
        } else {
          groupedMap.set(key, {
            key,
            kind: 'record',
            label: rawLabel || undefined,
            count: 1,
            unitAmount: cost,
            subtotal: cost,
          });
        }
      }
    });

    const groups = Array.from(groupedMap.values()).sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'item' ? -1 : 1;
      const lbl = (a.label || '').localeCompare(b.label || '');
      if (lbl !== 0) return lbl;
      return a.unitAmount - b.unitAmount;
    });
    return {
      count: filteredExpenses.length,
      totalCost,
      catTotals,
      groups,
    };
  }, [filteredExpenses]);

  const buyerPanelData = useMemo(() => {
    const buyerQ = normalizeText(expBuyerQuery);
    if (!buyerQ) return null;

    const matchedBuyerNames = new Set<string>();
    const datesSet = new Set<string>();
    let totalSpent = 0;

    filteredExpenses.forEach((e) => {
      const normDate = normalizeDateOrRaw(e.date);
      if (normDate) datesSet.add(normDate);
      totalSpent += getExpenseCost(e);
      getExpenseBuyers(e).forEach((b) => {
        if (b.toLowerCase().includes(buyerQ)) matchedBuyerNames.add(b);
      });
    });

    const dates = Array.from(datesSet).sort((a, b) => a.localeCompare(b));
    const coBuyerSet = new Set<string>();
    const matchedKeys = new Set(Array.from(matchedBuyerNames).map((n) => n.toLowerCase()));

    if (datesSet.size > 0) {
      monthExpenses.forEach((e) => {
        const normDate = normalizeDateOrRaw(e.date);
        if (!datesSet.has(normDate)) return;
        getExpenseBuyers(e).forEach((b) => {
          if (!matchedKeys.has(b.toLowerCase())) {
            coBuyerSet.add(b);
          }
        });
      });
    }

    const itemsBought = filteredExpenses.map((e) => ({
      id: e.id,
      label:
        e.category === 'Market'
          ? e.itemName || e.description || t('vf_expCatMarket')
          : e.category === 'Wage'
            ? e.workerName || e.reason || t('vf_expCatWage')
            : e.itemName || e.reason || e.description || t('vf_expCatOther'),
      qty: e.category === 'Market' ? Number(e.amount || 0) : null,
      unit: e.category === 'Market' ? e.measurement || '' : '',
      cost: getExpenseCost(e),
    }));

    return {
      displayName: Array.from(matchedBuyerNames).join(', ') || expBuyerQuery.trim(),
      tripsCount: dates.length,
      dates,
      itemsBought,
      totalSpent,
      coBuyers: Array.from(coBuyerSet).sort((a, b) => a.localeCompare(b)),
    };
  }, [expBuyerQuery, filteredExpenses, monthExpenses, t]);

  const itemPanelData = useMemo(() => {
    const itemQ = normalizeText(expItemQuery);
    if (!itemQ) return null;

    const marketMatches = filteredExpenses.filter((e) => e.category === 'Market');
    const sourceRows = marketMatches.length > 0 ? marketMatches : filteredExpenses;

    const qtyByUnit = new Map<string, number>();
    let totalCost = 0;
    const datesSet = new Set<string>();
    const buyersSet = new Set<string>();
    const unitPricesSet = new Set<number>();

    sourceRows.forEach((e) => {
      totalCost += getExpenseCost(e);
      const normDate = normalizeDateOrRaw(e.date);
      if (normDate) datesSet.add(normDate);
      getExpenseBuyers(e).forEach((b) => buyersSet.add(b));

      if (e.category === 'Market') {
        const unit = (e.measurement || '').trim();
        qtyByUnit.set(unit, (qtyByUnit.get(unit) || 0) + Number(e.amount || 0));
        if (Number(e.singlePrice || 0) > 0) {
          unitPricesSet.add(Number(e.singlePrice || 0));
        }
      }
    });

    return {
      query: expItemQuery.trim(),
      hasMarketRows: marketMatches.length > 0,
      qtyTotals: Array.from(qtyByUnit.entries()).map(([unit, qty]) => ({ unit, qty })),
      totalCost,
      dates: Array.from(datesSet).sort((a, b) => a.localeCompare(b)),
      buyers: Array.from(buyersSet).sort((a, b) => a.localeCompare(b)),
      unitPrices: Array.from(unitPricesSet).sort((a, b) => a - b),
      count: sourceRows.length,
    };
  }, [expItemQuery, filteredExpenses]);

  const filteredRefunds = useMemo(() => {
    const q = normalizeText(refundSearch);
    return refunds
      .filter((r) => {
        if (!matchesSelectedMonth(r.stopDate, selectedYear, selectedMonth)) return false;
        if (q) {
          const cmdKey = COMMAND_LABEL_MAP[r.command];
          const cmdLabel = cmdKey ? t(cmdKey) : '';
          const hay = `${r.firstName || ''} ${r.lastName || ''} ${r.rank || ''} ${r.command || ''} ${cmdLabel} ${r.description || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => normalizeDateOrRaw(b.stopDate).localeCompare(normalizeDateOrRaw(a.stopDate)));
  }, [refunds, selectedYear, selectedMonth, refundSearch, t]);

  const refundsSummary = useMemo(() => {
    const total = filteredRefunds.reduce((acc, r) => acc + Number(r.amount || 0), 0);
    const groups = buildAmountCountGroups(
      filteredRefunds.map((r) => Number(r.amount || 0)),
      'person'
    );
    return { count: filteredRefunds.length, total, groups };
  }, [filteredRefunds]);

  // --- STORE COMPUTATIONS ---
  const filteredStoreItems = useMemo(() => {
    if (storeTab === 'orders') return [];
    const targetCategory = storeTab === 'inventory' ? 'inventory' : 'transfer';
    const q = normalizeText(storeSearch);
    return storeItems
      .filter((i) => {
        if (i.category !== targetCategory) return false;
        if (!matchesSelectedMonth(i.date, selectedYear, selectedMonth)) return false;
        if (q) {
          const hay = `${i.name || ''} ${i.description || ''} ${i.measurement || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => normalizeDateOrRaw(b.date).localeCompare(normalizeDateOrRaw(a.date)));
  }, [storeItems, storeTab, selectedYear, selectedMonth, storeSearch]);

  const storeItemsSummary = useMemo(() => {
    const total = filteredStoreItems.reduce(
      (acc, i) => acc + Number(i.amount || 0) * Number(i.singlePrice || 0),
      0
    );
    const groups = buildItemPriceGroups(
      filteredStoreItems.map((i) => ({
        itemName: i.name || '—',
        measurement: i.measurement || '',
        qty: Number(i.amount || 0),
        unitPrice: Number(i.singlePrice || 0),
      }))
    );
    return { count: filteredStoreItems.length, total, groups };
  }, [filteredStoreItems]);

  const filteredStoreOrders = useMemo(() => {
    const q = normalizeText(storeSearch);
    return storeOrders
      .filter((o) => {
        if (!matchesSelectedMonth(o.date, selectedYear, selectedMonth)) return false;
        if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
        if (q) {
          const hay = `${o.itemName || ''} ${o.buyerName || ''} ${o.description || ''} ${o.measurement || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => normalizeDateOrRaw(b.date).localeCompare(normalizeDateOrRaw(a.date)));
  }, [storeOrders, selectedYear, selectedMonth, orderStatusFilter, storeSearch]);

  const storeOrdersSummary = useMemo(() => {
    const pendingCount = filteredStoreOrders.filter((o) => o.status === 'Pending').length;
    const completedCount = filteredStoreOrders.filter((o) => o.status === 'Completed').length;
    const groupedItems = buildItemQtyGroups(
      filteredStoreOrders.map((o) => ({
        itemName: o.itemName || '—',
        measurement: o.measurement || '',
        amount: Number(o.amount || 0),
      }))
    );
    return {
      count: filteredStoreOrders.length,
      pendingCount,
      completedCount,
      groupedItems,
    };
  }, [filteredStoreOrders]);

  // --- PRICE CHANGES AUDIT COMPUTATIONS (SEPARATED BY ITEM + MEASUREMENT, BASELINE = FIRST PURCHASE) ---
  const priceAnalysis = useMemo(() => {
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
    expenses.forEach((e, idx) => {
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

    interface ImpactGroupLine {
      diff: number;
      qty: number;
      amount: number;
    }

    interface PriceAuditRow {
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
      history: Array<{
        date: string;
        label: string;
        price: number;
        qty: number;
        isLow: boolean;
        isHigh: boolean;
      }>;
    }

    const q = normalizeText(priceSearch);
    let singlePurchaseCount = 0;
    const allCompared: PriceAuditRow[] = [];
    const allRowsByKey = new Map<string, PriceAuditRow>();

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
      const inScope =
        priceScope === 'thisMonth'
          ? purchases.filter((p) => p.ym === targetYM)
          : purchases;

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
      const history = purchases.map((p) => {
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
      priceDirection === 'ALL' ? true : r.direction === priceDirection
    );

    visibleRows.sort((a, b) => {
      if (priceSort === 'extraCost') {
        if (priceScope === 'thisMonth' && a.boughtInMonth !== b.boughtInMonth) {
          return a.boughtInMonth ? -1 : 1;
        }
        return (
          b.extraCost - a.extraCost ||
          b.netPct - a.netPct ||
          a.itemName.localeCompare(b.itemName)
        );
      }
      if (priceSort === 'pct') {
        return Math.abs(b.netPct) - Math.abs(a.netPct) || b.extraCost - a.extraCost;
      }
      return (
        a.itemName.localeCompare(b.itemName) ||
        a.measurement.localeCompare(b.measurement)
      );
    });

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
    };
  }, [expenses, selectedYear, selectedMonth, priceSearch, priceScope, priceDirection, priceSort]);

  useEffect(() => {
    if (selectedPriceItemKey && !priceAnalysis.rows.some((r) => r.key === selectedPriceItemKey)) {
      setSelectedPriceItemKey(null);
    }
  }, [priceAnalysis, selectedPriceItemKey]);

  useEffect(() => {
    if (!selectedPriceItemKey || category !== 'prices') return;
    const raf = window.requestAnimationFrame(() => {
      priceCardRefs.current
        .get(selectedPriceItemKey)
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [selectedPriceItemKey, category]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isSingleResult = filteredManpower.length === 1;
  const selectedPerson = activePersonId
    ? filteredManpower.find((m) => m.id === activePersonId) || null
    : isSingleResult && !suppressAutoDetail
      ? filteredManpower[0]
      : null;

  const getTypeLabel = (typeVal: string): string => {
    const key = TYPE_LABEL_MAP[typeVal];
    return key ? t(key) : typeVal;
  };

  const getCommandLabel = (cmdVal: string): string => {
    const key = COMMAND_LABEL_MAP[cmdVal];
    return key ? t(key) : cmdVal;
  };

  const getExpenseCategoryLabel = (cat: Expense['category']): string => {
    if (cat === 'Market') return t('vf_expCatMarket');
    if (cat === 'Wage') return t('vf_expCatWage');
    return t('vf_expCatOther');
  };

  const personUnit = (n: number): string => (n === 1 ? t('vf_unitPerson') : t('vf_unitPeople'));
  const recordUnit = (n: number): string => (n === 1 ? t('vf_unitRecord') : t('vf_unitRecords'));
  const tripUnit = (n: number): string => (n === 1 ? t('vf_unitTrip') : t('vf_unitTrips'));
  const formatUnit = (unit?: string): string => {
    const trimmed = (unit || '').trim();
    return trimmed ? t(trimmed) : '';
  };

  const goToCategory = (nextCat: CategoryId) => {
    if (nextCat === 'home') {
      setCategory('home');
      return;
    }
    vfDepthRef.current += 1;
    window.history.pushState(
      { armsVF: true, depth: vfDepthRef.current },
      '',
      window.location.href
    );
    setActivePersonId(null);
    setSuppressAutoDetail(false);
    setSelectedPriceItemKey(null);
    setCategory(nextCat);
  };

  const openPerson = (id: string) => {
    setSuppressAutoDetail(false);
    if (activePersonId === null) {
      vfDepthRef.current += 1;
      window.history.pushState(
        { armsVF: true, depth: vfDepthRef.current },
        '',
        window.location.href
      );
    }
    setActivePersonId(id);
  };

  const openPriceChart = (key: string) => {
    if (selectedPriceItemKey === key) {
      if (vfDepthRef.current > 2) {
        window.history.back();
      } else {
        setSelectedPriceItemKey(null);
      }
      return;
    }
    if (selectedPriceItemKey === null) {
      vfDepthRef.current += 1;
      window.history.pushState(
        { armsVF: true, depth: vfDepthRef.current },
        '',
        window.location.href
      );
    }
    setSelectedPriceItemKey(key);
  };

  const handleBackToList = () => {
    if (activePersonId !== null && vfDepthRef.current > 2) {
      window.history.back();
      return;
    }
    setActivePersonId(null);
    setSuppressAutoDetail(true);
  };

  const handleClosePopup = () => {
    if (vfDepthRef.current > 0) {
      const steps = vfDepthRef.current;
      vfDepthRef.current = 0;
      vfClosingViaHistoryRef.current = true;
      let closed = false;
      let fallbackTimer: number | undefined;
      const finishClose = () => {
        if (closed) return;
        closed = true;
        if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
        pendingAfterCloseRef.current = null;
        vfClosingViaHistoryRef.current = false;
        onCloseRef.current();
      };
      pendingAfterCloseRef.current = finishClose;
      fallbackTimer = window.setTimeout(finishClose, 250);
      window.history.go(-steps);
    } else {
      onCloseRef.current();
    }
  };

  const handleBack = () => {
    if (category === 'manpower' && selectedPerson) {
      handleBackToList();
      return;
    }
    if (category === 'prices' && selectedPriceItemKey !== null) {
      if (vfDepthRef.current > 2) {
        window.history.back();
      } else {
        setSelectedPriceItemKey(null);
      }
      return;
    }
    if (vfDepthRef.current > 0) {
      window.history.back();
      return;
    }
    if (category !== 'home') {
      setActivePersonId(null);
      setSuppressAutoDetail(false);
      setSelectedPriceItemKey(null);
      setCategory('home');
    } else {
      onClose();
    }
  };

  const headerTitle = (() => {
    if (category === 'manpower') return t('vf_catManpower');
    if (category === 'income') return t('vf_catIncome');
    if (category === 'expenses') return t('vf_catExpenses');
    if (category === 'store') return t('vf_catStore');
    if (category === 'prices') return t('vf_catPrices');
    if (category === 'audits') return t('vf_catAudits');
    return t('vf_entryTitle');
  })();

  const renderMonthYearSelector = () => (
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1 min-w-0">
        <span className="text-[11px] font-bold text-amber-400 leading-snug">{t('vf_month')}</span>
        <CustomSelect
          value={selectedMonth}
          onChange={(val) => setSelectedMonth(String(val))}
          options={monthOptions}
          usePortal
          compact
          ariaLabel={t('vf_month')}
          className="w-full"
        />
      </div>
      <div className="flex flex-col gap-1 min-w-0">
        <span className="text-[11px] font-bold text-amber-400 leading-snug">{t('vf_year')}</span>
        <CustomSelect
          value={selectedYear}
          onChange={(val) => setSelectedYear(String(val))}
          options={yearOptions.map((y) => ({ value: y, label: y }))}
          usePortal
          compact
          ariaLabel={t('vf_year')}
          className="w-full"
        />
      </div>
    </div>
  );

  const renderGroupedLineText = (g: GroupedMoneyLine): string => {
    if (g.kind === 'item') {
      const unitText = formatUnit(g.unitLabel);
      const unitPart = unitText ? ` ${unitText}` : '';
      return `${g.label || '—'} — ${formatNum(g.count)}${unitPart} × ${formatNum(g.unitAmount)} ${t('vf_birr')}`;
    }
    if (g.kind === 'person') {
      return `${formatNum(g.count)} ${personUnit(g.count)} × ${formatNum(g.unitAmount)} ${t('vf_birr')}`;
    }
    const base = `${formatNum(g.count)} ${recordUnit(g.count)} × ${formatNum(g.unitAmount)} ${t('vf_birr')}`;
    return g.label ? `${g.label} — ${base}` : base;
  };

  const renderMoneySummaryBox = (
    countLabel: string,
    count: number,
    countUnitText: string,
    totalLabel: string,
    total: number,
    groups: GroupedMoneyLine[],
    extra?: React.ReactNode
  ) => (
    <div className="bg-slate-900 border border-gold-500/40 rounded-xl p-3 space-y-2.5 min-w-0">
      <div className="text-xs font-bold text-gold-400 uppercase tracking-wide leading-snug">
        {t('vf_summaryTitle')}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2.5 min-w-0">
          <div className="text-[11px] text-gray-400 leading-snug break-words">{countLabel}</div>
          <div className="text-base sm:text-lg font-bold text-white font-mono mt-0.5 break-words">
            {formatNum(count)} <span className="font-sans text-xs font-semibold text-gray-300">{countUnitText}</span>
          </div>
        </div>
        <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2.5 min-w-0">
          <div className="text-[11px] text-gray-400 leading-snug break-words">{totalLabel}</div>
          <div className="text-base sm:text-lg font-bold text-emerald-400 font-mono mt-0.5 break-words">
            {formatNum(total)} <span className="font-sans text-xs font-semibold text-emerald-300">{t('vf_birr')}</span>
          </div>
        </div>
      </div>

      {groups.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-gray-800">
          <div className="text-[11px] font-bold text-gray-400 leading-snug">
            {t('vf_groupedLines')}
          </div>
          <div className="space-y-1 text-xs sm:text-sm text-gray-200">
            {groups.map((g) => (
              <div
                key={g.key}
                className="flex flex-wrap items-center justify-between gap-2 break-words"
              >
                <span className="min-w-0 break-words">{renderGroupedLineText(g)}</span>
                <span className="font-bold font-mono text-white whitespace-nowrap">
                  = {formatNum(g.subtotal)} <span className="font-sans font-semibold">{t('vf_birr')}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 mt-1 border-t border-gray-800 text-xs sm:text-sm font-bold text-gold-400 font-mono">
            <span className="font-sans">{t('vf_grandTotal')}</span>
            <span>
              {formatNum(total)} <span className="font-sans">{t('vf_birr')}</span>
            </span>
          </div>
        </div>
      )}

      {extra}
    </div>
  );

  const renderStatusBadge = (m: Manpower) => {
    const status = getPeriodStatus(m, todayEth);
    if (status === 'finished') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-800 text-gray-300 border border-gray-600/60">
          {t('vf_statusFinished')}
        </span>
      );
    }
    if (status === 'upcoming') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-900/50 text-blue-300 border border-blue-500/40">
          {t('vf_statusUpcoming')}
        </span>
      );
    }
    if (status === 'current') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-900/50 text-emerald-300 border border-emerald-500/40">
          {t('vf_statusCurrent')}
        </span>
      );
    }
    return <span className="text-gray-500">—</span>;
  };

  const renderPersonDetail = (m: Manpower) => {
    const amt = getRecordedManpowerAmount(m);
    const fullName = `${m.firstName || ''} ${m.lastName || ''}`.trim() || '—';

    return (
      <div className="bg-slate-900 border border-military-700 rounded-xl p-4 space-y-3 min-w-0">
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-700 text-xs font-semibold text-gold-400 transition cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>{t('vf_backToList')}</span>
        </button>

        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-gray-800 pb-3">
          <div className="min-w-0 flex-1">
            <h4 className="text-base sm:text-lg font-bold text-white break-words leading-snug">
              {fullName}
            </h4>
            <p className="text-xs text-gold-400 font-semibold mt-0.5 break-words">
              {m.rank || '—'}
            </p>
          </div>
          {renderStatusBadge(m)}
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_fullName')}</dt>
            <dd className="text-white font-semibold break-words mt-0.5">{fullName}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_rank')}</dt>
            <dd className="text-white font-semibold break-words mt-0.5">{m.rank || '—'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('command')}</dt>
            <dd className="text-white font-semibold break-words mt-0.5">{getCommandLabel(m.command)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_typeLabel')}</dt>
            <dd className="text-white font-semibold break-words mt-0.5">{getTypeLabel(m.type)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_fromDate')}</dt>
            <dd className="text-white font-mono mt-0.5 break-words">
              {m.startDate ? formatEthiopianDate(m.startDate, language) : '—'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_toDate')}</dt>
            <dd className="text-white font-mono mt-0.5 break-words">
              {m.endDate ? formatEthiopianDate(m.endDate, language) : '—'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_amount')}</dt>
            {isCreditCancelled(m) ? (
              <dd className="flex flex-wrap items-center gap-2 mt-0.5">
                <span className="text-gray-200 font-bold font-mono text-sm">
                  0 <span className="font-sans text-xs font-semibold">{t('vf_birr')}</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-gray-800 text-gray-200 border border-gray-600 text-[11px] font-semibold leading-snug">
                  {t('ce_badgeCreditCancelled')}
                </span>
              </dd>
            ) : isCreditEater(m) ? (
              <dd className="text-amber-300 font-bold text-sm mt-0.5 leading-snug break-words">
                {manpowerDailyRate.rateKnown && manpowerDailyRate.rate !== null
                  ? t('vf_creditCardLine')
                      .replace('{days}', String(getCreditDays(m, todayEth)))
                      .replace('{rate}', formatCreditRate(manpowerDailyRate.rate))
                      .replace('{amount}', formatNum(getCreditAmount(m, manpowerDailyRate.rate, todayEth) ?? 0))
                  : t('vf_creditCardUnknown')}
              </dd>
            ) : (
              <dd className="text-emerald-400 font-bold font-mono text-base mt-0.5">
                {formatNum(amt)}{' '}
                <span className="font-sans text-xs font-semibold text-emerald-300">
                  {t('vf_birr')}
                </span>
              </dd>
            )}
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_statusLabel')}</dt>
            <dd className="mt-0.5">{renderStatusBadge(m)}</dd>
          </div>
          <div className="sm:col-span-2 min-w-0">
            <dt className="text-[11px] text-gray-400">{t('vf_description')}</dt>
            <dd className="text-gray-200 leading-relaxed whitespace-pre-wrap break-words mt-0.5">
              {m.description?.trim() ? m.description : '—'}
            </dd>
          </div>
        </dl>
      </div>
    );
  };

  const renderIncomeView = () => (
    <div className="space-y-3 min-w-0">
      {/* TABS */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-900 border border-military-700 rounded-xl p-1.5">
        {(
          [
            { id: 'sales', labelKey: 'vf_incTabSales' },
            { id: 'subsidies', labelKey: 'vf_incTabSubsidies' },
            { id: 'transfers', labelKey: 'vf_incTabTransfers' },
          ] as Array<{ id: IncomeTab; labelKey: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setIncomeTab(tab.id)}
            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs sm:text-sm font-bold leading-snug transition cursor-pointer break-words ${
              incomeTab === tab.id
                ? 'bg-gold-500 text-black'
                : 'bg-slate-950 text-gray-300 border border-gray-800 hover:border-gray-600'
            }`}
          >
            {t(tab.labelKey)}
          </button>
        ))}
      </div>

      {/* FILTERS */}
      <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
        {renderMonthYearSelector()}

        <div className="relative min-w-0">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={incomeSearch}
            onChange={(e) => setIncomeSearch(e.target.value)}
            placeholder={t('vf_incSearchPlaceholder')}
            className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm placeholder:text-gray-500 focus:outline-none focus:border-gold-500"
          />
          {incomeSearch && (
            <button
              type="button"
              onClick={() => setIncomeSearch('')}
              aria-label={t('vf_clearFilters')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded text-gray-400 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {incomeTab !== 'transfers' && (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[11px] font-bold text-gray-400 leading-snug">
                {t('vf_fromDay')}
              </span>
              <CustomSelect
                value={incomeFromDay}
                onChange={(val) => setIncomeFromDay(String(val))}
                options={[
                  { value: '', label: t('vf_all') },
                  ...dayOptions.map((d) => ({ value: d, label: d })),
                ]}
                usePortal
                compact
                ariaLabel={t('vf_fromDay')}
                className="w-full"
              />
            </div>
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-[11px] font-bold text-gray-400 leading-snug">
                {t('vf_toDay')}
              </span>
              <CustomSelect
                value={incomeToDay}
                onChange={(val) => setIncomeToDay(String(val))}
                options={[
                  { value: '', label: t('vf_all') },
                  ...dayOptions.map((d) => ({ value: d, label: d })),
                ]}
                usePortal
                compact
                ariaLabel={t('vf_toDay')}
                className="w-full"
              />
            </div>
          </div>
        )}

        {incomeTab === 'subsidies' && (
          <div className="space-y-1.5 min-w-0">
            <div className="text-[11px] font-bold text-gray-400 leading-snug">
              {t('vf_typeLabel')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'ALL', labelKey: 'vf_subTypeAll' },
                  { id: 'Financial', labelKey: 'vf_subTypeFinancial' },
                  { id: 'Food', labelKey: 'vf_subTypeFood' },
                ] as Array<{ id: SubsidyFilter; labelKey: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSubsidyFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                    subsidyFilter === opt.id
                      ? 'bg-gold-500 text-black border-gold-400'
                      : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                  }`}
                >
                  {t(opt.labelKey)}
                </button>
              ))}
            </div>
          </div>
        )}

        {incomeTab === 'transfers' && (
          <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/30 rounded-lg px-2.5 py-2 leading-relaxed">
            {t('vf_transferMonthOnlyNote')}
          </p>
        )}
      </div>

      {/* SALES */}
      {incomeTab === 'sales' && (
        <>
          {renderMoneySummaryBox(
            t('vf_recordCount'),
            salesSummary.count,
            recordUnit(salesSummary.count),
            t('vf_totalPaid'),
            salesSummary.total,
            salesSummary.groups
          )}

          {filteredSales.length === 0 ? (
            <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
              {t('vf_noResults')}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredSales.map((item) => {
                const rowTotal = Number(item.amount || 0) * Number(item.singlePrice || 0);
                return (
                  <div
                    key={item.id}
                    className="bg-slate-900 border border-gray-800 rounded-xl p-3 space-y-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white leading-snug break-words">
                          {item.name || '—'}
                        </div>
                        <div className="text-[11px] text-gray-400 font-mono mt-0.5 break-words">
                          {item.date ? formatEthiopianDate(item.date, language) : '—'}
                        </div>
                      </div>
                      <div className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap shrink-0">
                        {formatNum(rowTotal)}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs border-t border-gray-800 pt-2">
                      <div className="min-w-0">
                        <span className="text-[11px] text-gray-400 block">{t('vf_quantity')}</span>
                        <span className="text-gray-100 font-mono break-words">
                          {formatNum(Number(item.amount || 0))} {formatUnit(item.measurement)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] text-gray-400 block">{t('vf_unitPrice')}</span>
                        <span className="text-gray-100 font-mono">
                          {formatNum(Number(item.singlePrice || 0))}
                        </span>
                      </div>
                      <div className="min-w-0 col-span-2 sm:col-span-1">
                        <span className="text-[11px] text-gray-400 block">{t('vf_total')}</span>
                        <span className="text-emerald-400 font-mono font-semibold">
                          {formatNum(rowTotal)}
                        </span>
                      </div>
                    </div>
                    {item.description?.trim() && (
                      <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words border-t border-gray-800/80 pt-1.5">
                        {item.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* SUBSIDIES */}
      {incomeTab === 'subsidies' && (
        <>
          <div className="bg-slate-900 border border-gold-500/40 rounded-xl p-3 space-y-2.5 min-w-0">
            <div className="text-xs font-bold text-gold-400 uppercase tracking-wide leading-snug">
              {t('vf_summaryTitle')}
            </div>

            {subsidyFilter !== 'Food' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2.5 min-w-0">
                    <div className="text-[11px] text-gray-400 leading-snug break-words">
                      {t('vf_recordCount')}
                    </div>
                    <div className="text-base sm:text-lg font-bold text-white font-mono mt-0.5 break-words">
                      {formatNum(subsidiesSummary.totalCount)}{' '}
                      <span className="font-sans text-xs font-semibold text-gray-300">
                        {recordUnit(subsidiesSummary.totalCount)}
                      </span>
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2.5 min-w-0">
                    <div className="text-[11px] text-gray-400 leading-snug break-words">
                      {t('vf_subFinancialTotal')}
                    </div>
                    <div className="text-base sm:text-lg font-bold text-emerald-400 font-mono mt-0.5 break-words">
                      {formatNum(subsidiesSummary.financialTotal)}{' '}
                      <span className="font-sans text-xs font-semibold text-emerald-300">
                        {t('vf_birr')}
                      </span>
                    </div>
                  </div>
                </div>

                {subsidiesSummary.financialGroups.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-gray-800">
                    <div className="text-[11px] font-bold text-gray-400 leading-snug">
                      {t('vf_groupedLines')} ({t('vf_subTypeFinancial')})
                    </div>
                    <div className="space-y-1 text-xs sm:text-sm text-gray-200">
                      {subsidiesSummary.financialGroups.map((g) => (
                        <div
                          key={g.key}
                          className="flex flex-wrap items-center justify-between gap-2 break-words"
                        >
                          <span className="min-w-0 break-words">{renderGroupedLineText(g)}</span>
                          <span className="font-bold font-mono text-white whitespace-nowrap">
                            = {formatNum(g.subtotal)}{' '}
                            <span className="font-sans font-semibold">{t('vf_birr')}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 mt-1 border-t border-gray-800 text-xs sm:text-sm font-bold text-gold-400 font-mono">
                      <span className="font-sans">{t('vf_grandTotal')}</span>
                      <span>
                        {formatNum(subsidiesSummary.financialTotal)}{' '}
                        <span className="font-sans">{t('vf_birr')}</span>
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            {(subsidyFilter === 'Food' || subsidiesSummary.foodCount > 0) && (
              <div
                className={`space-y-2 ${
                  subsidyFilter !== 'Food' ? 'pt-2 border-t border-gray-800' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-300 leading-snug break-words">
                    {t('vf_subFoodGroupedTitle')}
                  </span>
                  <span className="text-[11px] font-mono text-gray-300">
                    {formatNum(subsidiesSummary.foodCount)} {recordUnit(subsidiesSummary.foodCount)}
                  </span>
                </div>
                {subsidiesSummary.foodGroups.length > 0 && (
                  <div className="space-y-1 text-xs text-gray-200">
                    {subsidiesSummary.foodGroups.map((g) => (
                      <div
                        key={g.key}
                        className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 border border-gray-800 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="break-words min-w-0 flex-1">
                          {g.itemName} — {formatNum(g.totalQty)} {formatUnit(g.measurement)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {filteredSubsidies.length === 0 ? (
            <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
              {t('vf_noResults')}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredSubsidies.map((sub) => {
                const isFood = sub.type === 'Food';
                return (
                  <div
                    key={sub.id}
                    className="bg-slate-900 border border-gray-800 rounded-xl p-3 space-y-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border leading-snug ${
                              isFood
                                ? 'bg-amber-900/40 text-amber-300 border-amber-500/40'
                                : 'bg-emerald-900/40 text-emerald-300 border-emerald-500/40'
                            }`}
                          >
                            {isFood ? t('vf_subTypeFood') : t('vf_subTypeFinancial')}
                          </span>
                          <span className="text-[11px] text-gray-400 font-mono break-words">
                            {sub.date ? formatEthiopianDate(sub.date, language) : '—'}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white leading-snug break-words">
                          {isFood ? sub.itemName || sub.source || '—' : sub.source || '—'}
                        </div>
                        {isFood && sub.source && sub.itemName && (
                          <div className="text-xs text-gray-400 break-words">
                            {t('vf_source')}: {sub.source}
                          </div>
                        )}
                      </div>
                      <div
                        className={`text-sm font-bold font-mono whitespace-nowrap shrink-0 ${
                          isFood ? 'text-amber-300' : 'text-emerald-400'
                        }`}
                      >
                        {formatNum(Number(sub.amount || 0))}
                        {isFood && sub.measurement ? ` ${formatUnit(sub.measurement)}` : ''}
                      </div>
                    </div>
                    {sub.description?.trim() && (
                      <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words border-t border-gray-800/80 pt-1.5">
                        {sub.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TRANSFERS */}
      {incomeTab === 'transfers' && (
        <>
          {renderMoneySummaryBox(
            t('vf_recordCount'),
            transfersSummary.count,
            recordUnit(transfersSummary.count),
            t('vf_totalPaid'),
            transfersSummary.total,
            transfersSummary.groups
          )}

          {filteredTransfers.length === 0 ? (
            <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
              {t('vf_noResults')}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTransfers.map((tr) => (
                <div
                  key={tr.id}
                  className="bg-slate-900 border border-gray-800 rounded-xl p-3 space-y-2 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-sm font-bold text-white leading-snug break-words">
                        {getMonthDisplayName(tr.dateFrom, language)} →{' '}
                        {getMonthDisplayName(tr.dateTo, language)}
                      </div>
                      <div className="text-[11px] text-gray-400 break-words">
                        {t('vf_transferFrom')}: {getMonthDisplayName(tr.dateFrom, language)} •{' '}
                        {t('vf_transferTo')}: {getMonthDisplayName(tr.dateTo, language)}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap shrink-0">
                      {formatNum(Number(tr.amount || 0))}
                    </div>
                  </div>
                  {tr.description?.trim() && (
                    <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words border-t border-gray-800/80 pt-1.5">
                      {tr.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );

  const renderExpensesView = () => (
    <div className="space-y-3 min-w-0">
      {/* TABS */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-900 border border-military-700 rounded-xl p-1.5">
        {(
          [
            { id: 'expenses', labelKey: 'vf_expTabExpenses' },
            { id: 'refunds', labelKey: 'vf_expTabRefunds' },
          ] as Array<{ id: ExpensesTab; labelKey: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setExpensesTab(tab.id)}
            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs sm:text-sm font-bold leading-snug transition cursor-pointer break-words ${
              expensesTab === tab.id
                ? 'bg-gold-500 text-black'
                : 'bg-slate-950 text-gray-300 border border-gray-800 hover:border-gray-600'
            }`}
          >
            {t(tab.labelKey)}
          </button>
        ))}
      </div>

      {expensesTab === 'expenses' ? (
        <>
          {/* FILTERS */}
          <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
            {renderMonthYearSelector()}

            {/* CATEGORY CHIPS */}
            <div className="space-y-1.5 min-w-0">
              <div className="text-[11px] font-bold text-gray-400 leading-snug">
                {t('vf_typeLabel')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL', labelKey: 'vf_all' },
                    { id: 'Market', labelKey: 'vf_expCatMarket' },
                    { id: 'Wage', labelKey: 'vf_expCatWage' },
                    { id: 'Other', labelKey: 'vf_expCatOther' },
                  ] as Array<{ id: ExpenseCategoryFilter; labelKey: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExpCategory(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                      expCategory === opt.id
                        ? 'bg-gold-500 text-black border-gold-400'
                        : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                    }`}
                  >
                    {t(opt.labelKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* SEARCH (PLACEHOLDER MATCHES ACTIVE CATEGORY) */}
            <div className="relative min-w-0">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                value={expItemQuery}
                onChange={(e) => setExpItemQuery(e.target.value)}
                placeholder={
                  expCategory === 'Market'
                    ? t('vf_expItemSearchPlaceholder')
                    : expCategory === 'Wage'
                      ? t('vf_expSearchWagePlaceholder')
                      : expCategory === 'Other'
                        ? t('vf_expSearchOtherPlaceholder')
                        : t('vf_expSearchAllPlaceholder')
                }
                className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm placeholder:text-gray-500 focus:outline-none focus:border-gold-500"
              />
              {expItemQuery && (
                <button
                  type="button"
                  onClick={() => setExpItemQuery('')}
                  aria-label={t('vf_clearFilters')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded text-gray-400 hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* BUYER FILTER */}
            <div className="space-y-1.5 min-w-0">
              <span className="text-[11px] font-bold text-gray-400 leading-snug block">
                {t('vf_expBuyerLabel')}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {monthBuyerOptions.length > 0 && (
                  <CustomSelect
                    value={
                      monthBuyerOptions.some(
                        (b) => b.toLowerCase() === expBuyerQuery.trim().toLowerCase()
                      )
                        ? monthBuyerOptions.find(
                            (b) => b.toLowerCase() === expBuyerQuery.trim().toLowerCase()
                          ) || ''
                        : ''
                    }
                    onChange={(val) => setExpBuyerQuery(String(val))}
                    options={[
                      { value: '', label: t('vf_all') },
                      ...monthBuyerOptions.map((name) => ({ value: name, label: name })),
                    ]}
                    usePortal
                    compact
                    ariaLabel={t('vf_expBuyerLabel')}
                    className="w-full"
                  />
                )}
                <div className="relative min-w-0">
                  <input
                    type="text"
                    value={expBuyerQuery}
                    onChange={(e) => setExpBuyerQuery(e.target.value)}
                    placeholder={t('vf_expBuyerSearchPlaceholder')}
                    className="w-full min-h-[40px] pl-3 pr-8 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm placeholder:text-gray-500 focus:outline-none focus:border-gold-500"
                  />
                  {expBuyerQuery && (
                    <button
                      type="button"
                      onClick={() => setExpBuyerQuery('')}
                      aria-label={t('vf_clearFilters')}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded text-gray-400 hover:text-white cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* DATE + SORT */}
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] font-bold text-gray-400 leading-snug">
                  {t('vf_expDateFilter')}
                </span>
                <CustomSelect
                  value={expDayFilter}
                  onChange={(val) => setExpDayFilter(String(val))}
                  options={[
                    { value: '', label: t('vf_all') },
                    ...monthExpenseDays.map((d) => ({
                      value: d,
                      label: formatEthiopianDate(d, language),
                    })),
                  ]}
                  usePortal
                  compact
                  ariaLabel={t('vf_expDateFilter')}
                  className="w-full"
                />
              </div>
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] font-bold text-gray-400 leading-snug">
                  {t('vf_expSortLabel')}
                </span>
                <CustomSelect
                  value={expSort}
                  onChange={(val) => setExpSort(val as ExpenseSort)}
                  options={[
                    { value: 'high', label: t('vf_expSortHigh') },
                    { value: 'low', label: t('vf_expSortLow') },
                  ]}
                  usePortal
                  compact
                  ariaLabel={t('vf_expSortLabel')}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          {/* SUMMARY (ALWAYS VISIBLE) */}
          {renderMoneySummaryBox(
            t('vf_recordCount'),
            expensesSummary.count,
            recordUnit(expensesSummary.count),
            t('vf_expTotalCost'),
            expensesSummary.totalCost,
            expensesSummary.groups,
            expCategory === 'ALL' && expensesSummary.count > 0 ? (
              <div className="space-y-1 pt-2 border-t border-gray-800">
                <div className="text-[11px] font-bold text-gray-400 leading-snug">
                  {t('vf_expByCategory')}
                </div>
                <div className="space-y-1 text-xs">
                  {(['Market', 'Wage', 'Other'] as const).map((cat) => {
                    const row = expensesSummary.catTotals[cat];
                    if (row.count === 0) return null;
                    return (
                      <div
                        key={cat}
                        className="flex flex-wrap items-center justify-between gap-2 text-gray-200"
                      >
                        <span className="break-words">{getExpenseCategoryLabel(cat)}</span>
                        <span className="font-mono text-white font-semibold">
                          {formatNum(row.count)} {recordUnit(row.count)} • {formatNum(row.total)}{' '}
                          <span className="font-sans">{t('vf_birr')}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null
          )}

          {/* BUYER PANEL */}
          {buyerPanelData && (
            <div className="bg-blue-950/30 border border-blue-500/40 rounded-xl p-3 space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-blue-300 uppercase tracking-wide">
                    {t('vf_expBuyerPanelTitle')}
                  </div>
                  <div className="text-sm font-bold text-white break-words mt-0.5">
                    {buyerPanelData.displayName}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-gray-400">{t('vf_expTotalSpent')}</div>
                  <div className="text-sm font-bold text-emerald-400 font-mono">
                    {formatNum(buyerPanelData.totalSpent)} <span className="font-sans text-xs">{t('vf_birr')}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-950/60 border border-gray-800 rounded-lg p-2 min-w-0">
                  <div className="text-[11px] text-gray-400">{t('vf_expTripsCount')}</div>
                  <div className="text-base font-bold text-white font-mono">
                    {formatNum(buyerPanelData.tripsCount)} <span className="font-sans text-xs font-semibold text-gray-300">{tripUnit(buyerPanelData.tripsCount)}</span>
                  </div>
                </div>
                <div className="bg-slate-950/60 border border-gray-800 rounded-lg p-2 min-w-0">
                  <div className="text-[11px] text-gray-400">{t('vf_recordCount')}</div>
                  <div className="text-base font-bold text-white font-mono">
                    {formatNum(buyerPanelData.itemsBought.length)} <span className="font-sans text-xs font-semibold text-gray-300">{recordUnit(buyerPanelData.itemsBought.length)}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="text-[11px] font-bold text-gray-300">{t('vf_expDates')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {buyerPanelData.dates.length > 0 ? (
                    buyerPanelData.dates.map((d) => (
                      <span
                        key={d}
                        className="px-2 py-0.5 rounded bg-slate-950 border border-gray-700 text-gray-200 font-mono text-[11px]"
                      >
                        {formatEthiopianDate(d, language)}
                      </span>
                    ))
                  ) : (
                    <span className="text-gray-400">{t('vf_expNone')}</span>
                  )}
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="text-[11px] font-bold text-gray-300">{t('vf_expCoBuyers')}</div>
                <div className="text-gray-200 break-words leading-relaxed">
                  {buyerPanelData.coBuyers.length > 0
                    ? buyerPanelData.coBuyers.join(', ')
                    : t('vf_expNone')}
                </div>
              </div>

              {buyerPanelData.itemsBought.length > 0 && (
                <div className="space-y-1 text-xs pt-1 border-t border-blue-500/20">
                  <div className="text-[11px] font-bold text-gray-300">
                    {t('vf_expItemsBought')}
                  </div>
                  <div className="space-y-1">
                    {buyerPanelData.itemsBought.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 border border-gray-800 rounded-lg px-2 py-1.5"
                      >
                        <span className="text-gray-100 break-words min-w-0 flex-1">
                          {item.label}
                          {item.qty !== null
                            ? ` (${formatNum(item.qty)}${item.unit ? ` ${formatUnit(item.unit)}` : ''})`
                            : ''}
                        </span>
                        <span className="font-mono text-emerald-400 font-semibold whitespace-nowrap">
                          {formatNum(item.cost)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ITEM PANEL */}
          {itemPanelData && (
            <div className="bg-emerald-950/25 border border-emerald-500/40 rounded-xl p-3 space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-emerald-300 uppercase tracking-wide">
                    {t('vf_expItemPanelTitle')}
                  </div>
                  <div className="text-sm font-bold text-white break-words mt-0.5">
                    {itemPanelData.query}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-gray-400">{t('vf_expTotalCost')}</div>
                  <div className="text-sm font-bold text-emerald-400 font-mono">
                    {formatNum(itemPanelData.totalCost)}
                  </div>
                </div>
              </div>

              {itemPanelData.hasMarketRows && itemPanelData.qtyTotals.length > 0 && (
                <div className="space-y-1 text-xs">
                  <div className="text-[11px] font-bold text-gray-300">{t('vf_expTotalQty')}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {itemPanelData.qtyTotals.map((q) => (
                      <span
                        key={q.unit || '__none'}
                        className="px-2 py-0.5 rounded bg-slate-950 border border-emerald-500/30 text-emerald-300 font-mono font-bold"
                      >
                        {formatNum(q.qty)} {formatUnit(q.unit)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {itemPanelData.unitPrices.length > 0 && (
                <div className="space-y-1 text-xs">
                  <div className="text-[11px] font-bold text-gray-300">{t('vf_expUnitPrices')}</div>
                  <div className="flex flex-wrap gap-1.5 font-mono">
                    {itemPanelData.unitPrices.map((p) => (
                      <span
                        key={p}
                        className="px-2 py-0.5 rounded bg-slate-950 border border-gray-700 text-gray-100"
                      >
                        {formatNum(p)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1 text-xs">
                <div className="text-[11px] font-bold text-gray-300">{t('vf_expDates')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {itemPanelData.dates.length > 0 ? (
                    itemPanelData.dates.map((d) => (
                      <span
                        key={d}
                        className="px-2 py-0.5 rounded bg-slate-950 border border-gray-700 text-gray-200 font-mono text-[11px]"
                      >
                        {formatEthiopianDate(d, language)}
                      </span>
                    ))
                  ) : (
                    <span className="text-gray-400">{t('vf_expNone')}</span>
                  )}
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="text-[11px] font-bold text-gray-300">{t('vf_expBuyersLabel')}</div>
                <div className="text-gray-200 break-words leading-relaxed">
                  {itemPanelData.buyers.length > 0
                    ? itemPanelData.buyers.join(', ')
                    : t('vf_expNone')}
                </div>
              </div>
            </div>
          )}

          {/* EXPENSE CARDS */}
          {filteredExpenses.length === 0 ? (
            <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
              {t('vf_noResults')}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredExpenses.map((e) => {
                const cost = getExpenseCost(e);
                const buyers = getExpenseBuyers(e);
                const title =
                  e.category === 'Market'
                    ? e.itemName || e.description || t('vf_expCatMarket')
                    : e.category === 'Wage'
                      ? e.workerName || e.reason || t('vf_expCatWage')
                      : e.itemName || e.reason || e.description || t('vf_expCatOther');

                return (
                  <div
                    key={e.id}
                    className="bg-slate-900 border border-gray-800 rounded-xl p-3 space-y-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border leading-snug ${
                              e.category === 'Market'
                                ? 'bg-blue-900/40 text-blue-300 border-blue-500/40'
                                : e.category === 'Wage'
                                  ? 'bg-purple-900/40 text-purple-300 border-purple-500/40'
                                  : 'bg-gray-800 text-gray-300 border-gray-600/60'
                            }`}
                          >
                            {getExpenseCategoryLabel(e.category)}
                          </span>
                          <span className="text-[11px] text-gray-400 font-mono break-words">
                            {e.date ? formatEthiopianDate(e.date, language) : '—'}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-white leading-snug break-words">
                          {title}
                        </div>
                      </div>
                      <div className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap shrink-0">
                        {formatNum(cost)}
                      </div>
                    </div>

                    {e.category === 'Market' && (
                      <div className="grid grid-cols-2 gap-2 text-xs border-t border-gray-800 pt-2">
                        <div className="min-w-0">
                          <span className="text-[11px] text-gray-400 block">
                            {t('vf_quantity')}
                          </span>
                          <span className="text-gray-100 font-mono break-words">
                            {formatNum(Number(e.amount || 0))} {formatUnit(e.measurement)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] text-gray-400 block">
                            {t('vf_unitPrice')}
                          </span>
                          <span className="text-gray-100 font-mono">
                            {formatNum(Number(e.singlePrice || 0))}
                          </span>
                        </div>
                      </div>
                    )}

                    {e.category === 'Wage' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs border-t border-gray-800 pt-2">
                        <div className="min-w-0">
                          <span className="text-[11px] text-gray-400 block">
                            {t('vf_expWorkerName')}
                          </span>
                          <span className="text-gray-100 break-words">{e.workerName || '—'}</span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] text-gray-400 block">
                            {t('vf_expWorkerPosition')}
                          </span>
                          <span className="text-gray-100 break-words">
                            {e.workerPosition || '—'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] text-gray-400 block">
                            {t('vf_expReason')}
                          </span>
                          <span className="text-gray-100 break-words">{e.reason || '—'}</span>
                        </div>
                      </div>
                    )}

                    {buyers.length > 0 && (
                      <div className="text-xs text-blue-300 break-words border-t border-gray-800/80 pt-1.5">
                        <span className="text-gray-400">{t('vf_expBuyersLabel')}: </span>
                        {buyers.join(', ')}
                      </div>
                    )}

                    {e.description?.trim() && (
                      <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words border-t border-gray-800/80 pt-1.5">
                        {e.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {/* REFUNDS TAB */}
          <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
            {renderMonthYearSelector()}

            <div className="relative min-w-0">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                value={refundSearch}
                onChange={(e) => setRefundSearch(e.target.value)}
                placeholder={t('vf_expRefundSearchPlaceholder')}
                className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm placeholder:text-gray-500 focus:outline-none focus:border-gold-500"
              />
              {refundSearch && (
                <button
                  type="button"
                  onClick={() => setRefundSearch('')}
                  aria-label={t('vf_clearFilters')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded text-gray-400 hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {renderMoneySummaryBox(
            t('vf_peopleCount'),
            refundsSummary.count,
            personUnit(refundsSummary.count),
            t('vf_refundTotal'),
            refundsSummary.total,
            refundsSummary.groups
          )}

          {filteredRefunds.length === 0 ? (
            <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
              {t('vf_noResults')}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredRefunds.map((r) => {
                const fullName = `${r.firstName || ''} ${r.lastName || ''}`.trim() || '—';
                return (
                  <div
                    key={r.id}
                    className="bg-slate-900 border border-gray-800 rounded-xl p-3 space-y-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-sm font-bold text-white leading-snug break-words">
                          {fullName}
                        </div>
                        <div className="text-xs text-gold-400 font-semibold break-words">
                          {r.rank || '—'}
                        </div>
                        <div className="text-[11px] text-blue-300 break-words">
                          {getCommandLabel(r.command)}
                        </div>
                      </div>
                      <div className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap shrink-0">
                        {formatNum(Number(r.amount || 0))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs border-t border-gray-800 pt-2">
                      <div className="min-w-0">
                        <span className="text-[11px] text-gray-400 block">
                          {t('vf_refundStopDate')}
                        </span>
                        <span className="text-gray-200 font-mono break-words">
                          {r.stopDate ? formatEthiopianDate(r.stopDate, language) : '—'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] text-gray-400 block">
                          {t('vf_refundReturnDate')}
                        </span>
                        <span className="text-gray-200 font-mono break-words">
                          {r.returnDate ? formatEthiopianDate(r.returnDate, language) : '—'}
                        </span>
                      </div>
                    </div>
                    {r.description?.trim() && (
                      <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words border-t border-gray-800/80 pt-1.5">
                        {r.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );

  const renderStoreView = () => (
    <div className="space-y-3 min-w-0">
      {/* TABS */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-900 border border-military-700 rounded-xl p-1.5">
        {(
          [
            { id: 'inventory', labelKey: 'vf_storeTabInventory' },
            { id: 'transfer', labelKey: 'vf_storeTabTransfer' },
            { id: 'orders', labelKey: 'vf_storeTabOrders' },
          ] as Array<{ id: StoreTab; labelKey: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStoreTab(tab.id)}
            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs sm:text-sm font-bold leading-snug transition cursor-pointer break-words ${
              storeTab === tab.id
                ? 'bg-gold-500 text-black'
                : 'bg-slate-950 text-gray-300 border border-gray-800 hover:border-gray-600'
            }`}
          >
            {t(tab.labelKey)}
          </button>
        ))}
      </div>

      {/* FILTERS */}
      <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
        {renderMonthYearSelector()}

        <div className="relative min-w-0">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={storeSearch}
            onChange={(e) => setStoreSearch(e.target.value)}
            placeholder={
              storeTab === 'orders'
                ? t('vf_storeOrderSearchPlaceholder')
                : t('vf_storeSearchPlaceholder')
            }
            className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm placeholder:text-gray-500 focus:outline-none focus:border-gold-500"
          />
          {storeSearch && (
            <button
              type="button"
              onClick={() => setStoreSearch('')}
              aria-label={t('vf_clearFilters')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded text-gray-400 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {storeTab === 'orders' && (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', labelKey: 'vf_all' },
                { id: 'Pending', labelKey: 'vf_storeOrderPending' },
                { id: 'Completed', labelKey: 'vf_storeOrderCompleted' },
              ] as Array<{ id: OrderStatusFilter; labelKey: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrderStatusFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                  orderStatusFilter === opt.id
                    ? 'bg-gold-500 text-black border-gold-400'
                    : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                }`}
              >
                {t(opt.labelKey)}
              </button>
            ))}
          </div>
        )}
      </div>

      {storeTab !== 'orders' ? (
        <>
          {renderMoneySummaryBox(
            t('vf_recordCount'),
            storeItemsSummary.count,
            recordUnit(storeItemsSummary.count),
            t('vf_storeTotalValue'),
            storeItemsSummary.total,
            storeItemsSummary.groups
          )}

          {filteredStoreItems.length === 0 ? (
            <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
              {t('vf_noResults')}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredStoreItems.map((item) => {
                const rowValue = Number(item.amount || 0) * Number(item.singlePrice || 0);
                return (
                  <div
                    key={item.id}
                    className="bg-slate-900 border border-gray-800 rounded-xl p-3 space-y-2 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white leading-snug break-words">
                          {item.name || '—'}
                        </div>
                        <div className="text-[11px] text-gray-400 font-mono mt-0.5 break-words">
                          {item.date ? formatEthiopianDate(item.date, language) : '—'}
                        </div>
                      </div>
                      <div className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap shrink-0">
                        {formatNum(rowValue)}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs border-t border-gray-800 pt-2">
                      <div className="min-w-0">
                        <span className="text-[11px] text-gray-400 block">{t('vf_quantity')}</span>
                        <span className="text-gray-100 font-mono break-words">
                          {formatNum(Number(item.amount || 0))} {formatUnit(item.measurement)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] text-gray-400 block">{t('vf_unitPrice')}</span>
                        <span className="text-gray-100 font-mono">
                          {formatNum(Number(item.singlePrice || 0))}
                        </span>
                      </div>
                      <div className="min-w-0 col-span-2 sm:col-span-1">
                        <span className="text-[11px] text-gray-400 block">{t('vf_total')}</span>
                        <span className="text-emerald-400 font-mono font-semibold">
                          {formatNum(rowValue)}
                        </span>
                      </div>
                    </div>

                    {storeTab === 'transfer' && (item.fromMonth || item.toMonth) && (
                      <div className="text-[11px] text-blue-300 border-t border-gray-800/80 pt-1.5 break-words">
                        {getMonthDisplayName(item.fromMonth || '', language)} →{' '}
                        {getMonthDisplayName(item.toMonth || '', language)}
                      </div>
                    )}

                    {item.description?.trim() && (
                      <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words border-t border-gray-800/80 pt-1.5">
                        {item.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {/* ORDERS SUMMARY (NO INVENTED PRICES) */}
          <div className="bg-slate-900 border border-gold-500/40 rounded-xl p-3 space-y-2.5 min-w-0">
            <div className="text-xs font-bold text-gold-400 uppercase tracking-wide leading-snug">
              {t('vf_summaryTitle')}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2 min-w-0">
                <div className="text-[11px] text-gray-400 leading-snug break-words">
                  {t('vf_recordCount')}
                </div>
                <div className="text-base sm:text-lg font-bold text-white font-mono mt-0.5">
                  {formatNum(storeOrdersSummary.count)}
                </div>
              </div>
              <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2 min-w-0">
                <div className="text-[11px] text-amber-300 leading-snug break-words">
                  {t('vf_storeOrderPending')}
                </div>
                <div className="text-base sm:text-lg font-bold text-amber-300 font-mono mt-0.5">
                  {formatNum(storeOrdersSummary.pendingCount)}
                </div>
              </div>
              <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2 min-w-0">
                <div className="text-[11px] text-emerald-300 leading-snug break-words">
                  {t('vf_storeOrderCompleted')}
                </div>
                <div className="text-base sm:text-lg font-bold text-emerald-400 font-mono mt-0.5">
                  {formatNum(storeOrdersSummary.completedCount)}
                </div>
              </div>
            </div>

            {storeOrdersSummary.groupedItems.length > 0 && (
              <div className="space-y-1 pt-1 border-t border-gray-800">
                <div className="text-[11px] font-bold text-gray-400 leading-snug">
                  {t('vf_storeOrdersGroupedTitle')}
                </div>
                <div className="space-y-1 text-xs text-gray-200">
                  {storeOrdersSummary.groupedItems.map((g) => (
                    <div
                      key={g.key}
                      className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 border border-gray-800 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="break-words min-w-0 flex-1">
                        {g.itemName} — {formatNum(g.totalQty)} {formatUnit(g.measurement)} ({formatNum(g.count)}{' '}
                        {recordUnit(g.count)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-gray-400 leading-relaxed pt-1 border-t border-gray-800">
              {t('vf_storeOrdersNoPriceNote')}
            </p>
          </div>

          {filteredStoreOrders.length === 0 ? (
            <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
              {t('vf_noResults')}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredStoreOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-slate-900 border border-gray-800 rounded-xl p-3 space-y-2 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border leading-snug ${
                            order.status === 'Completed'
                              ? 'bg-emerald-900/40 text-emerald-300 border-emerald-500/40'
                              : 'bg-amber-900/40 text-amber-300 border-amber-500/40'
                          }`}
                        >
                          {order.status === 'Completed'
                            ? t('vf_storeOrderCompleted')
                            : t('vf_storeOrderPending')}
                        </span>
                        <span className="text-[11px] text-gray-400 font-mono break-words">
                          {order.date ? formatEthiopianDate(order.date, language) : '—'}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white leading-snug break-words">
                        {order.itemName || '—'}
                      </div>
                    </div>
                    <div className="text-sm font-bold text-white font-mono whitespace-nowrap shrink-0">
                      {formatNum(Number(order.amount || 0))} {formatUnit(order.measurement)}
                    </div>
                  </div>
                  {order.buyerName?.trim() && (
                    <div className="text-xs text-blue-300 break-words border-t border-gray-800/80 pt-1.5">
                      <span className="text-gray-400">{t('vf_expBuyerLabel')}: </span>
                      {order.buyerName}
                    </div>
                  )}
                  {order.description?.trim() && (
                    <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap break-words border-t border-gray-800/80 pt-1.5">
                      {order.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );

  const formatSignedNum = (value: number): string => {
    if (value > 0) return `+${formatNum(value)}`;
    if (value < 0) return `-${formatNum(Math.abs(value))}`;
    return '0';
  };

  const formatImpactWorking = (
    groups: Array<{ diff: number; qty: number; amount: number }>,
    unit: string
  ): string => {
    const unitText = formatUnit(unit);
    const unitPart = unitText ? ` ${unitText}` : '';
    return groups
      .map(
        (g) =>
          `${formatNum(g.qty)}${unitPart} × ${formatNum(g.diff)} ${t('vf_birr')} = ${formatNum(g.amount)} ${t('vf_birr')}`
      )
      .join(' + ');
  };

  const renderPricesView = () => {
    const netResult = priceAnalysis.totalNetImpact;
    const verdictText =
      netResult > 0
        ? t('vf_paVerdictMore')
        : netResult < 0
          ? t('vf_paVerdictSaving')
          : t('vf_paVerdictEqual');
    const verdictClasses =
      netResult > 0
        ? 'bg-red-950/60 border-red-500/40 text-red-300'
        : netResult < 0
          ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
          : 'bg-slate-950/70 border-gray-700 text-gray-200';

    const sortOptions = [
      { value: 'extraCost', label: t('vf_paSortExtra') },
      { value: 'pct', label: t('vf_paSortPct') },
      { value: 'name', label: t('vf_paSortName') },
    ];

    return (
      <div className="space-y-3 min-w-0">
        {/* FILTERS & SCOPE */}
        <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
          {renderMonthYearSelector()}

          {/* SCOPE CHIPS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {(
              [
                { id: 'thisMonth', labelKey: 'vf_paScopeThisMonth' },
                { id: 'untilMonth', labelKey: 'vf_paScopeUntilMonth' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPriceScope(opt.id)}
                className={`min-h-[42px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold border transition cursor-pointer leading-snug break-words ${
                  priceScope === opt.id
                    ? 'bg-gold-500 text-black border-gold-400'
                    : 'bg-slate-950 text-gray-200 border-gray-700 hover:border-gray-500'
                }`}
              >
                {t(opt.labelKey)}
              </button>
            ))}
          </div>
        </div>

        {/* 1) PRICE CHANGE AUDIT BOX (TOP, BEFORE ANY LIST) */}
        <div className="bg-slate-900 border border-gold-500/50 rounded-xl p-3 space-y-2.5 min-w-0">
          <div className="text-xs sm:text-sm font-bold text-gold-400 uppercase tracking-wide leading-snug">
            {t('vf_paAuditTitle')}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="bg-slate-950/70 border border-red-500/35 rounded-lg p-2.5 min-w-0">
              <div className="text-[11px] text-red-300 leading-snug break-words">
                {t('vf_paExtraCostTitle')}
              </div>
              <div className="text-base sm:text-lg font-bold text-red-400 font-mono mt-0.5 break-words">
                {formatNum(priceAnalysis.totalExtraCost)}{' '}
                <span className="font-sans text-xs font-semibold text-red-300">
                  {t('vf_birr')}
                </span>
              </div>
            </div>

            <div className="bg-slate-950/70 border border-emerald-500/35 rounded-lg p-2.5 min-w-0">
              <div className="text-[11px] text-emerald-300 leading-snug break-words">
                {t('vf_paSavingTitle')}
              </div>
              <div className="text-base sm:text-lg font-bold text-emerald-400 font-mono mt-0.5 break-words">
                {formatNum(priceAnalysis.totalSaving)}{' '}
                <span className="font-sans text-xs font-semibold text-emerald-300">
                  {t('vf_birr')}
                </span>
              </div>
            </div>

            <div
              className={`border rounded-lg p-2.5 min-w-0 ${
                netResult > 0
                  ? 'bg-red-950/40 border-red-500/40'
                  : netResult < 0
                    ? 'bg-emerald-950/40 border-emerald-500/40'
                    : 'bg-slate-950/70 border-gray-700'
              }`}
            >
              <div className="text-[11px] text-gray-200 leading-snug break-words">
                {t('vf_paNetResultTitle')}
              </div>
              <div
                className={`text-base sm:text-lg font-bold font-mono mt-0.5 break-words ${
                  netResult > 0
                    ? 'text-red-400'
                    : netResult < 0
                      ? 'text-emerald-400'
                      : 'text-white'
                }`}
              >
                {formatSignedNum(netResult)}{' '}
                <span className="font-sans text-xs font-semibold">{t('vf_birr')}</span>
              </div>
            </div>
          </div>

          <div className={`border rounded-lg px-3 py-2 text-xs sm:text-sm font-bold leading-snug break-words ${verdictClasses}`}>
            {verdictText}
          </div>

          {priceAnalysis.topExtraItems.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-gray-800">
              <div className="text-[11px] font-bold text-red-300 leading-snug">
                {t('vf_paTopExtraTitle')}
              </div>
              <div className="space-y-1">
                {priceAnalysis.topExtraItems.map((item) => {
                  const unitText = formatUnit(item.measurement);
                  return (
                    <div
                      key={item.key}
                      className="bg-slate-950/60 border border-red-500/20 rounded-lg px-2.5 py-1.5 text-xs leading-snug break-words"
                    >
                      <span className="font-bold text-white">{item.itemName}</span>
                      {unitText && (
                        <span className="text-gray-400"> ({unitText})</span>
                      )}
                      <span className="text-gray-400"> — </span>
                      <span className="text-red-300 font-mono font-semibold">
                        {formatImpactWorking(item.extraGroups, item.measurement)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <p className="text-[11px] text-gray-300 leading-relaxed pt-1 border-t border-gray-800">
            {t('vf_paExplanation')}
          </p>

          {priceAnalysis.singlePurchaseCount > 0 && (
            <p className="text-[11px] text-amber-300/90 leading-snug">
              {t('vf_paSinglePurchaseNote').replace(
                '{n}',
                formatNum(priceAnalysis.singlePurchaseCount)
              )}
            </p>
          )}
        </div>

        {/* 2) DIRECTION TILES + CHIPS + SORT + SEARCH */}
        <div className="bg-slate-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-950/70 border border-red-500/30 rounded-lg p-2 min-w-0">
              <div className="text-[11px] text-red-300 leading-snug break-words">
                {t('vf_paRising')}
              </div>
              <div className="text-lg font-bold text-red-400 font-mono mt-0.5">
                {formatNum(priceAnalysis.risingCount)}
              </div>
            </div>
            <div className="bg-slate-950/70 border border-emerald-500/30 rounded-lg p-2 min-w-0">
              <div className="text-[11px] text-emerald-300 leading-snug break-words">
                {t('vf_paFalling')}
              </div>
              <div className="text-lg font-bold text-emerald-400 font-mono mt-0.5">
                {formatNum(priceAnalysis.fallingCount)}
              </div>
            </div>
            <div className="bg-slate-950/70 border border-gray-700 rounded-lg p-2 min-w-0">
              <div className="text-[11px] text-gray-300 leading-snug break-words">
                {t('vf_paUnchanged')}
              </div>
              <div className="text-lg font-bold text-gray-200 font-mono mt-0.5">
                {formatNum(priceAnalysis.unchangedCount)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', labelKey: 'vf_paAll', activeClass: 'bg-gold-500 text-black border-gold-400' },
                { id: 'rising', labelKey: 'vf_paRising', activeClass: 'bg-red-500 text-white border-red-400' },
                { id: 'falling', labelKey: 'vf_paFalling', activeClass: 'bg-emerald-500 text-black border-emerald-300' },
                { id: 'unchanged', labelKey: 'vf_paUnchanged', activeClass: 'bg-gray-300 text-black border-gray-200' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setPriceDirection(chip.id)}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                  priceDirection === chip.id
                    ? chip.activeClass
                    : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                }`}
              >
                {t(chip.labelKey)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative min-w-0">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                value={priceSearch}
                onChange={(e) => setPriceSearch(e.target.value)}
                placeholder={t('vf_priceSearchPlaceholder')}
                className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm placeholder:text-gray-500 focus:outline-none focus:border-gold-500"
              />
              {priceSearch && (
                <button
                  type="button"
                  onClick={() => setPriceSearch('')}
                  aria-label={t('vf_clearFilters')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded text-gray-400 hover:text-white cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="min-w-0">
              <CustomSelect
                value={priceSort}
                onChange={(val) => setPriceSort(val as 'extraCost' | 'pct' | 'name')}
                options={sortOptions}
                usePortal
                compact
                ariaLabel={t('vf_paSortLabel')}
              />
            </div>
          </div>
        </div>

        {/* 3) ITEM CARDS WITH INLINE CHART */}
        {priceAnalysis.rows.length === 0 ? (
          <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
            {t('vf_paNoMatchingItems')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {priceAnalysis.rows.map((row) => {
              const isOpenCard = selectedPriceItemKey === row.key;
              const isRising = row.direction === 'rising';
              const isFalling = row.direction === 'falling';
              const Icon = isRising ? TrendingUp : isFalling ? TrendingDown : null;
              const accentText = isRising
                ? 'text-red-400'
                : isFalling
                  ? 'text-emerald-400'
                  : 'text-gray-300';
              const borderClass = isOpenCard
                ? 'border-gold-500 ring-1 ring-gold-500/40'
                : isRising
                  ? 'border-red-500/30'
                  : isFalling
                    ? 'border-emerald-500/30'
                    : 'border-gray-700';
              const lineColor = isRising ? '#f87171' : isFalling ? '#34d399' : '#eab308';
              const unitText = formatUnit(row.measurement);
              const showNotBoughtChip = priceScope === 'thisMonth' && !row.boughtInMonth;

              return (
                <div
                  key={row.key}
                  ref={(el) => {
                    if (el) priceCardRefs.current.set(row.key, el);
                    else priceCardRefs.current.delete(row.key);
                  }}
                  className={`bg-slate-900 border rounded-xl overflow-hidden transition min-w-0 ${borderClass}`}
                >
                  <button
                    type="button"
                    onClick={() => openPriceChart(row.key)}
                    className="w-full min-h-[44px] text-left p-3 space-y-2.5 hover:bg-slate-800/70 transition cursor-pointer min-w-0"
                  >
                    {/* Header: Name + unit chip + net change */}
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-white leading-snug break-words">
                            {row.itemName}
                          </span>
                          {unitText && (
                            <span className="px-2 py-0.5 rounded bg-slate-800 border border-gray-700 text-[11px] font-semibold text-gray-200 leading-snug">
                              {unitText}
                            </span>
                          )}
                          {showNotBoughtChip && (
                            <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-[11px] font-semibold text-amber-300 leading-snug">
                              {t('vf_paNotBoughtThisMonth')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className={`shrink-0 text-right font-mono ${accentText}`}>
                        <div className="flex items-center justify-end gap-1 text-sm font-bold whitespace-nowrap">
                          {Icon && <Icon size={15} className="shrink-0" />}
                          <span>{formatSignedNum(row.netPct)}%</span>
                        </div>
                        <div className="text-[11px] font-semibold whitespace-nowrap">
                          {formatSignedNum(row.netDiff)} {t('vf_birr')}
                        </div>
                      </div>
                    </div>

                    {/* First -> Latest line */}
                    <div className="text-xs text-gray-200 leading-relaxed break-words border-t border-gray-800 pt-2">
                      {t('vf_paFromWord')}{' '}
                      <span className="font-mono font-semibold text-white">
                        {formatNum(row.firstPrice)} {t('vf_birr')}
                      </span>{' '}
                      <span className="text-gray-400">
                        ({formatEthiopianDate(row.firstDate, language)})
                      </span>{' '}
                      {t('vf_paToWord')}{' '}
                      <span className={`font-mono font-bold ${accentText}`}>
                        {formatNum(row.latestPrice)} {t('vf_birr')}
                      </span>{' '}
                      <span className="text-gray-400">
                        ({formatEthiopianDate(row.latestDate, language)})
                      </span>
                    </div>

                    {/* Stats grid: Low, High, Diff, Avg, Count, Latest vs Avg */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] border-t border-gray-800 pt-2">
                      <div className="min-w-0">
                        <span className="text-gray-400 block">{t('vf_paLow')}</span>
                        <span className="font-mono font-semibold text-emerald-300 break-words">
                          {formatNum(row.lowPrice)} {t('vf_birr')}
                        </span>
                        <span className="text-gray-500 block break-words">
                          {formatEthiopianDate(row.lowDate, language)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-gray-400 block">{t('vf_paHigh')}</span>
                        <span className="font-mono font-semibold text-red-300 break-words">
                          {formatNum(row.highPrice)} {t('vf_birr')}
                        </span>
                        <span className="text-gray-500 block break-words">
                          {formatEthiopianDate(row.highDate, language)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-gray-400 block">{t('vf_paRangeDiff')}</span>
                        <span className="font-mono font-semibold text-white break-words">
                          {formatNum(row.rangeDiff)} {t('vf_birr')}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-gray-400 block">{t('vf_paAverage')}</span>
                        <span className="font-mono font-semibold text-sky-300 break-words">
                          {formatNum(row.avgPrice)} {t('vf_birr')}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-gray-400 block">{t('vf_paLatestVsAvg')}</span>
                        <span className="font-mono font-semibold text-gray-200 break-words">
                          {formatSignedNum(row.latestVsAvgDiff)} {t('vf_birr')} (
                          {formatSignedNum(row.latestVsAvgPct)}%)
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-gray-400 block">{t('vf_paPurchaseCount')}</span>
                        <span className="font-mono font-semibold text-white">
                          {formatNum(row.purchaseCount)}
                        </span>
                      </div>
                    </div>

                    {/* Secondary last step line */}
                    <div className="text-[11px] text-gray-300 border-t border-gray-800 pt-2 leading-snug break-words">
                      {t('vf_paLastStepLabel')}:{' '}
                      <span className="font-mono font-semibold text-white">
                        {formatSignedNum(row.lastStepDiff)} {t('vf_birr')} (
                        {formatSignedNum(row.lastStepPct)}%)
                      </span>
                    </div>

                    {/* Item cost impact working lines */}
                    {(row.extraCost > 0 || row.saving > 0) && (
                      <div className="space-y-1 border-t border-gray-800 pt-2 text-[11px] leading-snug break-words">
                        {row.extraCost > 0 && (
                          <div className="text-red-300 font-semibold">
                            {t('vf_paExtraShort')}:{' '}
                            <span className="font-mono">
                              {formatImpactWorking(row.extraGroups, row.measurement)}
                            </span>
                          </div>
                        )}
                        {row.saving > 0 && (
                          <div className="text-emerald-300 font-semibold">
                            {t('vf_paSavingShort')}:{' '}
                            <span className="font-mono">
                              {formatImpactWorking(row.savingGroups, row.measurement)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </button>

                  {/* 4) INLINE CHART DIRECTLY UNDER THE CARD */}
                  {isOpenCard && (
                    <div className="border-t border-gold-500/40 bg-slate-950/90 p-3 space-y-2 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-300">
                          <span className="flex items-center gap-1">
                            <span className="inline-block w-3 h-0.5 bg-sky-400 border-t border-dashed border-sky-400" />
                            {t('vf_paAverage')}: {formatNum(row.avgPrice)} {t('vf_birr')}
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" />
                            {t('vf_paLow')}
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400" />
                            {t('vf_paHigh')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openPriceChart(row.key)}
                          aria-label={t('vf_close')}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-200 shrink-0 cursor-pointer"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      <div className="w-full h-[220px] min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            data={row.history}
                            margin={{ top: 12, right: 10, left: -12, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                            <XAxis
                              dataKey="label"
                              stroke="#94a3b8"
                              tick={{ fontSize: 10, fill: '#cbd5e1' }}
                              interval="preserveStartEnd"
                            />
                            <YAxis
                              stroke="#94a3b8"
                              tick={{ fontSize: 10, fill: '#cbd5e1' }}
                              width={52}
                              domain={['auto', 'auto']}
                            />
                            <ReferenceLine
                              y={row.avgPrice}
                              stroke="#38bdf8"
                              strokeDasharray="4 4"
                              strokeWidth={1.5}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#0f172a',
                                borderColor: '#475569',
                                borderRadius: '8px',
                                fontSize: '12px',
                                color: '#f8fafc',
                              }}
                              labelFormatter={(_label, payload) => {
                                const rawDate = payload?.[0]?.payload?.date;
                                return rawDate
                                  ? formatEthiopianDate(rawDate, language)
                                  : String(_label || '');
                              }}
                              formatter={(value: any) => [
                                `${formatNum(Number(value || 0))} ${t('vf_birr')}`,
                                t('vf_unitPrice'),
                              ]}
                            />
                            <Line
                              type="monotone"
                              dataKey="price"
                              stroke={lineColor}
                              strokeWidth={2.5}
                              isAnimationActive={false}
                              dot={(dotProps: any) => {
                                const { cx, cy, payload, index } = dotProps;
                                if (typeof cx !== 'number' || typeof cy !== 'number') {
                                  return <g key={index} />;
                                }
                                const isLow = Boolean(payload?.isLow);
                                const isHigh = Boolean(payload?.isHigh);
                                const fill = isHigh
                                  ? '#fbbf24'
                                  : isLow
                                    ? '#34d399'
                                    : lineColor;
                                const radius = isHigh || isLow ? 5.5 : 3.5;
                                return (
                                  <circle
                                    key={`dot-${index}`}
                                    cx={cx}
                                    cy={cy}
                                    r={radius}
                                    fill={fill}
                                    stroke="#0f172a"
                                    strokeWidth={1.5}
                                  />
                                );
                              }}
                              activeDot={{ r: 6.5 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 6) BOTTOM NOTE */}
        <p className="text-[11px] text-gray-400 leading-relaxed text-center px-1 pt-1">
          {t('vf_paBottomNote')}
        </p>
      </div>
    );
  };

  const renderAuditsView = () => (
    <div className="space-y-3 min-w-0">
      <div className="bg-military-900 border border-military-700 rounded-xl p-3 min-w-0">
        {renderMonthYearSelector()}
      </div>
      <ViewerAudit
        data={data}
        filterYear={selectedYear}
        filterMonth={selectedMonth}
        activeTab={auditTab}
        onTabChange={setAuditTab}
      />
    </div>
  );

  const activeCategories: Array<{
    id: Exclude<CategoryId, 'home'>;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    labelKey: string;
  }> = [
    { id: 'manpower', icon: Users, labelKey: 'vf_catManpower' },
    { id: 'income', icon: DollarSign, labelKey: 'vf_catIncome' },
    { id: 'expenses', icon: ShoppingCart, labelKey: 'vf_catExpenses' },
    { id: 'store', icon: Package, labelKey: 'vf_catStore' },
    { id: 'prices', icon: TrendingUp, labelKey: 'vf_catPrices' },
    { id: 'audits', icon: ClipboardCheck, labelKey: 'vf_catAudits' },
  ];

  const disabledCategories: Array<{
    id: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    labelKey: string;
  }> = [];

  return createPortal(
    <div
      className="fixed inset-0 z-[450] bg-black/80 flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('vf_entryTitle')}
    >
      <div className="w-full max-w-3xl h-[100dvh] sm:h-[min(100dvh-2rem,860px)] sm:rounded-2xl bg-slate-950 text-white border-0 sm:border border-military-700 shadow-2xl flex flex-col overflow-hidden min-w-0">
        {/* FIXED HEADER */}
        <div
          className="shrink-0 bg-military-900 border-b border-military-700 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2"
          style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {category !== 'home' && (
              <button
                type="button"
                onClick={handleBack}
                aria-label={t('vf_back')}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-200 border border-gray-700 transition shrink-0 cursor-pointer"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <h2 className="text-sm sm:text-base font-bold text-white leading-snug truncate">
              {headerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClosePopup}
            aria-label={t('vf_close')}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-200 border border-gray-700 transition shrink-0 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* SCROLLABLE BODY */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3">
          {category === 'home' ? (
            <div className="space-y-3">
              <p className="text-xs sm:text-sm text-gray-300 leading-relaxed">
                {t('vf_entrySubtitle')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeCategories.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => goToCategory(cat.id)}
                      className="min-h-[64px] w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-military-900 hover:bg-military-800 border border-gold-500/50 text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-gold-500/15 border border-gold-500/40 flex items-center justify-center text-gold-400 shrink-0">
                          <Icon size={20} />
                        </div>
                        <span className="text-sm sm:text-base font-bold text-white leading-snug break-words">
                          {t(cat.labelKey)}
                        </span>
                      </div>
                      <ChevronRight size={18} className="text-gold-400 shrink-0" />
                    </button>
                  );
                })}

                {disabledCategories.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled
                      className="min-h-[64px] w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/60 border border-gray-800 text-left opacity-60 cursor-not-allowed"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-slate-800 border border-gray-700 flex items-center justify-center text-gray-400 shrink-0">
                          <Icon size={20} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-gray-300 leading-snug break-words">
                            {t(cat.labelKey)}
                          </div>
                          <div className="text-[11px] text-amber-400/90 font-semibold mt-0.5 leading-snug">
                            {t('vf_comingSoon')}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : category === 'income' ? (
            renderIncomeView()
          ) : category === 'expenses' ? (
            renderExpensesView()
          ) : category === 'store' ? (
            renderStoreView()
          ) : category === 'prices' ? (
            renderPricesView()
          ) : category === 'audits' ? (
            renderAuditsView()
          ) : (
            <div className="space-y-3 min-w-0">
              {/* MONTH & YEAR + SEARCH */}
              <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
                {renderMonthYearSelector()}

                <div className="relative min-w-0">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('vf_searchPlaceholder')}
                    className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm placeholder:text-gray-500 focus:outline-none focus:border-gold-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label={t('vf_close')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded text-gray-400 hover:text-white cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* TYPE CHIPS */}
                <div className="space-y-1.5 min-w-0">
                  <div className="text-[11px] font-bold text-gray-400 leading-snug">
                    {t('vf_typeLabel')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedType('ALL')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                        selectedType === 'ALL'
                          ? 'bg-gold-500 text-black border-gold-400'
                          : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                      }`}
                    >
                      {t('vf_all')}
                    </button>
                    {TYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSelectedType(opt.value)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                          selectedType === opt.value
                            ? 'bg-gold-500 text-black border-gold-400'
                            : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                        }`}
                      >
                        {t(opt.labelKey)}
                      </button>
                    ))}
                    {hasActiveCreditInMonth && (
                      <button
                        type="button"
                        onClick={() => setSelectedType('UNPAID')}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                          selectedType === 'UNPAID'
                            ? 'bg-amber-400 text-black border-amber-300'
                            : 'bg-slate-950 text-amber-300 border-amber-500/40 hover:border-amber-400'
                        }`}
                      >
                        {t('ce_creditEaterTitle')}
                      </button>
                    )}
                  </div>
                </div>

                {/* COMMAND CHIPS */}
                <div className="space-y-1.5 min-w-0">
                  <div className="text-[11px] font-bold text-gray-400 leading-snug">
                    {t('command')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCommand('ALL')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                        selectedCommand === 'ALL'
                          ? 'bg-blue-500 text-black border-blue-300'
                          : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                      }`}
                    >
                      {t('vf_all')}
                    </button>
                    {COMMAND_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSelectedCommand(opt.value)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer leading-snug ${
                          selectedCommand === opt.value
                            ? 'bg-blue-500 text-black border-blue-300'
                            : 'bg-slate-950 text-gray-300 border-gray-700 hover:border-gray-500'
                        }`}
                      >
                        {t(opt.labelKey)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* SUMMARY (ALWAYS VISIBLE) */}
              <div className="bg-slate-900 border border-gold-500/40 rounded-xl p-3 space-y-2.5 min-w-0">
                <div className="text-xs font-bold text-gold-400 uppercase tracking-wide leading-snug">
                  {t('vf_summaryTitle')}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2.5 min-w-0">
                    <div className="text-[11px] text-gray-400 leading-snug break-words">
                      {t('vf_peopleCount')}
                    </div>
                    <div className="text-base sm:text-lg font-bold text-white font-mono mt-0.5 break-words">
                      {formatNum(summary.count)}{' '}
                      <span className="font-sans text-xs font-semibold text-gray-300">
                        {personUnit(summary.count)}
                      </span>
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2.5 min-w-0">
                    <div className="text-[11px] text-gray-400 leading-snug break-words">
                      {t('vf_totalPaid')}
                    </div>
                    <div className="text-base sm:text-lg font-bold text-emerald-400 font-mono mt-0.5 break-words">
                      {formatNum(summary.totalAmount)}{' '}
                      <span className="font-sans text-xs font-semibold text-emerald-300">
                        {t('vf_birr')}
                      </span>
                    </div>
                  </div>
                </div>

                {(summary.groups.length > 0 || summary.activeCreditCount > 0) && (
                  <div className="space-y-1 pt-1 border-t border-gray-800">
                    {summary.groups.length > 0 && (
                      <>
                        <div className="text-[11px] font-bold text-gray-400 leading-snug">
                          {t('vf_groupedPayments')}
                        </div>
                        <div className="space-y-1 text-xs sm:text-sm text-gray-200">
                          {summary.groups.map((g) => (
                            <div key={g.amount} className="flex flex-wrap items-center justify-between gap-2 break-words">
                              <span>
                                {formatNum(g.count)} {personUnit(g.count)} × {formatNum(g.amount)} {t('vf_birr')}
                              </span>
                              <span className="font-bold font-mono text-white whitespace-nowrap">
                                = {formatNum(g.count * g.amount)} <span className="font-sans font-semibold">{t('vf_birr')}</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                    {summary.activeCreditCount > 0 && (
                      <div className="text-xs sm:text-sm font-semibold text-amber-300 leading-snug pt-0.5 break-words">
                        {manpowerDailyRate.rateKnown && summary.activeCreditAmount !== null ? (
                          t('vf_creditSummaryLine')
                            .replace('{n}', formatNum(summary.activeCreditCount))
                            .replace('{amount}', formatNum(summary.activeCreditAmount))
                        ) : (
                          <>
                            <span>
                              {t('vf_creditSummaryLineUnknown').replace('{n}', formatNum(summary.activeCreditCount))}
                            </span>{' '}
                            <span className="text-amber-200 font-normal">({t('ce_rateUnknown')})</span>
                          </>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 mt-1 border-t border-gray-800 text-xs sm:text-sm font-bold text-gold-400 font-mono">
                      <span className="font-sans">{t('vf_grandTotal')}</span>
                      <span>
                        {formatNum(summary.totalAmount)} <span className="font-sans">{t('vf_birr')}</span>
                      </span>
                    </div>
                  </div>
                )}

                {summary.typeBreakdown.length > 1 && (
                  <div className="space-y-1 pt-2 border-t border-gray-800">
                    <div className="text-[11px] font-bold text-gray-400 leading-snug">
                      {t('vf_byType')}
                    </div>
                    <div className="space-y-1 text-xs">
                      {summary.typeBreakdown.map((row) => (
                        <div key={row.type} className="flex flex-wrap items-center justify-between gap-2 text-gray-200">
                          <span className="break-words">{getTypeLabel(row.type)}</span>
                          <span className="font-mono text-white font-semibold">
                            {formatNum(row.count)} {personUnit(row.count)} • {formatNum(row.total)}{' '}
                            <span className="font-sans">{t('vf_birr')}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* RESULTS OR DETAIL */}
              {filteredManpower.length === 0 ? (
                <div className="bg-slate-900/60 border border-gray-800 rounded-xl p-6 text-center text-xs sm:text-sm text-gray-400">
                  {t('vf_noResults')}
                </div>
              ) : selectedPerson ? (
                renderPersonDetail(selectedPerson)
              ) : (
                <div className="space-y-2">
                  {filteredManpower.map((m) => {
                    const amt = getRecordedManpowerAmount(m);
                    const fullName = `${m.firstName || ''} ${m.lastName || ''}`.trim() || '—';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => openPerson(m.id)}
                        className="w-full text-left bg-slate-900 hover:bg-slate-800 border border-gray-800 hover:border-gold-500/40 rounded-xl p-3 transition flex items-start justify-between gap-3 cursor-pointer min-w-0"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-sm font-bold text-white leading-snug break-words">
                            {fullName}
                          </div>
                          <div className="text-xs text-gold-400 font-semibold leading-snug break-words">
                            {m.rank || '—'}
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            <span className="px-2 py-0.5 rounded bg-blue-900/40 text-blue-300 border border-blue-500/30 leading-snug">
                              {getCommandLabel(m.command)}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-gray-300 border border-gray-700 leading-snug">
                              {getTypeLabel(m.type)}
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right space-y-1 max-w-[55%]">
                          {isCreditCancelled(m) ? (
                            <div className="space-y-1">
                              <div className="text-xs font-bold text-gray-200 font-mono whitespace-nowrap">
                                0 <span className="font-sans font-semibold">{t('vf_birr')}</span>
                              </div>
                              <div className="inline-block px-2 py-0.5 rounded bg-gray-800 text-gray-200 border border-gray-600 text-[11px] font-semibold leading-snug">
                                {t('ce_badgeCreditCancelled')}
                              </div>
                            </div>
                          ) : isCreditEater(m) ? (
                            <div className="text-xs font-bold text-amber-300 leading-snug break-words">
                              {manpowerDailyRate.rateKnown && manpowerDailyRate.rate !== null
                                ? t('vf_creditCardLine')
                                    .replace('{days}', String(getCreditDays(m, todayEth)))
                                    .replace('{rate}', formatCreditRate(manpowerDailyRate.rate))
                                    .replace('{amount}', formatNum(getCreditAmount(m, manpowerDailyRate.rate, todayEth) ?? 0))
                                : t('vf_creditCardUnknown')}
                            </div>
                          ) : (
                            <div className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap">
                              {formatNum(amt)}
                            </div>
                          )}
                          <ChevronRight size={16} className="ml-auto text-gray-500" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* FIXED FOOTER */}
        <div
          className="shrink-0 bg-military-900 border-t border-military-700 px-3 sm:px-4 py-2 text-center text-[11px] text-gray-400 leading-snug"
          style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        >
          {t('vf_readOnlyFooter')}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ViewerFinder;
