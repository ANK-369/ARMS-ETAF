import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { RefreshCw, AlertTriangle, LogIn } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { signInWithAccessKey } from '../services/accessKeySignIn';
import ConfirmDialog from './ConfirmDialog';

interface AccessKeyRouteHandlerProps {
  isAuth: boolean;
  authRole: 'admin' | 'user' | null;
  onLogin: (role: 'admin' | 'user') => void;
}

const readKeyFromLocation = (search: string): string => {
  try {
    const params = new URLSearchParams(search);
    const fromSearch = params.get('k');
    if (fromSearch) return fromSearch;
  } catch {
    // Ignore parse errors
  }

  try {
    const hash = window.location.hash || '';
    const qIndex = hash.indexOf('?');
    if (qIndex !== -1) {
      const hashParams = new URLSearchParams(hash.slice(qIndex + 1));
      return hashParams.get('k') || '';
    }
  } catch {
    // Ignore parse errors
  }

  return '';
};

const AccessKeyRouteHandler: React.FC<AccessKeyRouteHandlerProps> = ({
  isAuth,
  authRole,
  onLogin,
}) => {
  const { language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const rawKeyRef = useRef<string>('');
  const initializedRef = useRef<boolean>(false);

  const [statusMessage, setStatusMessage] = useState<string>(
    language === 'en' ? 'Connecting in view-only mode...' : 'ለማየት ብቻ በሆነ ሁኔታ በመገናኘት ላይ...'
  );
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [needsConfirm, setNeedsConfirm] = useState<boolean>(false);

  const runSignIn = async () => {
    const keyToUse = rawKeyRef.current;
    rawKeyRef.current = '';

    if (!keyToUse.trim()) {
      setErrorMessage(
        language === 'en'
          ? 'No access key was found in this link.'
          : 'በዚህ ማስፈንጠሪያ ውስጥ የመዳረሻ ቁልፍ አልተገኘም።'
      );
      return;
    }

    setErrorMessage('');
    setStatusMessage(
      language === 'en' ? 'Connecting in view-only mode...' : 'ለማየት ብቻ በሆነ ሁኔታ በመገናኘት ላይ...'
    );

    const result = await signInWithAccessKey(keyToUse, language, (progressMsg) => {
      setStatusMessage(progressMsg);
    });

    if (result.ok) {
      setStatusMessage(
        result.usedFallbackMonth && result.fallbackNotice
          ? result.fallbackNotice
          : (language === 'en'
              ? 'Ledger loaded successfully. Transitioning to Read-Only Workspace...'
              : 'መዝገቡ በትክክል ተጭኗል። ወደ ንባብ-ብቻ እይታ በመቀየር ላይ...')
      );
      onLogin('user');
      navigate('/home', { replace: true });
    } else {
      setErrorMessage(
        result.errorMessage ||
          (language === 'en' ? 'Connection failed while searching.' : 'በመፈለግ ላይ እያለ ግንኙነቱ ተቋርጧል።')
      );
    }
  };

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const extracted = readKeyFromLocation(location.search);
    rawKeyRef.current = extracted;

    // Immediately strip the key from the address bar and browser history
    try {
      const cleanUrl = `${window.location.pathname}${window.location.search}#/access`;
      window.history.replaceState(null, '', cleanUrl);
    } catch {
      // Ignore history API errors
    }

    if (!extracted.trim()) {
      setErrorMessage(
        language === 'en'
          ? 'No access key was found in this link.'
          : 'በዚህ ማስፈንጠሪያ ውስጥ የመዳረሻ ቁልፍ አልተገኘም።'
      );
      return;
    }

    const isNormalSession =
      isAuth && localStorage.getItem('arms_readonly_mode') !== 'true';

    if (isNormalSession) {
      setNeedsConfirm(true);
      return;
    }

    runSignIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmOpenViewOnly = () => {
    setNeedsConfirm(false);
    runSignIn();
  };

  const handleCancelOpenViewOnly = () => {
    rawKeyRef.current = '';
    setNeedsConfirm(false);
    try {
      const cleanUrl = `${window.location.pathname}${window.location.search}#/`;
      window.history.replaceState(null, '', cleanUrl);
    } catch {
      // Ignore history API errors
    }
    navigate(authRole === 'admin' ? '/admin-dashboard' : '/home', { replace: true });
  };

  const handleGoToLogin = () => {
    rawKeyRef.current = '';
    try {
      const cleanUrl = `${window.location.pathname}${window.location.search}#/login`;
      window.history.replaceState(null, '', cleanUrl);
    } catch {
      // Ignore history API errors
    }
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 text-white">
      <ConfirmDialog
        isOpen={needsConfirm}
        title={language === 'en' ? 'Open View-Only Data?' : 'ለማየት ብቻ መረጃ ይከፈት?'}
        message={
          <p className="text-gray-300 text-sm leading-relaxed">
            {language === 'en'
              ? 'This will open view-only data. Continue?'
              : 'ይህ ለማየት ብቻ የሆነ መረጃ ይከፍታል። ይቀጥሉ?'}
          </p>
        }
        onConfirm={handleConfirmOpenViewOnly}
        onCancel={handleCancelOpenViewOnly}
        confirmText={language === 'en' ? 'Continue' : 'ቀጥል'}
        cancelText={language === 'en' ? 'Cancel' : 'ሰርዝ'}
        isDanger={false}
      />

      <div className="w-full max-w-md bg-slate-900/90 border border-military-700 rounded-2xl p-6 shadow-2xl text-center space-y-4">
        {!errorMessage ? (
          <>
            <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <RefreshCw size={24} className={needsConfirm ? '' : 'animate-spin'} />
            </div>
            <h1 className="text-lg font-bold tracking-wide text-white">
              {language === 'en'
                ? 'Connecting in view-only mode...'
                : 'ለማየት ብቻ በሆነ ሁኔታ በመገናኘት ላይ...'}
            </h1>
            <p className="text-xs text-gray-300 leading-relaxed min-h-[1.25rem]">
              {needsConfirm
                ? (language === 'en'
                    ? 'Waiting for your confirmation...'
                    : 'የእርስዎን ማረጋገጫ በመጠበቅ ላይ...')
                : statusMessage}
            </p>
          </>
        ) : (
          <>
            <div className="mx-auto w-12 h-12 rounded-full bg-red-500/15 border border-red-500/40 flex items-center justify-center text-red-400">
              <AlertTriangle size={24} />
            </div>
            <h1 className="text-lg font-bold tracking-wide text-red-200">
              {language === 'en' ? 'Could Not Open Access Link' : 'የመዳረሻ ማስፈንጠሪያውን መክፈት አልተቻለም'}
            </h1>
            <p className="text-xs text-gray-300 leading-relaxed">{errorMessage}</p>
            <button
              type="button"
              onClick={handleGoToLogin}
              className="mt-2 inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 text-black font-bold text-xs uppercase tracking-wider transition cursor-pointer"
            >
              <LogIn size={15} />
              {language === 'en' ? 'Go to login' : 'ወደ መግቢያ ሂድ'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default AccessKeyRouteHandler;
