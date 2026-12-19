import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Printer, X, AlertTriangle, ShieldAlert } from 'lucide-react';
import { decodeAccessKey, isAccessKey } from '../services/accessKey';

const QR_SITE_URL_DEVICE_KEY = 'arms_qr_site_url';
const VIEWER_TOKEN_DEVICE_KEY = 'arms_viewer_token_device';

interface AccessKeyQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeFullKey: string;
  viewerToken: string;
  writeToken: string;
  language: 'en' | 'am';
}

const normalizeSiteUrl = (raw: string): string => {
  return raw.trim().replace(/\/+$/, '');
};

const shortenMiddle = (value: string, head = 12, tail = 8): string => {
  if (!value) return '';
  if (value.length <= head + tail + 3) {
    if (value.length <= 6) return '•••';
    const keep = Math.max(2, Math.floor(value.length / 4));
    return `${value.slice(0, keep)}...${value.slice(-keep)}`;
  }
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
};

const AccessKeyQRModal: React.FC<AccessKeyQRModalProps> = ({
  isOpen,
  onClose,
  activeFullKey,
  viewerToken,
  writeToken,
  language,
}) => {
  const [siteUrl, setSiteUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(QR_SITE_URL_DEVICE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // Ignore storage read errors
    }
    return typeof window !== 'undefined' ? window.location.origin : '';
  });

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [blockedReason, setBlockedReason] = useState<'none' | 'missing' | 'write_token' | 'checking'>('checking');

  const cleanKey = useMemo(() => activeFullKey.replace(/\s+/g, ''), [activeFullKey]);
  const normalizedSite = useMemo(() => normalizeSiteUrl(siteUrl), [siteUrl]);

  const fullAccessUrl = useMemo(() => {
    if (!normalizedSite || !cleanKey) return '';
    return `${normalizedSite}/#/access?k=${encodeURIComponent(cleanKey)}`;
  }, [normalizedSite, cleanKey]);

  const shortenedDisplayUrl = useMemo(() => {
    if (!normalizedSite || !cleanKey) return '';
    return `${normalizedSite}/#/access?k=${shortenMiddle(cleanKey)}`;
  }, [normalizedSite, cleanKey]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    const verifyAndGenerate = async () => {
      setQrDataUrl('');
      setQrError('');

      if (!cleanKey || !isAccessKey(cleanKey)) {
        if (!cancelled) setBlockedReason('missing');
        return;
      }

      const cleanWrite = (writeToken || '').trim();
      const cleanCurrentViewer = (viewerToken || '').trim();
      let savedViewer = '';
      try {
        savedViewer = (localStorage.getItem(VIEWER_TOKEN_DEVICE_KEY) || '').trim();
      } catch {
        // Ignore storage read errors
      }

      if (cleanWrite && (savedViewer === cleanWrite || cleanCurrentViewer === cleanWrite)) {
        if (!cancelled) setBlockedReason('write_token');
        return;
      }

      if (!cancelled) setBlockedReason('checking');
      try {
        const payload = await decodeAccessKey(cleanKey);
        if (cancelled) return;
        if (!payload) {
          setBlockedReason('missing');
          return;
        }
        if (cleanWrite && payload.t.trim() === cleanWrite) {
          setBlockedReason('write_token');
          return;
        }
      } catch {
        if (!cancelled) setBlockedReason('missing');
        return;
      }

      if (!cancelled) setBlockedReason('none');

      if (!normalizedSite) {
        if (!cancelled) {
          setQrError(
            language === 'en'
              ? 'Enter your site address above to generate the QR code.'
              : 'QR ኮድ ለማመንጨት የድረ-ገጽ አድራሻዎን ከላይ ያስገቡ።'
          );
        }
        return;
      }

      try {
        const dataUrl = await QRCode.toDataURL(fullAccessUrl, {
          type: 'image/png',
          errorCorrectionLevel: 'M',
          margin: 2,
          width: 1024,
          color: {
            dark: '#000000',
            light: '#ffffff',
          },
        });
        if (!cancelled) {
          setQrDataUrl(dataUrl);
        }
      } catch {
        if (!cancelled) {
          setQrError(
            language === 'en'
              ? 'This key and site address are too long to encode into a QR code. Try a shorter site address or remove the Gemini key option.'
              : 'ይህ ቁልፍ እና የድረ-ገጽ አድራሻ ወደ QR ኮድ ለመቀየር በጣም ረጅም ነው። አጭር አድራሻ ይሞክሩ ወይም የGemini ቁልፍ አማራጩን ያጥፉ።'
          );
        }
      }
    };

    verifyAndGenerate();
    return () => {
      cancelled = true;
    };
  }, [isOpen, cleanKey, viewerToken, writeToken, normalizedSite, fullAccessUrl, language]);

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('arms-printing-qr');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSiteUrlChange = (value: string) => {
    setSiteUrl(value);
    try {
      const trimmed = value.trim();
      if (trimmed) {
        localStorage.setItem(QR_SITE_URL_DEVICE_KEY, trimmed);
      } else {
        localStorage.removeItem(QR_SITE_URL_DEVICE_KEY);
      }
    } catch {
      // Ignore storage write errors
    }
  };

  const handlePrint = () => {
    document.body.classList.add('arms-printing-qr');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('arms-printing-qr');
    }, 500);
  };

  const handleClose = () => {
    document.body.classList.remove('arms-printing-qr');
    onClose();
  };

  return createPortal(
    <div
      className="arms-qr-print-portal fixed inset-0 z-[500] bg-white text-slate-900 overflow-y-auto flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'en' ? 'View-only access QR code' : 'ለማየት ብቻ መዳረሻ QR ኮድ'}
    >
      <style>{`
        @media print {
          body.arms-printing-qr > *:not(.arms-qr-print-portal) {
            display: none !important;
          }
          body.arms-printing-qr .arms-qr-print-portal,
          body.arms-printing-qr .arms-qr-print-portal * {
            visibility: visible !important;
          }
          body.arms-printing-qr .arms-qr-no-print {
            display: none !important;
          }
          body.arms-printing-qr .arms-qr-print-portal {
            position: static !important;
            inset: auto !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #ffffff !important;
            color: #0f172a !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            padding: 4mm 2mm !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          body.arms-printing-qr .arms-qr-print-card {
            padding: 0 !important;
            max-width: 100% !important;
            gap: 4mm !important;
          }
          body.arms-printing-qr .arms-qr-image-box {
            width: 140mm !important;
            height: 140mm !important;
            max-width: 100% !important;
            border: 1px solid #cbd5e1 !important;
            padding: 3mm !important;
          }
          body.arms-printing-qr .arms-qr-image-box img {
            width: 100% !important;
            height: 100% !important;
            object-fit: contain !important;
          }
        }
      `}</style>

      {/* Top action bar (hidden when printing) */}
      <div className="arms-qr-no-print sticky top-0 z-10 bg-white/95 border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
          {language === 'en' ? 'QR Access Code' : 'የመዳረሻ QR ኮድ'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            disabled={!qrDataUrl || blockedReason !== 'none'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Printer size={15} />
            {language === 'en' ? 'Print' : 'አትም'}
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            <X size={15} />
            {language === 'en' ? 'Close' : 'ዝጋ'}
          </button>
        </div>
      </div>

      {/* Main content (centered & printable on 1 A4 page) */}
      <div className="arms-qr-print-card flex-1 w-full max-w-2xl mx-auto px-4 py-6 flex flex-col items-center justify-center text-center gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">ARMS</h1>
          <p className="text-base sm:text-lg font-semibold text-slate-700">
            {language === 'en' ? 'View-only access' : 'ለማየት ብቻ መዳረሻ'}
          </p>
          <p className="text-xs sm:text-sm text-slate-500">
            {language === 'en'
              ? 'Scan to open in view-only mode'
              : 'ለማየት ብቻ በሆነ ሁኔታ ለመክፈት ይቃኙ'}
          </p>
        </div>

        {/* Editable site address (screen only, remembered on this device) */}
        <div className="arms-qr-no-print w-full max-w-md text-left space-y-1">
          <label
            htmlFor="arms-qr-site-url-input"
            className="block text-[11px] font-bold uppercase tracking-wide text-slate-600"
          >
            {language === 'en' ? 'Site address (saved on this device)' : 'የድረ-ገጽ አድራሻ (በዚህ መሣሪያ ላይ ተቀምጧል)'}
          </label>
          <input
            id="arms-qr-site-url-input"
            type="url"
            value={siteUrl}
            onChange={(e) => handleSiteUrlChange(e.target.value)}
            placeholder="https://example.com"
            spellCheck={false}
            autoComplete="off"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {/* QR Area or refusal/error states */}
        {blockedReason === 'missing' && (
          <div className="w-full max-w-md rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 text-sm flex flex-col items-center gap-2">
            <AlertTriangle size={24} className="text-amber-600 shrink-0" />
            <p className="font-semibold">
              {language === 'en'
                ? 'No saved full access key was found on this device. Generate and save an Access Key first.'
                : 'በዚህ መሣሪያ ላይ የተቀመጠ ሙሉ የመዳረሻ ቁልፍ አልተገኘም። መጀመሪያ የመዳረሻ ቁልፍ ያመንጩ እና ያስቀምጡ።'}
            </p>
          </div>
        )}

        {blockedReason === 'write_token' && (
          <div className="w-full max-w-md rounded-xl border border-red-300 bg-red-50 p-4 text-red-900 text-sm flex flex-col items-center gap-2">
            <ShieldAlert size={24} className="text-red-600 shrink-0" />
            <p className="font-semibold">
              {language === 'en'
                ? 'QR code blocked: the viewer token matches your GitHub sync/write token. Create a new key using a read-only viewer token first.'
                : 'QR ኮድ ተከልክሏል፦ የአንባቢ ቶክኑ ከGitHub የመጻፊያ/ማመሳሰያ ቶክንዎ ጋር ተመሳሳይ ነው። መጀመሪያ ንባብ-ብቻ ቶክን ተጠቅመው አዲስ ቁልፍ ይፍጠሩ።'}
            </p>
          </div>
        )}

        {blockedReason === 'checking' && (
          <p className="text-sm text-slate-500 py-8">
            {language === 'en' ? 'Preparing QR code...' : 'QR ኮድ በማዘጋጀት ላይ...'}
          </p>
        )}

        {blockedReason === 'none' && qrError && (
          <div className="w-full max-w-md rounded-xl border border-red-300 bg-red-50 p-4 text-red-900 text-sm flex flex-col items-center gap-2">
            <AlertTriangle size={24} className="text-red-600 shrink-0" />
            <p className="font-semibold">{qrError}</p>
          </div>
        )}

        {blockedReason === 'none' && !qrError && qrDataUrl && (
          <>
            <div className="arms-qr-image-box w-[min(78vw,62vh,460px)] h-[min(78vw,62vh,460px)] bg-white border-2 border-slate-200 rounded-xl p-3 flex items-center justify-center shadow-sm">
              <img
                src={qrDataUrl}
                alt={language === 'en' ? 'ARMS view-only access QR code' : 'ARMS ለማየት ብቻ መዳረሻ QR ኮድ'}
                className="w-full h-full object-contain"
              />
            </div>

            <p className="w-full max-w-md font-mono text-[11px] sm:text-xs text-slate-600 break-all bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              {shortenedDisplayUrl}
            </p>
          </>
        )}

        {/* Security warning (visible on screen and printed copy) */}
        <div className="w-full max-w-md rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-[11px] sm:text-xs text-amber-900 leading-relaxed">
          <strong className="font-bold">
            {language === 'en' ? 'Security warning: ' : 'የደህንነት ማስጠንቀቂያ፦ '}
          </strong>
          {language === 'en'
            ? 'Anyone who sees this QR code can read all data in the repository. Print or share it only if it was created with a read-only token.'
            : 'ይህንን QR ኮድ የሚያይ ማንኛውም ሰው በሪፖዚቶሪው ውስጥ ያሉትን ሁሉንም መረጃዎች ማንበብ ይችላል። ንባብ-ብቻ ቶክን ተጠቅመው ከፈጠሩት ብቻ ያትሙት ወይም ያጋሩት።'}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AccessKeyQRModal;
