
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { getDB, addItem, smartUpsertItem, findPotentialMatch, isCommitteeMemberExpired, isRefundForManpower, isManpowerInMonth } from '../services/db';
import { Command, CommitteeMember, Manpower, MarketBuyerRecord, Refund, RANK_OPTIONS, MEASUREMENT_OPTIONS } from '../types';
import { getCurrentEthiopianDate, getDaysInEthiopianMonth, calculateEthiopianAbsentDays, addDaysToEthiopianDate, formatEthiopianDate } from '../services/ethiopianDate';
import EthiopianDatePicker from '../components/EthiopianDatePicker';
import DataTools from '../components/DataTools';
import { ShoppingCart, Briefcase, Layers, RotateCcw, CheckCircle, Plus, X, Search, ChevronDown, Lock, AlertCircle } from 'lucide-react';
import CustomSelect from '../components/CustomSelect';
import { formatRankDisplay } from '../components/GroupedRankSelect';
import { useDropdownPosition } from '../components/useDropdownPosition';
import SmartInput from '../components/SmartInput';
import DuplicateResolutionModal from '../components/DuplicateResolutionModal';
import { useLanguage } from '../contexts/LanguageContext';
import { useDate } from '../contexts/DateContext';

const SELECTED_BUYERS_STORAGE_KEY = 'arms_selected_market_buyers';

