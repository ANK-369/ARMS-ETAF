
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { getDB, isManpowerOnAbsence, isRefundForManpower, getCurrentCommitteeMemberByRole, isManpowerInMonth, normalizeEthiopianDateString } from '../services/db';
import { AppData, ManpowerType, Command, GitHubConfig, Manpower, CommitteeMember } from '../types';
import { 
  Printer, Trash2, Settings, FileText,
  Bold, Italic, Underline, List, ListOrdered, 
  Calculator, Plus, X, RotateCcw, Download, Upload, 
  Database, Book, AlertTriangle, CheckCircle, Save, Type, ArrowLeftRight, Hash, DollarSign,
  Maximize2, Minimize2, History, CheckSquare, Square, Delete, Edit, Monitor, Eye, Github, Cloud, RefreshCw, Link,
  AlignLeft, AlignCenter, AlignRight, Table as TableIcon, Eraser, Delete as DeleteIcon, Lock, EyeOff, KeyRound, Cpu, Copy, PlusSquare, Calendar,
  Undo, Redo, Unlock
} from 'lucide-react';
import { ETHIOPIAN_MONTHS, ETHIOPIAN_MONTHS_AMHARIC, getCurrentEthiopianDate, isActiveDate, formatEthiopianDate, getDaysInEthiopianMonth } from '../services/ethiopianDate';
import { downloadFile, generateHTMLDoc, parseImportFile } from '../services/dataTransfer';
import CustomSelect from '../components/CustomSelect';
import { formatRankDisplay } from '../components/GroupedRankSelect';
import ConfirmDialog from '../components/ConfirmDialog';
import { useLanguage } from '../contexts/LanguageContext';
import { useDate } from '../contexts/DateContext';
import { getGitHubConfig, saveGitHubConfig, fetchFromGitHub, pushToGitHub, autoDetectGitHubPath } from '../services/githubService';
import DOMPurify from 'dompurify';

// --- SUB-COMPONENT: PAGEBREAK ---
const PageBreak: React.FC = () => {
  return (
    <div className="print-page-break hidden print:block" style={{ pageBreakBefore: 'always', breakBefore: 'page' }} />
  );
};

