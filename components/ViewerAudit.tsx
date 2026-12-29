import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calendar } from 'lucide-react';
import { AppData, Command, CommitteeMember, Manpower, ManpowerType } from '../types';
import {
  getCurrentCommitteeMemberByRole,
  isManpowerInMonth,
  isManpowerOnAbsence,
  isRefundForManpower,
  normalizeEthiopianDateString,
} from '../services/db';
import {
  ETHIOPIAN_MONTHS,
  ETHIOPIAN_MONTHS_AMHARIC,
  formatEthiopianDate,
  getCurrentEthiopianDate,
  getDaysInEthiopianMonth,
} from '../services/ethiopianDate';
import { formatRankDisplay } from './GroupedRankSelect';
import { useLanguage } from '../contexts/LanguageContext';

export type ViewerAuditTab = 'automated' | 'marketHistory';

interface ViewerAuditProps {
  data: AppData | null;
  filterYear: string;
  filterMonth: string;
  activeTab: ViewerAuditTab;
  onTabChange: (tab: ViewerAuditTab) => void;
}

// Defaults mirrored from AutomatedAudit in pages/Audit.tsx (lines 44-79)
const DEFAULT_LEADER_NAME = 'ሻ/ል ጌታሰው';
const DEFAULT_AUDITOR_NAME = '፲/አለቃ አንዱዓለም ኮሪያ';
const DEFAULT_RECIPIENT = 'ለ4ኛ አ/ም/ም/አዛዥ ለኤር ሎጀስቲክ';
const DEFAULT_CITY = 'ባህር ዳር';
const DEFAULT_SUBJECT_PREFIX = 'ጉዳዩ';
const DEFAULT_DINING_NAME = 'የሜድሮክ ግብር ቤት ኮምቴ ሰብሳቢ';

const STICKY_TH_BASE =
  'sticky top-0 z-10 bg-gray-200 border-b border-black p-1.5 font-bold uppercase text-black leading-snug break-words align-bottom';

