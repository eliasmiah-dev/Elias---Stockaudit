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
}

export const SheetLockModal: React.FC<SheetLockModalProps> = ({
  isOpen,
  onClose,
  lockedConfig,
  currentSpreadsheetName,
  currentSheetTitle,
  onLock,
  onUnlock,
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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isCurrentlyLocked ? 'Unlock Sheet' : 'Lock Sheet'}
    >
      <div className="bg-[#111114] border border-[#27272A] rounded-lg w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock
              className={`w-4 h-4 shrink-0 ${
                isCurrentlyLocked ? 'text-amber-400' : 'text-[#F97316]'
              }`}
              strokeWidth={2}
            />
            <h2 className="font-display text-base font-semibold text-[#FAFAFA] truncate">
              {isCurrentlyLocked ? 'Sheet is Locked' : 'Lock Active Sheet'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#27272A]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isCurrentlyLocked ? (
          <form onSubmit={handleUnlockSubmit} className="p-6 space-y-4">
            <div className="p-3.5 rounded-md bg-[#18181B] border border-[#27272A] text-xs space-y-1">
              <p className="font-medium text-[#FAFAFA] truncate">
                {lockedConfig.spreadsheetName}
              </p>
              <p className="text-[#A1A1AA]">
                Tab: {lockedConfig.sheetTitle} · Locked {lockedDate}
              </p>
            </div>

            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              While locked, switching spreadsheets and changing column mappings
              are disabled so auditors stay on this assigned sheet. You can
              still scan, count, match, decline, and sync counts.
            </p>

            {lockedConfig.pinHash && (
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">
                  Unlock PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Enter PIN"
                  className="w-full h-10 px-3 font-mono tracking-widest text-sm border border-[#3F3F46] rounded-md bg-[#0D0D10] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:border-[#F97316]"
                />
              </div>
            )}

            {error && (
              <div className="px-3 py-2 rounded-md border border-red-500/40 bg-red-950/50 text-xs text-red-300 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="h-9 px-4 text-xs font-medium border border-[#3F3F46] bg-[#18181B] rounded-md text-[#D4D4D8] hover:text-[#FAFAFA]"
              >
                Keep Locked
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 text-xs font-semibold bg-[#F97316] text-[#09090B] rounded-md hover:bg-[#FB923C] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Unlock className="w-3.5 h-3.5" />
                Unlock Sheet
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleLockSubmit} className="p-6 space-y-4">
            <div className="p-3.5 rounded-md bg-[#18181B] border border-[#27272A] text-xs space-y-1">
              <p className="font-medium text-[#FAFAFA] truncate">
                {currentSpreadsheetName}
              </p>
              <p className="text-[#A1A1AA]">Tab: {currentSheetTitle}</p>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-[#A1A1AA] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p>
                Locking pins this spreadsheet in this browser so it stays
                selected across reloads and prevents accidentally switching
                sheets or modifying column mappings during an audit.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">
                  Optional PIN (4–6 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Leave blank if none"
                  className="w-full h-9 px-3 font-mono text-xs border border-[#3F3F46] rounded-md bg-[#0D0D10] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">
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
                  className="w-full h-9 px-3 font-mono text-xs border border-[#3F3F46] rounded-md bg-[#0D0D10] text-[#FAFAFA] placeholder:text-[#52525B] disabled:opacity-40 focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            {error && (
              <div className="px-3 py-2 rounded-md border border-red-500/40 bg-red-950/50 text-xs text-red-300 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="h-9 px-4 text-xs font-medium border border-[#3F3F46] bg-[#18181B] rounded-md text-[#D4D4D8] hover:text-[#FAFAFA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 text-xs font-semibold bg-[#F97316] text-[#09090B] rounded-md hover:bg-[#FB923C] inline-flex items-center gap-1.5 disabled:opacity-50"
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
