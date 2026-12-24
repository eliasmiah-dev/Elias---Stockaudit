import React, { useState } from 'react';
import { Lock, Unlock, X, AlertCircle, ShieldCheck } from 'lucide-react';
import { LockedSheetConfig } from '../types/inventory';
import { hashPin, verifyPin } from '../lib/sheetLock';

interface SheetLockModalProps {
  isOpen: boolean;
  onClose: () => void;
  lockedConfig: LockedSheetConfig | null;
  currentSpreadsheetName: string;
  currentSheetTitle: string;
  onLock: (pinHash: string | null) => void;
  onUnlock: () => void;
  onOpenPasswordSettings?: () => void;
}

export const SheetLockModal: React.FC<SheetLockModalProps> = ({
  isOpen,
  onClose,
  lockedConfig,
  currentSpreadsheetName,
  currentSheetTitle,
  onLock,
  onUnlock,
  onOpenPasswordSettings,
}) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  if (!isOpen) return null;

  const isCurrentlyLocked = lockedConfig !== null;

  const resetAndClose = () => {
    setPin('');
    setConfirmPin('');
    setError(null);
    onClose();
  };

  const handleLockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = pin.trim();
    const trimmedConfirm = confirmPin.trim();

    if (trimmed) {
      if (trimmed.length < 4 || trimmed.length > 6 || !/^\d+$/.test(trimmed)) {
        setError('Use a 4 to 6 digit numeric PIN, or leave blank for a simple lock.');
        return;
      }
      if (trimmed !== trimmedConfirm) {
        setError('PINs do not match.');
        return;
      }
    }

    setIsBusy(true);
    try {
      const pinHash = trimmed ? await hashPin(trimmed) : null;
      onLock(pinHash);
      resetAndClose();
    } finally {
      setIsBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (lockedConfig?.pinHash) {
      if (!pin.trim()) {
        setError('Enter the PIN to unlock this sheet.');
        return;
      }
      setIsBusy(true);
      try {
        const ok = await verifyPin(pin.trim(), lockedConfig.pinHash);
        if (!ok) {
          setError('Incorrect PIN. Please try again.');
          return;
        }
      } finally {
        setIsBusy(false);
      }
    }

    onUnlock();
    resetAndClose();
  };

  const lockedDate = lockedConfig
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(lockedConfig.lockedAt))
    : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isCurrentlyLocked ? 'Unlock Sheet' : 'Lock Sheet'}
    >
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock
              className={`w-4 h-4 shrink-0 ${
                isCurrentlyLocked ? 'text-amber-600' : 'text-[#EA580C]'
              }`}
              strokeWidth={2}
            />
            <h2 className="font-display text-base font-bold text-[#0F172A] truncate">
              {isCurrentlyLocked ? 'Sheet is Locked' : 'Lock Active Sheet'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isCurrentlyLocked ? (
          <form onSubmit={handleUnlockSubmit} className="p-6 space-y-4">
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs space-y-1">
              <p className="font-semibold text-[#0F172A] truncate">
                {lockedConfig.spreadsheetName}
              </p>
              <p className="text-[#64748B]">
                Tab: {lockedConfig.sheetTitle} · Locked {lockedDate}
              </p>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              While locked, switching spreadsheets and changing column mappings
              are disabled so auditors stay on this assigned sheet. You can
              still scan, count, match, decline, and sync counts.
            </p>

            {lockedConfig.pinHash && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#334155]">
                    Unlock PIN
                  </label>
                  {onOpenPasswordSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        resetAndClose();
                        onOpenPasswordSettings();
                      }}
                      className="text-[11px] font-semibold text-[#EA580C] hover:underline"
                    >
                      Forgot PIN?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter PIN"
                  className="w-full h-10 px-3 font-mono tracking-widest text-sm border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            )}

            {error && (
              <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
              >
                Keep Locked
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Unlock className="w-3.5 h-3.5" />
                Unlock Sheet
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleLockSubmit} className="p-6 space-y-4">
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs space-y-1">
              <p className="font-semibold text-[#0F172A] truncate">
                {currentSpreadsheetName}
              </p>
              <p className="text-[#64748B]">Tab: {currentSheetTitle}</p>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-[#475569] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p>
                Locking pins this spreadsheet in this browser so it stays
                selected across reloads and prevents accidentally switching
                sheets or modifying column mappings during an audit.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Optional PIN (4–6 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Leave blank if none"
                  className="w-full h-9 px-3 font-mono text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Confirm PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  disabled={!pin.trim()}
                  placeholder="Repeat PIN"
                  className="w-full h-9 px-3 font-mono text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] disabled:bg-[#F1F5F9] disabled:opacity-60 focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            </div>

            {error && (
              <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                Lock Sheet
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
