import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getDB, saveDB, prepareIncomingMasterDB, getStoredUsername, getStoredAdminUsername, verifyAdminPassword, verifyUserPassword, updateStoredCredentials, getStoredSecurityQuestion, updateSecurityQuestion, isNewUser, sha256, createEmptyDatabase, createDefaultMealPlanner, normalizeAccessKeyHistory } from '../services/db';
import { getGitHubConfig, saveGitHubConfig, fetchFromGitHub, pushToGitHub, autoDetectGitHubPath, deleteFromGitHub, fetchFileConditionalFromGitHub, parseGitHubJsonText, fetchCloudFileLastUpdated, readControlFileFromGitHub, writeControlFileToGitHub } from '../services/githubService';
import { downloadFile, parseImportFile } from '../services/dataTransfer';
import { generateAccessKey, decodeAccessKey, isAccessKey, getShareId } from '../services/accessKey';
import {
  checkViewerControl,
  extractFileKid,
  getKeyDeletedMessage,
  getViewClosedMessage,
  hashKeyId,
} from '../services/armsControl';
import { getOwnGeminiApiKey } from '../services/geminiService';
import { AppData, GitHubConfig, AccessKeyHistoryEntry } from '../types';
import ConfirmDialog from '../components/ConfirmDialog';
import CustomSelect from '../components/CustomSelect';
import AccessKeyQRModal from '../components/AccessKeyQRModal';
import EthiopianDatePicker from '../components/EthiopianDatePicker';
import UnsyncedReplaceConfirm, { useUnsyncedReplaceGuard } from '../components/UnsyncedReplaceConfirm';
import {
  TOKEN_EXPIRY_STORAGE_KEY,
  TokenExpiryMode,
  AccessKeyTokenExpiryResult,
  readTokenExpiryMode,
  setTokenExpiryMode as persistTokenExpiryMode,
  readManualTokenExpiry,
  setManualTokenExpiry,
  getLastRemoteHealthSnapshot,
  runGitHubHealthCheck,
  getDaysUntilExpiry,
  fetchTokenExpiryForAccessKey,
} from '../services/systemStatusService';
import {
  ethiopianToGregorianDateString,
  gregorianToEthiopianDateString,
  getCurrentEthiopianDate,
} from '../services/ethiopianDate';
import { useLanguage } from '../contexts/LanguageContext';
import { 
  Trash2, Settings, X, Download, Upload, Database, 
  AlertTriangle, CheckCircle, Save, CheckSquare, Square, Eye, 
  Github, Cloud, RefreshCw, Link, Eraser, Lock, EyeOff, KeyRound, Cpu, Copy, ChevronDown, ChevronUp, QrCode 
} from 'lucide-react';

const VIEWER_TOKEN_DEVICE_KEY = 'arms_viewer_token_device';
const FULL_KEY_VAULT_KEY = 'arms_access_key_full_history';
const PRE_RESTORE_COPY_KEY = 'arms_pre_restore_copy';

type ComparisonCollectionKey = 'manpower' | 'expenses' | 'incomeItems' | 'subsidies' | 'refunds' | 'storeItems';
type ComparisonCounts = Record<ComparisonCollectionKey, number>;

const COMPARISON_COLLECTIONS: Array<{ key: ComparisonCollectionKey; labelKey: string }> = [
    { key: 'manpower', labelKey: 'db_manpower' },
    { key: 'expenses', labelKey: 'db_expenses' },
    { key: 'incomeItems', labelKey: 'db_incomeItems' },
    { key: 'subsidies', labelKey: 'db_subsidies' },
    { key: 'refunds', labelKey: 'db_refunds' },
    { key: 'storeItems', labelKey: 'db_storeItems' },
];

const getCollectionCounts = (db: Partial<AppData> | null | undefined): ComparisonCounts => ({
    manpower: Array.isArray(db?.manpower) ? db.manpower.length : 0,
    expenses: Array.isArray(db?.expenses) ? db.expenses.length : 0,
    incomeItems: Array.isArray(db?.incomeItems) ? db.incomeItems.length : 0,
    subsidies: Array.isArray(db?.subsidies) ? db.subsidies.length : 0,
    refunds: Array.isArray(db?.refunds) ? db.refunds.length : 0,
    storeItems: Array.isArray(db?.storeItems) ? db.storeItems.length : 0,
});

interface PreRestoreCopy {
    savedAt: string;
    data: AppData;
}