// --- SUB-COMPONENT: AUTOMATED AUDIT ---
const AutomatedAudit = ({ data }: { data: AppData }) => {
  const { t, language } = useLanguage();
  
  // Use Global Date Context
  const { month: filterMonth, setMonth: setFilterMonth, year: filterYear, setYear: setFilterYear } = useDate();

  const [showSettings, setShowSettings] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const auditRef = useRef<HTMLDivElement>(null);

  const DEFAULT_LEADER_NAME = "ሻ/ል ጌታሰው";
  const DEFAULT_AUDITOR_NAME = "፲/አለቃ አንዱዓለም ኮሪያ";

  const formatCommitteeSignatory = (member: CommitteeMember | null, fallback: string): string => {
    if (!member) return fallback;
    const rankText = member.rank ? formatRankDisplay(member.rank, member.command, t) : '';
    const hasValidRank = Boolean(rankText && rankText !== '--' && rankText !== '-');
    return hasValidRank ? `${rankText} ${member.fullName}` : member.fullName;
  };

  const todayEthDate = getCurrentEthiopianDate();
  const committeeMembers = Array.isArray(data.committeeMembers) ? data.committeeMembers : [];
  const derivedLeaderName = formatCommitteeSignatory(
    getCurrentCommitteeMemberByRole(committeeMembers, "ኮምቴ ሰብሳቢ", todayEthDate).member,
    DEFAULT_LEADER_NAME
  );
  const derivedAuditorName = formatCommitteeSignatory(
    getCurrentCommitteeMemberByRole(committeeMembers, "ኦዲተር", todayEthDate).member,
    DEFAULT_AUDITOR_NAME
  );

  // Editable Letter Head Fields
  const [date, setDate] = useState("");
  const [recipient, setRecipient] = useState("ለ4ኛ አ/ም/ም/አዛዥ ለኤር ሎጀስቲክ");
  const [city, setCity] = useState("ባህር ዳር");
  const [subjectPrefix, setSubjectPrefix] = useState("ጉዳዩ");
  const [pageCount, setPageCount] = useState("");
  const [leaderName, setLeaderName] = useState(derivedLeaderName);
  const [leaderManuallyEdited, setLeaderManuallyEdited] = useState(false);
  const [diningName, setDiningName] = useState("የሜድሮክ ግብር ቤት ኮምቴ ሰብሳቢ");
  const [auditorName, setAuditorName] = useState(derivedAuditorName);
  const [auditorManuallyEdited, setAuditorManuallyEdited] = useState(false);
  
  // Settings: Standard Monthly Rate (Allow string for empty input)
  const [monthlyRate, setMonthlyRate] = useState<string | number>(3000);
  const [useStandardRate, setUseStandardRate] = useState(false); // Default OFF

  useEffect(() => {
    if (!leaderManuallyEdited) {
      setLeaderName(derivedLeaderName);
    }
  }, [derivedLeaderName, leaderManuallyEdited]);

  useEffect(() => {
    if (!auditorManuallyEdited) {
      setAuditorName(derivedAuditorName);
    }
  }, [derivedAuditorName, auditorManuallyEdited]);

  useEffect(() => {
    const mName = language === 'am' 
      ? (ETHIOPIAN_MONTHS_AMHARIC[parseInt(filterMonth) - 1] || "")
      : (ETHIOPIAN_MONTHS[parseInt(filterMonth) - 1] || "");
    const daysInSelectedMonth = getDaysInEthiopianMonth(filterYear, filterMonth);
      
    if (language === 'am') {
        setDate(`${mName} ${daysInSelectedMonth} ቀን ${filterYear} ዓ/ም`);
    } else {
        setDate(`${mName} ${daysInSelectedMonth}, ${filterYear}`);
    }
  }, [filterMonth, filterYear, language, t]);

  // Dynamic document.title for PDF filename on print
  useEffect(() => {
    const originalTitle = document.title;
    if (showPrintModal) {
      const mNameAmharic = ETHIOPIAN_MONTHS_AMHARIC[parseInt(filterMonth) - 1] || "";
      document.title = `የ${mNameAmharic} ወር ኦዲት ${filterYear}`;
    }
    return () => {
      document.title = originalTitle;
    };
  }, [showPrintModal, filterMonth, filterYear]);

  // Sync current Automated Report HTML to localStorage for Manual Editor
  useEffect(() => {
    const timer = setTimeout(() => {
      if (auditRef.current) {
        localStorage.setItem('arms_automated_audit_html', auditRef.current.innerHTML);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [
    filterMonth, filterYear, language, date, recipient, city, 
    subjectPrefix, pageCount, leaderName, diningName, auditorName, 
    monthlyRate, useStandardRate, data
  ]);

  // STRICT MONTH DATA FILTER
  const getMonthData = (collection: any[], dateField: string) => {
    return collection.filter(item => {
      if (!item[dateField]) return false;
      const [y, m] = item[dateField].split('-');
      return y === filterYear && m === filterMonth;
    });
  };

  // --- MANPOWER LOGIC REVISED ---
  // 1. Filter: Show personnel belonging to the selected month (Single-month ownership)
  const filterYM = `${filterYear.toString().padStart(4, '0')}-${filterMonth.toString().padStart(2, '0')}`;
  const daysInFilterMonth = getDaysInEthiopianMonth(filterYear, filterMonth);
  const monthStart = `${filterYM}-01`;
  const monthEnd = `${filterYM}-${daysInFilterMonth.toString().padStart(2, '0')}`;
  
  const relevantManpower = data.manpower.filter(m => isManpowerInMonth(m, filterYear, filterMonth));

  // 2. Status: Determine Active/Inactive based on CURRENT DAY (Real-time)
  const currentEth = getCurrentEthiopianDate();
  const rawCurrentDay = parseInt(currentEth.split('-')[2], 10) || daysInFilterMonth; // 1-30
  const currentDay = Math.min(rawCurrentDay, daysInFilterMonth);
  
  // Determine if Selected Month is in the Future
  const [currY, currM] = currentEth.split('-');
  const isFutureMonth = (parseInt(filterYear, 10) > parseInt(currY, 10)) || (parseInt(filterYear, 10) === parseInt(currY, 10) && parseInt(filterMonth, 10) > parseInt(currM, 10));

  // Helper: Get Effective Start/End days for THIS selected month
  const getEffectiveRange = (m: Manpower) => {
      const normStart = normalizeEthiopianDateString(m.startDate);
      const normEnd = normalizeEthiopianDateString(m.endDate);

      let startDay = 1;
      let endDay = daysInFilterMonth;

      // If started in this month/year, use specific day. Otherwise (started prev), use 1.
      if (normStart) {
          const [sY, sM, sD] = normStart.split('-');
          if (`${sY}-${sM}` === filterYM) {
              startDay = parseInt(sD, 10) || 1;
          } else if (normStart > monthStart) {
              startDay = daysInFilterMonth + 1; // Inactive
          }
      }

      // If ends in this month/year, use specific day. Otherwise (ends future), use daysInFilterMonth.
      if (normEnd) {
          const [eY, eM, eD] = normEnd.split('-');
          if (`${eY}-${eM}` === filterYM) {
              endDay = parseInt(eD, 10) || daysInFilterMonth;
          } else if (normEnd < monthEnd) {
              endDay = 0; // Inactive
          }
      }

      return { startDay, endDay };
  };

  const getEffectiveCreditRange = (m: Manpower) => {
      const normStart = normalizeEthiopianDateString(m.creditStartDate);
      if (!normStart) {
          return { startDay: daysInFilterMonth + 1, endDay: 0 }; // Inactive
      }
      const normEnd = normalizeEthiopianDateString(m.creditEndDate);

      let startDay = 1;
      let endDay = daysInFilterMonth;

      const [sY, sM, sD] = normStart.split('-');
      if (`${sY}-${sM}` === filterYM) {
          startDay = parseInt(sD, 10) || 1;
      } else if (normStart > monthStart) {
          startDay = daysInFilterMonth + 1; // Inactive
      }

      if (normEnd) {
          const [eY, eM, eD] = normEnd.split('-');
          if (`${eY}-${eM}` === filterYM) {
              endDay = parseInt(eD, 10) || daysInFilterMonth;
          } else if (normEnd < monthEnd) {
              endDay = 0; // Inactive
          }
      }

      return { startDay, endDay };
  };

  const targetDate = `${filterYM}-${currentDay.toString().padStart(2, '0')}`;
  const isManpowerActive = (m: Manpower) => {
      if (isFutureMonth) return true; // Everyone is considered active in future months (until proven otherwise)
      if (isManpowerOnAbsence(m, targetDate, data.refunds || [])) return false;
      const { startDay, endDay } = getEffectiveRange(m);
      const inPaidRange = endDay >= startDay && currentDay >= startDay && currentDay <= endDay;
      if (inPaidRange) return true;
      const { startDay: cStartDay, endDay: cEndDay } = getEffectiveCreditRange(m);
      return cEndDay >= cStartDay && currentDay >= cStartDay && currentDay <= cEndDay;
  };

  // --- FINANCIALS ---
  const rateVal = Number(monthlyRate) || 0;
  
  const payrollList: Manpower[] = [];
  const gfList: Manpower[] = [];
  const navyList: Manpower[] = [];
  const sfList: Manpower[] = [];
  const commandoList: Manpower[] = [];
  const civilList: Manpower[] = [];
  const fullCashList: Manpower[] = [];
  const halfCashList: Manpower[] = [];
  const transientList: Manpower[] = [];

  const overpaidMap: Record<number, number> = {}; 
  let totalOverpaid = 0;

  relevantManpower.forEach(m => {
      if (m.type === ManpowerType.HALF_CASH) {
          halfCashList.push(m);
      } else if (m.type === ManpowerType.TRANSIENT) {
          transientList.push(m);
      } else {
          // Standard/Full Payers (including PAYROLL, Commands, FULL_CASH, PENSION)
          if (useStandardRate) {
              const actualAmount = Number(m.amount) || 0;
              if (actualAmount > rateVal) {
                  const diff = actualAmount - rateVal;
                  overpaidMap[diff] = (overpaidMap[diff] || 0) + 1;
                  totalOverpaid += diff;
              }
          }

          if (m.type === ManpowerType.PAYROLL) payrollList.push(m);
          else if (m.command === Command.GF) gfList.push(m);
          else if (m.command === Command.NV) navyList.push(m);
          else if (m.command === Command.SF) sfList.push(m);
          else if (m.command === Command.COMMANDO) commandoList.push(m);
          else if (m.command === Command.CIVIL) civilList.push(m);
          else fullCashList.push(m);
      }
  });

  const overpaidString = Object.entries(overpaidMap).map(([diff, count]) => `${count} * ${diff}`).join(', ');

  // Calculation Helper
  const getCategoryTotal = (list: Manpower[]) => {
      if (useStandardRate) return list.length * rateVal;
      // If NOT using standard rate, Sum individual amounts
      return list.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
  };

  const payrollTotal = getCategoryTotal(payrollList);
  const gfTotal = getCategoryTotal(gfList);
  const navyTotal = getCategoryTotal(navyList);
  const sfTotal = getCategoryTotal(sfList);
  const commandoTotal = getCategoryTotal(commandoList);
  const civilTotal = getCategoryTotal(civilList);
  const fullCashTotal = getCategoryTotal(fullCashList);
  
  const halfCashTotal = halfCashList.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
  const transientTotal = transientList.reduce((acc, c) => Number(acc) + Number(c.amount || 0), 0);
  
  // Strictly filtered by selected month
  const itemsInMonth = getMonthData(data.incomeItems, 'date');
  const itemsTotal = itemsInMonth.reduce((acc, i) => Number(acc) + (Number(i.amount) * Number(i.singlePrice)), 0);
  
  const subsidyInMonth = getMonthData(data.subsidies, 'date');
  const subsidyFinancial = subsidyInMonth.filter(s => s.type === 'Financial').reduce((acc, s) => Number(acc) + Number(s.amount), 0);
  const foodSubsidies = subsidyInMonth.filter(s => s.type === 'Food');
  
  // Transfers: Strictly logic -> Transfers registered IN this month (moving to next)
  // We use storeItems with category 'transfer' filtered by selected month
  const transferredItems = getMonthData(data.storeItems || [], 'date').filter(i => i.category === 'transfer');
  const totalTransferredValue = transferredItems.reduce((acc, i) => acc + (Number(i.amount) * Number(i.singlePrice)), 0);

  // Transfers from Previous Month (Income)
  const currentMonthNameEng = ETHIOPIAN_MONTHS[parseInt(filterMonth) - 1];
  const transfersIn = data.transfers.filter(t => t.dateTo === currentMonthNameEng);
  const transferTotal = transfersIn.reduce((acc, t) => Number(acc) + Number(t.amount), 0);

  // --- EXPENDITURE ---
  const expensesInMonth = getMonthData(data.expenses, 'date');
  const marketExpenses = expensesInMonth.filter(e => e.category === 'Market');
  
  const aggregatedMarketExpenses = marketExpenses.reduce((acc: any[], curr) => {
      const existing = acc.find(item => item.itemName.toLowerCase().trim() === curr.itemName.toLowerCase().trim());
      const currTotalCost = Number(curr.amount) * Number(curr.singlePrice || 0);
      if (existing) {
          existing.amount = Number(existing.amount) + Number(curr.amount); 
          existing.tempTotalCost = Number(existing.tempTotalCost) + currTotalCost; 
          if (existing.amount > 0) existing.singlePrice = existing.tempTotalCost / existing.amount;
      } else {
          acc.push({ ...curr, amount: Number(curr.amount), tempTotalCost: currTotalCost });
      }
      return acc;
  }, []);
  
  const marketTotal = aggregatedMarketExpenses.reduce((acc, e) => Number(acc) + Number(e.tempTotalCost), 0);
  const wageTotal = expensesInMonth.filter(e => e.category === 'Wage').reduce((acc, e) => Number(acc) + Number(e.amount), 0);
  const otherTotal = expensesInMonth.filter(e => e.category === 'Other').reduce((acc, e) => Number(acc) + Number(e.amount), 0);
  
  const refundsInMonth = getMonthData(data.refunds, 'stopDate');
  const refundTotal = refundsInMonth.reduce((acc, r) => Number(acc) + Number(r.amount), 0);
  const refundCount = new Set(
    refundsInMonth.map((r) => {
      if (r.manpowerId && r.manpowerId.trim() !== '') return `id:${r.manpowerId}`;
      const matched = data.manpower.find((m) => isRefundForManpower(r, m));
      if (matched) return `id:${matched.id}`;
      return `name:${(r.firstName || '').toLowerCase().trim()}|${(r.lastName || '').toLowerCase().trim()}`;
    })
  ).size;

  const totalIncomeCalc = payrollTotal + gfTotal + navyTotal + sfTotal + commandoTotal + civilTotal + fullCashTotal + (useStandardRate ? totalOverpaid : 0) + halfCashTotal + transientTotal + itemsTotal + subsidyFinancial + transferTotal;
  const totalExpenseCalc = marketTotal + wageTotal + refundTotal + otherTotal;
  const netResult = totalIncomeCalc - totalExpenseCalc;

  // Sorting Manpower for Display
  const sortedManpower = [...relevantManpower].sort((a, b) => {
    if (a.type < b.type) return -1;
    if (a.type > b.type) return 1;
    return 0;
  });

  // Calculate stats based on "isManpowerActive" (Day logic)
  const activeCount = sortedManpower.filter(isManpowerActive).length;
  const inactiveCount = sortedManpower.length - activeCount;

  const fmt = (val: number) => val > 0 ? val.toLocaleString() : '--';
  const handlePrint = () => {
    const originalTitle = document.title;
    const formattedMonth = ETHIOPIAN_MONTHS[parseInt(filterMonth) - 1] || filterMonth;
    const formattedMonthAm = ETHIOPIAN_MONTHS_AMHARIC[parseInt(filterMonth) - 1] || filterMonth;
    
    const printTitle = language === 'am'
      ? `የ${formattedMonthAm} ወር ኦዲት ${filterYear}`
      : `${formattedMonth} Month Audit ${filterYear}`;
      
    document.title = printTitle;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1000);
  };

  const yearsOptions = Array.from({length: 63}, (_, i) => (2018 + i).toString());
  const monthOptions = ETHIOPIAN_MONTHS.map((m, i) => ({
      value: (i + 1).toString().padStart(2, '0'),
      label: language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[i] : m
  }));

  const mName = language === 'am' 
      ? (ETHIOPIAN_MONTHS_AMHARIC[parseInt(filterMonth) - 1] || "")
      : (ETHIOPIAN_MONTHS[parseInt(filterMonth) - 1] || "");

  // Helper for Display Labels
  const getLabel = (key: string, count: number) => {
      if (useStandardRate) return `${t(key)} (${count} * ${rateVal})`;
      return `${t(key)} (${count})`;
  };

  const PrintableContent = ({ isPrintTarget = false }: { isPrintTarget?: boolean }) => {
    const chunkArray = <T,>(arr: T[], size: number): T[][] => {
      if (!arr || arr.length === 0) return [[]];
      const chunks: T[][] = [];
      for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
      }
      return chunks;
    };

    const marketChunks = chunkArray(aggregatedMarketExpenses, 15);
    const transferChunks = chunkArray(transferredItems, 14);
    const manpowerChunks = chunkArray(sortedManpower, 20);
    const foodSubsidyChunks = chunkArray(foodSubsidies, 18);

    const lastTransferCount = transferChunks[transferChunks.length - 1]?.length || 0;
    const transferRowsHeight = transferredItems.length === 0 ? 84 : (lastTransferCount + 1) * 38;
    const maxFoodRowsOnTransferPage = Math.floor((840 - (312 + transferRowsHeight)) / 32);
    const fitFoodOnLastTransferPage = foodSubsidies.length > 0 && foodSubsidies.length <= maxFoodRowsOnTransferPage;

    const renderFoodSubsidyTable = (rows: any[], startIdx: number) => (
      <table className="w-full text-xs text-black border border-black">
        <thead className="bg-gray-200 font-bold uppercase">
          <tr>
            <th className="border border-black p-1.5 text-center w-12">{t('sno')}</th>
            <th className="border border-black p-1.5 text-left">{t('source')}</th>
            <th className="border border-black p-1.5 text-left">{t('itemName')}</th>
            <th className="border border-black p-1.5 text-center">{t('quantity')}</th>
            <th className="border border-black p-1.5 text-center">{t('measurement')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item: any, idx) => (
            <tr key={item.id || `${startIdx}-${idx}`} className="border-b border-black/50">
              <td className="border-r border-black/50 p-1.5 text-center">{startIdx + idx + 1}</td>
              <td className="border-r border-black/50 p-1.5 break-words">{item.source || '-'}</td>
              <td className="border-r border-black/50 p-1.5 font-bold break-words">{item.itemName || '-'}</td>
              <td className="border-r border-black/50 p-1.5 text-center font-mono">{Number(item.amount || 0).toLocaleString()}</td>
              <td className="p-1.5 text-center">{item.measurement ? t(item.measurement) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );

    const sectionsToRender: Array<{ id: string; render: () => React.ReactNode }> = [
      // 1. Cover Letter
      {
        id: 'letter',
        render: () => (
          <div>
                <div className="flex justify-end mb-8 font-bold text-sm border-b border-black/20 pb-2 text-black"><p>{date}</p></div>
                <div className="mb-8 text-black">
                    <p className="font-bold uppercase tracking-wider text-sm">{recipient}</p>
                    <p className="font-bold uppercase tracking-wider text-sm mt-1">{city}</p>
                </div>
                <div className="mb-10 text-center text-black">
                    <p className="font-bold underline text-xl tracking-wide">
                        {subjectPrefix}፦ {language === 'am' 
                            ? `${t('auditReportFor')}${mName} ${t('auditSubjectSuffix')}` 
                            : `${t('auditReportFor')} ${mName} ${filterYear} ${t('auditSubjectSuffix')}`}
                    </p>
                </div>
                <div className="mb-12 text-justify text-lg leading-8 text-black">
                    <p>
                        {language === 'am'
                            ? `${t('auditBodyIntro')}${mName} ${t('auditBodyMid')} ${filterYear} ${t('auditBodyEnd')} ${pageCount || (totalSections > 1 ? totalSections - 1 : 1)} ${t('auditBodyPages')}`
                            : `${t('auditBodyIntro')} ${mName} ${t('auditBodyMid')} ${filterYear} ${t('auditBodyEnd')} ${pageCount || (totalSections > 1 ? totalSections - 1 : 1)} ${t('auditBodyPages')}`
                        }
                    </p>
                </div>
                <div className="mt-16 text-black">
                    <div className="flex flex-col items-end pr-8 mb-16">
                        <div className="flex flex-col items-center w-64">
                            <p className="font-bold mb-12">{t('withRegards')}</p>
                            <div className="h-0.5 bg-black w-48 mb-2"></div> 
                            <p className="font-bold text-lg">{leaderName}</p>
                            <p className="text-xs uppercase font-bold text-black text-center">{diningName}</p>
                        </div>
                    </div>
                    <div className="flex flex-col items-start pl-8">
                        <div className="flex flex-col items-center w-64">
                            <div className="h-0.5 bg-black w-48 mb-2"></div>
                            <p className="font-bold text-lg">{auditorName}</p>
                            <p className="text-sm uppercase tracking-widest font-bold">{t('auditor')}</p>
                        </div>
                    </div>
                </div>
          </div>
        )
      },
      // 2. Summary
      {
        id: 'summary',
        render: () => (
          <div>
                <h2 className="text-xl font-bold text-center underline mb-8 text-black uppercase">{t('incomeExpenseSummary')}</h2>
                
                <div className="mb-8">
                    <h3 className="font-bold text-lg mb-4 text-black border-b-2 border-black pb-1">{t('incomeTitle')}</h3>
                    <table className="w-full text-sm text-black border-collapse">
                        <tbody>
                            {payrollList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{getLabel('payrollCount', payrollList.length)}</td><td className="p-2 text-right font-mono">{fmt(payrollTotal)}</td></tr>}
                            {gfList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{getLabel('groundForce', gfList.length)}</td><td className="p-2 text-right font-mono">{fmt(gfTotal)}</td></tr>}
                            {navyList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{getLabel('Navy', navyList.length)}</td><td className="p-2 text-right font-mono">{fmt(navyTotal)}</td></tr>}
                            {sfList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{getLabel('Special Force', sfList.length)}</td><td className="p-2 text-right font-mono">{fmt(sfTotal)}</td></tr>}
                            {commandoList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{getLabel('Commando', commandoList.length)}</td><td className="p-2 text-right font-mono">{fmt(commandoTotal)}</td></tr>}
                            {civilList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{getLabel('Civil', civilList.length)}</td><td className="p-2 text-right font-mono">{fmt(civilTotal)}</td></tr>}
                            {fullCashList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{getLabel('fullCash', fullCashList.length)}</td><td className="p-2 text-right font-mono">{fmt(fullCashTotal)}</td></tr>}
                            {useStandardRate && totalOverpaid > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('overpaidAmount')} ({overpaidString})</td><td className="p-2 text-right font-mono">{fmt(totalOverpaid)}</td></tr>}
                            {halfCashList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('halfCash')} ({halfCashList.length} {t('people')})</td><td className="p-2 text-right font-mono">{fmt(halfCashTotal)}</td></tr>}
                            {transientList.length > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('transient')} ({transientList.length} {t('people')})</td><td className="p-2 text-right font-mono">{fmt(transientTotal)}</td></tr>}
                            {subsidyFinancial > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('subsidy')}</td><td className="p-2 text-right font-mono">{fmt(subsidyFinancial)}</td></tr>}
                            {itemsTotal > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('miscIncome')}</td><td className="p-2 text-right font-mono">{fmt(itemsTotal)}</td></tr>}
                            {transferTotal > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('transferFromPrev')}</td><td className="p-2 text-right font-mono">{fmt(transferTotal)}</td></tr>}
                            <tr className="font-bold bg-gray-100 border-t-2 border-black text-base"><td className="p-3">{t('totalIncome')}</td><td className="p-3 text-right font-mono">{fmt(totalIncomeCalc)}</td></tr>
                        </tbody>
                    </table>
                </div>

                <div className="mb-2">
                    <h3 className="font-bold text-lg mb-4 text-black border-b-2 border-black pb-1">{t('expenditureTitle')}</h3>
                    <table className="w-full text-sm text-black border-collapse">
                        <tbody>
                            {marketTotal > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('market')}</td><td className="p-2 text-right font-mono">{fmt(marketTotal)}</td></tr>}
                            {wageTotal > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('wage')}</td><td className="p-2 text-right font-mono">{fmt(wageTotal)}</td></tr>}
                            {refundCount > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('refund')} ({refundCount} {t('people')})</td><td className="p-2 text-right font-mono">{fmt(refundTotal)}</td></tr>}
                            {otherTotal > 0 && <tr className="border-b border-gray-300"><td className="p-2">{t('otherCosts')}</td><td className="p-2 text-right font-mono">{fmt(otherTotal)}</td></tr>}
                            <tr className="font-bold bg-gray-100 border-t-2 border-black text-base"><td className="p-3">{t('totalExpense')}</td><td className="p-3 text-right font-mono">{fmt(totalExpenseCalc)}</td></tr>
                        </tbody>
                    </table>
                </div>

                <div className="mt-8 border-t-4 border-double border-black pt-4">
                    <div className="flex justify-between items-center text-xl font-bold text-black">
                        <span>{t('netBalance')}</span>
                        <span className={`font-mono px-4 py-1 rounded ${netResult >= 0 ? 'bg-gray-200' : 'bg-red-100'}`}>
                            {netResult.toLocaleString()} {t('birr')}
                        </span>
                    </div>
                </div>
          </div>
        )
      }
    ];

    // 3. Market Expense Detail (Paginated)
    marketChunks.forEach((chunk, chunkIdx) => {
      const isLast = chunkIdx === marketChunks.length - 1;
      const startIdx = chunkIdx * 15;
      sectionsToRender.push({
        id: `market-${chunkIdx}`,
        render: () => (
          <div id={chunkIdx === 0 ? "market-expense-section" : undefined}>
            <h2 className="text-xl font-bold text-center underline mb-6 text-black uppercase">
              {t('marketListTitle')}{marketChunks.length > 1 ? ` (${chunkIdx + 1}/${marketChunks.length})` : ''}
            </h2>
            <div>
              <table className="w-full text-xs md:text-sm text-black border border-black">
                <thead className="bg-gray-200 font-bold uppercase">
                  <tr>
                    <th className="border border-black p-2 text-center w-12">{t('sno')}</th>
                    <th className="border border-black p-2 text-left">{t('itemType')}</th>
                    <th className="border border-black p-2 text-center">{t('quantity')}</th>
                    <th className="border border-black p-2 text-center">{t('measurement')}</th>
                    <th className="border border-black p-2 text-right">{t('singlePrice')}</th>
                    <th className="border border-black p-2 text-right">{t('totalPrice')}</th>
                  </tr>
                </thead>
                <tbody>
                  {chunk.map((item: any, idx) => {
                    const rowNum = startIdx + idx + 1;
                    return (
                      <tr key={idx} className="border-b border-black/50">
                        <td className="border-r border-black/50 p-2 text-center">{rowNum}</td>
                        <td className="border-r border-black/50 p-2 font-bold">{item.itemName}</td>
                        <td className="border-r border-black/50 p-2 text-center">{item.amount}</td>
                        <td className="border-r border-black/50 p-2 text-center">{t(item.measurement)}</td>
                        <td className="border-r border-black/50 p-2 text-right font-mono">{Number(item.singlePrice).toFixed(2)}</td>
                        <td className="p-2 text-right font-mono font-bold">{(Number(item.amount) * Number(item.singlePrice)).toLocaleString()}</td>
                      </tr>
                    );
                  })}
                  {aggregatedMarketExpenses.length === 0 && (
                    <tr><td colSpan={6} className="p-8 text-center italic">{t('noMarketData')}</td></tr>
                  )}
                  {isLast && aggregatedMarketExpenses.length > 0 && (
                    <tr className="bg-gray-200 font-bold border-t-2 border-black">
                      <td colSpan={5} className="p-2 text-right uppercase">{t('total')}</td>
                      <td className="p-2 text-right font-mono">{fmt(marketTotal)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )
      });
    });

    // 4. Transfers to Next Month (Paginated)
    transferChunks.forEach((chunk, chunkIdx) => {
      const isLast = chunkIdx === transferChunks.length - 1;
      const startIdx = chunkIdx * 14;
      sectionsToRender.push({
        id: `transfers-${chunkIdx}`,
        render: () => (
          <div id={chunkIdx === 0 ? "transferred-items-section" : undefined}>
            <h2 className="text-xl font-bold text-center underline mb-6 text-black uppercase">
              {t('transferNextTitle')}{transferChunks.length > 1 ? ` (${chunkIdx + 1}/${transferChunks.length})` : ''}
            </h2>
            <div>
              <table className="w-full text-xs md:text-sm text-black border border-black">
                <thead className="bg-gray-200 font-bold uppercase">
                  <tr>
                    <th className="border border-black p-2 text-center w-12">{t('sno')}</th>
                    <th className="border border-black p-2 text-left">{t('itemType')}</th>
                    <th className="border border-black p-2 text-center">{t('quantity')}</th>
                    <th className="border border-black p-2 text-center">{t('measurement')}</th>
                    <th className="border border-black p-2 text-right">{t('estimation')}</th>
                    <th className="border border-black p-2 text-right">{t('totalPrice')}</th>
                  </tr>
                </thead>
                <tbody>
                  {chunk.map((item: any, idx) => {
                    const rowNum = startIdx + idx + 1;
                    return (
                      <tr key={idx} className="border-b border-black/50">
                        <td className="border-r border-black/50 p-2 text-center">{rowNum}</td>
                        <td className="border-r border-black/50 p-2 font-bold">{item.name}</td>
                        <td className="border-r border-black/50 p-2 text-center">{item.amount}</td>
                        <td className="border-r border-black/50 p-2 text-center">{t(item.measurement)}</td>
                        <td className="border-r border-black/50 p-2 text-right font-mono">{Number(item.singlePrice).toFixed(2)}</td>
                        <td className="p-2 text-right font-mono font-bold">{(Number(item.amount) * Number(item.singlePrice)).toLocaleString()}</td>
                      </tr>
                    );
                  })}
                  {transferredItems.length === 0 && (
                    <tr><td colSpan={6} className="p-8 text-center italic">{t('noTransferData')}</td></tr>
                  )}
                  {isLast && transferredItems.length > 0 && (
                    <tr className="bg-gray-200 font-bold border-t-2 border-black">
                      <td colSpan={5} className="p-2 text-right uppercase">{t('total')}</td>
                      <td className="p-2 text-right font-mono">{fmt(totalTransferredValue)}</td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Financial Summary Block */}
              {isLast && (
                <div className="mt-6 border border-black/30 bg-gray-50/80 p-4 rounded text-black font-sans">
                  <div className="space-y-2 text-xs md:text-sm">
                    <div className="flex justify-between items-center py-1 border-b border-black/10">
                      <span className="font-medium text-slate-800">{t('summaryNetBalanceCash')}</span>
                      <span className="font-mono font-semibold text-slate-900">{netResult.toLocaleString()} {t('birr')}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-black/10">
                      <span className="font-medium text-slate-800">{t('summaryTransferredItems')}</span>
                      <span className="font-mono font-semibold text-slate-900">{totalTransferredValue.toLocaleString()} {t('birr')}</span>
                    </div>
                    <div className="pt-2 flex justify-between items-center text-sm md:text-base font-bold text-black">
                      <span className="uppercase">{t('summaryTotalTransferredNextMonth')}</span>
                      <span className={`font-mono px-3 py-1 rounded border border-black/20 ${netResult + totalTransferredValue >= 0 ? 'bg-gray-200 text-black' : 'bg-red-100 text-red-900'}`}>
                        {(netResult + totalTransferredValue).toLocaleString()} {t('birr')}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* In-Kind Ration Support (fits below financial summary on last transfer page) */}
              {isLast && fitFoodOnLastTransferPage && (
                <div className="mt-5">
                  <h3 className="text-sm font-bold text-center underline mb-2 text-black uppercase">
                    {t('inKindRationSupportTitle')}
                  </h3>
                  {renderFoodSubsidyTable(foodSubsidies, 0)}
                </div>
              )}
            </div>
          </div>
        )
      });
    });

    // 4B. In-Kind Ration Support (Dedicated Paginated Page(s) when unable to fit below transfers)
    if (foodSubsidies.length > 0 && !fitFoodOnLastTransferPage) {
      foodSubsidyChunks.forEach((chunk, chunkIdx) => {
        const startIdx = chunkIdx * 18;
        sectionsToRender.push({
          id: `food-subsidies-${chunkIdx}`,
          render: () => (
            <div id={chunkIdx === 0 ? "food-subsidies-section" : undefined}>
              <h2 className="text-xl font-bold text-center underline mb-6 text-black uppercase">
                {t('inKindRationSupportTitle')}{foodSubsidyChunks.length > 1 ? ` (${chunkIdx + 1}/${foodSubsidyChunks.length})` : ''}
              </h2>
              <div>
                {renderFoodSubsidyTable(chunk, startIdx)}
              </div>
            </div>
          )
        });
      });
    }

    // 5. Manpower Roster (Paginated)
    manpowerChunks.forEach((chunk, chunkIdx) => {
      const isLast = chunkIdx === manpowerChunks.length - 1;
      const startIdx = chunkIdx * 20;
      sectionsToRender.push({
        id: `manpower-${chunkIdx}`,
        render: () => (
          <div id={chunkIdx === 0 ? "manpower-section" : undefined}>
            <h2 className="text-xl font-bold text-center underline mb-6 text-black uppercase">
              {t('manpowerRosterTitle')}{manpowerChunks.length > 1 ? ` (${chunkIdx + 1}/${manpowerChunks.length})` : ''}
            </h2>
            <div>
              <table className="w-full text-xs text-black border border-black">
                <thead className="bg-gray-200 font-bold uppercase">
                  <tr>
                    <th className="border border-black p-2 text-center w-12">{t('sno')}</th>
                    <th className="border border-black p-2 text-left">{t('rank')}</th>
                    <th className="border border-black p-2 text-left">{t('name')}</th>
                    <th className="border border-black p-2 text-center">{t('type')}</th>
                    <th className="border border-black p-2 text-right">{t('payment')}</th>
                  </tr>
                </thead>
                <tbody>
                  {chunk.map((m: any, idx) => {
                    const rowNum = startIdx + idx + 1;
                    const active = isFutureMonth ? true : isManpowerActive(m);
                    let displayAmount = Number(m.amount);
                    if (!displayAmount) {
                      if (useStandardRate) {
                        if (m.type === ManpowerType.PAYROLL || m.type === ManpowerType.FULL_CASH) displayAmount = Number(rateVal);
                        else if (m.type === ManpowerType.HALF_CASH) displayAmount = 1500;
                        else displayAmount = 0;
                      } else {
                        displayAmount = 0;
                      }
                    }

                    return (
                      <tr key={idx} className={`border-b border-black/50 ${!active ? 'text-red-600 line-through bg-red-50' : ''}`}>
                        <td className="border-r border-black/50 p-1.5 text-center">{rowNum}</td>
                        <td className="border-r border-black/50 p-1.5">{t(m.rank)}</td>
                        <td className="border-r border-black/50 p-1.5 font-bold">{m.firstName} {m.lastName}</td>
                        <td className="border-r border-black/50 p-1.5 text-center">{t(m.type)}</td>
                        <td className="p-1.5 text-right font-mono">{displayAmount.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                  {sortedManpower.length === 0 && (
                    <tr><td colSpan={5} className="p-8 text-center italic">{t('noManpowerData')}</td></tr>
                  )}
                  {isLast && (
                    <tr className="bg-gray-200 font-bold border-t-2 border-black text-sm">
                      <td colSpan={4} className="p-2 text-right uppercase">{t('total')}</td>
                      <td className="p-2 text-right font-mono">
                        {fmt(sortedManpower.reduce((acc, m) => {
                          let val = Number(m.amount);
                          if (!val) {
                            if (useStandardRate) {
                              if (m.type === ManpowerType.PAYROLL || m.type === ManpowerType.FULL_CASH) val = Number(rateVal);
                              else if (m.type === ManpowerType.HALF_CASH) val = 1500;
                              else val = 0;
                            } else {
                              val = 0;
                            }
                          }
                          return acc + val;
                        }, 0))}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {isLast && (
                <div className="mt-4 flex gap-4 text-xs font-bold border-t border-black pt-2">
                  <div>{t('activeLabel')}: {activeCount}</div>
                  <div className="text-red-600">{t('inactiveLabel')}: {inactiveCount}</div>
                  <div>{t('totalRoster')}: {sortedManpower.length}</div>
                </div>
              )}
            </div>
          </div>
        )
      });
    });

    const totalSections = sectionsToRender.length;

    return (
      <div ref={auditRef} id={isPrintTarget ? "printable-audit-report" : undefined} className="print-modal-content text-black relative w-fit min-w-full flex flex-col items-center p-8 print:p-0 print:m-0 print:block print:w-full bg-transparent shadow-none mx-auto">
        {sectionsToRender.map((sec, idx) => {
          const currentPage = idx + 1;
          return (
            <React.Fragment key={sec.id}>
              {idx > 0 && <PageBreak />}
              <div className="audit-section p-[20mm] bg-white w-[210mm] min-h-[297mm] print:w-full print:h-auto print:min-h-0 print:shadow-none shadow-2xl flex flex-col justify-between relative print:bg-white text-black mx-auto mb-8 last:mb-0 print:mb-0">
                <div className="flex-grow pt-6">
                  {sec.render()}
                </div>
                {/* Localized Footer for Both On-screen and Printed Pages */}
                <div className="border-t border-black/20 pt-2 flex justify-between text-[10px] text-slate-700 font-sans mt-4 shrink-0">
                  <span>
                    {t('generatedOn')} {formatEthiopianDate(getCurrentEthiopianDate(), language)}, {new Date().toLocaleTimeString()}
                  </span>
                  <span>
                    {language === 'am' ? `ገጽ ${currentPage} ከ ${totalSections}` : `Page ${currentPage} of ${totalSections}`}
                  </span>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-stone-950 relative overflow-hidden">
      <div className="absolute top-4 right-4 z-[40]">
           <button onClick={() => setShowSettings(!showSettings)} className="bg-gold-500 hover:bg-gold-600 text-black p-3 rounded-full shadow-lg transition shadow-gold-500/20">
               {showSettings ? <X size={20}/> : <Settings size={20} />}
           </button>
      </div>

      {showSettings && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-96 max-w-[95%] bg-slate-900/95 backdrop-blur-md p-6 rounded-2xl text-white border border-gold-500/30 shadow-2xl z-[40] animate-in zoom-in-95 duration-200">
            <h4 className="text-gold-500 font-bold mb-4 border-b border-gray-700 pb-2 flex items-center gap-2"><Settings size={16}/> {t('reportConfig')}</h4>
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                <div className="flex gap-2">
                    <div className="w-1/2">
                        <label className="text-xs text-gray-400 block mb-1">{t('month')}</label>
                        <CustomSelect value={filterMonth} onChange={(val) => setFilterMonth(val)} options={monthOptions} className="text-sm" />
                    </div>
                    <div className="w-1/2">
                        <label className="text-xs text-gray-400 block mb-1">{t('year')}</label>
                        <CustomSelect value={filterYear} onChange={(val) => setFilterYear(val)} options={yearsOptions} className="text-sm" />
                    </div>
                </div>
                <div><label className="text-xs text-gray-400 block mb-1">{t('recipientLabel')}</label><input type="text" value={recipient} onChange={e => setRecipient(e.target.value)} className="w-full bg-black/40 border border-gray-600 rounded p-2 text-sm focus:border-gold-500 outline-none" placeholder={t('recipientPlaceholder')}/></div>
                <div><label className="text-xs text-gray-400 block mb-1">{t('city')}</label><input type="text" value={city} onChange={e => setCity(e.target.value)} className="w-full bg-black/40 border border-gray-600 rounded p-2 text-sm focus:border-gold-500 outline-none" placeholder={t('city')}/></div>
                <div><label className="text-xs text-gray-400 block mb-1">{t('subjectPrefix')}</label><input type="text" value={subjectPrefix} onChange={e => setSubjectPrefix(e.target.value)} className="w-full bg-black/40 border border-gray-600 rounded p-2 text-sm focus:border-gold-500 outline-none" placeholder={t('subjectPlaceholder')}/></div>
                <div><label className="text-xs text-gray-400 block mb-1">{t('pageCount')}</label><input type="text" value={pageCount} onChange={e => setPageCount(e.target.value)} className="w-full bg-black/40 border border-gray-600 rounded p-2 text-sm focus:border-gold-500 outline-none" placeholder={t('pageCountPlaceholder')}/></div>
                <div><label className="text-xs text-gray-400 block mb-1">{t('chairmanName')}</label><input type="text" value={leaderName} onChange={e => { setLeaderName(e.target.value); setLeaderManuallyEdited(true); }} className="w-full bg-black/40 border border-gray-600 rounded p-2 text-sm focus:border-gold-500 outline-none"/></div>
                <div><label className="text-xs text-gray-400 block mb-1">{t('chairmanTitle')}</label><input type="text" value={diningName} onChange={e => setDiningName(e.target.value)} className="w-full bg-black/40 border border-gray-600 rounded p-2 text-sm focus:border-gold-500 outline-none" placeholder={t('chairmanTitlePlaceholder')}/></div>
                <div><label className="text-xs text-gray-400 block mb-1">{t('auditorName')}</label><input type="text" value={auditorName} onChange={e => { setAuditorName(e.target.value); setAuditorManuallyEdited(true); }} className="w-full bg-black/40 border border-gray-600 rounded p-2 text-sm focus:border-gold-500 outline-none"/></div>
                
                {/* Standard Monthly Rate Input & Toggle */}
                <div className="flex items-center justify-between border-t border-gray-700 pt-4 mt-2">
                    <label className="text-xs text-gold-500 font-bold uppercase flex items-center gap-1">
                        <DollarSign size={12}/> {t('standardMonthlyRate')}
                    </label>
                    <div className="flex items-center gap-2">
                        <input 
                            type="number" 
                            value={monthlyRate} 
                            onChange={e => setMonthlyRate(e.target.value === '' ? '' : Number(e.target.value))} 
                            className={`w-20 bg-black/40 border border-gray-600 rounded p-1 text-sm text-right focus:border-gold-500 outline-none ${!useStandardRate ? 'opacity-50' : ''}`}
                            disabled={!useStandardRate}
                            placeholder="3000"
                        />
                        <div className="relative inline-block w-10 mr-2 align-middle select-none transition duration-200 ease-in">
                            <input 
                                type="checkbox" 
                                checked={useStandardRate} 
                                onChange={e => setUseStandardRate(e.target.checked)} 
                                className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer checked:right-0 right-5 checked:bg-gold-500 checked:border-gold-500 border-gray-600"
                            />
                            <label className={`toggle-label block overflow-hidden h-5 rounded-full cursor-pointer ${useStandardRate ? 'bg-gold-900' : 'bg-gray-700'}`}></label>
                        </div>
                    </div>
                </div>
            </div>
            <div className="mt-6 pt-4 border-t border-gray-700 flex">
                <button onClick={() => setShowPrintModal(true)} className="w-full bg-gold-500 hover:bg-gold-600 text-black font-bold py-2.5 md:py-3 rounded-lg flex items-center justify-center gap-2 transition shadow-lg text-xs md:text-sm"><Printer size={18}/> {t('printReport')}</button>
            </div>
        </div>
      )}

      {showPrintModal && createPortal(
          <div className="fixed inset-0 z-[100] bg-black/90 flex flex-col items-center print-preview-modal animate-in zoom-in-95 duration-200 arms-modal-backdrop">
              <div className="w-full bg-military-900 border-b border-gold-500 p-4 flex flex-col sm:flex-row justify-between items-center no-print shrink-0 gap-3">
                  <h2 className="text-gold-500 font-bold text-lg sm:text-xl flex items-center gap-2">
                      <Printer size={20} className="sm:w-[24px] sm:h-[24px]"/> {t('printPreview')}
                  </h2>
                  <div className="flex items-center gap-3 justify-end w-full sm:w-auto">
                      <button onClick={() => setShowPrintModal(false)} className="px-4 py-2 text-xs md:text-sm text-gray-300 hover:text-white font-semibold rounded-lg border border-gray-600 hover:bg-white/10 transition">{t('closePreview')}</button>
                      <button onClick={handlePrint} className="px-5 py-2 bg-gold-500 hover:bg-gold-600 text-black font-bold rounded-lg shadow-lg transition flex items-center gap-2 text-xs md:text-sm">
                          <Printer size={16}/> {t('printNow')}
                      </button>
                  </div>
              </div>
              <div className="flex-1 min-h-0 w-full overflow-auto bg-gray-800 print-hide-scroll">
                  <PrintableContent isPrintTarget={true} />
              </div>
          </div>,
          document.body
      )}

      <div className="flex-1 overflow-auto bg-[url('https://www.transparenttextures.com/patterns/dark-leather.png')] bg-fixed relative no-print">
          <div className="min-w-fit p-4 md:p-8 flex justify-center pb-20 opacity-80 hover:opacity-100 transition duration-500">
             <div className="relative group cursor-pointer" onClick={() => setShowPrintModal(true)}>
                 <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition z-10 rounded-sm">
                     <div className="bg-gold-500 text-black px-6 py-3 rounded-full font-bold flex items-center gap-2 shadow-2xl transform scale-110">
                         <Eye size={20}/> {t('clickPreview')}
                     </div>
                 </div>
                 <div className="pointer-events-none">
                    <PrintableContent isPrintTarget={false} />
                 </div>
             </div>
          </div>
      </div>
    </div>
  );
};

// ... (Rest of the file ManualAudit, Calculation, DatabaseManage, Audit main component - no changes needed there)
// Re-exporting Main Component without changes to structure
const ManualAudit = () => {
    const editorRef = useRef<HTMLDivElement>(null);
    const { t, language } = useLanguage();
    const { month, year } = useDate();
    const [showPrintModal, setShowPrintModal] = useState(false);
    const [printHtml, setPrintHtml] = useState('');

    // Custom Modal States
    const [showTableModal, setShowTableModal] = useState(false);
    const [tableRows, setTableRows] = useState("3");
    const [tableCols, setTableCols] = useState("3");
    const [showSyncConfirm, setShowSyncConfirm] = useState(false);
    const [showNoAuditAlert, setShowNoAuditAlert] = useState(false);

    // History (Undo / Redo) and Freeze States
    const historyRef = useRef<string[]>([]);
    const historyIndexRef = useRef<number>(-1);
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);
    const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

    const [isFrozen, setIsFrozen] = useState<boolean>(() => {
        return localStorage.getItem('arms_manual_audit_frozen') === 'true';
    });

    const updateHistoryButtons = () => {
        setCanUndo(historyIndexRef.current > 0);
        setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
    };

    const initHistory = (initialHtml: string) => {
        historyRef.current = [initialHtml];
        historyIndexRef.current = 0;
        updateHistoryButtons();
    };

    const pushSnapshot = (html: string) => {
        if (!html) return;
        const currentSnap = historyRef.current[historyIndexRef.current];
        if (currentSnap === html) return;

        const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
        newHistory.push(html);
        if (newHistory.length > 50) {
            newHistory.shift();
        }
        historyRef.current = newHistory;
        historyIndexRef.current = newHistory.length - 1;
        updateHistoryButtons();
    };

    const handleUndo = () => {
        if (historyIndexRef.current > 0 && editorRef.current) {
            historyIndexRef.current -= 1;
            const targetHtml = historyRef.current[historyIndexRef.current];
            editorRef.current.innerHTML = targetHtml;
            updateEditorPageFooters();
            updateHistoryButtons();
            if (localStorage.getItem('arms_manual_audit_frozen') === 'true') {
                localStorage.setItem('arms_manual_audit_frozen_html', targetHtml);
            }
        }
    };

    const handleRedo = () => {
        if (historyIndexRef.current < historyRef.current.length - 1 && editorRef.current) {
            historyIndexRef.current += 1;
            const targetHtml = historyRef.current[historyIndexRef.current];
            editorRef.current.innerHTML = targetHtml;
            updateEditorPageFooters();
            updateHistoryButtons();
            if (localStorage.getItem('arms_manual_audit_frozen') === 'true') {
                localStorage.setItem('arms_manual_audit_frozen_html', targetHtml);
            }
        }
    };

    const handleToggleFreeze = () => {
        const nextFrozen = !isFrozen;
        setIsFrozen(nextFrozen);
        localStorage.setItem('arms_manual_audit_frozen', String(nextFrozen));
        if (nextFrozen && editorRef.current) {
            localStorage.setItem('arms_manual_audit_frozen_html', editorRef.current.innerHTML);
        }
    };

    const handleEditorInput = () => {
        updateEditorPageFooters();
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(() => {
            if (editorRef.current) {
                const currentHtml = editorRef.current.innerHTML;
                pushSnapshot(currentHtml);
                if (localStorage.getItem('arms_manual_audit_frozen') === 'true') {
                    localStorage.setItem('arms_manual_audit_frozen_html', currentHtml);
                }
            }
        }, 400);
    };

    const execCmd = (command: string, value: string | undefined = undefined) => {
        document.execCommand(command, false, value);
        if (editorRef.current) {
            editorRef.current.focus();
            updateEditorPageFooters();
            pushSnapshot(editorRef.current.innerHTML);
            if (localStorage.getItem('arms_manual_audit_frozen') === 'true') {
                localStorage.setItem('arms_manual_audit_frozen_html', editorRef.current.innerHTML);
            }
        }
    };

    const AUDIT_PAGE_CLASS = "audit-section p-[20mm] bg-white w-[210mm] min-h-[297mm] shadow-2xl flex flex-col justify-between relative text-black outline-none";

    const createPageFooterHtml = (currentPage = 1, totalPages = 1) => {
        const generatedOnText = t('generatedOn') || (language === 'am' ? 'የተዘጋጀበት ቀን፡' : 'Generated on:');
        const ethDate = formatEthiopianDate(getCurrentEthiopianDate(), language);
        const timeStr = new Date().toLocaleTimeString();
        const pageText = language === 'am' ? `ገጽ ${currentPage} ከ ${totalPages}` : `Page ${currentPage} of ${totalPages}`;
        return `<div class="audit-page-footer border-t border-black/20 pt-2 flex justify-between text-[10px] text-slate-700 font-sans mt-4 select-none" contenteditable="false"><span>${generatedOnText} ${ethDate}, ${timeStr}</span><span>${pageText}</span></div>`;
    };

    const renderPageWrapper = (contentInner: string, currentPage = 1, totalPages = 1) => {
        return `<div class="${AUDIT_PAGE_CLASS}"><div class="flex-grow pt-6">${contentInner}</div>${createPageFooterHtml(currentPage, totalPages)}</div>`;
    };

    const updateEditorPageFooters = useCallback(() => {
        if (!editorRef.current) return;
        const sections = editorRef.current.querySelectorAll('.audit-section');
        const totalPages = sections.length || 1;
        const generatedOnText = t('generatedOn') || (language === 'am' ? 'የተዘጋጀበት ቀን፡' : 'Generated on:');
        const ethDate = formatEthiopianDate(getCurrentEthiopianDate(), language);
        const timeStr = new Date().toLocaleTimeString();

        sections.forEach((sec, idx) => {
            const currentPage = idx + 1;
            const pageText = language === 'am' ? `ገጽ ${currentPage} ከ ${totalPages}` : `Page ${currentPage} of ${totalPages}`;
            
            let footer = sec.querySelector('.audit-page-footer');
            if (!footer) {
                const oldFooter = sec.querySelector('.border-t');
                if (oldFooter) oldFooter.remove();
                
                footer = document.createElement('div');
                footer.className = "audit-page-footer border-t border-black/20 pt-2 flex justify-between text-[10px] text-slate-700 font-sans mt-4 select-none";
                (footer as HTMLElement).contentEditable = "false";
                sec.appendChild(footer);
            }
            footer.innerHTML = `<span>${generatedOnText} ${ethDate}, ${timeStr}</span><span>${pageText}</span>`;
        });
    }, [language, t]);

    const cleanSyncedAuditHtml = (rawHtml: string): string => {
        if (!rawHtml) {
            return renderPageWrapper(`<h1 style="text-align: center; text-decoration: underline;">${t('manualReport')}</h1><p>${t('startTyping')}</p>`, 1, 1);
        }
        const temp = document.createElement('div');
        temp.innerHTML = rawHtml;

        const sections = temp.querySelectorAll('.audit-section');
        if (sections.length > 0) {
            const parts: string[] = [];
            sections.forEach((sec) => {
                const flexGrow = sec.querySelector('.flex-grow');
                if (flexGrow) {
                    parts.push(flexGrow.innerHTML);
                } else {
                    const clone = sec.cloneNode(true) as HTMLElement;
                    const footer = clone.querySelector('.audit-page-footer, .border-t');
                    if (footer) footer.remove();
                    parts.push(clone.innerHTML);
                }
            });
            const total = parts.length || 1;
            return parts.map((p, idx) => renderPageWrapper(p, idx + 1, total)).join('');
        }

        const dividerRegex = /<div[^>]*?(?:manual-page-divider|border-top:\s*1px\s*dashed|border-top:\s*2px\s*dashed)[^>]*?>\s*<\/div>/gi;
        if (dividerRegex.test(rawHtml)) {
            const chunks = rawHtml.split(dividerRegex).filter(c => c.trim().length > 0);
            const total = chunks.length || 1;
            return chunks.map((c, idx) => renderPageWrapper(c, idx + 1, total)).join('');
        }

        return renderPageWrapper(rawHtml, 1, 1);
    };

    const handleInsertTableSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setShowTableModal(false);
        const r = parseInt(tableRows);
        const c = parseInt(tableCols);
        
        if (isNaN(r) || isNaN(c) || r <= 0 || c <= 0) return;

        let tableHtml = `<table style="width:100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 10px; border: 1px solid black;"><thead style="background-color: #e5e7eb;"><tr>`;
        
        for(let j=0; j<c; j++) {
            tableHtml += `<th style="border: 1px solid black; padding: 8px; font-weight: bold; text-align: left; color: black;">${t('tableHeaderWord')} ${j+1}</th>`;
        }
        tableHtml += `</tr></thead><tbody>`;
        
        for(let i=0; i<r; i++) {
            tableHtml += `<tr>`;
            for(let j=0; j<c; j++) {
                tableHtml += `<td style="border: 1px solid black; padding: 8px; color: black;">${t('tableCellWord')}</td>`;
            }
            tableHtml += `</tr>`;
        }
        tableHtml += `</tbody></table><p><br></p>`;
        
        execCmd('insertHTML', tableHtml);
    };

    const handleSyncFromAutomated = () => {
        setShowSyncConfirm(true);
    };

    const executeSyncFromAutomated = () => {
        setShowSyncConfirm(false);
        const stored = localStorage.getItem('arms_automated_audit_html');
        if (stored && editorRef.current) {
            const cleaned = cleanSyncedAuditHtml(stored);
            editorRef.current.innerHTML = cleaned;
            updateEditorPageFooters();
            pushSnapshot(cleaned);
            if (localStorage.getItem('arms_manual_audit_frozen') === 'true') {
                localStorage.setItem('arms_manual_audit_frozen_html', cleaned);
            }
        } else {
            setShowNoAuditAlert(true);
        }
    };

    const handlePrintManual = () => {
        if (editorRef.current) {
            setPrintHtml(cleanSyncedAuditHtml(editorRef.current.innerHTML));
            setShowPrintModal(true);
        }
    };

    const handlePrintManualNow = () => {
        const originalTitle = document.title;
        const formattedMonth = ETHIOPIAN_MONTHS[parseInt(month) - 1] || month;
        const formattedMonthAm = ETHIOPIAN_MONTHS_AMHARIC[parseInt(month) - 1] || month;
        
        const printTitle = language === 'am'
          ? `የ${formattedMonthAm} ወር ኦዲት ${year}`
          : `${formattedMonth} Month Audit ${year}`;
          
        document.title = printTitle;
        window.print();
        setTimeout(() => {
          document.title = originalTitle;
        }, 1000);
    };

    useEffect(() => {
        const frozenFlag = localStorage.getItem('arms_manual_audit_frozen') === 'true';
        if (frozenFlag) {
            const frozenHtml = localStorage.getItem('arms_manual_audit_frozen_html');
            if (frozenHtml && editorRef.current) {
                editorRef.current.innerHTML = frozenHtml;
                initHistory(frozenHtml);
                updateEditorPageFooters();
                return;
            }
        }
        const stored = localStorage.getItem('arms_automated_audit_html');
        if (stored && editorRef.current) {
            const cleaned = cleanSyncedAuditHtml(stored);
            editorRef.current.innerHTML = cleaned;
            initHistory(cleaned);
        } else if (editorRef.current) {
            initHistory(editorRef.current.innerHTML);
        }
        updateEditorPageFooters();
    }, [language, updateEditorPageFooters]);

    return (
        <div className="h-full flex flex-col bg-stone-950 overflow-hidden relative">
            <div className="bg-slate-800 border-b border-gold-500 p-2 flex flex-wrap gap-2 items-center justify-between z-10 shadow-md">
                <div className="flex gap-2 items-center flex-wrap">
                    {/* Font Style */}
                    <div className="flex bg-slate-900 rounded p-1 space-x-1 border border-gray-700">
                        <button 
                            type="button"
                            onClick={handleUndo} 
                            disabled={!canUndo} 
                            className={`p-2 rounded transition ${canUndo ? 'text-gray-300 hover:bg-gold-500 hover:text-black cursor-pointer' : 'text-gray-600 cursor-not-allowed opacity-40'}`} 
                            title={t('editorUndo')}
                        >
                            <Undo size={16}/>
                        </button>
                        <button 
                            type="button"
                            onClick={handleRedo} 
                            disabled={!canRedo} 
                            className={`p-2 rounded transition ${canRedo ? 'text-gray-300 hover:bg-gold-500 hover:text-black cursor-pointer' : 'text-gray-600 cursor-not-allowed opacity-40'}`} 
                            title={t('editorRedo')}
                        >
                            <Redo size={16}/>
                        </button>
                        <button onClick={() => execCmd('bold')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorBold')}><Bold size={16}/></button>
                        <button onClick={() => execCmd('italic')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorItalic')}><Italic size={16}/></button>
                        <button onClick={() => execCmd('underline')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorUnderline')}><Underline size={16}/></button>
                        <button onClick={() => execCmd('removeFormat')} className="p-2 text-gray-400 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorClearFormat')}><Eraser size={16}/></button>
                        <button onClick={() => execCmd('delete')} className="p-2 text-red-400 hover:bg-red-500 hover:text-white rounded transition" title={t('editorDeleteSelection')}><Trash2 size={16}/></button>
                    </div>

                    {/* Font Select */}
                    <div className="flex bg-slate-900 rounded p-1 border border-gray-700 items-center">
                        <select 
                            onChange={(e) => execCmd('fontName', e.target.value)}
                            className="bg-transparent text-gray-300 text-xs font-bold outline-none cursor-pointer px-1"
                            title={t('editorFontFamily')}
                            defaultValue="Inter"
                        >
                            <option value="Inter" className="bg-slate-900 text-white">{t('fontSansSerif')}</option>
                            <option value="Georgia" className="bg-slate-900 text-white">{t('fontSerif')}</option>
                            <option value="Courier New" className="bg-slate-900 text-white">{t('fontMonospace')}</option>
                        </select>
                    </div>

                    {/* Font Size Select */}
                    <div className="flex bg-slate-900 rounded p-1 border border-gray-700 items-center">
                        <select 
                            onChange={(e) => execCmd('fontSize', e.target.value)}
                            className="bg-transparent text-gray-300 text-xs font-bold outline-none cursor-pointer px-1"
                            title={t('editorFontSize')}
                            defaultValue="3"
                        >
                            <option value="1" className="bg-slate-900 text-white">{t('sizeXSmall')}</option>
                            <option value="2" className="bg-slate-900 text-white">{t('sizeSmall')}</option>
                            <option value="3" className="bg-slate-900 text-white">{t('sizeNormal')}</option>
                            <option value="4" className="bg-slate-900 text-white">{t('sizeLarge')}</option>
                            <option value="5" className="bg-slate-900 text-white">{t('sizeXLarge')}</option>
                            <option value="6" className="bg-slate-900 text-white">{t('sizeXXLarge')}</option>
                            <option value="7" className="bg-slate-900 text-white">{t('sizeHuge')}</option>
                        </select>
                    </div>

                    {/* Alignment */}
                    <div className="flex bg-slate-900 rounded p-1 space-x-1 border border-gray-700">
                        <button onClick={() => execCmd('justifyLeft')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorAlignLeft')}><AlignLeft size={16}/></button>
                        <button onClick={() => execCmd('justifyCenter')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorAlignCenter')}><AlignCenter size={16}/></button>
                        <button onClick={() => execCmd('justifyRight')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorAlignRight')}><AlignRight size={16}/></button>
                    </div>

                    {/* Lists */}
                    <div className="flex bg-slate-900 rounded p-1 space-x-1 border border-gray-700">
                         <button onClick={() => execCmd('insertOrderedList')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorNumberedList')}><ListOrdered size={16}/></button>
                         <button onClick={() => execCmd('insertUnorderedList')} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorBulletList')}><List size={16}/></button>
                    </div>

                    {/* Table & Add Page */}
                    <div className="flex bg-slate-900 rounded p-1 space-x-1 border border-gray-700">
                         <button onClick={() => { setTableRows("3"); setTableCols("3"); setShowTableModal(true); }} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={t('editorInsertTable')}><TableIcon size={16}/></button>
                         <button onClick={() => { execCmd('insertHTML', renderPageWrapper('<p><br></p>')); setTimeout(() => updateEditorPageFooters(), 50); }} className="p-2 text-gray-300 hover:bg-gold-500 hover:text-black rounded transition" title={language === 'am' ? 'አዲስ ገጽ ጨምር' : 'Add New Page'}><PlusSquare size={16}/></button>
                    </div>

                    {/* Sync from Automated & Freeze */}
                    <div className="flex bg-slate-900 rounded p-1 space-x-1 border border-gray-700 items-center">
                         <button onClick={handleSyncFromAutomated} className="p-2 text-gold-500 hover:bg-gold-500 hover:text-black rounded transition flex items-center gap-1 text-xs font-bold" title={t('syncFromAutomatedTooltip')}><RefreshCw size={14}/> {t('syncAutomatedBtn')}</button>
                         <button 
                             type="button" 
                             onClick={handleToggleFreeze} 
                             className={`p-2 rounded transition flex items-center gap-1 text-xs font-bold ${isFrozen ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500 hover:text-black' : 'text-gray-300 hover:bg-gold-500 hover:text-black'}`} 
                             title={isFrozen ? t('freezeActiveTooltip') : t('freezeInactiveTooltip')}
                         >
                             {isFrozen ? <Lock size={14}/> : <Unlock size={14}/>} 
                             <span>{isFrozen ? t('frozenBtn') : t('freezeBtn')}</span>
                         </button>
                    </div>
                </div>
                <div className="flex gap-2 items-center">
                    <button onClick={handlePrintManual} className="bg-gold-500 hover:bg-gold-600 text-black px-4 py-2 rounded-lg font-bold text-xs md:text-sm flex items-center gap-2 shadow-md hover:shadow-gold-500/10 transition"><Printer size={16} /> {t('printReport')}</button>
                </div>
            </div>

            <div className="flex-1 overflow-auto bg-[url('https://www.transparenttextures.com/patterns/dark-leather.png')] bg-fixed relative no-print">
                <div className="min-w-fit p-4 md:p-8 flex justify-center pb-20">
                    <div 
                        ref={editorRef} 
                        id={showPrintModal ? undefined : "printable-audit-report"} 
                        className="w-[210mm] flex flex-col gap-8 text-black outline-none leading-relaxed overflow-y-visible bg-transparent shadow-none" 
                        contentEditable 
                        suppressContentEditableWarning={true}
                        onInput={handleEditorInput}
                    >
                        <div className="audit-section p-[20mm] bg-white w-[210mm] min-h-[297mm] shadow-2xl flex flex-col justify-between relative text-black outline-none">
                            <div className="flex-grow pt-6">
                                <h1 style={{textAlign: 'center', textDecoration: 'underline'}}>{t('manualReport')}</h1>
                                <p>{t('startTyping')}</p>
                            </div>
                            <div className="audit-page-footer border-t border-black/20 pt-2 flex justify-between text-[10px] text-slate-700 font-sans mt-4 select-none" contentEditable={false}>
                                <span>{t('generatedOn')} {formatEthiopianDate(getCurrentEthiopianDate(), language)}, {new Date().toLocaleTimeString()}</span>
                                <span>{language === 'am' ? 'ገጽ 1 ከ 1' : 'Page 1 of 1'}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {showPrintModal && createPortal(
                <div className="fixed inset-0 z-[100] bg-black/90 flex flex-col items-center print-preview-modal animate-in zoom-in-95 duration-200 arms-modal-backdrop">
                    <div className="w-full bg-military-900 border-b border-gold-500 p-4 flex flex-col sm:flex-row justify-between items-center no-print shrink-0 gap-3">
                        <h2 className="text-gold-500 font-bold text-lg sm:text-xl flex items-center gap-2">
                            <Printer size={20} className="sm:w-[24px] sm:h-[24px]"/> {t('printPreview')} (Manual Audit)
                        </h2>
                        <div className="flex items-center gap-3 justify-end w-full sm:w-auto">
                            <button onClick={() => setShowPrintModal(false)} className="px-4 py-2 text-xs md:text-sm text-gray-300 hover:text-white font-semibold rounded-lg border border-gray-600 hover:bg-white/10 transition">{t('closePreview')}</button>
                            <button onClick={handlePrintManualNow} className="px-5 py-2 bg-gold-500 hover:bg-gold-600 text-black font-bold rounded-lg shadow-lg transition flex items-center gap-2 text-xs md:text-sm">
                                <Printer size={16}/> {t('printNow')}
                            </button>
                        </div>
                    </div>
                    <div className="flex-1 min-h-0 w-full overflow-auto bg-gray-800 print-hide-scroll">
                        <div id={showPrintModal ? "printable-audit-report" : undefined} className="print-modal-content text-black relative w-fit min-w-full flex flex-col items-center p-8 print:p-0 print:m-0 print:block print:w-full bg-transparent shadow-none mx-auto">
                            {(() => {
                                const pages = (() => {
                                    if (!printHtml) return [];
                                    const temp = document.createElement('div');
                                    temp.innerHTML = printHtml;
                                    const secElements = temp.querySelectorAll('.audit-section');
                                    if (secElements.length > 0) {
                                        return Array.from(secElements).map(sec => {
                                            const flexGrow = sec.querySelector('.flex-grow');
                                            if (flexGrow) return flexGrow.innerHTML;
                                            const clone = sec.cloneNode(true) as HTMLElement;
                                            const footer = clone.querySelector('.border-t');
                                            if (footer) footer.remove();
                                            return clone.innerHTML;
                                        });
                                    }
                                    const dividerRegex = /<div[^>]*?(?:manual-page-divider|border-top:\s*1px\s*dashed|border-top:\s*2px\s*dashed)[^>]*?>\s*<\/div>/gi;
                                    return printHtml.split(dividerRegex).filter(p => p.trim().length > 0);
                                })();

                                const totalPages = pages.length || 1;
                                const pagesToRender = pages.length > 0 ? pages : [printHtml];

                                return pagesToRender.map((pageContent, idx) => (
                                    <React.Fragment key={idx}>
                                        {idx > 0 && <PageBreak />}
                                        <div className="audit-section p-[20mm] bg-white w-[210mm] min-h-[297mm] print:w-full print:h-auto print:min-h-0 print:shadow-none shadow-2xl flex flex-col justify-between relative print:bg-white text-black mx-auto mb-8 last:mb-0 print:mb-0">
                                            <div className="flex-grow pt-6">
                                                <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(pageContent) }} />
                                            </div>
                                            <div className="border-t border-black/20 pt-2 flex justify-between text-[10px] text-slate-700 font-sans mt-4 shrink-0">
                                                <span>
                                                    {t('generatedOn')} {formatEthiopianDate(getCurrentEthiopianDate(), language)}, {new Date().toLocaleTimeString()}
                                                </span>
                                                <span>
                                                    {language === 'am' ? `ገጽ ${idx + 1} ከ ${totalPages}` : `Page ${idx + 1} of ${totalPages}`}
                                                </span>
                                            </div>
                                        </div>
                                    </React.Fragment>
                                ));
                            })()}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <ConfirmDialog 
                isOpen={showSyncConfirm}
                title={language === 'en' ? "Reload Automated Audit" : "አውቶማቲክ ኦዲቱን ድጋሚ ጫን"}
                message={
                    <div>
                        <p className="text-amber-300 font-bold mb-2">
                            {language === 'en' 
                                ? "Are you sure you want to reload the automated audit?" 
                                : "እርግጠኛ ነዎት አውቶማቲክ ኦዲቱን እንደገና መጫን ይፈልጋሉ?"}
                        </p>
                        <p className="text-gray-300 text-sm">
                            {language === 'en'
                                ? "This will overwrite your manual changes in this editor."
                                : "ይህ በዚህ ኤዲተር ውስጥ ያደረጉትን ማኑዋል ለውጦች በሙሉ ይተካል።"}
                        </p>
                    </div>
                }
                onConfirm={executeSyncFromAutomated}
                onCancel={() => setShowSyncConfirm(false)}
                isDanger={true}
                confirmText={language === 'en' ? "Reload" : "ድጋሚ ጫን"}
                cancelText={language === 'en' ? "Cancel" : "ሰርዝ"}
            />

            <ConfirmDialog 
                isOpen={showNoAuditAlert}
                title={language === 'en' ? "No Automated Audit Found" : "ምንም አውቶማቲክ ኦዲት አልተገኘም"}
                message={
                    <p className="text-gray-300 text-sm">
                        {language === 'en'
                            ? "No automated audit data found. Please view the Automated Audit tab first to generate the report."
                            : "ምንም አውቶማቲክ የኦዲት መረጃ አልተገኘም። እባክዎ መጀመሪያ ሪፖርቱን ለማመንጨት አውቶማቲክ የኦዲት ታብን ይመልከቱ።"}
                    </p>
                }
                onConfirm={() => setShowNoAuditAlert(false)}
                isDanger={false}
                confirmText="OK"
                type="alert"
            />

            {/* Custom Table Dialog Modal */}
            {showTableModal && (
              <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200 arms-modal-backdrop">
                <div className="bg-slate-900 border-2 border-gold-500 rounded-xl shadow-[0_0_50px_rgba(0,0,0,0.8)] max-w-md w-full flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 arms-modal-panel">
                  <div className="p-4 bg-military-800 border-b border-gray-700 flex items-center justify-between">
                    <h3 className="text-xl font-bold font-serif tracking-wide text-gold-100 flex items-center gap-2">
                      <TableIcon size={20} className="text-gold-500" />
                      {language === 'en' ? "Insert Table" : "ሰንጠረዥ አስገባ"}
                    </h3>
                    <button onClick={() => setShowTableModal(false)} className="text-gray-400 hover:text-white transition">
                      <X size={20} />
                    </button>
                  </div>
                  
                  <form onSubmit={handleInsertTableSubmit}>
                    <div className="p-6 space-y-4 bg-black/20 text-gray-300">
                      <div>
                        <label className="text-xs text-gray-400 uppercase font-bold block mb-1">
                          {language === 'en' ? "Number of Rows" : "የረድፍ ብዛት"}
                        </label>
                        <input 
                          type="number" 
                          min="1" 
                          max="50"
                          className="w-full bg-slate-950 border border-gray-600 rounded p-2.5 text-white focus:border-gold-500 outline-none transition"
                          value={tableRows}
                          onChange={e => setTableRows(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label className="text-xs text-gray-400 uppercase font-bold block mb-1">
                          {language === 'en' ? "Number of Columns" : "የአምድ ብዛት"}
                        </label>
                        <input 
                          type="number" 
                          min="1" 
                          max="20"
                          className="w-full bg-slate-950 border border-gray-600 rounded p-2.5 text-white focus:border-gold-500 outline-none transition"
                          value={tableCols}
                          onChange={e => setTableCols(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    
                    <div className="p-4 bg-slate-900 flex justify-end gap-3 border-t border-gray-800">
                      <button 
                        type="button"
                        onClick={() => setShowTableModal(false)}
                        className="px-5 py-2.5 rounded-lg font-bold text-gray-400 hover:text-white hover:bg-white/10 transition border border-gray-700 uppercase text-xs tracking-wider"
                      >
                        {language === 'en' ? "Cancel" : "ሰርዝ"}
                      </button>
                      <button 
                        type="submit"
                        className="px-6 py-2.5 rounded-lg font-bold text-black bg-gold-500 hover:bg-gold-600 border border-gold-400 transition flex items-center gap-2 uppercase text-xs tracking-wider"
                      >
                        <CheckCircle size={16} />
                        {language === 'en' ? "Insert" : "አስገባ"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
        </div>
    )
}

const Calculation = () => {
    const { t } = useLanguage();
    const [marketItems, setMarketItems] = useState<{qty: string, price: string}[]>([{qty: '', price: ''}]);
    const [standardCalcOpen, setStandardCalcOpen] = useState(false);
    const [calcDisplay, setCalcDisplay] = useState('0');
    const [isResult, setIsResult] = useState(false);
    const calcDisplayRef = useRef<HTMLDivElement>(null);

    const addRow = () => setMarketItems([...marketItems, {qty: '', price: ''}]);
    const updateRow = (idx: number, field: 'qty'|'price', val: string) => {
        const newItems = [...marketItems];
        newItems[idx][field] = val;
        setMarketItems(newItems);
    };
    const resetMarket = () => setMarketItems([{qty: '', price: ''}]);

    const totalQty = marketItems.reduce((acc, i) => acc + (Number(i.qty) || 0), 0);
    const totalCost = marketItems.reduce((acc, i) => acc + ((Number(i.qty) || 0) * (Number(i.price) || 0)), 0);
    const avgPrice = totalQty > 0 ? (totalCost / totalQty).toFixed(4) : "0.0000";

    const handleCalcInput = (val: string) => {
        if (val === 'C') {
            setCalcDisplay('0');
            setIsResult(false);
        } else if (val === 'DEL') {
            setIsResult(false);
            if (calcDisplay.length > 1) {
                setCalcDisplay(calcDisplay.slice(0, -1));
            } else {
                setCalcDisplay('0');
            }
        } else if (val === '=') {
            try {
                // eslint-disable-next-line no-eval
                setCalcDisplay(String(eval(calcDisplay)));
                setIsResult(true);
            } catch { 
                setCalcDisplay('Error');
                setIsResult(true);
            }
        } else {
            if (isResult) {
                setIsResult(false);
                if (['/','*','-','+'].includes(val)) {
                    setCalcDisplay(prev => prev + val);
                } else {
                    setCalcDisplay(val);
                }
            } else {
                if (['/','*','-','+'].includes(val) && ['/','*','-','+'].includes(calcDisplay.slice(-1))) {
                    setCalcDisplay(prev => prev.slice(0, -1) + val);
                    return;
                }
                setCalcDisplay(prev => prev === '0' && !['/','*','-','+'].includes(val) ? val : prev + val);
            }
        }
    };

    useEffect(() => {
        if (calcDisplayRef.current) {
            setTimeout(() => {
                if (calcDisplayRef.current) {
                    if (isResult) {
                        calcDisplayRef.current.scrollLeft = 0;
                    } else {
                        calcDisplayRef.current.scrollLeft = calcDisplayRef.current.scrollWidth;
                    }
                }
            }, 10);
        }
    }, [calcDisplay, standardCalcOpen, isResult]);

    return (
        <div className="flex flex-col h-full min-h-[600px] relative p-4 md:p-8 overflow-y-auto">
            <div className="bg-military-900 border border-military-700 p-4 flex flex-col md:flex-row justify-between items-center mb-6 rounded-xl shadow-lg gap-4">
                <h3 className="text-xl font-bold text-white flex items-center gap-3"><Type size={24} className="text-gold-500"/> <span className="tracking-wide">{t('avgMarketCalcTitle')}</span></h3>
                <div className="flex gap-2 w-full md:w-auto justify-center md:justify-end flex-wrap">
                    <button onClick={resetMarket} className="bg-red-900/50 hover:bg-red-800 text-red-200 px-4 py-2 rounded font-bold text-sm transition border border-red-500/30 flex items-center gap-2"><RotateCcw size={14}/> {t('resetForm')}</button>
                    <button onClick={() => setStandardCalcOpen(true)} className="bg-gold-500 hover:bg-gold-600 text-black px-4 py-2 rounded font-bold text-sm transition shadow-lg flex items-center gap-2"><Calculator size={14}/> {t('openStdCalc')}</button>
                </div>
            </div>

            <div className="flex gap-8 flex-col lg:flex-row items-start">
                <div className="flex-1 bg-slate-900 border border-military-700 rounded-xl p-4 md:p-6 shadow-2xl w-full flex flex-col">
                    <div className="w-full mb-4">
                        <div className="hidden md:grid grid-cols-12 gap-4 mb-2 text-xs font-bold text-gray-500 uppercase tracking-widest border-b border-gray-700 pb-2">
                            <div className="col-span-1 text-center">#</div>
                            <div className="col-span-4">{t('itemQty')}</div>
                            <div className="col-span-4">{t('cost')}</div>
                            <div className="col-span-3 text-right">{t('total')}</div>
                        </div>
                        <div className="space-y-4 md:space-y-3 max-h-[60vh] md:max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                            {marketItems.map((item, idx) => (
                                <div key={idx} className="flex flex-col md:grid md:grid-cols-12 gap-2 md:gap-4 items-center bg-black/20 md:bg-transparent p-3 md:p-0 rounded-lg border border-gray-800 md:border-0 animate-in fade-in slide-in-from-left-2">
                                    <div className="flex justify-between items-center w-full md:contents">
                                        <div className="md:col-span-1 flex justify-center">
                                            <div className="w-6 h-6 rounded-full bg-military-800 text-gold-500 flex items-center justify-center text-xs font-bold border border-military-600">{idx+1}</div>
                                        </div>
                                        <div className="md:hidden text-right font-mono text-gold-400 font-bold text-sm">
                                            {((Number(item.qty)||0) * (Number(item.price)||0)).toLocaleString()}
                                        </div>
                                    </div>
                                    <div className="w-full md:contents">
                                        <div className="flex flex-col md:grid md:grid-cols-1 md:col-span-4 gap-2 w-full">
                                            <div className="w-full">
                                                <label className="text-[10px] text-gray-500 font-bold uppercase md:hidden block mb-1">{t('itemQty')}</label>
                                                <input type="number" className="w-full bg-black/40 border border-gray-700 rounded p-2 text-white font-mono text-right focus:border-gold-500 outline-none" placeholder={t('itemQty')} value={item.qty} onChange={e => updateRow(idx, 'qty', e.target.value)} />
                                            </div>
                                        </div>
                                        <div className="flex flex-col md:grid md:grid-cols-1 md:col-span-4 gap-2 w-full mt-2 md:mt-0">
                                             <div className="w-full">
                                                 <label className="text-[10px] text-gray-500 font-bold uppercase md:hidden block mb-1">{t('cost')}</label>
                                                 <input type="number" className="w-full bg-black/40 border border-gray-700 rounded p-2 text-white font-mono text-right focus:border-gold-500 outline-none" placeholder={t('cost')} value={item.price} onChange={e => updateRow(idx, 'price', e.target.value)} />
                                             </div>
                                        </div>
                                    </div>
                                    <div className="hidden md:block col-span-3 text-right font-mono text-gold-400 font-bold">
                                        {((Number(item.qty)||0) * (Number(item.price)||0)).toLocaleString()}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    
                    <button onClick={addRow} className="w-full py-3 bg-military-800 hover:bg-military-700 border border-dashed border-gray-600 text-gray-400 hover:text-white rounded-lg transition font-bold text-sm flex items-center justify-center gap-2"><Plus size={16}/> {t('addNewRow')}</button>

                    <div className="mt-6 bg-black/40 rounded-xl p-4 border border-gold-500/30 grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="text-center sm:border-r border-gray-700 pb-2 sm:pb-0 border-b sm:border-b-0">
                            <span className="block text-xs text-gray-500 uppercase font-bold">{t('totalQty')}</span>
                            <span className="text-xl font-bold text-white">{totalQty}</span>
                        </div>
                        <div className="text-center sm:border-r border-gray-700 pb-2 sm:pb-0 border-b sm:border-b-0">
                             <span className="block text-xs text-gray-500 uppercase font-bold">{t('totalCost')}</span>
                             <span className="text-xl font-bold text-green-400">{totalCost.toLocaleString()}</span>
                        </div>
                        <div className="text-center">
                             <span className="block text-xs text-gray-500 uppercase font-bold">{t('avgSinglePrice')}</span>
                             <span className="text-xl font-black text-gold-500">{avgPrice}</span>
                        </div>
                    </div>
                </div>

                {standardCalcOpen && (
                    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in arms-modal-backdrop">
                        <div className="w-full max-w-sm bg-slate-900 border-2 border-gold-500 rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[500px] md:h-auto max-h-[90vh] arms-modal-panel">
                            <div className="p-4 bg-military-900 flex justify-between items-center border-b border-gray-700 shrink-0">
                                <span className="text-gold-500 font-bold uppercase tracking-widest text-sm">{t('standardCalcTitle')}</span>
                                <button onClick={() => setStandardCalcOpen(false)} className="text-gray-400 hover:text-white bg-white/10 rounded-full p-2"><X size={20}/></button>
                            </div>
                            <div className="bg-black p-6 text-right flex-1 flex flex-col justify-end border-b border-gray-800 overflow-hidden min-h-[100px]">
                                 <div ref={calcDisplayRef} className="text-white font-mono text-5xl w-full overflow-x-auto whitespace-nowrap scrollbar-hide">
                                     {calcDisplay}
                                 </div>
                            </div>
                            <div className="grid grid-cols-4 gap-1 p-2 bg-slate-800 h-auto shrink-0">
                                <button onClick={() => handleCalcInput('C')} className="bg-red-900/80 hover:bg-red-800 text-red-200 font-bold p-4 text-xl rounded">C</button>
                                <button onClick={() => handleCalcInput('DEL')} className="bg-red-900/50 hover:bg-red-800 text-white font-bold p-4 text-xl rounded">⌫</button>
                                <button onClick={() => handleCalcInput('/')} className="bg-orange-600 hover:bg-orange-500 text-white font-bold p-4 text-xl rounded">/</button>
                                <button onClick={() => handleCalcInput('*')} className="bg-orange-600 hover:bg-orange-500 text-white font-bold p-4 text-xl rounded">*</button>
                                
                                {['7','8','9','-'].map(btn => (
                                    <button 
                                        key={btn} 
                                        onClick={() => handleCalcInput(btn)}
                                        className={`p-4 font-bold text-2xl rounded transition active:scale-95 ${['/','*','-','+'].includes(btn) ? 'bg-orange-600 text-white' : 'bg-slate-700 text-white hover:bg-slate-600'}`}
                                    >
                                        {btn}
                                    </button>
                                ))}
                                {['4','5','6','+'].map(btn => (
                                    <button 
                                        key={btn} 
                                        onClick={() => handleCalcInput(btn)}
                                        className={`p-4 font-bold text-2xl rounded transition active:scale-95 ${['/','*','-','+'].includes(btn) ? 'bg-orange-600 text-white' : 'bg-slate-700 text-white hover:bg-slate-600'}`}
                                    >
                                        {btn}
                                    </button>
                                ))}
                                {['1','2','3'].map(btn => (
                                    <button 
                                        key={btn} 
                                        onClick={() => handleCalcInput(btn)}
                                        className="p-4 font-bold text-2xl bg-slate-700 text-white hover:bg-slate-600 rounded transition active:scale-95"
                                    >
                                        {btn}
                                    </button>
                                ))}
                                <button onClick={() => handleCalcInput('=')} className="row-span-2 bg-gold-500 hover:bg-gold-400 text-black font-bold p-4 text-2xl rounded shadow-lg border-2 border-gold-300">=</button>
                                <button onClick={() => handleCalcInput('0')} className="col-span-2 p-4 font-bold text-2xl bg-slate-700 text-white hover:bg-slate-600 rounded transition active:scale-95">0</button>
                                <button onClick={() => handleCalcInput('.')} className="p-4 font-bold text-2xl bg-slate-700 text-white hover:bg-slate-600 rounded transition active:scale-95">.</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

// --- SUB-COMPONENT: MARKET HISTORY AUDIT ---
const MarketHistoryAudit = ({ data }: { data: AppData }) => {
  const { t, language } = useLanguage();
  const { month: filterMonth, year: filterYear } = useDate();
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);

  // Filter expenses belonging to the selected month and year
  const monthExpenses = (data?.expenses || []).filter(item => {
    if (!item.date) return false;
    const [y, m] = item.date.split('-');
    return y === filterYear && m === filterMonth;
  });

  // Collect distinct dates with expense records, sorted chronologically
  const availableDates = Array.from(
    new Set(monthExpenses.map(item => item.date))
  ).filter(Boolean).sort();

  useEffect(() => {
    if (availableDates.length > 0) {
      if (!selectedDate || !availableDates.includes(selectedDate)) {
        setSelectedDate(availableDates[0]);
      }
    } else {
      setSelectedDate('');
    }
  }, [filterMonth, filterYear, availableDates.join(',')]);

  const handlePrint = () => {
    const originalTitle = document.title;
    let printTitle = '';

    if (selectedDate) {
      const parts = selectedDate.split('-');
      if (parts.length === 3) {
        const year = parts[0];
        const monthIndex = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);

        const monthNameAm = ETHIOPIAN_MONTHS_AMHARIC[monthIndex] || '';
        const monthNameEn = ETHIOPIAN_MONTHS[monthIndex] || '';

        if (language === 'am') {
          printTitle = `የቀን (${day}) ${monthNameAm} ወር ${year} ገዥዎች`;
        } else {
          printTitle = `Day (${day}) ${monthNameEn} ${year} Purchases`;
        }
      }
    }

    if (!printTitle) {
      const formattedDate = selectedDate ? formatEthiopianDate(selectedDate, language) : '';
      printTitle = language === 'am'
        ? `የ${formattedDate} ገበያ ታሪክ`
        : `Market History ${formattedDate}`;
    }

    document.title = printTitle;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1000);
  };

  const selectedExpenses = monthExpenses.filter(e => e.date === selectedDate);

  const marketItems = selectedExpenses.filter(
    e => e.category === 'Market' || (!e.category && (e.measurement || e.singlePrice))
  );

  const otherCosts = selectedExpenses.filter(
    e => e.category === 'Wage' || e.category === 'Other' || (e.category !== 'Market' && !e.measurement && !e.singlePrice)
  );

  const PrintableContent = ({ isPrintTarget = false }: { isPrintTarget?: boolean }) => {
    const chunkArray = <T,>(arr: T[], size: number): T[][] => {
      if (!arr || arr.length === 0) return [[]];
      const chunks: T[][] = [];
      for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
      }
      return chunks;
    };

    const marketTotal = marketItems.reduce(
      (acc, item) => acc + (Number(item.amount || 0) * Number(item.singlePrice || 0)),
      0
    );
    const otherTotal = otherCosts.reduce(
      (acc, item) => acc + Number(item.amount || 0),
      0
    );
    const grandTotal = marketTotal + otherTotal;

    const marketChunks = chunkArray(marketItems, 12);
    const otherChunks = chunkArray(otherCosts, 12);

    const sectionsToRender: Array<{ id: string; render: () => React.ReactNode }> = [];

    const buyerMap = new Map<string, { name: string; role: string }>();
    marketItems.forEach((item: any) => {
      if (!Array.isArray(item.buyers)) return;
      item.buyers.forEach((buyer: any) => {
        const rawName = typeof buyer === 'string' ? buyer : (buyer && typeof buyer.name === 'string' ? buyer.name : '');
        const trimmedName = rawName.trim().replace(/\s+/g, ' ');
        if (!trimmedName) return;
        const trimmedRole = typeof buyer === 'object' && buyer !== null && typeof buyer.role === 'string' ? buyer.role.trim() : '';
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

    const buyersLineLabel = t('participatingBuyersLabel');
    const combinedBuyersText = participatingBuyers.length === 1
      ? `${buyersLineLabel} ${participatingBuyers[0]}`
      : participatingBuyers.length > 1
        ? `${buyersLineLabel} ${participatingBuyers.map((b, i) => `${i + 1}. ${b}`).join('  ')}`
        : '';

    const lastMarketChunkLen = marketItems.length > 0 ? marketChunks[marketChunks.length - 1].length : 0;
    const isSinglePageWithWrappedBuyers = marketChunks.length === 1 && participatingBuyers.length > 0 && combinedBuyersText.length > 65;
    const canFitOtherOnLastMarketPage = isSinglePageWithWrappedBuyers
      ? marketItems.length > 0 && lastMarketChunkLen <= 5 && otherCosts.length <= 5
      : marketItems.length > 0 && lastMarketChunkLen <= 6 && otherCosts.length <= 6;

    marketChunks.forEach((chunk, chunkIdx) => {
      const isLastMarketChunk = chunkIdx === marketChunks.length - 1;
      const startIdx = chunkIdx * 12;
      const showBuyersOnPage = chunkIdx === 0 && participatingBuyers.length > 0;

      sectionsToRender.push({
        id: `market-chunk-${chunkIdx}`,
        render: () => (
          <div>
            <div className={`flex justify-between items-center border-b-2 border-black pb-3 ${showBuyersOnPage ? 'mb-2' : 'mb-6'}`}>
              <div>
                <h2 className="text-xl font-bold uppercase tracking-wide text-black">
                  {t('marketHistory')}
                </h2>
                <p className="text-xs font-semibold text-gray-700 mt-0.5">
                  {formatEthiopianDate(selectedDate, language)} ({selectedDate})
                </p>
              </div>
              <div className="text-right text-xs text-gray-700 font-mono">
                <div>{filterYear} {t('fiscalYear')}</div>
              </div>
            </div>

            {showBuyersOnPage && (
              <p className="text-xs text-black leading-snug mb-3 break-words">
                <span className="font-semibold mr-1.5">{buyersLineLabel}</span>
                {participatingBuyers.length === 1 ? (
                  <span>{participatingBuyers[0]}</span>
                ) : (
                  participatingBuyers.map((buyerText, idx) => (
                    <span key={idx} className="mr-2.5 last:mr-0">
                      {idx + 1}. {buyerText}
                    </span>
                  ))
                )}
              </p>
            )}

            <div className="mb-6">
              <h3 className="text-sm font-bold uppercase underline mb-2 text-black">
                {t('itemList')} {marketChunks.length > 1 ? `(${chunkIdx + 1}/${marketChunks.length})` : ''}
              </h3>
              <table className="w-full text-xs md:text-sm text-black border border-black">
                <thead className="bg-gray-200 font-bold uppercase">
                  <tr>
                    <th className="border border-black p-2 text-center w-12">{t('sno')}</th>
                    <th className="border border-black p-2 text-left">{t('itemType')}</th>
                    <th className="border border-black p-2 text-center">{t('quantity')}</th>
                    <th className="border border-black p-2 text-center">{t('measurement')}</th>
                    <th className="border border-black p-2 text-right">{t('singlePrice')}</th>
                    <th className="border border-black p-2 text-right">{t('totalPrice')}</th>
                  </tr>
                </thead>
                <tbody>
                  {chunk.map((item: any, idx) => {
                    const rowNum = startIdx + idx + 1;
                    const itemTot = Number(item.amount || 0) * Number(item.singlePrice || 0);
                    return (
                      <tr key={item.id || idx} className="border-b border-black/50">
                        <td className="border-r border-black/50 p-2 text-center">{rowNum}</td>
                        <td className="border-r border-black/50 p-2 font-bold">
                          <div>{item.itemName || item.name || '-'}</div>
                        </td>
                        <td className="border-r border-black/50 p-2 text-center">{item.amount || 0}</td>
                        <td className="border-r border-black/50 p-2 text-center">{item.measurement ? t(item.measurement) : '-'}</td>
                        <td className="border-r border-black/50 p-2 text-right font-mono">{Number(item.singlePrice || 0).toFixed(2)}</td>
                        <td className="p-2 text-right font-mono font-bold">{itemTot.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                  {marketItems.length === 0 && (
                    <tr><td colSpan={6} className="p-6 text-center italic text-gray-500">{t('noMarketData')}</td></tr>
                  )}
                  {isLastMarketChunk && marketItems.length > 0 && (
                    <tr className="bg-gray-200 font-bold border-t-2 border-black">
                      <td colSpan={5} className="p-2 text-right uppercase">{t('total')}</td>
                      <td className="p-2 text-right font-mono">{marketTotal.toLocaleString()} {t('birr')}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {isLastMarketChunk && canFitOtherOnLastMarketPage && (
              <div className="mt-6">
                <h3 className="text-sm font-bold uppercase underline mb-2 text-black">
                  {t('otherDailyCosts')}
                </h3>
                <table className="w-full text-xs md:text-sm text-black border border-black mb-6">
                  <thead className="bg-gray-200 font-bold uppercase">
                    <tr>
                      <th className="border border-black p-2 text-center w-12">{t('sno')}</th>
                      <th className="border border-black p-2 text-left">{t('description')}</th>
                      <th className="border border-black p-2 text-right">{t('amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {otherCosts.map((item: any, idx) => {
                      const name = item.category === 'Wage'
                        ? (item.workerName ? (item.workerPosition ? `${item.workerName} (${item.workerPosition})` : item.workerName) : (item.itemName || t('wage')))
                        : (item.reason || item.description || item.itemName || t('other'));
                      return (
                        <tr key={item.id || idx} className="border-b border-black/50">
                          <td className="border-r border-black/50 p-2 text-center">{idx + 1}</td>
                          <td className="border-r border-black/50 p-2 font-bold">{name}</td>
                          <td className="p-2 text-right font-mono font-bold">{Number(item.amount || 0).toLocaleString()}</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-gray-200 font-bold border-t-2 border-black">
                      <td colSpan={2} className="p-2 text-right uppercase">{t('total')}</td>
                      <td className="p-2 text-right font-mono">{otherTotal.toLocaleString()} {t('birr')}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {isLastMarketChunk && (otherCosts.length === 0 || canFitOtherOnLastMarketPage) && (
              <div className="mt-6 border-2 border-black bg-gray-100 p-4 rounded text-black">
                <div className="flex justify-between items-center text-base md:text-lg font-bold">
                  <span className="uppercase">{t('dayGrandTotal')}</span>
                  <span className="font-mono bg-black text-white px-4 py-1.5 rounded">
                    {grandTotal.toLocaleString()} {t('birr')}
                  </span>
                </div>
              </div>
            )}
          </div>
        )
      });
    });

    if (otherCosts.length > 0 && !canFitOtherOnLastMarketPage) {
      otherChunks.forEach((chunk, chunkIdx) => {
        const isLastOtherChunk = chunkIdx === otherChunks.length - 1;
        const startIdx = chunkIdx * 12;

        sectionsToRender.push({
          id: `other-chunk-${chunkIdx}`,
          render: () => (
            <div>
              <div className="flex justify-between items-center border-b-2 border-black pb-3 mb-6">
                <div>
                  <h2 className="text-xl font-bold uppercase tracking-wide text-black">
                    {t('marketHistory')}
                  </h2>
                  <p className="text-xs font-semibold text-gray-700 mt-0.5">
                    {formatEthiopianDate(selectedDate, language)} ({selectedDate})
                  </p>
                </div>
                <div className="text-right text-xs text-gray-700 font-mono">
                  <div>{filterYear} {t('fiscalYear')}</div>
                </div>
              </div>

              <div className="mb-6">
                <h3 className="text-sm font-bold uppercase underline mb-2 text-black">
                  {t('otherDailyCosts')} {otherChunks.length > 1 ? `(${chunkIdx + 1}/${otherChunks.length})` : ''}
                </h3>
                <table className="w-full text-xs md:text-sm text-black border border-black">
                  <thead className="bg-gray-200 font-bold uppercase">
                    <tr>
                      <th className="border border-black p-2 text-center w-12">{t('sno')}</th>
                      <th className="border border-black p-2 text-left">{t('description')}</th>
                      <th className="border border-black p-2 text-right">{t('amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chunk.map((item: any, idx) => {
                      const rowNum = startIdx + idx + 1;
                      const name = item.category === 'Wage'
                        ? (item.workerName ? (item.workerPosition ? `${item.workerName} (${item.workerPosition})` : item.workerName) : (item.itemName || t('wage')))
                        : (item.reason || item.description || item.itemName || t('other'));
                      return (
                        <tr key={item.id || idx} className="border-b border-black/50">
                          <td className="border-r border-black/50 p-2 text-center">{rowNum}</td>
                          <td className="border-r border-black/50 p-2 font-bold">{name}</td>
                          <td className="p-2 text-right font-mono font-bold">{Number(item.amount || 0).toLocaleString()}</td>
                        </tr>
                      );
                    })}
                    {isLastOtherChunk && (
                      <tr className="bg-gray-200 font-bold border-t-2 border-black">
                        <td colSpan={2} className="p-2 text-right uppercase">{t('total')}</td>
                        <td className="p-2 text-right font-mono">{otherTotal.toLocaleString()} {t('birr')}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {isLastOtherChunk && (
                <div className="mt-6 border-2 border-black bg-gray-100 p-4 rounded text-black">
                  <div className="flex justify-between items-center text-base md:text-lg font-bold">
                    <span className="uppercase">{t('dayGrandTotal')}</span>
                    <span className="font-mono bg-black text-white px-4 py-1.5 rounded">
                      {grandTotal.toLocaleString()} {t('birr')}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )
        });
      });
    }

    const totalSections = sectionsToRender.length;

    return (
      <div
        id={isPrintTarget ? "printable-audit-report" : undefined}
        className="print-modal-content text-black relative w-fit min-w-full flex flex-col items-center p-8 print:p-0 print:m-0 print:block print:w-full bg-transparent shadow-none mx-auto"
      >
        {sectionsToRender.map((sec, idx) => {
          const currentPage = idx + 1;
          return (
            <React.Fragment key={sec.id}>
              {idx > 0 && isPrintTarget && <PageBreak />}
              <div
                className={`${
                  isPrintTarget ? "audit-section" : "print:hidden"
                } p-[20mm] bg-white w-[210mm] min-h-[297mm] print:w-full print:h-auto print:min-h-0 print:shadow-none shadow-2xl flex flex-col justify-between relative print:bg-white text-black mx-auto mb-8 last:mb-0 print:mb-0`}
              >
                <div className="flex-grow pt-6">
                  {sec.render()}
                </div>
                <div className="border-t border-black/20 pt-2 flex justify-between text-[10px] text-slate-700 font-sans mt-4 shrink-0">
                  <span>
                    {t('generatedOn')} {formatEthiopianDate(getCurrentEthiopianDate(), language)}, {new Date().toLocaleTimeString()}
                  </span>
                  <span>
                    {language === 'am' ? `ገጽ ${currentPage} ከ ${totalSections}` : `Page ${currentPage} of ${totalSections}`}
                  </span>
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  if (availableDates.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-gray-400 h-full">
        <AlertTriangle size={48} className="text-gold-500 mb-4 opacity-80 animate-pulse" />
        <h3 className="text-xl font-bold text-gray-200 mb-2">{t('marketHistory')}</h3>
        <p className="text-sm text-gray-400 max-w-md">{t('noMarketHistoryData')}</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-stone-950 relative overflow-hidden">
      {/* Top Date Selection Bar */}
      <div className="p-4 md:p-6 bg-military-900 border-b border-military-700 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-gold-500 font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 mr-2">
            <Calendar size={16} /> {t('selectDate')}:
          </span>
          <div className="flex flex-wrap items-center gap-2 max-h-24 overflow-y-auto pr-2 custom-scrollbar">
            {availableDates.map(d => (
              <button
                key={d}
                onClick={() => setSelectedDate(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  selectedDate === d
                    ? 'bg-gold-500 text-black shadow-lg shadow-gold-500/20'
                    : 'bg-military-800 text-gray-300 hover:bg-white/10 hover:text-white border border-gray-700'
                }`}
              >
                {formatEthiopianDate(d, language)} ({d})
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={() => setShowPrintModal(true)}
          className="bg-gold-500 hover:bg-gold-600 text-black font-bold px-4 py-2 rounded-lg flex items-center gap-2 transition shadow-lg text-xs md:text-sm shrink-0"
        >
          <Printer size={16} /> {t('printReport')}
        </button>
      </div>

      {/* Print Modal Portal */}
      {showPrintModal && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/90 flex flex-col items-center print-preview-modal animate-in zoom-in-95 duration-200 arms-modal-backdrop">
          <div className="w-full bg-military-900 border-b border-gold-500 p-4 flex flex-col sm:flex-row justify-between items-center no-print shrink-0 gap-3">
            <h2 className="text-gold-500 font-bold text-lg sm:text-xl flex items-center gap-2">
              <Printer size={20} className="sm:w-[24px] sm:h-[24px]" /> {t('printPreview')} - {selectedDate}
            </h2>
            <div className="flex items-center gap-3 justify-end w-full sm:w-auto">
              <button
                onClick={() => setShowPrintModal(false)}
                className="px-4 py-2 text-xs md:text-sm text-gray-300 hover:text-white font-semibold rounded-lg border border-gray-600 hover:bg-white/10 transition"
              >
                {t('closePreview')}
              </button>
              <button
                onClick={handlePrint}
                className="px-5 py-2 bg-gold-500 hover:bg-gold-600 text-black font-bold rounded-lg shadow-lg transition flex items-center gap-2 text-xs md:text-sm"
              >
                <Printer size={16} /> {t('printNow')}
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 w-full overflow-auto bg-gray-800 print-hide-scroll">
            <PrintableContent isPrintTarget={true} />
          </div>
        </div>,
        document.body
      )}

      {/* Printable Report Preview Canvas */}
      <div className="flex-1 overflow-auto bg-[url('https://www.transparenttextures.com/patterns/dark-leather.png')] bg-fixed relative no-print">
        <div className="min-w-fit p-4 md:p-8 flex justify-center pb-20 opacity-80 hover:opacity-100 transition duration-500">
          <div className="relative group cursor-pointer" onClick={() => setShowPrintModal(true)}>
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition z-10 rounded-sm">
              <div className="bg-gold-500 text-black px-6 py-3 rounded-full font-bold flex items-center gap-2 shadow-2xl transform scale-110">
                <Eye size={20} /> {t('clickPreview')}
              </div>
            </div>
            <div className="pointer-events-none">
              <PrintableContent isPrintTarget={false} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- MAIN PAGE COMPONENT ---
const Audit: React.FC = () => {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<'automated' | 'manual' | 'marketHistory' | 'calc'>('automated');
  const [data, setData] = useState<AppData | null>(null);
  const { t } = useLanguage();

  // Read deep link 'tab' query parameter (e.g. #/audit?tab=manual)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    const validTabs: Array<'automated' | 'manual' | 'marketHistory' | 'calc'> = ['automated', 'manual', 'marketHistory', 'calc'];
    if (tabParam && validTabs.includes(tabParam as any)) {
      setActiveTab(tabParam as any);
    }
  }, [location.search]);

  useEffect(() => {
    const refreshAuditDB = () => setData(getDB());
    refreshAuditDB();
    window.addEventListener('arms_readonly_update', refreshAuditDB);
    window.addEventListener('arms_data_refreshed', refreshAuditDB);
    window.addEventListener('storage', refreshAuditDB);
    window.addEventListener('focus', refreshAuditDB);
    return () => {
      window.removeEventListener('arms_readonly_update', refreshAuditDB);
      window.removeEventListener('arms_data_refreshed', refreshAuditDB);
      window.removeEventListener('storage', refreshAuditDB);
      window.removeEventListener('focus', refreshAuditDB);
    };
  }, [activeTab]); 

  if (!data) return <div className="p-8 text-center text-gold-500 animate-pulse">{t('initializing')}</div>;

  const TABS = [
    { id: 'automated', label: t('automatedAudit'), icon: FileText },
    { id: 'manual', label: t('manualAudit'), icon: Edit },
    { id: 'marketHistory', label: t('marketHistory'), icon: History },
    { id: 'calc', label: t('calculators'), icon: Calculator },
  ];

  return (
    <div className="h-full flex flex-col">
      <div className="flex-col px-6 md:px-12 pt-6 border-b border-military-700 mb-4 pb-4 no-print">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-6">
              <div>
                  <h2 className="text-3xl text-gold-500 font-bold font-serif tracking-wide">{t('auditCenter')}</h2>
                  <p className="text-gray-400 text-sm mt-1">{t('auditSubtitle')}</p>
              </div>
          </div>
          <div className="md:hidden relative z-50">
              <label className="text-xs text-gray-400 font-bold uppercase mb-2 block">{t('selectSection')}</label>
              <CustomSelect 
                value={activeTab}
                onChange={(val) => setActiveTab(val as any)}
                options={TABS.map(t => ({ value: t.id, label: t.label }))}
              />
          </div>
          <div className="hidden md:flex space-x-2 overflow-x-auto scrollbar-hide">
            {TABS.map((tab) => (
              <button 
                key={tab.id} 
                onClick={() => setActiveTab(tab.id as any)} 
                className={`flex items-center gap-2 px-4 py-3 rounded-t-xl font-bold uppercase text-sm tracking-wider transition-all duration-300 
                ${activeTab === tab.id 
                    ? 'bg-gold-500 text-black shadow-[0_-5px_15px_rgba(212,175,55,0.2)]' 
                    : 'bg-military-800/50 text-gray-400 hover:text-white hover:bg-military-800'
                }`}
                title={tab.label}
              >
                <tab.icon size={18} />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
      </div>
      <div className="flex-1 overflow-hidden relative">
          {activeTab === 'automated' && <AutomatedAudit data={data} />}
          {activeTab === 'manual' && <ManualAudit />}
          {activeTab === 'marketHistory' && <MarketHistoryAudit data={data} />}
          {activeTab === 'calc' && <Calculation />}
      </div>
    </div>
  );
};

export default Audit;