const ViewerAudit: React.FC<ViewerAuditProps> = ({
  data,
  filterYear,
  filterMonth,
  activeTab,
  onTabChange,
}) => {
  const { t, language } = useLanguage();
  const [selectedDate, setSelectedDate] = useState<string>('');

  const normalizedYear = String(filterYear);
  const normalizedMonth = String(filterMonth).padStart(2, '0');
  const todayEthDate = useMemo(() => getCurrentEthiopianDate(), []);

  // --- AUTOMATED AUDIT CALCULATIONS (mirrored from pages/Audit.tsx lines 47-358) ---
  const automated = useMemo(() => {
    const safeData = {
      manpower: data?.manpower || [],
      incomeItems: data?.incomeItems || [],
      subsidies: data?.subsidies || [],
      transfers: data?.transfers || [],
      expenses: data?.expenses || [],
      refunds: data?.refunds || [],
      storeItems: data?.storeItems || [],
      committeeMembers: data?.committeeMembers || [],
    };

    const formatCommitteeSignatory = (
      member: CommitteeMember | null,
      fallback: string
    ): string => {
      if (!member) return fallback;
      const rankText = member.rank ? formatRankDisplay(member.rank, member.command, t) : '';
      const hasValidRank = Boolean(rankText && rankText !== '--' && rankText !== '-');
      return hasValidRank ? `${rankText} ${member.fullName}` : member.fullName;
    };

    const committeeMembers = Array.isArray(safeData.committeeMembers)
      ? safeData.committeeMembers
      : [];
    const leaderName = formatCommitteeSignatory(
      getCurrentCommitteeMemberByRole(committeeMembers, 'ኮምቴ ሰብሳቢ', todayEthDate).member,
      DEFAULT_LEADER_NAME
    );
    const auditorName = formatCommitteeSignatory(
      getCurrentCommitteeMemberByRole(committeeMembers, 'ኦዲተር', todayEthDate).member,
      DEFAULT_AUDITOR_NAME
    );

    const monthIndex = parseInt(normalizedMonth, 10) - 1;
    const mName =
      language === 'am'
        ? ETHIOPIAN_MONTHS_AMHARIC[monthIndex] || ''
        : ETHIOPIAN_MONTHS[monthIndex] || '';
    const daysInSelectedMonth = getDaysInEthiopianMonth(normalizedYear, normalizedMonth);
    const letterDate =
      language === 'am'
        ? `${mName} ${daysInSelectedMonth} ቀን ${normalizedYear} ዓ/ም`
        : `${mName} ${daysInSelectedMonth}, ${normalizedYear}`;

    // Strict string-split month filter (Audit.tsx lines 133-139)
    const isSameYM = (dateStr?: string): boolean => {
      if (!dateStr) return false;
      const [y, m] = String(dateStr).split('-');
      return y === normalizedYear && m === normalizedMonth;
    };

    // Manpower selection and active/inactive day logic (Audit.tsx lines 143-198)
    const filterYM = `${normalizedYear.padStart(4, '0')}-${normalizedMonth.padStart(2, '0')}`;
    const monthStart = `${filterYM}-01`;
    const monthEnd = `${filterYM}-${daysInSelectedMonth.toString().padStart(2, '0')}`;

    const relevantManpower = safeData.manpower.filter((m) =>
      isManpowerInMonth(m, normalizedYear, normalizedMonth)
    );

    const rawCurrentDay = parseInt(todayEthDate.split('-')[2], 10) || daysInSelectedMonth;
    const currentDay = Math.min(rawCurrentDay, daysInSelectedMonth);
    const [currY, currM] = todayEthDate.split('-');
    const isFutureMonth =
      parseInt(normalizedYear, 10) > parseInt(currY, 10) ||
      (parseInt(normalizedYear, 10) === parseInt(currY, 10) &&
        parseInt(normalizedMonth, 10) > parseInt(currM, 10));

    const getEffectiveRange = (m: Manpower) => {
      const normStart = normalizeEthiopianDateString(m.startDate);
      const normEnd = normalizeEthiopianDateString(m.endDate);

      let startDay = 1;
      let endDay = daysInSelectedMonth;

      if (normStart) {
        const [sY, sM, sD] = normStart.split('-');
        if (`${sY}-${sM}` === filterYM) {
          startDay = parseInt(sD, 10) || 1;
        } else if (normStart > monthStart) {
          startDay = daysInSelectedMonth + 1;
        }
      }

      if (normEnd) {
        const [eY, eM, eD] = normEnd.split('-');
        if (`${eY}-${eM}` === filterYM) {
          endDay = parseInt(eD, 10) || daysInSelectedMonth;
        } else if (normEnd < monthEnd) {
          endDay = 0;
        }
      }

      return { startDay, endDay };
    };

    const getEffectiveCreditRange = (m: Manpower) => {
      const normStart = normalizeEthiopianDateString(m.creditStartDate);
      if (!normStart) {
        return { startDay: daysInSelectedMonth + 1, endDay: 0 };
      }
      const normEnd = normalizeEthiopianDateString(m.creditEndDate);

      let startDay = 1;
      let endDay = daysInSelectedMonth;

      const [sY, sM, sD] = normStart.split('-');
      if (`${sY}-${sM}` === filterYM) {
        startDay = parseInt(sD, 10) || 1;
      } else if (normStart > monthStart) {
        startDay = daysInSelectedMonth + 1;
      }

      if (normEnd) {
        const [eY, eM, eD] = normEnd.split('-');
        if (`${eY}-${eM}` === filterYM) {
          endDay = parseInt(eD, 10) || daysInSelectedMonth;
        } else if (normEnd < monthEnd) {
          endDay = 0;
        }
      }

      return { startDay, endDay };
    };

    const targetDate = `${filterYM}-${currentDay.toString().padStart(2, '0')}`;
    const isManpowerActive = (m: Manpower) => {
      if (isFutureMonth) return true;
      if (isManpowerOnAbsence(m, targetDate, safeData.refunds || [])) return false;
      const { startDay, endDay } = getEffectiveRange(m);
      const inPaidRange = endDay >= startDay && currentDay >= startDay && currentDay <= endDay;
      if (inPaidRange) return true;
      const { startDay: cStartDay, endDay: cEndDay } = getEffectiveCreditRange(m);
      return cEndDay >= cStartDay && currentDay >= cStartDay && currentDay <= cEndDay;
    };

    // Financials (Audit.tsx lines 201-315, default useStandardRate = false)
    const payrollList: Manpower[] = [];
    const gfList: Manpower[] = [];
    const navyList: Manpower[] = [];
    const sfList: Manpower[] = [];
    const commandoList: Manpower[] = [];
    const civilList: Manpower[] = [];
    const fullCashList: Manpower[] = [];
    const halfCashList: Manpower[] = [];
    const transientList: Manpower[] = [];

    relevantManpower.forEach((m) => {
      if (m.type === ManpowerType.HALF_CASH) {
        halfCashList.push(m);
      } else if (m.type === ManpowerType.TRANSIENT) {
        transientList.push(m);
      } else {
        if (m.type === ManpowerType.PAYROLL) payrollList.push(m);
        else if (m.command === Command.GF) gfList.push(m);
        else if (m.command === Command.NV) navyList.push(m);
        else if (m.command === Command.SF) sfList.push(m);
        else if (m.command === Command.COMMANDO) commandoList.push(m);
        else if (m.command === Command.CIVIL) civilList.push(m);
        else fullCashList.push(m);
      }
    });

    const getCategoryTotal = (list: Manpower[]) =>
      list.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);

    const payrollTotal = getCategoryTotal(payrollList);
    const gfTotal = getCategoryTotal(gfList);
    const navyTotal = getCategoryTotal(navyList);
    const sfTotal = getCategoryTotal(sfList);
    const commandoTotal = getCategoryTotal(commandoList);
    const civilTotal = getCategoryTotal(civilList);
    const fullCashTotal = getCategoryTotal(fullCashList);
    const halfCashTotal = halfCashList.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
    const transientTotal = transientList.reduce(
      (acc, c) => Number(acc) + Number(c.amount || 0),
      0
    );

    const itemsInMonth = safeData.incomeItems.filter((i) => isSameYM(i.date));
    const itemsTotal = itemsInMonth.reduce(
      (acc, i) => Number(acc) + Number(i.amount) * Number(i.singlePrice),
      0
    );

    const subsidyInMonth = safeData.subsidies.filter((s) => isSameYM(s.date));
    const subsidyFinancial = subsidyInMonth
      .filter((s) => s.type === 'Financial')
      .reduce((acc, s) => Number(acc) + Number(s.amount), 0);
    const foodSubsidies = subsidyInMonth.filter((s) => s.type === 'Food');

    const transferredItems = safeData.storeItems
      .filter((i) => isSameYM(i.date))
      .filter((i) => i.category === 'transfer');
    const totalTransferredValue = transferredItems.reduce(
      (acc, i) => acc + Number(i.amount) * Number(i.singlePrice),
      0
    );

    const currentMonthNameEng = ETHIOPIAN_MONTHS[monthIndex];
    const transfersIn = safeData.transfers.filter((tr) => tr.dateTo === currentMonthNameEng);
    const transferTotal = transfersIn.reduce((acc, tr) => Number(acc) + Number(tr.amount), 0);

    // Expenditure & Market Aggregation (Audit.tsx lines 281-314)
    const expensesInMonth = safeData.expenses.filter((e) => isSameYM(e.date));
    const marketExpenses = expensesInMonth.filter((e) => e.category === 'Market');

    const aggregatedMarketExpenses = marketExpenses.reduce((acc: any[], curr) => {
      const existing = acc.find(
        (item) => item.itemName.toLowerCase().trim() === curr.itemName.toLowerCase().trim()
      );
      const currTotalCost = Number(curr.amount) * Number(curr.singlePrice || 0);
      if (existing) {
        existing.amount = Number(existing.amount) + Number(curr.amount);
        existing.tempTotalCost = Number(existing.tempTotalCost) + currTotalCost;
        if (existing.amount > 0) {
          existing.singlePrice = existing.tempTotalCost / existing.amount;
        }
      } else {
        acc.push({ ...curr, amount: Number(curr.amount), tempTotalCost: currTotalCost });
      }
      return acc;
    }, []);

    const marketTotal = aggregatedMarketExpenses.reduce(
      (acc, e) => Number(acc) + Number(e.tempTotalCost),
      0
    );
    const wageTotal = expensesInMonth
      .filter((e) => e.category === 'Wage')
      .reduce((acc, e) => Number(acc) + Number(e.amount), 0);
    const otherTotal = expensesInMonth
      .filter((e) => e.category === 'Other')
      .reduce((acc, e) => Number(acc) + Number(e.amount), 0);

    const refundsInMonth = safeData.refunds.filter((r) => isSameYM(r.stopDate));
    const refundTotal = refundsInMonth.reduce((acc, r) => Number(acc) + Number(r.amount), 0);
    const refundCount = new Set(
      refundsInMonth.map((r) => {
        if (r.manpowerId && r.manpowerId.trim() !== '') return `id:${r.manpowerId}`;
        const matched = safeData.manpower.find((m) => isRefundForManpower(r, m));
        if (matched) return `id:${matched.id}`;
        return `name:${(r.firstName || '').toLowerCase().trim()}|${(r.lastName || '').toLowerCase().trim()}`;
      })
    ).size;

    const totalIncomeCalc =
      payrollTotal +
      gfTotal +
      navyTotal +
      sfTotal +
      commandoTotal +
      civilTotal +
      fullCashTotal +
      halfCashTotal +
      transientTotal +
      itemsTotal +
      subsidyFinancial +
      transferTotal;
    const totalExpenseCalc = marketTotal + wageTotal + refundTotal + otherTotal;
    const netResult = totalIncomeCalc - totalExpenseCalc;

    // Roster sorting (Audit.tsx lines 317-325)
    const sortedManpower = [...relevantManpower].sort((a, b) => {
      if (a.type < b.type) return -1;
      if (a.type > b.type) return 1;
      return 0;
    });

    const rosterRows = sortedManpower.map((m) => ({
      m,
      active: isFutureMonth ? true : isManpowerActive(m),
      displayAmount: Number(m.amount) || 0,
    }));
    const activeCount = rosterRows.filter((r) => r.active).length;
    const inactiveCount = rosterRows.length - activeCount;
    const rosterTotal = rosterRows.reduce((acc, r) => acc + r.displayAmount, 0);

    // Logical report sections after the cover letter: Summary, Market, Transfers, [Food Subsidies], Manpower
    const reportSectionCount = 4 + (foodSubsidies.length > 0 ? 1 : 0);

    return {
      leaderName,
      auditorName,
      mName,
      letterDate,
      payrollList,
      gfList,
      navyList,
      sfList,
      commandoList,
      civilList,
      fullCashList,
      halfCashList,
      transientList,
      payrollTotal,
      gfTotal,
      navyTotal,
      sfTotal,
      commandoTotal,
      civilTotal,
      fullCashTotal,
      halfCashTotal,
      transientTotal,
      itemsTotal,
      subsidyFinancial,
      foodSubsidies,
      transferredItems,
      totalTransferredValue,
      transferTotal,
      aggregatedMarketExpenses,
      marketTotal,
      wageTotal,
      otherTotal,
      refundTotal,
      refundCount,
      totalIncomeCalc,
      totalExpenseCalc,
      netResult,
      rosterRows,
      activeCount,
      inactiveCount,
      rosterTotal,
      reportSectionCount,
    };
  }, [data, normalizedYear, normalizedMonth, language, t, todayEthDate]);

  // --- MARKET HISTORY AUDIT CALCULATIONS (mirrored from pages/Audit.tsx lines 1668-1788) ---
  const monthExpenses = useMemo(() => {
    return (data?.expenses || []).filter((item) => {
      if (!item.date) return false;
      const [y, m] = item.date.split('-');
      return y === normalizedYear && m === normalizedMonth;
    });
  }, [data?.expenses, normalizedYear, normalizedMonth]);

  const availableDates = useMemo(() => {
    return Array.from(new Set(monthExpenses.map((item) => item.date)))
      .filter(Boolean)
      .sort();
  }, [monthExpenses]);

  const availableDatesKey = availableDates.join(',');

  useEffect(() => {
    if (availableDates.length > 0) {
      if (!selectedDate || !availableDates.includes(selectedDate)) {
        setSelectedDate(availableDates[0]);
      }
    } else {
      setSelectedDate('');
    }
  }, [normalizedMonth, normalizedYear, availableDatesKey, selectedDate, availableDates]);

  const marketHistory = useMemo(() => {
    const selectedExpenses = monthExpenses.filter((e) => e.date === selectedDate);

    const marketItems = selectedExpenses.filter(
      (e) => e.category === 'Market' || (!e.category && (e.measurement || e.singlePrice))
    );

    const otherCosts = selectedExpenses.filter(
      (e) =>
        e.category === 'Wage' ||
        e.category === 'Other' ||
        (e.category !== 'Market' && !e.measurement && !e.singlePrice)
    );

    const marketTotal = marketItems.reduce(
      (acc, item) => acc + Number(item.amount || 0) * Number(item.singlePrice || 0),
      0
    );
    const otherTotal = otherCosts.reduce((acc, item) => acc + Number(item.amount || 0), 0);
    const grandTotal = marketTotal + otherTotal;

    const buyerMap = new Map<string, { name: string; role: string }>();
    marketItems.forEach((item: any) => {
      if (!Array.isArray(item.buyers)) return;
      item.buyers.forEach((buyer: any) => {
        const rawName =
          typeof buyer === 'string'
            ? buyer
            : buyer && typeof buyer.name === 'string'
              ? buyer.name
              : '';
        const trimmedName = rawName.trim().replace(/\s+/g, ' ');
        if (!trimmedName) return;
        const trimmedRole =
          typeof buyer === 'object' && buyer !== null && typeof buyer.role === 'string'
            ? buyer.role.trim()
            : '';
        const key = trimmedName.toLowerCase();
        const existing = buyerMap.get(key);
        if (!existing) {
          buyerMap.set(key, { name: trimmedName, role: trimmedRole });
        } else if (!existing.role && trimmedRole) {
          existing.role = trimmedRole;
        }
      });
    });

    const participatingBuyers = Array.from(buyerMap.values()).map((entry) => {
      const roleLabel = entry.role ? t(entry.role) : '';
      return roleLabel ? `${entry.name} (${roleLabel})` : entry.name;
    });

    return {
      marketItems,
      otherCosts,
      marketTotal,
      otherTotal,
      grandTotal,
      participatingBuyers,
    };
  }, [monthExpenses, selectedDate, t]);

  const fmt = (val: number) => (val > 0 ? val.toLocaleString() : '--');
  const getLabel = (key: string, count: number) => `${t(key)} (${count})`;

  const renderAutomatedAudit = () => (
    <div className="bg-white text-black rounded-xl border border-gray-300 shadow-sm p-3 sm:p-5 space-y-7 text-[11px] sm:text-xs leading-snug">
      {/* 1. COVER LETTER */}
      <section className="space-y-4 pb-5 border-b-2 border-black/20">
        <div className="flex justify-end font-bold text-xs border-b border-black/20 pb-1.5 text-black">
          <p className="break-words text-right">{automated.letterDate}</p>
        </div>

        <div className="text-black space-y-0.5">
          <p className="font-bold uppercase tracking-wide text-xs break-words">
            {DEFAULT_RECIPIENT}
          </p>
          <p className="font-bold uppercase tracking-wide text-xs break-words">{DEFAULT_CITY}</p>
        </div>

        <div className="text-center text-black py-1">
          <p className="font-bold underline text-sm sm:text-base tracking-wide break-words leading-relaxed">
            {DEFAULT_SUBJECT_PREFIX}፦{' '}
            {language === 'am'
              ? `${t('auditReportFor')}${automated.mName} ${t('auditSubjectSuffix')}`
              : `${t('auditReportFor')} ${automated.mName} ${normalizedYear} ${t('auditSubjectSuffix')}`}
          </p>
        </div>

        <p className="text-justify text-xs sm:text-sm leading-relaxed text-black break-words">
          {language === 'am'
            ? `${t('auditBodyIntro')}${automated.mName} ${t('auditBodyMid')} ${normalizedYear} ${t('auditBodyEnd')} ${automated.reportSectionCount} ${t('auditBodyPages')}`
            : `${t('auditBodyIntro')} ${automated.mName} ${t('auditBodyMid')} ${normalizedYear} ${t('auditBodyEnd')} ${automated.reportSectionCount} ${t('auditBodyPages')}`}
        </p>

        <div className="pt-4 space-y-6 text-black">
          <div className="flex flex-col items-end">
            <div className="flex flex-col items-center w-48 max-w-full">
              <p className="font-bold mb-6 text-xs">{t('withRegards')}</p>
              <div className="h-0.5 bg-black w-36 mb-1.5" />
              <p className="font-bold text-xs sm:text-sm text-center break-words">
                {automated.leaderName}
              </p>
              <p className="text-[11px] uppercase font-bold text-black text-center break-words leading-snug">
                {DEFAULT_DINING_NAME}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start">
            <div className="flex flex-col items-center w-48 max-w-full">
              <div className="h-0.5 bg-black w-36 mb-1.5" />
              <p className="font-bold text-xs sm:text-sm text-center break-words">
                {automated.auditorName}
              </p>
              <p className="text-[11px] uppercase tracking-wide font-bold text-center break-words">
                {t('auditor')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INCOME & EXPENSE SUMMARY */}
      <section className="space-y-5 pb-5 border-b-2 border-black/20">
        <h2 className="text-sm sm:text-base font-bold text-center underline text-black uppercase break-words leading-snug">
          {t('incomeExpenseSummary')}
        </h2>

        <div>
          <h3 className="font-bold text-xs sm:text-sm mb-2 text-black border-b-2 border-black pb-1 break-words">
            {t('incomeTitle')}
          </h3>
          <table className="w-full table-fixed border-collapse text-[11px] sm:text-xs text-black">
            <tbody>
              {automated.payrollList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="w-[65%] p-1.5 break-words leading-snug">
                    {getLabel('payrollCount', automated.payrollList.length)}
                  </td>
                  <td className="w-[35%] p-1.5 text-right font-mono break-all">
                    {fmt(automated.payrollTotal)}
                  </td>
                </tr>
              )}
              {automated.gfList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {getLabel('groundForce', automated.gfList.length)}
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.gfTotal)}
                  </td>
                </tr>
              )}
              {automated.navyList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {getLabel('Navy', automated.navyList.length)}
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.navyTotal)}
                  </td>
                </tr>
              )}
              {automated.sfList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {getLabel('Special Force', automated.sfList.length)}
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.sfTotal)}
                  </td>
                </tr>
              )}
              {automated.commandoList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {getLabel('Commando', automated.commandoList.length)}
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.commandoTotal)}
                  </td>
                </tr>
              )}
              {automated.civilList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {getLabel('Civil', automated.civilList.length)}
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.civilTotal)}
                  </td>
                </tr>
              )}
              {automated.fullCashList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {getLabel('fullCash', automated.fullCashList.length)}
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.fullCashTotal)}
                  </td>
                </tr>
              )}
              {automated.halfCashList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {t('halfCash')} ({automated.halfCashList.length} {t('people')})
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.halfCashTotal)}
                  </td>
                </tr>
              )}
              {automated.transientList.length > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {t('transient')} ({automated.transientList.length} {t('people')})
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.transientTotal)}
                  </td>
                </tr>
              )}
              {automated.subsidyFinancial > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">{t('subsidy')}</td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.subsidyFinancial)}
                  </td>
                </tr>
              )}
              {automated.itemsTotal > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">{t('miscIncome')}</td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.itemsTotal)}
                  </td>
                </tr>
              )}
              {automated.transferTotal > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">{t('transferFromPrev')}</td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.transferTotal)}
                  </td>
                </tr>
              )}
              <tr className="font-bold bg-gray-100 border-t-2 border-black text-xs">
                <td className="w-[65%] p-2 break-words leading-snug">{t('totalIncome')}</td>
                <td className="w-[35%] p-2 text-right font-mono break-all">
                  {fmt(automated.totalIncomeCalc)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <h3 className="font-bold text-xs sm:text-sm mb-2 text-black border-b-2 border-black pb-1 break-words">
            {t('expenditureTitle')}
          </h3>
          <table className="w-full table-fixed border-collapse text-[11px] sm:text-xs text-black">
            <tbody>
              {automated.marketTotal > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="w-[65%] p-1.5 break-words leading-snug">{t('market')}</td>
                  <td className="w-[35%] p-1.5 text-right font-mono break-all">
                    {fmt(automated.marketTotal)}
                  </td>
                </tr>
              )}
              {automated.wageTotal > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">{t('wage')}</td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.wageTotal)}
                  </td>
                </tr>
              )}
              {automated.refundCount > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">
                    {t('refund')} ({automated.refundCount} {t('people')})
                  </td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.refundTotal)}
                  </td>
                </tr>
              )}
              {automated.otherTotal > 0 && (
                <tr className="border-b border-gray-300">
                  <td className="p-1.5 break-words leading-snug">{t('otherCosts')}</td>
                  <td className="p-1.5 text-right font-mono break-all">
                    {fmt(automated.otherTotal)}
                  </td>
                </tr>
              )}
              <tr className="font-bold bg-gray-100 border-t-2 border-black text-xs">
                <td className="w-[65%] p-2 break-words leading-snug">{t('totalExpense')}</td>
                <td className="w-[35%] p-2 text-right font-mono break-all">
                  {fmt(automated.totalExpenseCalc)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="border-t-4 border-double border-black pt-3 flex flex-wrap justify-between items-center gap-2 text-sm sm:text-base font-bold text-black">
          <span className="break-words">{t('netBalance')}</span>
          <span
            className={`font-mono px-2.5 py-1 rounded break-all ${
              automated.netResult >= 0 ? 'bg-gray-200' : 'bg-red-100'
            }`}
          >
            {automated.netResult.toLocaleString()} {t('birr')}
          </span>
        </div>
      </section>

      {/* 3. MARKET EXPENSE DETAIL */}
      <section className="space-y-3 pb-5 border-b-2 border-black/20">
        <h2 className="text-sm sm:text-base font-bold text-center underline text-black uppercase break-words leading-snug">
          {t('marketListTitle')}
        </h2>
        <table className="w-full table-fixed border-separate border-spacing-0 text-[11px] sm:text-xs text-black border border-black">
          <thead>
            <tr>
              <th className={`${STICKY_TH_BASE} w-[9%] text-center border-r border-black`}>
                {t('sno')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[29%] text-left border-r border-black`}>
                {t('itemType')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[12%] text-center border-r border-black`}>
                {t('quantity')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[14%] text-center border-r border-black`}>
                {t('measurement')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[17%] text-right border-r border-black`}>
                {t('singlePrice')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[19%] text-right`}>{t('totalPrice')}</th>
            </tr>
          </thead>
          <tbody>
            {automated.aggregatedMarketExpenses.map((item: any, idx: number) => (
              <tr key={item.id || idx} className="bg-white">
                <td className="border-r border-b border-black/50 p-1.5 text-center align-top">
                  {idx + 1}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 font-bold break-words leading-snug align-top">
                  {item.itemName}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 text-center break-words align-top">
                  {item.amount}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 text-center break-words leading-snug align-top">
                  {t(item.measurement)}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 text-right font-mono break-all align-top">
                  {Number(item.singlePrice).toFixed(2)}
                </td>
                <td className="border-b border-black/50 p-1.5 text-right font-mono font-bold break-all align-top">
                  {(Number(item.amount) * Number(item.singlePrice)).toLocaleString()}
                </td>
              </tr>
            ))}
            {automated.aggregatedMarketExpenses.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center italic text-gray-600">
                  {t('noMarketData')}
                </td>
              </tr>
            )}
            {automated.aggregatedMarketExpenses.length > 0 && (
              <tr className="bg-gray-200 font-bold">
                <td
                  colSpan={5}
                  className="border-t-2 border-black border-r border-black/50 p-1.5 text-right uppercase break-words"
                >
                  {t('total')}
                </td>
                <td className="border-t-2 border-black p-1.5 text-right font-mono break-all">
                  {fmt(automated.marketTotal)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {/* 4. TRANSFERS TO NEXT MONTH */}
      <section className="space-y-3 pb-5 border-b-2 border-black/20">
        <h2 className="text-sm sm:text-base font-bold text-center underline text-black uppercase break-words leading-snug">
          {t('transferNextTitle')}
        </h2>
        <table className="w-full table-fixed border-separate border-spacing-0 text-[11px] sm:text-xs text-black border border-black">
          <thead>
            <tr>
              <th className={`${STICKY_TH_BASE} w-[9%] text-center border-r border-black`}>
                {t('sno')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[29%] text-left border-r border-black`}>
                {t('itemType')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[12%] text-center border-r border-black`}>
                {t('quantity')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[14%] text-center border-r border-black`}>
                {t('measurement')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[17%] text-right border-r border-black`}>
                {t('estimation')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[19%] text-right`}>{t('totalPrice')}</th>
            </tr>
          </thead>
          <tbody>
            {automated.transferredItems.map((item: any, idx: number) => (
              <tr key={item.id || idx} className="bg-white">
                <td className="border-r border-b border-black/50 p-1.5 text-center align-top">
                  {idx + 1}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 font-bold break-words leading-snug align-top">
                  {item.name}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 text-center break-words align-top">
                  {item.amount}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 text-center break-words leading-snug align-top">
                  {t(item.measurement)}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 text-right font-mono break-all align-top">
                  {Number(item.singlePrice).toFixed(2)}
                </td>
                <td className="border-b border-black/50 p-1.5 text-right font-mono font-bold break-all align-top">
                  {(Number(item.amount) * Number(item.singlePrice)).toLocaleString()}
                </td>
              </tr>
            ))}
            {automated.transferredItems.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center italic text-gray-600">
                  {t('noTransferData')}
                </td>
              </tr>
            )}
            {automated.transferredItems.length > 0 && (
              <tr className="bg-gray-200 font-bold">
                <td
                  colSpan={5}
                  className="border-t-2 border-black border-r border-black/50 p-1.5 text-right uppercase break-words"
                >
                  {t('total')}
                </td>
                <td className="border-t-2 border-black p-1.5 text-right font-mono break-all">
                  {fmt(automated.totalTransferredValue)}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Financial Summary Block (Audit.tsx lines 610-629) */}
        <div className="mt-3 border border-black/30 bg-gray-50 p-3 rounded text-black space-y-2 text-[11px] sm:text-xs">
          <div className="flex flex-wrap justify-between items-center gap-1 py-1 border-b border-black/10">
            <span className="font-medium text-slate-800 break-words">
              {t('summaryNetBalanceCash')}
            </span>
            <span className="font-mono font-semibold text-slate-900 break-all">
              {automated.netResult.toLocaleString()} {t('birr')}
            </span>
          </div>
          <div className="flex flex-wrap justify-between items-center gap-1 py-1 border-b border-black/10">
            <span className="font-medium text-slate-800 break-words">
              {t('summaryTransferredItems')}
            </span>
            <span className="font-mono font-semibold text-slate-900 break-all">
              {automated.totalTransferredValue.toLocaleString()} {t('birr')}
            </span>
          </div>
          <div className="pt-1 flex flex-wrap justify-between items-center gap-2 text-xs sm:text-sm font-bold text-black">
            <span className="uppercase break-words">{t('summaryTotalTransferredNextMonth')}</span>
            <span
              className={`font-mono px-2.5 py-1 rounded border border-black/20 break-all ${
                automated.netResult + automated.totalTransferredValue >= 0
                  ? 'bg-gray-200 text-black'
                  : 'bg-red-100 text-red-900'
              }`}
            >
              {(automated.netResult + automated.totalTransferredValue).toLocaleString()} {t('birr')}
            </span>
          </div>
        </div>
      </section>

      {/* 4B. IN-KIND RATION SUPPORT (shown when foodSubsidies.length > 0) */}
      {automated.foodSubsidies.length > 0 && (
        <section className="space-y-3 pb-5 border-b-2 border-black/20">
          <h2 className="text-sm sm:text-base font-bold text-center underline text-black uppercase break-words leading-snug">
            {t('inKindRationSupportTitle')}
          </h2>
          <table className="w-full table-fixed border-separate border-spacing-0 text-[11px] sm:text-xs text-black border border-black">
            <thead>
              <tr>
                <th className={`${STICKY_TH_BASE} w-[10%] text-center border-r border-black`}>
                  {t('sno')}
                </th>
                <th className={`${STICKY_TH_BASE} w-[26%] text-left border-r border-black`}>
                  {t('source')}
                </th>
                <th className={`${STICKY_TH_BASE} w-[30%] text-left border-r border-black`}>
                  {t('itemName')}
                </th>
                <th className={`${STICKY_TH_BASE} w-[15%] text-center border-r border-black`}>
                  {t('quantity')}
                </th>
                <th className={`${STICKY_TH_BASE} w-[19%] text-center`}>{t('measurement')}</th>
              </tr>
            </thead>
            <tbody>
              {automated.foodSubsidies.map((item: any, idx: number) => (
                <tr key={item.id || idx} className="bg-white">
                  <td className="border-r border-b border-black/50 p-1.5 text-center align-top">
                    {idx + 1}
                  </td>
                  <td className="border-r border-b border-black/50 p-1.5 break-words leading-snug align-top">
                    {item.source || '-'}
                  </td>
                  <td className="border-r border-b border-black/50 p-1.5 font-bold break-words leading-snug align-top">
                    {item.itemName || '-'}
                  </td>
                  <td className="border-r border-b border-black/50 p-1.5 text-center font-mono break-all align-top">
                    {Number(item.amount || 0).toLocaleString()}
                  </td>
                  <td className="border-b border-black/50 p-1.5 text-center break-words leading-snug align-top">
                    {item.measurement ? t(item.measurement) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* 5. MANPOWER ROSTER */}
      <section className="space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-center underline text-black uppercase break-words leading-snug">
          {t('manpowerRosterTitle')}
        </h2>
        <table className="w-full table-fixed border-separate border-spacing-0 text-[11px] sm:text-xs text-black border border-black">
          <thead>
            <tr>
              <th className={`${STICKY_TH_BASE} w-[9%] text-center border-r border-black`}>
                {t('sno')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[20%] text-left border-r border-black`}>
                {t('rank')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[33%] text-left border-r border-black`}>
                {t('name')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[19%] text-center border-r border-black`}>
                {t('type')}
              </th>
              <th className={`${STICKY_TH_BASE} w-[19%] text-right`}>{t('payment')}</th>
            </tr>
          </thead>
          <tbody>
            {automated.rosterRows.map(({ m, active, displayAmount }, idx) => (
              <tr
                key={m.id || idx}
                className={!active ? 'text-red-600 line-through bg-red-50' : 'bg-white'}
              >
                <td className="border-r border-b border-black/50 p-1.5 text-center align-top">
                  {idx + 1}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 break-words leading-snug align-top">
                  {t(m.rank)}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 font-bold break-words leading-snug align-top">
                  {m.firstName} {m.lastName}
                </td>
                <td className="border-r border-b border-black/50 p-1.5 text-center break-words leading-snug align-top">
                  {t(m.type)}
                </td>
                <td className="border-b border-black/50 p-1.5 text-right font-mono break-all align-top">
                  {displayAmount.toLocaleString()}
                </td>
              </tr>
            ))}
            {automated.rosterRows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center italic text-gray-600">
                  {t('noManpowerData')}
                </td>
              </tr>
            )}
            <tr className="bg-gray-200 font-bold text-xs">
              <td
                colSpan={4}
                className="border-t-2 border-black border-r border-black/50 p-1.5 text-right uppercase break-words"
              >
                {t('total')}
              </td>
              <td className="border-t-2 border-black p-1.5 text-right font-mono break-all">
                {fmt(automated.rosterTotal)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="pt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] sm:text-xs font-bold border-t border-black text-black">
          <div>
            {t('activeLabel')}: {automated.activeCount}
          </div>
          <div className="text-red-600">
            {t('inactiveLabel')}: {automated.inactiveCount}
          </div>
          <div>
            {t('totalRoster')}: {automated.rosterRows.length}
          </div>
        </div>
      </section>
    </div>
  );

  const renderMarketHistoryAudit = () => {
    if (availableDates.length === 0) {
      return (
        <div className="bg-white text-black rounded-xl border border-gray-300 shadow-sm p-6 text-center space-y-2">
          <AlertTriangle size={36} className="mx-auto text-amber-600" />
          <h3 className="text-sm sm:text-base font-bold text-black">{t('marketHistory')}</h3>
          <p className="text-xs text-gray-600 leading-relaxed">{t('noMarketHistoryData')}</p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {/* Date Selector Chips */}
        <div className="bg-military-900 border border-military-700 rounded-xl p-2.5 space-y-2">
          <div className="text-[11px] font-bold text-gold-400 uppercase tracking-wide flex items-center gap-1.5">
            <Calendar size={14} className="shrink-0" />
            <span>{t('selectDate')}:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {availableDates.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDate(d)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer leading-snug ${
                  selectedDate === d
                    ? 'bg-gold-500 text-black'
                    : 'bg-slate-800 text-gray-200 hover:bg-slate-700 border border-gray-700'
                }`}
              >
                {formatEthiopianDate(d, language)}
              </button>
            ))}
          </div>
        </div>

        {/* Light Paper Sheet */}
        <div className="bg-white text-black rounded-xl border border-gray-300 shadow-sm p-3 sm:p-5 space-y-5 text-[11px] sm:text-xs leading-snug">
          <div className="flex flex-wrap justify-between items-start gap-2 border-b-2 border-black pb-2.5">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide text-black break-words">
                {t('marketHistory')}
              </h2>
              {selectedDate && (
                <p className="text-[11px] font-semibold text-gray-700 mt-0.5 break-words">
                  {formatEthiopianDate(selectedDate, language)} ({selectedDate})
                </p>
              )}
            </div>
            <div className="text-right text-[11px] text-gray-700 font-mono shrink-0">
              {normalizedYear} {t('fiscalYear')}
            </div>
          </div>

          {marketHistory.participatingBuyers.length > 0 && (
            <p className="text-[11px] sm:text-xs text-black leading-snug break-words">
              <span className="font-semibold mr-1.5">{t('participatingBuyersLabel')}</span>
              {marketHistory.participatingBuyers.length === 1 ? (
                <span>{marketHistory.participatingBuyers[0]}</span>
              ) : (
                marketHistory.participatingBuyers.map((buyerText, idx) => (
                  <span key={idx} className="mr-2.5 last:mr-0">
                    {idx + 1}. {buyerText}
                  </span>
                ))
              )}
            </p>
          )}

          {/* Market Item List Table */}
          <div className="space-y-2">
            <h3 className="text-xs sm:text-sm font-bold uppercase underline text-black break-words">
              {t('itemList')}
            </h3>
            <table className="w-full table-fixed border-separate border-spacing-0 text-[11px] sm:text-xs text-black border border-black">
              <thead>
                <tr>
                  <th className={`${STICKY_TH_BASE} w-[9%] text-center border-r border-black`}>
                    {t('sno')}
                  </th>
                  <th className={`${STICKY_TH_BASE} w-[29%] text-left border-r border-black`}>
                    {t('itemType')}
                  </th>
                  <th className={`${STICKY_TH_BASE} w-[12%] text-center border-r border-black`}>
                    {t('quantity')}
                  </th>
                  <th className={`${STICKY_TH_BASE} w-[14%] text-center border-r border-black`}>
                    {t('measurement')}
                  </th>
                  <th className={`${STICKY_TH_BASE} w-[17%] text-right border-r border-black`}>
                    {t('singlePrice')}
                  </th>
                  <th className={`${STICKY_TH_BASE} w-[19%] text-right`}>{t('totalPrice')}</th>
                </tr>
              </thead>
              <tbody>
                {marketHistory.marketItems.map((item: any, idx: number) => {
                  const itemTot = Number(item.amount || 0) * Number(item.singlePrice || 0);
                  return (
                    <tr key={item.id || idx} className="bg-white">
                      <td className="border-r border-b border-black/50 p-1.5 text-center align-top">
                        {idx + 1}
                      </td>
                      <td className="border-r border-b border-black/50 p-1.5 font-bold break-words leading-snug align-top">
                        {item.itemName || item.name || '-'}
                      </td>
                      <td className="border-r border-b border-black/50 p-1.5 text-center break-words align-top">
                        {item.amount || 0}
                      </td>
                      <td className="border-r border-b border-black/50 p-1.5 text-center break-words leading-snug align-top">
                        {item.measurement ? t(item.measurement) : '-'}
                      </td>
                      <td className="border-r border-b border-black/50 p-1.5 text-right font-mono break-all align-top">
                        {Number(item.singlePrice || 0).toFixed(2)}
                      </td>
                      <td className="border-b border-black/50 p-1.5 text-right font-mono font-bold break-all align-top">
                        {itemTot.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
                {marketHistory.marketItems.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center italic text-gray-500">
                      {t('noMarketData')}
                    </td>
                  </tr>
                )}
                {marketHistory.marketItems.length > 0 && (
                  <tr className="bg-gray-200 font-bold">
                    <td
                      colSpan={5}
                      className="border-t-2 border-black border-r border-black/50 p-1.5 text-right uppercase break-words"
                    >
                      {t('total')}
                    </td>
                    <td className="border-t-2 border-black p-1.5 text-right font-mono break-all">
                      {marketHistory.marketTotal.toLocaleString()} {t('birr')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Other Daily Costs Table */}
          {marketHistory.otherCosts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs sm:text-sm font-bold uppercase underline text-black break-words">
                {t('otherDailyCosts')}
              </h3>
              <table className="w-full table-fixed border-separate border-spacing-0 text-[11px] sm:text-xs text-black border border-black">
                <thead>
                  <tr>
                    <th className={`${STICKY_TH_BASE} w-[11%] text-center border-r border-black`}>
                      {t('sno')}
                    </th>
                    <th className={`${STICKY_TH_BASE} w-[61%] text-left border-r border-black`}>
                      {t('description')}
                    </th>
                    <th className={`${STICKY_TH_BASE} w-[28%] text-right`}>{t('amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {marketHistory.otherCosts.map((item: any, idx: number) => {
                    const name =
                      item.category === 'Wage'
                        ? item.workerName
                          ? item.workerPosition
                            ? `${item.workerName} (${item.workerPosition})`
                            : item.workerName
                          : item.itemName || t('wage')
                        : item.reason || item.description || item.itemName || t('other');
                    return (
                      <tr key={item.id || idx} className="bg-white">
                        <td className="border-r border-b border-black/50 p-1.5 text-center align-top">
                          {idx + 1}
                        </td>
                        <td className="border-r border-b border-black/50 p-1.5 font-bold break-words leading-snug align-top">
                          {name}
                        </td>
                        <td className="border-b border-black/50 p-1.5 text-right font-mono font-bold break-all align-top">
                          {Number(item.amount || 0).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-gray-200 font-bold">
                    <td
                      colSpan={2}
                      className="border-t-2 border-black border-r border-black/50 p-1.5 text-right uppercase break-words"
                    >
                      {t('total')}
                    </td>
                    <td className="border-t-2 border-black p-1.5 text-right font-mono break-all">
                      {marketHistory.otherTotal.toLocaleString()} {t('birr')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Day Grand Total Box */}
          <div className="border-2 border-black bg-gray-100 p-3 rounded text-black flex flex-wrap justify-between items-center gap-2 text-xs sm:text-sm font-bold">
            <span className="uppercase break-words">{t('dayGrandTotal')}</span>
            <span className="font-mono bg-black text-white px-3 py-1 rounded break-all">
              {marketHistory.grandTotal.toLocaleString()} {t('birr')}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3 min-w-0">
      {/* Two Tabs */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-900 border border-military-700 p-1 rounded-xl">
        <button
          type="button"
          onClick={() => onTabChange('automated')}
          className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer leading-snug break-words ${
            activeTab === 'automated'
              ? 'bg-gold-500 text-black'
              : 'text-gray-300 hover:bg-slate-800'
          }`}
        >
          {t('vf_auditTabAutomated')}
        </button>
        <button
          type="button"
          onClick={() => onTabChange('marketHistory')}
          className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer leading-snug break-words ${
            activeTab === 'marketHistory'
              ? 'bg-gold-500 text-black'
              : 'text-gray-300 hover:bg-slate-800'
          }`}
        >
          {t('vf_auditTabMarketHistory')}
        </button>
      </div>

      {activeTab === 'automated' ? renderAutomatedAudit() : renderMarketHistoryAudit()}
    </div>
  );
};

export default ViewerAudit;
