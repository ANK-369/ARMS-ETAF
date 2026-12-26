
import React, { useState, useEffect, useMemo } from 'react';
import { getDB, deleteItem, updateItem, updateItems, mergeSplitCreditIntoSibling, restoreMergedCreditSplit, MergeSplitCreditResult, formatExpenseBuyer, isManpowerInMonth, validateManpowerDateRange, normalizeEthiopianDateString, analyzeManpowerIssues, getEthiopianYearMonth } from '../services/db';
import { isCreditEater, isCreditCancelled, hasCreditPortion, getCreditPeriod, isOnCredit, findMergeablePaidSiblings, canStartCredit, getDailyRate, getCreditDays, getCreditAmount, DailyRateResult } from '../services/creditEaters';
import { buildRecordSearchText, matchesSearchTerms, normalizeSearchText, parseSearchInput } from '../services/searchText';
import { AppData, Command, COMMITTEE_ROLES, Manpower, ManpowerType, MEASUREMENT_OPTIONS } from '../types';
import { 
    Trash2, Edit, Save, X, Search, CheckCircle, Users, TrendingUp, Gift, 
    ArrowRightLeft, ShoppingCart, RotateCcw, Package, ShoppingBag, Book, 
    Database, Filter, ChevronRight, ChevronDown, ChevronUp, PanelLeftClose, PanelLeftOpen, Archive, Code,
    FileText, AlertTriangle, Info, ShieldAlert, Check, Plus
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import CustomSelect from '../components/CustomSelect';
import GroupedRankSelect, { formatRankDisplay } from '../components/GroupedRankSelect';
import EthiopianDatePicker from '../components/EthiopianDatePicker';
import ManpowerBulkEditSheet, { BulkApplyPayload, BulkStartCreditApplyPayload, formatSignedBirrDiff } from '../components/ManpowerBulkEditSheet';
import { StartCreditSection, ContinueCreditPayload, validateContinueCreditDates } from '../components/ContinueOnCreditDialog';
import { useLanguage } from '../contexts/LanguageContext';
import { useDate } from '../contexts/DateContext';
import { ETHIOPIAN_MONTHS, ETHIOPIAN_MONTHS_AMHARIC, addDaysToEthiopianDate, formatEthiopianDate, getCurrentEthiopianDate } from '../services/ethiopianDate';

const DataEditor: React.FC = () => {
  const [data, setData] = useState<AppData | null>(null);
  const [activeCollection, setActiveCollection] = useState<keyof AppData>('manpower');
  const [query, setQuery] = useState('');
  const [searchChips, setSearchChips] = useState<string[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState<boolean>(() => localStorage.getItem('arms_readonly_mode') === 'true');
  const [isBulkSheetOpen, setIsBulkSheetOpen] = useState(false);
  const [bulkUndoState, setBulkUndoState] = useState<{
    count: number;
    staleExcluded: number;
    entries: { id: string; appliedFields: Record<string, any>; restoreFields: Partial<Manpower> }[];
  } | null>(null);
  const [bulkNotice, setBulkNotice] = useState('');
  const [continueCreditUndoState, setContinueCreditUndoState] = useState<{
    id: string;
    name: string;
    appliedStart: string;
    appliedEnd: string;
    prevStart?: string;
    prevEnd?: string;
    messageKey: 'de_continueCreditSuccessToast' | 'de_creditDatesUpdatedToast';
  } | null>(null);
  const [bulkCreditStartUndoState, setBulkCreditStartUndoState] = useState<{
    entries: { id: string; creditStartDate: string; creditEndDate: string }[];
    count: number;
  } | null>(null);
  const [mergeDialogState, setMergeDialogState] = useState<{
    creditRecord: Manpower;
    candidates: Manpower[];
    selectedSiblingId: string;
  } | null>(null);
  const [mergeUndoState, setMergeUndoState] = useState<(MergeSplitCreditResult & { name: string }) | null>(null);
  const [msg, setMsg] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  
  const { t, language } = useLanguage();
  const { month: selectedMonth, year: selectedYear } = useDate();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [editError, setEditError] = useState('');
  const [showManpowerDiagnostics, setShowManpowerDiagnostics] = useState(true);
  const [complexEditField, setComplexEditField] = useState<{key: string, value: string} | null>(null);

  const [manpowerCreditFilter, setManpowerCreditFilter] = useState<'ALL' | 'CREDIT' | 'CANCELLED'>('ALL');
  const [showAllCreditMonths, setShowAllCreditMonths] = useState(false);

  const [paymentModal, setPaymentModal] = useState<{
      member: Manpower;
      days: number;
      rateKnown: boolean;
      amountInput: string;
      error: string;
      isCreditPortion: boolean;
      creditEnd: string;
      extendEndDate: boolean;
  } | null>(null);

  const [cancelCreditModal, setCancelCreditModal] = useState<{
      member: Manpower;
      note: string;
  } | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
      isOpen: boolean;
      title: string;
      message: React.ReactNode;
      onConfirm: () => void;
      isDanger: boolean;
      type?: 'confirm' | 'alert';
      confirmText?: string;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, isDanger: false });

  const refreshData = () => {
    setData(getDB());
  };

  useEffect(() => {
    refreshData();
    if (window.innerWidth < 768) setIsSidebarOpen(false);
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    const handleDataRefreshed = () => refreshData();
    const handleReadOnlyUpdate = () => setIsReadOnly(localStorage.getItem('arms_readonly_mode') === 'true');
    window.addEventListener('arms_data_refreshed', handleDataRefreshed);
    window.addEventListener('arms_readonly_update', handleReadOnlyUpdate);
    return () => {
      window.removeEventListener('arms_data_refreshed', handleDataRefreshed);
      window.removeEventListener('arms_readonly_update', handleReadOnlyUpdate);
    };
  }, []);

  useEffect(() => {
    if (!data) return;
    if (manpowerCreditFilter === 'CANCELLED') {
      const hasCancelledInMonth = (data.manpower || []).some(
        (m) => isManpowerInMonth(m, selectedYear, selectedMonth) && isCreditCancelled(m)
      );
      if (!hasCancelledInMonth) {
        setManpowerCreditFilter('ALL');
      }
    }
  }, [data, selectedYear, selectedMonth, manpowerCreditFilter]);

  useEffect(() => {
    setSearchChips([]);
    setQuery('');
    setIsBulkSheetOpen(false);
    setBulkUndoState(null);
    setBulkCreditStartUndoState(null);
    setMergeDialogState(null);
    setBulkNotice('');
  }, [activeCollection]);

  const searchTextMap = useMemo(() => {
    const map = new Map<any, string>();
    if (!data) return map;
    const records = (data[activeCollection] as any[]) || [];
    const manpowerById = activeCollection === 'refunds'
      ? new Map<string, Manpower>((data.manpower || []).map((m): [string, Manpower] => [m.id, m]))
      : undefined;
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      map.set(rec, buildRecordSearchText(rec, activeCollection, manpowerById ? { manpowerById } : undefined));
    }
    return map;
  }, [data, activeCollection]);

  if (!data) return <div className="flex h-full items-center justify-center text-gold-500 animate-pulse">{t('loadingDatabase')}</div>;

  const COLLECTIONS = [
    { key: 'manpower', label: t('db_manpower'), icon: Users, category: t('cat_HR') },
    { key: 'incomeItems', label: t('db_incomeItems'), icon: TrendingUp, category: t('cat_Finance') },
    { key: 'subsidies', label: t('db_subsidies'), icon: Gift, category: t('cat_Finance') },
    { key: 'transfers', label: t('db_transfers'), icon: ArrowRightLeft, category: t('cat_Finance') },
    { key: 'expenses', label: t('db_expenses'), icon: ShoppingCart, category: t('cat_Finance') },
    { key: 'refunds', label: t('db_refunds'), icon: RotateCcw, category: t('cat_Finance') },
    { key: 'storeItems', label: t('db_storeItems'), icon: Package, category: t('cat_Logistics') },
    { key: 'storeOrders', label: t('db_storeOrders'), icon: ShoppingBag, category: t('cat_Logistics') },
    { key: 'foodProgramArchive', label: t('db_foodProgramArchive'), icon: Archive, category: t('cat_Logistics') },
    { key: 'committeeMembers', label: t('db_committeeMembers'), icon: Users, category: t('cat_HR') },
    { key: 'notes', label: t('db_notes'), icon: Book, category: t('cat_System') },
  ];

  const groupedCollections = COLLECTIONS.reduce((acc, curr) => {
      if (!acc[curr.category]) acc[curr.category] = [];
      acc[curr.category].push(curr);
      return acc;
  }, {} as Record<string, typeof COLLECTIONS>);

  const handleEdit = (item: any) => {
    setEditingId(item.id);
    setEditError('');
    const cloned = JSON.parse(JSON.stringify(item));
    if (activeCollection === 'refunds') {
      if (!('returnDate' in cloned)) cloned.returnDate = '';
    }
    setEditForm(cloned);
  };

  const handleSave = () => {
    if (editingId) {
      const sanitizedForm = { ...editForm };
      Object.keys(sanitizedForm).forEach((key) => {
        const isNumericField = NUMERIC_FIELDS.includes(key) || typeof (data[activeCollection] as any[])?.find((item: any) => item.id === editingId)?.[key] === 'number';
        if (isNumericField) {
          const val = sanitizedForm[key];
          sanitizedForm[key] = (val === '' || val === null || val === undefined || isNaN(Number(val))) ? 0 : Number(val);
        }
      });
      if (activeCollection === 'manpower') {
        const err = validateManpowerDateRange(sanitizedForm.startDate, sanitizedForm.endDate);
        if (err === 'cross_month') {
          setEditError(t('manpowerSameMonthError'));
          return;
        }
        if (err === 'end_before_start') {
          setEditError(t('manpowerEndBeforeStartError'));
          return;
        }
        if (err === 'invalid') {
          setEditError(t('manpowerInvalidDateError'));
          return;
        }
        sanitizedForm.startDate = normalizeEthiopianDateString(sanitizedForm.startDate) || sanitizedForm.startDate;
        sanitizedForm.endDate = normalizeEthiopianDateString(sanitizedForm.endDate) || sanitizedForm.endDate;
        // Preserve credit/cancellation/internal fields on unrelated saves
        delete sanitizedForm.creditStartDate;
        delete sanitizedForm.creditEndDate;
        delete sanitizedForm.creditCancelledAt;
        delete sanitizedForm.creditCancelNote;
        delete sanitizedForm.savedAsNew;
      }
      if (activeCollection === 'refunds') {
        if (!sanitizedForm.manpowerId || String(sanitizedForm.manpowerId).trim() === '') {
          delete sanitizedForm.manpowerId;
        }
      }
      setEditError('');
      updateItem(activeCollection, editingId, sanitizedForm);
      setEditingId(null);
      setEditForm({});
      refreshData();
      setMsg(t('recordUpdated'));
      setTimeout(() => setMsg(''), 3000);
    }
  };

  const requestDelete = (id: string) => {
      setConfirmDialog({
          isOpen: true,
          title: t('confirmDeleteTitle'),
          message: t('confirmDeleteRecord'),
          isDanger: true,
          onConfirm: () => handleDelete(id)
      });
  };

  const handleDelete = (id: string) => {
      deleteItem(activeCollection, id);
      setConfirmDialog(prev => ({ ...prev, isOpen: false }));
      setTimeout(() => {
          refreshData();
          setMsg(t('recordDeleted'));
          setTimeout(() => setMsg(''), 3000);
      }, 50);
  };

  const handleInputChange = (key: string, value: any, isNumeric: boolean) => {
      // Store raw input as-is while typing so numeric inputs can be emptied without snapping back to 0 immediately
      setEditForm((prev: any) => {
        const next = { ...prev, [key]: value };
        if (activeCollection === 'manpower' && (key === 'startDate' || key === 'endDate')) {
          const err = validateManpowerDateRange(next.startDate, next.endDate);
          if (err === 'cross_month') setEditError(t('manpowerSameMonthError'));
          else if (err === 'end_before_start') setEditError(t('manpowerEndBeforeStartError'));
          else if (err === 'invalid') setEditError(t('manpowerInvalidDateError'));
          else setEditError('');
        }
        return next;
      });
  };

  const openComplexEditor = (key: string) => {
      const val = editForm[key];
      setComplexEditField({ 
          key, 
          value: JSON.stringify(val, null, 2) 
      });
  };

  const saveComplexEditor = () => {
      if (!complexEditField) return;
      try {
          const parsed = JSON.parse(complexEditField.value);
          setEditForm((prev: any) => ({ ...prev, [complexEditField.key]: parsed }));
          setComplexEditField(null);
      } catch (e) {
          setConfirmDialog({
              isOpen: true,
              title: t('jsonError'),
              message: t('invalidJson'),
              onConfirm: () => setConfirmDialog(prev => ({...prev, isOpen: false})),
              isDanger: true,
              type: 'alert',
              confirmText: 'OK'
          });
      }
  };

  const isComplex = (val: any) => typeof val === 'object' && val !== null;

  // Translation helpers for labels and values
  const getFieldLabel = (key: string, collection: string): string => {
      switch (key) {
          case 'firstName': return t('firstName');
          case 'lastName': return t('lastName');
          case 'rank': return t('rank');
          case 'command': return t('command');
          case 'type': 
              if (collection === 'subsidies') return t('subsidyType');
              return t('type');
          case 'startDate': return t('startDate');
          case 'endDate': return t('endDate');
          case 'stopDate': return t('refundDate') || t('stopDate');
          case 'returnDate': return t('returnDateLabel');
          case 'manpowerId': return t('manpowerIdLabel');
          case 'originalEndDate': return t('originalEndDateLabel');
          case 'archivedDate': return t('date');
          case 'description': return t('description');
          case 'amount':
              if (collection === 'refunds') return t('refundAmount');
              if (collection === 'transfers') return t('amountTransferred');
              return t('amount');
          case 'name':
              if (collection === 'foodProgramArchive') return t('name');
              return t('itemName');
          case 'itemName': return t('itemName');
          case 'measurement': return t('measurement');
          case 'singlePrice': return t('singlePrice');
          case 'date': return t('date');
          case 'source': return t('source');
          case 'dateFrom': return t('monthFrom');
          case 'dateTo': return t('monthTo');
          case 'category': return t('category');
          case 'workerName': return t('workerName');
          case 'workerPosition': return t('positionJob');
          case 'reason': return t('reasonTitle');
          case 'buyerName': return t('buyer');
          case 'status': return t('status');
          case 'quantity': return t('quantity');
          case 'unitPrice': return t('unitPrice');
          case 'totalPrice': return t('totalPrice');
          case 'title': return t('subject');
          case 'content': return t('details');
          case 'program': return t('program');
          case 'fullName': return t('fullName');
          case 'role': return t('role');
          case 'department': return t('departmentLabel');
          case 'termType': return t('termTypeLabel');
          case 'termMonths': return t('termMonthsFieldLabel');
          case 'expired': return t('expiredStatusLabel');
          case 'buyers': return t('whoWentToBuyLabel');
          default: {
              const translated = t(key);
              return translated !== key ? translated : key;
          }
      }
  };

  const getFieldValue = (key: string, val: any, item: any, collection: string): string => {
      if (val === null || val === undefined) return '';
      if (key === 'buyers' && Array.isArray(val)) return val.map(formatExpenseBuyer).filter(Boolean).join(', ');
      if (typeof val === 'object') return `[${t('complexData')}]`;

      const strVal = String(val);

      if (key === 'command') {
          return t(strVal);
      }

      if (key === 'rank') {
          return formatRankDisplay(strVal, item?.command, t);
      }

      if (key === 'type') {
          if (collection === 'manpower') {
              return t(strVal);
          }
          if (collection === 'subsidies') {
              if (strVal === 'Financial') return t('subsidyFinancial');
              if (strVal === 'Food') return t('subsidyFood');
              return t(strVal);
          }
      }

      if (key === 'category') {
          if (collection === 'expenses') {
              if (strVal === 'Market') return t('market');
              if (strVal === 'Wage') return t('wage');
              if (strVal === 'Other') return t('operationalExpense') || t('other');
          }
          if (collection === 'storeItems') {
              if (strVal === 'inventory') return t('itemList');
              if (strVal === 'transfer') return t('transfers');
          }
          if (collection === 'notes') {
              if (strVal === 'Incident') return t('Incident');
              if (strVal === 'Plan') return t('Plan');
              if (strVal === 'General') return t('General');
          }
      }

      if (key === 'status') {
          if (collection === 'storeOrders') {
              if (strVal === 'Pending') return t('pending');
              if (strVal === 'Completed') return t('completed');
          }
      }

      if (key === 'measurement') {
          if (strVal.toLowerCase() === 'birr') return t('birr');
          const translated = t(strVal);
          if (translated !== strVal) return translated;
          return t(strVal.toLowerCase());
      }

      if (key === 'dateFrom' || key === 'dateTo') {
          if (collection === 'transfers') {
              const idx = ETHIOPIAN_MONTHS.indexOf(strVal);
              if (idx !== -1 && language === 'am') {
                  return ETHIOPIAN_MONTHS_AMHARIC[idx];
              }
              return strVal;
          }
      }

      if (key === 'termType') {
          if (strVal === 'permanent') return t('permanentTerm');
          if (strVal === 'months') return t('monthsTermOption');
      }

      if (key === 'expired') {
          return val ? t('expiredBadge') : t('activeLabel');
      }

      return strVal;
  };

  // Filter Helper
  const isRecordInMonth = (item: any) => {
      const targetPrefix = `${selectedYear}-${selectedMonth}`;
      
      if (activeCollection === 'committeeMembers') return true;

      // MANPOWER: Single-month ownership
      if (activeCollection === 'manpower') {
          return isManpowerInMonth(item, selectedYear, selectedMonth);
      }

      // TRANSFERS (Financial): Check Month Name Match
      if (activeCollection === 'transfers') {
          const mIndex = parseInt(selectedMonth) - 1;
          const mName = ETHIOPIAN_MONTHS[mIndex];
          return item.dateTo === mName;
      }

      // Standard Date Fields (ISO-like YYYY-MM-DD)
      if (item.date && typeof item.date === 'string') return item.date.startsWith(targetPrefix);
      if (item.stopDate && typeof item.stopDate === 'string') return item.stopDate.startsWith(targetPrefix);
      if (item.archivedDate && typeof item.archivedDate === 'string') return item.archivedDate.startsWith(targetPrefix);
      
      return false;
  };

  const todayEth = getCurrentEthiopianDate();
  const rateCache = new Map<string, DailyRateResult>();
  const getRateForYM = (y: string, m: string): DailyRateResult => {
    const key = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    const cached = rateCache.get(key);
    if (cached) return cached;
    const res = getDailyRate(data, y, m);
    rateCache.set(key, res);
    return res;
  };
  const getRateForMember = (member: Manpower): DailyRateResult => {
    if (manpowerCreditFilter === 'CREDIT' && showAllCreditMonths) {
      const ym = getEthiopianYearMonth(member.startDate) || getEthiopianYearMonth(member.endDate);
      if (ym) {
        const [my, mm] = ym.split('-');
        return getRateForYM(my, mm);
      }
    }
    return getRateForYM(selectedYear, selectedMonth);
  };
  const formatRateDisplay = (rate: number): string =>
    rate.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const items = ((data[activeCollection] as any[]) || []).filter(isRecordInMonth);

  const hasCancelledManpowerInMonth = activeCollection === 'manpower'
    ? items.some((m: Manpower) => isCreditCancelled(m))
    : false;

  const manpowerBaseList = (() => {
    if (activeCollection !== 'manpower') return items;
    if (manpowerCreditFilter === 'CREDIT') {
      if (showAllCreditMonths) {
        return (data.manpower || [])
          .filter((m) => isOnCredit(m) && !isCreditCancelled(m))
          .sort((a, b) => {
            const da = normalizeEthiopianDateString(a.startDate) || normalizeEthiopianDateString(a.endDate) || '';
            const dbDate = normalizeEthiopianDateString(b.startDate) || normalizeEthiopianDateString(b.endDate) || '';
            return dbDate.localeCompare(da);
          });
      }
      return items.filter((m: Manpower) => isOnCredit(m) && !isCreditCancelled(m));
    }
    if (manpowerCreditFilter === 'CANCELLED') {
      return items.filter((m: Manpower) => isCreditCancelled(m));
    }
    return items;
  })();

  const handleSearchChange = (rawValue: string) => {
    const parsed = parseSearchInput(rawValue);
    if (parsed.committed.length > 0) {
      setSearchChips((prev) => [...prev, ...parsed.committed]);
      setQuery(parsed.active);
    } else {
      setQuery(rawValue);
    }
  };

  const commitActiveSearchTerm = () => {
    const parsed = parseSearchInput(query);
    const toCommit = [...parsed.committed];
    const remaining = parsed.active.trim();
    if (remaining) toCommit.push(remaining);
    if (toCommit.length > 0) {
      setSearchChips((prev) => [...prev, ...toCommit]);
      setQuery('');
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitActiveSearchTerm();
    } else if (e.key === 'Backspace' && query === '' && searchChips.length > 0) {
      e.preventDefault();
      setSearchChips((prev) => prev.slice(0, -1));
    }
  };

  const removeSearchChip = (index: number) => {
    setSearchChips((prev) => prev.filter((_, idx) => idx !== index));
  };

  const clearAllSearch = () => {
    setSearchChips([]);
    setQuery('');
  };

  const activeNormalizedTerms = (() => {
    const parsedLive = parseSearchInput(query);
    const allRawTerms = [...searchChips, ...parsedLive.committed, parsedLive.active];
    const normalized: string[] = [];
    for (let i = 0; i < allRawTerms.length; i++) {
      const nt = normalizeSearchText(allRawTerms[i]);
      if (nt) normalized.push(nt);
    }
    return normalized;
  })();

  const hasActiveSearch = searchChips.length > 0 || query.trim() !== '';

  const filteredItems = activeNormalizedTerms.length === 0
    ? manpowerBaseList
    : manpowerBaseList.filter((item) => {
        const text = searchTextMap.get(item) ?? '';
        return matchesSearchTerms(text, activeNormalizedTerms);
      });

  const canShowBulkEdit = activeCollection === 'manpower' && !isReadOnly && filteredItems.length >= 2;
  const editingSavedMember =
    editingId && activeCollection === 'manpower'
      ? (data.manpower || []).find((m) => String(m.id) === String(editingId)) || null
      : null;

  const normalizeFieldForCompare = (key: string, val: any): any => {
    if (key === 'creditCancelledAt' || key === 'creditCancelNote') {
      return val === undefined || val === null ? '' : String(val);
    }
    if (key === 'amount') {
      if (val === undefined || val === null || val === '') return undefined;
      return Number(val);
    }
    if (key === 'endDate') {
      return val === undefined || val === null ? '' : String(val);
    }
    return val;
  };

  const executeBulkApply = (payload: BulkApplyPayload) => {
    setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
    const freshDb = getDB();
    const freshById = new Map<string, Manpower>((freshDb.manpower || []).map((m): [string, Manpower] => [String(m.id), m]));

    let staleCount = 0;
    const changes: { id: string; fields: Partial<Manpower> }[] = [];
    const undoEntries: { id: string; appliedFields: Record<string, any>; restoreFields: Partial<Manpower> }[] = [];

    for (let i = 0; i < payload.rows.length; i++) {
      const row = payload.rows[i];
      const current = freshById.get(String(row.record.id));
      if (!current) {
        staleCount++;
        continue;
      }

      const snapshotMatch =
        normalizeFieldForCompare('endDate', current.endDate) === normalizeFieldForCompare('endDate', row.snapshot.endDate) &&
        normalizeFieldForCompare('amount', current.amount) === normalizeFieldForCompare('amount', row.snapshot.amount) &&
        normalizeFieldForCompare('creditCancelledAt', current.creditCancelledAt) === normalizeFieldForCompare('creditCancelledAt', row.snapshot.creditCancelledAt) &&
        normalizeFieldForCompare('creditCancelNote', current.creditCancelNote) === normalizeFieldForCompare('creditCancelNote', row.snapshot.creditCancelNote);

      if (!snapshotMatch) {
        staleCount++;
        continue;
      }

      if (Object.keys(row.fieldsToApply).length === 0) continue;

      changes.push({ id: row.record.id, fields: row.fieldsToApply });
      undoEntries.push({
        id: row.record.id,
        appliedFields: { ...row.fieldsToApply },
        restoreFields: { ...row.restoreFields }
      });
    }

    const changedIds = changes.length > 0 ? updateItems<Manpower>('manpower', changes) : [];
    const changedIdSet = new Set(changedIds);
    const appliedUndoEntries = undoEntries.filter((e) => changedIdSet.has(String(e.id)));

    setIsBulkSheetOpen(false);
    refreshData();

    if (appliedUndoEntries.length > 0) {
      setBulkNotice('');
      setBulkUndoState({
        count: appliedUndoEntries.length,
        staleExcluded: staleCount,
        entries: appliedUndoEntries
      });
    } else if (staleCount > 0) {
      setBulkUndoState(null);
      setBulkNotice(t('de_bulkStaleExcludedNote').replace('{k}', String(staleCount)));
    }
  };

  const handleBulkRequestApply = (payload: BulkApplyPayload) => {
    const m = payload.rows.length;
    const formatMoney = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const summaryText = t('de_bulkTotalSummary')
      .replace('{old}', formatMoney(payload.oldTotal))
      .replace('{new}', formatMoney(payload.newTotal))
      .replace('{diff}', formatSignedBirrDiff(payload.diff));

    setConfirmDialog({
      isOpen: true,
      title: t('de_bulkConfirmTitle'),
      isDanger: false,
      confirmText: t('confirm'),
      onConfirm: () => executeBulkApply(payload),
      message: (
        <div className="space-y-3">
          <p className="text-sm text-white font-semibold leading-relaxed">
            {t('de_bulkConfirmMessage').replace('{m}', String(m))}
          </p>
          <p className="text-xs sm:text-sm font-mono text-gold-300 bg-black/30 border border-gold-500/30 rounded-lg px-3 py-2 leading-relaxed break-words">
            {summaryText}
          </p>
          {!hasActiveSearch && (
            <div className="flex items-start gap-2 text-xs font-semibold text-amber-200 bg-amber-950/50 border border-amber-500/50 rounded-lg px-3 py-2 leading-relaxed">
              <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <span>{t('de_bulkNoFilterWarning').replace('{n}', String(filteredItems.length))}</span>
            </div>
          )}
        </div>
      )
    });
  };

  const handleBulkUndo = () => {
    if (!bulkUndoState) return;
    const freshDb = getDB();
    const freshById = new Map<string, Manpower>((freshDb.manpower || []).map((m): [string, Manpower] => [String(m.id), m]));

    let skippedCount = 0;
    const restoreChanges: { id: string; fields: Partial<Manpower> }[] = [];

    for (let i = 0; i < bulkUndoState.entries.length; i++) {
      const entry = bulkUndoState.entries[i];
      const current = freshById.get(String(entry.id));
      if (!current) {
        skippedCount++;
        continue;
      }

      const appliedKeys = Object.keys(entry.appliedFields);
      const stillMatches = appliedKeys.every((k) =>
        normalizeFieldForCompare(k, (current as any)[k]) === normalizeFieldForCompare(k, entry.appliedFields[k])
      );

      if (!stillMatches) {
        skippedCount++;
        continue;
      }

      restoreChanges.push({ id: entry.id, fields: entry.restoreFields });
    }

    if (restoreChanges.length > 0) {
      updateItems<Manpower>('manpower', restoreChanges);
      refreshData();
    }

    setBulkUndoState(null);
    if (skippedCount > 0) {
      const skippedMsg = t('de_bulkUndoSkippedNote').replace('{k}', String(skippedCount));
      setBulkNotice(restoreChanges.length > 0 ? `${t('de_bulkUndoneToast')} — ${skippedMsg}` : skippedMsg);
    } else {
      setBulkNotice(t('de_bulkUndoneToast'));
    }
  };

  const openConfirmPaymentModal = (member: Manpower) => {
    const rateInfo = getRateForMember(member);
    const days = getCreditDays(member, todayEth);
    const calculated = rateInfo.rateKnown ? getCreditAmount(member, rateInfo.rate, todayEth) : null;
    const period = getCreditPeriod(member);
    const creditPortion = hasCreditPortion(member) && !isCreditEater(member);
    setPaymentModal({
      member,
      days,
      rateKnown: rateInfo.rateKnown,
      amountInput: calculated !== null && calculated > 0 ? String(calculated) : '',
      error: '',
      isCreditPortion: creditPortion,
      creditEnd: period?.end || '',
      extendEndDate: true
    });
  };

  const submitConfirmPayment = () => {
    if (!paymentModal) return;
    const parsed = Number(paymentModal.amountInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPaymentModal((prev) => prev ? { ...prev, error: t('de_amountMustBePositive') } : null);
      return;
    }
    const freshDb = getDB();
    const saved = (freshDb.manpower || []).find((m) => String(m.id) === String(paymentModal.member.id));
    if (!saved) {
      setPaymentModal(null);
      refreshData();
      return;
    }

    const patch: Partial<Manpower> = {
      creditStartDate: '',
      creditEndDate: '',
      creditCancelledAt: '',
      creditCancelNote: ''
    };

    if (paymentModal.isCreditPortion) {
      const existingPaid = Number.isFinite(Number(saved.amount)) ? Number(saved.amount) : 0;
      patch.amount = existingPaid + parsed;
      if (paymentModal.extendEndDate && paymentModal.creditEnd) {
        const normSavedEnd = normalizeEthiopianDateString(saved.endDate) || '';
        const normCreditEnd = normalizeEthiopianDateString(paymentModal.creditEnd) || paymentModal.creditEnd;
        patch.endDate = normSavedEnd && normSavedEnd > normCreditEnd ? normSavedEnd : normCreditEnd;
      }
    } else {
      patch.amount = parsed;
    }

    updateItem('manpower', saved.id, patch);
    setPaymentModal(null);
    refreshData();
    setMsg(t('recordUpdated'));
    setTimeout(() => setMsg(''), 3000);
  };

  const openCancelCreditModal = (member: Manpower) => {
    setCancelCreditModal({ member, note: member.creditCancelNote || '' });
  };

  const submitCancelCredit = () => {
    if (!cancelCreditModal) return;
    updateItem('manpower', cancelCreditModal.member.id, {
      creditCancelledAt: todayEth,
      creditCancelNote: cancelCreditModal.note.trim()
    } as Partial<Manpower>);
    setCancelCreditModal(null);
    refreshData();
    setMsg(t('recordUpdated'));
    setTimeout(() => setMsg(''), 3000);
  };

  const handleRestoreCancellation = (member: Manpower) => {
    updateItem('manpower', member.id, {
      creditCancelledAt: '',
      creditCancelNote: ''
    } as Partial<Manpower>);
    refreshData();
    setMsg(t('recordUpdated'));
    setTimeout(() => setMsg(''), 3000);
  };

  const handleConfirmContinueCredit = (payload: ContinueCreditPayload) => {
    if (isReadOnly || localStorage.getItem('arms_readonly_mode') === 'true') return;
    const latestDb = getDB();
    const allManpower = latestDb.manpower || [];
    const savedSource = allManpower.find((m) => String(m.id) === String(payload.source.id));
    if (!savedSource) return;

    const editingExisting = hasCreditPortion(savedSource) && Number(savedSource.amount) > 0;
    if (!editingExisting && !canStartCredit(savedSource, todayEth, latestDb.refunds || [], allManpower, isReadOnly)) {
      return;
    }
    if (validateContinueCreditDates(savedSource, payload.startDate, payload.endDate, allManpower, t) !== '') return;

    const normStart = normalizeEthiopianDateString(payload.startDate) || payload.startDate;
    const normEnd = normalizeEthiopianDateString(payload.endDate) || payload.endDate;
    const prevStart = savedSource.creditStartDate;
    const prevEnd = savedSource.creditEndDate;

    updateItem('manpower', savedSource.id, {
      creditStartDate: normStart,
      creditEndDate: normEnd
    } as Partial<Manpower>);

    setBulkUndoState(null);
    setBulkCreditStartUndoState(null);
    setMergeUndoState(null);
    setBulkNotice('');
    const fullName = `${savedSource.firstName || ''} ${savedSource.lastName || ''}`.trim();
    setContinueCreditUndoState({
      id: savedSource.id,
      name: fullName,
      appliedStart: normStart,
      appliedEnd: normEnd,
      prevStart,
      prevEnd,
      messageKey: editingExisting ? 'de_creditDatesUpdatedToast' : 'de_continueCreditSuccessToast'
    });
    refreshData();
  };

  const handleClearCreditDates = (source: Manpower) => {
    if (isReadOnly || localStorage.getItem('arms_readonly_mode') === 'true') return;
    const latestDb = getDB();
    const savedSource = (latestDb.manpower || []).find((m) => String(m.id) === String(source.id));
    if (!savedSource || !hasCreditPortion(savedSource)) return;

    updateItem('manpower', savedSource.id, {
      creditStartDate: '',
      creditEndDate: ''
    } as Partial<Manpower>);
    setContinueCreditUndoState(null);
    refreshData();
    setBulkNotice(t('de_creditDatesClearedToast'));
    setTimeout(() => setBulkNotice(''), 4000);
  };

  const handleContinueCreditUndo = () => {
    if (!continueCreditUndoState) return;
    if (isReadOnly || localStorage.getItem('arms_readonly_mode') === 'true') {
      setContinueCreditUndoState(null);
      return;
    }
    const latestDb = getDB();
    const target = (latestDb.manpower || []).find((m) => String(m.id) === String(continueCreditUndoState.id));
    const matches =
      target &&
      String(target.creditStartDate || '') === String(continueCreditUndoState.appliedStart || '') &&
      String(target.creditEndDate || '') === String(continueCreditUndoState.appliedEnd || '');

    if (matches && target) {
      updateItem('manpower', target.id, {
        creditStartDate: continueCreditUndoState.prevStart || '',
        creditEndDate: continueCreditUndoState.prevEnd || ''
      } as Partial<Manpower>);
      refreshData();
      setContinueCreditUndoState(null);
      setBulkNotice(t('de_bulkUndoneToast'));
      setTimeout(() => setBulkNotice(''), 4000);
    } else {
      setContinueCreditUndoState(null);
      setBulkNotice(t('de_continueCreditUndoBlocked'));
      setTimeout(() => setBulkNotice(''), 5000);
    }
  };

  const handleBulkStartCreditApply = (payload: BulkStartCreditApplyPayload) => {
    if (isReadOnly || localStorage.getItem('arms_readonly_mode') === 'true') return;
    if (!payload.items || payload.items.length === 0) return;

    const freshDb = getDB();
    const allManpower = freshDb.manpower || [];
    const refunds = freshDb.refunds || [];
    const byId = new Map<string, Manpower>(allManpower.map((m): [string, Manpower] => [String(m.id), m]));

    const changes: { id: string; fields: Partial<Manpower> }[] = [];
    const undoEntries: { id: string; creditStartDate: string; creditEndDate: string }[] = [];

    for (let i = 0; i < payload.items.length; i++) {
      const item = payload.items[i];
      const rec = byId.get(String(item.id));
      if (!rec) continue;
      if (!canStartCredit(rec, todayEth, refunds, allManpower, isReadOnly)) continue;
      if (validateContinueCreditDates(rec, item.creditStartDate, item.creditEndDate, allManpower, t) !== '') continue;

      const normStart = normalizeEthiopianDateString(item.creditStartDate) || item.creditStartDate;
      const normEnd = normalizeEthiopianDateString(item.creditEndDate) || item.creditEndDate;
      changes.push({
        id: rec.id,
        fields: { creditStartDate: normStart, creditEndDate: normEnd }
      });
      undoEntries.push({
        id: rec.id,
        creditStartDate: normStart,
        creditEndDate: normEnd
      });
    }

    if (changes.length === 0) {
      setIsBulkSheetOpen(false);
      return;
    }

    updateItems<Manpower>('manpower', changes);
    setIsBulkSheetOpen(false);
    setBulkUndoState(null);
    setContinueCreditUndoState(null);
    setMergeUndoState(null);
    setBulkNotice('');
    setBulkCreditStartUndoState({ entries: undoEntries, count: undoEntries.length });
    refreshData();
  };

  const handleBulkStartCreditUndo = () => {
    if (!bulkCreditStartUndoState) return;
    if (isReadOnly || localStorage.getItem('arms_readonly_mode') === 'true') {
      setBulkCreditStartUndoState(null);
      return;
    }
    const freshDb = getDB();
    const byId = new Map<string, Manpower>((freshDb.manpower || []).map((m): [string, Manpower] => [String(m.id), m]));
    const restoreChanges: { id: string; fields: Partial<Manpower> }[] = [];
    let skippedCount = 0;

    for (let i = 0; i < bulkCreditStartUndoState.entries.length; i++) {
      const entry = bulkCreditStartUndoState.entries[i];
      const current = byId.get(String(entry.id));
      if (
        !current ||
        String(current.creditStartDate || '') !== String(entry.creditStartDate || '') ||
        String(current.creditEndDate || '') !== String(entry.creditEndDate || '')
      ) {
        skippedCount++;
        continue;
      }
      restoreChanges.push({
        id: entry.id,
        fields: { creditStartDate: '', creditEndDate: '' }
      });
    }

    if (restoreChanges.length > 0) {
      updateItems<Manpower>('manpower', restoreChanges);
      refreshData();
    }

    setBulkCreditStartUndoState(null);
    if (skippedCount > 0) {
      const skippedText = t('de_bulkCreditStartUndoSkipped').replace('{k}', String(skippedCount));
      setBulkNotice(restoreChanges.length > 0 ? `${t('de_bulkUndoneToast')} — ${skippedText}` : skippedText);
    } else {
      setBulkNotice(t('de_bulkUndoneToast'));
    }
    setTimeout(() => setBulkNotice(''), 5000);
  };

  const openMergeCreditDialog = (creditRecord: Manpower) => {
    if (isReadOnly) return;
    const candidates = findMergeablePaidSiblings(creditRecord, data.manpower || []);
    if (candidates.length === 0) return;
    setMergeDialogState({
      creditRecord,
      candidates,
      selectedSiblingId: candidates[0].id
    });
  };

  const handleConfirmMergeCredit = () => {
    if (!mergeDialogState) return;
    const { creditRecord, selectedSiblingId } = mergeDialogState;
    const result = mergeSplitCreditIntoSibling(creditRecord.id, selectedSiblingId);
    setMergeDialogState(null);

    if (!result) {
      refreshData();
      setBulkNotice(t('de_mergeCreditBlockedToast'));
      setTimeout(() => setBulkNotice(''), 5000);
      return;
    }

    const fullName = `${result.siblingSnapshot.firstName || ''} ${result.siblingSnapshot.lastName || ''}`.trim();
    setBulkUndoState(null);
    setBulkCreditStartUndoState(null);
    setContinueCreditUndoState(null);
    setBulkNotice('');
    setMergeUndoState({ ...result, name: fullName });
    refreshData();
  };

  const handleMergeCreditUndo = () => {
    if (!mergeUndoState) return;
    if (isReadOnly || localStorage.getItem('arms_readonly_mode') === 'true') {
      setMergeUndoState(null);
      return;
    }
    const ok = restoreMergedCreditSplit(
      mergeUndoState.creditSnapshot,
      mergeUndoState.siblingSnapshot,
      mergeUndoState.mergedRecord
    );
    setMergeUndoState(null);
    refreshData();
    if (ok) {
      setBulkNotice(t('de_bulkUndoneToast'));
      setTimeout(() => setBulkNotice(''), 4000);
    } else {
      setBulkNotice(t('de_mergeCreditBlockedToast'));
      setTimeout(() => setBulkNotice(''), 5000);
    }
  };

  const manpowerIssues = activeCollection === 'manpower'
    ? analyzeManpowerIssues(data.manpower || [])
    : { crossMonthRecords: [], duplicateGroups: [] };

  const formatMonthKeyLabel = (ym: string) => {
    const parts = ym.split('-');
    if (parts.length !== 2) return ym;
    const mIdx = parseInt(parts[1], 10) - 1;
    const mLabel = language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[mIdx] : ETHIOPIAN_MONTHS[mIdx];
    return mLabel ? `${mLabel} ${parts[0]}` : ym;
  };

  const getIssueReasonLabel = (reason: 'cross_month' | 'end_before_start' | 'invalid') => {
    if (reason === 'cross_month') return t('crossMonthReason');
    if (reason === 'end_before_start') return t('endBeforeStartReason');
    return t('invalidDateReason');
  };

  const activeCollectionLabel = COLLECTIONS.find(c => c.key === activeCollection)?.label || activeCollection;

  // List of fields that MUST be numbers to prevent calculation errors
  const NUMERIC_FIELDS = ['amount', 'singlePrice', 'quantity', 'cost', 'baseManpower', 'totalAmount', 'price', 'unitPrice', 'totalPrice', 'termMonths'];

  const renderEditControl = (key: string) => {
      const isNumericField = NUMERIC_FIELDS.includes(key) || typeof editForm[key] === 'number';

      if (key === 'id') {
          return (
              <input 
                  className="w-full bg-black/40 border border-gray-700 rounded p-3 text-gray-500 font-mono text-sm cursor-not-allowed" 
                  value={editForm[key] || ''} 
                  disabled 
              />
          );
      }

      if (isComplex(editForm[key])) {
          return (
              <div className="flex items-center gap-2">
                  <div className="flex-1 bg-black/40 border border-gray-700 rounded p-3 text-gray-500 font-mono text-sm italic">
                      {t('complexData')}
                  </div>
                  <button 
                      type="button"
                      onClick={() => openComplexEditor(key)} 
                      className="bg-military-800 hover:bg-gold-500 hover:text-black border border-gray-600 text-gold-500 px-4 py-3 rounded font-bold text-xs transition flex items-center gap-2 shrink-0"
                  >
                      <Code size={16}/> {t('editJson')}
                  </button>
              </div>
          );
      }

      // Command dropdown (manpower, refunds, committeeMembers)
      if (key === 'command' && (activeCollection === 'manpower' || activeCollection === 'refunds' || activeCollection === 'committeeMembers')) {
          return (
              <CustomSelect
                  value={editForm[key] || ''}
                  onChange={val => {
                      handleInputChange(key, val, false);
                      if (activeCollection === 'committeeMembers') {
                          handleInputChange('rank', '', false);
                      }
                  }}
                  options={Object.values(Command).map(c => ({ value: c, label: t(c) }))}
                  placeholder={t('select')}
              />
          );
      }

      // Rank dropdown (manpower, refunds, committeeMembers)
      if (key === 'rank' && (activeCollection === 'manpower' || activeCollection === 'refunds' || activeCollection === 'committeeMembers')) {
          return (
              <GroupedRankSelect
                  value={editForm[key] || ''}
                  onChange={val => handleInputChange(key, val, false)}
                  command={editForm.command}
              />
          );
      }

      // Committee role dropdown
      if (key === 'role' && activeCollection === 'committeeMembers') {
          return (
              <CustomSelect
                  value={editForm[key] || ''}
                  onChange={val => handleInputChange(key, val, false)}
                  options={COMMITTEE_ROLES.map(r => ({ value: r, label: r }))}
                  placeholder={t('select')}
              />
          );
      }

      // Committee term type dropdown
      if (key === 'termType' && activeCollection === 'committeeMembers') {
          return (
              <CustomSelect
                  value={editForm[key] || ''}
                  onChange={val => handleInputChange(key, val, false)}
                  options={[
                      { value: 'permanent', label: t('permanentTerm') },
                      { value: 'months', label: t('monthsTermOption') }
                  ]}
                  placeholder={t('select')}
              />
          );
      }

      // Committee expired boolean dropdown
      if (key === 'expired' && activeCollection === 'committeeMembers') {
          return (
              <CustomSelect
                  value={editForm[key] ? 'true' : 'false'}
                  onChange={val => handleInputChange(key, val === 'true', false)}
                  options={[
                      { value: 'false', label: t('activeLabel') },
                      { value: 'true', label: t('expiredBadge') }
                  ]}
                  placeholder={t('select')}
              />
          );
      }

      // Type dropdown
      if (key === 'type') {
          if (activeCollection === 'manpower') {
              return (
                  <CustomSelect
                      value={editForm[key] || ''}
                      onChange={val => handleInputChange(key, val, false)}
                      options={Object.values(ManpowerType)
                          .filter(v => v !== ManpowerType.PENSION || editForm[key] === ManpowerType.PENSION)
                          .map(v => ({ value: v, label: t(v) }))}
                      placeholder={t('select')}
                  />
              );
          }
          if (activeCollection === 'subsidies') {
              return (
                  <CustomSelect
                      value={editForm[key] || ''}
                      onChange={val => handleInputChange(key, val, false)}
                      options={[
                          { value: 'Financial', label: t('subsidyFinancial') },
                          { value: 'Food', label: t('subsidyFood') }
                      ]}
                      placeholder={t('select')}
                  />
              );
          }
      }

      // Measurement dropdown
      if (key === 'measurement') {
          return (
              <CustomSelect
                  value={editForm[key] || ''}
                  onChange={val => handleInputChange(key, val, false)}
                  options={MEASUREMENT_OPTIONS.map(opt => ({ value: opt, label: t(opt) }))}
                  placeholder={t('select')}
              />
          );
      }

      // Month dropdown for transfers
      if ((key === 'dateFrom' || key === 'dateTo') && activeCollection === 'transfers') {
          return (
              <CustomSelect
                  value={editForm[key] || ''}
                  onChange={val => handleInputChange(key, val, false)}
                  options={ETHIOPIAN_MONTHS.map((m, idx) => ({
                      value: m,
                      label: language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[idx] : m
                  }))}
                  placeholder={t('select')}
              />
          );
      }

      // Optional Ethiopian Date Pickers (returnDate, originalEndDate, or committeeMembers endDate)
      if (key === 'returnDate' || key === 'originalEndDate' || (key === 'endDate' && activeCollection === 'committeeMembers')) {
          if (editForm[key]) {
              return (
                  <div className="space-y-2">
                      <EthiopianDatePicker
                          value={editForm[key]}
                          onChange={val => handleInputChange(key, val, false)}
                      />
                      <button
                          type="button"
                          onClick={() => handleInputChange(key, '', false)}
                          title={key === 'returnDate' ? t('clearReturnDate') : t('clearDate')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-red-900/40 border border-gray-600 hover:border-red-500/50 text-gray-300 hover:text-red-300 rounded text-xs font-bold transition"
                      >
                          <X size={14} />
                          <span>{key === 'returnDate' ? t('clearReturnDate') : t('clearDate')}</span>
                      </button>
                  </div>
              );
          }
          return (
              <button
                  type="button"
                  onClick={() => {
                      const fallbackDate = key === 'returnDate'
                          ? addDaysToEthiopianDate(editForm.stopDate || getCurrentEthiopianDate(), 1)
                          : (editForm.stopDate || editForm.startDate || getCurrentEthiopianDate());
                      handleInputChange(key, fallbackDate, false);
                  }}
                  className="w-full bg-slate-800 hover:bg-slate-700 border border-dashed border-gray-600 hover:border-gold-500 rounded p-3 text-sm text-gold-400 font-bold transition text-left"
              >
                  {key === 'returnDate' ? t('addReturnDateOptional') : `+ ${t(key === 'endDate' ? 'endDate' : 'originalEndDateLabel')}`}
              </button>
          );
      }

      // Ethiopian Date Pickers for date fields
      if (['startDate', 'endDate', 'stopDate', 'date', 'archivedDate'].includes(key)) {
          return (
              <EthiopianDatePicker
                  value={editForm[key] || ''}
                  onChange={val => handleInputChange(key, val, false)}
              />
          );
      }

      // Expense / StoreItem / Note Category dropdown
      if (key === 'category') {
          if (activeCollection === 'expenses') {
              return (
                  <CustomSelect
                      value={editForm[key] || ''}
                      onChange={val => handleInputChange(key, val, false)}
                      options={[
                          { value: 'Market', label: t('market') },
                          { value: 'Wage', label: t('wage') },
                          { value: 'Other', label: t('operationalExpense') || t('other') }
                      ]}
                      placeholder={t('select')}
                  />
              );
          }
          if (activeCollection === 'storeItems') {
              return (
                  <CustomSelect
                      value={editForm[key] || ''}
                      onChange={val => handleInputChange(key, val, false)}
                      options={[
                          { value: 'inventory', label: t('itemList') },
                          { value: 'transfer', label: t('transfers') }
                      ]}
                      placeholder={t('select')}
                  />
              );
          }
          if (activeCollection === 'notes') {
              return (
                  <CustomSelect
                      value={editForm[key] || ''}
                      onChange={val => handleInputChange(key, val, false)}
                      options={[
                          { value: 'Incident', label: t('Incident') },
                          { value: 'Plan', label: t('Plan') },
                          { value: 'General', label: t('General') }
                      ]}
                      placeholder={t('select')}
                  />
              );
          }
      }

      // Store Order Status dropdown
      if (key === 'status' && activeCollection === 'storeOrders') {
          return (
              <CustomSelect
                  value={editForm[key] || ''}
                  onChange={val => handleInputChange(key, val, false)}
                  options={[
                      { value: 'Pending', label: t('pending') },
                      { value: 'Completed', label: t('completed') }
                  ]}
                  placeholder={t('select')}
              />
          );
      }

      // Note content text area
      if (key === 'content' && activeCollection === 'notes') {
          return (
              <textarea
                  className="w-full bg-slate-800 border border-gray-600 rounded p-3 text-white focus:border-blue-500 outline-none transition h-32 resize-y font-sans"
                  value={editForm[key] !== undefined && editForm[key] !== null ? editForm[key] : ''}
                  onChange={e => handleInputChange(key, e.target.value, false)}
              />
          );
      }

      // Default text / number input
      return (
          <input 
              type={isNumericField ? "number" : "text"}
              className="w-full bg-slate-800 border border-gray-600 rounded p-3 text-white focus:border-blue-500 outline-none transition"
              value={editForm[key] !== undefined && editForm[key] !== null ? editForm[key] : ''}
              onChange={e => handleInputChange(key, e.target.value, isNumericField)}
              onBlur={() => {
                  if (isNumericField) {
                      setEditForm((prev: any) => {
                          const val = prev[key];
                          if (val === '' || val === null || val === undefined) {
                              return { ...prev, [key]: 0 };
                          }
                          const num = Number(val);
                          return { ...prev, [key]: isNaN(num) ? 0 : num };
                      });
                  }
              }}
          />
      );
  };

  const getDisplayFields = (item: any) => {
      const validEntries = Object.entries(item).filter(([k, v]) => {
          if (k === 'id' || k === 'savedAsNew') return false;
          if (
              activeCollection === 'manpower' &&
              ['startDate', 'endDate', 'type', 'amount', 'creditStartDate', 'creditEndDate', 'creditCancelledAt', 'creditCancelNote', 'createdAt'].includes(k)
          ) {
              return false;
          }
          const valStr = getFieldValue(k, v, item, activeCollection);
          return valStr !== '' && valStr !== null && valStr !== undefined;
      });

      const dateKeys = ['date', 'startDate', 'stopDate', 'archivedDate', 'dateFrom', 'dateTo'];
      const dateEntryIndex = validEntries.findIndex(([k]) => dateKeys.includes(k));

      if (dateEntryIndex === -1 || dateEntryIndex < 5) {
          return validEntries.slice(0, 5);
      }

      const dateEntry = validEntries[dateEntryIndex];
      const withoutDate = validEntries.filter((_, idx) => idx !== dateEntryIndex);
      return [...withoutDate.slice(0, 4), dateEntry];
  };

  const hasNumericVal = (val: any): boolean =>
      val !== null && val !== undefined && val !== '' && Number.isFinite(Number(val));

  const formatCardNum = (val: any): string =>
      Math.abs(Number(val)).toLocaleString('en-US', { maximumFractionDigits: 2 });

  const translateUnit = (measurement?: string): string => {
      if (!measurement) return '';
      const strVal = String(measurement).trim();
      if (!strVal) return '';
      if (strVal.toLowerCase() === 'birr') return t('birr');
      const translated = t(strVal);
      if (translated !== strVal) return translated;
      return t(strVal.toLowerCase());
  };

  const getRefundManpowerLabel = (rawId: any): string | null => {
      if (rawId === null || rawId === undefined || rawId === '') return null;
      const targetId = String(rawId);
      const matched = (data.manpower || []).find((m) => m.id === targetId);
      if (!matched) return null;
      const fullName = `${matched.firstName || ''} ${matched.lastName || ''}`.trim();
      if (!fullName) return null;
      const rankText = matched.rank ? formatRankDisplay(matched.rank, matched.command, t) : '';
      return rankText && rankText !== '-' && rankText !== '' ? `${fullName} (${rankText})` : fullName;
  };

  const renderCardDetailsRow = (
      item: any,
      shownKeys: Set<string>,
      isCreditMember: boolean
  ): React.ReactNode => {
      const birr = t('birr');
      const tokens: React.ReactNode[] = [];
      let tone: 'gold' | 'green' = 'gold';

      const pushLabel = (key: string, label: string, value: string, emphasize = false) => {
          tokens.push(
              <span key={key} className="inline-flex flex-wrap items-baseline gap-x-1 leading-snug break-words min-w-0">
                  <span className="text-gray-400 text-[10px] font-semibold">{label}:</span>
                  <span className={`font-mono text-xs whitespace-nowrap ${emphasize ? 'font-bold text-gold-300' : 'font-semibold text-white'}`}>
                      {value}
                  </span>
              </span>
          );
      };

      const pushQty = (amount: any, measurement: any) => {
          if (shownKeys.has('amount') || !hasNumericVal(amount)) return;
          const unit = translateUnit(measurement);
          const qtyText = unit ? `${formatCardNum(amount)} ${unit}` : formatCardNum(amount);
          pushLabel('qty', t('quantity'), qtyText);
      };

      if (activeCollection === 'manpower') {
          tone = 'gold';
          if (!shownKeys.has('type') && item.type) {
              tokens.push(
                  <span
                      key="type"
                      className="px-2 py-0.5 rounded bg-blue-900/50 text-blue-300 border border-blue-500/40 text-[10px] font-bold leading-snug break-words"
                  >
                      {t(String(item.type))}
                  </span>
              );
          }
          const startStr = item.startDate ? String(item.startDate).trim() : '';
          const endStr = item.endDate ? String(item.endDate).trim() : '';
          if ((startStr || endStr) && !(shownKeys.has('startDate') && shownKeys.has('endDate'))) {
              const periodText = startStr && endStr ? `${startStr} - ${endStr}` : (startStr || endStr);
              tokens.push(
                  <span key="period" className="font-mono text-[11px] text-gray-200 leading-snug break-words">
                      {periodText}
                  </span>
              );
          }
          if (!isCreditMember && hasNumericVal(item.amount) && Number(item.amount) !== 0) {
              pushLabel('paid', t('de_paidLabel'), `${formatCardNum(item.amount)} ${birr}`, true);
          }
      } else if (activeCollection === 'storeItems' || activeCollection === 'incomeItems') {
          tone = activeCollection === 'incomeItems' ? 'green' : 'gold';
          if (hasNumericVal(item.singlePrice)) {
              pushLabel('singlePrice', t('singlePrice'), `${formatCardNum(item.singlePrice)} ${birr}`);
          }
          pushQty(item.amount, item.measurement);
          if (hasNumericVal(item.amount) && hasNumericVal(item.singlePrice)) {
              const total = Number(item.amount) * Number(item.singlePrice);
              pushLabel('total', t('total'), `${formatCardNum(total)} ${birr}`, true);
          }
      } else if (activeCollection === 'expenses') {
          tone = 'gold';
          if (item.category === 'Market') {
              pushQty(item.amount, item.measurement);
              if (hasNumericVal(item.singlePrice)) {
                  pushLabel('singlePrice', t('singlePrice'), `${formatCardNum(item.singlePrice)} ${birr}`);
              }
              if (hasNumericVal(item.amount) && hasNumericVal(item.singlePrice)) {
                  const total = Number(item.amount) * Number(item.singlePrice);
                  pushLabel('total', t('total'), `${formatCardNum(total)} ${birr}`, true);
              }
          } else if (item.category === 'Wage' || item.category === 'Other') {
              if (hasNumericVal(item.amount)) {
                  pushLabel('expense', t('expenditure'), `${formatCardNum(item.amount)} ${birr}`, true);
              }
          }
      } else if (activeCollection === 'subsidies') {
          tone = 'green';
          if (item.type === 'Financial') {
              if (hasNumericVal(item.amount)) {
                  pushLabel('amount', t('amount'), `${formatCardNum(item.amount)} ${birr}`, true);
              }
          } else if (item.type === 'Food') {
              pushQty(item.amount, item.measurement);
          }
      } else if (activeCollection === 'refunds' || activeCollection === 'transfers') {
          tone = activeCollection === 'transfers' ? 'green' : 'gold';
          if (hasNumericVal(item.amount)) {
              pushLabel('amount', t('amount'), `${formatCardNum(item.amount)} ${birr}`, true);
          }
      } else if (activeCollection === 'storeOrders') {
          tone = 'gold';
          pushQty(item.amount, item.measurement);
      }

      if (tokens.length === 0) return null;

      const toneClasses =
          tone === 'green'
              ? 'bg-emerald-950/35 border-emerald-500/35'
              : 'bg-gold-500/10 border-gold-500/35';

      return (
          <div className={`mt-1 pt-2 px-2.5 pb-2 rounded-lg border flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 break-words whitespace-normal ${toneClasses}`}>
              {tokens}
          </div>
      );
  };

  return (
    <div className="flex h-full min-h-[calc(100vh-160px)] md:min-h-0 bg-slate-900 overflow-hidden relative">
      
      <ConfirmDialog 
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({...prev, isOpen: false}))}
        isDanger={confirmDialog.isDanger}
        type={confirmDialog.type}
        confirmText={confirmDialog.confirmText || (confirmDialog.type === 'alert' ? 'OK' : t('confirm'))}
        cancelText={t('cancel')}
      />

      {paymentModal && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200 arms-modal-backdrop">
          <div className="bg-slate-900 border-2 border-gold-500 rounded-xl shadow-[0_0_50px_rgba(0,0,0,0.8)] max-w-md w-full flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 arms-modal-panel">
            <div className="p-4 bg-military-800 border-b border-gray-700 flex items-center gap-3 shrink-0">
              <div className="p-2 rounded-full bg-gold-500 text-black shadow-lg shrink-0">
                <Info size={24} />
              </div>
              <h3 className="text-xl font-bold font-serif tracking-wide text-gold-100">
                {t('de_confirmPaymentTitle')}
              </h3>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-6 text-gray-300 leading-relaxed text-sm border-b border-gray-800 bg-black/20 space-y-4 custom-scrollbar">
              <div className="space-y-1">
                <div className="text-base font-bold text-white break-words">
                  {`${paymentModal.member.firstName || ''} ${paymentModal.member.lastName || ''}`.trim() || '—'}
                </div>
                <div className="text-xs text-amber-300 font-semibold">
                  {t('de_creditDaysLabel').replace('{days}', String(paymentModal.days))}
                </div>
              </div>
              {!paymentModal.rateKnown && (
                <div className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/40 rounded-lg px-3 py-2">
                  {t('de_typeAmountHint')}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs text-gray-400 font-bold uppercase block">{t('amountBirr')}</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={paymentModal.amountInput}
                  onChange={(e) => setPaymentModal((prev) => prev ? { ...prev, amountInput: e.target.value, error: '' } : null)}
                  onFocus={(e) => e.target.select()}
                  className="w-full bg-black/40 border border-gray-600 focus:border-gold-500 rounded-lg px-3 py-2.5 text-white font-mono text-base outline-none"
                />
                {paymentModal.error && (
                  <p className="text-xs text-red-400 font-semibold pt-1">{paymentModal.error}</p>
                )}
              </div>
              {paymentModal.isCreditPortion && paymentModal.creditEnd && (
                <label className="min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg bg-amber-950/30 border border-amber-500/40 text-xs sm:text-sm text-amber-100 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={paymentModal.extendEndDate}
                    onChange={(e) => setPaymentModal((prev) => prev ? { ...prev, extendEndDate: e.target.checked } : null)}
                    className="w-4 h-4 accent-gold-500 shrink-0 cursor-pointer"
                  />
                  <span className="leading-snug break-words min-w-0">
                    {t('de_extendEndDateCheckbox').replace('{creditEnd}', paymentModal.creditEnd)}
                  </span>
                </label>
              )}
            </div>
            <div className="p-4 bg-slate-900 flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="min-h-[40px] px-5 py-2.5 rounded-lg font-bold text-gray-400 hover:text-white hover:bg-white/10 transition border border-gray-700 hover:border-gray-500 uppercase text-xs tracking-wider"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={submitConfirmPayment}
                className="min-h-[40px] px-6 py-2.5 rounded-lg font-bold bg-gold-500 hover:bg-gold-600 text-black border border-gold-400 shadow-lg transition flex items-center gap-2 uppercase text-xs tracking-wider transform active:scale-95"
              >
                <Check size={16} />
                {t('de_confirmPayment')}
              </button>
            </div>
          </div>
        </div>
      )}

      {cancelCreditModal && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200 arms-modal-backdrop">
          <div className="bg-slate-900 border-2 border-red-500 rounded-xl shadow-[0_0_50px_rgba(0,0,0,0.8)] max-w-md w-full flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 arms-modal-panel">
            <div className="p-4 bg-red-900/30 border-b border-gray-700 flex items-center gap-3 shrink-0">
              <div className="p-2 rounded-full bg-red-500 text-white shadow-lg shrink-0">
                <ShieldAlert size={24} />
              </div>
              <h3 className="text-xl font-bold font-serif tracking-wide text-red-100">
                {t('de_cancelCreditTitle')}
              </h3>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-6 text-gray-300 leading-relaxed text-sm border-b border-gray-800 bg-black/20 space-y-4 custom-scrollbar">
              <div className="text-base font-bold text-white break-words">
                {`${cancelCreditModal.member.firstName || ''} ${cancelCreditModal.member.lastName || ''}`.trim() || '—'}
              </div>
              <p className="text-sm text-gray-200 leading-relaxed">
                {t('de_cancelCreditPrompt')}
              </p>
              <div className="space-y-1">
                <label className="text-xs text-gray-400 font-bold uppercase block">{t('de_cancelNoteLabel')}</label>
                <textarea
                  rows={2}
                  value={cancelCreditModal.note}
                  onChange={(e) => setCancelCreditModal((prev) => prev ? { ...prev, note: e.target.value } : null)}
                  className="w-full bg-black/40 border border-gray-600 focus:border-red-400 rounded-lg px-3 py-2 text-white text-sm outline-none"
                />
              </div>
            </div>
            <div className="p-4 bg-slate-900 flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setCancelCreditModal(null)}
                className="min-h-[40px] px-5 py-2.5 rounded-lg font-bold text-gray-400 hover:text-white hover:bg-white/10 transition border border-gray-700 hover:border-gray-500 uppercase text-xs tracking-wider"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={submitCancelCredit}
                className="min-h-[40px] px-6 py-2.5 rounded-lg font-bold bg-red-600 hover:bg-red-700 text-white border border-red-500 shadow-lg transition flex items-center gap-2 uppercase text-xs tracking-wider transform active:scale-95"
              >
                <Check size={16} />
                {t('de_cancelCredit')}
              </button>
            </div>
          </div>
        </div>
      )}

      {mergeDialogState && (() => {
        const { creditRecord, candidates, selectedSiblingId } = mergeDialogState;
        const selectedSibling = candidates.find((c) => String(c.id) === String(selectedSiblingId)) || candidates[0];
        const fullName = `${creditRecord.firstName || ''} ${creditRecord.lastName || ''}`.trim() || '—';
        const creditStart = normalizeEthiopianDateString(creditRecord.startDate) || creditRecord.startDate || '—';
        const creditEnd = normalizeEthiopianDateString(creditRecord.endDate) || creditRecord.endDate || '—';
        const paidStart = selectedSibling ? (normalizeEthiopianDateString(selectedSibling.startDate) || selectedSibling.startDate || '—') : '—';
        const paidEnd = selectedSibling ? (normalizeEthiopianDateString(selectedSibling.endDate) || selectedSibling.endDate || '—') : '—';
        const paidAmt = selectedSibling ? Number(selectedSibling.amount || 0).toLocaleString() : '0';

        return (
          <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in duration-200 arms-modal-backdrop">
            <div className="bg-slate-900 border-2 border-amber-500 rounded-xl shadow-[0_0_50px_rgba(0,0,0,0.8)] max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 arms-modal-panel">
              <div className="p-4 bg-military-800 border-b border-gray-700 flex items-center gap-3 shrink-0">
                <div className="p-2 rounded-full bg-amber-500 text-black shadow-lg shrink-0">
                  <ArrowRightLeft size={20} />
                </div>
                <h3 className="text-lg font-bold font-serif tracking-wide text-amber-100 break-words min-w-0">
                  {t('de_mergeCreditConfirmTitle')}
                </h3>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 text-gray-200 leading-relaxed text-sm border-b border-gray-800 bg-black/20 space-y-4 custom-scrollbar">
                <p className="text-sm text-gray-200 leading-relaxed break-words">
                  {t('de_mergeCreditConfirmBody').replace('{name}', fullName)}
                </p>

                {candidates.length > 1 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase text-gray-400">
                      {t('de_mergeCreditChooseSibling')}
                    </div>
                    <div className="space-y-2">
                      {candidates.map((cand) => {
                        const isSelected = String(cand.id) === String(selectedSibling?.id);
                        return (
                          <label
                            key={cand.id}
                            className={`min-h-[40px] flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer transition ${
                              isSelected
                                ? 'bg-amber-950/40 border-amber-400 text-white'
                                : 'bg-slate-900/70 border-gray-700 text-gray-300 hover:border-gray-500'
                            }`}
                          >
                            <input
                              type="radio"
                              name="mergeSiblingChoice"
                              checked={isSelected}
                              onChange={() => setMergeDialogState((prev) => prev ? { ...prev, selectedSiblingId: cand.id } : null)}
                              className="accent-amber-400 shrink-0"
                            />
                            <span className="text-xs font-mono break-words min-w-0">
                              {`${cand.startDate || '—'} - ${cand.endDate || '—'} • ${Number(cand.amount || 0).toLocaleString()} ${t('birr')}`}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedSibling && (
                  <div className="rounded-lg bg-slate-900/90 border border-gold-500/40 p-3 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-gold-300">
                      {t('de_mergeCreditPreviewTitle')}
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <span className="text-gray-400">{t('de_paidLabel')}:</span>
                      <span className="font-mono text-white font-semibold break-words">
                        {`${paidStart} - ${paidEnd} • ${paidAmt} ${t('birr')}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <span className="text-amber-300">{t('ce_badgeCredit')}:</span>
                      <span className="font-mono text-amber-200 font-semibold break-words">
                        {`${creditStart} - ${creditEnd}`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
              <div className="p-4 bg-slate-900 flex flex-wrap justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setMergeDialogState(null)}
                  className="min-h-[40px] px-4 py-2 rounded-lg font-bold text-gray-300 hover:text-white hover:bg-white/10 transition border border-gray-700 hover:border-gray-500 text-xs uppercase tracking-wider"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmMergeCredit}
                  className="min-h-[40px] px-5 py-2 rounded-lg font-bold bg-amber-500 hover:bg-amber-400 text-black border border-amber-300 shadow-lg transition flex items-center gap-2 text-xs uppercase tracking-wider"
                >
                  <Check size={16} />
                  {t('de_mergeCreditLink')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <ManpowerBulkEditSheet
        isOpen={isBulkSheetOpen}
        records={filteredItems as Manpower[]}
        allManpower={data.manpower || []}
        refunds={data.refunds || []}
        todayEthiopian={todayEth}
        isReadOnly={isReadOnly}
        onClose={() => setIsBulkSheetOpen(false)}
        onRequestApply={handleBulkRequestApply}
        onRequestStartCreditApply={handleBulkStartCreditApply}
      />

      {bulkUndoState && (
        <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-[190] w-[calc(100%-2rem)] max-w-lg">
          <div className="bg-slate-900/95 border border-gold-500/60 text-white px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-sm font-bold text-gold-200 leading-snug break-words">
                {t('de_bulkUpdatedToast').replace('{m}', String(bulkUndoState.count))}
              </div>
              {bulkUndoState.staleExcluded > 0 && (
                <div className="text-xs text-amber-300 leading-snug break-words">
                  {t('de_bulkStaleExcludedNote').replace('{k}', String(bulkUndoState.staleExcluded))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleBulkUndo}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-600 text-black text-xs font-bold transition whitespace-nowrap"
              >
                {t('de_bulkUndoBtn')}
              </button>
              <button
                type="button"
                onClick={() => setBulkUndoState(null)}
                aria-label={t('close')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {!bulkUndoState && mergeUndoState && (
        <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-[190] w-[calc(100%-2rem)] max-w-lg">
          <div className="bg-slate-900/95 border border-amber-500/60 text-white px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 text-sm font-bold text-amber-200 leading-snug break-words">
              {t('de_mergeCreditSuccessToast').replace('{name}', mergeUndoState.name)}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleMergeCreditUndo}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-600 text-black text-xs font-bold transition whitespace-nowrap"
              >
                {t('de_bulkUndoBtn')}
              </button>
              <button
                type="button"
                onClick={() => setMergeUndoState(null)}
                aria-label={t('close')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {!bulkUndoState && !mergeUndoState && bulkCreditStartUndoState && (
        <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-[190] w-[calc(100%-2rem)] max-w-lg">
          <div className="bg-slate-900/95 border border-amber-500/60 text-white px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 text-sm font-bold text-amber-200 leading-snug break-words">
              {t('de_bulkCreditStartUpdatedToast').replace('{m}', String(bulkCreditStartUndoState.count))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleBulkStartCreditUndo}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-600 text-black text-xs font-bold transition whitespace-nowrap"
              >
                {t('de_bulkUndoBtn')}
              </button>
              <button
                type="button"
                onClick={() => setBulkCreditStartUndoState(null)}
                aria-label={t('close')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {!bulkUndoState && !mergeUndoState && !bulkCreditStartUndoState && continueCreditUndoState && (
        <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-[190] w-[calc(100%-2rem)] max-w-lg">
          <div className="bg-slate-900/95 border border-amber-500/60 text-white px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 text-sm font-bold text-amber-200 leading-snug break-words">
              {t(continueCreditUndoState.messageKey).replace('{name}', continueCreditUndoState.name)}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleContinueCreditUndo}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-gold-500 hover:bg-gold-600 text-black text-xs font-bold transition whitespace-nowrap"
              >
                {t('de_bulkUndoBtn')}
              </button>
              <button
                type="button"
                onClick={() => setContinueCreditUndoState(null)}
                aria-label={t('close')}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {!bulkUndoState && !mergeUndoState && !bulkCreditStartUndoState && !continueCreditUndoState && bulkNotice && (
        <div className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-[190] w-[calc(100%-2rem)] max-w-lg">
          <div className="bg-slate-900/95 border border-emerald-500/60 text-white px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CheckCircle size={18} className="text-emerald-400 shrink-0" />
              <span className="text-sm font-semibold text-emerald-100 leading-snug break-words">
                {bulkNotice}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBulkNotice('')}
              aria-label={t('close')}
              className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {msg && (
        <div className="fixed top-10 left-1/2 transform -translate-x-1/2 z-[200] w-[90%] max-w-md animate-in slide-in-from-top-4 fade-in duration-300">
            <div className="bg-green-900/90 border-l-4 border-green-500 text-white p-4 rounded-r-lg shadow-2xl backdrop-blur-md flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="bg-green-500/20 p-2 rounded-full">
                        <CheckCircle size={24} className="text-green-400" />
                    </div>
                    <div>
                        <h4 className="font-bold text-lg">{t('successTitle')}</h4>
                        <p className="text-sm text-green-200">{msg}</p>
                    </div>
                </div>
            </div>
        </div>
      )}

      {complexEditField && (
          <div className="fixed inset-0 z-[200] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in arms-modal-backdrop">
              <div className="bg-slate-900 border border-gold-500 rounded-lg shadow-2xl w-full max-w-3xl h-[80vh] flex flex-col overflow-hidden arms-modal-panel">
                  <div className="p-4 border-b border-gray-700 flex justify-between items-center bg-black/20 shrink-0">
                      <h3 className="text-gold-500 font-bold flex items-center gap-2 min-w-0 truncate"><Code size={18} className="shrink-0"/> {t('jsonEditor')}: <span className="text-white truncate">{complexEditField.key}</span></h3>
                      <button onClick={() => setComplexEditField(null)} className="text-gray-400 hover:text-white shrink-0"><X size={20}/></button>
                  </div>
                  <div className="flex-1 min-h-0 p-0 overflow-hidden relative">
                      <textarea
                        className="w-full h-full bg-slate-950 text-green-400 font-mono text-sm p-4 outline-none resize-none"
                        value={complexEditField.value}
                        onChange={e => setComplexEditField({ ...complexEditField, value: e.target.value })}
                        spellCheck={false}
                      />
                  </div>
                  <div className="px-4 py-2.5 border-t border-gray-700 flex items-center justify-end gap-2 bg-black/20 shrink-0">
                      <button type="button" onClick={() => setComplexEditField(null)} className="px-3 py-2 text-sm text-gray-300 hover:text-white bg-slate-800/80 hover:bg-white/10 border border-gray-600 rounded font-bold whitespace-nowrap transition">{t('cancel')}</button>
                      <button type="button" onClick={saveComplexEditor} className="bg-gold-500 hover:bg-gold-600 text-black font-bold py-2 px-4 text-sm rounded shadow-lg transition whitespace-nowrap shrink-0">{t('applyJsonChanges')}</button>
                  </div>
              </div>
          </div>
      )}

      <aside 
        className={`absolute top-0 left-0 z-50 bg-military-900 border-r border-b border-military-700 shadow-2xl transition-all duration-300 transform rounded-br-xl flex flex-col max-h-[calc(100vh-160px)] md:relative md:top-auto md:left-auto md:translate-x-0 md:h-fit md:max-h-[calc(100vh-140px)] md:rounded-br-xl ${isSidebarOpen ? 'translate-x-0 w-64' : '-translate-x-full w-0 md:w-0 overflow-hidden'}`}
      >
         <div className="p-4 border-b border-military-800 flex justify-between items-center shrink-0">
             <h3 className="text-white font-bold uppercase tracking-wider flex items-center gap-2 text-sm"><Database size={16} className="text-gold-500"/> {t('collections')}</h3>
             <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-gray-400"><X size={20}/></button>
         </div>
         <div className="flex-1 min-h-0 overflow-y-auto scroll-smooth p-3 space-y-4 pb-8 custom-scrollbar">
             {Object.entries(groupedCollections).map(([cat, cols]) => (
                 <div key={cat}>
                     <h4 className="px-3 mb-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest">{cat}</h4>
                     <div className="space-y-1">
                         {cols.map(col => (
                             <button
                                key={col.key}
                                onClick={() => { setActiveCollection(col.key as any); if(window.innerWidth < 768) setIsSidebarOpen(false); }}
                                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${activeCollection === col.key ? 'bg-gold-500 text-black shadow-lg font-bold' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
                             >
                                  <col.icon size={16} />
                                  <span className="truncate">{col.label}</span>
                                  {activeCollection === col.key && <ChevronRight size={14} className="ml-auto opacity-50"/>}
                             </button>
                         ))}
                     </div>
                 </div>
             ))}
         </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 bg-slate-900">
          <header className="bg-military-800 border-b border-military-700 p-4 flex flex-col sm:flex-row sm:items-center gap-3 z-40 shadow-md">
              <div className="flex items-center gap-3 w-full sm:w-auto min-w-0">
                  <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="text-gray-400 hover:text-white p-2 hover:bg-white/5 rounded-lg transition shrink-0">
                      {isSidebarOpen ? <PanelLeftClose size={20}/> : <PanelLeftOpen size={20}/>}
                  </button>
                  
                  <div className="flex-1 min-w-0 sm:flex-none">
                       <h2 className="text-white font-bold text-lg flex items-center flex-wrap gap-2">
                           <span className="break-words">{activeCollectionLabel}</span>
                           <span className="bg-military-900 text-gray-400 text-xs px-2 py-0.5 rounded-full border border-gray-700 whitespace-nowrap">
                               {hasActiveSearch ? filteredItems.length : items.length} {t('records')}
                           </span>
                           {hasActiveSearch && (
                               <span className="bg-military-900 text-gold-400 text-xs px-2 py-0.5 rounded-full border border-gold-500/40 font-medium whitespace-nowrap">
                                   {filteredItems.length} {t('found')}
                               </span>
                           )}
                           {canShowBulkEdit && (
                               <button
                                 type="button"
                                 onClick={() => setIsBulkSheetOpen(true)}
                                 className="min-h-[40px] px-3 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-600 text-black text-xs font-bold border border-gold-400 shadow transition whitespace-nowrap inline-flex items-center gap-1.5"
                               >
                                 <Edit size={14} className="shrink-0" />
                                 <span>{t('de_bulkEditBtn').replace('{n}', String(filteredItems.length))}</span>
                               </button>
                           )}
                       </h2>
                  </div>
              </div>

              <div data-arms-allow="true" className="w-full sm:w-64 md:w-80 sm:ml-auto min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                      <div className="relative group flex-1 min-w-0">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-gold-500 pointer-events-none" size={16} />
                          <input 
                            className="w-full min-h-[40px] bg-black/20 border border-gray-600 rounded-full py-2 pl-10 pr-4 text-sm text-white focus:border-gold-500 outline-none transition"
                            placeholder={t('searchRecords')}
                            value={query}
                            onChange={e => handleSearchChange(e.target.value)}
                            onKeyDown={handleSearchKeyDown}
                            onFocus={() => setIsSearchFocused(true)}
                            onBlur={() => setIsSearchFocused(false)}
                          />
                      </div>
                      <button
                        type="button"
                        onMouseDown={e => e.preventDefault()}
                        onClick={commitActiveSearchTerm}
                        aria-label={t('de_addFilter')}
                        title={t('de_addFilter')}
                        className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-full bg-military-900 hover:bg-gold-500 text-gold-400 hover:text-black border border-gray-600 hover:border-gold-400 transition"
                      >
                        <Plus size={18} />
                      </button>
                  </div>
                  {isSearchFocused && (
                      <p className="mt-1.5 px-1 text-[11px] leading-snug text-gray-400 break-words whitespace-normal">
                          {t('de_searchHint')}
                      </p>
                  )}
              </div>
          </header>

          <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar">
               {searchChips.length > 0 && (
                 <div className="mb-4 flex flex-wrap items-center gap-2 min-w-0">
                   {searchChips.map((chip, chipIdx) => (
                     <span
                       key={`${chip}-${chipIdx}`}
                       className="inline-flex items-center min-h-[40px] max-w-full rounded-full bg-gold-500/15 border border-gold-500/45 pl-3 pr-1 text-xs font-semibold text-gold-200 leading-snug"
                     >
                       <span className="break-words whitespace-normal min-w-0 py-1">{chip}</span>
                       <button
                         type="button"
                         onClick={() => removeSearchChip(chipIdx)}
                         aria-label={`${t('de_removeFilter')}: ${chip}`}
                         className="ml-1 min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-full text-gold-300 hover:text-white hover:bg-gold-500/25 transition"
                       >
                         <X size={14} />
                       </button>
                     </span>
                   ))}
                   <button
                     type="button"
                     onClick={clearAllSearch}
                     className="min-h-[40px] px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-gray-600 text-xs font-semibold text-gray-200 transition whitespace-nowrap"
                   >
                     {t('de_clearAllFilters')}
                   </button>
                 </div>
               )}
               {activeCollection === 'manpower' && (
                 <div className="mb-4 flex flex-wrap items-center gap-2">
                   <button
                     type="button"
                     onClick={() => setManpowerCreditFilter('ALL')}
                     className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                       manpowerCreditFilter === 'ALL'
                         ? 'bg-gold-500 text-black border-gold-400'
                         : 'bg-military-900 text-gray-300 border-gray-700 hover:border-gray-500'
                     }`}
                   >
                     {t('vf_all')}
                   </button>
                   <button
                     type="button"
                     onClick={() => setManpowerCreditFilter('CREDIT')}
                     className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                       manpowerCreditFilter === 'CREDIT'
                         ? 'bg-amber-400 text-black border-amber-300'
                         : 'bg-military-900 text-amber-300 border-amber-500/40 hover:border-amber-400'
                     }`}
                   >
                     {t('ce_creditEaterTitle')}
                   </button>
                   {hasCancelledManpowerInMonth && (
                     <button
                       type="button"
                       onClick={() => setManpowerCreditFilter('CANCELLED')}
                       className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                         manpowerCreditFilter === 'CANCELLED'
                           ? 'bg-gray-200 text-black border-gray-100'
                           : 'bg-military-900 text-gray-300 border-gray-600 hover:border-gray-400'
                       }`}
                     >
                       {t('de_filterCancelledCredit')}
                     </button>
                   )}
                   {manpowerCreditFilter === 'CREDIT' && (
                     <label className="ml-auto inline-flex items-center gap-2 min-h-[38px] px-3 py-1.5 rounded-lg bg-military-900 border border-amber-500/35 text-xs font-semibold text-amber-200 cursor-pointer select-none">
                       <input
                         type="checkbox"
                         checked={showAllCreditMonths}
                         onChange={(e) => setShowAllCreditMonths(e.target.checked)}
                         className="accent-amber-400 w-4 h-4 cursor-pointer"
                       />
                       <span>{t('de_allMonthsToggle')}</span>
                     </label>
                   )}
                 </div>
               )}
               {activeCollection === 'manpower' && (
                 <div className="mb-6 bg-military-900 border border-amber-500/40 rounded-xl overflow-hidden shadow-lg">
                   <button
                     type="button"
                     onClick={() => setShowManpowerDiagnostics(prev => !prev)}
                     className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-amber-950/30 hover:bg-amber-950/50 transition text-left"
                   >
                     <div className="flex items-center gap-2 flex-wrap">
                       <AlertTriangle size={18} className="text-amber-400 shrink-0" />
                       <span className="font-bold text-sm text-white">{t('manpowerDataCheckTitle')}</span>
                       <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-900/50 border border-red-500/40 text-red-200 font-bold">
                         {t('crossMonthBadge')}: {manpowerIssues.crossMonthRecords.length}
                       </span>
                       <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-900/50 border border-amber-500/40 text-amber-200 font-bold">
                         {t('duplicate')}: {manpowerIssues.duplicateGroups.length}
                       </span>
                     </div>
                     {showManpowerDiagnostics ? <ChevronUp size={18} className="text-gray-400 shrink-0" /> : <ChevronDown size={18} className="text-gray-400 shrink-0" />}
                   </button>

                   {showManpowerDiagnostics && (
                     <div className="p-4 space-y-4 border-t border-white/10">
                       <div>
                         <h4 className="text-xs font-bold uppercase tracking-wider text-red-300 mb-2">
                           {t('crossMonthRecordsTitle')} ({manpowerIssues.crossMonthRecords.length})
                         </h4>
                         {manpowerIssues.crossMonthRecords.length === 0 ? (
                           <p className="text-xs text-green-400/90">{t('noCrossMonthFound')}</p>
                         ) : (
                           <div className="space-y-2 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                             {manpowerIssues.crossMonthRecords.map(({ member, reason }) => (
                               <div key={`cross-${member.id}`} className="bg-slate-900/80 border border-red-500/30 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                 <div className="min-w-0">
                                   <div className="flex items-center gap-2 flex-wrap">
                                     <span className="font-bold text-white">{member.firstName} {member.lastName}</span>
                                     <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-900/60 text-red-200 font-bold">{getIssueReasonLabel(reason)}</span>
                                   </div>
                                   <div className="text-gray-400 font-mono text-[11px] mt-0.5">
                                     {member.startDate || '--'} → {member.endDate || '--'} • {Number(member.amount || 0).toLocaleString()} {t('birr')} • ID: {member.id}
                                   </div>
                                 </div>
                                 <div className="flex items-center gap-1.5 shrink-0">
                                   <button type="button" onClick={() => handleEdit(member)} className="px-2.5 py-1 bg-blue-900/40 hover:bg-blue-700 text-blue-200 rounded font-bold flex items-center gap-1 transition">
                                     <Edit size={12} /> {t('edit')}
                                   </button>
                                   <button type="button" onClick={() => requestDelete(member.id)} className="px-2.5 py-1 bg-red-900/40 hover:bg-red-700 text-red-200 rounded font-bold flex items-center gap-1 transition">
                                     <Trash2 size={12} /> {t('delete')}
                                   </button>
                                 </div>
                               </div>
                             ))}
                           </div>
                         )}
                       </div>

                       <div className="border-t border-white/10 pt-3">
                         <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                           {t('possibleDuplicatesTitle')} ({manpowerIssues.duplicateGroups.length})
                         </h4>
                         {manpowerIssues.duplicateGroups.length === 0 ? (
                           <p className="text-xs text-green-400/90">{t('noDuplicatesFound')}</p>
                         ) : (
                           <div className="space-y-3 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                             {manpowerIssues.duplicateGroups.map((group, gIdx) => (
                               <div key={`dup-${group.monthKey}-${gIdx}`} className="bg-slate-900/80 border border-amber-500/30 rounded-lg p-2.5 space-y-1.5">
                                 <div className="flex items-center justify-between text-xs border-b border-white/5 pb-1">
                                   <span className="font-bold text-amber-300">{group.fullName}</span>
                                   <span className="font-mono text-[11px] text-gray-400">{formatMonthKeyLabel(group.monthKey)} ({group.members.length})</span>
                                 </div>
                                 {group.members.map((member) => (
                                   <div key={`dup-item-${member.id}`} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs py-1">
                                     <div className="text-gray-300 font-mono text-[11px]">
                                       {member.startDate || '--'} → {member.endDate || '--'} • {t(member.type)} • {Number(member.amount || 0).toLocaleString()} {t('birr')} • ID: {member.id}
                                     </div>
                                     <div className="flex items-center gap-1.5 shrink-0">
                                       <button type="button" onClick={() => handleEdit(member)} className="px-2 py-1 bg-blue-900/40 hover:bg-blue-700 text-blue-200 rounded font-bold flex items-center gap-1 transition">
                                         <Edit size={12} /> {t('edit')}
                                       </button>
                                       <button type="button" onClick={() => requestDelete(member.id)} className="px-2 py-1 bg-red-900/40 hover:bg-red-700 text-red-200 rounded font-bold flex items-center gap-1 transition">
                                         <Trash2 size={12} /> {t('delete')}
                                       </button>
                                     </div>
                                   </div>
                                 ))}
                               </div>
                             ))}
                           </div>
                         )}
                       </div>
                     </div>
                   )}
                 </div>
               )}

               {filteredItems.length === 0 ? (
                   <div className="h-full flex flex-col items-center justify-center text-gray-500 opacity-60">
                       <Filter size={64} className="mb-4"/>
                       <p className="text-lg font-bold">{t('noRecordsFound')}</p>
                       <p className="text-sm">{t('changeQueryHint')}</p>
                   </div>
               ) : (
                   <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                       {filteredItems.map((item, idx) => {
                           const isManpower = activeCollection === 'manpower';
                           const mp = item as Manpower;
                           const mpIsPureCredit = isManpower && isCreditEater(mp);
                           const mpHasCreditPortion = isManpower && hasCreditPortion(mp) && !mpIsPureCredit;
                           const mpIsOnCredit = isManpower && isOnCredit(mp);
                           const mpIsCancelled = isManpower && isCreditCancelled(mp);
                           const mpCreditPeriod = mpHasCreditPortion ? getCreditPeriod(mp) : null;
                           const mpRateInfo = mpIsOnCredit && !mpIsCancelled ? getRateForMember(mp) : null;
                           const mpDays = mpIsOnCredit && !mpIsCancelled ? getCreditDays(mp, todayEth) : 0;
                           const mpAmount = mpRateInfo && mpRateInfo.rateKnown ? getCreditAmount(mp, mpRateInfo.rate, todayEth) : null;
                           const mpMergeCandidates = mpIsPureCredit && !isReadOnly ? findMergeablePaidSiblings(mp, data.manpower || []) : [];
                           const mpYM = isManpower ? (getEthiopianYearMonth(mp.startDate) || getEthiopianYearMonth(mp.endDate)) : '';

                           return (
                           <div key={item.id || idx} className="bg-military-900 border border-military-700 rounded-xl p-4 shadow-lg hover:border-gold-500/50 transition group flex flex-col relative">
                               <div className="flex justify-between items-start mb-3 border-b border-white/5 pb-2 gap-2">
                                   <div className="min-w-0 flex flex-wrap items-center gap-2">
                                       <div className="font-mono text-[10px] text-gray-500 truncate" title={item.id}>ID: {item.id}</div>
                                       {isManpower && manpowerCreditFilter === 'CREDIT' && showAllCreditMonths && mpYM && (
                                           <span className="px-2 py-0.5 rounded bg-slate-800 border border-gray-600 text-[11px] font-semibold text-gray-200 leading-snug">
                                               {formatMonthKeyLabel(mpYM)}
                                           </span>
                                       )}
                                   </div>
                                   <div className="flex gap-1 shrink-0">
                                       <button onClick={() => handleEdit(item)} className="p-1.5 text-blue-400 hover:bg-blue-900/30 rounded transition"><Edit size={14}/></button>
                                       <button onClick={() => requestDelete(item.id)} className="p-1.5 text-red-400 hover:bg-red-900/30 rounded transition"><Trash2 size={14}/></button>
                                   </div>
                               </div>
                               
                               <div className="flex-1 space-y-1.5 mb-2 overflow-hidden">
                                   {(() => {
                                       const displayFields = getDisplayFields(item);
                                       const shownKeys = new Set(displayFields.map(([k]) => k));
                                       return (
                                           <>
                                               {displayFields.map(([key, val]) => {
                                                   const refundLabel =
                                                       activeCollection === 'refunds' && key === 'manpowerId'
                                                           ? getRefundManpowerLabel(val)
                                                           : null;
                                                   return (
                                                       <div key={key} className="grid grid-cols-3 gap-2 text-xs">
                                                           <span className="text-gray-500 font-bold uppercase truncate text-[10px] pt-0.5">
                                                               {getFieldLabel(key, activeCollection)}
                                                           </span>
                                                           <span
                                                               className={`col-span-2 text-gray-300 ${
                                                                   refundLabel ? 'break-words whitespace-normal leading-snug' : 'truncate font-mono'
                                                               }`}
                                                           >
                                                               {refundLabel ?? getFieldValue(key, val, item, activeCollection)}
                                                           </span>
                                                       </div>
                                                   );
                                               })}
                                               {renderCardDetailsRow(item, shownKeys, mpIsPureCredit)}
                                           </>
                                       );
                                   })()}
                               </div>

                               {mpIsCancelled && (
                                   <div className="mt-2 pt-3 border-t border-white/10 space-y-2.5">
                                       <div className="flex flex-wrap items-center gap-2">
                                           <span className="px-2 py-1 rounded bg-gray-800 text-gray-200 border border-gray-600 text-xs font-semibold leading-snug">
                                               {t('de_cancelledWithDate').replace('{date}', mp.creditCancelledAt ? formatEthiopianDate(mp.creditCancelledAt, language) : '—')}
                                           </span>
                                       </div>
                                       <div className="flex flex-wrap gap-2">
                                           <button
                                               type="button"
                                               onClick={() => openConfirmPaymentModal(mp)}
                                               className="min-h-[40px] flex-1 px-3 py-2 rounded-lg bg-gold-500 hover:bg-gold-600 text-black text-xs font-bold transition leading-snug"
                                           >
                                               {t('de_confirmPayment')}
                                           </button>
                                           <button
                                               type="button"
                                               onClick={() => handleRestoreCancellation(mp)}
                                               className="min-h-[40px] flex-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-gray-200 border border-gray-500 text-xs font-bold transition leading-snug"
                                           >
                                               {t('de_restoreCancellation')}
                                           </button>
                                       </div>
                                   </div>
                               )}

                               {mpIsOnCredit && !mpIsCancelled && (
                                   <div className="mt-2 pt-3 border-t border-amber-500/30 space-y-2.5">
                                       <div className="flex flex-wrap items-center gap-2">
                                           <span className="px-2 py-0.5 rounded bg-amber-900/50 text-amber-300 border border-amber-500/40 text-xs font-semibold leading-snug">
                                               {t('ce_badgeCredit')}
                                           </span>
                                           <span className="text-xs text-amber-100 leading-snug break-words">
                                               {mpHasCreditPortion && mpCreditPeriod
                                                   ? (mpRateInfo?.rateKnown && mpRateInfo.rate !== null && mpAmount !== null
                                                       ? t('de_creditPortionLine')
                                                           .replace('{start}', mpCreditPeriod.start)
                                                           .replace('{end}', mpCreditPeriod.end || '—')
                                                           .replace('{days}', String(mpDays))
                                                           .replace('{rate}', formatRateDisplay(mpRateInfo.rate))
                                                           .replace('{amount}', mpAmount.toLocaleString())
                                                       : t('de_creditPortionLineUnknown')
                                                           .replace('{start}', mpCreditPeriod.start)
                                                           .replace('{end}', mpCreditPeriod.end || '—')
                                                           .replace('{days}', String(mpDays)))
                                                   : (mpRateInfo?.rateKnown && mpRateInfo.rate !== null && mpAmount !== null
                                                       ? t('de_creditCalcLine')
                                                           .replace('{days}', String(mpDays))
                                                           .replace('{rate}', formatRateDisplay(mpRateInfo.rate))
                                                           .replace('{amount}', mpAmount.toLocaleString())
                                                       : t('ce_rateUnknown'))}
                                           </span>
                                       </div>
                                       <div className="flex flex-wrap gap-2">
                                           <button
                                               type="button"
                                               onClick={() => openConfirmPaymentModal(mp)}
                                               className="min-h-[40px] flex-1 px-3 py-2 rounded-lg bg-gold-500 hover:bg-gold-600 text-black text-xs font-bold transition leading-snug"
                                           >
                                               {t('de_confirmPayment')}
                                           </button>
                                           <button
                                               type="button"
                                               onClick={() => openCancelCreditModal(mp)}
                                               className="min-h-[40px] flex-1 px-3 py-2 rounded-lg bg-transparent hover:bg-red-950/60 text-red-300 border border-red-500/70 text-xs font-bold transition leading-snug"
                                           >
                                               {t('de_cancelCredit')}
                                           </button>
                                       </div>
                                   </div>
                               )}

                               {mpMergeCandidates.length > 0 && (
                                   <div className="mt-2 pt-2 border-t border-white/10">
                                       <button
                                           type="button"
                                           onClick={() => openMergeCreditDialog(mp)}
                                           className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-amber-950/40 hover:bg-amber-900/50 text-amber-200 border border-amber-500/45 text-xs font-bold transition flex items-center justify-center gap-2 leading-snug"
                                       >
                                           <ArrowRightLeft size={14} className="shrink-0" />
                                           <span>{t('de_mergeCreditLink')}</span>
                                       </button>
                                   </div>
                               )}
                           </div>
                           );
                       })}
                   </div>
               )}
          </div>
      </main>

      {editingId && (
          <div className="fixed inset-0 z-[150] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in arms-modal-backdrop">
               <div className="bg-slate-900 border border-blue-500 rounded-xl shadow-2xl w-full max-w-2xl h-[85vh] flex flex-col overflow-hidden arms-modal-panel">
                   <div className="p-4 sm:p-5 border-b border-gray-700 flex justify-between items-center bg-military-800 rounded-t-xl shrink-0 gap-2">
                       <h3 className="text-white font-bold text-lg flex items-center gap-2 min-w-0 break-words"><Edit size={20} className="text-blue-500 shrink-0"/> {t('editRecord')}</h3>
                       <button type="button" onClick={() => { setEditingId(null); setEditForm({}); }} aria-label={t('close')} className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/10 shrink-0 transition"><X size={24}/></button>
                   </div>
                   
                   <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 custom-scrollbar bg-slate-900">
                       <div className="bg-blue-900/20 border border-blue-500/30 p-3 rounded text-blue-300 text-xs flex gap-2 items-center mb-4">
                           <AlertTriangle size={16} className="shrink-0"/> <span className="break-words min-w-0">{t('dbEditCaution')}</span>
                       </div>

                       {Object.keys(editForm)
                           .filter((key) => {
                               if (activeCollection === 'refunds' && (key === 'manpowerId' || key === 'originalEndDate')) return false;
                               if (activeCollection === 'manpower' && ['savedAsNew', 'creditStartDate', 'creditEndDate', 'creditCancelledAt', 'creditCancelNote'].includes(key)) return false;
                               return true;
                           })
                           .map((key) => (
                           <div key={key} className="space-y-1">
                               <label className="text-xs text-gray-400 font-bold uppercase ml-1 block">
                                   {getFieldLabel(key, activeCollection)}
                               </label>
                               {renderEditControl(key)}
                           </div>
                       ))}

                       {activeCollection === 'manpower' &&
                           editingSavedMember &&
                           (canStartCredit(editingSavedMember, todayEth, data.refunds || [], data.manpower || [], isReadOnly) ||
                               (hasCreditPortion(editingSavedMember) && Number(editingSavedMember.amount) > 0 && !isReadOnly)) && (
                               <StartCreditSection
                                   source={editingSavedMember}
                                   data={data}
                                   todayEthiopian={todayEth}
                                   onStartCredit={handleConfirmContinueCredit}
                                   onClearCreditDates={handleClearCreditDates}
                               />
                           )}
                   </div>

                   <div className="px-4 py-2.5 border-t border-gray-700 bg-military-800 rounded-b-xl space-y-2 shrink-0">
                       {editError && (
                           <div className="bg-red-950/70 border border-red-500/60 text-red-200 px-3 py-2 rounded text-xs font-bold flex items-center gap-2">
                               <AlertTriangle size={16} className="text-red-400 shrink-0" />
                               <span className="break-words min-w-0">{editError}</span>
                           </div>
                       )}
                       <div className="flex flex-wrap items-center justify-end gap-2">
                           <button type="button" onClick={() => { setEditingId(null); setEditForm({}); setEditError(''); }} className="min-h-[40px] px-3 py-2 text-sm text-gray-300 hover:text-white bg-slate-900/60 hover:bg-white/10 border border-gray-600 rounded font-bold whitespace-nowrap transition">{t('cancel')}</button>
                           <button type="button" onClick={handleSave} className="min-h-[40px] bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-4 text-sm rounded shadow-lg transition flex items-center gap-1.5 whitespace-nowrap shrink-0">
                               <Save size={16} className="shrink-0"/> {t('saveChanges')}
                           </button>
                       </div>
                   </div>
               </div>
          </div>
      )}

    </div>
  );
};

export default DataEditor;

