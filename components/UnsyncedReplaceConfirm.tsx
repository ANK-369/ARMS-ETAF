import React, { useState, useCallback, useRef } from 'react';
import { AlertTriangle, Upload, RefreshCw } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  readUnsyncedSince,
  retryPendingSyncNow,
  clearUnsyncedAndSyncError,
} from '../services/systemStatusService';

export interface UnsyncedReplaceConfirmProps {
  isOpen: boolean;
  onUploadFirstAndProceed: () => void;
  onContinueWithoutUpload: () => void;
  onCancel: () => void;
  isUploading?: boolean;
  uploadError?: string | null;
}

export const UnsyncedReplaceConfirm: React.FC<UnsyncedReplaceConfirmProps> = ({
  isOpen,
  onUploadFirstAndProceed,
  onContinueWithoutUpload,
  onCancel,
  isUploading = false,
  uploadError = null,
}) => {
  const { t } = useLanguage();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[260] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 arms-modal-backdrop"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-slate-900 border border-amber-500/60 rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 arms-modal-panel">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-full bg-amber-500/20 text-amber-400 shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <h3 className="text-base font-bold text-white leading-snug break-words">
              {t('unsyncedReplaceTitle')}
            </h3>
            {uploadError && (
              <p className="text-xs text-red-400 bg-red-950/50 border border-red-500/30 rounded-lg px-2.5 py-2 break-words">
                {uploadError}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={isUploading}
            onClick={onUploadFirstAndProceed}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
          >
            {isUploading ? <RefreshCw size={15} className="animate-spin" /> : <Upload size={15} />}
            <span className="break-words text-center">{t('unsyncedUploadFirst')}</span>
          </button>

          <button
            type="button"
            disabled={isUploading}
            onClick={onContinueWithoutUpload}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-lg bg-red-900/60 hover:bg-red-800/80 border border-red-500/40 text-red-200 font-bold text-xs sm:text-sm transition disabled:opacity-60 cursor-pointer break-words text-center"
          >
            {t('unsyncedContinueLose')}
          </button>

          <button
            type="button"
            disabled={isUploading}
            onClick={onCancel}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-gray-700 text-gray-200 font-semibold text-xs sm:text-sm transition disabled:opacity-60 cursor-pointer"
          >
            {t('unsyncedGoBack')}
          </button>
        </div>
      </div>
    </div>
  );
};

interface PendingAction {
  onProceed: () => void | Promise<void>;
  onCancel?: () => void;
}

export function useUnsyncedReplaceGuard() {
  const [isOpen, setIsOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const pendingRef = useRef<PendingAction | null>(null);

  const requestReplace = useCallback(
    (onProceed: () => void | Promise<void>, onCancel?: () => void): boolean => {
      const isReadOnly =
        typeof localStorage !== 'undefined' &&
        localStorage.getItem('arms_readonly_mode') === 'true';
      if (isReadOnly || !readUnsyncedSince()) {
        void onProceed();
        return true;
      }
      pendingRef.current = { onProceed, onCancel };
      setUploadError(null);
      setIsOpen(true);
      return false;
    },
    []
  );

  const handleUploadFirstAndProceed = useCallback(async () => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const res = await retryPendingSyncNow();
      if (res.success) {
        const pending = pendingRef.current;
        pendingRef.current = null;
        setIsOpen(false);
        if (pending) {
          await pending.onProceed();
        }
      } else {
        setUploadError(res.error || 'Upload failed.');
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploading(false);
    }
  }, []);

  const handleContinueWithoutUpload = useCallback(() => {
    clearUnsyncedAndSyncError();
    const pending = pendingRef.current;
    pendingRef.current = null;
    setIsOpen(false);
    setUploadError(null);
    if (pending) {
      void pending.onProceed();
    }
  }, []);

  const handleCancel = useCallback(() => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    setIsOpen(false);
    setUploadError(null);
    pending?.onCancel?.();
  }, []);

  return {
    requestReplace,
    dialogProps: {
      isOpen,
      isUploading,
      uploadError,
      onUploadFirstAndProceed: handleUploadFirstAndProceed,
      onContinueWithoutUpload: handleContinueWithoutUpload,
      onCancel: handleCancel,
    },
  };
}

export default UnsyncedReplaceConfirm;
