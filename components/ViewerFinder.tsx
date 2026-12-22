import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ChevronRight,
  ClipboardCheck,
  DollarSign,
  Package,
  Search,
  ShoppingCart,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { Command, Manpower, ManpowerType } from '../types';
import { getManpowerAmount } from '../services/financeSummary';
import { getEthiopianYearMonth, normalizeEthiopianDateString } from '../services/db';
import {
  ETHIOPIAN_MONTHS,
  ETHIOPIAN_MONTHS_AMHARIC,
  formatEthiopianDate,
  getCurrentEthiopianDate,
} from '../services/ethiopianDate';
import { useLanguage } from '../contexts/LanguageContext';

interface ViewerFinderProps {
  isOpen: boolean;
  onClose: () => void;
  manpower: Manpower[];
  defaultMonth: string;
  defaultYear: string;
}

type CategoryId = 'home' | 'manpower';
type PeriodStatus = 'current' | 'finished' | 'upcoming' | 'unknown';

const TYPE_OPTIONS: Array<{ value: ManpowerType; labelKey: string }> = [
  { value: ManpowerType.PAYROLL, labelKey: 'vf_typePayroll' },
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
  [ManpowerType.PAYROLL]: 'vf_typePayroll',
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

const hasRecordedAmount = (m: Manpower): boolean => {
  const num = Number(m.amount);
  return Number.isFinite(num) && num > 0;
};

const doesPeriodOverlapMonth = (m: Manpower, year: string, month: string): boolean => {
  const y = parseInt(String(year), 10);
  const mo = parseInt(String(month), 10);
  if (isNaN(y) || isNaN(mo)) return false;
  const targetYM = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}`;
  const startYM = getEthiopianYearMonth(m.startDate);
  const endYM = getEthiopianYearMonth(m.endDate);

  if (startYM && endYM) {
    const low = startYM <= endYM ? startYM : endYM;
    const high = startYM <= endYM ? endYM : startYM;
    return low <= targetYM && high >= targetYM;
  }
  if (startYM) return startYM === targetYM;
  if (endYM) return endYM === targetYM;
  return false;
};

const getPeriodStatus = (m: Manpower, todayEth: string): PeriodStatus => {
  const start = normalizeEthiopianDateString(m.startDate);
  const end = normalizeEthiopianDateString(m.endDate);
  if (!start && !end) return 'unknown';
  if (end && end < todayEth) return 'finished';
  if (start && start > todayEth) return 'upcoming';
  return 'current';
};

const formatNum = (value: number): string => value.toLocaleString('en-US');

const ViewerFinder: React.FC<ViewerFinderProps> = ({
  isOpen,
  onClose,
  manpower,
  defaultMonth,
  defaultYear,
}) => {
  const { t, language } = useLanguage();

  const [category, setCategory] = useState<CategoryId>('home');
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [selectedCommand, setSelectedCommand] = useState<string>('ALL');
  const [activePersonId, setActivePersonId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCategory('home');
    setSelectedMonth(defaultMonth.padStart(2, '0'));
    setSelectedYear(defaultYear);
    setSearchQuery('');
    setSelectedType('ALL');
    setSelectedCommand('ALL');
    setActivePersonId(null);
  }, [isOpen, defaultMonth, defaultYear]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const todayEth = useMemo(() => getCurrentEthiopianDate(), []);

  const yearOptions = useMemo(() => {
    const years = new Set<string>();
    const currentY = todayEth.split('-')[0];
    if (defaultYear) years.add(String(defaultYear));
    if (currentY) years.add(currentY);
    manpower.forEach((m) => {
      const sYM = getEthiopianYearMonth(m.startDate);
      const eYM = getEthiopianYearMonth(m.endDate);
      if (sYM) years.add(sYM.slice(0, 4));
      if (eYM) years.add(eYM.slice(0, 4));
    });
    const baseNum = parseInt(currentY || defaultYear || '2018', 10);
    if (!isNaN(baseNum)) {
      for (let i = -2; i <= 1; i++) years.add(String(baseNum + i));
    }
    return Array.from(years).sort((a, b) => Number(a) - Number(b));
  }, [manpower, defaultYear, todayEth]);

  const monthOptions = useMemo(() => {
    const names = language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC : ETHIOPIAN_MONTHS;
    return names.map((name, idx) => ({
      value: String(idx + 1).padStart(2, '0'),
      label: `${idx + 1}. ${name}`,
    }));
  }, [language]);

  const filteredManpower = useMemo(() => {
    const rawQ = searchQuery.trim();
    const normQ = normalizeNameSearch(rawQ);
    const cleanedNumeric = rawQ.replace(/,/g, '');
    const numericQuery = /^\d+(?:\.\d+)?$/.test(cleanedNumeric) ? Number(cleanedNumeric) : null;

    return manpower.filter((m) => {
      if (!doesPeriodOverlapMonth(m, selectedYear, selectedMonth)) return false;
      if (selectedType !== 'ALL' && m.type !== selectedType) return false;
      if (selectedCommand !== 'ALL' && m.command !== selectedCommand) return false;

      if (rawQ) {
        const first = normalizeNameSearch(m.firstName);
        const last = normalizeNameSearch(m.lastName);
        const full = first + last;
        const reverse = last + first;
        const nameMatch =
          Boolean(normQ) &&
          (first.includes(normQ) || last.includes(normQ) || full.includes(normQ) || reverse.includes(normQ));
        const amountMatch = numericQuery !== null && getManpowerAmount(m) === numericQuery;
        if (!nameMatch && !amountMatch) return false;
      }

      return true;
    });
  }, [manpower, selectedYear, selectedMonth, selectedType, selectedCommand, searchQuery]);

  const summary = useMemo(() => {
    let totalAmount = 0;
    let hasAnyDefault = false;
    const groupMap = new Map<number, { amount: number; count: number; hasDefault: boolean }>();
    const typeMap = new Map<string, { type: string; count: number; total: number }>();

    filteredManpower.forEach((m) => {
      const amt = getManpowerAmount(m);
      const isDefault = !hasRecordedAmount(m);
      if (isDefault) hasAnyDefault = true;
      totalAmount += amt;

      const existingGroup = groupMap.get(amt);
      if (existingGroup) {
        existingGroup.count += 1;
        if (isDefault) existingGroup.hasDefault = true;
      } else {
        groupMap.set(amt, { amount: amt, count: 1, hasDefault: isDefault });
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
      hasAnyDefault,
      groups,
      typeBreakdown,
    };
  }, [filteredManpower]);

  useEffect(() => {
    if (activePersonId && !filteredManpower.some((m) => m.id === activePersonId)) {
      setActivePersonId(null);
    }
  }, [filteredManpower, activePersonId]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isSingleResult = filteredManpower.length === 1;
  const selectedPerson = isSingleResult
    ? filteredManpower[0]
    : activePersonId
      ? filteredManpower.find((m) => m.id === activePersonId) || null
      : null;

  const getTypeLabel = (typeVal: string): string => {
    const key = TYPE_LABEL_MAP[typeVal];
    return key ? t(key) : typeVal;
  };

  const getCommandLabel = (cmdVal: string): string => {
    const key = COMMAND_LABEL_MAP[cmdVal];
    return key ? t(key) : cmdVal;
  };

  const handleBack = () => {
    if (category === 'manpower' && selectedPerson && !isSingleResult) {
      setActivePersonId(null);
      return;
    }
    setActivePersonId(null);
    setCategory('home');
  };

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
    const amt = getManpowerAmount(m);
    const isDefault = !hasRecordedAmount(m);
    const fullName = `${m.firstName || ''} ${m.lastName || ''}`.trim() || '—';

    return (
      <div className="bg-slate-900 border border-military-700 rounded-xl p-4 space-y-3 min-w-0">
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
            <dt className="text-[11px] text-gray-400">{t('vf_commandLabel')}</dt>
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
            <dd className="text-emerald-400 font-bold font-mono text-base mt-0.5">
              {formatNum(amt)}{isDefault ? ' *' : ''}
            </dd>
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

  const disabledCategories = [
    { id: 'income', icon: DollarSign, labelKey: 'vf_catIncome' },
    { id: 'expenses', icon: ShoppingCart, labelKey: 'vf_catExpenses' },
    { id: 'store', icon: Package, labelKey: 'vf_catStore' },
    { id: 'prices', icon: TrendingUp, labelKey: 'vf_catPrices' },
    { id: 'audits', icon: ClipboardCheck, labelKey: 'vf_catAudits' },
  ];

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
              {category === 'home' ? t('vf_entryTitle') : t('vf_catManpower')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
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
                <button
                  type="button"
                  onClick={() => setCategory('manpower')}
                  className="min-h-[64px] w-full flex items-center justify-between gap-3 p-3.5 rounded-xl bg-military-900 hover:bg-military-800 border border-gold-500/50 text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-gold-500/15 border border-gold-500/40 flex items-center justify-center text-gold-400 shrink-0">
                      <Users size={20} />
                    </div>
                    <span className="text-sm sm:text-base font-bold text-white leading-snug break-words">
                      {t('vf_catManpower')}
                    </span>
                  </div>
                  <ChevronRight size={18} className="text-gold-400 shrink-0" />
                </button>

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
          ) : (
            <div className="space-y-3 min-w-0">
              {/* MONTH & YEAR + SEARCH */}
              <div className="bg-military-900 border border-military-700 rounded-xl p-3 space-y-2.5 min-w-0">
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 min-w-0">
                    <span className="text-[11px] font-bold text-amber-400 leading-snug">
                      {t('vf_month')}
                    </span>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm font-semibold focus:outline-none focus:border-gold-500"
                    >
                      {monthOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 min-w-0">
                    <span className="text-[11px] font-bold text-amber-400 leading-snug">
                      {t('vf_year')}
                    </span>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-950 border border-gray-700 text-white text-xs sm:text-sm font-semibold focus:outline-none focus:border-gold-500"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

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
                  </div>
                </div>

                {/* COMMAND CHIPS */}
                <div className="space-y-1.5 min-w-0">
                  <div className="text-[11px] font-bold text-gray-400 leading-snug">
                    {t('vf_commandLabel')}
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
                    <div className="text-lg sm:text-xl font-bold text-white font-mono mt-0.5">
                      {formatNum(summary.count)}
                    </div>
                  </div>
                  <div className="bg-slate-950/70 border border-gray-800 rounded-lg p-2.5 min-w-0">
                    <div className="text-[11px] text-gray-400 leading-snug break-words">
                      {t('vf_totalPaid')}
                    </div>
                    <div className="text-lg sm:text-xl font-bold text-emerald-400 font-mono mt-0.5 break-all">
                      {formatNum(summary.totalAmount)}{summary.hasAnyDefault ? ' *' : ''}
                    </div>
                  </div>
                </div>

                {summary.groups.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-gray-800">
                    <div className="text-[11px] font-bold text-gray-400 leading-snug">
                      {t('vf_groupedPayments')}
                    </div>
                    <div className="space-y-1 font-mono text-xs sm:text-sm text-gray-200">
                      {summary.groups.map((g) => (
                        <div key={g.amount} className="flex flex-wrap items-center justify-between gap-2 break-words">
                          <span>
                            {formatNum(g.count)} × {formatNum(g.amount)}
                            {g.hasDefault ? ' *' : ''}
                          </span>
                          <span className="font-bold text-white">= {formatNum(g.count * g.amount)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 mt-1 border-t border-gray-800 text-xs sm:text-sm font-bold text-gold-400 font-mono">
                      <span className="font-sans">{t('vf_grandTotal')}</span>
                      <span>
                        {formatNum(summary.totalAmount)}{summary.hasAnyDefault ? ' *' : ''}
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
                            {formatNum(row.count)} • {formatNum(row.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {summary.hasAnyDefault && (
                  <p className="text-[11px] text-amber-300/90 leading-relaxed pt-1 border-t border-gray-800">
                    {t('vf_defaultAmountNote')}
                  </p>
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
                    const amt = getManpowerAmount(m);
                    const isDefault = !hasRecordedAmount(m);
                    const fullName = `${m.firstName || ''} ${m.lastName || ''}`.trim() || '—';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActivePersonId(m.id)}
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
                        <div className="shrink-0 text-right space-y-1">
                          <div className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap">
                            {formatNum(amt)}{isDefault ? ' *' : ''}
                          </div>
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