const readPreRestoreCopy = (): PreRestoreCopy | null => {
    try {
        const raw = localStorage.getItem(PRE_RESTORE_COPY_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') return null;
        return {
            savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
            data: parsed.data as AppData,
        };
    } catch {
        return null;
    }
};

const readFullKeyVault = (): Record<string, string> => {
    try {
        const raw = localStorage.getItem(FULL_KEY_VAULT_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
};

const writeFullKeyToVault = (kid: string, fullKey: string) => {
    if (!kid || !fullKey) return;
    try {
        const vault = readFullKeyVault();
        vault[kid] = fullKey;
        localStorage.setItem(FULL_KEY_VAULT_KEY, JSON.stringify(vault));
    } catch {
        // Ignore storage write errors
    }
};

const getStoredFullKeyForKid = (kid: string): string => {
    if (!kid) return '';
    const vault = readFullKeyVault();
    if (vault[kid]) return vault[kid];
    const currentId = (localStorage.getItem('arms_api_key_id') || '').trim();
    const legacyFull = (localStorage.getItem('arms_access_key_full') || '').trim();
    if (currentId === kid && legacyFull) return legacyFull;
    return '';
};

const removeFullKeyFromVault = (kid: string) => {
    if (!kid) return;
    try {
        const vault = readFullKeyVault();
        if (kid in vault) {
            delete vault[kid];
            localStorage.setItem(FULL_KEY_VAULT_KEY, JSON.stringify(vault));
        }
    } catch {
        // Ignore storage errors
    }
};

const formatShortDate = (iso?: string): string => {
    if (!iso) return '—';
    const d = iso.split('T')[0];
    return d || iso;
};

const DbAdministration: React.FC = () => {
    const { requestReplace, dialogProps: unsyncedDialogProps } = useUnsyncedReplaceGuard();
    // ... Database manage code identical to before ...
    const { t, language } = useLanguage();
    
    const dbKeys: {key: keyof AppData, label: string}[] = [
        { key: 'manpower', label: t('db_manpower') },
        { key: 'incomeItems', label: t('db_incomeItems') },
        { key: 'subsidies', label: t('db_subsidies') },
        { key: 'transfers', label: t('db_transfers') },
        { key: 'expenses', label: t('db_expenses') },
        { key: 'refunds', label: t('db_refunds') },
        { key: 'storeItems', label: t('db_storeItems') },
        { key: 'storeOrders', label: t('db_storeOrders') },
        { key: 'notes', label: t('db_notes') },
        { key: 'foodProgramArchive', label: t('db_foodProgramArchive') },
        { key: 'mealPlanner', label: t('db_mealPlanner') },
        { key: 'committeeMembers', label: t('db_committeeMembers') }
    ];

    const location = useLocation();
    const [activeSection, setActiveSection] = useState<'sync_backup' | 'access_ai' | 'fresh_danger'>('sync_backup');
    const [msg, setMsg] = useState('');
    const [error, setError] = useState(false);
    const [selectedToDelete, setSelectedToDelete] = useState<string[]>([]);

    // Read deep link 'section' query parameter (e.g. #/dbadmin?section=access_ai)
    useEffect(() => {
      const params = new URLSearchParams(location.search);
      const secParam = params.get('section');
      const validSections: Array<'sync_backup' | 'access_ai' | 'fresh_danger'> = ['sync_backup', 'access_ai', 'fresh_danger'];
      if (secParam && validSections.includes(secParam as any)) {
        setActiveSection(secParam as any);
      }
    }, [location.search]);
    const [showWipeConfirm, setShowWipeConfirm] = useState(false);
    
    // GitHub State
    const [ghConfig, setGhConfig] = useState<GitHubConfig>({ token: '', owner: '', repo: '', path: 'arms_db.json', enabled: false });
    const [initialConfig, setInitialConfig] = useState<GitHubConfig | null>(null);
    const [ghLoading, setGhLoading] = useState(false);

    // Path Input Local State (prevents overwriting custom edits mid-typing)
    const [pathInput, setPathInput] = useState<string>('');

    // Popup Credential Proving Section States
    const [showProvingModal, setShowProvingModal] = useState<boolean>(false);
    const [provingPath, setProvingPath] = useState<string>('');
    const [provingPassword, setProvingPassword] = useState<string>('');
    const [provingError, setProvingError] = useState<string>('');
    const [provingLoading, setProvingLoading] = useState<boolean>(false);
    const [remoteDbData, setRemoteDbData] = useState<any>(null);

    // Secure Credentials State
    const [adminUsername, setAdminUsername] = useState('');
    const [adminPassword, setAdminPassword] = useState('');
    const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('');
    const [securityQuestion, setSecurityQuestion] = useState('');
    const [securityAnswer, setSecurityAnswer] = useState('');
    
    // Gemini API Key State
    const [geminiApiKey, setGeminiApiKey] = useState('');
    const [showGeminiKey, setShowGeminiKey] = useState(false);
    const [testingGemini, setTestingGemini] = useState(false);
    const [geminiTestResult, setGeminiTestResult] = useState<{success: boolean, msg: string} | null>(null);

    // Secret Key State
    const [keyMode, setKeyMode] = useState<'secret' | 'api'>('secret');
    const [secretKey, setSecretKey] = useState('');
    const [apiKey, setApiKey] = useState('');
    const [viewOnlyKey, setViewOnlyKey] = useState('');
    const [viewerToken, setViewerToken] = useState('');
    const [includeGeminiInKey, setIncludeGeminiInKey] = useState(false);
    const [viewerTokenScopeWarning, setViewerTokenScopeWarning] = useState('');
    const [keyHistory, setKeyHistory] = useState<AccessKeyHistoryEntry[]>([]);
    const [showKeyHistory, setShowKeyHistory] = useState(false);
    const [pendingSaveConfirm, setPendingSaveConfirm] = useState<{
        keyIdToStore: string;
        fullKeyToStore: string;
        tokenHint: string;
        activeKid: string;
    } | null>(null);
    const [pendingReactivateEntry, setPendingReactivateEntry] = useState<AccessKeyHistoryEntry | null>(null);
    const [pendingDeleteEntry, setPendingDeleteEntry] = useState<AccessKeyHistoryEntry | null>(null);
    const [showQrModal, setShowQrModal] = useState(false);
    const [viewControlStatus, setViewControlStatus] = useState<'loading' | 'on' | 'off' | 'unknown'>('loading');
    const [viewControlBusy, setViewControlBusy] = useState(false);
    const [deletedKeyHashes, setDeletedKeyHashes] = useState<string[]>([]);
    const [deletedKidMap, setDeletedKidMap] = useState<Record<string, boolean>>({});

    // Custom verify path modals
    const [pathVerificationState, setPathVerificationState] = useState<{
        isOpen: boolean;
        type: 'confirmCreate' | 'confirmImport';
        targetPath: string;
        remoteDbData?: AppData | null;
    }>({
        isOpen: false,
        type: 'confirmCreate',
        targetPath: '',
    });

    const executeCreateCustomPath = async (tPath: string) => {
        setPathVerificationState(prev => ({ ...prev, isOpen: false }));
        requestReplace(async () => {
            setGhLoading(true);
            setMsg(language === 'en' ? "Creating new custom path on GitHub..." : "አዲስ የፋይል መንገድ GitHub ላይ በመፍጠር ላይ...");
            try {
                const existingDb = getDB();
                const freshDb = createEmptyDatabase();
                freshDb.committeeMembers = Array.isArray(existingDb.committeeMembers) ? existingDb.committeeMembers : [];
                freshDb.committeeRoleMode = existingDb.committeeRoleMode === 'strict' ? 'strict' : 'mixed';

                // Force save config locally to this new path
                const updated = { ...ghConfig, path: tPath, enabled: true };
                saveGitHubConfig(updated);
                setGhConfig(updated);
                setInitialConfig(updated);
                
                // Save empty database state locally
                saveDB(freshDb, true, true);

                // Push empty database to this path
                const res = await pushToGitHub(freshDb, tPath, true);
                if (res.success) {
                    setMsg(language === 'en' ? "Custom file path saved successfully!" : "የመረጡት የፋይል መንገድ በተሳካ ሁኔታ ተቀምጧል!");
                    setError(false);
                    setTimeout(() => window.location.reload(), 1500);
                } else {
                    setMsg(res.error || "Failed to push initial backup.");
                    setError(true);
                    setTimeout(() => setMsg(''), 4000);
                }
            } catch (err: any) {
                setMsg(err.message || "Failed to create path.");
                setError(true);
                setTimeout(() => setMsg(''), 4000);
            } finally {
                setGhLoading(false);
            }
        });
    };

    const handleCancelCreateCustomPath = () => {
        setPathVerificationState(prev => ({ ...prev, isOpen: false }));
        setPathInput(ghConfig.path);
    };

    const executeImportUnsecuredData = (remoteData: AppData, tPath: string) => {
        setPathVerificationState(prev => ({ ...prev, isOpen: false }));
        requestReplace(() => {
            const updated = { ...ghConfig, path: tPath, enabled: true };
            saveGitHubConfig(updated);
            setGhConfig(updated);
            setInitialConfig(updated);
            
            const isDifferentPath = tPath !== ghConfig.path;
            const dbToSave = prepareIncomingMasterDB(remoteData, isDifferentPath);
            saveDB(dbToSave, true, true);
            
            setMsg(language === 'en' ? "Data retrieved and loaded successfully!" : "ክላውድ ዳታው በትክክል ተጭኗል!");
            setError(false);
            setTimeout(() => window.location.reload(), 1500);
        });
    };

    const handleCancelImport = () => {
        setPathVerificationState(prev => ({ ...prev, isOpen: false }));
        setPathInput(ghConfig.path);
    };

    // Confirm Dialog States
    const [showFreshStartConfirm, setShowFreshStartConfirm] = useState(false);
    const [showFactoryResetConfirm, setShowFactoryResetConfirm] = useState(false);

    // Danger Zone Credential Verification Modal States
    type DangerZoneAction = 'wipe' | 'freshStart' | 'factoryReset' | 'backupNow' | 'restoreNow' | 'undoRestore';
    const [dangerAuthAction, setDangerAuthAction] = useState<DangerZoneAction | null>(null);
    const [dangerAuthUsername, setDangerAuthUsername] = useState('');
    const [dangerAuthPassword, setDangerAuthPassword] = useState('');
    const [dangerAuthError, setDangerAuthError] = useState('');
    const [dangerAuthLoading, setDangerAuthLoading] = useState(false);

    const [isReadOnlyView, setIsReadOnlyView] = useState<boolean>(() => localStorage.getItem('arms_readonly_mode') === 'true');
    const [preRestoreCopy, setPreRestoreCopy] = useState<PreRestoreCopy | null>(() => readPreRestoreCopy());
    const [tokenExpiryDate, setTokenExpiryDate] = useState<string>(() => readManualTokenExpiry() || '');
    const [tokenExpiryMode, setTokenExpiryModeState] = useState<TokenExpiryMode>(() => {
        const stored = readTokenExpiryMode();
        if (stored === 'none' || stored === 'date') return stored;
        return readManualTokenExpiry() ? 'date' : 'date';
    });
    const [tokenExpiryExplicitMode, setTokenExpiryExplicitMode] = useState<TokenExpiryMode | null>(() => readTokenExpiryMode());
    const [tokenExpirySavedFlash, setTokenExpirySavedFlash] = useState(false);
    const [headerTokenExpiry, setHeaderTokenExpiry] = useState<string | null>(() => {
        const snap = getLastRemoteHealthSnapshot();
        return snap?.tokenExpirySource === 'header' ? snap.tokenExpiryDate : null;
    });
    const [accessKeyExpiry, setAccessKeyExpiry] = useState<AccessKeyTokenExpiryResult | null>(null);
    const lastCheckedAccessKeyRef = React.useRef<string>('');
    const expirySavedTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    const flashTokenExpirySaved = () => {
        if (expirySavedTimerRef.current) clearTimeout(expirySavedTimerRef.current);
        setTokenExpirySavedFlash(true);
        expirySavedTimerRef.current = setTimeout(() => {
            setTokenExpirySavedFlash(false);
            expirySavedTimerRef.current = null;
        }, 2500);
    };

    useEffect(() => {
        return () => {
            if (expirySavedTimerRef.current) clearTimeout(expirySavedTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') return;
        const cfg = getGitHubConfig();
        if (!cfg?.enabled || !cfg.owner?.trim() || !cfg.repo?.trim() || !cfg.token?.trim()) return;
        let cancelled = false;
        void runGitHubHealthCheck({ respectCooldown: true }).then(snap => {
            if (cancelled || !snap) return;
            setHeaderTokenExpiry(snap.tokenExpirySource === 'header' ? snap.tokenExpiryDate : null);
        });
        return () => {
            cancelled = true;
        };
    }, [ghConfig.enabled, ghConfig.owner, ghConfig.repo]);

    useEffect(() => {
        if (keyMode !== 'api') {
            setAccessKeyExpiry(null);
            return;
        }
        let candidate = '';
        if (apiKey && isAccessKey(apiKey)) {
            candidate = apiKey;
        } else if (localStorage.getItem('arms_readonly_mode') !== 'true') {
            try {
                const db = getDB();
                const dbSecret = db.securityCredentials?.secretKey || db.secretKey || '';
                const own =
                    localStorage.getItem('arms_access_key_full') ||
                    localStorage.getItem('arms_api_key_id') ||
                    db.securityCredentials?.apiKeyId ||
                    db.apiKeyId ||
                    (dbSecret.startsWith('K1-') ? dbSecret : '') ||
                    '';
                if (own && isAccessKey(own)) candidate = own;
            } catch {}
        }
        if (!candidate) {
            setAccessKeyExpiry(null);
            lastCheckedAccessKeyRef.current = '';
            return;
        }
        if (lastCheckedAccessKeyRef.current === candidate) return;
        lastCheckedAccessKeyRef.current = candidate;
        let cancelled = false;
        void fetchTokenExpiryForAccessKey(candidate).then(res => {
            if (cancelled) return;
            setAccessKeyExpiry(res);
        });
        return () => {
            cancelled = true;
        };
    }, [keyMode, apiKey, keyHistory]);

    const [cloudCompareLoading, setCloudCompareLoading] = useState(false);
    const [cloudCompareError, setCloudCompareError] = useState(false);
    const [cloudCompareCounts, setCloudCompareCounts] = useState<ComparisonCounts | null>(null);
    const [cloudLastUpdated, setCloudLastUpdated] = useState<string | null>(null);
    const [modalTargetPath, setModalTargetPath] = useState<string>('');
    const [modalPathDiffers, setModalPathDiffers] = useState<boolean>(false);
    const cloudCompareReqIdRef = React.useRef(0);

    const openDangerAuthModal = (action: DangerZoneAction) => {
        if ((action === 'backupNow' || action === 'restoreNow' || action === 'undoRestore') && localStorage.getItem('arms_readonly_mode') === 'true') {
            return;
        }
        setShowWipeConfirm(false);
        setShowFreshStartConfirm(false);
        setShowFactoryResetConfirm(false);
        setDangerAuthUsername('');
        setDangerAuthPassword('');
        setDangerAuthError('');
        setDangerAuthLoading(false);
        setCloudCompareLoading(false);
        setCloudCompareError(false);
        setCloudCompareCounts(null);
        setCloudLastUpdated(null);
        setModalTargetPath('');
        setModalPathDiffers(false);

        const reqId = ++cloudCompareReqIdRef.current;
        setDangerAuthAction(action);

        if (action === 'backupNow' || action === 'restoreNow') {
            // Match the exact final target path that handleBackupNow / handleSyncNow use (including path reconnection).
            const effectiveTargetPath = (pathInput || ghConfig.path || '').trim();
            const configuredPath = (ghConfig.path || '').trim();
            const differs = Boolean(effectiveTargetPath) && effectiveTargetPath !== configuredPath;
            setModalTargetPath(effectiveTargetPath);
            setModalPathDiffers(differs);

            if (!ghConfig.owner?.trim() || !ghConfig.repo?.trim() || !ghConfig.token?.trim() || !effectiveTargetPath) {
                setCloudCompareError(true);
                return;
            }

            setCloudCompareLoading(true);
            void (async () => {
                try {
                    const [fileRes, updatedAt] = await Promise.all([
                        fetchFileConditionalFromGitHub(ghConfig.owner.trim(), ghConfig.repo.trim(), ghConfig.token.trim(), effectiveTargetPath),
                        fetchCloudFileLastUpdated(ghConfig.owner.trim(), ghConfig.repo.trim(), ghConfig.token.trim(), effectiveTargetPath),
                    ]);
                    if (reqId !== cloudCompareReqIdRef.current) return;
                    setCloudLastUpdated(updatedAt);
                    if (fileRes.error || fileRes.text === null) {
                        setCloudCompareError(true);
                        return;
                    }
                    const parsed = parseGitHubJsonText(fileRes.text);
                    setCloudCompareCounts(getCollectionCounts(parsed));
                } catch {
                    if (reqId !== cloudCompareReqIdRef.current) return;
                    setCloudCompareError(true);
                } finally {
                    if (reqId === cloudCompareReqIdRef.current) {
                        setCloudCompareLoading(false);
                    }
                }
            })();
        } else if (action === 'undoRestore') {
            const copy = readPreRestoreCopy();
            setPreRestoreCopy(copy);
            if (copy) {
                setCloudCompareCounts(getCollectionCounts(copy.data));
                setCloudLastUpdated(copy.savedAt || null);
            } else {
                setCloudCompareError(true);
            }
        }
    };

    const closeDangerAuthModal = () => {
        cloudCompareReqIdRef.current += 1;
        setDangerAuthAction(null);
        setDangerAuthUsername('');
        setDangerAuthPassword('');
        setDangerAuthError('');
        setDangerAuthLoading(false);
        setCloudCompareLoading(false);
        setCloudCompareError(false);
        setCloudCompareCounts(null);
        setCloudLastUpdated(null);
        setModalTargetPath('');
        setModalPathDiffers(false);
    };

    const handleDangerAuthSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!dangerAuthAction) return;
        setDangerAuthError('');
        setDangerAuthLoading(true);

        try {
            const trimmedUsername = dangerAuthUsername.trim().toLowerCase();
            const adminUser = getStoredAdminUsername().toLowerCase();
            const standardUser = getStoredUsername().toLowerCase();

            let isAuthenticated = false;

            // 1. Check for Admin Role
            // If customized, default "etaf/etaf" credentials are disabled (unless etaf is kept as the custom username)
            const isCustomAdmin = localStorage.getItem('arms_admin_customized') === 'true';
            const isAdminUsernameMatch = (trimmedUsername === adminUser && adminUser !== standardUser) || (!isCustomAdmin && trimmedUsername === 'etaf');
            if (isAdminUsernameMatch) {
                const isValidAdmin = await verifyAdminPassword(dangerAuthPassword);
                if (isValidAdmin || (!isCustomAdmin && dangerAuthPassword === 'etaf')) {
                    isAuthenticated = true;
                }
            }

            // 2. Check for Regular User Role
            // If customized, default "admin/admin" credentials are disabled (unless admin is kept as the custom username)
            if (!isAuthenticated) {
                const isCustomUser = localStorage.getItem('arms_user_customized') === 'true';
                const isUserUsernameMatch = (trimmedUsername === standardUser) || (!isCustomUser && trimmedUsername === 'admin');
                if (isUserUsernameMatch) {
                    const isValidUser = await verifyUserPassword(dangerAuthPassword);
                    if (isValidUser || (!isCustomUser && dangerAuthPassword === 'admin')) {
                        isAuthenticated = true;
                    }
                }
            }

            if (!isAuthenticated) {
                setDangerAuthError(t('accessDenied'));
                setDangerAuthLoading(false);
                return;
            }

            const actionToRun = dangerAuthAction;
            closeDangerAuthModal();

            if (actionToRun === 'wipe') {
                await handleWipe();
            } else if (actionToRun === 'freshStart') {
                await executeFreshStart();
            } else if (actionToRun === 'factoryReset') {
                await executeFactoryReset();
            } else if (actionToRun === 'backupNow') {
                await handleBackupNow();
            } else if (actionToRun === 'restoreNow') {
                await handleSyncNow();
            } else if (actionToRun === 'undoRestore') {
                handleUndoLastRestore();
            }
        } catch (err) {
            console.error("Danger zone credential verification failed:", err);
            setDangerAuthError(t('dangerZoneAuthSystemError'));
            setDangerAuthLoading(false);
        }
    };

    useEffect(() => {
        const syncReadOnlyFlag = () => {
            setIsReadOnlyView(localStorage.getItem('arms_readonly_mode') === 'true');
        };
        window.addEventListener('arms_readonly_update', syncReadOnlyFlag);
        window.addEventListener('storage', syncReadOnlyFlag);
        return () => {
            window.removeEventListener('arms_readonly_update', syncReadOnlyFlag);
            window.removeEventListener('storage', syncReadOnlyFlag);
        };
    }, []);

    useEffect(() => {
        const isReadOnlyMode = localStorage.getItem('arms_readonly_mode') === 'true';
        setIsReadOnlyView(isReadOnlyMode);
        setPreRestoreCopy(readPreRestoreCopy());
        const activeViewKey = sessionStorage.getItem('arms_session_secret_key') || localStorage.getItem('arms_readonly_secret_key') || '';
        setViewOnlyKey(activeViewKey);

        if (isReadOnlyMode) {
            setGhConfig({ token: '', owner: '', repo: '', path: '', enabled: false });
            setInitialConfig({ token: '', owner: '', repo: '', path: '', enabled: false });
            setPathInput('');
            setAdminUsername('');
            setGeminiApiKey('');
            setSecurityQuestion(getStoredSecurityQuestion());
            setSecretKey('');
            setApiKey('');
            return;
        }

        const conf = getGitHubConfig();
        setGhConfig(conf);
        setInitialConfig(conf);
        setPathInput(conf.path || 'arms_db.json');
        setAdminUsername(getStoredUsername());
        setGeminiApiKey(getOwnGeminiApiKey());
        setSecurityQuestion(getStoredSecurityQuestion());

        // Read pending key first if it exists, otherwise read own saved key from storage/database
        const db = getDB();
        const pendingSecret = localStorage.getItem('arms_pending_secret_key');
        const dbSecret = db.securityCredentials?.secretKey || db.secretKey || '';
        const originalSecret = localStorage.getItem('arms_original_secret_key') || localStorage.getItem('arms_secret_key') || (dbSecret.startsWith('K1-') ? '' : dbSecret) || '';
        setSecretKey(pendingSecret !== null ? pendingSecret : originalSecret);

        const pendingApi = localStorage.getItem('arms_pending_api_key');
        const fullAccessKey = localStorage.getItem('arms_access_key_full') || '';
        const storedApiId = localStorage.getItem('arms_api_key_id') || db.securityCredentials?.apiKeyId || db.apiKeyId || (dbSecret.startsWith('K1-') ? dbSecret : '') || '';
        setApiKey(pendingApi !== null ? pendingApi : (fullAccessKey || storedApiId));
        if (fullAccessKey && storedApiId) {
            writeFullKeyToVault(storedApiId, fullAccessKey);
        }
        setKeyHistory(normalizeAccessKeyHistory(db.accessKeyHistory));

        const savedViewerToken = (localStorage.getItem(VIEWER_TOKEN_DEVICE_KEY) || '').trim();
        if (savedViewerToken && savedViewerToken !== (conf.token || '').trim()) {
            setViewerToken(savedViewerToken);
        }

        if (conf.enabled && conf.owner?.trim() && conf.repo?.trim() && conf.token?.trim()) {
            void loadControlState({ owner: conf.owner.trim(), repo: conf.repo.trim(), token: conf.token.trim() });
        } else {
            setViewControlStatus('unknown');
        }
    }, []);

    const loadControlState = async (creds?: { owner: string; repo: string; token: string }) => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') return;
        const targetCreds = creds || (
            ghConfig.enabled && ghConfig.owner?.trim() && ghConfig.repo?.trim() && ghConfig.token?.trim()
                ? { owner: ghConfig.owner.trim(), repo: ghConfig.repo.trim(), token: ghConfig.token.trim() }
                : undefined
        );
        if (!targetCreds) {
            setViewControlStatus('unknown');
            return;
        }
        setViewControlStatus('loading');
        try {
            const res = await readControlFileFromGitHub(targetCreds);
            if (res.status === 'error' || !res.data) {
                setViewControlStatus('unknown');
                return;
            }
            setDeletedKeyHashes(res.data.deletedKeyHashes);
            setViewControlStatus(res.data.viewEnabled ? 'on' : 'off');
        } catch {
            setViewControlStatus('unknown');
        }
    };

    useEffect(() => {
        let cancelled = false;
        const computeDeletedMap = async () => {
            if (!keyHistory.length || !deletedKeyHashes.length) {
                if (!cancelled) setDeletedKidMap({});
                return;
            }
            const hashSet = new Set(deletedKeyHashes.map(h => h.trim().toLowerCase()));
            const nextMap: Record<string, boolean> = {};
            for (const entry of keyHistory) {
                try {
                    const h = await hashKeyId(entry.kid);
                    if (h && hashSet.has(h)) {
                        nextMap[entry.kid] = true;
                    }
                } catch {
                    // Ignore hash error
                }
            }
            if (!cancelled) setDeletedKidMap(nextMap);
        };
        void computeDeletedMap();
        return () => {
            cancelled = true;
        };
    }, [keyHistory, deletedKeyHashes]);

    // Sync local path input when config path changes from elsewhere
    useEffect(() => {
        if (ghConfig.path) {
            setPathInput(ghConfig.path);
        }
    }, [ghConfig.path]);

    // Auto-detect and populate GitHub File Path when Owner, Repo, and Token are entered/modified
    useEffect(() => {
        if (!initialConfig) return; // Prevent overwriting on initial mount before config is set

        const { owner, repo, token } = ghConfig;
        if (!owner || !repo || !token) return;

        // Skip if credentials match the initially loaded config to avoid overwriting saved state on mount
        if (initialConfig &&
            owner === initialConfig.owner &&
            repo === initialConfig.repo &&
            token === initialConfig.token) {
            return;
        }

        let isActive = true;

        const timer = setTimeout(async () => {
            setGhLoading(true);
            setMsg(language === 'en' ? "Auto-detecting next available file path from GitHub..." : "የሚቀጥለውን የክላውድ ፋይል መንገድ በራስ-ሰር በመፈለግ ላይ...");
            setError(false);
            try {
                const detectedPath = await autoDetectGitHubPath(owner, repo, token);
                if (!isActive) return;
                
                setPathInput(detectedPath);
                setGhConfig(prev => {
                    const updated = {
                        ...prev,
                        owner,
                        repo,
                        token,
                        path: detectedPath,
                    };
                    saveGitHubConfig(updated);
                    return updated;
                });
                
                setMsg(language === 'en' 
                  ? `Next sequential file path auto-resolved: ${detectedPath}` 
                  : `የሚቀጥለው የክላውድ ፋይል መንገድ በራስ-ሰር ተገኝቷል፦ ${detectedPath}`
                );
                setError(false);
            } catch (err: any) {
                console.error("Auto-resolve failed:", err);
            } finally {
                if (isActive) {
                    setGhLoading(false);
                    setTimeout(() => setMsg(''), 4000);
                }
            }
        }, 1200); // Debounce to allow seamless typing

        return () => {
            isActive = false;
            clearTimeout(timer);
        };
    }, [ghConfig.owner, ghConfig.repo, ghConfig.token, initialConfig]);

    const handleUpdateCredentials = async () => {
        const isReadOnly = localStorage.getItem('arms_readonly_mode') === 'true';
        if (isReadOnly && (!adminUsername.trim() || !adminPassword.trim())) {
            setMsg(language === 'en' ? "Please enter a username and password." : "እባክዎ የተጠቃሚ ስም እና የይለፍ ቃል ያስገቡ።");
            setError(true);
            setTimeout(() => setMsg(''), 3000);
            return;
        }

        if (!adminUsername.trim()) {
            setMsg("Username cannot be empty");
            setError(true);
            return;
        }
        
        if (adminPassword && adminPassword !== adminPasswordConfirm) {
            setMsg("Passwords do not match");
            setError(true);
            return;
        }
        
        try {
            await updateStoredCredentials(adminUsername.trim(), adminPassword || undefined);
            if (securityQuestion.trim() && securityAnswer.trim()) {
                updateSecurityQuestion(securityQuestion.trim(), securityAnswer.trim());
            }
            
            // Auto logout trigger
            setMsg(language === 'am' 
                ? "መግቢያው በትክክል ተቀይሯል። አዲሱን መረጃ ለማንቀሳቀስ እባክዎ እንደገና ይግቡ..." 
                : "Credentials updated successfully. Logging out to apply changes...");
            setError(false);
            setAdminPassword('');
            setAdminPasswordConfirm('');
            setSecurityAnswer('');
            
            setTimeout(() => {
                localStorage.removeItem("arms_auth");
                localStorage.removeItem("arms_auth_role");
                window.location.reload();
            }, 1800);
        } catch (err) {
            console.error("Failed to update credentials:", err);
            setMsg("Failed to save credentials");
            setError(true);
        }
    };
    
    const handleSaveGeminiKey = () => {
        const isReadOnly = localStorage.getItem('arms_readonly_mode') === 'true';
        const trimmed = geminiApiKey.trim();
        if (isReadOnly && !trimmed) {
            setMsg(language === 'en' ? "Please enter a valid Gemini API Key." : "እባክዎ ትክክለኛ የጌሚኒ ኤፒአይ ቁልፍ ያስገቡ።");
            setError(true);
            setTimeout(() => setMsg(''), 3000);
            return;
        }
        if (trimmed) {
            localStorage.setItem('arms_gemini_api_key', trimmed);
            setMsg("Gemini API Key Saved Successfully");
        } else {
            localStorage.removeItem('arms_gemini_api_key');
            setMsg("Gemini API Key Cleared (reverted to system default)");
        }
        setError(false);
        setTimeout(() => setMsg(''), 3000);
    };

    const isGhConfiguredForApiKey = Boolean(
        ghConfig.owner?.trim() &&
        ghConfig.repo?.trim() &&
        ghConfig.token?.trim() &&
        pathInput.trim()
    );

    const getSavedOwnSecretKey = (): string => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') return '';
        const db = getDB();
        const dbSecret = db.securityCredentials?.secretKey || db.secretKey || '';
        const candidate = localStorage.getItem('arms_secret_key') || localStorage.getItem('arms_original_secret_key') || (dbSecret.startsWith('K1-') ? '' : dbSecret) || '';
        return candidate.startsWith('K1-') ? '' : candidate;
    };

    const getSavedOwnApiKey = (): string => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') return '';
        const db = getDB();
        const dbSecret = db.securityCredentials?.secretKey || db.secretKey || '';
        return localStorage.getItem('arms_access_key_full') || localStorage.getItem('arms_api_key_id') || db.securityCredentials?.apiKeyId || db.apiKeyId || (dbSecret.startsWith('K1-') ? dbSecret : '') || '';
    };

    const handleSwitchKeyMode = (mode: 'secret' | 'api') => {
        setKeyMode(mode);
        if (mode === 'api') {
            if (!isGhConfiguredForApiKey) {
                setMsg(t('configureGithubFirst'));
                setError(true);
                setTimeout(() => setMsg(''), 4000);
            }
        } else if (msg === t('configureGithubFirst')) {
            setMsg('');
            setError(false);
        }
    };

    const handleGenerateSecretKey = async () => {
        if (keyMode === 'api') {
            if (!isGhConfiguredForApiKey) {
                setMsg(t('configureGithubFirst'));
                setError(true);
                setTimeout(() => setMsg(''), 4000);
                return;
            }
            const trimmedViewerToken = viewerToken.trim();
            if (!trimmedViewerToken) {
                setMsg(
                    language === 'en'
                        ? "Please enter a read-only viewer GitHub token first."
                        : "እባክዎ መጀመሪያ የንባብ ብቻ የአንባቢ GitHub ቶክን ያስገቡ።"
                );
                setError(true);
                setTimeout(() => setMsg(''), 4000);
                return;
            }
            if (trimmedViewerToken === ghConfig.token.trim()) {
                setMsg(
                    language === 'en'
                        ? "Viewer key must not contain your write token. Enter a separate read-only token."
                        : "የአንባቢ ቁልፍ የመጻፊያ ቶክንዎን መያዝ የለበትም። የተለየ የንባብ ብቻ ቶክን ያስገቡ።"
                );
                setError(true);
                setTimeout(() => setMsg(''), 5000);
                return;
            }
            let writeScopeWarning = '';
            try {
                const scopeRes = await fetch('https://api.github.com/user', {
                    headers: {
                        Authorization: `token ${trimmedViewerToken}`,
                        Accept: 'application/vnd.github.v3+json'
                    }
                });
                const oauthScopesHeader = scopeRes.headers.get('x-oauth-scopes');
                if (oauthScopesHeader !== null) {
                    const scopes = oauthScopesHeader
                        .split(',')
                        .map(s => s.trim().toLowerCase())
                        .filter(Boolean);
                    if (scopes.includes('repo') || scopes.includes('public_repo')) {
                        writeScopeWarning =
                            language === 'en'
                                ? "Warning: This classic GitHub token has write scope (repo). Replace it with a fine-grained token set to Contents: Read-only."
                                : "ማስጠንቀቂያ፦ ይህ ክላሲክ የGitHub ቶክን የመጻፍ ፈቃድ (repo) አለው። በ Contents: Read-only በተዘጋጀ fine-grained ቶክን ይተኩት።";
                    }
                }
            } catch {
                // Skip scope warning if the token check cannot be reached; do not guess.
            }
            setViewerTokenScopeWarning(writeScopeWarning);
            try {
                const geminiKey = includeGeminiInKey
                    ? (localStorage.getItem('arms_gemini_api_key') || '')
                    : '';
                const targetPath = pathInput.trim();
                const { accessKey } = await generateAccessKey({
                    o: ghConfig.owner.trim(),
                    r: ghConfig.repo.trim(),
                    t: trimmedViewerToken,
                    g: geminiKey,
                    p: targetPath
                });
                setApiKey(accessKey);
                localStorage.setItem('arms_pending_api_key', accessKey);
                if (trimmedViewerToken && trimmedViewerToken !== ghConfig.token.trim()) {
                    localStorage.setItem(VIEWER_TOKEN_DEVICE_KEY, trimmedViewerToken);
                }
                if (writeScopeWarning) {
                    setMsg(`${t('apiKeyGeneratedMsg')} ${writeScopeWarning}`);
                    setError(true);
                    setTimeout(() => setMsg(''), 8000);
                } else {
                    setMsg(t('apiKeyGeneratedMsg'));
                    setError(false);
                    setTimeout(() => setMsg(''), 4000);
                }
            } catch (err: any) {
                console.error("Failed to generate access key:", err);
                setMsg(err?.message || t('invalidApiKeyError'));
                setError(true);
                setTimeout(() => setMsg(''), 4000);
            }
            return;
        }

        const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let result = 'ARMS-';
        for (let i = 0; i < 4; i++) {
            result += characters.charAt(Math.floor(Math.random() * characters.length));
        }
        result += '-';
        for (let i = 0; i < 4; i++) {
            result += characters.charAt(Math.floor(Math.random() * characters.length));
        }
        setSecretKey(result);
        localStorage.setItem('arms_pending_secret_key', result);
        setMsg(language === 'en' ? "New Secret Key generated. Click Save Key to write to database." : "አዲስ የሚስጥር ቁልፍ ተፈጥሯል። ወደ ዳታቤዝ ለመፃፍ 'ቁልፉን አስቀምጥ' የሚለውን ይጫኑ።");
        setError(false);
        setTimeout(() => setMsg(''), 4000);
    };

    const commitSaveApiKey = async (
        keyIdToStore: string,
        fullKeyToStore: string,
        tokenHint: string,
        previousActiveKid: string,
        isReactivation: boolean = false
    ) => {
        const nowIso = new Date().toISOString();
        localStorage.removeItem('arms_pending_api_key');
        localStorage.setItem('arms_api_key_id', keyIdToStore);
        if (fullKeyToStore) {
            localStorage.setItem('arms_access_key_full', fullKeyToStore);
            writeFullKeyToVault(keyIdToStore, fullKeyToStore);
        }

        const currentDb = getDB();
        const existingHistory = normalizeAccessKeyHistory(currentDb.accessKeyHistory);
        const nextHistory: AccessKeyHistoryEntry[] = existingHistory.map(entry => {
            if (entry.kid === keyIdToStore) {
                const updated: AccessKeyHistoryEntry = {
                    kid: entry.kid,
                    createdAt: entry.createdAt || nowIso,
                    status: 'active',
                    tokenHint: tokenHint || entry.tokenHint || ''
                };
                if (entry.note) updated.note = entry.note;
                return updated;
            }
            if (entry.status === 'active') {
                return { ...entry, status: 'abandoned', abandonedAt: nowIso };
            }
            return entry;
        });

        if (previousActiveKid && previousActiveKid !== keyIdToStore && !nextHistory.some(e => e.kid === previousActiveKid)) {
            nextHistory.push({
                kid: previousActiveKid,
                createdAt: '',
                status: 'abandoned',
                abandonedAt: nowIso,
                tokenHint: ''
            });
        }

        if (!nextHistory.some(e => e.kid === keyIdToStore)) {
            nextHistory.push({
                kid: keyIdToStore,
                createdAt: nowIso,
                status: 'active',
                tokenHint
            });
        }

        currentDb.accessKeyHistory = nextHistory;
        currentDb.apiKeyId = keyIdToStore;
        if (!currentDb.securityCredentials) {
            currentDb.securityCredentials = {};
        }
        currentDb.securityCredentials.apiKeyId = keyIdToStore;
        if (currentDb.secretKey?.startsWith('K1-')) {
            currentDb.secretKey = localStorage.getItem('arms_secret_key') || undefined;
        }
        if (currentDb.securityCredentials.secretKey?.startsWith('K1-')) {
            currentDb.securityCredentials.secretKey = localStorage.getItem('arms_secret_key') || undefined;
        }

        saveDB(currentDb, true, false, isReactivation ? keyIdToStore : undefined);
        setKeyHistory(normalizeAccessKeyHistory(currentDb.accessKeyHistory));

        if (ghConfig.enabled && ghConfig.owner && ghConfig.repo && ghConfig.token) {
            setGhLoading(true);
            setMsg(language === 'en' ? "Saving permanent Secret Key to GitHub..." : "ቋሚ የሚስጥር ቁልፍ ወደ GitHub በመጫን ላይ...");
            setError(false);
            try {
                const targetPath = pathInput || ghConfig.path;
                const pushResult = await pushToGitHub(currentDb, targetPath, true);
                if (pushResult.success) {
                    window.dispatchEvent(new Event('arms_readonly_update'));
                    setMsg(t('apiKeySavedMsg'));
                    setError(false);
                    setTimeout(() => {
                        window.location.reload();
                    }, 1500);
                } else {
                    throw new Error(pushResult.error || "GitHub push failed");
                }
            } catch (e: any) {
                console.error("Failed to push API key to GitHub:", e);
                setMsg(language === 'en' ? `Error: ${e.message || e}` : `ስህተት፦ ${e.message || e}`);
                setError(true);
            } finally {
                setGhLoading(false);
            }
        } else {
            window.dispatchEvent(new Event('arms_readonly_update'));
            setMsg(language === 'en' ? "GitHub Sync is not configured. Saved locally." : "GitHub አልተዋቀረም። በኮምፒውተርዎ ላይ ብቻ ተቀምጧል።");
            setError(true);
        }

        setTimeout(() => setMsg(''), 4000);
    };

    const handleSaveSecretKey = async () => {
        const isReadOnly = localStorage.getItem('arms_readonly_mode') === 'true';

        if (keyMode === 'api') {
            const trimmedApi = apiKey.trim();
            if (!trimmedApi) {
                setMsg(t('apiKeyPlaceholder'));
                setError(true);
                setTimeout(() => setMsg(''), 3000);
                return;
            }

            let keyIdToStore = '';
            let fullKeyToStore = '';
            let tokenHint = '';
            if (isAccessKey(trimmedApi)) {
                const decoded = await decodeAccessKey(trimmedApi);
                if (!decoded || !decoded.k) {
                    setMsg(t('invalidApiKeyError'));
                    setError(true);
                    setTimeout(() => setMsg(''), 3000);
                    return;
                }
                keyIdToStore = decoded.k;
                fullKeyToStore = trimmedApi;
                tokenHint = decoded.t ? decoded.t.slice(-4) : '';
            } else if (trimmedApi.startsWith('K1-')) {
                keyIdToStore = trimmedApi;
                fullKeyToStore = localStorage.getItem('arms_access_key_full') || '';
                const existingEntry = normalizeAccessKeyHistory(getDB().accessKeyHistory).find(e => e.kid === keyIdToStore);
                tokenHint = existingEntry?.tokenHint || '';
            } else {
                setMsg(t('invalidApiKeyError'));
                setError(true);
                setTimeout(() => setMsg(''), 3000);
                return;
            }

            const currentDb = getDB();
            const currentHistory = normalizeAccessKeyHistory(currentDb.accessKeyHistory);
            const activeEntry = currentHistory.find(e => e.status === 'active');
            const activeKid = (
                activeEntry?.kid ||
                localStorage.getItem('arms_api_key_id') ||
                currentDb.securityCredentials?.apiKeyId ||
                currentDb.apiKeyId ||
                ''
            ).trim();

            if (activeKid && activeKid !== keyIdToStore) {
                setPendingSaveConfirm({ keyIdToStore, fullKeyToStore, tokenHint, activeKid });
                return;
            }

            await commitSaveApiKey(keyIdToStore, fullKeyToStore, tokenHint, activeKid, false);
            return;
        }

        const trimmed = secretKey.trim();
        if (isReadOnly && !trimmed) {
            setMsg(language === 'en' ? "Please enter a Secret Key." : "እባክዎ የሚስጥር ቁልፍ ያስገቡ።");
            setError(true);
            setTimeout(() => setMsg(''), 3000);
            return;
        }

        localStorage.removeItem('arms_pending_secret_key');
        localStorage.removeItem('arms_pending_is_generated');

        if (trimmed) {
            localStorage.setItem('arms_secret_key', trimmed);
            localStorage.setItem('arms_original_secret_key', trimmed);
        } else {
            localStorage.removeItem('arms_secret_key');
            localStorage.removeItem('arms_original_secret_key');
        }

        const currentDb = getDB();
        currentDb.secretKey = trimmed || undefined;
        if (!currentDb.securityCredentials) {
            currentDb.securityCredentials = {};
        }
        currentDb.securityCredentials.secretKey = trimmed || undefined;

        saveDB(currentDb, true);

        if (ghConfig.enabled && ghConfig.owner && ghConfig.repo && ghConfig.token) {
            setGhLoading(true);
            setMsg(language === 'en' ? "Saving permanent Secret Key to GitHub..." : "ቋሚ የሚስጥር ቁልፍ ወደ GitHub በመጫን ላይ...");
            setError(false);
            try {
                const targetPath = pathInput || ghConfig.path;
                const pushResult = await pushToGitHub(currentDb, targetPath, true);
                if (pushResult.success) {
                    window.dispatchEvent(new Event('arms_readonly_update'));
                    setMsg(language === 'en' 
                        ? "Secret Key permanently saved to GitHub & dataset updated successfully!" 
                        : "የሚስጥር ቁልፍ በGitHub ላይ ተቀምጧል እና መረጃው በስኬት ተጭኗል!"
                    );
                    setError(false);
                    setTimeout(() => {
                        window.location.reload();
                    }, 1500);
                } else {
                    throw new Error(pushResult.error || "GitHub push failed");
                }
            } catch (e: any) {
                console.error("Failed to push generated key to GitHub:", e);
                setMsg(language === 'en' ? `Error: ${e.message || e}` : `ስህተት፦ ${e.message || e}`);
                setError(true);
            } finally {
                setGhLoading(false);
            }
        } else {
            window.dispatchEvent(new Event('arms_readonly_update'));
            setMsg(language === 'en' ? "GitHub Sync is not configured. Saved locally." : "GitHub አልተዋቀረም። በኮምፒውተርዎ ላይ ብቻ ተቀምጧል።");
            setError(true);
        }

        setTimeout(() => setMsg(''), 4000);
    };

    const handleApplyViewOnly = async () => {
        const trimmed = viewOnlyKey.trim();
        if (!trimmed) {
            setMsg(t('enterViewOnlyKeyError'));
            setError(true);
            setTimeout(() => setMsg(''), 3000);
            return;
        }

        let shareId = trimmed;
        let controlCreds: { owner: string; repo: string; token: string } | null = null;
        if (isAccessKey(trimmed)) {
            const decoded = await decodeAccessKey(trimmed);
            if (!decoded || !decoded.k) {
                setMsg(t('invalidApiKeyError'));
                setError(true);
                setTimeout(() => setMsg(''), 3000);
                return;
            }
            shareId = decoded.k;
            controlCreds = { owner: decoded.o, repo: decoded.r, token: decoded.t };
        } else {
            shareId = await getShareId(trimmed);
            if (ghConfig.enabled && ghConfig.owner?.trim() && ghConfig.repo?.trim() && ghConfig.token?.trim()) {
                controlCreds = {
                    owner: ghConfig.owner.trim(),
                    repo: ghConfig.repo.trim(),
                    token: ghConfig.token.trim(),
                };
            }
        }

        if (controlCreds) {
            const localDbKid = extractFileKid(getDB());
            const localShortSecret = ((getDB().securityCredentials?.secretKey || getDB().secretKey || '') as string).trim();
            const isMatchingLocalShort = Boolean(
                !isAccessKey(trimmed) &&
                localShortSecret &&
                !localShortSecret.startsWith('K1-') &&
                trimmed === localShortSecret
            );
            const candidates = isMatchingLocalShort
                ? [trimmed, shareId, localDbKid]
                : [trimmed, shareId];

            const controlCheck = await checkViewerControl({
                creds: controlCreds,
                candidateKeys: candidates,
                persistViewClosed: false,
            });
            if (controlCheck.status === 'deleted') {
                setMsg(getKeyDeletedMessage(language));
                setError(true);
                setTimeout(() => setMsg(''), 5000);
                return;
            }
            if (controlCheck.status === 'closed') {
                setMsg(getViewClosedMessage(language));
                setError(true);
                setTimeout(() => setMsg(''), 5000);
                return;
            }
        }

        if (isAccessKey(trimmed)) {
            const decoded = await decodeAccessKey(trimmed);
            if (decoded?.p && decoded.p.trim()) {
                localStorage.setItem('arms_readonly_key_path', decoded.p.trim());
            } else {
                localStorage.removeItem('arms_readonly_key_path');
            }
        } else {
            localStorage.removeItem('arms_readonly_key_path');
        }

        sessionStorage.setItem('arms_session_secret_key', shareId);
        localStorage.setItem('arms_readonly_secret_key', shareId);
        window.dispatchEvent(new Event('arms_readonly_update'));

        setMsg(t('viewOnlyStartedMsg'));
        setError(false);
        setTimeout(() => setMsg(''), 4000);
    };

    const handleToggleViewEnabled = async (nextEnabled: boolean) => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') {
            setMsg(language === 'en' ? 'Cannot change this setting in view-only mode.' : 'በማየት-ብቻ ሁኔታ ይህን ማስተካከል አይቻልም።');
            setError(true);
            setTimeout(() => setMsg(''), 4000);
            return;
        }
        if (!ghConfig.enabled || !ghConfig.owner?.trim() || !ghConfig.repo?.trim() || !ghConfig.token?.trim()) {
            setMsg(t('configureGithubFirst'));
            setError(true);
            setTimeout(() => setMsg(''), 4000);
            return;
        }
        setViewControlBusy(true);
        try {
            const res = await writeControlFileToGitHub({ viewEnabled: nextEnabled });
            if (!res.success || !res.data) {
                setMsg(
                    language === 'en'
                        ? `Could not update view-only access: ${res.error || 'GitHub write failed'}`
                        : `የማየት-ብቻ መዳረሻን ማዘመን አልተቻለም፦ ${res.error || 'GitHub መጻፍ አልተሳካም'}`
                );
                setError(true);
                setTimeout(() => setMsg(''), 6000);
                return;
            }
            setDeletedKeyHashes(res.data.deletedKeyHashes);
            setViewControlStatus(res.data.viewEnabled ? 'on' : 'off');
            setMsg(
                res.data.viewEnabled
                    ? (language === 'en' ? 'View-only access turned ON.' : 'የማየት-ብቻ መዳረሻ ተከፍቷል (ON)።')
                    : (language === 'en' ? 'View-only access turned OFF.' : 'የማየት-ብቻ መዳረሻ ተዘግቷል (OFF)።')
            );
            setError(false);
            setTimeout(() => setMsg(''), 4000);
        } catch (err: any) {
            setMsg(
                language === 'en'
                    ? `Could not update view-only access: ${err?.message || err}`
                    : `የማየት-ብቻ መዳረሻን ማዘመን አልተቻለም፦ ${err?.message || err}`
            );
            setError(true);
            setTimeout(() => setMsg(''), 6000);
        } finally {
            setViewControlBusy(false);
        }
    };

    const handleConfirmDeleteKey = async (entry: AccessKeyHistoryEntry) => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') {
            setMsg(language === 'en' ? 'Cannot delete keys in view-only mode.' : 'በማየት-ብቻ ሁኔታ ቁልፍ መሰረዝ አይቻልም።');
            setError(true);
            setTimeout(() => setMsg(''), 4000);
            return;
        }
        if (!ghConfig.enabled || !ghConfig.owner?.trim() || !ghConfig.repo?.trim() || !ghConfig.token?.trim()) {
            setMsg(t('configureGithubFirst'));
            setError(true);
            setTimeout(() => setMsg(''), 4000);
            return;
        }

        setViewControlBusy(true);
        try {
            const currentDb = getDB();
            const currentActiveKid = (
                normalizeAccessKeyHistory(currentDb.accessKeyHistory).find(e => e.status === 'active')?.kid ||
                localStorage.getItem('arms_api_key_id') ||
                currentDb.securityCredentials?.apiKeyId ||
                currentDb.apiKeyId ||
                ''
            ).trim();
            const isDeletingActive = entry.status === 'active' || (Boolean(currentActiveKid) && currentActiveKid === entry.kid);

            const hashesToAdd: string[] = [];
            const kidHash = await hashKeyId(entry.kid);
            if (!kidHash) {
                throw new Error(language === 'en' ? 'Failed to hash key ID.' : 'የቁልፍ መለያውን ሃሽ ማድረግ አልተቻለም።');
            }
            hashesToAdd.push(kidHash);

            // If deleting the active kid, also hash the paired short ARMS- secret key so both are blocked
            if (isDeletingActive) {
                const pairedShortSecret = (
                    localStorage.getItem('arms_secret_key') ||
                    localStorage.getItem('arms_original_secret_key') ||
                    currentDb.securityCredentials?.secretKey ||
                    currentDb.secretKey ||
                    ''
                ).trim();
                if (pairedShortSecret && !pairedShortSecret.startsWith('K1-')) {
                    const shortHash = await hashKeyId(pairedShortSecret);
                    if (shortHash) {
                        hashesToAdd.push(shortHash);
                    }
                }
            }

            const res = await writeControlFileToGitHub({ addDeletedKeyHashes: hashesToAdd });
            if (!res.success || !res.data) {
                setMsg(
                    language === 'en'
                        ? `Could not delete key on GitHub: ${res.error || 'Write failed'}`
                        : `ቁልፉን በGitHub ላይ መሰረዝ አልተቻለም፦ ${res.error || 'መጻፍ አልተሳካም'}`
                );
                setError(true);
                setTimeout(() => setMsg(''), 6000);
                return;
            }

            // Confirmed by GitHub! Now update local history and clear active pointers if needed.
            setDeletedKeyHashes(res.data.deletedKeyHashes);
            setViewControlStatus(res.data.viewEnabled ? 'on' : 'off');
            removeFullKeyFromVault(entry.kid);

            const nowIso = new Date().toISOString();
            const existingHistory = normalizeAccessKeyHistory(currentDb.accessKeyHistory);
            const nextHistory: AccessKeyHistoryEntry[] = existingHistory.map(item =>
                item.kid === entry.kid
                    ? { ...item, status: 'deleted', deletedAt: nowIso }
                    : item
            );
            currentDb.accessKeyHistory = nextHistory;

            if (isDeletingActive) {
                localStorage.removeItem('arms_api_key_id');
                localStorage.removeItem('arms_access_key_full');
                const pendingApi = (localStorage.getItem('arms_pending_api_key') || '').trim();
                if (pendingApi) {
                    const pendingDecoded = isAccessKey(pendingApi) ? await decodeAccessKey(pendingApi) : null;
                    if (pendingDecoded?.k === entry.kid || pendingApi === entry.kid) {
                        localStorage.removeItem('arms_pending_api_key');
                    }
                }
                currentDb.apiKeyId = undefined;
                if (currentDb.securityCredentials) {
                    currentDb.securityCredentials.apiKeyId = undefined;
                    if (currentDb.securityCredentials.secretKey === entry.kid) {
                        currentDb.securityCredentials.secretKey = undefined;
                    }
                }
                if (currentDb.secretKey === entry.kid) {
                    currentDb.secretKey = undefined;
                }
                setApiKey('');
            }

            saveDB(currentDb, true);
            setKeyHistory(normalizeAccessKeyHistory(currentDb.accessKeyHistory));

            const targetPath = pathInput || ghConfig.path;
            const pushRes = await pushToGitHub(currentDb, targetPath, true);
            if (!pushRes.success) {
                setMsg(
                    language === 'en'
                        ? `Key deleted and blocked in arms-control.json, but saving key history to the data file failed: ${pushRes.error || 'Unknown error'}`
                        : `ቁልፉ ተሰርዞ በ arms-control.json ታግዷል፣ ነገር ግን የቁልፍ ታሪኩን ወደ መረጃ ፋይሉ መጻፍ አልተሳካም፦ ${pushRes.error || 'ያልታወቀ ስህተት'}`
                );
                setError(true);
                setTimeout(() => setMsg(''), 7000);
                return;
            }

            window.dispatchEvent(new Event('arms_readonly_update'));
            setMsg(
                language === 'en'
                    ? 'Key deleted and blocked permanently.'
                    : 'ቁልፉ ተሰርዟል እና ለዘለቄታው ታግዷል።'
            );
            setError(false);
            setTimeout(() => setMsg(''), 5000);
        } catch (err: any) {
            setMsg(
                language === 'en'
                    ? `Could not delete key: ${err?.message || err}`
                    : `ቁልፉን መሰረዝ አልተቻለም፦ ${err?.message || err}`
            );
            setError(true);
            setTimeout(() => setMsg(''), 6000);
        } finally {
            setViewControlBusy(false);
        }
    };

    const handleStopViewing = () => {
        sessionStorage.removeItem('arms_session_secret_key');
        localStorage.removeItem('arms_readonly_secret_key');
        localStorage.removeItem('arms_readonly_key_path');
        setViewOnlyKey('');

        const isReadOnlyMode = localStorage.getItem('arms_readonly_mode') === 'true';
        if (!isReadOnlyMode) {
            const db = getDB();
            const pendingSecret = localStorage.getItem('arms_pending_secret_key');
            const dbSecret = db.securityCredentials?.secretKey || db.secretKey || '';
            const originalSecret = localStorage.getItem('arms_original_secret_key') || localStorage.getItem('arms_secret_key') || (dbSecret.startsWith('K1-') ? '' : dbSecret) || '';
            setSecretKey(pendingSecret !== null ? pendingSecret : originalSecret);

            const pendingApi = localStorage.getItem('arms_pending_api_key');
            const fullAccessKey = localStorage.getItem('arms_access_key_full') || '';
            const storedApiId = localStorage.getItem('arms_api_key_id') || db.securityCredentials?.apiKeyId || db.apiKeyId || (dbSecret.startsWith('K1-') ? dbSecret : '') || '';
            setApiKey(pendingApi !== null ? pendingApi : (fullAccessKey || storedApiId));
        } else {
            setSecretKey('');
            setApiKey('');
        }

        window.dispatchEvent(new Event('arms_readonly_update'));
        setMsg(t('viewOnlyStoppedMsg'));
        setError(false);
        setTimeout(() => setMsg(''), 4000);
    };
    
    const handleTestGemini = async () => {
        setTestingGemini(true);
        setGeminiTestResult(null);
        try {
            const { analyzeData } = await import('../services/geminiService');
            const result = await analyzeData("Respond with exactly the word 'OK'.", "[]", language, geminiApiKey, true);
            if (result && result.toUpperCase().includes("OK")) {
                setGeminiTestResult({ success: true, msg: "Connection successful! Gemini response: " + result });
            } else if (result && result.includes("Error connecting")) {
                setGeminiTestResult({ success: false, msg: result });
            } else {
                setGeminiTestResult({ success: true, msg: "Connected, but response: " + result });
            }
        } catch (err: any) {
            setGeminiTestResult({ success: false, msg: err.message || "Failed to connect to Gemini API." });
        } finally {
            setTestingGemini(false);
        }
    };

    const handleVerifyAndConnectPath = async (targetPath: string) => {
        if (!targetPath.trim()) {
            setMsg(language === 'en' ? "Please enter a valid path." : "እባክዎ ትክክለኛ የፋይል መንገድ ያስገቡ።");
            setError(true);
            return;
        }
        
        setGhLoading(true);
        setMsg(language === 'en' ? "Checking remote file..." : "ክላውድ ላይ ያለውን ፋይል በመፈተሽ ላይ...");
        setError(false);
        
        try {
            // Fetch file directly using fetchFromGitHub(targetPath, true)
            const { data, error, sha } = await fetchFromGitHub(targetPath, true);
            
            if (error) {
                // If there's an error (connection or repository level), display it
                setMsg(language === 'en' ? `Connection failed: ${error}` : `መገናኘት አልተሳካም፦ ${error}`);
                setError(true);
                setTimeout(() => setMsg(''), 4000);
                return;
            }
            
            // File does not exist yet on GitHub (new custom path)
            if (!data) {
                setGhLoading(false);
                setPathVerificationState({
                    isOpen: true,
                    type: 'confirmCreate',
                    targetPath
                });
                return;
            }
            
            // File exists!
            if (data.securityCredentials && (data.securityCredentials.adminPasswordHash || data.securityCredentials.userPasswordHash)) {
                // Credentials found! Trigger the Proving popup.
                setProvingPath(targetPath);
                setRemoteDbData(data);
                setProvingPassword('');
                setProvingError('');
                setShowProvingModal(true);
            } else {
                // No credentials found, pull the data immediately!
                setGhLoading(false);
                setPathVerificationState({
                    isOpen: true,
                    type: 'confirmImport',
                    targetPath,
                    remoteDbData: data
                });
            }
        } catch (err: any) {
            setMsg(language === 'en' ? `Connection failed: ${err.message || err}` : `መገናኘት አልተሳካም፦ ${err.message || err}`);
            setError(true);
            setTimeout(() => setMsg(''), 4000);
        } finally {
            setGhLoading(false);
        }
    };

    const handleProveCredentials = async (e: React.FormEvent) => {
        e.preventDefault();
        setProvingError('');
        setProvingLoading(true);
        
        try {
            const inputHash = await sha256(provingPassword);
            const targetCreds = remoteDbData?.securityCredentials;
            const adminHash = targetCreds?.adminPasswordHash || remoteDbData?.adminPasswordHash;
            const userHash = targetCreds?.userPasswordHash || remoteDbData?.userPasswordHash;
            
            const isValidAdmin = !!adminHash && adminHash === inputHash;
            const isValidUser = !!userHash && userHash === inputHash;
            
            // Fallbacks for default accounts ONLY IF the remote file path does NOT have custom password hashes configured!
            const isDefaultAdmin = !adminHash && (!targetCreds?.adminCustomized || targetCreds?.adminCustomized === 'false') && provingPassword === 'etaf';
            const isDefaultUser = !userHash && (!targetCreds?.userCustomized || targetCreds?.userCustomized === 'false') && provingPassword === 'admin';
            
            if (isValidAdmin || isValidUser || isDefaultAdmin || isDefaultUser) {
                setShowProvingModal(false);
                requestReplace(() => {
                    const updated = { ...ghConfig, path: provingPath, enabled: true };
                    saveGitHubConfig(updated);
                    setGhConfig(updated);
                    
                    // Load and pull data
                    const isDifferentPath = provingPath !== ghConfig.path;
                    const dbToSave = prepareIncomingMasterDB(remoteDbData, isDifferentPath);
                    saveDB(dbToSave, true, true);
                    
                    setMsg(language === 'en' 
                        ? "Credentials successfully verified! Loaded remote database." 
                        : "መግቢያው በትክክል ተረጋግጧል! የክላውድ መረጃው ተጭኗል።"
                    );
                    setError(false);
                    setTimeout(() => window.location.reload(), 1500);
                });
            } else {
                setProvingError(language === 'en' 
                    ? "Incorrect passcode. Access to this database file is denied." 
                    : "የይለፍ ቃሉ የተሳሳተ ነው! ወደዚህ የዳታቤዝ ፋይል መግባት አይፈቀድም።"
                );
            }
        } catch (err: any) {
            setProvingError(err.message || String(err));
        } finally {
            setProvingLoading(false);
        }
    };

    const saveGhConfig = async () => {
        const isReadOnly = localStorage.getItem('arms_readonly_mode') === 'true';
        if (isReadOnly && (!ghConfig.owner?.trim() || !ghConfig.repo?.trim() || !ghConfig.token?.trim())) {
            setMsg(language === 'en' ? "Please fill in all GitHub configuration fields." : "እባክዎ ሁሉንም የ GitHub መረጃዎችን ይሙሉ");
            setError(true);
            setTimeout(() => setMsg(''), 3000);
            return;
        }
        if (pathInput !== ghConfig.path) {
            await handleVerifyAndConnectPath(pathInput);
            return;
        }
        saveGitHubConfig(ghConfig);
        if (tokenExpiryExplicitMode === 'none') {
            persistTokenExpiryMode('none');
        } else if (tokenExpiryDate) {
            setManualTokenExpiry(tokenExpiryDate);
        }
        setMsg("GitHub Configuration Saved");
        setError(false);
        setTimeout(() => setMsg(''), 3000);
    };

    const handleSyncNow = async () => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') return;
        setGhLoading(true);
        let targetPath = pathInput;
        if (pathInput !== ghConfig.path) {
            await handleVerifyAndConnectPath(pathInput);
            return;
        }
        const { data, error } = await fetchFromGitHub(targetPath, true);
        if (data) {
            requestReplace(() => {
                try {
                    const copy: PreRestoreCopy = {
                        savedAt: new Date().toISOString(),
                        data: getDB(),
                    };
                    localStorage.setItem(PRE_RESTORE_COPY_KEY, JSON.stringify(copy));
                    setPreRestoreCopy(copy);
                } catch {
                    // Ignore localStorage quota failures so restore can still complete
                }
                const dbToSave = prepareIncomingMasterDB(data, false);
                saveDB(dbToSave, true, true); 
                setMsg(t('restoreSuccess'));
                setError(false);
                setTimeout(() => window.location.reload(), 1500);
            });
        } else {
            setMsg(error || t('githubError'));
            setError(true);
            setTimeout(() => setMsg(''), 4000);
        }
        setGhLoading(false);
    };

    const handleBackupNow = async () => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') return;
        setGhLoading(true);
        if (pathInput !== ghConfig.path) {
            await handleVerifyAndConnectPath(pathInput);
            return;
        }
        const db = getDB();
        let targetPath = pathInput;
        
        const res = await pushToGitHub(db, targetPath, true);
        if (res.success) {
            setMsg("Backup uploaded to GitHub successfully.");
            setError(false);
        } else {
            setMsg(res.error || "Backup failed.");
            setError(true);
        }
        setGhLoading(false);
        setTimeout(() => setMsg(''), 3000);
    };

    const handleUndoLastRestore = () => {
        if (localStorage.getItem('arms_readonly_mode') === 'true') return;
        const copy = readPreRestoreCopy();
        if (!copy) {
            setMsg(t('undoRestoreMissing'));
            setError(true);
            setTimeout(() => setMsg(''), 4000);
            return;
        }
        requestReplace(() => {
            const dbToSave = prepareIncomingMasterDB(copy.data, false);
            saveDB(dbToSave, true, true);
            setMsg(t('undoRestoreSuccess'));
            setError(false);
            setTimeout(() => window.location.reload(), 1500);
        });
    };

    const executeFreshStart = async () => {
        setShowFreshStartConfirm(false);
        setGhLoading(true);
        setMsg(language === 'en' ? "Performing Fresh Start..." : "አዲስ ጅምር በማከናወን ላይ...");

        try {
            // 1. Clear all browser storage used by the application
            localStorage.clear();
            sessionStorage.clear();

            setMsg(language === 'en' 
                ? "Fresh start complete! Redirecting to login..." 
                : "አዲስ ጅምር በተሳካ ሁኔታ ተጠናቋል! ወደ መግቢያ ገጽ በመቀየር ላይ..."
            );
            setError(false);

            setTimeout(() => {
                window.location.href = '/#/login';
                window.location.reload();
            }, 1500);
        } catch (err: any) {
            setMsg(err.message || String(err));
            setError(true);
            setGhLoading(false);
        }
    };

    const handleFreshStart = () => {
        setShowFreshStartConfirm(true);
    };

    const handleBackup = () => {
        const db = getDB();
        const filename = `ARMS_FULL_BACKUP_${new Date().toISOString().split('T')[0]}`;
        downloadFile(JSON.stringify(db, null, 2), filename, 'json');
        setMsg(t('backupSuccess'));
        setError(false);
        setTimeout(() => setMsg(''), 3000);
    };

    const handleRestoreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        parseImportFile(file, (json) => {
            if (json && typeof json === 'object') {
                requestReplace(() => {
                    saveDB(prepareIncomingMasterDB(json as AppData, false), true, true);
                    window.location.reload();
                });
            } else {
                setMsg(t('invalidBackup'));
                setError(true);
                setTimeout(() => setMsg(''), 4000);
            }
        });
    };

    const handleWipe = async () => {
        if (selectedToDelete.length === 0) return;
        
        const db = getDB();
        selectedToDelete.forEach(key => {
          if (key === 'mealPlanner') {
            db.mealPlanner = createDefaultMealPlanner();
          } else {
            // @ts-ignore
            db[key] = [];
          }
        });
        
        saveDB(db);
        setSelectedToDelete([]);
        setShowWipeConfirm(false);

        const currentPath = ghConfig.path || pathInput;
        if (ghConfig.enabled && ghConfig.owner && ghConfig.repo && ghConfig.token) {
            setGhLoading(true);
            const res = await pushToGitHub(db, currentPath, true);
            setGhLoading(false);
            if (res.success) {
                setMsg(t('recordDeleted'));
                setError(false);
            } else {
                setMsg(res.error || "Local wipe complete, but GitHub update failed.");
                setError(true);
            }
        } else {
            setMsg(t('recordDeleted'));
            setError(false);
        }

        setTimeout(() => window.location.reload(), 1500);
    };

    const executeFactoryReset = async () => {
        setShowFactoryResetConfirm(false);
        setGhLoading(true);

        if (ghConfig.enabled && ghConfig.owner && ghConfig.repo && ghConfig.token && ghConfig.path) {
            setMsg(language === 'en' ? "Deleting remote database file from GitHub..." : "የክላውድ ፋይል ከGitHub ላይ በመሰረዝ ላይ...");
            const delRes = await deleteFromGitHub(ghConfig.path, true);
            if (!delRes.success) {
                setMsg(delRes.error || (language === 'en' ? "Failed to delete file from GitHub." : "ፋይሉን ከGitHub ላይ መሰረዝ አልተሳካም።"));
                setError(true);
                setGhLoading(false);
                return;
            }
        }

        try {
            localStorage.clear();
            sessionStorage.clear();

            setMsg(language === 'en' 
                ? "Factory reset complete! Redirecting to login..." 
                : "የዳታቤዝ መጥረግ በተሳካ ሁኔታ ተጠናቋል! ወደ መግቢያ ገጽ በመቀየር ላይ..."
            );
            setError(false);

            setTimeout(() => {
                window.location.href = '/#/login';
                window.location.reload();
            }, 1500);
        } catch (err: any) {
            setMsg(err.message || String(err));
            setError(true);
            setGhLoading(false);
        }
    };

    const toggleDeleteSelection = (key: string) => {
        if (selectedToDelete.includes(key)) {
            setSelectedToDelete(selectedToDelete.filter(k => k !== key));
        } else {
            setSelectedToDelete([...selectedToDelete, key]);
        }
    };

    const sectionOptions = [
        { 
            value: 'sync_backup', 
            label: language === 'am' 
                ? 'GitHub ክላውድ ማመሳሰል እና ዳታ ማደስ/መጠባበቂያ' 
                : 'GitHub Cloud Sync and System Backup & Restore Data' 
        },
        { 
            value: 'access_ai', 
            label: language === 'am' 
                ? 'የስርዓት መግቢያ እና AI ማዋቀሪያ' 
                : 'System Access and AI Configuration' 
        },
        { 
            value: 'fresh_danger', 
            label: language === 'am' 
                ? 'ስርዓቱን አዲስ ጅምር ማድረግ እና አደገኛ ዞን' 
                : 'System Fresh Start and Danger Zone' 
        }
    ];

    return (
        <div className="max-w-6xl mx-auto space-y-8 p-6 md:p-12 overflow-y-auto h-full pb-32">
            <h3 className="text-3xl font-bold text-gold-500 border-b border-gray-700 pb-4 mb-4 flex items-center gap-3"><Database size={32}/> {t('dbAdministration')}</h3>
            
            {/* Section Dropdown Menu Selector */}
            <div className="space-y-3 mb-6 bg-slate-900/90 p-4 rounded-xl border border-gray-700 shadow-xl">
                <label className="text-xs font-bold text-gold-500 uppercase tracking-widest block flex items-center gap-2">
                    <Settings size={14}/> {language === 'am' ? 'የዳታቤዝ አስተዳደር ክፍል ይምረጡ' : 'Select Database Administration Section'}
                </label>
                
                {/* Dropdown Select - Mobile Only */}
                <div className="md:hidden">
                    <CustomSelect 
                        value={activeSection}
                        onChange={(val) => setActiveSection(val as any)}
                        options={sectionOptions}
                        className="w-full font-bold text-sm md:text-base"
                    />
                </div>

                {/* Quick Tab Buttons */}
                <div className="hidden md:flex space-x-2 border-t border-gray-800 pt-3 mt-1">
                    {sectionOptions.map((opt) => (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => setActiveSection(opt.value as any)}
                            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold uppercase text-xs tracking-wider transition-all duration-200 cursor-pointer ${
                                activeSection === opt.value
                                    ? 'bg-gold-500 text-black shadow-md'
                                    : 'bg-slate-800/80 text-gray-400 hover:text-white hover:bg-slate-700'
                            }`}
                        >
                            {opt.value === 'sync_backup' && <Cloud size={16} />}
                            {opt.value === 'access_ai' && <Settings size={16} />}
                            {opt.value === 'fresh_danger' && <AlertTriangle size={16} />}
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {msg && (
                <div className={`p-4 rounded-xl border flex items-center gap-3 animate-in fade-in slide-in-from-top-4 shadow-lg ${error ? 'bg-red-900/50 border-red-500 text-red-200' : 'bg-green-900/50 border-green-500 text-green-200'}`}>
                    {error ? <AlertTriangle size={24} /> : <CheckCircle size={24} />} 
                    <span className="font-bold">{msg}</span>
                </div>
            )}

            {/* SECTION 1: GitHub Cloud Sync and System Backup & Restore Data */}
            {activeSection === 'sync_backup' && (
                <div className="space-y-8 animate-in fade-in duration-300">
                    <div className="bg-slate-900 p-8 rounded-2xl border border-purple-500/30 shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none"><Github size={150}/></div>
                        <div className="flex items-center gap-4 mb-6 relative z-10">
                            <div className="h-14 w-14 bg-purple-900/50 rounded-full flex items-center justify-center text-purple-400"><Cloud size={28}/></div>
                            <div>
                                 <h4 className="text-2xl font-bold text-white">{t('githubSync')}</h4>
                                 <p className="text-xs text-purple-400 font-bold uppercase tracking-wider">{t('githubDesc')}</p>
                            </div>
                        </div>
                        
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-6 mb-6 relative z-10">
                            <div>
                                <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('repoOwner')}</label>
                                <input className="w-full bg-black/40 border border-gray-600 rounded p-3 text-white" value={ghConfig.owner} onChange={e => setGhConfig({...ghConfig, owner: e.target.value})} placeholder={t('egUsername')}/>
                            </div>
                            <div>
                                <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('repoName')}</label>
                                <input className="w-full bg-black/40 border border-gray-600 rounded p-3 text-white" value={ghConfig.repo} onChange={e => setGhConfig({...ghConfig, repo: e.target.value})} placeholder={t('egRepoName')} />
                            </div>
                            <div>
                                <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('filePath')}</label>
                                <div className="flex flex-col sm:flex-row gap-2">
                                    <input 
                                        className="w-full sm:flex-1 min-w-0 bg-black/40 border border-gray-600 rounded p-3 text-white font-mono" 
                                        value={pathInput} 
                                        onChange={e => setPathInput(e.target.value)} 
                                        placeholder={t('egFolderFile')}
                                    />
                                    {pathInput !== ghConfig.path && (
                                        <button
                                            type="button"
                                            onClick={() => handleVerifyAndConnectPath(pathInput)}
                                            className="w-full sm:w-auto px-4 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded font-bold text-xs transition uppercase flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                                            title={t('verifyConnectTooltip')}
                                        >
                                            <Link size={14} />
                                            {language === 'en' ? "Verify & Connect" : "አረጋግጥና አገናኝ"}
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div>
                                <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('patToken')}</label>
                                <input type="password" className="w-full bg-black/40 border border-gray-600 rounded p-3 text-white" value={ghConfig.token} onChange={e => setGhConfig({...ghConfig, token: e.target.value})} placeholder="ghp_..." />
                                <div className="mt-3 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="text-xs text-gray-400 uppercase font-bold block">
                                            {t('tokenExpiryDateLabel')}
                                        </label>
                                        {tokenExpirySavedFlash && (
                                            <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1 shrink-0">
                                                <CheckCircle size={12} />
                                                {t('tokenExpirySaved')}
                                            </span>
                                        )}
                                    </div>

                                    {(() => {
                                        const hasHeader = Boolean(headerTokenExpiry);
                                        const headerDatePart = headerTokenExpiry ? headerTokenExpiry.slice(0, 10) : '';
                                        const headerDaysLeft = headerTokenExpiry ? getDaysUntilExpiry(headerTokenExpiry) : null;
                                        const manualDaysLeft = tokenExpiryDate ? getDaysUntilExpiry(tokenExpiryDate) : null;
                                        const activeUiMode: 'auto' | 'date' | 'none' = hasHeader
                                            ? 'auto'
                                            : (tokenExpiryMode === 'none' && tokenExpiryExplicitMode === 'none' ? 'none' : 'date');
                                        const ethPickerValue =
                                            gregorianToEthiopianDateString(tokenExpiryDate) || getCurrentEthiopianDate();

                                        const activeSourceText = hasHeader
                                            ? t('tokenExpirySourceGitHub')
                                            : tokenExpiryExplicitMode === 'none'
                                                ? t('tokenExpirySourceNone')
                                                : tokenExpiryDate
                                                    ? t('tokenExpirySourceManual')
                                                    : t('tokenExpirySourceUnknown');

                                        return (
                                            <>
                                                <div className="flex flex-wrap gap-2">
                                                    {hasHeader && (
                                                        <button
                                                            type="button"
                                                            disabled
                                                            className="min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold border transition bg-emerald-600/25 border-emerald-500/60 text-emerald-200 cursor-default"
                                                        >
                                                            {t('tokenExpiryModeAuto')}
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setTokenExpiryModeState('date');
                                                            setTokenExpiryExplicitMode('date');
                                                            persistTokenExpiryMode('date');
                                                            if (tokenExpiryDate) {
                                                                setManualTokenExpiry(tokenExpiryDate);
                                                            }
                                                            flashTokenExpirySaved();
                                                        }}
                                                        className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                                                            activeUiMode === 'date'
                                                                ? 'bg-purple-600/30 border-purple-400 text-purple-100'
                                                                : 'bg-black/30 border-gray-600 text-gray-300 hover:border-gray-400'
                                                        }`}
                                                    >
                                                        {t('tokenExpiryModeManual')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setTokenExpiryModeState('none');
                                                            setTokenExpiryExplicitMode('none');
                                                            setTokenExpiryDate('');
                                                            persistTokenExpiryMode('none');
                                                            flashTokenExpirySaved();
                                                        }}
                                                        className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                                                            activeUiMode === 'none'
                                                                ? 'bg-slate-600/50 border-slate-300 text-white'
                                                                : 'bg-black/30 border-gray-600 text-gray-300 hover:border-gray-400'
                                                        }`}
                                                    >
                                                        {t('tokenExpiryModeNone')}
                                                    </button>
                                                </div>

                                                {hasHeader && (
                                                    <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-lg p-3 text-xs text-emerald-100 space-y-1">
                                                        <div className="font-semibold">{t('tokenExpiryReadFromGitHub')}</div>
                                                        <div className="font-mono text-sm">
                                                            {headerDatePart}
                                                            {headerDaysLeft !== null && (
                                                                <span className={`ml-2 font-sans text-xs font-bold ${
                                                                    headerDaysLeft < 0
                                                                        ? 'text-red-400'
                                                                        : headerDaysLeft <= 14
                                                                            ? 'text-amber-300'
                                                                            : 'text-emerald-300'
                                                                }`}>
                                                                    ({headerDaysLeft < 0
                                                                        ? t('statusTokenExpired')
                                                                        : `${headerDaysLeft} ${t('tokenExpiryDaysLeftSuffix')}`})
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}

                                                {!hasHeader && tokenExpiryMode === 'date' && (
                                                    <div className="space-y-2 bg-black/25 border border-gray-700/80 rounded-lg p-3">
                                                        <EthiopianDatePicker
                                                            value={ethPickerValue}
                                                            onChange={(ethVal) => {
                                                                const gregVal = ethiopianToGregorianDateString(ethVal);
                                                                if (!gregVal) return;
                                                                setTokenExpiryDate(gregVal);
                                                                setTokenExpiryModeState('date');
                                                                setTokenExpiryExplicitMode('date');
                                                                setManualTokenExpiry(gregVal);
                                                                flashTokenExpirySaved();
                                                            }}
                                                            className="w-full"
                                                        />
                                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-300 pt-1">
                                                            <span>
                                                                {t('tokenExpiryGregorianLabel')}:{' '}
                                                                <span className="font-mono text-white">
                                                                    {tokenExpiryDate || '—'}
                                                                </span>
                                                            </span>
                                                            {tokenExpiryDate && manualDaysLeft !== null && (
                                                                <span className={`font-bold ${
                                                                    manualDaysLeft < 0
                                                                        ? 'text-red-400'
                                                                        : manualDaysLeft <= 14
                                                                            ? 'text-amber-400'
                                                                            : 'text-emerald-400'
                                                                }`}>
                                                                    {manualDaysLeft < 0
                                                                        ? t('statusTokenExpired')
                                                                        : `${manualDaysLeft} ${t('tokenExpiryDaysLeftSuffix')}`}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}

                                                <div className="text-[11px] text-gray-400">
                                                    {t('tokenExpirySourceLabel')}:{' '}
                                                    <span className="text-gray-200 font-semibold">{activeSourceText}</span>
                                                </div>
                                            </>
                                        );
                                    })()}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-4 mb-6 relative z-10">
                            <label className="flex items-center gap-2 cursor-pointer bg-black/30 p-2 rounded border border-gray-700">
                                <input type="checkbox" className="w-5 h-5 rounded accent-purple-500" checked={ghConfig.enabled} onChange={e => setGhConfig({...ghConfig, enabled: e.target.checked})} />
                                <span className="text-white font-bold text-sm">{t('syncEnabled')}</span>
                            </label>
                        </div>
                        <div className="flex flex-col sm:flex-row flex-wrap gap-2 sm:gap-4 relative z-10 w-full">
                            <button onClick={saveGhConfig} className="bg-slate-800 hover:bg-slate-700 border border-gray-600 text-white font-bold py-2 px-4 md:py-3 md:px-6 rounded-lg transition shadow-lg text-xs md:text-sm">{t('save')}</button>
                            <button onClick={() => openDangerAuthModal('backupNow')} disabled={ghLoading || !ghConfig.enabled || isReadOnlyView} className="bg-purple-600 hover:bg-purple-500 text-white font-bold py-2 px-4 md:py-3 md:px-6 rounded-lg transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 text-xs md:text-sm">
                                {ghLoading ? <RefreshCw className="animate-spin" size={16}/> : <Upload size={16}/>}
                                {t('backup')} {t('nowLabel')}
                            </button>
                            <button onClick={() => openDangerAuthModal('restoreNow')} disabled={ghLoading || !ghConfig.enabled || isReadOnlyView} className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-4 md:py-3 md:px-6 rounded-lg transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 text-xs md:text-sm">
                                {ghLoading ? <RefreshCw className="animate-spin" size={16}/> : <Download size={16}/>}
                                {t('restore')} {t('nowLabel')}
                            </button>
                            {preRestoreCopy && (
                                <button onClick={() => openDangerAuthModal('undoRestore')} disabled={ghLoading || isReadOnlyView} className="bg-amber-700 hover:bg-amber-600 text-white font-bold py-2 px-4 md:py-3 md:px-5 rounded-lg transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 text-xs md:text-sm">
                                    <RefreshCw size={14}/>
                                    {t('undoLastRestoreBtn')}
                                </button>
                            )}
                        </div>
                        {isReadOnlyView && (
                            <p className="mt-2 text-xs text-amber-400/90 relative z-10">
                                {t('backupRestoreReadOnlyNote')}
                            </p>
                        )}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        <div className="bg-military-800 p-8 rounded-2xl border-l-8 border-green-500 shadow-2xl flex flex-col hover:bg-military-700 transition group">
                            <div className="flex items-center gap-4 mb-4">
                                <div className="h-14 w-14 bg-green-900/50 rounded-full flex items-center justify-center text-green-400 group-hover:scale-110 transition"><Upload size={28}/></div>
                                <div>
                                     <h4 className="text-2xl font-bold text-white">{t('systemBackup')}</h4>
                                     <p className="text-xs text-green-400 font-bold uppercase tracking-wider">{t('safeZone')}</p>
                                </div>
                            </div>
                            <p className="text-gray-400 text-sm mb-8 flex-1 leading-relaxed">{t('backupDesc')}</p>
                            <button onClick={handleBackup} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2.5 md:py-4 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm">
                                <Upload size={18}/> {t('downloadBackup')}
                            </button>
                        </div>

                        <div className="bg-military-800 p-8 rounded-2xl border-l-8 border-blue-500 shadow-2xl flex flex-col hover:bg-military-700 transition group">
                            <div className="flex items-center gap-4 mb-4">
                                <div className="h-14 w-14 bg-blue-900/50 rounded-full flex items-center justify-center text-blue-400 group-hover:scale-110 transition"><Download size={28}/></div>
                                <div>
                                     <h4 className="text-2xl font-bold text-white">{t('restoreData')}</h4>
                                     <p className="text-xs text-blue-400 font-bold uppercase tracking-wider">{t('overwriteMode')}</p>
                                </div>
                            </div>
                            <p className="text-gray-400 text-sm mb-8 flex-1 leading-relaxed">{t('restoreDesc')}</p>
                            <label className="w-full block bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 md:py-4 rounded-lg text-center cursor-pointer transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm">
                                <Download size={18}/> {t('selectBackup')}
                                <input type="file" accept=".json" className="hidden" onChange={handleRestoreChange} />
                            </label>
                        </div>
                    </div>
                </div>
            )}

            {/* SECTION 2: System Access and AI Configuration */}
            {activeSection === 'access_ai' && (
                <div className="space-y-8 animate-in fade-in duration-300">
                    <div className="bg-slate-900 border border-military-600 p-3 lg:p-8 rounded-2xl shadow-2xl space-y-8 relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none"><KeyRound size={150}/></div>
                        
                        <h4 className="text-2xl font-bold text-gold-500 border-b border-military-700 pb-3 flex items-center gap-3 relative z-10">
                            <Settings size={28}/> {t('systemAccessAndAiConfig')}
                        </h4>
                        
                        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-8 relative z-10">
                            {/* Username & Password */}
                            <div className="space-y-4 bg-black/20 p-4 lg:p-6 rounded-xl border border-military-700">
                                <h5 className="text-lg font-bold text-white flex items-center gap-2"><Lock size={18} className="text-gold-500"/> {t('changeAdminCredentials')}</h5>
                                <p className="text-xs text-gray-400">{t('updateAccessParams')}</p>
                                
                                <div className="space-y-3">
                                    <div>
                                        <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('username')}</label>
                                        <input 
                                            className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white font-mono focus:border-gold-500 outline-none transition" 
                                            value={adminUsername} 
                                            onChange={e => setAdminUsername(e.target.value)} 
                                            placeholder={t('username')}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('newPasswordLabel')}</label>
                                        <input 
                                            type="password" 
                                            className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white font-mono focus:border-gold-500 outline-none transition" 
                                            value={adminPassword} 
                                            onChange={e => setAdminPassword(e.target.value)} 
                                            placeholder={t('leaveEmptyKeepCurrent')}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('confirmNewPasswordLabel')}</label>
                                        <input 
                                            type="password" 
                                            className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white font-mono focus:border-gold-500 outline-none transition" 
                                            value={adminPasswordConfirm} 
                                            onChange={e => setAdminPasswordConfirm(e.target.value)} 
                                            placeholder={t('confirmNewPasswordLabel')}
                                        />
                                    </div>
                                    <div className="border-t border-slate-800 pt-3 mt-3">
                                        <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('securityRecoveryQuestion')}</label>
                                        <input 
                                            className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white focus:border-gold-500 outline-none transition text-sm" 
                                            value={securityQuestion} 
                                            onChange={e => setSecurityQuestion(e.target.value)} 
                                            placeholder={t('recoveryQuestionPlaceholder')}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('recoveryAnswer')}</label>
                                        <input 
                                            type="password" 
                                            className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white focus:border-gold-500 outline-none transition text-sm font-mono" 
                                            value={securityAnswer} 
                                            onChange={e => setSecurityAnswer(e.target.value)} 
                                            placeholder={t('updateRecoveryAnswerPlaceholder')}
                                        />
                                    </div>
                                </div>
                                
                                <button 
                                    onClick={handleUpdateCredentials}
                                    className="w-full bg-gold-500 hover:bg-gold-600 text-black font-bold py-2.5 md:py-3 px-4 md:px-6 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm"
                                >
                                    <Save size={14}/> {t('updateAccessCredentials')}
                                </button>
                            </div>

                            {/* Gemini API Key */}
                            <div className="space-y-4 bg-black/20 p-4 lg:p-6 rounded-xl border border-military-700 flex flex-col justify-between">
                                <div>
                                    <h5 className="text-lg font-bold text-white flex items-center gap-2"><Cpu size={18} className="text-purple-500"/> {t('geminiAiEngineApiKey')}</h5>
                                    <p className="text-xs text-gray-400">{t('geminiApiKeyDesc')}</p>
                                    
                                    <div className="mt-4 space-y-3">
                                        <div>
                                            <label className="text-xs text-gray-400 uppercase font-bold block mb-1">{t('geminiApiKeyLabel')}</label>
                                            <div className="relative">
                                                <input 
                                                    type={showGeminiKey ? "text" : "password"} 
                                                    className="w-full bg-slate-950 border border-gray-600 rounded p-3 pr-12 text-white font-mono focus:border-purple-500 outline-none transition" 
                                                    value={geminiApiKey} 
                                                    onChange={e => setGeminiApiKey(e.target.value)} 
                                                    placeholder={t('geminiApiKeyPlaceholder')}
                                                />
                                                <button 
                                                    onClick={() => setShowGeminiKey(!showGeminiKey)}
                                                    className="absolute right-3 top-3 text-gray-400 hover:text-white transition"
                                                >
                                                    {showGeminiKey ? <EyeOff size={18}/> : <Eye size={18}/>}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="space-y-3 mt-4">
                                    {geminiTestResult && (
                                        <div className={`p-3 rounded border text-xs font-mono flex items-center gap-2 ${geminiTestResult.success ? 'bg-green-950/40 border-green-700/50 text-green-400' : 'bg-red-950/40 border-red-700/50 text-red-400'}`}>
                                            {geminiTestResult.success ? <CheckCircle size={14}/> : <AlertTriangle size={14}/>}
                                            <span className="flex-1">{geminiTestResult.msg}</span>
                                        </div>
                                    )}
                                    
                                    <div className="flex flex-col sm:flex-row gap-3">
                                        <button 
                                            onClick={handleSaveGeminiKey}
                                            className="w-full sm:flex-1 min-w-0 bg-purple-600 hover:bg-purple-500 text-white font-bold py-2.5 md:py-3 px-4 md:px-6 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm text-center"
                                        >
                                            <Save size={14}/> {t('saveApiKey')}
                                        </button>
                                        <button 
                                            onClick={handleTestGemini}
                                            disabled={testingGemini}
                                            className="w-full sm:flex-1 min-w-0 bg-slate-800 hover:bg-slate-700 border border-gray-600 text-purple-300 font-bold py-2.5 md:py-3 px-3 md:px-4 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm disabled:opacity-50 text-center"
                                            title={t('sendTestMessageTooltip')}
                                        >
                                            {testingGemini ? <RefreshCw className="animate-spin" size={14}/> : <Cpu size={14}/>}
                                            {t('testCore')}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Secret Key Sharing */}
                            <div className="space-y-4 bg-black/20 p-4 lg:p-6 rounded-xl border border-military-700 flex flex-col justify-between">
                                <div>
                                    <div className="flex gap-2 mb-3">
                                        <button
                                            type="button"
                                            onClick={() => handleSwitchKeyMode('secret')}
                                            className={`flex-1 px-4 py-2 rounded-lg font-bold uppercase text-xs tracking-wider transition-all duration-200 cursor-pointer ${
                                                keyMode === 'secret'
                                                    ? 'bg-amber-600 text-black shadow-md'
                                                    : 'bg-slate-800/80 text-gray-400 hover:text-white hover:bg-slate-700'
                                            }`}
                                        >
                                            {t('secretKeyModeLabel')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleSwitchKeyMode('api')}
                                            className={`flex-1 px-4 py-2 rounded-lg font-bold uppercase text-xs tracking-wider transition-all duration-200 cursor-pointer ${
                                                keyMode === 'api'
                                                    ? 'bg-amber-600 text-black shadow-md'
                                                    : 'bg-slate-800/80 text-gray-400 hover:text-white hover:bg-slate-700'
                                            }`}
                                        >
                                            {t('apiKeyModeLabel')}
                                        </button>
                                    </div>
                                    <h5 className="text-lg font-bold text-white flex items-center gap-2"><KeyRound size={18} className="text-amber-500"/> {language === 'en' ? 'Secret Key Sharing' : 'የሚስጥር ቁልፍ ማጋራት'}</h5>
                                    <p className="text-xs text-gray-400">
                                        {language === 'en' 
                                            ? 'Generate a unique secret key to share secure, read-only dashboard views of your logistics records.' 
                                            : 'የሎጅስቲክስ መዛግብትዎን ደህንነቱ የተጠበቀ የንባብ-ብቻ እይታ ለማጋራት ልዩ የምስጢር ቁልፍ ያመንጩ።'}
                                    </p>
                                    
                                    <div className="mt-4 space-y-3">
                                        <div>
                                            <label className="text-xs text-gray-400 uppercase font-bold block mb-1">
                                                {keyMode === 'api' ? t('activeApiKeyLabel') : (language === 'en' ? 'Active Secret Key' : 'ንቁ የሚስጥር ቁልፍ')}
                                            </label>
                                            {keyMode === 'api' ? (
                                                <input 
                                                    type="text" 
                                                    readOnly
                                                    className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white font-mono outline-none cursor-default select-all" 
                                                    value={apiKey} 
                                                    placeholder={t('apiKeyPlaceholder')}
                                                />
                                            ) : (
                                                <input 
                                                    type="text" 
                                                    className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white font-mono focus:border-amber-500 outline-none transition" 
                                                    value={secretKey} 
                                                    onChange={e => {
                                                        const val = e.target.value;
                                                        setSecretKey(val);
                                                        localStorage.setItem('arms_pending_secret_key', val);
                                                    }} 
                                                    placeholder={language === 'en' ? 'e.g. ARMS-ABCD-1234' : 'ለምሳሌ ARMS-ABCD-1234'}
                                                />
                                            )}
                                        </div>

                                        <div className="pt-2 border-t border-military-700/50">
                                            <label className="text-xs text-gray-400 uppercase font-bold block mb-1">
                                                {keyMode === 'api' ? t('sharedApiKeyLabel') : (language === 'en' ? 'Shared Secret Key' : 'የተጋራ የሚስጥር ቁልፍ')}
                                            </label>
                                            <div className="flex gap-2">
                                                <input 
                                                    type="text" 
                                                    readOnly
                                                    className="flex-1 min-w-0 truncate bg-slate-900 border border-gray-700 rounded p-3 text-amber-400 font-mono outline-none cursor-default select-all text-xs" 
                                                    value={keyMode === 'api' ? getSavedOwnApiKey() : getSavedOwnSecretKey()} 
                                                    placeholder={language === 'en' ? 'No key saved in dataset' : 'በዳታቤዙ ውስጥ የተቀመጠ ቁልፍ የለም'}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const keyToCopy = keyMode === 'api' ? getSavedOwnApiKey() : getSavedOwnSecretKey();
                                                        if (keyToCopy) {
                                                            navigator.clipboard.writeText(keyToCopy);
                                                            setMsg(keyMode === 'api' ? t('copyApiKeyMsg') : (language === 'en' ? "Secret Key copied to clipboard!" : "የሚስጥር ቁልፍ ወደ ቅንጥብ ሰሌዳ ተገልብጧል!"));
                                                            setError(false);
                                                            setTimeout(() => setMsg(''), 3000);
                                                        } else {
                                                            setMsg(keyMode === 'api' ? t('noApiKeyToCopyMsg') : (language === 'en' ? "No Secret Key to copy." : "የሚቀዳ የሚስጥር ቁልፍ የለም።"));
                                                            setError(true);
                                                            setTimeout(() => setMsg(''), 3000);
                                                        }
                                                    }}
                                                    className="shrink-0 bg-slate-800 hover:bg-slate-700 border border-gray-600 text-gray-300 hover:text-white font-bold px-3 rounded transition flex items-center justify-center cursor-pointer"
                                                    title={language === 'en' ? 'Copy Key' : 'ቁልፍ ቅዳ'}
                                                >
                                                    <Copy size={16} />
                                                </button>
                                            </div>
                                            <p className="text-[10px] text-gray-500 mt-1">
                                                {language === 'en' 
                                                    ? 'This is the permanent key saved inside the GitHub JSON file for this dataset. Share this key with other trusted users.' 
                                                    : 'ይህ በዚህ መረጃ ፋይል ውስጥ በGitHub ላይ የተቀመጠው ቋሚ ቁልፍ ነው። ይህንን ቁልፍ ለሌሎች ታማኝ ተጠቃሚዎች ያጋሩ።'}
                                            </p>
                                            {keyMode === 'api' && accessKeyExpiry && (
                                                <p className={`text-[11px] mt-1.5 font-semibold break-words ${
                                                    accessKeyExpiry.hasHeaderExpiry && accessKeyExpiry.daysLeft !== null && accessKeyExpiry.daysLeft < 0
                                                        ? 'text-red-400'
                                                        : accessKeyExpiry.hasHeaderExpiry && accessKeyExpiry.daysLeft !== null && accessKeyExpiry.daysLeft <= 14
                                                            ? 'text-amber-400'
                                                            : 'text-emerald-400/90'
                                                }`}>
                                                    {accessKeyExpiry.hasHeaderExpiry && accessKeyExpiry.date
                                                        ? `${t('accessKeyTokenExpiresPrefix')}: ${accessKeyExpiry.date} (${
                                                            accessKeyExpiry.daysLeft !== null && accessKeyExpiry.daysLeft < 0
                                                                ? t('statusTokenExpired')
                                                                : `${accessKeyExpiry.daysLeft ?? 0} ${t('tokenExpiryDaysLeftSuffix')}`
                                                          })`
                                                        : t('accessKeyTokenNoExpiry')}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="space-y-4 mt-4">
                                    {keyMode === 'api' && (
                                        <div className="space-y-2.5 pt-2 border-t border-military-700/50">
                                            <div>
                                                <label className="text-xs text-gray-400 uppercase font-bold block mb-1">
                                                    {language === 'en' ? 'Viewer token (read-only)' : 'የአንባቢ ቶክን (ንባብ ብቻ)'}
                                                </label>
                                                <input
                                                    type="password"
                                                    autoComplete="off"
                                                    spellCheck={false}
                                                    className="w-full bg-slate-950 border border-gray-600 rounded p-3 text-white font-mono text-xs focus:border-amber-500 outline-none transition"
                                                    value={viewerToken}
                                                    onChange={e => {
                                                        const val = e.target.value;
                                                        setViewerToken(val);
                                                        if (viewerTokenScopeWarning) setViewerTokenScopeWarning('');
                                                        const trimmed = val.trim();
                                                        if (!trimmed) {
                                                            localStorage.removeItem(VIEWER_TOKEN_DEVICE_KEY);
                                                        } else if (trimmed !== ghConfig.token.trim()) {
                                                            localStorage.setItem(VIEWER_TOKEN_DEVICE_KEY, trimmed);
                                                        }
                                                    }}
                                                    placeholder="github_pat_..."
                                                />
                                                <div className="flex items-center justify-between gap-2 mt-1">
                                                    <span className="text-[10px] text-emerald-400/90">
                                                        {language === 'en' ? 'Saved on this device' : 'በዚህ መሣሪያ ላይ ተቀምጧል'}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            localStorage.removeItem(VIEWER_TOKEN_DEVICE_KEY);
                                                            setViewerToken('');
                                                            setViewerTokenScopeWarning('');
                                                        }}
                                                        className="text-[10px] font-bold text-gray-400 hover:text-red-400 underline transition cursor-pointer shrink-0"
                                                    >
                                                        {language === 'en' ? 'Forget token' : 'ቶክኑን እርሳ'}
                                                    </button>
                                                </div>
                                                <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">
                                                    {language === 'en'
                                                        ? 'Use a fine-grained GitHub token with Contents: Read-only for this one repository. Anyone holding this key can read all files in the repo.'
                                                        : 'ለዚህ አንድ ሪፖዚቶሪ ብቻ Contents: Read-only ፈቃድ ያለው fine-grained የGitHub ቶክን ይጠቀሙ። ይህንን ቁልፍ የያዘ ማንኛውም ሰው በሪፖው ውስጥ ያሉትን ሁሉንም ፋይሎች ማንበብ ይችላል።'}
                                                </p>
                                                {viewerTokenScopeWarning && (
                                                    <p className="text-[11px] text-red-400 font-semibold mt-1 leading-snug">
                                                        {viewerTokenScopeWarning}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="space-y-1">
                                                <label className="flex items-start gap-2 text-xs text-gray-300 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={includeGeminiInKey}
                                                        onChange={e => setIncludeGeminiInKey(e.target.checked)}
                                                        className="mt-0.5 w-4 h-4 accent-amber-500 shrink-0"
                                                    />
                                                    <span>
                                                        {language === 'en'
                                                            ? 'Include my Gemini key in this key'
                                                            : 'የGemini ቁልፌን በዚህ ቁልፍ ውስጥ አካት'}
                                                    </span>
                                                </label>
                                                {includeGeminiInKey && (
                                                    <p className="text-[10px] text-amber-400 pl-6 leading-snug">
                                                        {language === 'en'
                                                            ? 'Warning: Viewers using this key will consume your Gemini API quota.'
                                                            : 'ማስጠንቀቂያ፦ ይህንን ቁልፍ የሚጠቀሙ አንባቢዎች የእርስዎን የGemini ኮታ ይጠቀማሉ።'}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                    <div className="flex flex-col sm:flex-row gap-3">
                                        <button 
                                            onClick={handleGenerateSecretKey}
                                            disabled={keyMode === 'api' && !isGhConfiguredForApiKey}
                                            className="w-full sm:flex-1 min-w-0 bg-slate-800 hover:bg-slate-700 border border-gray-600 text-amber-300 font-bold py-2.5 md:py-3 px-4 md:px-6 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm text-center disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            <RefreshCw size={14}/> {language === 'en' ? 'Generate' : 'አመንጭ'}
                                        </button>
                                        <button 
                                            onClick={handleSaveSecretKey}
                                            className="w-full sm:flex-1 min-w-0 bg-amber-600 hover:bg-amber-500 text-black font-bold py-2.5 md:py-3 px-4 md:px-6 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm text-center"
                                        >
                                            <Save size={14}/> {language === 'en' ? 'Save Key' : 'ቁልፉን አስቀምጥ'}
                                        </button>
                                        {keyMode === 'api' && (
                                            <button
                                                type="button"
                                                onClick={() => setShowQrModal(true)}
                                                className="w-full sm:flex-1 min-w-0 bg-slate-800 hover:bg-slate-700 border border-amber-500/60 text-amber-300 font-bold py-2.5 md:py-3 px-4 md:px-6 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs md:text-sm text-center cursor-pointer"
                                            >
                                                <QrCode size={14}/> {language === 'en' ? 'Show QR code' : 'QR ኮድ አሳይ'}
                                            </button>
                                        )}
                                    </div>

                                    {!isReadOnlyView && (
                                        keyHistory.length > 0 ||
                                        Boolean((localStorage.getItem('arms_api_key_id') || '').trim()) ||
                                        Boolean((localStorage.getItem('arms_access_key_full') || '').trim()) ||
                                        isAccessKey(apiKey.trim())
                                    ) && (
                                        <div className="pt-2 border-t border-military-700/50 space-y-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 border border-gray-700/80 rounded-lg p-3">
                                                <div className="space-y-0.5 min-w-0">
                                                    <div className="text-xs font-bold text-gray-200 flex items-center gap-2 flex-wrap">
                                                        <span>
                                                            {language === 'en' ? 'View-only access' : 'የማየት-ብቻ መዳረሻ'}
                                                        </span>
                                                        <span
                                                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                                                viewControlStatus === 'on'
                                                                    ? 'bg-emerald-900/60 text-emerald-300 border-emerald-500/40'
                                                                    : viewControlStatus === 'off'
                                                                        ? 'bg-red-900/60 text-red-300 border-red-500/40'
                                                                        : viewControlStatus === 'loading'
                                                                            ? 'bg-slate-800 text-gray-300 border-gray-600/50'
                                                                            : 'bg-amber-900/50 text-amber-300 border-amber-500/40'
                                                            }`}
                                                        >
                                                            {viewControlStatus === 'on'
                                                                ? (language === 'en' ? 'ON' : 'ክፍት (ON)')
                                                                : viewControlStatus === 'off'
                                                                    ? (language === 'en' ? 'OFF' : 'ዝግ (OFF)')
                                                                    : viewControlStatus === 'loading'
                                                                        ? (language === 'en' ? 'Loading...' : 'በመጫን ላይ...')
                                                                        : (language === 'en' ? 'Unknown' : 'ያልታወቀ')}
                                                        </span>
                                                    </div>
                                                    {viewControlStatus === 'unknown' && (
                                                        <p className="text-[10px] text-amber-300/90 leading-snug">
                                                            {language === 'en'
                                                                ? 'Could not load current state from GitHub.'
                                                                : 'የአሁኑን ሁኔታ ከGitHub ማንበብ አልተቻለም።'}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    {viewControlStatus === 'unknown' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => void loadControlState()}
                                                            disabled={viewControlBusy}
                                                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-600 text-gray-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                                        >
                                                            <RefreshCw size={12} />
                                                            {language === 'en' ? 'Retry' : 'እንደገና ሞክር'}
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        disabled={viewControlBusy || !isGhConfiguredForApiKey}
                                                        onClick={() => void handleToggleViewEnabled(true)}
                                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                                            viewControlStatus === 'on'
                                                                ? 'bg-emerald-600 text-black border-emerald-400'
                                                                : 'bg-slate-900 text-gray-300 border-gray-600 hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        {language === 'en' ? 'ON' : 'ክፍት'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={viewControlBusy || !isGhConfiguredForApiKey}
                                                        onClick={() => void handleToggleViewEnabled(false)}
                                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                                            viewControlStatus === 'off'
                                                                ? 'bg-red-600 text-white border-red-400'
                                                                : 'bg-slate-900 text-gray-300 border-gray-600 hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        {language === 'en' ? 'OFF' : 'ዝግ'}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {keyHistory.length > 0 && (
                                        <div className="pt-2 border-t border-military-700/50 space-y-2">
                                            <button
                                                type="button"
                                                onClick={() => setShowKeyHistory(prev => !prev)}
                                                className="w-full flex items-center justify-between gap-2 text-left text-xs font-bold uppercase text-gray-300 hover:text-white py-1 cursor-pointer"
                                            >
                                                <span>
                                                    {language === 'en' ? `Key history (${keyHistory.length})` : `የቁልፍ ታሪክ (${keyHistory.length})`}
                                                </span>
                                                {showKeyHistory ? <ChevronUp size={14} className="shrink-0" /> : <ChevronDown size={14} className="shrink-0" />}
                                            </button>
                                            {showKeyHistory && (
                                                <div className="space-y-2">
                                                    <p className="text-[10px] text-gray-500 leading-snug">
                                                        {language === 'en'
                                                            ? 'Abandoning or deleting a key stops it in the app, but the token inside it still works on GitHub until you delete that token there.'
                                                            : 'ቁልፍን መተው ወይም መሰረዝ በመተግበሪያው ውስጥ ያቆመዋል፣ ነገር ግን ውስጥ ያለው ቶክን በGitHub ላይ እስክትሰርዘው ድረስ መስራቱን ይቀጥላል።'}
                                                    </p>
                                                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                                                        {[...keyHistory]
                                                            .sort((a, b) => {
                                                                const dateCmp = (b.createdAt || '').localeCompare(a.createdAt || '');
                                                                if (dateCmp !== 0) return dateCmp;
                                                                if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
                                                                return 0;
                                                            })
                                                            .map(entry => {
                                                                const isDeleted = entry.status === 'deleted' || Boolean(deletedKidMap[entry.kid]);
                                                                const isActive = !isDeleted && entry.status === 'active';
                                                                const storedFull = getStoredFullKeyForKid(entry.kid);
                                                                return (
                                                                    <div
                                                                        key={entry.kid}
                                                                        className="bg-slate-950/70 border border-gray-700/80 rounded-lg p-2 text-[11px] space-y-1"
                                                                    >
                                                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                                                            <span
                                                                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                                                    isDeleted
                                                                                        ? 'bg-red-900/60 text-red-300 border border-red-500/40'
                                                                                        : isActive
                                                                                            ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-500/40'
                                                                                            : 'bg-gray-800 text-gray-400 border border-gray-600/50'
                                                                                }`}
                                                                            >
                                                                                {isDeleted
                                                                                    ? (language === 'en' ? 'Deleted' : 'የተሰረዘ')
                                                                                    : isActive
                                                                                        ? (language === 'en' ? 'active' : 'ንቁ')
                                                                                        : (language === 'en' ? 'abandoned' : 'የተተወ')}
                                                                            </span>
                                                                            <span className="font-mono text-amber-300/90 text-[10px]">
                                                                                {entry.tokenHint ? `••••${entry.tokenHint}` : '—'}
                                                                            </span>
                                                                        </div>
                                                                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-gray-400 font-mono">
                                                                            <span>
                                                                                {language === 'en' ? 'Created' : 'የተፈጠረ'}: {formatShortDate(entry.createdAt)}
                                                                            </span>
                                                                            {!isActive && entry.abandonedAt && (
                                                                                <span>
                                                                                    {language === 'en' ? 'Abandoned' : 'የተተወ'}: {formatShortDate(entry.abandonedAt)}
                                                                                </span>
                                                                            )}
                                                                            {isDeleted && entry.deletedAt && (
                                                                                <span>
                                                                                    {language === 'en' ? 'Deleted' : 'የተሰረዘ'}: {formatShortDate(entry.deletedAt)}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        {!isDeleted && (
                                                                            <div className="pt-0.5 flex items-center gap-3 flex-wrap">
                                                                                {!isActive && storedFull && (
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => setPendingReactivateEntry(entry)}
                                                                                        className="text-[10px] font-bold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                                                                                    >
                                                                                        {language === 'en' ? 'Make active again' : 'እንደገና ንቁ አድርግ'}
                                                                                    </button>
                                                                                )}
                                                                                {!isReadOnlyView && (
                                                                                    <button
                                                                                        type="button"
                                                                                        disabled={viewControlBusy}
                                                                                        onClick={() => setPendingDeleteEntry(entry)}
                                                                                        className="text-[10px] font-bold text-red-400 hover:text-red-300 underline cursor-pointer flex items-center gap-1 disabled:opacity-50"
                                                                                    >
                                                                                        <Trash2 size={10} />
                                                                                        {language === 'en' ? 'Delete' : 'ሰርዝ'}
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div className="pt-3 border-t border-military-700/50 space-y-2">
                                        <label className="text-xs text-gray-400 uppercase font-bold block">
                                            {t('viewOnlyControlLabel')}
                                        </label>
                                        <input
                                            type="text"
                                            className="w-full bg-slate-950 border border-gray-600 rounded p-2.5 text-white font-mono text-xs focus:border-amber-500 outline-none transition"
                                            value={viewOnlyKey}
                                            onChange={e => setViewOnlyKey(e.target.value)}
                                            placeholder={t('viewOnlyInputPlaceholder')}
                                        />
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <button
                                                type="button"
                                                onClick={handleApplyViewOnly}
                                                className="w-full sm:flex-1 min-w-0 bg-slate-800 hover:bg-slate-700 border border-gray-600 text-amber-300 font-bold py-2 px-3 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs text-center cursor-pointer"
                                            >
                                                <Eye size={14}/> {t('viewOnlyBtn')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleStopViewing}
                                                className="w-full sm:flex-1 min-w-0 bg-slate-800 hover:bg-slate-700 border border-gray-600 text-gray-300 hover:text-white font-bold py-2 px-3 rounded-lg transition shadow-lg flex items-center justify-center gap-2 text-xs text-center cursor-pointer"
                                            >
                                                <X size={14}/> {t('stopViewingBtn')}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* SECTION 3: System Fresh Start and Danger Zone */}
            {activeSection === 'fresh_danger' && (
                <div className="space-y-8 animate-in fade-in duration-300">
                    {/* FRESH START CARD */}
                    <div className="bg-slate-900 border border-red-500/30 p-8 rounded-2xl shadow-2xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none"><Database size={150}/></div>
                        <div className="flex items-center gap-4 mb-6 relative z-10">
                            <div className="h-14 w-14 bg-red-900/40 rounded-full flex items-center justify-center text-red-400"><Eraser size={28}/></div>
                            <div>
                                 <h4 className="text-2xl font-bold text-white">{language === 'en' ? "System Fresh Start" : "ስርዓቱን አዲስ ጅምር ማድረግ"}</h4>
                                 <p className="text-xs text-red-400 font-bold uppercase tracking-wider">{language === 'en' ? "Start fresh with a brand new, empty database file" : "ባዶ በሆነ አዲስ የዳታቤዝ ፋይል በአሳሹ ላይ እንደገና ይጀምሩ"}</p>
                            </div>
                        </div>

                        <p className="text-gray-300 text-sm mb-6 leading-relaxed">
                            {language === 'en' 
                              ? "This option clears all currently displayed data details (manpower, finance, store, etc.) from this website so you can start completely fresh. This will automatically generate a new sequential file path on GitHub. Nothing will be deleted or removed from your GitHub repository; previous file paths (like arms001.json) will remain safe on cloud, and you can access them anytime with proper credentials by manually editing the file path input above." 
                              : "ይህ አማራጭ በአሳሽዎ ላይ ያለውን የአሁኑን መረጃ ያጸዳል፣ በዚህም በአዲስ ፋይል መጀመር ይችላሉ። ይህ በራስ-ሰር አዲስ ተከታታይ የፋይል መንገድን በ GitHub ላይ ያመነጫል። ከ GitHub ማከማቻዎ ምንም አይነት ነገር አይጠፋም። ቀደም ሲል የነበሩ የፋይል መንገዶች (እንደ arms001.json) ደህንነታቸው በክላውድ ላይ ይጠበቃል።"}
                        </p>

                        <button
                            onClick={handleFreshStart}
                            className="bg-red-950/40 hover:bg-red-900/40 text-red-400 border border-red-500/30 font-bold py-2 md:py-3 px-4 md:px-6 rounded-lg transition shadow-lg flex items-center gap-2 cursor-pointer uppercase text-[10px] md:text-xs"
                        >
                            <Trash2 size={14} />
                            {language === 'en' ? "PERFORM FRESH START" : "አዲስ ጅምር አድርግ"}
                        </button>
                    </div>

                    <div className="bg-slate-950 border-2 border-red-600 rounded-2xl p-8 relative overflow-hidden">
                        <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_10px,rgba(220,38,38,0.05)_10px,rgba(220,38,38,0.05)_20px)]"></div>
                        <div className="relative z-10">
                            <div className="flex items-center gap-4 mb-8">
                                <div className="p-3 bg-red-600 text-white rounded-lg shadow-lg"><Eraser size={32}/></div>
                                <div>
                                    <h3 className="text-3xl font-bold text-red-500">{t('dangerZone')}</h3>
                                    <p className="text-red-300/60 font-mono text-sm uppercase">{t('wipeDesc')}</p>
                                </div>
                            </div>
                            <div className="bg-black/40 rounded-xl p-6 border border-red-900/50 mb-8">
                                <h4 className="text-gray-400 font-bold uppercase text-xs mb-4 flex items-center gap-2"><CheckSquare size={14}/> {t('configureDel')}</h4>
                                <div className="grid grid-cols-2 md:grid-cols-[repeat(auto-fit,minmax(min(90px,100%),1fr))] gap-4 text-center">
                                    {dbKeys.map(({key, label}) => (
                                        <div key={key} className="flex flex-col items-center">
                                            <button 
                                                onClick={() => toggleDeleteSelection(key)}
                                                className={`w-12 h-12 flex items-center justify-center rounded-lg border-2 transition-all mb-2 ${selectedToDelete.includes(key) ? 'bg-red-600 border-red-500 text-white scale-110 shadow-lg' : 'bg-gray-800 border-gray-700 text-gray-500 hover:border-gray-500'}`}
                                            >
                                                {selectedToDelete.includes(key) ? <CheckSquare size={24}/> : <Square size={24}/>}
                                            </button>
                                            <span className="text-[10px] md:text-xs font-bold text-gray-400 leading-tight">{label}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex gap-4 mt-6 justify-center">
                                    <button onClick={() => setSelectedToDelete(dbKeys.map(k=>k.key))} className="text-xs text-red-400 hover:text-white underline">{t('selectAll')}</button>
                                    <button onClick={() => setSelectedToDelete([])} className="text-xs text-gray-500 hover:text-white underline">{t('unselectAll')}</button>
                                </div>
                            </div>
                            <div className="flex flex-col gap-4 w-full">
                                <button 
                                    onClick={() => setShowWipeConfirm(true)}
                                    disabled={selectedToDelete.length === 0}
                                    className="bg-red-600 hover:bg-red-500 disabled:bg-gray-800 disabled:text-gray-600 text-white font-bold py-2.5 md:py-4 px-4 md:px-8 rounded-lg shadow-xl flex items-center justify-center gap-3 transition transform active:scale-95 text-xs md:text-sm w-full"
                                >
                                    <Trash2 size={16} /> {t('confirmDel')} ({selectedToDelete.length})
                                </button>
                                <button 
                                    onClick={() => setShowFactoryResetConfirm(true)}
                                    className="bg-transparent border-2 border-red-800 text-red-800 hover:bg-red-900/20 hover:text-red-500 font-bold py-2.5 md:py-4 px-4 md:px-8 rounded-lg transition flex items-center justify-center gap-3 text-xs md:text-sm w-full"
                                >
                                    <AlertTriangle size={16} /> {t('factoryReset')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog 
                isOpen={showWipeConfirm}
                title={t('confirmDeletion')}
                message={
                    <div>
                        <p className="text-red-300 font-bold mb-2">{t('deleteWarning').replace('X', selectedToDelete.length.toString())}</p>
                        <ul className="list-disc list-inside text-gray-400 text-sm mb-4 bg-black/30 p-2 rounded">
                            {selectedToDelete.map(k => <li key={k}>{dbKeys.find(d => d.key === k)?.label || k}</li>)}
                        </ul>
                        <p className="text-xs text-gray-500 uppercase font-bold border-t border-gray-700 pt-2">{t('irreversibleWarning')}</p>
                    </div>
                }
                onConfirm={() => openDangerAuthModal('wipe')}
                onCancel={() => setShowWipeConfirm(false)}
                isDanger={true}
                confirmText={t('delete')}
            />

            <ConfirmDialog 
                isOpen={showFreshStartConfirm}
                title={language === 'en' ? "System Fresh Start" : "ስርዓቱን አዲስ ጅምር ማድረግ"}
                message={
                    <div>
                        <p className="text-amber-300 font-bold mb-2">
                            {language === 'en' 
                                ? "Are you sure you want to perform a Fresh Start?" 
                                : "እርግጠኛ ነዎት አዲስ ጅምር (Fresh Start) ማድረግ ይፈልጋሉ?"}
                        </p>
                        <p className="text-gray-300 text-sm mb-2">
                            {language === 'en'
                                ? "This will clear all local data from the website so you can start completely fresh with a new file. Nothing will be deleted from your GitHub repository."
                                : "ይህ በአሳሽዎ ላይ ያለውን የአሁኑን መረጃ ያጸዳል፣ በዚህም በአዲስ ፋይል መጀመር ይችላሉ። ከ GitHub ማከማቻዎ ምንም አይነት ነገር አይጠፋም።"}
                        </p>
                    </div>
                }
                onConfirm={() => openDangerAuthModal('freshStart')}
                onCancel={() => setShowFreshStartConfirm(false)}
                isDanger={false}
                confirmText={language === 'en' ? "Fresh Start" : "አዲስ ጅምር"}
                cancelText={language === 'en' ? "Cancel" : "ሰርዝ"}
            />

            <ConfirmDialog 
                isOpen={showFactoryResetConfirm}
                title={language === 'en' ? "Factory Reset" : "ወደ ፋብሪካ ቅንጅት መመለስ"}
                message={
                    <div>
                        <p className="text-red-300 font-bold mb-2">
                            {language === 'en'
                                ? "FACTORY RESET: THIS ACTION CANNOT BE UNDONE."
                                : "የዳታቤዝ መጥረግ፦ ይህ ድርጊት ወደኋላ ሊመለስ አይችልም።"}
                        </p>
                        <p className="text-gray-300 text-sm mb-2">
                            {language === 'en'
                                ? "Are you sure you want to completely wipe the local database and reset all custom settings? This will clear all data locally from this browser."
                                : "የአሁኑን መረጃ በሙሉ እና ብጁ ቅንጅቶችን ለማጥፋት እርግጠኛ ነዎት? ይህ ከአሳሽዎ ላይ ሁሉንም መረጃዎች ያስወግዳል።"}
                        </p>
                    </div>
                }
                onConfirm={() => openDangerAuthModal('factoryReset')}
                onCancel={() => setShowFactoryResetConfirm(false)}
                isDanger={true}
                confirmText={language === 'en' ? "Reset Database" : "ዳታቤዝ አጥፋ"}
                cancelText={language === 'en' ? "Cancel" : "ሰርዝ"}
            />

            {/* Danger Zone Credential Confirmation Popup Modal */}
            {dangerAuthAction && (() => {
              const isDataTransferAction = dangerAuthAction === 'backupNow' || dangerAuthAction === 'restoreNow' || dangerAuthAction === 'undoRestore';
              const isCloudAction = dangerAuthAction === 'backupNow' || dangerAuthAction === 'restoreNow';
              const localCounts = isDataTransferAction ? getCollectionCounts(getDB()) : null;
              const diffWarnings = (() => {
                if (!isCloudAction || !cloudCompareCounts || !localCounts) return [];
                return COMPARISON_COLLECTIONS.filter(({ key }) =>
                  dangerAuthAction === 'backupNow'
                    ? localCounts[key] < cloudCompareCounts[key]
                    : localCounts[key] > cloudCompareCounts[key]
                ).map(({ key, labelKey }) => `${t(labelKey)} (${t('comparisonThisDevice')}: ${localCounts[key]}, ${t('comparisonCloud')}: ${cloudCompareCounts[key]})`);
              })();

              const modalTitle =
                dangerAuthAction === 'backupNow'
                  ? t('backupNowTitle')
                  : dangerAuthAction === 'restoreNow'
                    ? t('restoreNowTitle')
                    : dangerAuthAction === 'undoRestore'
                      ? t('undoLastRestoreBtn')
                      : t('dangerZoneAuthTitle');

              const modalDesc =
                dangerAuthAction === 'backupNow'
                  ? t('backupNowExplain')
                  : dangerAuthAction === 'restoreNow'
                    ? t('restoreNowExplain')
                    : dangerAuthAction === 'undoRestore'
                      ? t('undoLastRestoreExplain')
                      : t('dangerZoneAuthDesc');

              const isConfirmDisabled =
                dangerAuthLoading || (isDataTransferAction && (!dangerAuthUsername.trim() || !dangerAuthPassword));

              return (
              <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200 arms-modal-backdrop">
                <div className="bg-slate-950 border border-red-500/40 rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-[0_0_50px_rgba(220,38,38,0.2)] relative arms-modal-panel max-h-[90vh] overflow-y-auto">
                  <button
                    type="button"
                    onClick={closeDangerAuthModal}
                    className="absolute top-4 right-4 text-gray-500 hover:text-white transition cursor-pointer"
                  >
                    <X size={18} />
                  </button>

                  <div className="flex flex-col items-center text-center space-y-3 mb-4">
                    <div className="p-3 bg-red-500/10 rounded-full border border-red-500/30 text-red-400">
                      <Lock size={26} />
                    </div>
                    <div className="w-full">
                      <h3 className="text-lg font-black text-gold-400 tracking-wider uppercase">
                        {modalTitle}
                      </h3>
                      {isCloudAction && modalPathDiffers && modalTargetPath && (
                        <p className="mt-1 text-[11px] font-mono text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-2 py-1 break-all">
                          {modalTargetPath}
                        </p>
                      )}
                      <p className="text-xs text-gray-300 mt-1.5 leading-relaxed">
                        {modalDesc}
                      </p>
                    </div>
                  </div>

                  {isDataTransferAction && (
                    <div className="mb-4 space-y-2.5">
                      {cloudCompareLoading ? (
                        <div className="flex items-center justify-center gap-2 text-xs text-gray-400 bg-slate-900/70 border border-white/10 rounded-xl py-3">
                          <RefreshCw className="animate-spin" size={14} />
                          <span>{t('cloudMetaLoading')}</span>
                        </div>
                      ) : (
                        <>
                          {cloudCompareError && (
                            <p className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-500/30 rounded-xl px-3 py-2">
                              {t('cloudMetaUnavailable')}
                            </p>
                          )}
                          <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/60">
                            <table className="w-full text-[11px] sm:text-xs text-left">
                              <thead className="bg-slate-900 text-gray-400 uppercase text-[10px]">
                                <tr>
                                  <th className="px-2.5 py-2 font-bold">{t('comparisonRecord')}</th>
                                  <th className="px-2.5 py-2 font-bold text-center">
                                    {dangerAuthAction === 'undoRestore' ? t('comparisonSavedCopy') : t('comparisonCloud')}
                                  </th>
                                  <th className="px-2.5 py-2 font-bold text-center">{t('comparisonThisDevice')}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5 text-gray-200">
                                {COMPARISON_COLLECTIONS.map(({ key, labelKey }) => {
                                  const remoteVal = cloudCompareCounts ? cloudCompareCounts[key] : null;
                                  const localVal = localCounts ? localCounts[key] : 0;
                                  const isWarnRow =
                                    isCloudAction && remoteVal !== null && (
                                      dangerAuthAction === 'backupNow' ? localVal < remoteVal : localVal > remoteVal
                                    );
                                  return (
                                    <tr key={key} className={isWarnRow ? 'bg-red-950/25 text-red-200' : ''}>
                                      <td className="px-2.5 py-1.5 font-medium">{t(labelKey)}</td>
                                      <td className="px-2.5 py-1.5 text-center font-mono">{remoteVal !== null ? remoteVal : '—'}</td>
                                      <td className="px-2.5 py-1.5 text-center font-mono">{localVal}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          {cloudLastUpdated && (
                            <p className="text-[11px] text-gray-400 text-center font-mono">
                              {t('cloudLastUpdated')}: {new Date(cloudLastUpdated).toLocaleString()}
                            </p>
                          )}
                          {diffWarnings.length > 0 && (
                            <div className="text-[11px] text-red-300 bg-red-950/40 border border-red-500/40 rounded-xl px-3 py-2 flex items-start gap-2">
                              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-red-400" />
                              <div>
                                <span className="font-bold">
                                  {dangerAuthAction === 'backupNow' ? t('backupFewerRecordsWarning') : t('restoreMoreRecordsWarning')}
                                </span>{' '}
                                <span>{diffWarnings.join(', ')}</span>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleDangerAuthSubmit} className="space-y-4">
                    <div>
                      <label className="text-[10px] text-gray-400 uppercase font-bold block mb-1">
                        {t('username')}
                      </label>
                      <input
                        type="text"
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-gold-500/80 transition font-mono"
                        value={dangerAuthUsername}
                        onChange={e => setDangerAuthUsername(e.target.value)}
                        placeholder={t('username')}
                        required
                        autoFocus
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-gray-400 uppercase font-bold block mb-1">
                        {t('password')}
                      </label>
                      <input
                        type="password"
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-gold-500/80 transition font-mono"
                        value={dangerAuthPassword}
                        onChange={e => setDangerAuthPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                      />
                    </div>

                    {dangerAuthError && (
                      <div className="text-xs text-red-400 bg-red-950/30 border border-red-500/30 p-3 rounded-xl flex items-center gap-2">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span>{dangerAuthError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <button
                        type="button"
                        onClick={closeDangerAuthModal}
                        className="py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition border border-white/30 cursor-pointer uppercase tracking-wider"
                      >
                        {t('cancel')}
                      </button>

                      <button
                        type="submit"
                        disabled={isConfirmDisabled}
                        className="py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 uppercase tracking-wider border border-red-500"
                      >
                        {dangerAuthLoading ? <RefreshCw className="animate-spin" size={14} /> : t('confirm')}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
              );
            })()}

            {/* Credential Proving Popup Modal */}
            {showProvingModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in arms-modal-backdrop">
                <div className="bg-slate-950 border border-gold-500/30 rounded-2xl max-w-md w-full p-6 shadow-[0_0_50px_rgba(218,165,32,0.15)] relative arms-modal-panel overflow-y-auto">
                  <button 
                    type="button"
                    onClick={() => setShowProvingModal(false)}
                    className="absolute top-4 right-4 text-gray-500 hover:text-white transition cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                  
                  <div className="flex flex-col items-center text-center space-y-4 mb-6">
                    <div className="p-3 bg-gold-500/10 rounded-full border border-gold-500/20 text-gold-500">
                      <Lock size={28} className="animate-pulse text-gold-500" />
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-gold-400 tracking-wider uppercase">
                        {language === 'en' ? "Security Verification" : "የደህንነት ማረጋገጫ"}
                      </h3>
                      <p className="text-[11px] text-gray-400 mt-1 uppercase font-mono tracking-tight leading-normal">
                        {language === 'en' 
                          ? "This remote file is secure. Prove you own it to connect and restore its data." 
                          : "ይህ የክላውድ ፋይል የተጠበቀ ነው። መረጃውን ለማግኘት እና ለማመሳሰል ባለቤትነትዎን ያረጋግጡ።"}
                      </p>
                    </div>
                  </div>
                  
                  <div className="bg-slate-900/60 p-3 rounded-xl border border-white/5 font-mono text-[9px] text-slate-400 mb-4 uppercase space-y-1">
                    <div className="flex justify-between">
                      <span>{t('targetPathLabel')}</span>
                      <span className="text-gold-500 font-bold">{provingPath}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>{t('databaseOwnerLabel')}</span>
                      <span className="text-white font-bold">{remoteDbData?.securityCredentials?.adminUsername || 'etaf'}</span>
                    </div>
                  </div>
                  
                  <form onSubmit={handleProveCredentials} className="space-y-4">
                    <div>
                      <label className="text-[10px] text-gray-400 uppercase font-bold block mb-1">
                        {language === 'en' ? "Database Passcode / Password" : "የዳታቤዝ የይለፍ ቃል ያስገቡ"}
                      </label>
                      <input 
                        type="password" 
                        className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-gold-500/80 transition font-mono" 
                        value={provingPassword} 
                        onChange={e => setProvingPassword(e.target.value)} 
                        placeholder="••••••••"
                        required
                        autoFocus
                      />
                    </div>
                    
                    {provingError && (
                      <div className="text-[10px] text-red-400 bg-red-950/20 border border-red-500/20 p-3 rounded-xl uppercase font-mono">
                        ⚠️ {provingError}
                      </div>
                    )}
                    
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowProvingModal(false)}
                        className="py-2.5 bg-slate-900 hover:bg-slate-800 text-gray-400 hover:text-white rounded-xl text-xs font-bold transition border border-white/5 cursor-pointer"
                      >
                        {language === 'en' ? "CANCEL" : "ሰርዝ"}
                      </button>
                      
                      <button
                        type="submit"
                        disabled={provingLoading}
                        className="py-2.5 bg-gradient-to-r from-gold-600 to-gold-500 hover:from-gold-500 hover:to-gold-400 text-slate-950 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {provingLoading ? <RefreshCw className="animate-spin" size={14} /> : (language === 'en' ? "PROVE & LINK" : "አረጋግጥና አገናኝ")}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            <ConfirmDialog 
                isOpen={pathVerificationState.isOpen && pathVerificationState.type === 'confirmCreate'}
                title={language === 'en' ? "Create Custom File" : "ብጁ ፋይል ፍጠር"}
                message={
                    <div>
                        <p className="text-amber-300 font-bold mb-2 text-sm">
                            {language === 'en' 
                                ? `The file "${pathVerificationState.targetPath}" does not exist on GitHub.` 
                                : `"${pathVerificationState.targetPath}" የተባለው ፋይል GitHub ላይ አልተገኘም።`}
                        </p>
                        <p className="text-gray-300 text-xs leading-relaxed">
                            {language === 'en'
                                ? "Do you want to create and connect to this custom path? (A new, empty database file will be created on GitHub)"
                                : "ይህንን ብጁ የፋይል መንገድ ፈጥረው ማገናኘት ይፈልጋሉ? (አዲስ ባዶ የዳታቤዝ ፋይል በGitHub ላይ ይፈጠራል)"}
                        </p>
                    </div>
                }
                onConfirm={() => executeCreateCustomPath(pathVerificationState.targetPath)}
                onCancel={handleCancelCreateCustomPath}
                isDanger={false}
                confirmText={language === 'en' ? "Create File" : "ፋይል ፍጠር"}
                cancelText={language === 'en' ? "Return to Previous File" : "ወደ ቀድሞው ፋይል ይመለሱ"}
            />

            <ConfirmDialog 
                isOpen={pathVerificationState.isOpen && pathVerificationState.type === 'confirmImport'}
                title={language === 'en' ? "Import Unsecured Data" : "ያልተቆለፈ መረጃ አስመጣ"}
                message={
                    <div>
                        <p className="text-amber-300 font-bold mb-2 text-sm">
                            {language === 'en' 
                                ? "Database file found with no secure passcode." 
                                : "የመግቢያ ኮድ የሌለው የዳታቤዝ ፋይል ተገኝቷል።"}
                        </p>
                        <p className="text-gray-300 text-xs leading-relaxed">
                            {language === 'en'
                                ? "Do you want to pull and display all data from this file? (This will overwrite your browser's current data)"
                                : "ሁሉንም መረጃዎች ወደ አሳሽዎ ጎትተው ማስገባት ይፈልጋሉ? (ይህ የአሁኑን መረጃዎን ይተካል)"}
                        </p>
                    </div>
                }
                onConfirm={() => executeImportUnsecuredData(pathVerificationState.remoteDbData!, pathVerificationState.targetPath)}
                onCancel={handleCancelImport}
                isDanger={false}
                confirmText={language === 'en' ? "Pull Data" : "መረጃውን አውርድ"}
                cancelText={language === 'en' ? "Return to Previous File" : "ወደ ቀድሞው ፋይል ይመለሱ"}
            />

            <ConfirmDialog
                isOpen={Boolean(pendingSaveConfirm)}
                title={language === 'en' ? "Replace Active Key?" : "ንቁውን ቁልፍ ይተኩ?"}
                message={
                    <p className="text-gray-300 text-sm leading-relaxed">
                        {language === 'en'
                            ? "The current key will stop working for everyone who has it. Continue?"
                            : "የአሁኑ ቁልፍ ላላቸው ሰዎች ሁሉ መስራቱን ያቆማል። ይቀጥሉ?"}
                    </p>
                }
                onConfirm={async () => {
                    if (!pendingSaveConfirm) return;
                    const { keyIdToStore, fullKeyToStore, tokenHint, activeKid } = pendingSaveConfirm;
                    setPendingSaveConfirm(null);
                    await commitSaveApiKey(keyIdToStore, fullKeyToStore, tokenHint, activeKid, false);
                }}
                onCancel={() => setPendingSaveConfirm(null)}
                isDanger={true}
                confirmText={language === 'en' ? "Continue" : "ቀጥል"}
                cancelText={language === 'en' ? "Cancel" : "ሰርዝ"}
            />

            <ConfirmDialog
                isOpen={Boolean(pendingReactivateEntry)}
                title={language === 'en' ? "Make Key Active Again?" : "ቁልፉን እንደገና ንቁ ያድርጉ?"}
                message={
                    <div className="space-y-2">
                        <p className="text-amber-300 font-bold text-sm">
                            {language === 'en'
                                ? "Do this only if the key was not leaked."
                                : "ይህንን የሚያደርጉት ቁልፉ ካልተጋለጠ ብቻ ነው።"}
                        </p>
                        <p className="text-gray-300 text-xs leading-relaxed">
                            {language === 'en'
                                ? "The current active key will be marked abandoned and replaced with this key."
                                : "የአሁኑ ንቁ ቁልፍ የተተወ ተብሎ ምልክት ተደርጎበት በዚህ ቁልፍ ይተካል።"}
                        </p>
                    </div>
                }
                onConfirm={async () => {
                    if (!pendingReactivateEntry) return;
                    const entry = pendingReactivateEntry;
                    setPendingReactivateEntry(null);
                    const fullKey = getStoredFullKeyForKid(entry.kid);
                    if (!fullKey) return;
                    const currentDb = getDB();
                    const activeKid = (
                        normalizeAccessKeyHistory(currentDb.accessKeyHistory).find(e => e.status === 'active')?.kid ||
                        localStorage.getItem('arms_api_key_id') ||
                        currentDb.securityCredentials?.apiKeyId ||
                        currentDb.apiKeyId ||
                        ''
                    ).trim();
                    setApiKey(fullKey);
                    await commitSaveApiKey(entry.kid, fullKey, entry.tokenHint || '', activeKid, true);
                }}
                onCancel={() => setPendingReactivateEntry(null)}
                isDanger={true}
                confirmText={language === 'en' ? "Make Active" : "ንቁ አድርግ"}
                cancelText={language === 'en' ? "Cancel" : "ሰርዝ"}
            />

            <ConfirmDialog
                isOpen={Boolean(pendingDeleteEntry)}
                title={language === 'en' ? "Delete Key Permanently?" : "ቁልፉን ለዘለቄታው ይሰረዝ?"}
                message={
                    <div className="space-y-2">
                        <p className="text-red-300 font-bold text-sm">
                            {language === 'en'
                                ? "This key will be blocked permanently and cannot be reactivated."
                                : "ይህ ቁልፍ ለዘለቄታው ይታገዳል እና እንደገና ንቁ ማድረግ አይቻልም።"}
                        </p>
                        <p className="text-gray-300 text-xs leading-relaxed">
                            {language === 'en'
                                ? "Any viewer using this key (or a short secret key paired with the active key) will be blocked. Remember to revoke the underlying GitHub token separately if needed."
                                : "ይህንን ቁልፍ (ወይም ከንቁው ቁልፍ ጋር የተያያዘውን አጭር የሚስጥር ቁልፍ) የሚጠቀም ማንኛውም አንባቢ ይታገዳል። አስፈላጊ ከሆነ በGitHub ላይ ያለውን ቶክን ለብቻው ይሰርዙ።"}
                        </p>
                    </div>
                }
                onConfirm={async () => {
                    if (!pendingDeleteEntry) return;
                    const entry = pendingDeleteEntry;
                    setPendingDeleteEntry(null);
                    await handleConfirmDeleteKey(entry);
                }}
                onCancel={() => setPendingDeleteEntry(null)}
                isDanger={true}
                confirmText={language === 'en' ? "Delete" : "ሰርዝ"}
                cancelText={language === 'en' ? "Cancel" : "ተው"}
            />

            <AccessKeyQRModal
                isOpen={showQrModal}
                onClose={() => setShowQrModal(false)}
                activeFullKey={(() => {
                    const activeKid = (
                        keyHistory.find(e => e.status === 'active')?.kid ||
                        localStorage.getItem('arms_api_key_id') ||
                        ''
                    ).trim();
                    if (activeKid) {
                        return getStoredFullKeyForKid(activeKid);
                    }
                    return (localStorage.getItem('arms_access_key_full') || '').trim();
                })()}
                viewerToken={viewerToken}
                writeToken={ghConfig.token}
                language={language}
            />
            <UnsyncedReplaceConfirm {...unsyncedDialogProps} />
        </div>
    );
};

export default DbAdministration;