const Expenditure: React.FC = () => {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<'market' | 'wage' | 'other' | 'refund'>('market');
  const [msg, setMsg] = useState('');
  const [forceUpdate, setForceUpdate] = useState(0);
  const { t, language } = useLanguage();
  const { month: selectedMonth, year: selectedYear } = useDate();

  React.useEffect(() => {
    const handleDataRefreshed = () => setForceUpdate(prev => prev + 1);
    window.addEventListener('arms_data_refreshed', handleDataRefreshed);
    return () => window.removeEventListener('arms_data_refreshed', handleDataRefreshed);
  }, []);

  const dbSnapshot = getDB();
  const committeeRoleMode: 'mixed' | 'strict' = dbSnapshot.committeeRoleMode === 'strict' ? 'strict' : 'mixed';
  const activeCommitteeMembers = (dbSnapshot.committeeMembers || []).filter(m => !isCommitteeMemberExpired(m));
  const visibleMembers = committeeRoleMode === 'strict'
    ? activeCommitteeMembers.filter(m => m.role === 'ገዥ')
    : [...activeCommitteeMembers].sort((a, b) => (a.role === 'ገዥ' ? 0 : 1) - (b.role === 'ገዥ' ? 0 : 1));
  const visibleMemberIdsKey = visibleMembers.map(m => m.id).join('|');

  const [newBuyerName, setNewBuyerName] = useState('');
  const [isBuyerDropdownOpen, setIsBuyerDropdownOpen] = useState(false);
  const [buyerSearchQuery, setBuyerSearchQuery] = useState('');
  const buyerDropdownRef = React.useRef<HTMLDivElement>(null);
  const buyerMenuRef = React.useRef<HTMLDivElement>(null);
  const { position: buyerPortalPos } = useDropdownPosition({
    isOpen: isBuyerDropdownOpen,
    triggerRef: buyerDropdownRef,
    menuRef: buyerMenuRef,
    recalcKey: buyerSearchQuery,
  });
  const [selectedBuyerIds, setSelectedBuyerIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SELECTED_BUYERS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      const validIds = new Set(visibleMembers.map(m => m.id));
      return parsed.filter((id: unknown): id is string => typeof id === 'string' && validIds.has(id));
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    const currentDb = getDB();
    const currentMode: 'mixed' | 'strict' = currentDb.committeeRoleMode === 'strict' ? 'strict' : 'mixed';
    const currentActive = (currentDb.committeeMembers || []).filter(m => !isCommitteeMemberExpired(m));
    const currentVisible = currentMode === 'strict'
      ? currentActive.filter(m => m.role === 'ገዥ')
      : currentActive;
    const validIds = new Set(currentVisible.map(m => m.id));
    setSelectedBuyerIds(prev => {
      const filtered = prev.filter(id => validIds.has(id));
      if (filtered.length !== prev.length) {
        try {
          localStorage.setItem(SELECTED_BUYERS_STORAGE_KEY, JSON.stringify(filtered));
        } catch {}
        return filtered;
      }
      return prev;
    });
  }, [forceUpdate, visibleMemberIdsKey]);

  const toggleBuyer = (id: string) => {
    setSelectedBuyerIds(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      try {
        localStorage.setItem(SELECTED_BUYERS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleAddBuyer = () => {
    const trimmed = newBuyerName.trim();
    if (!trimmed) return;
    const existing = activeCommitteeMembers.find(
      m => m.fullName.trim().toLowerCase() === trimmed.toLowerCase() && m.role === 'ገዥ'
    );
    if (existing) {
      setNewBuyerName('');
      return;
    }
    const newMember: CommitteeMember = {
      id: Math.random().toString(36).substr(2, 9),
      fullName: trimmed,
      role: 'ገዥ',
    };
    addItem('committeeMembers', newMember);
    setNewBuyerName('');
    setForceUpdate(p => p + 1);
  };

  React.useEffect(() => {
    const handleBuyerOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (buyerDropdownRef.current?.contains(target)) return;
      if (buyerMenuRef.current?.contains(target)) return;
      setIsBuyerDropdownOpen(false);
      setBuyerSearchQuery('');
    };
    document.addEventListener('mousedown', handleBuyerOutsideClick);
    document.addEventListener('touchstart', handleBuyerOutsideClick, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleBuyerOutsideClick);
      document.removeEventListener('touchstart', handleBuyerOutsideClick);
    };
  }, []);

  React.useEffect(() => {
    if (activeTab !== 'market') {
      setIsBuyerDropdownOpen(false);
      setBuyerSearchQuery('');
    }
  }, [activeTab]);

  // Read deep link 'tab' query parameter (e.g. #/expenditure?tab=market)
  React.useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    const validTabs: Array<'market' | 'wage' | 'other' | 'refund'> = ['market', 'wage', 'other', 'refund'];
    if (tabParam && validTabs.includes(tabParam as any)) {
      setActiveTab(tabParam as any);
    }
  }, [location.search]);

  // Sync form dates with selected global date context
  React.useEffect(() => {
    if (selectedYear && selectedMonth) {
      const defaultDate = (() => {
        const current = getCurrentEthiopianDate();
        const [cY, cM, cD] = current.split('-');
        if (selectedYear === cY && selectedMonth === cM) {
          return current;
        }
        return `${selectedYear}-${selectedMonth}-01`;
      })();

      setMarketForm(prev => ({
        ...prev,
        date: defaultDate
      }));

      setWageForm(prev => ({
        ...prev,
        date: defaultDate
      }));

      setOtherForm(prev => ({
        ...prev,
        date: defaultDate
      }));

      setRefundForm(prev => (
        editingRefundId ? prev : { ...prev, stopDate: defaultDate }
      ));
    }
  }, [selectedYear, selectedMonth]);

  const [dupModal, setDupModal] = useState<{isOpen: boolean, reason: string, item: any}>({ isOpen: false, reason: '', item: null });

  const [marketForm, setMarketForm] = useState({
    itemName: '', measurement: '', amount: 0, singlePrice: 0, description: '', 
    date: getCurrentEthiopianDate()
  });

  const [wageForm, setWageForm] = useState({
    workerName: '', workerPosition: '', amount: 0, description: '', 
    date: getCurrentEthiopianDate()
  });

  const [otherForm, setOtherForm] = useState({
    reason: '', amount: 0, description: '', 
    date: getCurrentEthiopianDate()
  });

  const [refundForm, setRefundForm] = useState({
    manpowerId: '', firstName: '', lastName: '', rank: '', command: '' as Command, amount: 0,
    stopDate: getCurrentEthiopianDate(), returnDate: '', originalEndDate: '', description: ''
  });
  const [selectedManpowerId, setSelectedManpowerId] = useState('');
  const [editingRefundId, setEditingRefundId] = useState<string | null>(null);
  const [previousRefundAmount, setPreviousRefundAmount] = useState<number | null>(null);
  const [refundSearchQuery, setRefundSearchQuery] = useState('');
  const [isPersonDropdownOpen, setIsPersonDropdownOpen] = useState(false);
  const [refundError, setRefundError] = useState('');
  const personDropdownRef = React.useRef<HTMLDivElement>(null);
  const personMenuRef = React.useRef<HTMLDivElement>(null);
  const { position: personPortalPos } = useDropdownPosition({
    isOpen: isPersonDropdownOpen,
    triggerRef: personDropdownRef,
    menuRef: personMenuRef,
    recalcKey: refundSearchQuery,
  });

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (personDropdownRef.current?.contains(target)) return;
      if (personMenuRef.current?.contains(target)) return;
      setIsPersonDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const getDefaultRefundStopDate = () => {
    if (selectedYear && selectedMonth) {
      const current = getCurrentEthiopianDate();
      const [cY, cM] = current.split('-');
      if (selectedYear === cY && selectedMonth === cM) return current;
      return `${selectedYear}-${selectedMonth}-01`;
    }
    return getCurrentEthiopianDate();
  };

  const refundCandidates = React.useMemo(() => {
    const allManpower = dbSnapshot.manpower || [];
    const allRefunds = dbSnapshot.refunds || [];
    const openRefunds = allRefunds.filter(r => !(r.returnDate && r.returnDate.trim() !== ''));

    const seenIds = new Set<string>();
    const candidates: Manpower[] = [];

    // 1. Selected month's manpower
    allManpower.forEach(m => {
      if (isManpowerInMonth(m, selectedYear, selectedMonth)) {
        if (!seenIds.has(m.id)) {
          seenIds.add(m.id);
          candidates.push(m);
        }
      }
    });

    // 2. Anyone with an open absence from an earlier (or any) month
    openRefunds.forEach(r => {
      const matched = allManpower.find(m => isRefundForManpower(r, m));
      if (matched && !seenIds.has(matched.id)) {
        seenIds.add(matched.id);
        candidates.push(matched);
      }
    });

    return candidates.sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
    );
  }, [dbSnapshot.manpower, dbSnapshot.refunds, selectedYear, selectedMonth]);

  const selectedMember = React.useMemo(
    () => (dbSnapshot.manpower || []).find(m => m.id === selectedManpowerId) || null,
    [dbSnapshot.manpower, selectedManpowerId]
  );

  const getOpenRefundForMember = (member: Manpower): Refund | undefined => {
    return (dbSnapshot.refunds || []).find(
      r => isRefundForManpower(r, member) && !(r.returnDate && r.returnDate.trim() !== '')
    );
  };

  const filteredRefundCandidates = React.useMemo(() => {
    const q = refundSearchQuery.trim().toLowerCase();
    if (!q) return refundCandidates;
    return refundCandidates.filter(m => {
      const fullName = `${m.firstName} ${m.lastName}`.toLowerCase();
      const rankLabel = formatRankDisplay(m.rank, m.command, t).toLowerCase();
      const cmdLabel = (t(m.command) || '').toLowerCase();
      return fullName.includes(q) || rankLabel.includes(q) || cmdLabel.includes(q);
    });
  }, [refundCandidates, refundSearchQuery, t]);

  const handleSelectManpower = (member: Manpower) => {
    const openRefund = getOpenRefundForMember(member);
    setSelectedManpowerId(member.id);
    setRefundSearchQuery(`${member.firstName} ${member.lastName}`);
    setIsPersonDropdownOpen(false);
    setRefundError('');

    if (openRefund) {
      setEditingRefundId(openRefund.id);
      setPreviousRefundAmount(Number(openRefund.amount) || 0);
      setRefundForm({
        manpowerId: member.id,
        firstName: member.firstName,
        lastName: member.lastName,
        rank: member.rank,
        command: member.command,
        amount: Number(openRefund.amount) || 0,
        stopDate: openRefund.stopDate,
        returnDate: '',
        originalEndDate: openRefund.originalEndDate || member.endDate,
        description: openRefund.description || ''
      });
    } else {
      setEditingRefundId(null);
      setPreviousRefundAmount(null);
      setRefundForm({
        manpowerId: member.id,
        firstName: member.firstName,
        lastName: member.lastName,
        rank: member.rank,
        command: member.command,
        amount: 0,
        stopDate: getDefaultRefundStopDate(),
        returnDate: '',
        originalEndDate: member.endDate,
        description: ''
      });
    }
  };

  const handleClearSelectedManpower = () => {
    setSelectedManpowerId('');
    setEditingRefundId(null);
    setPreviousRefundAmount(null);
    setRefundSearchQuery('');
    setRefundError('');
    setRefundForm({
      manpowerId: '',
      firstName: '',
      lastName: '',
      rank: '',
      command: '' as Command,
      amount: 0,
      stopDate: getDefaultRefundStopDate(),
      returnDate: '',
      originalEndDate: '',
      description: ''
    });
  };

  const absentDaysCount = React.useMemo(() => {
    if (!refundForm.stopDate || !refundForm.returnDate) return null;
    return calculateEthiopianAbsentDays(refundForm.stopDate, refundForm.returnDate);
  }, [refundForm.stopDate, refundForm.returnDate]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = Math.random().toString(36).substr(2, 9);
    
    let collection: any = '';
    let itemToSave: any = null;

    if (activeTab === 'market') {
        collection = 'expenses';
        const seenBuyers = new Set<string>();
        const selectedBuyers: MarketBuyerRecord[] = [];
        visibleMembers
          .filter(m => selectedBuyerIds.includes(m.id))
          .forEach(m => {
            const name = m.fullName.trim();
            const role = (m.role || '').trim();
            if (!name) return;
            const dedupKey = `${name.toLowerCase()}|${role.toLowerCase()}`;
            if (seenBuyers.has(dedupKey)) return;
            seenBuyers.add(dedupKey);
            selectedBuyers.push(role ? { name, role } : { name });
          });
        itemToSave = {
          id,
          category: 'Market',
          ...marketForm,
          ...(selectedBuyers.length > 0 ? { buyers: selectedBuyers } : {})
        };
    } else if (activeTab === 'wage') {
        collection = 'expenses';
        itemToSave = { id, category: 'Wage', ...wageForm };
    } else if (activeTab === 'other') {
        collection = 'expenses';
        itemToSave = { id, category: 'Other', ...otherForm };
    } else if (activeTab === 'refund') {
        if (!selectedManpowerId || !selectedMember) {
          setRefundError(t('selectPersonRequiredError'));
          return;
        }
        if (refundForm.returnDate && refundForm.returnDate.trim() !== '') {
          const days = calculateEthiopianAbsentDays(refundForm.stopDate, refundForm.returnDate);
          if (days === null) {
            setRefundError(t('returnDateAfterStopError'));
            return;
          }
        }
        setRefundError('');
        collection = 'refunds';
        itemToSave = {
          id: editingRefundId || id,
          manpowerId: selectedMember.id,
          firstName: selectedMember.firstName,
          lastName: selectedMember.lastName,
          rank: selectedMember.rank,
          command: selectedMember.command,
          amount: Number(refundForm.amount),
          stopDate: refundForm.stopDate,
          originalEndDate: refundForm.originalEndDate || selectedMember.endDate,
          description: refundForm.description,
          ...(refundForm.returnDate && refundForm.returnDate.trim() !== ''
            ? { returnDate: refundForm.returnDate }
            : {})
        };
        saveItem(collection, itemToSave, false);
        return;
    }

    const check = findPotentialMatch(collection, itemToSave);
    if (check.found) {
        setDupModal({ isOpen: true, reason: check.reason, item: itemToSave });
        return; 
    }

    saveItem(collection, itemToSave, false);
  };

  const saveItem = (collection: any, item: any, forceNew: boolean) => {
      smartUpsertItem(collection, item, forceNew);
      setMsg(t('successTitle'));
      
      // Reset logic - Preserve Sticky Fields (Date, Measurement for Market)
      if (activeTab === 'market') {
          setMarketForm(p => ({ 
              ...p, 
              itemName: '', 
              amount: 0, 
              singlePrice: 0, 
              description: '' 
              // measurement and date preserved
          }));
      }
      else if (activeTab === 'wage') {
          setWageForm(p => ({ 
              ...p, 
              workerName: '', 
              workerPosition: '',
              amount: 0, 
              description: '' 
              // date preserved
          }));
      }
      else if (activeTab === 'other') {
          setOtherForm(p => ({ 
              ...p, 
              reason: '', 
              amount: 0, 
              description: '' 
              // date preserved
          }));
      }
      else if (activeTab === 'refund') {
          setSelectedManpowerId('');
          setEditingRefundId(null);
          setPreviousRefundAmount(null);
          setRefundSearchQuery('');
          setRefundError('');
          setRefundForm({
              manpowerId: '',
              firstName: '',
              lastName: '',
              rank: '',
              command: '' as Command,
              amount: 0,
              stopDate: getDefaultRefundStopDate(),
              returnDate: '',
              originalEndDate: '',
              description: ''
          });
      }

      setForceUpdate(p => p + 1);
      setTimeout(() => setMsg(''), 3000);
      setDupModal({ isOpen: false, reason: '', item: null });
  };

  const getDbKey = () => {
      if (activeTab === 'refund') return 'refunds';
      return 'expenses';
  };

  const getCurrentData = () => {
      const db = getDB();
      const filterPrefix = `${selectedYear}-${selectedMonth}`;

      if (activeTab === 'refund') return db.refunds.filter(r => r.stopDate && r.stopDate.startsWith(filterPrefix));
      
      const filteredExpenses = db.expenses.filter(e => e.date && e.date.startsWith(filterPrefix));
      
      if (activeTab === 'market') return filteredExpenses.filter(e => e.category === 'Market');
      if (activeTab === 'wage') return filteredExpenses.filter(e => e.category === 'Wage');
      if (activeTab === 'other') return filteredExpenses.filter(e => e.category === 'Other');
      
      return filteredExpenses;
  };

  const InputClass = "w-full bg-slate-800 border border-military-700 rounded-lg p-3 text-white focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500 transition mb-4 placeholder-gray-600";
  const LabelClass = "block text-gray-400 text-xs font-bold uppercase tracking-wider mb-2";

  const TABS = [
    { id: 'market', label: t('market'), icon: ShoppingCart },
    { id: 'wage', label: t('wage'), icon: Briefcase },
    { id: 'other', label: t('operationalExpense'), icon: Layers },
    { id: 'refund', label: t('refunds'), icon: RotateCcw },
  ];

  return (
    <div className="max-w-5xl mx-auto pb-12">
      <DuplicateResolutionModal 
        isOpen={dupModal.isOpen}
        matchReason={dupModal.reason}
        onMerge={() => saveItem(getDbKey(), dupModal.item, false)}
        onCreateNew={() => saveItem(getDbKey(), dupModal.item, true)}
        onCancel={() => setDupModal({isOpen: false, reason: '', item: null})}
      />

      {/* FIXED POPUP SUCCESS MESSAGE */}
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

      <div className="flex flex-row flex-wrap justify-between items-center mb-6 gap-6 border-b border-military-700 pb-6">
        <div className="w-full md:w-auto min-w-0">
            <h2 className="text-3xl text-gold-500 font-bold font-serif tracking-wide">{t('expenditureManagement')}</h2>
            <p className="text-gray-400 text-sm mt-1">{t('expenditureSubtitle')}</p>
        </div>
        <DataTools data={getCurrentData()} sectionName={activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} dbKey={getDbKey()} onImportSuccess={() => setForceUpdate(p => p + 1)}/>
      </div>
      
      {/* Mobile Nav */}
      <div className="md:hidden mb-6 relative z-30">
          <CustomSelect 
            value={activeTab}
            onChange={(val) => setActiveTab(val)}
            options={TABS.map(t => ({ value: t.id, label: t.label }))}
            className="w-full font-bold"
          />
      </div>

      {/* Desktop Nav */}
      <div className="hidden md:flex space-x-2 border-b border-military-700 overflow-x-auto scrollbar-hide pb-2 mb-8">
        {TABS.map((tab) => (
          <button 
            key={tab.id} 
            onClick={() => setActiveTab(tab.id as any)} 
            className={`flex items-center gap-2 px-6 py-3 rounded-t-xl font-bold uppercase text-sm tracking-wider transition-all duration-300 flex-none
            ${activeTab === tab.id 
                ? 'bg-gold-500 text-black shadow-[0_-5px_15px_rgba(212,175,55,0.2)]' 
                : 'bg-military-800/50 text-gray-400 hover:text-white hover:bg-military-800'
            }`}
          >
            <tab.icon size={18} />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="bg-military-800/50 backdrop-blur-sm p-8 rounded-2xl shadow-2xl border border-military-700 relative overflow-visible">
        {/* Decorative elements */}
        <div className="absolute top-0 left-0 w-32 h-32 bg-blue-900/10 rounded-full blur-3xl -z-10"></div>
        
        {activeTab === 'market' && (
          <div className="animate-in fade-in slide-in-from-right duration-300">
             <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2"><ShoppingCart className="text-red-400"/> {t('marketPurchase')}</h3>
             <div className="bg-red-900/20 border border-red-500/30 p-3 rounded mb-4 text-xs text-red-300">
                <strong>{t('marketMergeMsg')}</strong>
            </div>
             <label className={LabelClass}>{t('itemName')}</label>
             <SmartInput collection="expenses" field="itemName" required className={InputClass} value={marketForm.itemName} onChange={e => setMarketForm({...marketForm, itemName: e.target.value})} />
             
             <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div><label className={LabelClass}>{t('quantity')}</label><input required type="number" className={InputClass} value={marketForm.amount || ''} onChange={e => setMarketForm({...marketForm, amount: Number(e.target.value)})} placeholder="0" onFocus={(e) => e.target.select()} /></div>
                <div>
                    <label className={LabelClass}>{t('unit')}</label>
                    <CustomSelect 
                      value={marketForm.measurement}
                      onChange={val => setMarketForm({...marketForm, measurement: val})}
                      options={MEASUREMENT_OPTIONS.map(opt => ({ 
                        value: opt, 
                        label: opt === 'Others' ? t('otherMeasurement') : t(opt) 
                      }))}
                      placeholder={t('selectUnit')}
                    />
                </div>
                <div><label className={LabelClass}>{t('singlePrice')}</label><input required type="number" className={InputClass} value={marketForm.singlePrice || ''} onChange={e => setMarketForm({...marketForm, singlePrice: Number(e.target.value)})} placeholder="0" onFocus={(e) => e.target.select()} /></div>
             </div>
             <label className={LabelClass}>{t('date')}</label><EthiopianDatePicker className="mb-4" value={marketForm.date} onChange={val => setMarketForm({...marketForm, date: val})} />
             <div className="mb-4" ref={buyerDropdownRef}>
               <label className={LabelClass}>{t('whoWentToBuyLabel')}</label>
               <div className="relative">
                 <button
                   type="button"
                   onClick={() => {
                     if (isBuyerDropdownOpen) {
                       setIsBuyerDropdownOpen(false);
                       setBuyerSearchQuery('');
                     } else {
                       setIsBuyerDropdownOpen(true);
                     }
                   }}
                   className={`
                     w-full flex justify-between items-center text-left
                     bg-slate-800 border transition-all duration-300 rounded-lg px-4 py-3
                     text-sm font-medium shadow-sm relative overflow-hidden group
                     hover:border-gold-500/50 hover:shadow-[0_0_15px_rgba(212,175,55,0.1)]
                     ${isBuyerDropdownOpen ? 'border-gold-500 ring-1 ring-gold-500/50 text-white' : 'border-military-600 text-gray-200'}
                   `}
                 >
                   <div className="absolute inset-0 bg-gradient-to-r from-gold-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                   <span className="block truncate relative z-10 text-gray-400">
                     {t('selectOrSearchName')}
                   </span>
                   <ChevronDown
                     size={16}
                     className={`ml-2 text-gold-500 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${isBuyerDropdownOpen ? 'rotate-180 scale-110' : 'rotate-0'}`}
                   />
                 </button>

                 {isBuyerDropdownOpen && buyerPortalPos && typeof document !== 'undefined' && (() => {
                   const query = buyerSearchQuery.trim().toLowerCase();
                   const filteredMembers = query
                     ? visibleMembers.filter(m => (m.fullName || '').toLowerCase().includes(query))
                     : visibleMembers;

                   return createPortal(
                     <div
                       ref={buyerMenuRef}
                       style={{
                         position: 'fixed',
                         top: buyerPortalPos.top !== undefined ? `${buyerPortalPos.top}px` : undefined,
                         bottom: buyerPortalPos.bottom !== undefined ? `${buyerPortalPos.bottom}px` : undefined,
                         left: `${buyerPortalPos.left}px`,
                         width: `${buyerPortalPos.width}px`,
                         maxHeight: `${buyerPortalPos.maxHeight}px`,
                         zIndex: 9999
                       }}
                       className="bg-slate-900 border border-gold-500/30 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.85)] backdrop-blur-md overflow-hidden flex flex-col"
                     >
                       <div className="p-2 border-b border-gray-800 bg-slate-900/95 shrink-0">
                         <div className="relative">
                           <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                           <input
                             type="text"
                             value={buyerSearchQuery}
                             onChange={e => setBuyerSearchQuery(e.target.value)}
                             placeholder={t('searchNamePlaceholder')}
                             autoFocus
                             className="w-full bg-slate-800 border border-military-700 rounded-lg pl-8 pr-3 py-2 text-xs sm:text-sm text-white focus:border-gold-500 focus:outline-none placeholder-gray-500"
                           />
                         </div>
                       </div>

                       <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-thin scrollbar-thumb-gold-500/30 scrollbar-track-transparent p-1.5 space-y-1">
                         {filteredMembers.length > 0 ? (
                           filteredMembers.map((member) => {
                             const isChecked = selectedBuyerIds.includes(member.id);
                             return (
                               <label
                                 key={member.id}
                                 className={`flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer select-none transition ${
                                   isChecked
                                     ? 'bg-gold-500/15 border border-gold-500/50 text-white'
                                     : 'border border-transparent text-gray-300 hover:bg-white/5 hover:text-white'
                                 }`}
                               >
                                 <input
                                   type="checkbox"
                                   checked={isChecked}
                                   onChange={() => toggleBuyer(member.id)}
                                   className="w-4 h-4 rounded-none border border-gray-500 bg-slate-900 accent-gold-500 cursor-pointer shrink-0"
                                 />
                                 <span className="text-sm font-medium flex-1 min-w-0 truncate">
                                   {member.fullName}
                                 </span>
                                 {member.role && (
                                   <span className="text-xs text-gold-400/90 shrink-0">
                                     {member.role}
                                   </span>
                                 )}
                               </label>
                             );
                           })
                         ) : (
                           <div className="p-3 text-center text-xs text-gray-500 italic">
                             {visibleMembers.length === 0 ? t('noCommitteeMembersAvailable') : t('noMatchingMembers')}
                           </div>
                         )}
                       </div>

                       <div className="p-2 border-t border-gray-800 bg-black/30 flex gap-2 shrink-0">
                         <input
                           type="text"
                           className="flex-1 min-w-0 bg-slate-800 border border-military-700 rounded-lg px-3 py-2 text-xs sm:text-sm text-white focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500 transition placeholder-gray-500"
                           value={newBuyerName}
                           onChange={e => setNewBuyerName(e.target.value)}
                           onKeyDown={e => {
                             if (e.key === 'Enter') {
                               e.preventDefault();
                               handleAddBuyer();
                             }
                           }}
                           placeholder={t('addBuyerPlaceholder')}
                         />
                         <button
                           type="button"
                           onClick={handleAddBuyer}
                           className="px-3 sm:px-4 py-2 bg-military-700 hover:bg-gold-500 hover:text-black text-gold-400 font-bold text-xs uppercase tracking-wider rounded-lg border border-gold-500/30 transition flex items-center gap-1 shrink-0 cursor-pointer"
                         >
                           <Plus size={14} /> {t('add')}
                         </button>
                       </div>
                     </div>,
                     document.body
                   );
                 })()}
               </div>

               {selectedBuyerIds.length > 0 && (() => {
                 const selectedMembers = visibleMembers.filter(m => selectedBuyerIds.includes(m.id));
                 if (selectedMembers.length === 0) return null;
                 return (
                   <div className="flex flex-wrap gap-2 mt-2.5">
                     {selectedMembers.map((member) => (
                       <span
                         key={member.id}
                         className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-gold-500/15 border border-gold-500/50 text-white"
                       >
                         <span className="font-medium">
                           {member.role ? `${member.fullName} (${member.role})` : member.fullName}
                         </span>
                         <button
                           type="button"
                           onClick={() => toggleBuyer(member.id)}
                           aria-label={t('cancel')}
                           className="text-gray-300 hover:text-red-400 p-0.5 transition cursor-pointer"
                         >
                           <X size={13} />
                         </button>
                       </span>
                     ))}
                   </div>
                 );
               })()}
             </div>
             <label className={LabelClass}>{t('description')}</label><textarea className={InputClass} value={marketForm.description} onChange={e => setMarketForm({...marketForm, description: e.target.value})} />
          </div>
        )}

        {activeTab === 'wage' && (
          <div className="animate-in fade-in slide-in-from-right duration-300">
             <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2"><Briefcase className="text-blue-400"/> {t('wagePayment')}</h3>
             <label className={LabelClass}>{t('workerName')}</label>
             <SmartInput collection="expenses" field="workerName" required className={InputClass} value={wageForm.workerName} onChange={e => setWageForm({...wageForm, workerName: e.target.value})} />
             
             <label className={LabelClass}>{t('positionJob')}</label><input className={InputClass} value={wageForm.workerPosition} onChange={e => setWageForm({...wageForm, workerPosition: e.target.value})} />
             <label className={LabelClass}>{t('paymentAmount')}</label><input required type="number" className={InputClass} value={wageForm.amount || ''} onChange={e => setWageForm({...wageForm, amount: Number(e.target.value)})} onFocus={(e) => e.target.select()} />
             <label className={LabelClass}>{t('date')}</label><EthiopianDatePicker className="mb-4" value={wageForm.date} onChange={val => setWageForm({...wageForm, date: val})} />
             <label className={LabelClass}>{t('description')}</label><textarea className={InputClass} value={wageForm.description} onChange={e => setWageForm({...wageForm, description: e.target.value})} />
          </div>
        )}

        {activeTab === 'other' && (
            <div className="animate-in fade-in slide-in-from-right duration-300">
                <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2"><Layers className="text-purple-400"/> {t('operationalExpense')}</h3>
                <label className={LabelClass}>{t('reasonTitle')}</label>
                <SmartInput collection="expenses" field="reason" required className={InputClass} value={otherForm.reason} onChange={e => setOtherForm({...otherForm, reason: e.target.value})} />
                
                <label className={LabelClass}>{t('amountBirr')}</label><input required type="number" className={InputClass} value={otherForm.amount || ''} onChange={e => setOtherForm({...otherForm, amount: Number(e.target.value)})} onFocus={(e) => e.target.select()} />
                <label className={LabelClass}>{t('date')}</label><EthiopianDatePicker className="mb-4" value={otherForm.date} onChange={val => setOtherForm({...otherForm, date: val})} />
                <label className={LabelClass}>{t('description')}</label><textarea className={InputClass} value={otherForm.description} onChange={e => setOtherForm({...otherForm, description: e.target.value})} />
            </div>
        )}

        {activeTab === 'refund' && (
          <div className="animate-in fade-in slide-in-from-right duration-300">
             <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2"><RotateCcw className="text-orange-400"/> {t('refundIssuance')}</h3>

             {refundError && (
               <div className="mb-4 bg-red-900/30 border border-red-500/60 text-red-200 px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                 <AlertCircle size={16} className="text-red-400 shrink-0" />
                 <span>{refundError}</span>
               </div>
             )}

             {/* Searchable Manpower Dropdown */}
             <div className="mb-4 relative" ref={personDropdownRef}>
               <label className={LabelClass}>{t('selectPerson')}</label>
               <div className="relative">
                 <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                 <input
                   type="text"
                   className="w-full bg-slate-800 border border-military-700 rounded-lg py-3 pl-10 pr-16 text-white focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500 transition placeholder-gray-500"
                   placeholder={t('searchPersonPlaceholder')}
                   value={refundSearchQuery}
                   onFocus={() => setIsPersonDropdownOpen(true)}
                   onChange={(e) => {
                     const val = e.target.value;
                     setRefundSearchQuery(val);
                     setIsPersonDropdownOpen(true);
                     setRefundError('');
                     if (selectedMember && val !== `${selectedMember.firstName} ${selectedMember.lastName}`) {
                       setSelectedManpowerId('');
                       setEditingRefundId(null);
                       setPreviousRefundAmount(null);
                       setRefundForm(prev => ({
                         ...prev,
                         manpowerId: '',
                         firstName: '',
                         lastName: '',
                         rank: '',
                         command: '' as Command,
                         originalEndDate: '',
                         returnDate: ''
                       }));
                     }
                   }}
                 />
                 <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                   {(refundSearchQuery || selectedManpowerId) && (
                     <button
                       type="button"
                       onClick={handleClearSelectedManpower}
                       className="p-1 text-gray-400 hover:text-white transition"
                       aria-label="Clear selection"
                     >
                       <X size={16} />
                     </button>
                   )}
                   <button
                     type="button"
                     onClick={() => setIsPersonDropdownOpen(o => !o)}
                     className="p-1 text-gray-400 hover:text-gold-400 transition"
                     aria-label="Toggle person list"
                   >
                     <ChevronDown size={18} className={`transition-transform ${isPersonDropdownOpen ? 'rotate-180' : ''}`} />
                   </button>
                 </div>
               </div>

               {isPersonDropdownOpen && personPortalPos && typeof document !== 'undefined' && createPortal(
                 <div
                   ref={personMenuRef}
                   style={{
                     position: 'fixed',
                     top: personPortalPos.top !== undefined ? `${personPortalPos.top}px` : undefined,
                     bottom: personPortalPos.bottom !== undefined ? `${personPortalPos.bottom}px` : undefined,
                     left: `${personPortalPos.left}px`,
                     width: `${personPortalPos.width}px`,
                     maxHeight: `${personPortalPos.maxHeight}px`,
                     zIndex: 9999
                   }}
                   className="overflow-y-auto overscroll-contain bg-slate-900 border border-military-600 rounded-lg shadow-2xl custom-scrollbar"
                 >
                   {filteredRefundCandidates.length === 0 ? (
                     <div className="p-4 text-sm text-gray-400 text-center">{t('noManpowerFound')}</div>
                   ) : (
                     filteredRefundCandidates.map((m) => {
                       const hasOpen = Boolean(getOpenRefundForMember(m));
                       const isSelected = selectedManpowerId === m.id;
                       return (
                         <button
                           key={m.id}
                           type="button"
                           onClick={() => handleSelectManpower(m)}
                           className={`w-full text-left px-4 py-2.5 border-b border-military-800/80 last:border-b-0 flex items-center justify-between gap-2 transition ${
                             isSelected
                               ? 'bg-gold-500/20 text-white'
                               : 'hover:bg-military-800 text-gray-200'
                           }`}
                         >
                           <div className="min-w-0">
                             <div className="font-bold text-sm truncate">
                               {m.firstName} {m.lastName}
                             </div>
                             <div className="text-xs text-gray-400 truncate">
                               {formatRankDisplay(m.rank, m.command, t)} • {t(m.command)} • {t(m.type)}
                             </div>
                           </div>
                           {hasOpen && (
                             <span className="shrink-0 text-[11px] font-bold px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40">
                               {t('openAbsenceTag')}
                             </span>
                           )}
                         </button>
                       );
                     })
                   )}
                 </div>,
                 document.body
               )}
             </div>

             {/* Auto-filled Read-Only Person Details */}
             {selectedMember && (
               <div className="mb-4 bg-slate-900/70 border border-military-700 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                 <div>
                   <div className="text-[11px] text-gray-400 uppercase font-bold">{t('firstName')} / {t('lastName')}</div>
                   <div className="text-white font-bold mt-0.5">{selectedMember.firstName} {selectedMember.lastName}</div>
                 </div>
                 <div>
                   <div className="text-[11px] text-gray-400 uppercase font-bold">{t('command')}</div>
                   <div className="text-gray-200 mt-0.5">{t(selectedMember.command)}</div>
                 </div>
                 <div>
                   <div className="text-[11px] text-gray-400 uppercase font-bold">{t('rank')}</div>
                   <div className="text-gray-200 mt-0.5">{formatRankDisplay(selectedMember.rank, selectedMember.command, t)}</div>
                 </div>
                 <div>
                   <div className="text-[11px] text-gray-400 uppercase font-bold">{t('type')}</div>
                   <div className="text-gray-200 mt-0.5">{t(selectedMember.type)}</div>
                 </div>
               </div>
             )}

             {/* Open Absence Banner */}
             {editingRefundId && (
               <div className="mb-4 bg-orange-900/25 border border-orange-500/40 text-orange-200 px-4 py-3 rounded-lg text-xs sm:text-sm flex items-start gap-2">
                 <RotateCcw size={16} className="text-orange-400 shrink-0 mt-0.5" />
                 <span>{t('openAbsenceLoaded')}</span>
               </div>
             )}

             {/* Dates Row */}
             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
               <div>
                 <label className={LabelClass}>{t('stopDateLabel')}</label>
                 {editingRefundId ? (
                   <div className="w-full bg-slate-900/90 border border-military-700 rounded-lg p-3 text-gray-300 flex items-center justify-between gap-2 cursor-not-allowed">
                     <span className="font-mono text-sm">
                       {formatEthiopianDate(refundForm.stopDate, language)} ({refundForm.stopDate})
                     </span>
                     <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-300 bg-orange-500/15 border border-orange-500/30 px-2 py-0.5 rounded">
                       <Lock size={12} /> {t('stopDateLocked')}
                     </span>
                   </div>
                 ) : (
                   <EthiopianDatePicker
                     value={refundForm.stopDate}
                     onChange={val => {
                       setRefundError('');
                       setRefundForm(prev => ({ ...prev, stopDate: val }));
                     }}
                   />
                 )}
               </div>

               <div>
                 <label className={LabelClass}>{t('returnDateLabel')}</label>
                 {refundForm.returnDate ? (
                   <div className="flex items-start gap-2">
                     <div className="flex-1 min-w-0">
                       <EthiopianDatePicker
                         value={refundForm.returnDate}
                         onChange={val => {
                           setRefundError('');
                           setRefundForm(prev => ({ ...prev, returnDate: val }));
                         }}
                       />
                     </div>
                     <button
                       type="button"
                       onClick={() => {
                         setRefundError('');
                         setRefundForm(prev => ({ ...prev, returnDate: '' }));
                       }}
                       title={t('clearReturnDate')}
                       className="mt-1 p-3 bg-slate-800 hover:bg-red-900/40 border border-military-700 hover:border-red-500/50 text-gray-300 hover:text-red-300 rounded-lg transition shrink-0"
                     >
                       <X size={16} />
                     </button>
                   </div>
                 ) : (
                   <button
                     type="button"
                     onClick={() => {
                       setRefundError('');
                       const suggested = addDaysToEthiopianDate(refundForm.stopDate || getDefaultRefundStopDate(), 1);
                       setRefundForm(prev => ({ ...prev, returnDate: suggested }));
                     }}
                     className="w-full bg-slate-800/80 hover:bg-slate-800 border border-dashed border-military-600 hover:border-gold-500 rounded-lg p-3 text-sm text-gold-400 font-bold transition text-left"
                   >
                     {t('addReturnDateOptional')}
                   </button>
                 )}
               </div>
             </div>

             {/* Read-only Absent Days Display */}
             {refundForm.returnDate && (
               <div className="mb-4">
                 <label className={LabelClass}>{t('absentDaysLabel')}</label>
                 {absentDaysCount !== null ? (
                   <div className="bg-slate-900/80 border border-gold-500/40 rounded-lg px-4 py-3 text-gold-400 font-bold font-mono text-sm">
                     {absentDaysCount} {t('daysUnit')}
                   </div>
                 ) : (
                   <div className="bg-red-900/20 border border-red-500/50 rounded-lg px-4 py-3 text-red-300 text-xs sm:text-sm">
                     {t('returnDateAfterStopError')}
                   </div>
                 )}
               </div>
             )}

             <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
               <label className="text-gray-400 text-xs font-bold uppercase tracking-wider">{t('refundAmount')}</label>
               {editingRefundId && previousRefundAmount !== null && (
                 <span className="text-xs font-mono text-orange-300 bg-orange-950/60 border border-orange-500/30 px-2.5 py-0.5 rounded">
                   {t('oldAmountLabel')}: {previousRefundAmount.toLocaleString()} {t('birr')}
                 </span>
               )}
             </div>
             <input required type="number" className={InputClass} value={refundForm.amount || ''} onChange={e => setRefundForm({...refundForm, amount: Number(e.target.value)})} onFocus={(e) => e.target.select()} />
             <label className={LabelClass}>{t('description')}</label><textarea className={InputClass} value={refundForm.description} onChange={e => setRefundForm({...refundForm, description: e.target.value})} />
          </div>
        )}

        <button type="submit" className="w-full bg-gradient-to-r from-gold-600 to-gold-500 hover:from-gold-500 hover:to-gold-400 text-black font-bold py-4 px-6 rounded-lg transition-all duration-300 shadow-[0_4px_14px_0_rgba(212,175,55,0.39)] hover:shadow-[0_6px_20px_rgba(212,175,55,0.23)] hover:-translate-y-1 mt-6">
            {activeTab === 'refund' && editingRefundId ? t('saveRefundUpdate') : t('confirmExpense')}
        </button>
      </form>
    </div>
  );
};

export default Expenditure;
