
import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDB, prepareSharedDatabaseJson, analyzeManpowerIssues, isCommitteeMemberExpired, isManpowerOnAbsence, isManpowerInMonth, normalizeEthiopianDateString, getCommitteeMemberRemainingDays, getCommitteeEffectiveEndDate, getCurrentCommitteeMemberByRole, saveCommitteeMembers, saveCommitteeRoleMode } from '../services/db';
import { calculateMonthlyFinanceSummary } from '../services/financeSummary';
import { isCreditCancelled, isCreditEater, summarizeCredit } from '../services/creditEaters';
import { analyzeMarketPriceChanges, buildMarketVolatilityChart } from '../services/priceAnalysis';
import { findFilesBySecretKey, fetchFromGitHub, getFolderName, listUserBackups, getGitHubConfig, isGitHubConfigured, isSameMonthFolder } from '../services/githubService';
import { getReadOnlyRefreshState, refreshReadOnlyData, READONLY_REFRESH_STATUS_EVENT } from '../services/readOnlyAutoRefresh';
import ViewerFinder from '../components/ViewerFinder';
import {
  checkViewerControl,
  clearViewerSessionAndData,
  extractFileKid,
  getKeyDeletedMessage,
  getViewClosedMessage,
  hashKeyId,
  isAnyCandidateDeleted,
  KEY_DELETED_EVENT,
  READONLY_LINKED_KID_HASH_KEY,
} from '../services/armsControl';
import {
  STATUS_CHECK_INTERVAL_MS,
  TOKEN_EXPIRY_WARNING_DAYS,
  RATE_LIMIT_WARNING_THRESHOLD,
  HealthSeverity,
  RemoteHealthSnapshot,
  getLastRemoteHealthSnapshot,
  runGitHubHealthCheck,
  readLastSyncStatus,
  estimateAppLocalStorageUsage,
  getDaysUntilExpiry
} from '../services/systemStatusService';
import { AppData, Command, CommitteeMember, COMMITTEE_ROLES, Manpower, ManpowerType } from '../types';
import { formatEthiopianDate, getCurrentEthiopianDate, isSameMonth, ETHIOPIAN_MONTHS, ETHIOPIAN_MONTHS_AMHARIC, getDaysInEthiopianMonth, addMonthsToEthiopianDate } from '../services/ethiopianDate';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, LineChart, Line
} from 'recharts';
import { 
  TrendingUp, Users, Wallet, ArrowRight, 
  ShoppingCart, Clock, ShieldCheck, Zap,
  RotateCcw, Package, Activity, X, ChevronRight, AlertTriangle, Scale, Percent, Calendar, Filter,
  UserPlus, Edit, Trash2, User, RefreshCw, Search, Info
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useDate } from '../contexts/DateContext';
import { useSidebar } from '../contexts/SidebarContext';
import CustomSelect from '../components/CustomSelect';
import GroupedRankSelect, { formatRankDisplay } from '../components/GroupedRankSelect';
import EthiopianDatePicker from '../components/EthiopianDatePicker';
import ConfirmDialog from '../components/ConfirmDialog';
import etafLogo from '../assets/images/etaf_logo.png';

