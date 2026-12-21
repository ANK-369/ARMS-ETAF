import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Printer, X, AlertTriangle, ShieldAlert } from 'lucide-react';
import { decodeAccessKey, isAccessKey } from '../services/accessKey';
import { dictionary } from '../contexts/LanguageContext';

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

  const canPrint = blockedReason === 'none' && !qrError && Boolean(qrDataUrl);

  const handlePrint = () => {
    if (!document.getElementById('printable-qr-access')) return;
    window.print();
  };

  const handleClose = () => {
    onClose();
  };

  const checkGroups = [
    {
      title: dictionary.qrPrintGroup1Title,
      items: [
        dictionary.qrPrintGroup1_1,
        dictionary.qrPrintGroup1_2,
        dictionary.qrPrintGroup1_3,
        dictionary.qrPrintGroup1_4,
        dictionary.qrPrintGroup1_5,
        dictionary.qrPrintGroup1_6,
      ],
    },
    {
      title: dictionary.qrPrintGroup2Title,
      items: [
        dictionary.qrPrintGroup2_1,
        dictionary.qrPrintGroup2_2,
        dictionary.qrPrintGroup2_3,
        dictionary.qrPrintGroup2_4,
      ],
    },
    {
      title: dictionary.qrPrintGroup3Title,
      items: [
        dictionary.qrPrintGroup3_1,
        dictionary.qrPrintGroup3_2,
        dictionary.qrPrintGroup3_3,
      ],
    },
  ];

  return (
    <>
      {createPortal(
        <div
          className="fixed inset-0 z-[500] bg-white text-slate-900 overflow-y-auto flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label={language === 'en' ? 'View-only access QR code' : 'ለማየት ብቻ መዳረሻ QR ኮድ'}
        >
          {/* Top action bar */}
          <div className="sticky top-0 z-10 bg-white/95 border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
          {language === 'en' ? 'QR Access Code' : 'የመዳረሻ QR ኮድ'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            disabled={!canPrint}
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

          {/* Main content */}
          <div className="flex-1 w-full max-w-2xl mx-auto px-4 py-6 flex flex-col items-center justify-center text-center gap-4">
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

            {/* Editable site address (remembered on this device) */}
            <div className="w-full max-w-md text-left space-y-1">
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

            {canPrint && (
              <>
                <div className="w-[min(78vw,62vh,460px)] h-[min(78vw,62vh,460px)] bg-white border-2 border-slate-200 rounded-xl p-3 flex items-center justify-center shadow-sm">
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

            {/* Security warning */}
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
      )}

      {/* Separate hidden-on-screen A4 print sheet rendered outside #root */}
      {canPrint && createPortal(
        <div
          id="printable-qr-access"
          className="hidden bg-white text-black font-sans"
          style={{ width: '100%', boxSizing: 'border-box' }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '176mm',
              margin: '0 auto',
              color: '#000000',
              backgroundColor: '#ffffff',
              textAlign: 'center',
              fontFamily: 'sans-serif',
            }}
          >
            {/* Header */}
            <div style={{ borderBottom: '1.5pt solid #000000', paddingBottom: '2.5mm', marginBottom: '3.5mm' }}>
              <div style={{ fontSize: '20pt', fontWeight: 800, letterSpacing: '0.14em', lineHeight: 1.15 }}>
                ARMS
              </div>
              <div style={{ fontSize: '10pt', fontWeight: 700, marginTop: '1mm', lineHeight: 1.3 }}>
                {dictionary.qrPrintOrg.am} &bull; {dictionary.qrPrintOrg.en}
              </div>
              <div style={{ fontSize: '8.5pt', fontWeight: 600, marginTop: '1mm', lineHeight: 1.3 }}>
                {dictionary.qrPrintFullName.am}
              </div>
              <div style={{ fontSize: '8.5pt', marginTop: '1mm', lineHeight: 1.35 }}>
                {dictionary.qrPrintPurpose.am}
              </div>
              <div style={{ fontSize: '12pt', fontWeight: 700, marginTop: '2.5mm', lineHeight: 1.35 }}>
                <div>{dictionary.qrPrintHeading.am}</div>
              </div>
            </div>

            {/* Centered QR Code (~7.2 cm) */}
            <div
              style={{
                width: '72mm',
                height: '72mm',
                margin: '0 auto 3mm auto',
                padding: '2mm',
                border: '1pt solid #000000',
                backgroundColor: '#ffffff',
                boxSizing: 'border-box',
              }}
            >
              <img
                src={qrDataUrl}
                alt="ARMS QR Code"
                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
              />
            </div>

            {/* Scan instruction */}
            <div style={{ marginBottom: '3mm', lineHeight: 1.3 }}>
              <div style={{ fontSize: '11.5pt', fontWeight: 700 }}>
                {dictionary.qrPrintScanInstruction.am}
              </div>
            </div>

            {/* Why scan / what you can check */}
            <div
              style={{
                textAlign: 'left',
                border: '1pt solid #000000',
                padding: '3mm 4.5mm',
                marginBottom: '3mm',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              <div
                style={{
                  fontSize: '11pt',
                  fontWeight: 700,
                  borderBottom: '0.75pt solid #000000',
                  paddingBottom: '1.2mm',
                  marginBottom: '1.8mm',
                  lineHeight: 1.25,
                }}
              >
                {dictionary.qrPrintCanCheckTitle.am}
              </div>
              <div style={{ fontSize: '9.5pt', lineHeight: 1.3, marginBottom: '2.2mm' }}>
                {dictionary.qrPrintWhyAnswer.am}
              </div>
              {checkGroups.map((group, gIdx) => (
                <div key={gIdx} style={{ marginTop: gIdx === 0 ? 0 : '2mm' }}>
                  <div style={{ fontSize: '9.5pt', fontWeight: 700, lineHeight: 1.25, marginBottom: '0.6mm' }}>
                    {group.title.am}
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '5mm', listStyleType: 'disc' }}>
                    {group.items.map((item, idx) => (
                      <li key={idx} style={{ fontSize: '8.8pt', lineHeight: 1.4, marginBottom: '0.4mm' }}>
                        {item.am}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Report notice */}
            <div style={{ fontSize: '10pt', fontWeight: 700, lineHeight: 1.35, textAlign: 'center', marginBottom: '2mm' }}>
              {dictionary.qrPrintReportNotice.am}
            </div>

            {/* Month-filter note */}
            <div style={{ fontSize: '8.8pt', lineHeight: 1.35, marginBottom: '3mm' }}>
              <div>
                <strong>{dictionary.qrPrintMonthFilterNote.am}</strong>
              </div>
            </div>

            {/* Footer (site address only — NO key) */}
            <div
              style={{
                borderTop: '1pt solid #000000',
                paddingTop: '2.5mm',
                fontSize: '8.5pt',
                lineHeight: 1.35,
              }}
            >
              {normalizedSite && (
                <div style={{ fontFamily: 'monospace', fontWeight: 600, marginBottom: '1mm', wordBreak: 'break-all' }}>
                  {normalizedSite}
                </div>
              )}
              <div style={{ fontWeight: 700 }}>
                {dictionary.qrPrintIssuedBy.am}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default AccessKeyQRModal;