const Home: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<AppData | null>(null);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  
  const { t, language } = useLanguage();
  const { isSidebarOpen } = useSidebar();
  
  // Use Global Date Context
  const { month: selectedMonth, setMonth: setSelectedMonth, year: selectedYear, setYear: setSelectedYear } = useDate();

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'manpower' | 'sales' | 'store' | 'refunds' | null>(null);

  // Committee Member Modal & Delete Confirmation State
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberFormError, setMemberFormError] = useState('');
  const [deleteMemberConfirmId, setDeleteMemberConfirmId] = useState<string | null>(null);
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [committeeCols, setCommitteeCols] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.innerWidth < 640) return 3;
    if (window.innerWidth < 1024) return 5;
    return 6;
  });
  const [memberForm, setMemberForm] = useState<{
    fullName: string;
    role: string;
    command: Command | '';
    rank: string;
    department: string;
    termType: 'permanent' | 'months';
    termMonths: string;
    startDate: string;
    description: string;
  }>(() => ({
    fullName: '',
    role: COMMITTEE_ROLES[0],
    command: '',
    rank: '',
    department: '',
    termType: 'permanent',
    termMonths: '6',
    startDate: getCurrentEthiopianDate(),
    description: ''
  }));

  // Chart View State
  const [volatilityView, setVolatilityView] = useState<'monthly' | 'daily'>('daily');
  const [selectedVolatilityBucket, setSelectedVolatilityBucket] = useState<string | null>(null);
  const [showVolatilityInfo, setShowVolatilityInfo] = useState<boolean>(false);

  // Secret Key / Available File Paths filter state
  const [availablePaths, setAvailablePaths] = useState<string[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string>("");
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // Request cancellation and concurrency trackers
  const fetchPathsReqIdRef = useRef(0);
  const loadFileReqIdRef = useRef(0);
  const isFetchingRemoteRef = useRef(false);

  // Resolve active lookup keys: view-only key takes precedence; otherwise include both own keys (secretKey and apiKeyId)
  const getActiveLookupKeys = (): string[] => {
    const viewOnlyKey = (
      sessionStorage.getItem('arms_session_secret_key') ||
      localStorage.getItem('arms_readonly_secret_key') ||
      ''
    ).trim();
    if (viewOnlyKey) {
      return [viewOnlyKey];
    }

    const keys: string[] = [];
    const ownSecret = (localStorage.getItem('arms_secret_key') || '').trim();
    const ownApiId = (localStorage.getItem('arms_api_key_id') || '').trim();
    if (ownSecret) keys.push(ownSecret);
    if (ownApiId && !keys.includes(ownApiId)) keys.push(ownApiId);

    if (keys.length === 0) {
      try {
        const db = getDB();
        const dbSecret = (db.securityCredentials?.secretKey || db.secretKey || '').trim();
        const dbApiId = (db.securityCredentials?.apiKeyId || db.apiKeyId || '').trim();
        if (dbSecret && !keys.includes(dbSecret)) keys.push(dbSecret);
        if (dbApiId && !keys.includes(dbApiId)) keys.push(dbApiId);
      } catch {}
    }

    return keys;
  };

  const [activeSecretKeys, setActiveSecretKeys] = useState<string[]>(() => getActiveLookupKeys());
  const activeSecretKeysToken = activeSecretKeys.join('|');
  const [isReadOnlyMode, setIsReadOnlyMode] = useState<boolean>(() => localStorage.getItem('arms_readonly_mode') === 'true');
  const [refreshStatus, setRefreshStatus] = useState(() => getReadOnlyRefreshState());
  const [remoteHealth, setRemoteHealth] = useState<RemoteHealthSnapshot | null>(() => getLastRemoteHealthSnapshot());
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isStatusChecking, setIsStatusChecking] = useState(false);
  const [isFinderOpen, setIsFinderOpen] = useState(false);

  const triggerHealthCheck = async (respectCooldown: boolean) => {
    if (localStorage.getItem('arms_readonly_mode') === 'true') return;
    if (document.hidden) return;
    setIsStatusChecking(true);
    try {
      const snap = await runGitHubHealthCheck({ respectCooldown });
      if (snap) setRemoteHealth(snap);
    } finally {
      setIsStatusChecking(false);
    }
  };

  useEffect(() => {
    if (isReadOnlyMode) return;
    void triggerHealthCheck(true);

    const intervalId = window.setInterval(() => {
      if (document.hidden || navigator.onLine === false) return;
      void triggerHealthCheck(true);
    }, STATUS_CHECK_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [isReadOnlyMode]);

  // Listen for read-only / secret key state changes
  useEffect(() => {
    const handleReadonlyUpdate = () => {
      const nextKeys = getActiveLookupKeys();
      setActiveSecretKeys(prev => (prev.join('|') === nextKeys.join('|') ? prev : nextKeys));
      setIsReadOnlyMode(localStorage.getItem('arms_readonly_mode') === 'true');
      setData(getDB());
    };
    const handleRefreshStatus = () => {
      setRefreshStatus(getReadOnlyRefreshState());
    };

    window.addEventListener('arms_readonly_update', handleReadonlyUpdate);
    window.addEventListener(READONLY_REFRESH_STATUS_EVENT, handleRefreshStatus);
    return () => {
      window.removeEventListener('arms_readonly_update', handleReadonlyUpdate);
      window.removeEventListener(READONLY_REFRESH_STATUS_EVENT, handleRefreshStatus);
    };
  }, []);

  useEffect(() => {
    const updateCommitteeCols = () => {
      if (window.innerWidth < 640) setCommitteeCols(3);
      else if (window.innerWidth < 1024) setCommitteeCols(5);
      else setCommitteeCols(6);
    };
    window.addEventListener('resize', updateCommitteeCols);
    return () => window.removeEventListener('resize', updateCommitteeCols);
  }, []);

  // Helper to get current user's own file path
  const getMyOwnFilePath = (): string => {
    const isGuest = localStorage.getItem('arms_guest_login') === 'true';
    const config = getGitHubConfig();
    if (isGuest) {
      const baseline = localStorage.getItem('arms_guest_config_baseline') || '';
      const currentSig = `${config.owner || ''}|${config.repo || ''}|${config.token || ''}|${config.path || ''}`;
      if (!isGitHubConfigured(config) || currentSig === baseline) {
        return '';
      }
      return (config.path || '').trim();
    }
    if (!isGitHubConfigured(config)) {
      return '';
    }
    return (config.path || '').trim();
  };

  const getGuestCreds = (): { owner: string; repo: string; token: string } | undefined => {
    if (localStorage.getItem('arms_guest_login') === 'true') {
      const raw = localStorage.getItem('arms_guest_access');
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed.o && parsed.r && parsed.t) {
            return { owner: parsed.o, repo: parsed.r, token: parsed.t };
          }
        } catch (e) {}
      }
    }
    return undefined;
  };

  // Helper to format file paths professionally: "July 2018 arms001 (My File)" or "ሐምሌ 2018 arms001 (የእኔ ፋይል)"
  const formatFilePathNice = (filePath: string, isMine: boolean, lang: 'en' | 'am') => {
    if (!filePath) return '';
    const parts = filePath.split('/');
    const folder = parts[0] || '';
    const filename = (parts[1] || parts[0] || '').replace(/\.json$/i, '');
    
    let formattedLabel = filePath;
    const match = folder.toLowerCase().match(/^([a-z]+)(\d{4})$/);
    if (match) {
      const monthKey = match[1];
      const year = match[2];
      
      const monthMapAmharic: Record<string, string> = {
        "september": "መስከረም", "meskerem": "መስከረም",
        "october": "ጥቅምት", "tikimt": "ጥቅምት",
        "november": "ህዳር", "hidar": "ህዳር",
        "december": "ታህሳስ", "tahsas": "ታህሳስ",
        "january": "ጥር", "tir": "ጥር",
        "february": "የካቲት", "yekatit": "የካቲት",
        "march": "መጋቢት", "megabit": "መጋቢት",
        "april": "ሚያዚያ", "miazia": "ሚያዚያ",
        "may": "ግንቦት", "genbot": "ግንቦት",
        "june": "ሰኔ", "sene": "ሰኔ",
        "july": "ሐምሌ", "hamle": "ሐምሌ",
        "august": "ነሐሴ", "nehasse": "ነሐሴ",
        "pagume": "ጳጉሜ"
      };

      const monthMapEnglish: Record<string, string> = {
        "september": "September", "meskerem": "Meskerem",
        "october": "October", "tikimt": "Tikimt",
        "november": "November", "hidar": "Hidar",
        "december": "December", "tahsas": "Tahsas",
        "january": "January", "tir": "Tir",
        "february": "February", "yekatit": "Yekatit",
        "march": "March", "megabit": "Megabit",
        "april": "April", "miazia": "Miazia",
        "may": "May", "genbot": "Genbot",
        "june": "June", "sene": "Sene",
        "july": "July", "hamle": "Hamle",
        "august": "August", "nehasse": "Nehasse",
        "pagume": "Pagume"
      };

      if (lang === 'am') {
        const monthAm = monthMapAmharic[monthKey] || monthKey;
        formattedLabel = `${monthAm} ${year} ${filename}`;
      } else {
        const monthEn = monthMapEnglish[monthKey] || (monthKey.charAt(0).toUpperCase() + monthKey.slice(1));
        formattedLabel = `${monthEn} ${year} ${filename}`;
      }
    } else if (filename) {
      formattedLabel = filename;
    }

    if (isMine) {
      const suffix = lang === 'am' ? '(የእኔ ፋይል)' : '(My File)';
      return `${formattedLabel} ${suffix}`;
    }

    return formattedLabel;
  };

  // Helper to parse Month and Year from a file path
  const parseMonthAndYearFromPath = (filePath: string) => {
    const folder = filePath.split('/')[0];
    const match = folder.toLowerCase().match(/^([a-z]+)(\d{4})$/);
    if (match) {
      const monthName = match[1];
      const year = match[2];
      
      const monthMap: Record<string, string> = {
        "september": "01", "meskerem": "01",
        "october": "02", "tikimt": "02",
        "november": "03", "hidar": "03",
        "december": "04", "tahsas": "04",
        "january": "05", "tir": "05",
        "february": "06", "yekatit": "06",
        "march": "07", "megabit": "07",
        "april": "08", "miazia": "08",
        "may": "09", "genbot": "09",
        "june": "10", "sene": "10",
        "july": "11", "hamle": "11",
        "august": "12", "nehasse": "12",
        "pagume": "13"
      };
      
      const month = monthMap[monthName] || "01";
      return { month, year };
    }
    return null;
  };

  // 1. Fetch available paths based on selectedMonth, selectedYear, and activeSecretKeys
  useEffect(() => {
    let isMounted = true;
    const myOwnPath = getMyOwnFilePath();

    // If no secret/API key provided, show only the user's own file path (if available)
    if (activeSecretKeys.length === 0) {
      const defaultPaths = myOwnPath ? [myOwnPath] : [];
      setAvailablePaths(defaultPaths);
      if (myOwnPath) {
        setSelectedFilePath(myOwnPath);
      } else {
        setSelectedFilePath("");
      }
      return;
    }

    const currentReqId = ++fetchPathsReqIdRef.current;

    const fetchPaths = async () => {
      setIsLoadingFile(true);
      isFetchingRemoteRef.current = true;
      setFileError(null);
      try {
        const guestCreds = getGuestCreds();
        const { paths, error } = await findFilesBySecretKey(activeSecretKeys, guestCreds);
        if (!isMounted || currentReqId !== fetchPathsReqIdRef.current) return;

        if (error) {
          console.warn("Could not list user backups by secret key:", error);
          setAvailablePaths(myOwnPath ? [myOwnPath] : []);
          return;
        }

        if (isMounted && currentReqId === fetchPathsReqIdRef.current) {
          const sorted = [...paths].sort((a, b) => b.localeCompare(a));
          // Always ensure user's own file path is placed FIRST at index 0 (if present)
          const foreignPaths = sorted.filter(p => p !== myOwnPath);
          const finalPaths = myOwnPath ? [myOwnPath, ...foreignPaths] : foreignPaths;
          setAvailablePaths(finalPaths);
        }
      } catch (err) {
        console.warn("Notice: available paths fetch handled gracefully:", err);
        if (isMounted && currentReqId === fetchPathsReqIdRef.current) {
          setAvailablePaths(myOwnPath ? [myOwnPath] : []);
        }
      } finally {
        if (isMounted && currentReqId === fetchPathsReqIdRef.current) {
          setIsLoadingFile(false);
          isFetchingRemoteRef.current = false;
        }
      }
    };

    fetchPaths();

    return () => {
      isMounted = false;
    };
  }, [activeSecretKeysToken]);

  // 2. Automatically load the defaulted/selected file path from availablePaths
  useEffect(() => {
    if (availablePaths.length === 0) {
      setSelectedFilePath("");
      return;
    }

    const isGuest = localStorage.getItem('arms_guest_login') === 'true';
    const myOwnPath = getMyOwnFilePath();
    const currentLoadedPath = localStorage.getItem('arms_readonly_file_path') || '';
    
    let targetPath = selectedFilePath;
    if (isGuest) {
      const savedGuestFile = localStorage.getItem('arms_guest_selected_file') || '';

      let keyPath = '';
      try {
        const rawAccess = localStorage.getItem('arms_guest_access');
        if (rawAccess) {
          const parsed = JSON.parse(rawAccess);
          if (parsed && typeof parsed.p === 'string') {
            keyPath = parsed.p;
          }
        }
      } catch {}

      if (savedGuestFile && availablePaths.includes(savedGuestFile)) {
        targetPath = savedGuestFile;
      } else if (keyPath && availablePaths.includes(keyPath)) {
        targetPath = keyPath;
      } else {
        const currentEth = getCurrentEthiopianDate();
        const [cYear, cMonth] = currentEth.split('-');
        const monthMatch = availablePaths.find(p => {
          const folder = p.split('/')[0] || '';
          return isSameMonthFolder(folder, cYear, cMonth);
        });
        if (monthMatch) {
          targetPath = monthMatch;
        } else {
          const sorted = [...availablePaths].sort((a, b) => b.localeCompare(a));
          targetPath = sorted[0] || '';
        }
      }
      if (targetPath) {
        localStorage.setItem('arms_guest_selected_file', targetPath);
      }
    } else {
      const readonlyKeyPath = localStorage.getItem('arms_readonly_key_path');
      const manualFile = sessionStorage.getItem('arms_session_manual_file');
      if (!targetPath || !availablePaths.includes(targetPath)) {
        if (manualFile && availablePaths.includes(manualFile)) {
          targetPath = manualFile;
        } else if (readonlyKeyPath && availablePaths.includes(readonlyKeyPath)) {
          targetPath = readonlyKeyPath;
        } else {
          targetPath = availablePaths.includes(myOwnPath) ? myOwnPath : availablePaths[0];
        }
      }
    }

    if (targetPath && targetPath !== currentLoadedPath) {
      if (targetPath === myOwnPath) {
        // User's OWN path: clear read-only mode and restore live master database
        localStorage.removeItem('arms_readonly_mode');
        localStorage.removeItem('arms_shared_database');
        localStorage.removeItem('arms_readonly_file_path');
        window.dispatchEvent(new Event('arms_readonly_update'));
        setSelectedFilePath(targetPath);
        setData(getDB());
      } else {
        // Previewing another user's path: fetch and put in read-only arms_shared_database
        const currentReqId = ++loadFileReqIdRef.current;
        const loadFileContent = async () => {
          setIsLoadingFile(true);
          isFetchingRemoteRef.current = true;
          setFileError(null);
          try {
            const guestCreds = getGuestCreds();
            const controlCheck = await checkViewerControl({
              creds: guestCreds || undefined,
              candidateKeys: activeSecretKeys,
              extraHashes: [localStorage.getItem(READONLY_LINKED_KID_HASH_KEY)],
              persistViewClosed: isGuest || localStorage.getItem('arms_readonly_mode') === 'true',
            });
            if (currentReqId !== loadFileReqIdRef.current) return;
            if (controlCheck.status === 'deleted') {
              clearViewerSessionAndData();
              window.dispatchEvent(new Event(KEY_DELETED_EVENT));
              setFileError(getKeyDeletedMessage(language));
              return;
            }
            if (controlCheck.status === 'closed') {
              setFileError(getViewClosedMessage(language));
              return;
            }

            const { data: fetchedData, error } = await fetchFromGitHub(targetPath, false, guestCreds);
            if (currentReqId !== loadFileReqIdRef.current) return;
            if (error) {
              setFileError(error);
            } else if (fetchedData) {
              const fileKid = extractFileKid(fetchedData);
              const fileShortSecret = ((fetchedData.securityCredentials?.secretKey || fetchedData.secretKey || '') as string).trim();
              if (controlCheck.status === 'allowed') {
                const blockedByFileKey = await isAnyCandidateDeleted(
                  [...activeSecretKeys, fileKid, fileShortSecret],
                  controlCheck.control.deletedKeyHashes
                );
                if (blockedByFileKey) {
                  clearViewerSessionAndData();
                  window.dispatchEvent(new Event(KEY_DELETED_EVENT));
                  setFileError(getKeyDeletedMessage(language));
                  return;
                }
              }

              localStorage.setItem('arms_shared_database', prepareSharedDatabaseJson(fetchedData));
              localStorage.setItem('arms_readonly_mode', 'true');
              localStorage.setItem('arms_readonly_file_path', targetPath);
              if (fileKid) {
                try {
                  const linkedHash = await hashKeyId(fileKid);
                  if (linkedHash) localStorage.setItem(READONLY_LINKED_KID_HASH_KEY, linkedHash);
                } catch {
                  // Ignore hashing errors
                }
              }
              if (isGuest) {
                localStorage.setItem('arms_guest_selected_file', targetPath);
              }
              
              if (!isGuest) {
                const parsed = parseMonthAndYearFromPath(targetPath);
                if (parsed) {
                  setSelectedMonth(parsed.month);
                  setSelectedYear(parsed.year);
                }
              }

              window.dispatchEvent(new Event('arms_readonly_update'));
              setSelectedFilePath(targetPath);
              setData(getDB());
            }
          } catch (err) {
            if (currentReqId === loadFileReqIdRef.current) {
              setFileError("Failed to fetch file content");
            }
          } finally {
            if (currentReqId === loadFileReqIdRef.current) {
              setIsLoadingFile(false);
              isFetchingRemoteRef.current = false;
            }
          }
        };

        loadFileContent();
      }
    } else if (targetPath && targetPath === currentLoadedPath && targetPath !== selectedFilePath) {
      setSelectedFilePath(targetPath);
      if (isGuest) {
        localStorage.setItem('arms_guest_selected_file', targetPath);
      }
      if (!isGuest) {
        const parsed = parseMonthAndYearFromPath(targetPath);
        if (parsed) {
          setSelectedMonth(parsed.month);
          setSelectedYear(parsed.year);
        }
      }
    }
  }, [availablePaths, selectedFilePath]);

  const handleFilePathChange = async (filePath: string) => {
    if (!filePath) return;
    const isGuest = localStorage.getItem('arms_guest_login') === 'true';
    if (isGuest) {
      localStorage.setItem('arms_guest_selected_file', filePath);
    } else {
      sessionStorage.setItem('arms_session_manual_file', filePath);
    }
    const myOwnPath = getMyOwnFilePath();

    if (filePath === myOwnPath) {
      // Switching back to user's OWN file path: full read/write, master DB
      localStorage.removeItem('arms_readonly_mode');
      localStorage.removeItem('arms_shared_database');
      localStorage.removeItem('arms_readonly_file_path');
      window.dispatchEvent(new Event('arms_readonly_update'));
      setSelectedFilePath(filePath);
      setData(getDB());
      return;
    }

    const currentReqId = ++loadFileReqIdRef.current;
    setIsLoadingFile(true);
    isFetchingRemoteRef.current = true;
    setFileError(null);
    try {
      const guestCreds = getGuestCreds();
      const controlCheck = await checkViewerControl({
        creds: guestCreds || undefined,
        candidateKeys: activeSecretKeys,
        extraHashes: [localStorage.getItem(READONLY_LINKED_KID_HASH_KEY)],
        persistViewClosed: isGuest || localStorage.getItem('arms_readonly_mode') === 'true',
      });
      if (currentReqId !== loadFileReqIdRef.current) return;
      if (controlCheck.status === 'deleted') {
        clearViewerSessionAndData();
        window.dispatchEvent(new Event(KEY_DELETED_EVENT));
        setFileError(getKeyDeletedMessage(language));
        return;
      }
      if (controlCheck.status === 'closed') {
        setFileError(getViewClosedMessage(language));
        return;
      }

      const { data: fetchedData, error } = await fetchFromGitHub(filePath, false, guestCreds);
      if (currentReqId !== loadFileReqIdRef.current) return;
      if (error) {
        setFileError(error);
      } else if (fetchedData) {
        const fileKid = extractFileKid(fetchedData);
        const fileShortSecret = ((fetchedData.securityCredentials?.secretKey || fetchedData.secretKey || '') as string).trim();
        if (controlCheck.status === 'allowed') {
          const blockedByFileKey = await isAnyCandidateDeleted(
            [...activeSecretKeys, fileKid, fileShortSecret],
            controlCheck.control.deletedKeyHashes
          );
          if (blockedByFileKey) {
            clearViewerSessionAndData();
            window.dispatchEvent(new Event(KEY_DELETED_EVENT));
            setFileError(getKeyDeletedMessage(language));
            return;
          }
        }

        localStorage.setItem('arms_shared_database', prepareSharedDatabaseJson(fetchedData));
        localStorage.setItem('arms_readonly_mode', 'true');
        localStorage.setItem('arms_readonly_file_path', filePath);
        if (fileKid) {
          try {
            const linkedHash = await hashKeyId(fileKid);
            if (linkedHash) localStorage.setItem(READONLY_LINKED_KID_HASH_KEY, linkedHash);
          } catch {
            // Ignore hashing errors
          }
        }
        
        // Keep selected month and year in sync with the parsed path (non-guest only)
        if (!isGuest) {
          const parsed = parseMonthAndYearFromPath(filePath);
          if (parsed) {
            setSelectedMonth(parsed.month);
            setSelectedYear(parsed.year);
          }
        }

        window.dispatchEvent(new Event('arms_readonly_update'));
        setSelectedFilePath(filePath);
        setData(getDB());
      }
    } catch (err) {
      if (currentReqId === loadFileReqIdRef.current) {
        setFileError("Failed to fetch file content");
      }
    } finally {
      if (currentReqId === loadFileReqIdRef.current) {
        setIsLoadingFile(false);
        isFetchingRemoteRef.current = false;
      }
    }
  };

  useEffect(() => {
    setData(getDB());
    
    const interval = setInterval(() => {
        if (!isFetchingRemoteRef.current) {
            setData(getDB());
        }
        setCurrentTime(new Date());
    }, 1000); 
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setSelectedVolatilityBucket(null);
  }, [volatilityView, selectedYear, selectedMonth]);

  if (!data || !selectedMonth || !selectedYear) return <div className="flex items-center justify-center h-full text-gold-500 animate-pulse tracking-widest uppercase text-sm">{t('initializing')}</div>;

  // --- FILTERING LOGIC ---
  const filterDatePrefix = `${selectedYear}-${selectedMonth}`;
  
  // 1. Manpower: Single-month ownership (Consistent with Audit)
  const filterYM = `${selectedYear.toString().padStart(4, '0')}-${selectedMonth.toString().padStart(2, '0')}`;
  const daysInSelMonth = getDaysInEthiopianMonth(selectedYear, selectedMonth);

  const {
    monthlyManpower,
    thisMonthIncomeItems,
    thisMonthExpenses,
    thisMonthRefunds,
    thisMonthSubsidies,
    thisMonthTransfers,
    manpowerMonthlyTotal,
    incomeItemsMonthlyTotal,
    subsidiesMonthlyTotal,
    transfersMonthlyTotal,
    totalIncome,
    marketCost,
    wageCost,
    otherCost,
    refundCost,
    totalExpense,
    moneyInHand
  } = calculateMonthlyFinanceSummary(data, selectedYear, selectedMonth);

  // --- ACTIVE MANPOWER (REAL-TIME SNAPSHOT) ---
  // Calculates specific active count for the dashboard display
  const currentEthDate = getCurrentEthiopianDate();
  const creditSummary = summarizeCredit(data, selectedYear, selectedMonth, currentEthDate);
  const [currentY, currentM, currentD] = currentEthDate.split('-');
  const isCurrentMonthView = selectedYear === currentY && selectedMonth === currentM;
  const currentDayInt = Math.min(parseInt(currentD, 10) || daysInSelMonth, daysInSelMonth);

  const activeManpower = monthlyManpower.filter(m => {
      // If viewing history, show the full roster count. 
      // If viewing current month, strictly filter by TODAY to show "Current Time Active".
      if (!isCurrentMonthView) return true; 
      if (isManpowerOnAbsence(m, currentEthDate, data.refunds || [])) return false;
      
      const normStart = normalizeEthiopianDateString(m.startDate);
      const normEnd = normalizeEthiopianDateString(m.endDate);
      const [sY, sM, sD] = normStart ? normStart.split('-') : ['', '', ''];
      const [eY, eM, eD] = normEnd ? normEnd.split('-') : ['', '', ''];
      
      const startDay = (`${sY}-${sM}` === filterYM) ? (parseInt(sD, 10) || 1) : 1;
      const endDay = (`${eY}-${eM}` === filterYM) ? (parseInt(eD, 10) || daysInSelMonth) : daysInSelMonth;
      
      return currentDayInt >= startDay && currentDayInt <= endDay;
  });

  // Store Stats (Monthly Inventory Value)
  const inventoryItems = data.storeItems.filter(i => i.category === 'inventory' && isSameMonth(i.date, `${filterDatePrefix}-01`));
  const inventoryValue = inventoryItems.reduce((acc, i) => Number(acc) + (Number(i.amount) * Number(i.singlePrice)), 0);

  // --- DAILY AVG ---
  const [currY, currM] = getCurrentEthiopianDate().split('-');
  const incomeDaysDivisor = getDaysInEthiopianMonth(selectedYear, selectedMonth);  // Income avg always uses full month length, never the elapsed-day override
  let dayDivisor = getDaysInEthiopianMonth(selectedYear, selectedMonth);  // 30, or 5/6 for Pagume
      if (selectedYear === currY && selectedMonth === currM) {
          dayDivisor = parseInt(getCurrentEthiopianDate().split('-')[2]) || 1;
      }

  const dailyIncomeAvg = totalIncome / incomeDaysDivisor;
  const dailyBurnRate = totalExpense / Math.max(1, dayDivisor); 
  const netDaily = dailyIncomeAvg - dailyBurnRate;

  // --- BUDGET & FOOD PROGRAM SUMMARY ---
  // Section 1: Budget-based (from totalIncome and moneyInHand)
  const budgetDaysInMonth = getDaysInEthiopianMonth(selectedYear, selectedMonth);
  const weeklyBudget = totalIncome / (budgetDaysInMonth / 7);
  const dailyBudget = weeklyBudget / 7;
  const budgetRunwayDays = (moneyInHand > 0 && dailyBudget > 0) ? Math.floor((moneyInHand / dailyBudget) * 1.01) : 0;

  // Section 2: Food program-based (same headcount as Store page ration calculator)
  const storeSelY = parseInt(selectedYear, 10);
  const storeSelM = parseInt(selectedMonth, 10);
  const storeCurY = parseInt(currY, 10);
  const storeCurM = parseInt(currM, 10);
  const isStoreCurrentMonth = storeSelY === storeCurY && storeSelM === storeCurM;
  const isStoreFutureMonth = (storeSelY > storeCurY) || (storeSelY === storeCurY && storeSelM > storeCurM);
  const storeFilterYM = `${selectedYear.toString().padStart(4, '0')}-${selectedMonth.toString().padStart(2, '0')}`;
  const storeDaysInMonth = getDaysInEthiopianMonth(selectedYear, selectedMonth);
  const storeCurrD = parseInt(getCurrentEthiopianDate().split('-')[2], 10);
  const storeCurrentDay = Math.min(storeCurrD || storeDaysInMonth, storeDaysInMonth);
  const storeTargetDate = `${storeFilterYM}-${storeCurrentDay.toString().padStart(2, '0')}`;

  const storeHeadcount = monthlyManpower.filter(m => {
    if (isStoreFutureMonth) return true;
    if (isManpowerOnAbsence(m, storeTargetDate, data.refunds || [])) return false;

    const normStart = normalizeEthiopianDateString(m.startDate);
    const normEnd = normalizeEthiopianDateString(m.endDate);
    const mStart = `${storeFilterYM}-01`;
    const mEnd = `${storeFilterYM}-${storeDaysInMonth.toString().padStart(2, '0')}`;

    let startDay = 1;
    let endDay = storeDaysInMonth;

    if (normStart) {
      const [sY, sM, sD] = normStart.split('-');
      if (`${sY}-${sM}` === storeFilterYM) {
        startDay = parseInt(sD, 10) || 1;
      } else if (normStart > mStart) {
        startDay = storeDaysInMonth + 1;
      }
    }

    if (normEnd) {
      const [eY, eM, eD] = normEnd.split('-');
      if (`${eY}-${eM}` === storeFilterYM) {
        endDay = parseInt(eD, 10) || storeDaysInMonth;
      } else if (normEnd < mEnd) {
        endDay = 0;
      }
    }

    return storeCurrentDay >= startDay && storeCurrentDay <= endDay;
  }).length;

  const weekdaysForProgram = (Array.isArray(data.foodProgram) && data.foodProgram.length > 0)
    ? data.foodProgram.map(fp => fp.day)
    : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const mealIngredientsMap = data.mealIngredients || {};
  const hasAnyRecipe = weekdaysForProgram.some(
    day => Array.isArray(mealIngredientsMap[day]) && mealIngredientsMap[day].length > 0
  );

  // Inventory lookup by (normalized name, normalized measurement), never converting units
  const getInventoryStats = (itemName: string, unit: string): { unitPrice: number; totalStock: number; stockValue: number } | null => {
    const cleanName = (itemName || '').trim().toLowerCase();
    const cleanUnit = (unit || '').trim().toLowerCase();
    if (!cleanName || !cleanUnit) return null;

    const matching = inventoryItems.filter(item =>
      (item.name || '').trim().toLowerCase() === cleanName &&
      (item.measurement || '').trim().toLowerCase() === cleanUnit &&
      Number(item.singlePrice) > 0
    );
    if (matching.length === 0) return null;

    let totalWeight = 0;
    let weightedSum = 0;
    let simpleSum = 0;

    matching.forEach(item => {
      const price = Number(item.singlePrice) || 0;
      const qty = Math.max(0, Number(item.amount) || 0);
      totalWeight += qty;
      weightedSum += qty * price;
      simpleSum += price;
    });

    const unitPrice = totalWeight > 0 ? (weightedSum / totalWeight) : (simpleSum / matching.length);
    return {
      unitPrice,
      totalStock: totalWeight,
      stockValue: weightedSum
    };
  };

  let weeklyProgramCost = 0;
  const unpricedIngredientKeys = new Set<string>();
  const pricedRecipeKeys = new Set<string>();

  if (hasAnyRecipe) {
    weekdaysForProgram.forEach(day => {
      const ingredients = Array.isArray(mealIngredientsMap[day]) ? mealIngredientsMap[day] : [];
      let dayCost = 0;
      ingredients.forEach(ing => {
        const cleanName = (ing.itemName || '').trim().toLowerCase();
        const cleanUnit = (ing.unit || '').trim().toLowerCase();
        const stats = getInventoryStats(ing.itemName, ing.unit);
        if (!stats) {
          const missKey = `${cleanName}|${cleanUnit}`;
          if (missKey !== '|') unpricedIngredientKeys.add(missKey);
          return;
        }
        pricedRecipeKeys.add(`${cleanName}|${cleanUnit}`);
        const baseM = Number(ing.baseManpower) > 0 ? Number(ing.baseManpower) : 1;
        const neededQty = (Number(ing.totalAmount) / baseM) * storeHeadcount;
        dayCost += neededQty * stats.unitPrice;
      });
      weeklyProgramCost += dayCost;
    });
  }

  const unpricedIngredientsCount = unpricedIngredientKeys.size;
  const dailyProgramCost = weeklyProgramCost / 7;

  // Day-by-day simulation for remaining days of current month
  const remainingDaysInMonth = isStoreCurrentMonth ? Math.max(0, storeDaysInMonth - storeCurrentDay + 1) : 0;
  let stockCoveredDays = 0;
  let cashPlusStockDays = 0;
  let reachesMonthEnd = false;

  if (isStoreCurrentMonth && hasAnyRecipe && remainingDaysInMonth > 0) {
    const simStockMap = new Map<string, number>();
    const simPriceMap = new Map<string, number>();

    pricedRecipeKeys.forEach(key => {
      const [name, unit] = key.split('|');
      const stats = getInventoryStats(name, unit);
      if (stats) {
        simStockMap.set(key, stats.totalStock);
        simPriceMap.set(key, stats.unitPrice);
      }
    });

    const jsDayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const todayJsDay = new Date().getDay();
    let simCash = Math.max(0, moneyInHand);
    let stockChainActive = true;

    for (let offset = 0; offset < remainingDaysInMonth; offset++) {
      const weekdayName = jsDayNames[(todayJsDay + offset) % 7];
      const dayIngredients = Array.isArray(mealIngredientsMap[weekdayName]) ? mealIngredientsMap[weekdayName] : [];
      const trialStock = new Map(simStockMap);
      let dayAllFromStock = true;
      let dayCashNeeded = 0;

      dayIngredients.forEach(ing => {
        const key = `${(ing.itemName || '').trim().toLowerCase()}|${(ing.unit || '').trim().toLowerCase()}`;
        const unitPrice = simPriceMap.get(key);
        if (unitPrice === undefined) return; // Unpriced or mismatched unit ignored

        const baseM = Number(ing.baseManpower) > 0 ? Number(ing.baseManpower) : 1;
        const neededQty = (Number(ing.totalAmount) / baseM) * storeHeadcount;
        if (neededQty <= 0) return;

        const avail = trialStock.get(key) || 0;
        if (avail >= neededQty) {
          trialStock.set(key, avail - neededQty);
        } else {
          dayAllFromStock = false;
          const shortage = neededQty - avail;
          trialStock.set(key, 0);
          dayCashNeeded += shortage * unitPrice;
        }
      });

      const canCoverDay = dayCashNeeded <= 0 || (simCash > 0 && ((simCash / dayCashNeeded) * 1.01 >= 1));
      if (!canCoverDay) {
        break;
      }

      // Apply day consumption
      trialStock.forEach((v, k) => simStockMap.set(k, v));
      simCash = Math.max(0, simCash - dayCashNeeded);
      cashPlusStockDays += 1;

      if (dayAllFromStock && stockChainActive) {
        stockCoveredDays += 1;
      } else {
        stockChainActive = false;
      }
    }

    reachesMonthEnd = cashPlusStockDays >= remainingDaysInMonth;
  }

  // Section 3: Comparison (Full month + Remaining days for current month)
  const effectiveCashInHand = Math.max(0, moneyInHand);
  const fullMonthProgramCost = dailyProgramCost * storeDaysInMonth;
  const diffFullMonth = totalIncome - fullMonthProgramCost;

  let recipeStockValue = 0;
  if (isStoreCurrentMonth && hasAnyRecipe) {
    pricedRecipeKeys.forEach(key => {
      const [name, unit] = key.split('|');
      const stats = getInventoryStats(name, unit);
      if (stats) {
        recipeStockValue += stats.stockValue;
      }
    });
  }

  const remainingResources = effectiveCashInHand + recipeStockValue;
  const remainingNeed = dailyProgramCost * remainingDaysInMonth;
  const diffRemaining = remainingResources - remainingNeed;

  const getComparisonDiffClass = (resourcesAmt: number, needAmt: number): string => {
    const diff = resourcesAmt - needAmt;
    if (diff > 0) return 'text-green-400';
    if (diff < 0) {
      const isOver15Pct = resourcesAmt <= 0 ? needAmt > 0 : needAmt > resourcesAmt * 1.15;
      return isOver15Pct ? 'text-red-400' : 'text-gray-300';
    }
    return 'text-gray-300';
  };

  const formatSignedComparison = (val: number): string => {
    const rounded = Math.round(val);
    if (rounded > 0) return `+${rounded.toLocaleString()}`;
    if (rounded < 0) return `-${Math.abs(rounded).toLocaleString()}`;
    return '0';
  };

  // --- MARKET VOLATILITY ANALYSIS ---
  const marketVolatilityData = buildMarketVolatilityChart(
    data.expenses,
    selectedYear,
    selectedMonth,
    volatilityView
  );
  const { monthSummary, untilMonthSummary } = analyzeMarketPriceChanges(
    data.expenses,
    selectedYear,
    selectedMonth,
    { scope: 'thisMonth' }
  );
  const volatilitySummary = volatilityView === 'daily' ? monthSummary : untilMonthSummary;
  const volatilityTicks = (() => {
    if (volatilityView !== 'daily' || marketVolatilityData.length <= 8) {
      return undefined;
    }
    const len = marketVolatilityData.length;
    return marketVolatilityData
      .filter((_, idx) => idx === 0 || idx === len - 1 || (idx % 2 === 0 && idx < len - 2))
      .map((d) => d.displayName);
  })();
  const activeVolatilityPoint = selectedVolatilityBucket
    ? marketVolatilityData.find((p) => p.name === selectedVolatilityBucket) || null
    : null;
  const handleToggleVolatilityBucket = (bucketName: string) => {
    setSelectedVolatilityBucket((prev) => (prev === bucketName ? null : bucketName));
  };
  const formatVolatilityBucketTitle = (bucketName: string): string => {
    if (volatilityView === 'daily') {
      return formatEthiopianDate(bucketName, language);
    }
    const parts = bucketName.split('-');
    if (parts.length === 2) {
      const mIdx = parseInt(parts[1], 10) - 1;
      const mName = language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[mIdx] : ETHIOPIAN_MONTHS[mIdx];
      if (mName) return `${mName} ${parts[0]}`;
    }
    return bucketName;
  };

  // --- TOP 4 LISTS (Filtered by Month, Display-Only Grouping) ---
  const normalizeTopListName = (name?: string) => (name || '').trim().replace(/\s+/g, ' ');

  const groupTopEntries = <T extends { displayName?: string; totalValue: number; date?: string; amount?: number; measurement?: string }>(entries: T[]) => {
    const grouped = new Map<string, T & { entryCount: number }>();
    entries.forEach((item, idx) => {
      if (isNaN(item.totalValue) || item.totalValue <= 0) return;
      const cleanName = normalizeTopListName(item.displayName);
      const key = cleanName ? cleanName.toLowerCase() : `__empty_${idx}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.totalValue += item.totalValue;
        existing.entryCount += 1;
      } else {
        grouped.set(key, {
          ...item,
          displayName: cleanName || item.displayName,
          entryCount: 1
        });
      }
    });
    return Array.from(grouped.values())
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, 4);
  };

  const topExpenses = groupTopEntries([
    ...thisMonthExpenses.map(e => ({
        ...e,
        totalValue: e.category === 'Market' ? (Number(e.amount || 0) * Number(e.singlePrice || 0)) : Number(e.amount || 0),
        displayName: e.category === 'Market' ? e.itemName : (e.workerName || e.reason || t('expenditure'))
    })),
    ...thisMonthRefunds.map(r => ({
        ...r,
        date: r.stopDate,
        totalValue: Number(r.amount || 0),
        displayName: `${r.firstName} ${r.lastName} (${t('refund')})`
    }))
  ]);

  const topIncome = groupTopEntries([
    ...thisMonthIncomeItems.map(i => ({
        ...i,
        totalValue: Number(i.amount || 0) * Number(i.singlePrice || 0),
        displayName: i.name,
        displaySubtext: `${i.amount} ${t(i.measurement || '')}`
    })),
    ...thisMonthSubsidies.filter(s => s.type === 'Financial').map(s => ({
        ...s,
        totalValue: Number(s.amount || 0),
        displayName: s.itemName || s.source || t('subsidy'),
        displaySubtext: t('subsidy')
    })),
    ...thisMonthTransfers.map(tItem => ({
        ...tItem,
        totalValue: Number(tItem.amount || 0),
        displayName: tItem.description || t('transfer'),
        displaySubtext: t('budgetTransfer'),
        date: `${selectedYear}-${selectedMonth}-01`
    })),
    ...(manpowerMonthlyTotal > 0 ? [{
        id: 'manpower-total',
        totalValue: manpowerMonthlyTotal,
        displayName: t('topIncomeManpower'),
        amount: monthlyManpower.length,
        measurement: 'manpower',
        date: `${selectedYear}-${selectedMonth}-01`
    }] : [])
  ]);

  // --- CHART DATA PREP ---
  const expenseBreakdownData = [
      { name: t('market'), value: marketCost },
      { name: t('wage'), value: wageCost },
      { name: t('refunds'), value: refundCost },
      { name: t('operationalExpense'), value: otherCost },
  ].sort((a, b) => b.value - a.value);

  const incomeBreakdownData = [
      { name: t('manpower'), value: manpowerMonthlyTotal },
      { name: t('salesIncome'), value: incomeItemsMonthlyTotal },
      { name: t('subsidy'), value: subsidiesMonthlyTotal },
      { name: t('transfer'), value: transfersMonthlyTotal },
  ].sort((a, b) => b.value - a.value);

  const expenseBreakdownTotal = expenseBreakdownData.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const incomeBreakdownTotal = incomeBreakdownData.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  // Options for Dropdown
  const monthOptions = ETHIOPIAN_MONTHS.map((m, i) => ({
      value: (i + 1).toString().padStart(2, '0'),
      label: language === 'am' ? ETHIOPIAN_MONTHS_AMHARIC[i] : m
  }));
  
  const yearsOptions = Array.from({length: 63}, (_, i) => (2018 + i).toString());

  // Modal Handler
  const openModal = (type: typeof modalType) => {
      setModalType(type);
      setModalOpen(true);
  };

  const closeModal = () => {
      setModalOpen(false);
      setModalType(null);
  };

  const handleCommitteeRoleModeChange = (mode: 'mixed' | 'strict') => {
      if (isReadOnlyMode || localStorage.getItem('arms_readonly_mode') === 'true') return;
      const db = getDB();
      if ((db.committeeRoleMode === 'strict' ? 'strict' : 'mixed') === mode) return;
      const updated = saveCommitteeRoleMode(mode);
      setData(updated);
  };

  const openAddMemberModal = () => {
      if (isReadOnlyMode || localStorage.getItem('arms_readonly_mode') === 'true') return;
      setEditingMemberId(null);
      setMemberFormError('');
      setMemberForm({
          fullName: '',
          role: COMMITTEE_ROLES[0],
          command: '',
          rank: '',
          department: '',
          termType: 'permanent',
          termMonths: '6',
          startDate: getCurrentEthiopianDate(),
          description: ''
      });
      setMemberModalOpen(true);
  };

  const openEditMemberModal = (member: CommitteeMember) => {
      if (isReadOnlyMode || localStorage.getItem('arms_readonly_mode') === 'true') return;
      const isMonthsTerm = member.termType === 'months' || (!member.termType && Boolean(member.endDate));
      setEditingMemberId(member.id);
      setMemberFormError('');
      setMemberForm({
          fullName: member.fullName || '',
          role: member.role || COMMITTEE_ROLES[0],
          command: member.command || '',
          rank: member.rank || '',
          department: member.department || '',
          termType: isMonthsTerm ? 'months' : 'permanent',
          termMonths: member.termMonths && member.termMonths > 0 ? String(member.termMonths) : '6',
          startDate: member.startDate || getCurrentEthiopianDate(),
          description: member.description || ''
      });
      setMemberModalOpen(true);
  };

  const handleSaveMember = (e: React.FormEvent) => {
      e.preventDefault();
      if (isReadOnlyMode || localStorage.getItem('arms_readonly_mode') === 'true') return;

      const cleanName = memberForm.fullName.trim();
      if (!cleanName) {
          setMemberFormError(t('memberFullNameRequired'));
          return;
      }

      const monthsCount = parseInt(memberForm.termMonths, 10);
      if (memberForm.termType === 'months' && (isNaN(monthsCount) || monthsCount < 1)) {
          setMemberFormError(t('termMonthsRequired'));
          return;
      }

      const db = getDB();
      const existingList = Array.isArray(db.committeeMembers) ? [...db.committeeMembers] : [];
      const startDate = memberForm.startDate || getCurrentEthiopianDate();
      const computedEndDate = memberForm.termType === 'months'
          ? addMonthsToEthiopianDate(startDate, monthsCount)
          : undefined;

      const nextRecord: CommitteeMember = {
          id: editingMemberId || Math.random().toString(36).substr(2, 9),
          fullName: cleanName,
          role: memberForm.role || COMMITTEE_ROLES[0],
          ...(memberForm.command ? { command: memberForm.command } : {}),
          ...(memberForm.rank ? { rank: memberForm.rank } : {}),
          ...(memberForm.department.trim() ? { department: memberForm.department.trim() } : {}),
          termType: memberForm.termType,
          ...(memberForm.termType === 'months' ? { termMonths: monthsCount } : {}),
          startDate,
          ...(computedEndDate ? { endDate: computedEndDate } : {}),
          ...(memberForm.description.trim() ? { description: memberForm.description.trim() } : {}),
          expired: false
      };

      const nextMembers = editingMemberId
          ? existingList.map((item) => (item.id === editingMemberId ? nextRecord : item))
          : [...existingList, nextRecord];

      const updated = saveCommitteeMembers(nextMembers);
      setData(updated);
      setMemberModalOpen(false);
      setEditingMemberId(null);
      setMemberFormError('');
  };

  const confirmDeleteMember = () => {
      if (!deleteMemberConfirmId) return;
      if (isReadOnlyMode || localStorage.getItem('arms_readonly_mode') === 'true') {
          setDeleteMemberConfirmId(null);
          return;
      }
      const db = getDB();
      const nextMembers = (db.committeeMembers || []).filter((item) => item.id !== deleteMemberConfirmId);
      const updated = saveCommitteeMembers(nextMembers);
      setData(updated);
      if (expandedMemberId === deleteMemberConfirmId) {
          setExpandedMemberId(null);
      }
      setDeleteMemberConfirmId(null);
  };

  const renderModalContent = () => {
      if (!modalType) return null;

      let title = "";
      let content = null;

      if (modalType === 'manpower') {
          title = `${t('manpowerEntry')} (${selectedYear}-${selectedMonth})`;
          content = (
              <table className="w-full text-sm text-left text-gray-400">
                  <thead className="bg-black/40 text-gold-500 uppercase text-xs">
                      <tr><th className="p-1.5 md:p-2 w-8 text-center">{t('sno')}</th><th className="p-2 md:p-3">{t('rank')}</th><th className="p-2 md:p-3">{t('firstName')}</th><th className="p-2 md:p-3">{t('type')}</th><th className="p-2 md:p-3 text-right">{t('amount')}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                      {monthlyManpower.map((m, i) => (
                          <tr key={i} className="hover:bg-white/5">
                              <td className="p-1.5 md:p-2 w-8 text-center text-gray-500 font-mono text-xs">{i + 1}</td>
                              <td className="p-2">{t(m.rank)}</td>
                              <td className="p-2 font-bold text-white">{m.firstName} {m.lastName}</td>
                              <td className="p-2"><span className="bg-blue-900/50 text-blue-300 px-2 py-0.5 rounded text-[10px] md:text-xs whitespace-nowrap">{t(m.type)}</span></td>
                              <td className="p-2 text-right font-mono whitespace-nowrap">
                                  {isCreditCancelled(m) ? (
                                      <span className="inline-flex items-center gap-1.5">
                                          <span className="text-gray-300">0</span>
                                          <span className="bg-gray-800 text-gray-300 border border-gray-600 px-1.5 py-0.5 rounded text-[10px] font-sans leading-tight">{t('ce_badgeCreditCancelled')}</span>
                                      </span>
                                  ) : isCreditEater(m) ? (
                                      <span className="inline-flex items-center gap-1.5">
                                          <span className="text-gray-300">0</span>
                                          <span className="bg-amber-900/50 text-amber-300 border border-amber-500/40 px-1.5 py-0.5 rounded text-[10px] font-sans leading-tight">{t('ce_badgeCredit')}</span>
                                      </span>
                                  ) : (
                                      (Number(m.amount) || 0).toLocaleString()
                                  )}
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          );
      } else if (modalType === 'sales') {
          title = `${t('salesIncome')} (${selectedYear}-${selectedMonth})`;
          content = (
              <table className="w-full text-sm text-left text-gray-400">
                  <thead className="bg-black/40 text-gold-500 uppercase text-xs">
                      <tr><th className="p-1.5 md:p-2 w-8 text-center">{t('sno')}</th><th className="p-2 md:p-3">{t('date')}</th><th className="p-2 md:p-3">{t('item')}</th><th className="p-2 md:p-3">{t('quantity')}</th><th className="p-2 md:p-3 text-right">{t('totalCost')}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                      {thisMonthIncomeItems.map((item, i) => (
                          <tr key={i} className="hover:bg-white/5">
                              <td className="p-1.5 md:p-2 w-8 text-center text-gray-500 font-mono text-xs">{i + 1}</td>
                              <td className="p-2 text-xs whitespace-nowrap">{formatEthiopianDate(item.date, language)}</td>
                              <td className="p-2 font-bold text-white">{item.name}</td>
                              <td className="p-2 whitespace-nowrap">{item.amount} {t(item.measurement)}</td>
                              <td className="p-2 text-right font-mono text-green-400">{(Number(item.amount) * Number(item.singlePrice)).toLocaleString()}</td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          );
      } else if (modalType === 'store') {
          title = `${t('storeValue')} (${selectedYear}-${selectedMonth})`;
          content = (
              <table className="w-full text-sm text-left text-gray-400">
                  <thead className="bg-black/40 text-gold-500 uppercase text-xs">
                      <tr><th className="p-1.5 md:p-2 w-8 text-center">{t('sno')}</th><th className="p-2 md:p-3">{t('itemName')}</th><th className="p-2 md:p-3">{t('inStock')}</th><th className="p-2 md:p-3 text-right">{t('estimatedValue')}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                      {inventoryItems.map((item, i) => (
                          <tr key={i} className="hover:bg-white/5">
                              <td className="p-1.5 md:p-2 w-8 text-center text-gray-500 font-mono text-xs">{i + 1}</td>
                              <td className="p-2 font-bold text-white">{item.name}</td>
                              <td className="p-2 whitespace-nowrap">{item.amount} {t(item.measurement)}</td>
                              <td className="p-2 text-right font-mono text-green-400">{(Number(item.amount) * Number(item.singlePrice)).toLocaleString()}</td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          );
      } else if (modalType === 'refunds') {
          title = `${t('refunds')} (${selectedYear}-${selectedMonth})`;
          content = (
              <table className="w-full text-sm text-left text-gray-400">
                  <thead className="bg-black/40 text-gold-500 uppercase text-xs">
                      <tr><th className="p-1.5 md:p-2 w-8 text-center">{t('sno')}</th><th className="p-2 md:p-3">{t('date')}</th><th className="p-2 md:p-3">{t('manpower')}</th><th className="p-2 md:p-3">{t('description')}</th><th className="p-2 md:p-3 text-right">{t('amount')}</th></tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                      {thisMonthRefunds.map((r, i) => (
                          <tr key={i} className="hover:bg-white/5">
                              <td className="p-1.5 md:p-2 w-8 text-center text-gray-500 font-mono text-xs">{i + 1}</td>
                              <td className="p-2 text-xs whitespace-nowrap">{formatEthiopianDate(r.stopDate, language)}</td>
                              <td className="p-2 font-bold text-white">{t(r.rank)} {r.firstName}</td>
                              <td className="p-2 text-xs max-w-[100px] md:max-w-[150px] truncate">{r.description}</td>
                              <td className="p-2 text-right font-mono text-orange-400">-{Number(r.amount).toLocaleString()}</td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          );
      }

      return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200 arms-modal-backdrop">
              <div className="bg-slate-900 border border-gold-500 rounded-xl shadow-2xl w-[95%] md:w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden arms-modal-panel">
                  <div className="p-4 border-b border-gray-700 flex justify-between items-center bg-military-900/50 rounded-t-xl shrink-0">
                      <h3 className="text-lg md:text-xl font-bold text-gold-500 flex items-center gap-2">
                          <Activity size={20}/> {title}
                      </h3>
                      <button onClick={closeModal} className="p-2 hover:bg-red-900/50 text-gray-400 hover:text-white rounded-full transition">
                          <X size={20} />
                      </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-auto p-2 md:p-4 custom-scrollbar">
                      <div className="overflow-x-auto">
                        {content}
                      </div>
                  </div>
                  <div className="p-3 border-t border-gray-700 bg-black/20 text-right text-xs text-gray-500 shrink-0">
                      {t('close')}
                  </div>
              </div>
          </div>
      );
  };

  const renderMemberModal = () => {
      if (!memberModalOpen) return null;
      const parsedMonths = parseInt(memberForm.termMonths, 10);
      const previewEndDate = memberForm.termType === 'months' && !isNaN(parsedMonths) && parsedMonths >= 1
          ? addMonthsToEthiopianDate(memberForm.startDate || getCurrentEthiopianDate(), parsedMonths)
          : '';

      return (
          <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200 arms-modal-backdrop">
              <div className="bg-slate-900 border border-gold-500 rounded-xl shadow-2xl w-[95%] md:w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden arms-modal-panel">
                  <div className="p-4 border-b border-gray-700 flex justify-between items-center bg-military-900/50 rounded-t-xl shrink-0">
                      <h3 className="text-base md:text-lg font-bold text-gold-500 flex items-center gap-2">
                          <UserPlus size={18} />
                          {editingMemberId ? t('editMember') : t('addMember')}
                      </h3>
                      <button
                          type="button"
                          onClick={() => setMemberModalOpen(false)}
                          className="p-2 hover:bg-red-900/50 text-gray-400 hover:text-white rounded-full transition"
                      >
                          <X size={18} />
                      </button>
                  </div>
                  <form onSubmit={handleSaveMember} className="flex-1 min-h-0 overflow-y-auto p-4 md:p-5 space-y-4 custom-scrollbar">
                      <div className="bg-black/30 border border-gray-700/80 rounded-xl p-2.5 space-y-1.5">
                          <div className={`inline-flex items-center gap-1 bg-black/40 rounded-lg p-1 border border-gray-700 w-full ${isReadOnlyMode ? 'opacity-60' : ''}`}>
                              <button
                                  type="button"
                                  disabled={isReadOnlyMode}
                                  onClick={() => handleCommitteeRoleModeChange('mixed')}
                                  className={`flex-1 px-2.5 py-1 text-[11px] font-bold rounded transition ${
                                      (data.committeeRoleMode === 'strict' ? 'strict' : 'mixed') === 'mixed'
                                          ? 'bg-gold-500 text-black'
                                          : 'text-gray-400 hover:text-white'
                                  } ${isReadOnlyMode ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                              >
                                  {t('mixedRolesMode')}
                              </button>
                              <button
                                  type="button"
                                  disabled={isReadOnlyMode}
                                  onClick={() => handleCommitteeRoleModeChange('strict')}
                                  className={`flex-1 px-2.5 py-1 text-[11px] font-bold rounded transition ${
                                      (data.committeeRoleMode === 'strict' ? 'strict' : 'mixed') === 'strict'
                                          ? 'bg-gold-500 text-black'
                                          : 'text-gray-400 hover:text-white'
                                  } ${isReadOnlyMode ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                              >
                                  {t('strictRolesMode')}
                              </button>
                          </div>
                          <p className="text-[11px] text-gray-400 leading-snug px-0.5">
                              {(data.committeeRoleMode === 'strict' ? 'strict' : 'mixed') === 'strict' ? t('strictRolesDesc') : t('mixedRolesDesc')}
                          </p>
                      </div>

                      {memberFormError && (
                          <div className="p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
                              <AlertTriangle size={14} className="shrink-0" />
                              <span>{memberFormError}</span>
                          </div>
                      )}

                      <div>
                          <label className="text-xs text-gray-400 font-bold uppercase block mb-1">{t('fullName')} *</label>
                          <input
                              type="text"
                              value={memberForm.fullName}
                              onChange={e => setMemberForm(prev => ({ ...prev, fullName: e.target.value }))}
                              placeholder={t('fullName')}
                              className="w-full bg-military-900/80 border border-gray-600 rounded-lg p-2.5 text-sm text-white focus:border-gold-500 outline-none"
                              required
                          />
                      </div>

                      <div>
                          <label className="text-xs text-gray-400 font-bold uppercase block mb-1">{t('role')} *</label>
                          <CustomSelect
                              value={memberForm.role}
                              onChange={val => setMemberForm(prev => ({ ...prev, role: val }))}
                              options={COMMITTEE_ROLES.map(r => ({ value: r, label: r }))}
                              placeholder={t('selectRolePlaceholder')}
                          />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                              <label className="text-xs text-gray-400 font-bold uppercase block mb-1">{t('command')}</label>
                              <CustomSelect
                                  value={memberForm.command}
                                  onChange={val => setMemberForm(prev => ({ ...prev, command: val as Command, rank: '' }))}
                                  options={Object.values(Command).map(c => ({ value: c, label: t(c) }))}
                                  placeholder={t('select')}
                              />
                          </div>
                          <div>
                              <label className="text-xs text-gray-400 font-bold uppercase block mb-1">{t('rank')}</label>
                              <GroupedRankSelect
                                  value={memberForm.rank}
                                  onChange={val => setMemberForm(prev => ({ ...prev, rank: val }))}
                                  command={memberForm.command}
                                  placeholder={t('select')}
                              />
                          </div>
                      </div>

                      <div>
                          <label className="text-xs text-gray-400 font-bold uppercase block mb-1">{t('departmentLabel')}</label>
                          <input
                              type="text"
                              value={memberForm.department}
                              onChange={e => setMemberForm(prev => ({ ...prev, department: e.target.value }))}
                              placeholder={t('departmentPlaceholder')}
                              className="w-full bg-military-900/80 border border-gray-600 rounded-lg p-2.5 text-sm text-white focus:border-gold-500 outline-none"
                          />
                      </div>

                      <div className="bg-black/25 border border-gray-700/70 rounded-xl p-3 space-y-3">
                          <label className="text-xs text-gold-400 font-bold uppercase block">{t('termLabel')}</label>
                          <div className="grid grid-cols-2 gap-2">
                              <button
                                  type="button"
                                  onClick={() => setMemberForm(prev => ({ ...prev, termType: 'permanent' }))}
                                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition ${
                                      memberForm.termType === 'permanent'
                                          ? 'bg-gold-500 text-black border-gold-500'
                                          : 'bg-slate-800 text-gray-300 border-gray-600 hover:border-gray-500'
                                  }`}
                              >
                                  {t('permanentTerm')}
                              </button>
                              <button
                                  type="button"
                                  onClick={() => setMemberForm(prev => ({ ...prev, termType: 'months' }))}
                                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition ${
                                      memberForm.termType === 'months'
                                          ? 'bg-gold-500 text-black border-gold-500'
                                          : 'bg-slate-800 text-gray-300 border-gray-600 hover:border-gray-500'
                                  }`}
                              >
                                  {t('monthsTermOption')}
                              </button>
                          </div>

                          {memberForm.termType === 'months' && (
                              <div>
                                  <label className="text-xs text-gray-400 block mb-1">{t('monthsCountLabel')}</label>
                                  <input
                                      type="number"
                                      min={1}
                                      max={120}
                                      value={memberForm.termMonths}
                                      onChange={e => setMemberForm(prev => ({ ...prev, termMonths: e.target.value }))}
                                      className="w-full bg-military-900/80 border border-gray-600 rounded-lg p-2.5 text-sm text-white focus:border-gold-500 outline-none font-mono"
                                  />
                              </div>
                          )}

                          <div>
                              <label className="text-xs text-gray-400 block mb-1">{t('startDate')}</label>
                              <EthiopianDatePicker
                                  value={memberForm.startDate}
                                  onChange={val => setMemberForm(prev => ({ ...prev, startDate: val }))}
                              />
                          </div>

                          {previewEndDate && (
                              <div className="text-xs text-gray-300 flex items-center justify-between pt-1 border-t border-gray-700/60">
                                  <span className="text-gray-400">{t('termEndDatePreview')}:</span>
                                  <span className="font-mono text-gold-400 font-bold">{formatEthiopianDate(previewEndDate, language)}</span>
                              </div>
                          )}
                      </div>

                      <div>
                          <label className="text-xs text-gray-400 font-bold uppercase block mb-1">
                              {t('description')} <span className="text-gray-500 normal-case font-normal">({t('optionalLabel')})</span>
                          </label>
                          <textarea
                              rows={2}
                              value={memberForm.description}
                              onChange={e => setMemberForm(prev => ({ ...prev, description: e.target.value }))}
                              placeholder={t('description')}
                              className="w-full bg-military-900/80 border border-gray-600 rounded-lg p-2.5 text-sm text-white focus:border-gold-500 outline-none resize-none"
                          />
                      </div>

                      <div className="flex gap-2 justify-end pt-2 border-t border-gray-700">
                          <button
                              type="button"
                              onClick={() => setMemberModalOpen(false)}
                              className="px-4 py-2 rounded-lg text-xs font-bold text-gray-300 border border-gray-600 hover:bg-gray-800 transition"
                          >
                              {t('cancel')}
                          </button>
                          <button
                              type="submit"
                              className="px-5 py-2 rounded-lg text-xs font-bold bg-gold-500 hover:bg-gold-600 text-black transition shadow-lg"
                          >
                              {t('save')}
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      );
  };

  const committeeMembersList = Array.isArray(data.committeeMembers) ? data.committeeMembers : [];
  const extraCommitteeRoles: string[] = Array.from(
      new Set<string>(
          committeeMembersList
              .map(m => (m.role || '').trim())
              .filter((r): r is string => Boolean(r) && !(COMMITTEE_ROLES as readonly string[]).includes(r))
      )
  );
  const orderedCommitteeRoles: string[] = [...COMMITTEE_ROLES, ...extraCommitteeRoles];
  const expiredRoleWarnings = orderedCommitteeRoles
      .map(role => {
          const hasMembers = committeeMembersList.some(m => (m.role || '').trim() === role);
          if (!hasMembers) return null;
          const res = getCurrentCommitteeMemberByRole(committeeMembersList, role, currentEthDate);
          return res.allExpired ? role : null;
      })
      .filter((r): r is string => Boolean(r));

  return (
    <div className="space-y-4 md:space-y-6 pb-12 relative">
      {modalOpen && renderModalContent()}
      {renderMemberModal()}
      <ConfirmDialog
          isOpen={Boolean(deleteMemberConfirmId)}
          title={t('confirmDeleteTitle')}
          message={t('deleteMemberConfirm')}
          onConfirm={confirmDeleteMember}
          onCancel={() => setDeleteMemberConfirmId(null)}
          isDanger={true}
      />

      {isReadOnlyMode && (
          <>
              <button
                  type="button"
                  onClick={() => setIsFinderOpen(true)}
                  className="w-full min-h-[64px] bg-military-900 hover:bg-military-800 border border-gold-500/60 rounded-xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left shadow-lg transition cursor-pointer"
              >
                  <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-lg bg-gold-500/15 border border-gold-500/40 flex items-center justify-center text-gold-400 shrink-0">
                          <Search size={22} />
                      </div>
                      <div className="min-w-0">
                          <div className="text-sm sm:text-base font-bold text-white leading-snug break-words">
                              {t('vf_entryTitle')}
                          </div>
                          <div className="text-xs text-gray-300 leading-snug break-words mt-0.5">
                              {t('vf_entrySubtitle')}
                          </div>
                      </div>
                  </div>
                  <ChevronRight size={20} className="text-gold-400 shrink-0" />
              </button>
              <ViewerFinder
                  isOpen={isFinderOpen}
                  onClose={() => setIsFinderOpen(false)}
                  data={data}
                  defaultMonth={selectedMonth}
                  defaultYear={selectedYear}
              />
          </>
      )}

      {/* FILTER BAR */}
      <div className="bg-military-900 p-4 rounded-xl border border-military-700 flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between shadow-lg min-w-0">
          <div className="flex flex-wrap items-center justify-between lg:justify-start gap-2 w-full lg:w-auto shrink-0">
              <div className="flex items-center gap-2 text-gold-500">
                  <Filter size={20} />
                  <span className="font-bold text-sm uppercase tracking-wide">{t('filters')}</span>
              </div>
              {isReadOnlyMode && (
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-400 font-mono">
                      <span>
                          {t('updatedAtLabel')}:{' '}
                          {refreshStatus.lastCheckedAt
                            ? new Date(refreshStatus.lastCheckedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
                            : '--:--'}
                      </span>
                      <button
                          type="button"
                          onClick={() => void refreshReadOnlyData({ manual: true })}
                          disabled={refreshStatus.isManualRefreshing}
                          title={t('refreshDataTooltip')}
                          aria-label={t('refreshDataTooltip')}
                          className="p-1 rounded hover:bg-military-800 text-gray-400 hover:text-gold-500 transition disabled:opacity-60 cursor-pointer"
                      >
                          <RefreshCw size={13} className={refreshStatus.isManualRefreshing ? 'animate-spin' : ''} />
                      </button>
                  </div>
              )}
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap md:flex-row lg:flex-nowrap gap-3 w-full lg:w-auto items-stretch lg:items-end min-w-0">
              <div className="flex gap-3 w-full sm:w-auto md:w-full md:flex-1 lg:w-auto min-w-0">
                  <div className="w-1/2 sm:w-36 md:w-1/2 lg:w-40 flex flex-col gap-1 min-w-0">
                      <span className="text-[10px] uppercase font-mono text-amber-500 font-bold truncate">{language === 'en' ? 'Month' : 'ወር'}</span>
                      <CustomSelect 
                          value={selectedMonth}
                          onChange={val => setSelectedMonth(val)}
                          options={monthOptions}
                          className="text-sm font-bold"
                      />
                  </div>
                  <div className="w-1/2 sm:w-28 md:w-1/2 lg:w-32 flex flex-col gap-1 min-w-0">
                      <span className="text-[10px] uppercase font-mono text-amber-500 font-bold truncate">{language === 'en' ? 'Year' : 'ዓመት'}</span>
                      <CustomSelect 
                          value={selectedYear}
                          onChange={val => setSelectedYear(val)}
                          options={yearsOptions}
                          className="text-sm font-bold"
                      />
                  </div>
              </div>
              <div className="w-full sm:w-72 md:w-full lg:w-[304px] flex flex-col gap-1 min-w-0">
                  <span className="text-[10px] uppercase font-mono text-amber-500 font-bold flex items-center gap-1.5 truncate">
                    {language === 'en' ? 'Available File Path' : 'የሚገኝ የፋይል መንገድ'}
                    {isLoadingFile && <div className="w-3 h-3 rounded-full border-2 border-amber-500 border-t-transparent animate-spin shrink-0"></div>}
                  </span>
                  <CustomSelect 
                      value={selectedFilePath}
                      onChange={val => handleFilePathChange(val)}
                      options={availablePaths.map(p => {
                        const isMine = getMyOwnFilePath() && p === getMyOwnFilePath();
                        return {
                          value: p,
                          label: formatFilePathNice(p, !!isMine, language as 'en' | 'am'),
                          className: isMine 
                            ? 'border-2 border-emerald-500/80 bg-emerald-950/60 text-emerald-400 font-bold my-0.5 rounded-lg shadow-[0_0_10px_rgba(16,185,129,0.2)]' 
                            : 'hover:bg-slate-800/80'
                        };
                      })}
                      placeholder={language === 'en' ? 'Select File Path' : 'የፋይል መንገድ ይምረጡ'}
                      className="text-xs font-mono text-amber-400 border border-amber-500/30 bg-amber-500/5"
                  />
              </div>
          </div>
      </div>   

      <div className={`grid grid-cols-1 ${isSidebarOpen ? 'md:grid-cols-1' : 'md:grid-cols-2'} lg:grid-cols-2 gap-4 md:gap-6`}>
          {/* Card 1: Ethiopian Date & Time */}
          <div className="bg-black/20 rounded-xl p-3 md:p-4 border border-military-700 flex flex-row items-center justify-between lg:flex-row lg:items-center lg:justify-between gap-3 shadow-lg min-w-0">
               <div className="flex items-center gap-3 min-w-0">
                   <div className="bg-gold-500/20 p-2 md:p-3 rounded-full text-gold-500 animate-pulse shrink-0">
                       <Clock size={20} className="md:w-6 md:h-6" />
                   </div>
                   <div className="min-w-0">
                       <h4 className="text-white font-bold text-xs sm:text-sm md:text-sm lg:text-base truncate">{t('ethiopianDate')}</h4>
                       <p className="text-[11px] sm:text-xs md:text-xs lg:text-sm text-gold-500 font-bold break-words">{formatEthiopianDate(getCurrentEthiopianDate(), language)}</p>
                   </div>
               </div>
               <div className="text-gray-400 font-mono text-xs sm:text-sm md:text-xs lg:text-base font-bold tracking-normal sm:tracking-wider whitespace-nowrap shrink-0 ml-auto md:ml-11 lg:ml-auto">
                   {currentTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second: '2-digit'})}
               </div>
          </div>

          {/* Card 2: System Status */}
          {(() => {
            type StatusCheckRow = {
              id: string;
              label: string;
              message: string;
              severity: HealthSeverity;
            };

            const isOnlineBrowser = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
            const ghCfg = getGitHubConfig();
            const isSyncConfigured = Boolean(
              ghCfg && ghCfg.enabled && ghCfg.owner?.trim() && ghCfg.repo?.trim() && ghCfg.token?.trim()
            );

            const isRawDataUnreadable = (() => {
              const key = isReadOnlyMode ? 'arms_shared_database' : 'arms_db';
              try {
                const raw = localStorage.getItem(key);
                if (!raw) return false;
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object') return true;
                return false;
              } catch {
                return true;
              }
            })();

            const hasExpectedCollections =
              !isRawDataUnreadable &&
              Array.isArray(data.manpower) &&
              Array.isArray(data.incomeItems) &&
              Array.isArray(data.subsidies) &&
              Array.isArray(data.transfers) &&
              Array.isArray(data.expenses) &&
              Array.isArray(data.refunds) &&
              Array.isArray(data.storeItems) &&
              Array.isArray(data.storeOrders);

            const monthHasRecords = monthlyManpower.length > 0 || thisMonthExpenses.length > 0;
            const mpIssues = analyzeManpowerIssues(monthlyManpower);
            const crossMonthCount = mpIssues.crossMonthRecords.filter(i => i.reason === 'cross_month').length;
            const duplicateGroupCount = mpIssues.duplicateGroups.length;
            const hasDataProblems = crossMonthCount > 0 || duplicateGroupCount > 0;
            const storageUsage = estimateAppLocalStorageUsage();

            const checks: StatusCheckRow[] = [];

            // 1. Internet
            const networkOffline = !isOnlineBrowser || (!isReadOnlyMode && isSyncConfigured && (remoteHealth?.repoStatus === 'OFFLINE' || remoteHealth?.repoStatus === 'NETWORK'));
            checks.push({
              id: 'internet',
              label: t('statusInternetLabel'),
              message: networkOffline ? t('statusOffline') : t('statusInternetOk'),
              severity: networkOffline ? 'problem' : 'ok'
            });

            if (isReadOnlyMode) {
              // View-only mode: do not call GitHub; use existing auto-refresh service state
              const refreshTimeText = refreshStatus.lastCheckedAt
                ? new Date(refreshStatus.lastCheckedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
                : null;
              checks.push({
                id: 'viewOnlyRefresh',
                label: t('statusLastRefreshLabel'),
                message: refreshStatus.authError
                  ? t('statusViewOnlyAuthError')
                  : refreshTimeText
                    ? refreshTimeText
                    : t('statusViewOnlyRefreshPending'),
                severity: refreshStatus.authError ? 'problem' : 'ok'
              });
            } else if (!isSyncConfigured) {
              // Normal state when sync is not configured / not enabled
              checks.push({
                id: 'syncNotConfigured',
                label: t('statusGitHubLabel'),
                message: t('statusSyncNotConfigured'),
                severity: 'neutral'
              });
            } else {
              // 2. GitHub connection
              const repoStatus = remoteHealth?.repoStatus;
              if (!repoStatus) {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubChecking'),
                  severity: 'neutral'
                });
              } else if (repoStatus === 'OK') {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubOk'),
                  severity: 'ok'
                });
              } else if (repoStatus === 'UNAUTHORIZED') {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubUnauthorized'),
                  severity: 'problem'
                });
              } else if (repoStatus === 'RATE_LIMIT') {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubRateLimit'),
                  severity: 'warning'
                });
              } else if (repoStatus === 'FORBIDDEN') {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubForbidden'),
                  severity: 'problem'
                });
              } else if (repoStatus === 'NOT_FOUND') {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubNotFound'),
                  severity: 'problem'
                });
              } else if (repoStatus === 'TIMEOUT') {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubTimeout'),
                  severity: 'warning'
                });
              } else if (repoStatus === 'OFFLINE' || repoStatus === 'NETWORK') {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusOffline'),
                  severity: 'problem'
                });
              } else {
                checks.push({
                  id: 'github',
                  label: t('statusGitHubLabel'),
                  message: t('statusGitHubError'),
                  severity: 'problem'
                });
              }

              // 3. Write permission
              if (remoteHealth?.repoStatus === 'OK' && remoteHealth.canPush !== null) {
                checks.push({
                  id: 'writePerm',
                  label: t('statusWritePermLabel'),
                  message: remoteHealth.canPush ? t('statusWritePermOk') : t('statusWritePermWarn'),
                  severity: remoteHealth.canPush ? 'ok' : 'warning'
                });
              }

              // 4. Data file
              if (remoteHealth?.repoStatus === 'OK' && remoteHealth.fileStatus !== 'SKIPPED') {
                checks.push({
                  id: 'dataFile',
                  label: t('statusDataFileLabel'),
                  message:
                    remoteHealth.fileStatus === 'OK'
                      ? t('statusDataFileOk')
                      : remoteHealth.fileStatus === 'NOT_FOUND'
                        ? t('statusDataFileNotFound')
                        : t('statusDataFileReadError'),
                  severity: remoteHealth.fileStatus === 'OK' ? 'ok' : 'problem'
                });
              }

              // 5. Token expiry (only when header or manual date exists)
              if (remoteHealth?.tokenExpiryDate) {
                const daysLeft = getDaysUntilExpiry(remoteHealth.tokenExpiryDate);
                if (daysLeft !== null) {
                  if (daysLeft < 0) {
                    checks.push({
                      id: 'tokenExpiry',
                      label: t('statusTokenExpiryLabel'),
                      message: t('statusTokenExpired'),
                      severity: 'problem'
                    });
                  } else if (daysLeft <= TOKEN_EXPIRY_WARNING_DAYS) {
                    checks.push({
                      id: 'tokenExpiry',
                      label: t('statusTokenExpiryLabel'),
                      message: `${t('statusTokenExpiresSoon')} ${daysLeft}`,
                      severity: 'warning'
                    });
                  } else {
                    checks.push({
                      id: 'tokenExpiry',
                      label: t('statusTokenExpiryLabel'),
                      message: `${t('statusTokenExpiryOkDays')} ${daysLeft}`,
                      severity: 'ok'
                    });
                  }
                }
              }

              // 6. Rate limit
              if (remoteHealth?.rateLimitRemaining !== null && remoteHealth?.rateLimitRemaining !== undefined) {
                const isLow = remoteHealth.rateLimitRemaining < RATE_LIMIT_WARNING_THRESHOLD;
                checks.push({
                  id: 'rateLimit',
                  label: t('statusRateLimitLabel'),
                  message: isLow
                    ? `${t('statusRateLimitLow')} ${remoteHealth.rateLimitRemaining}`
                    : `${t('statusRateLimitRemaining')} ${remoteHealth.rateLimitRemaining}`,
                  severity: isLow ? 'warning' : 'ok'
                });
              }

              // 7. Last sync
              const lastSync = readLastSyncStatus();
              const formattedSyncTime = lastSync.lastSuccessAt
                ? new Date(lastSync.lastSuccessAt).toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })
                : null;
              checks.push({
                id: 'lastSync',
                label: t('statusLastSyncLabel'),
                message: lastSync.lastFailed
                  ? (formattedSyncTime ? `${t('statusLastSyncFailed')} (${formattedSyncTime})` : t('statusLastSyncFailed'))
                  : (formattedSyncTime || t('statusLastSyncNever')),
                severity: lastSync.lastFailed ? 'warning' : 'ok'
              });
            }

            // 9. Data available (all modes)
            checks.push({
              id: 'dataAvailable',
              label: t('statusDataAvailableLabel'),
              message: !hasExpectedCollections
                ? t('statusDataUnreadable')
                : !monthHasRecords
                  ? t('statusNoDataThisMonth')
                  : t('statusDataAvailableOk'),
              severity: !hasExpectedCollections ? 'problem' : !monthHasRecords ? 'warning' : 'ok'
            });

            // 10. Data problems for selected month (all modes)
            const problemParts: string[] = [];
            if (crossMonthCount > 0) problemParts.push(`${t('statusCrossMonthCount')} ${crossMonthCount}`);
            if (duplicateGroupCount > 0) problemParts.push(`${t('statusDuplicatePeopleCount')} ${duplicateGroupCount}`);
            checks.push({
              id: 'dataProblems',
              label: t('statusDataProblemsLabel'),
              message: hasDataProblems ? problemParts.join(' • ') : t('statusDataProblemsOk'),
              severity: hasDataProblems ? 'warning' : 'ok'
            });

            // 11. Local storage (all modes)
            checks.push({
              id: 'localStorage',
              label: t('statusLocalStorageLabel'),
              message: storageUsage.isWarning
                ? `${t('statusLocalStorageHigh')} (${storageUsage.percent}%)`
                : `${storageUsage.percent}%`,
              severity: storageUsage.isWarning ? 'warning' : 'ok'
            });

            const firstProblem = checks.find(c => c.severity === 'problem');
            const firstWarning = checks.find(c => c.severity === 'warning');
            const overallState: 'problem' | 'warning' | 'ok' = firstProblem
              ? 'problem'
              : firstWarning
                ? 'warning'
                : 'ok';

            const summaryText = firstProblem
              ? firstProblem.message
              : firstWarning
                ? firstWarning.message
                : (!isReadOnlyMode && !isSyncConfigured ? t('statusSyncNotConfigured') : t('statusAllChecksOk'));

            const badgeLabel =
              overallState === 'problem'
                ? t('statusProblem')
                : overallState === 'warning'
                  ? t('statusNeedsAttention')
                  : t('statusOk');

            const iconWrapClass =
              overallState === 'problem'
                ? 'bg-red-500/20 text-red-500'
                : overallState === 'warning'
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'bg-green-500/20 text-green-500';

            const badgeClass =
              overallState === 'problem'
                ? 'text-red-400 bg-red-900/20 border-red-500/30'
                : overallState === 'warning'
                  ? 'text-amber-400 bg-amber-900/20 border-amber-500/30'
                  : 'text-green-500 bg-green-900/20 border-green-500/30';

            return (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsStatusModalOpen(true);
                    if (!isReadOnlyMode) {
                      void triggerHealthCheck(true);
                    }
                  }}
                  className="bg-black/20 hover:bg-black/30 rounded-xl p-3 md:p-4 border border-military-700 flex flex-row items-center justify-between lg:flex-row lg:items-center lg:justify-between gap-3 shadow-lg min-w-0 text-left transition cursor-pointer w-full"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 md:p-3 rounded-full shrink-0 ${iconWrapClass}`}>
                      <Zap size={20} className="md:w-6 md:h-6" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-white font-bold text-xs sm:text-sm md:text-sm lg:text-base truncate">{t('systemStatus')}</h4>
                      <p className="text-[10px] md:text-[11px] lg:text-xs text-gray-400 truncate">{summaryText}</p>
                    </div>
                  </div>
                  <div className={`font-bold text-[11px] sm:text-xs md:text-xs lg:text-sm flex items-center gap-1 px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ml-auto md:ml-11 lg:ml-auto ${badgeClass}`}>
                    {overallState === 'problem' ? (
                      <AlertTriangle size={14} className="md:w-4 md:h-4" />
                    ) : overallState === 'warning' ? (
                      <AlertTriangle size={14} className="md:w-4 md:h-4" />
                    ) : (
                      <ShieldCheck size={14} className="md:w-4 md:h-4" />
                    )}
                    {badgeLabel}
                  </div>
                </button>

                {isStatusModalOpen && (
                  <div
                    className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 arms-modal-backdrop"
                    onClick={() => setIsStatusModalOpen(false)}
                  >
                    <div
                      className="bg-slate-950 border border-military-700 rounded-2xl max-w-md w-full p-5 shadow-2xl relative max-h-[90vh] overflow-y-auto arms-modal-panel"
                      onClick={e => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setIsStatusModalOpen(false)}
                        className="absolute top-4 right-4 text-gray-400 hover:text-white transition cursor-pointer"
                        aria-label={t('close')}
                      >
                        <X size={18} />
                      </button>

                      <div className="flex items-center gap-2.5 mb-4 pr-8">
                        <div className={`p-2 rounded-full shrink-0 ${iconWrapClass}`}>
                          <ShieldCheck size={18} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-white truncate">{t('systemStatus')}</h3>
                          <p className="text-[11px] text-gray-400">{badgeLabel}</p>
                        </div>
                      </div>

                      <div className="divide-y divide-white/5 border border-white/10 rounded-xl bg-slate-900/50 overflow-hidden">
                        {checks.map(check => {
                          const markClass =
                            check.severity === 'problem'
                              ? 'text-red-400'
                              : check.severity === 'warning'
                                ? 'text-amber-400'
                                : check.severity === 'neutral'
                                  ? 'text-gray-400'
                                  : 'text-green-400';
                          const markLabel =
                            check.severity === 'problem'
                              ? t('statusProblem')
                              : check.severity === 'warning'
                                ? t('statusNeedsAttention')
                                : check.severity === 'neutral'
                                  ? '—'
                                  : t('statusOk');
                          return (
                            <div key={check.id} className="px-3 py-2.5 flex items-start justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <div className="text-gray-200 font-semibold">{check.label}</div>
                                <div className="text-[11px] text-gray-400 break-words">{check.message}</div>
                              </div>
                              <span className={`text-[10px] font-bold uppercase shrink-0 pt-0.5 ${markClass}`}>
                                {markLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {hasDataProblems && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsStatusModalOpen(false);
                            navigate('/editor');
                          }}
                          className="mt-3 w-full py-2 px-3 bg-amber-600 hover:bg-amber-500 text-black text-xs font-bold rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Edit size={14} />
                          {t('goToDataEditor')}
                        </button>
                      )}

                      <div className="mt-4 flex items-center justify-between gap-2 text-[11px] text-gray-400">
                        <span className="font-mono truncate">
                          {remoteHealth?.checkedAt && !isReadOnlyMode
                            ? `${t('statusLastCheckedLabel')}: ${new Date(remoteHealth.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`
                            : ''}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {!isReadOnlyMode && isSyncConfigured && (
                            <button
                              type="button"
                              onClick={() => void triggerHealthCheck(true)}
                              disabled={isStatusChecking}
                              className="px-3 py-1.5 bg-military-800 hover:bg-military-700 text-gray-200 rounded-lg font-bold transition border border-military-700 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                            >
                              <RefreshCw size={12} className={isStatusChecking ? 'animate-spin' : ''} />
                              {t('statusRecheckBtn')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setIsStatusModalOpen(false)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-bold transition border border-white/20 cursor-pointer"
                          >
                            {t('close')}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
      </div>
         
      <div className="bg-gradient-to-r from-military-900 to-military-800 rounded-2xl p-6 md:p-8 border border-military-700 shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition transform group-hover:scale-110 pointer-events-none">
              <div className="w-28 h-28 rounded-full overflow-hidden flex items-center justify-center">
                <img src={etafLogo} alt="Ethiopian Air Force Watermark" className="w-full h-full object-cover scale-108" />
              </div>
          </div>
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8 items-center">
              <div className="lg:col-span-2">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
                      <div className="min-w-0">
                          <div className="flex items-center gap-3 mb-2">
                              <div className={`w-3 h-3 rounded-full ${moneyInHand < 0 ? 'bg-red-500 animate-ping' : 'bg-green-500'}`}></div>
                              <h2 className="text-gray-400 text-xs md:text-sm font-bold uppercase tracking-widest">
                                  {language === 'am' ? `የ${ETHIOPIAN_MONTHS_AMHARIC[parseInt(selectedMonth)-1] || ''} ወር ገቢ/ወጪ (በእጅ ያለ ገንዘብ)` : `${ETHIOPIAN_MONTHS[parseInt(selectedMonth)-1] || ''} Net Position (Cash in Hand)`}
                              </h2>
                          </div>
                          <h1 className={`text-4xl md:text-6xl font-black tracking-tighter ${moneyInHand < 0 ? 'text-red-500' : 'text-white'}`}>
                              {moneyInHand.toLocaleString()} <span className="text-xl md:text-2xl text-gold-500 font-serif">{t('birr')}</span>
                          </h1>
                      </div>
                      {(creditSummary.people.length > 0 || creditSummary.earlierPeople.length > 0) && (
                          <div className="bg-amber-950/35 border border-amber-500/35 rounded-xl px-4 py-3 text-xs text-amber-100 leading-relaxed sm:max-w-[300px] shrink-0">
                              <div className="flex items-center justify-between gap-3 mb-1">
                                  <span className="font-bold text-amber-300">{t('ce_creditEaterTitle')}</span>
                                  <span className="font-mono text-amber-200 whitespace-nowrap">
                                      {t('ce_peopleCount').replace('{n}', String(creditSummary.people.length))}
                                  </span>
                              </div>
                              <div>
                                  <span className="text-gray-300">{t('ce_accumulatedSoFar')} </span>
                                  <span className="font-mono font-bold text-white whitespace-nowrap">
                                      {creditSummary.rateKnown && creditSummary.thisMonthAmount !== null
                                          ? `${creditSummary.thisMonthAmount.toLocaleString()} ${t('birr')}`
                                          : '—'}
                                  </span>
                              </div>
                              {!creditSummary.rateKnown && (
                                  <div className="text-amber-300 text-[11px] mt-0.5">{t('ce_rateUnknown')}</div>
                              )}
                              {creditSummary.earlierPeople.length > 0 && (creditSummary.earlierMonthsAmount > 0 || !creditSummary.earlierRateKnown) && (
                                  <div className="mt-1.5 pt-1.5 border-t border-amber-500/25">
                                      <div>
                                          <span className="text-gray-300">{t('ce_earlierUnpaid')} </span>
                                          <span className="font-mono font-bold text-white whitespace-nowrap">
                                              {creditSummary.earlierMonthsAmount > 0
                                                  ? `${creditSummary.earlierMonthsAmount.toLocaleString()} ${t('birr')}`
                                                  : '—'}
                                          </span>{' '}
                                          <span className="text-amber-200 whitespace-nowrap">
                                              ({t('ce_peopleCount').replace('{n}', String(creditSummary.earlierPeople.length))})
                                          </span>
                                      </div>
                                      {!creditSummary.earlierRateKnown && (
                                          <div className="text-amber-300 text-[11px] mt-0.5">{t('ce_rateUnknown')}</div>
                                      )}
                                  </div>
                              )}
                          </div>
                      )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 text-sm font-mono text-gray-400">
                      <div className="flex flex-col">
                          <span className="text-xs uppercase text-green-500 font-bold mb-1">{t('totalInflow')}</span>
                          <span className="text-white text-base md:text-lg">+{totalIncome.toLocaleString()}</span>
                      </div>
                      <div className="hidden sm:block w-px bg-gray-700"></div>
                      <div className="w-full h-px bg-gray-700 sm:hidden"></div>
                      <div className="flex flex-col">
                          <span className="text-xs uppercase text-red-500 font-bold mb-1">{t('totalOutflow')}</span>
                          <span className="text-white text-base md:text-lg">-{totalExpense.toLocaleString()}</span>
                      </div>
                  </div>
              </div>
              
              <div className="bg-black/30 p-4 rounded-xl border border-white/10 flex flex-col justify-between h-full w-full min-w-0">
                  <div>
                      <h4 className="text-gold-500 font-bold text-xs uppercase mb-3 flex items-center gap-2">
                          <Scale size={14}/> {t('dailyAvg')}
                      </h4>
                      <div className="flex justify-between items-end mb-1">
                          <span className="text-gray-400 text-xs">{t('income')} / {incomeDaysDivisor} {t('day')}</span>
                          <span className="text-green-400 font-mono text-sm">+{dailyIncomeAvg.toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                      </div>
                      <div className="flex justify-between items-end mb-3">
                          <span className="text-gray-400 text-xs">{t('expenditure')} / {dayDivisor} {t('day')}</span>
                          <span className="text-red-400 font-mono text-sm">-{dailyBurnRate.toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                      </div>
                      
                      <div className="w-full bg-gray-700 h-2 rounded-full overflow-hidden mb-4">
                          <div 
                            className={`h-full ${netDaily >= 0 ? 'bg-green-500' : 'bg-red-500'}`} 
                            style={{ width: `${Math.min((dailyIncomeAvg / (dailyBurnRate || 1)) * 50, 100)}%` }}
                          ></div>
                      </div>
                  </div>
                  {/* COMPACT BUDGET & FOOD PROGRAM SUMMARY */}
                  <div className="pt-3 border-t border-white/10 space-y-2.5 text-[11px] min-w-0">
                      {/* Section 1: Budget-based */}
                      <div className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                              <span className="text-gold-400 font-bold text-[11px] uppercase">{t('budgetBasedTitle')}</span>
                              <span className="text-[9px] text-gray-500 truncate">{t('calculatedFromFunds')}</span>
                          </div>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                              <span className="text-gray-400 min-w-0 truncate">{t('weeklyBudgetLabel')}</span>
                              <span className="text-white font-mono whitespace-nowrap">{weeklyBudget.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-gray-500 font-sans">{t('birr')}</span></span>
                          </div>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                              <span className="text-gray-400 min-w-0 truncate">{t('dailyBudgetLabel')}</span>
                              <span className="text-white font-mono whitespace-nowrap">{dailyBudget.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-gray-500 font-sans">{t('birr')}</span></span>
                          </div>
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                              <span className="text-gray-400 min-w-0 truncate">{t('daysAtDailyBudgetLabel')}</span>
                              <span className={`font-mono font-bold whitespace-nowrap ${budgetRunwayDays <= 0 ? 'text-red-400' : 'text-white'}`}>
                                  {budgetRunwayDays} <span className="text-[10px] text-gray-400 font-sans font-normal">{t('days')}</span>
                              </span>
                          </div>
                      </div>

                      {/* Section 2: Food program-based */}
                      <div className="pt-2 border-t border-white/10 space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                              <span className="text-gold-400 font-bold text-[11px] uppercase">{t('programBasedTitle')}</span>
                              <span className="text-[9px] text-gray-500 truncate">{t('calculatedFromProgram')}</span>
                          </div>
                          {!hasAnyRecipe ? (
                              <p className="text-[11px] text-gray-500 italic">{t('noRecipesEnteredMsg')}</p>
                          ) : (
                              <>
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                      <span className="text-gray-400 min-w-0 truncate">{t('weeklyProgramCostLabel')}</span>
                                      <span className="text-white font-mono whitespace-nowrap">{weeklyProgramCost.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-gray-500 font-sans">{t('birr')}</span></span>
                                  </div>
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                      <span className="text-gray-400 min-w-0 truncate">{t('dailyProgramAvgLabel')}</span>
                                      <span className="text-white font-mono whitespace-nowrap">{dailyProgramCost.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-gray-500 font-sans">{t('birr')}</span></span>
                                  </div>
                                  {isStoreCurrentMonth && (
                                      <>
                                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                              <span className="text-gray-400 min-w-0 truncate">{t('daysCoveredByStockLabel')}</span>
                                              <span className="font-mono font-bold whitespace-nowrap text-white">
                                                  {stockCoveredDays} <span className="text-[10px] text-gray-400 font-sans font-normal">{t('days')}</span>
                                              </span>
                                          </div>
                                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                              <span className="text-gray-400 min-w-0 truncate">{t('daysFedCashPlusStockLabel')}</span>
                                              {reachesMonthEnd ? (
                                                  <span className="font-bold whitespace-nowrap text-white">
                                                      {t('untilEndOfMonthLabel')}
                                                  </span>
                                              ) : (
                                                  <span className={`font-mono font-bold whitespace-nowrap ${cashPlusStockDays <= 0 ? 'text-red-400' : 'text-white'}`}>
                                                      {cashPlusStockDays} <span className="text-[10px] text-gray-400 font-sans font-normal">{t('days')}</span>
                                                  </span>
                                              )}
                                          </div>
                                      </>
                                  )}
                                  {unpricedIngredientsCount > 0 && (
                                      <p className="text-[10px] text-gray-400">
                                          {t('missingIngredientPricesNote').replace('{count}', String(unpricedIngredientsCount))}
                                      </p>
                                  )}
                              </>
                          )}
                      </div>

                      {/* Section 3: Comparison */}
                      <div className="pt-2 border-t border-white/10 space-y-1.5">
                          <span className="text-gold-400 font-bold text-[11px] uppercase block">{t('comparisonSectionTitle')}</span>

                          {/* Group 1: Full month */}
                          <div className="space-y-0.5">
                              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                  <span className="text-gray-300 font-semibold min-w-0 truncate">{t('fullMonthComparisonLabel')}</span>
                                  {hasAnyRecipe ? (
                                      <span className={`font-mono font-bold whitespace-nowrap ${getComparisonDiffClass(totalIncome, fullMonthProgramCost)}`}>
                                          {formatSignedComparison(diffFullMonth)} <span className="text-[10px] text-gray-500 font-sans font-normal">{t('birr')}</span>
                                      </span>
                                  ) : (
                                      <span className="text-white font-mono whitespace-nowrap">
                                          {totalIncome.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-gray-500 font-sans">{t('birr')}</span>
                                      </span>
                                  )}
                              </div>
                              <div className="text-[10px] text-gray-400 font-mono flex flex-wrap gap-x-2">
                                  <span>{t('incomeShortLabel')}: {totalIncome.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                                  {hasAnyRecipe && (
                                      <span>• {t('programShortLabel')}: {fullMonthProgramCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                                  )}
                              </div>
                          </div>

                          {/* Group 2: Remaining days (current month only) */}
                          {isStoreCurrentMonth && (
                              <div className="space-y-0.5 pt-1 border-t border-white/5">
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                      <span className="text-gray-300 font-semibold min-w-0 truncate">{t('remainingDaysComparisonLabel')}</span>
                                      {hasAnyRecipe ? (
                                          <span className={`font-mono font-bold whitespace-nowrap ${getComparisonDiffClass(remainingResources, remainingNeed)}`}>
                                              {formatSignedComparison(diffRemaining)} <span className="text-[10px] text-gray-500 font-sans font-normal">{t('birr')}</span>
                                          </span>
                                      ) : (
                                          <span className="text-white font-mono whitespace-nowrap">
                                              {remainingResources.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-[10px] text-gray-500 font-sans">{t('birr')}</span>
                                          </span>
                                      )}
                                  </div>
                                  <div className="text-[10px] text-gray-400 font-mono flex flex-wrap gap-x-2">
                                      <span>{t('resourcesShortLabel')}: {remainingResources.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                                      {hasAnyRecipe && (
                                          <span>• {t('needShortLabel')}: {remainingNeed.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                                      )}
                                  </div>
                              </div>
                          )}
                      </div>
                  </div>
              </div>
          </div>
      </div>

      <div className={`grid grid-cols-2 gap-3 md:gap-4 ${isSidebarOpen ? 'md:grid-cols-2' : 'md:grid-cols-4'} lg:grid-cols-4`}>
          <button onClick={() => openModal('manpower')} className="text-left bg-military-800 p-3 md:p-4 rounded-xl border-l-4 border-blue-500 shadow-lg hover:bg-military-700 hover:scale-[1.02] transition active:scale-95 group">
              <div className="flex justify-between items-start mb-2">
                  <span className="text-[10px] text-blue-400 font-bold uppercase group-hover:text-white transition">{t('manpower')} ({selectedMonth}/{selectedYear})</span>
                  <Users size={16} className="text-blue-500" />
              </div>
              {/* DISPLAY ACTIVE MANPOWER COUNT */}
              <div className="text-lg md:text-2xl font-bold text-white">{activeManpower.length}</div>
              <p className="text-[10px] text-gray-500 mt-1 flex items-center gap-1">{t('clickForRoster')} <ChevronRight size={10}/></p>
          </button>

          <button onClick={() => openModal('sales')} className="text-left bg-military-800 p-3 md:p-4 rounded-xl border-l-4 border-gold-500 shadow-lg hover:bg-military-700 hover:scale-[1.02] transition active:scale-95 group">
              <div className="flex justify-between items-start mb-2">
                  <span className="text-[10px] text-gold-400 font-bold uppercase group-hover:text-white transition">{t('salesIncome')} ({selectedMonth}/{selectedYear})</span>
                  <Wallet size={16} className="text-gold-500" />
              </div>
              <div className="text-lg md:text-2xl font-bold text-white">{thisMonthIncomeItems.length}</div>
              <p className="text-[10px] text-gray-500 mt-1 flex items-center gap-1">{t('clickForSales')} <ChevronRight size={10}/></p>
          </button>

          <button onClick={() => openModal('store')} className="text-left bg-military-800 p-3 md:p-4 rounded-xl border-l-4 border-green-500 shadow-lg hover:bg-military-700 hover:scale-[1.02] transition active:scale-95 group">
              <div className="flex justify-between items-start mb-2">
                  <span className="text-[10px] text-green-400 font-bold uppercase group-hover:text-white transition">{t('storeValue')} ({selectedMonth}/{selectedYear})</span>
                  <Package size={16} className="text-green-500" />
              </div>
              <div className="text-base md:text-xl font-bold text-white truncate">{inventoryValue.toLocaleString()}</div>
              <p className="text-[10px] text-gray-500 mt-1 flex items-center gap-1">{t('clickForInv')} <ChevronRight size={10}/></p>
          </button>

          <button onClick={() => openModal('refunds')} className="text-left bg-military-800 p-3 md:p-4 rounded-xl border-l-4 border-orange-500 shadow-lg hover:bg-military-700 hover:scale-[1.02] transition active:scale-95 group">
              <div className="flex justify-between items-start mb-2">
                  <span className="text-[10px] text-orange-400 font-bold uppercase group-hover:text-white transition">{t('refunds')} ({selectedMonth}/{selectedYear})</span>
                  <RotateCcw size={16} className="text-orange-500" />
              </div>
              <div className="text-base md:text-xl font-bold text-white">{refundCost.toLocaleString()}</div>
              <p className="text-[10px] text-gray-500 mt-1 flex items-center gap-1">{t('clickForLog')} <ChevronRight size={10}/></p>
          </button>
      </div>

      {/* COMMITTEE SECTION */}
      <div className="bg-slate-900 border border-military-700 rounded-2xl p-3.5 md:p-4 shadow-xl">
          <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-gold-500 font-bold text-sm uppercase tracking-widest flex items-center gap-2">
                  <Users size={16} /> {t('committeeSectionTitle')}
              </h3>
              {!isReadOnlyMode && (
                  <button
                      type="button"
                      onClick={openAddMemberModal}
                      title={t('addMember')}
                      aria-label={t('addMember')}
                      className="p-1.5 rounded-lg bg-gold-500/20 hover:bg-gold-500 text-gold-400 hover:text-black border border-gold-500/40 transition shrink-0"
                  >
                      <UserPlus size={15} />
                  </button>
              )}
          </div>

          {expiredRoleWarnings.length > 0 && (
              <div className="mb-3 space-y-1.5">
                  {expiredRoleWarnings.map(role => (
                      <div key={role} className="flex items-center gap-2 p-2 rounded-lg bg-amber-950/60 border border-amber-500/40 text-amber-300 text-[11px]">
                          <AlertTriangle size={14} className="shrink-0 text-amber-400" />
                          <span>{t('allRoleMembersExpiredWarning').replace('{role}', role)}</span>
                      </div>
                  ))}
              </div>
          )}

          {committeeMembersList.length > 0 ? (() => {
              const sortedMembers = [...committeeMembersList].sort((a, b) => {
                  const aIdx = (COMMITTEE_ROLES as readonly string[]).indexOf((a.role || '').trim());
                  const bIdx = (COMMITTEE_ROLES as readonly string[]).indexOf((b.role || '').trim());
                  const normA = aIdx === -1 ? COMMITTEE_ROLES.length : aIdx;
                  const normB = bIdx === -1 ? COMMITTEE_ROLES.length : bIdx;
                  return normA - normB;
              });

              const currentIdByRole = new Map<string, string>();
              orderedCommitteeRoles.forEach(role => {
                  const res = getCurrentCommitteeMemberByRole(committeeMembersList, role, currentEthDate);
                  if (res.member && !res.allExpired) {
                      currentIdByRole.set(role, res.member.id);
                  }
              });

              const rows: CommitteeMember[][] = [];
              for (let i = 0; i < sortedMembers.length; i += committeeCols) {
                  rows.push(sortedMembers.slice(i, i + committeeCols));
              }

              return (
                  <div className="space-y-2">
                      {rows.map((row, rowIdx) => {
                          const expandedInRow = row.find(m => m.id === expandedMemberId) || null;
                          return (
                              <div key={rowIdx} className="space-y-2">
                                  <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2">
                                      {row.map((member) => {
                                          const expired = isCommitteeMemberExpired(member, currentEthDate);
                                          const isExpanded = expandedMemberId === member.id;
                                          const trimmedName = (member.fullName || '').trim();
                                          const avatarChar = trimmedName ? trimmedName.charAt(0).toUpperCase() : '';
                                          const isCurrent = currentIdByRole.get((member.role || '').trim()) === member.id;

                                          return (
                                              <button
                                                  key={member.id}
                                                  type="button"
                                                  onClick={() => setExpandedMemberId(prev => (prev === member.id ? null : member.id))}
                                                  className={`group flex flex-col items-center p-2 rounded-xl border text-center transition min-w-0 ${
                                                      isExpanded
                                                          ? 'bg-military-800/90 border-gold-500 shadow-md'
                                                          : expired
                                                              ? 'bg-slate-900/50 border-gray-800 hover:border-gray-700'
                                                              : 'bg-military-900/50 border-military-700/80 hover:border-gold-500/50'
                                                  }`}
                                              >
                                                  <div className={`relative w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold mb-1 shrink-0 border ${
                                                      expired
                                                          ? 'bg-slate-800 border-gray-700 text-gray-400'
                                                          : isCurrent
                                                              ? 'bg-gold-500/20 border-gold-500/60 text-gold-300'
                                                              : 'bg-military-800 border-military-600 text-gray-200'
                                                  }`}>
                                                      {avatarChar || <User size={15} />}
                                                      {expired && (
                                                          <span
                                                              title={t('expiredBadge')}
                                                              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-slate-900"
                                                          />
                                                      )}
                                                  </div>
                                                  <span className={`text-[11px] font-semibold w-full truncate leading-tight ${expired ? 'text-gray-400' : 'text-white'}`}>
                                                      {member.fullName}
                                                  </span>
                                                  {member.role && (
                                                      <span className="text-[10px] text-gold-400/90 w-full truncate leading-tight mt-0.5">
                                                          {member.role}
                                                      </span>
                                                  )}
                                              </button>
                                          );
                                      })}
                                  </div>

                                  {expandedInRow && (() => {
                                      const expired = isCommitteeMemberExpired(expandedInRow, currentEthDate);
                                      const remainingDays = getCommitteeMemberRemainingDays(expandedInRow, currentEthDate);
                                      const effectiveEndDate = getCommitteeEffectiveEndDate(expandedInRow);
                                      const isCurrent = currentIdByRole.get((expandedInRow.role || '').trim()) === expandedInRow.id;
                                      const rankText = expandedInRow.rank ? formatRankDisplay(expandedInRow.rank, expandedInRow.command, t) : '';
                                      const hasValidRank = Boolean(rankText && rankText !== '--' && rankText !== '-');
                                      const isMonthsTerm = expandedInRow.termType === 'months' || (!expandedInRow.termType && Boolean(expandedInRow.endDate));

                                      return (
                                          <div className="bg-black/35 border border-gold-500/40 rounded-xl p-3 text-xs space-y-2 animate-in fade-in duration-150">
                                              <div className="flex items-start justify-between gap-2">
                                                  <div className="min-w-0">
                                                      <div className="flex items-center gap-1.5 flex-wrap">
                                                          <span className="font-bold text-sm text-white break-words">
                                                              {expandedInRow.fullName}
                                                          </span>
                                                          {expandedInRow.role && (
                                                              <span className="text-[11px] text-gold-400 font-semibold">
                                                                  ({expandedInRow.role})
                                                              </span>
                                                          )}
                                                          {isCurrent && (
                                                              <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                                                                  {t('currentRoleBadge')}
                                                              </span>
                                                          )}
                                                          {expired && (
                                                              <span className="px-1.5 py-0.5 rounded bg-red-950/80 border border-red-500/40 text-red-400 text-[10px] font-bold uppercase">
                                                                  {t('expiredBadge')}
                                                              </span>
                                                          )}
                                                      </div>
                                                  </div>
                                                  {!isReadOnlyMode && (
                                                      <div className="flex items-center gap-1.5 shrink-0">
                                                          <button
                                                              type="button"
                                                              onClick={() => openEditMemberModal(expandedInRow)}
                                                              title={t('editMember')}
                                                              className="p-1.5 rounded bg-slate-800 hover:bg-blue-900/50 text-gray-300 hover:text-blue-300 border border-gray-700 transition"
                                                          >
                                                              <Edit size={13} />
                                                          </button>
                                                          <button
                                                              type="button"
                                                              onClick={() => setDeleteMemberConfirmId(expandedInRow.id)}
                                                              title={t('delete')}
                                                              className="p-1.5 rounded bg-slate-800 hover:bg-red-900/50 text-gray-300 hover:text-red-300 border border-gray-700 transition"
                                                          >
                                                              <Trash2 size={13} />
                                                          </button>
                                                      </div>
                                                  )}
                                              </div>

                                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 pt-1.5 border-t border-gray-800/80 text-[11px]">
                                                  <div>
                                                      <span className="text-gray-500 block">{t('rank')}</span>
                                                      <span className="text-gray-200 font-medium">{hasValidRank ? rankText : '-'}</span>
                                                  </div>
                                                  <div>
                                                      <span className="text-gray-500 block">{t('command')}</span>
                                                      <span className="text-gray-200 font-medium">{expandedInRow.command ? t(expandedInRow.command) : '-'}</span>
                                                  </div>
                                                  <div>
                                                      <span className="text-gray-500 block">{t('departmentLabel')}</span>
                                                      <span className="text-gray-200 font-medium">{expandedInRow.department || '-'}</span>
                                                  </div>
                                                  <div>
                                                      <span className="text-gray-500 block">{t('termLabel')}</span>
                                                      <span className="text-gray-200 font-medium">
                                                          {isMonthsTerm
                                                              ? `${expandedInRow.termMonths ? `${expandedInRow.termMonths} ${t('monthsCountLabel')}` : t('monthsTermOption')}`
                                                              : t('permanentTerm')}
                                                      </span>
                                                  </div>
                                                  <div>
                                                      <span className="text-gray-500 block">{t('startDate')}</span>
                                                      <span className="text-gray-200 font-mono">
                                                          {expandedInRow.startDate ? formatEthiopianDate(expandedInRow.startDate, language) : '-'}
                                                      </span>
                                                  </div>
                                                  <div>
                                                      <span className="text-gray-500 block">{t('termEndDatePreview')}</span>
                                                      {remainingDays !== null ? (
                                                          <span className={`font-mono font-bold ${
                                                              expired || remainingDays <= 0
                                                                  ? 'text-red-400'
                                                                  : remainingDays <= 15
                                                                      ? 'text-amber-400'
                                                                      : 'text-emerald-400'
                                                          }`}>
                                                              {effectiveEndDate ? `${formatEthiopianDate(effectiveEndDate, language)} • ` : ''}{remainingDays} {t('daysRemainingLabel')}
                                                          </span>
                                                      ) : (
                                                          <span className="text-gray-300">{t('permanentTerm')}</span>
                                                      )}
                                                  </div>
                                              </div>

                                              {expandedInRow.description && (
                                                  <div className="pt-1.5 border-t border-gray-800/80 text-[11px]">
                                                      <span className="text-gray-500 block">{t('description')}</span>
                                                      <p className="text-gray-300 whitespace-pre-wrap">{expandedInRow.description}</p>
                                                  </div>
                                              )}
                                          </div>
                                      );
                                  })()}
                              </div>
                          );
                      })}
                  </div>
              );
          })() : (
              <p className="text-xs text-gray-500 italic">{t('noCommitteeMembersAvailable')}</p>
          )}
      </div>

      <div className="bg-slate-900 border border-military-700 rounded-2xl p-4 md:p-6 shadow-xl relative overflow-hidden">
         <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
             <Percent size={140} className="text-white" />
         </div>
         <div className="flex flex-col xl:flex-row gap-6 relative z-10">
             <div className="w-full xl:w-1/3 flex flex-col justify-center border-b xl:border-b-0 xl:border-r border-gray-800 pb-4 xl:pb-0 xl:pr-6 min-w-0">
                 <h3 className="text-gold-500 font-bold text-sm uppercase tracking-widest flex items-center gap-2 mb-2">
                     <TrendingUp size={16}/> {t('marketVolatility')}
                 </h3>
                 <p className="text-gray-400 text-xs mb-4">{t('volatilityDescription')}</p>
                 
                 <div className="flex items-end justify-between gap-2 mb-1.5 min-w-0">
                     <span className="flex-1 min-w-0 text-[11px] font-medium text-gray-400 leading-snug break-words pb-1">
                         {volatilityView === 'daily' ? t('mv_scopeSelectedMonth') : t('vf_paScopeUntilMonth')}
                     </span>
                     <button
                         type="button"
                         onClick={() => setShowVolatilityInfo(prev => !prev)}
                         aria-expanded={showVolatilityInfo}
                         aria-label={t('mv_infoAriaLabel')}
                         className={`shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border transition ${
                             showVolatilityInfo
                                 ? 'bg-gold-500/20 border-gold-500/60 text-gold-400'
                                 : 'bg-military-900/50 border-gray-700 text-gray-400 hover:text-white hover:border-gray-500'
                         }`}
                     >
                         <Info size={16} />
                     </button>
                 </div>

                 <div className="grid grid-cols-2 gap-3 mb-2">
                     <div className="bg-military-900/50 p-2 rounded border border-red-900/30 min-w-0">
                         <span className="block text-[10px] text-gray-400 leading-snug break-words">{t('mv_marketRise')}</span>
                         <span className={`text-xs sm:text-sm md:text-base xl:text-xl font-mono font-black block truncate ${volatilitySummary.weightedRisePct !== null ? 'text-red-500' : 'text-gray-500'}`}>
                             {volatilitySummary.weightedRisePct !== null ? `${volatilitySummary.weightedRisePct.toFixed(1)}%` : '—'}
                         </span>
                         <span className={`block text-[10px] leading-snug break-words mt-0.5 ${volatilitySummary.weightedRisePct !== null ? 'text-red-400' : 'text-gray-500'}`}>
                             {volatilitySummary.weightedRisePct !== null
                                 ? `${t('vf_paExtraShort')}: ${volatilitySummary.extraCost.toLocaleString()} ${t('birr')}`
                                 : '—'}
                         </span>
                     </div>
                     <div className="bg-military-900/50 p-2 rounded border border-green-900/30 min-w-0">
                         <span className="block text-[10px] text-gray-400 leading-snug break-words">{t('mv_marketFall')}</span>
                         <span className={`text-xs sm:text-sm md:text-base xl:text-xl font-mono font-black block truncate ${volatilitySummary.weightedFallPct !== null ? 'text-green-500' : 'text-gray-500'}`}>
                             {volatilitySummary.weightedFallPct !== null ? `${volatilitySummary.weightedFallPct.toFixed(1)}%` : '—'}
                         </span>
                         <span className={`block text-[10px] leading-snug break-words mt-0.5 ${volatilitySummary.weightedFallPct !== null ? 'text-green-400' : 'text-gray-500'}`}>
                             {volatilitySummary.weightedFallPct !== null
                                 ? `${t('vf_paSavingShort')}: ${volatilitySummary.saving.toLocaleString()} ${t('birr')}`
                                 : '—'}
                         </span>
                     </div>
                 </div>

                 {showVolatilityInfo && (
                     <div className="mb-3 p-3 rounded-lg bg-slate-950/90 border border-gray-700 text-sm text-gray-200 leading-relaxed space-y-2 break-words whitespace-normal min-w-0">
                         <p>
                             <span className="font-bold text-red-500">{t('mv_marketRise')}</span>
                             {': '}
                             <span>{t('mv_infoRiseDesc')}</span>
                         </p>
                         <p>
                             <span className="font-bold text-green-500">{t('mv_marketFall')}</span>
                             {': '}
                             <span>{t('mv_infoFallDesc')}</span>
                         </p>
                         <p>
                             <span className="font-bold text-red-500">{t('vf_paExtraShort')}</span>
                             {': '}
                             <span>{t('mv_infoExtraDesc')}</span>
                         </p>
                         <p>
                             <span className="font-bold text-green-500">{t('vf_paSavingShort')}</span>
                             {': '}
                             <span>{t('mv_infoSavingDesc')}</span>
                         </p>
                         <p>
                             <span className="font-bold text-white">{t('mv_netShort')}</span>
                             {': '}
                             <span>{t('mv_infoNetDesc')}</span>
                         </p>
                         <p className="text-xs text-gray-400 font-normal pt-1 leading-relaxed">
                             {t('mv_infoFootnote')}
                         </p>
                     </div>
                 )}

                 {volatilitySummary.comparedCount > 0 && (() => {
                     const diff = volatilitySummary.extraCost - volatilitySummary.saving;
                     const absText = Math.abs(diff).toLocaleString();
                     if (diff > 0) {
                         return (
                             <p className="text-xs font-bold text-red-400 leading-relaxed mb-3 break-words">
                                 {t('mv_netExtraLine').replace('{amount}', absText)}
                             </p>
                         );
                     }
                     if (diff < 0) {
                         return (
                             <p className="text-xs font-bold text-green-400 leading-relaxed mb-3 break-words">
                                 {t('mv_netSavingLine').replace('{amount}', absText)}
                             </p>
                         );
                     }
                     return (
                         <p className="text-xs font-bold text-gray-300 leading-relaxed mb-3 break-words">
                             {t('mv_netEqualLine')}
                         </p>
                     );
                 })()}

                 <div className="mt-2 bg-military-900/50 p-3 rounded text-xs text-gray-400 border border-gray-800 space-y-1">
                     <div className="flex items-center gap-2"><div className="w-3 h-3 bg-red-500 rounded-full shrink-0"></div> <span className="break-words">{t('mv_marketRise')}</span></div>
                     <div className="flex items-center gap-2"><div className="w-3 h-3 bg-green-500 rounded-full shrink-0"></div> <span className="break-words">{t('mv_marketFall')}</span></div>
                 </div>

                 <button onClick={() => navigate('/search', { state: { defaultTab: 'trends' } })} className="mt-4 text-xs text-blue-400 hover:text-white flex items-center gap-1 border border-blue-900/50 p-2 rounded hover:bg-blue-900/20 transition w-fit shrink-0">
                    {t('searchTrends')} <ArrowRight size={12}/>
                 </button>
             </div>

             <div className="w-full xl:w-2/3 min-w-0 flex flex-col">
                 <div className="h-72 sm:h-64 min-w-0 flex flex-col justify-between">
                     <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-2">
                         <h4 className="text-gray-300 font-bold text-xs uppercase flex items-center gap-2">
                             <Activity size={12}/> {t('avgFluctuation')}
                         </h4>
                         <div className="flex items-center gap-1 bg-black/40 rounded-lg p-1 border border-gray-700 w-full sm:w-auto justify-between sm:justify-start">
                            <button 
                                onClick={() => setVolatilityView('monthly')}
                                className={`px-3 py-1 text-[10px] md:text-xs font-bold rounded transition flex items-center gap-1 justify-center ${volatilityView === 'monthly' ? 'bg-gold-500 text-black' : 'text-gray-400 hover:text-white'}`}
                            >
                                <Calendar size={10} /> {t('monthly')}
                            </button>
                            <button 
                                onClick={() => setVolatilityView('daily')}
                                className={`px-3 py-1 text-[10px] md:text-xs font-bold rounded transition flex items-center gap-1 justify-center ${volatilityView === 'daily' ? 'bg-gold-500 text-black' : 'text-gray-400 hover:text-white'}`}
                            >
                                <Clock size={10} /> {t('daily')}
                            </button>
                         </div>
                     </div>

                     <div className="text-[10px] font-medium text-slate-400 pl-1 pb-0.5 shrink-0">
                         {t('priceChangePercentAxis')}
                     </div>
                     <div className="relative flex-1 min-h-0 w-full">
                         <ResponsiveContainer width="100%" height="100%">
                             <LineChart
                                 data={marketVolatilityData}
                                 margin={{ top: 8, right: 12, left: 0, bottom: 2 }}
                                 onClick={(state: any) => {
                                     const idx = state?.activeTooltipIndex;
                                     if (typeof idx === 'number' && marketVolatilityData[idx]) {
                                         handleToggleVolatilityBucket(marketVolatilityData[idx].name);
                                     } else if (state?.activePayload?.[0]?.payload?.name) {
                                         handleToggleVolatilityBucket(state.activePayload[0].payload.name);
                                     }
                                 }}
                             >
                                 <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                 <XAxis
                                     dataKey="displayName"
                                     stroke="#94a3b8"
                                     tick={{ fontSize: 10 }}
                                     interval={0}
                                     ticks={volatilityTicks}
                                 />
                                 <YAxis stroke="#94a3b8" tick={{ fontSize: 10 }} width={36} />
                                 <RechartsTooltip 
                                     contentStyle={{ backgroundColor: '#0f172a', borderColor: '#d4af37', color: '#fff' }}
                                     labelFormatter={(label) => `${volatilityView === 'monthly' ? t('month') : t('dateLabel')}: ${label}`}
                                     formatter={(value: any, name: string) => [
                                         value === null || value === undefined || Number.isNaN(Number(value)) ? '—' : `${value}%`,
                                         name === 'inflation' ? t('avgPriceHike') : t('avgPriceDrop')
                                     ]}
                                 />
                                 <Line
                                     type="linear"
                                     dataKey="inflation"
                                     stroke="#ef4444"
                                     strokeWidth={2}
                                     connectNulls={false}
                                     name="inflation"
                                     dot={(dotProps: any) => {
                                         const { cx, cy, value, payload } = dotProps;
                                         if (cx === undefined || cy === undefined || value === null || value === undefined) return <g key={`empty-inc-${payload?.name || ''}`} />;
                                         const isSelected = selectedVolatilityBucket === payload?.name;
                                         return (
                                             <g key={`dot-inc-${payload.name}`} style={{ cursor: 'pointer' }}>
                                                 <circle
                                                     cx={cx}
                                                     cy={cy}
                                                     r={isSelected ? 6 : 4}
                                                     fill="#ef4444"
                                                     stroke={isSelected ? '#ffffff' : '#0f172a'}
                                                     strokeWidth={2}
                                                 />
                                             </g>
                                         );
                                     }}
                                     activeDot={{ r: 6, fill: '#ef4444', stroke: '#ffffff', strokeWidth: 2 }}
                                 />
                                 <Line
                                     type="linear"
                                     dataKey="deflation"
                                     stroke="#22c55e"
                                     strokeWidth={2}
                                     connectNulls={false}
                                     name="deflation"
                                     dot={(dotProps: any) => {
                                         const { cx, cy, value, payload } = dotProps;
                                         if (cx === undefined || cy === undefined || value === null || value === undefined) return <g key={`empty-dec-${payload?.name || ''}`} />;
                                         const isSelected = selectedVolatilityBucket === payload?.name;
                                         return (
                                             <g key={`dot-dec-${payload.name}`} style={{ cursor: 'pointer' }}>
                                                 <circle
                                                     cx={cx}
                                                     cy={cy}
                                                     r={isSelected ? 6 : 4}
                                                     fill="#22c55e"
                                                     stroke={isSelected ? '#ffffff' : '#0f172a'}
                                                     strokeWidth={2}
                                                 />
                                             </g>
                                         );
                                     }}
                                     activeDot={{ r: 6, fill: '#22c55e', stroke: '#ffffff', strokeWidth: 2 }}
                                 />
                             </LineChart>
                         </ResponsiveContainer>
                         {marketVolatilityData.length === 0 && (
                             <div className="absolute inset-0 flex items-center justify-center text-gray-600 text-xs italic pointer-events-none">
                                 {t('noTrendData')}
                             </div>
                         )}
                     </div>
                     <div className="text-[10px] font-medium text-slate-400 text-center pt-0.5 shrink-0">
                         {volatilityView === 'daily' ? t('dateMonthDayAxis') : t('month')}
                     </div>
                 </div>

                 {activeVolatilityPoint && (() => {
                     const risingRows = activeVolatilityPoint.comparisons
                         .filter((c) => c.direction === 'rising')
                         .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
                     const fallingRows = activeVolatilityPoint.comparisons
                         .filter((c) => c.direction === 'falling')
                         .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct));
                     const fmtNum = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

                     return (
                         <div className="mt-4 bg-military-900/70 border border-gold-500/40 rounded-xl p-3 sm:p-4 space-y-3 min-w-0">
                             <div className="flex items-start justify-between gap-3 border-b border-gray-800 pb-2">
                                 <div className="min-w-0">
                                     <div className="text-sm font-bold text-white leading-snug break-words">
                                         {formatVolatilityBucketTitle(activeVolatilityPoint.name)}
                                     </div>
                                     <div className="text-xs text-gold-400 font-semibold mt-0.5 leading-snug">
                                         {t('mv_itemsComparedCount').replace('{n}', String(activeVolatilityPoint.comparisons.length))}
                                     </div>
                                 </div>
                                 <button
                                     type="button"
                                     onClick={() => setSelectedVolatilityBucket(null)}
                                     aria-label={t('close')}
                                     className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-700 text-gray-200 transition cursor-pointer"
                                 >
                                     <X size={18} />
                                 </button>
                             </div>

                             {risingRows.length > 0 && (
                                 <div className="space-y-1.5">
                                     <div className="text-xs font-bold text-red-400 leading-snug">
                                         {t('vf_paRising')}
                                     </div>
                                     <div className="space-y-1.5">
                                         {risingRows.map((c, idx) => (
                                             <div key={`r-${idx}-${c.itemName}-${c.measurement}`} className="bg-slate-950/70 border border-red-900/40 rounded-lg px-3 py-2 text-xs leading-relaxed break-words min-w-0">
                                                 <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                                                     <span className="font-bold text-white break-words">
                                                         {c.itemName}
                                                         {c.measurement ? ` (${t(c.measurement)})` : ''}
                                                     </span>
                                                     <span className="font-mono font-bold text-red-400 whitespace-nowrap">
                                                         +{fmtNum(c.changeBirr)} {t('birr')} (+{c.changePct.toFixed(1)}%)
                                                     </span>
                                                 </div>
                                                 <div className="text-[11px] text-gray-300 mt-0.5 break-words">
                                                     {t('mv_prevPurchaseArrow')
                                                         .replace('{prevPrice}', fmtNum(c.prevPrice))
                                                         .replace('{prevDate}', formatEthiopianDate(c.prevDate, language))
                                                         .replace('{newPrice}', fmtNum(c.newPrice))}
                                                 </div>
                                             </div>
                                         ))}
                                     </div>
                                 </div>
                             )}

                             {fallingRows.length > 0 && (
                                 <div className="space-y-1.5">
                                     <div className="text-xs font-bold text-green-400 leading-snug">
                                         {t('vf_paFalling')}
                                     </div>
                                     <div className="space-y-1.5">
                                         {fallingRows.map((c, idx) => (
                                             <div key={`f-${idx}-${c.itemName}-${c.measurement}`} className="bg-slate-950/70 border border-green-900/40 rounded-lg px-3 py-2 text-xs leading-relaxed break-words min-w-0">
                                                 <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                                                     <span className="font-bold text-white break-words">
                                                         {c.itemName}
                                                         {c.measurement ? ` (${t(c.measurement)})` : ''}
                                                     </span>
                                                     <span className="font-mono font-bold text-green-400 whitespace-nowrap">
                                                         {fmtNum(c.changeBirr)} {t('birr')} ({c.changePct.toFixed(1)}%)
                                                     </span>
                                                 </div>
                                                 <div className="text-[11px] text-gray-300 mt-0.5 break-words">
                                                     {t('mv_prevPurchaseArrow')
                                                         .replace('{prevPrice}', fmtNum(c.prevPrice))
                                                         .replace('{prevDate}', formatEthiopianDate(c.prevDate, language))
                                                         .replace('{newPrice}', fmtNum(c.newPrice))}
                                                 </div>
                                             </div>
                                         ))}
                                     </div>
                                 </div>
                             )}

                             <p className="text-[11px] text-gray-400 leading-relaxed pt-1 border-t border-gray-800 break-words">
                                 {t('mv_stepCompareNote')}
                             </p>
                         </div>
                     );
                 })()}
             </div>
         </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-military-700 rounded-xl p-4 md:p-5 shadow-xl">
               <h3 className="text-red-400 font-bold text-sm uppercase tracking-widest flex items-center gap-2 mb-4 border-b border-gray-800 pb-2">
                   <AlertTriangle size={16} /> {t('topExpenses')}
               </h3>
               <div className="space-y-3">
                   {topExpenses.map((e, idx) => (
                       <div key={idx} className={`flex justify-between items-center p-3 bg-military-900/40 rounded border border-gray-800 hover:border-red-500/50 transition ${isSidebarOpen ? 'md:flex-col md:items-start md:justify-start md:gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-0' : ''}`}>
                           <div className={`flex items-center gap-3 ${isSidebarOpen ? 'md:min-w-0 lg:min-w-0' : ''}`}>
                               <div className="w-6 h-6 rounded-full bg-red-900/30 text-red-500 flex items-center justify-center font-bold text-xs shrink-0">{idx + 1}</div>
                               <div className="min-w-0">
                                   <p className="font-bold text-white text-sm truncate">{e.displayName}</p>
                                   <p className="text-[10px] text-gray-500">
                                     {e.entryCount > 1
                                       ? t('entriesCount').replace('{count}', String(e.entryCount))
                                       : formatEthiopianDate(e.date, language)}
                                   </p>
                               </div>
                           </div>
                           <div className={`text-right shrink-0 ${isSidebarOpen ? 'md:text-left md:shrink md:w-full md:mt-1 md:ml-9 lg:text-right lg:shrink-0 lg:w-auto lg:mt-0 lg:ml-0' : ''}`}>
                               <p className="text-red-400 font-mono font-bold text-sm md:text-base">-{Number(e.totalValue).toLocaleString()}</p>
                           </div>
                       </div>
                   ))}
                   {topExpenses.length === 0 && <p className="text-gray-500 italic text-xs">{t('noTrendData')}</p>}
               </div>
          </div>

          <div className="bg-slate-900 border border-military-700 rounded-xl p-4 md:p-5 shadow-xl">
               <h3 className="text-green-400 font-bold text-sm uppercase tracking-widest flex items-center gap-2 mb-4 border-b border-gray-800 pb-2">
                   <TrendingUp size={16} /> {t('topIncome')}
               </h3>
               <div className="space-y-3">
                   {topIncome.map((i, idx) => (
                       <div key={idx} className={`flex justify-between items-center p-3 bg-military-900/40 rounded border border-gray-800 hover:border-green-500/50 transition ${isSidebarOpen ? 'md:flex-col md:items-start md:justify-start md:gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-0' : ''}`}>
                           <div className={`flex items-center gap-3 ${isSidebarOpen ? 'md:min-w-0 lg:min-w-0' : ''}`}>
                               <div className="w-6 h-6 rounded-full bg-green-900/30 text-green-500 flex items-center justify-center font-bold text-xs shrink-0">{idx + 1}</div>
                               <div className="min-w-0">
                                   <p className="font-bold text-white text-sm truncate">{i.displayName}</p>
                                   <p className="text-[10px] text-gray-500">
                                     {i.entryCount > 1
                                       ? t('entriesCount').replace('{count}', String(i.entryCount))
                                       : `${i.amount} ${t(('measurement' in i ? i.measurement : '') || '')}`}
                                   </p>
                               </div>
                           </div>
                           <div className={`text-right shrink-0 ${isSidebarOpen ? 'md:text-left md:shrink md:w-full md:mt-1 md:ml-9 lg:text-right lg:shrink-0 lg:w-auto lg:mt-0 lg:ml-0' : ''}`}>
                               <p className="text-green-400 font-mono font-bold text-sm md:text-base">+{Number(i.totalValue).toLocaleString()}</p>
                           </div>
                       </div>
                   ))}
                   {topIncome.length === 0 && <p className="text-gray-500 italic text-xs">{t('noTrendData')}</p>}
               </div>
          </div>
      </div>

      <div className="bg-slate-900 border border-military-700 rounded-2xl flex flex-col shadow-xl overflow-hidden h-72 md:h-80">
           <div className="p-4 border-b border-military-800 bg-military-900/50 flex justify-between items-center">
               <h3 className="text-gold-500 font-bold text-sm uppercase tracking-widest flex items-center gap-2">
                   <ShoppingCart size={16}/> {t('expenditureBreakdown')}
               </h3>
           </div>
           <div className="flex-1 w-full p-2 md:p-4 flex flex-col min-h-0">
                <div className="text-[10px] font-medium text-slate-400 pl-1 pb-0.5 shrink-0">
                    {t('birr')}
                </div>
                <div className="flex-1 min-h-0 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            data={expenseBreakdownData}
                            margin={{ top: 10, right: 10, left: 0, bottom: 2 }}
                        >
                            <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                            <XAxis dataKey="name" stroke="#94a3b8" tick={{fontSize: 10}} interval={0} axisLine={false} tickLine={false} />
                            <YAxis stroke="#94a3b8" tick={{fontSize: 9}} width={48} axisLine={false} tickLine={false} />
                            <RechartsTooltip 
                                cursor={{fill: '#ffffff10'}} 
                                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#d4af37', color: '#fff' }}
                                formatter={(value: any) => {
                                    const pct = expenseBreakdownTotal > 0 ? (Number(value) / expenseBreakdownTotal * 100).toFixed(1) : '0.0';
                                    return [`${Number(value).toLocaleString()} (${pct}%)`, t('amount')];
                                }}
                            />
                            <Bar dataKey="value" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={40} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
                <div className="text-[10px] font-medium text-slate-400 text-center pt-0.5 shrink-0">
                    {t('expenseCategoryAxis')}
                </div>
           </div>
      </div>

       <div className="bg-slate-900 border border-military-700 rounded-2xl flex flex-col shadow-xl overflow-hidden h-72 md:h-80">
            <div className="p-4 border-b border-military-800 bg-military-900/50 flex justify-between items-center">
                <h3 className="text-green-400 font-bold text-sm uppercase tracking-widest flex items-center gap-2">
                    <TrendingUp size={16}/> {t('incomeBreakdown')}
                </h3>
            </div>
            <div className="flex-1 w-full p-2 md:p-4 flex flex-col min-h-0">
                 <div className="text-[10px] font-medium text-slate-400 pl-1 pb-0.5 shrink-0">
                     {t('birr')}
                 </div>
                 <div className="flex-1 min-h-0 w-full">
                     <ResponsiveContainer width="100%" height="100%">
                         <BarChart
                             data={incomeBreakdownData}
                             margin={{ top: 10, right: 10, left: 0, bottom: 2 }}
                         >
                             <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                             <XAxis dataKey="name" stroke="#94a3b8" tick={{fontSize: 10}} interval={0} axisLine={false} tickLine={false} />
                             <YAxis stroke="#94a3b8" tick={{fontSize: 9}} width={48} axisLine={false} tickLine={false} />
                             <RechartsTooltip 
                                 cursor={{fill: '#ffffff10'}} 
                                 contentStyle={{ backgroundColor: '#0f172a', borderColor: '#d4af37', color: '#fff' }}
                                 formatter={(value: any) => {
                                     const pct = incomeBreakdownTotal > 0 ? (Number(value) / incomeBreakdownTotal * 100).toFixed(1) : '0.0';
                                     return [`${Number(value).toLocaleString()} (${pct}%)`, t('amount')];
                                 }}
                             />
                             <Bar dataKey="value" fill="#22c55e" radius={[4, 4, 0, 0]} barSize={40} />
                         </BarChart>
                     </ResponsiveContainer>
                 </div>
                 <div className="text-[10px] font-medium text-slate-400 text-center pt-0.5 shrink-0">
                     {t('incomeSourceAxis')}
                 </div>
            </div>
       </div>

      <div className="bg-slate-900 border border-military-700 rounded-2xl p-4 md:p-6 shadow-xl">
          <div className="flex justify-between items-center mb-4">
              <h3 className="text-gold-500 font-bold text-sm uppercase tracking-widest flex items-center gap-2">
                  <Activity size={16} /> {t('recentActivity')}
              </h3>
          </div>
          <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-400 min-w-[500px]">
                  <thead className="bg-military-900 text-gray-500 uppercase text-xs">
                      <tr>
                          <th className="p-3">{t('type')}</th>
                          <th className="p-3">{t('description')}</th>
                          <th className="p-3">{t('date')}</th>
                          <th className="p-3 text-right">{t('amount')}</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                      {[
                          ...thisMonthExpenses.map((e, _i) => ({ id: e.id, type: 'Expenditure', label: e.category === 'Market' ? e.itemName : e.category === 'Other' ? t('operationalExpense') : t(e.category.toLowerCase()), amount: -(Number(e.category === 'Market' ? (Number(e.amount) * Number(e.singlePrice || 1)) : e.amount)), date: e.date, _seq: _i })),
                          ...thisMonthIncomeItems.map((i, _i) => ({ id: i.id, type: 'Income', label: i.name, amount: (Number(i.amount) * Number(i.singlePrice)), date: i.date, _seq: _i })),
                          ...thisMonthRefunds.map((r, _i) => ({ id: r.id, type: 'Refunds', label: `${r.firstName} ${r.lastName}`, amount: -Number(r.amount), date: r.stopDate, _seq: _i })),
                          ...thisMonthSubsidies.map((s, _i) => ({ id: s.id, type: 'Subsidy', label: s.itemName || s.source || t('subsidy'), amount: s.type === 'Financial' ? Number(s.amount) : 0, date: s.date, _seq: _i })),
                          ...thisMonthTransfers.map((tr, _i) => ({ id: tr.id, type: 'Transfer', label: tr.description || t('transfer'), amount: Number(tr.amount), date: `${selectedYear}-${selectedMonth}-01`, _seq: _i })),
                          ...monthlyManpower.map((m, _i) => ({ id: m.id, type: 'Manpower', label: `${m.firstName} ${m.lastName} (${m.type})`, amount: m.amount ? Number(m.amount) : 0, date: m.startDate, _seq: _i })),
                          ...data.storeItems.filter(si => isSameMonth(si.date, `${filterDatePrefix}-01`)).map((si, _i) => ({ id: si.id, type: 'StoreItem', label: si.name, amount: 0, date: si.date, _seq: _i })),
                          ...data.storeOrders.filter(so => isSameMonth(so.date, `${filterDatePrefix}-01`)).map((so, _i) => ({ id: so.id, type: 'StoreOrder', label: so.itemName, amount: 0, date: so.date, _seq: _i })),
                          ...data.notes.filter(n => isSameMonth(n.date, `${filterDatePrefix}-01`)).map((n, _i) => ({ id: n.id, type: 'Note', label: n.title, amount: 0, date: n.date, _seq: _i }))
                      ].sort((a, b) => {
                          const dateCompare = b.date.localeCompare(a.date);
                          if (dateCompare !== 0) return dateCompare;
                          return b._seq - a._seq;
                      }).slice(0, 10).map((item, idx) => (
                          <tr key={idx} className="hover:bg-military-800/50 transition">
                              <td className="p-3">
                                  <span className={`text-[10px] font-bold px-2 py-1 rounded ${
                                      item.type === 'Income' ? 'bg-green-900/50 text-green-400' : 
                                      item.type === 'Refunds' ? 'bg-orange-900/50 text-orange-400' : 
                                      item.type === 'Subsidy' ? 'bg-indigo-900/50 text-indigo-400' :
                                      item.type === 'Transfer' ? 'bg-purple-900/50 text-purple-400' :
                                      item.type === 'Manpower' ? 'bg-blue-900/50 text-blue-400' :
                                      item.type === 'StoreItem' ? 'bg-teal-900/50 text-teal-400' :
                                      item.type === 'StoreOrder' ? 'bg-amber-900/50 text-amber-400' :
                                      item.type === 'Note' ? 'bg-slate-800 text-slate-300' :
                                      'bg-red-900/50 text-red-400'
                                  }`}>
                                      {t(item.type.toLowerCase())}
                                  </span>
                              </td>
                              <td className="p-3 font-medium text-white max-w-[120px] truncate">{item.label || t('notAvailable')}</td>
                              <td className="p-3 text-xs">{formatEthiopianDate(item.date, language)}</td>
                              <td className={`p-3 text-right font-mono font-bold ${item.amount > 0 ? 'text-green-500' : 'text-red-500'}`}>
                                  {item.amount > 0 ? '+' : ''}{item.amount.toLocaleString()}
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

    </div>
  );
};

export default Home;
