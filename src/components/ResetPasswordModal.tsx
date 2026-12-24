import React, { useEffect, useState } from 'react';
import {
  RotateCcw,
  KeyRound,
  X,
  AlertCircle,
  AlertTriangle,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  InventoryItem,
  getAuditStatus,
  getPhysicalTotal,
} from '../types/inventory';
import {
  hasResetPassword,
  setResetPassword,
  verifyResetPassword,
} from '../lib/resetPassword';

interface ResetPasswordModalProps {
  isOpen: boolean;
  /** Item to reset once password is verified; null for Reset All or password setup/change. */
  targetItem: InventoryItem | null;
  /** When true, confirming resets all counted/edited items using the same single Reset Password. */
  isResetAll?: boolean;
  /** Number of rows that currently have counts, decisions, or unsaved edits. */
  resetAllCount?: number;
  /** Total number of SKUs loaded in the active sheet. */
  totalSkuCount?: number;
  onClose: () => void;
  onConfirmReset: (itemId: string) => void;
  onConfirmResetAll?: () => void;
  onOpenPasswordSettings?: () => void;
  onPasswordSaved?: (message: string) => void;
}

type ModalMode = 'confirm-reset' | 'setup' | 'change';

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  isOpen,
  targetItem,
  isResetAll = false,
  resetAllCount = 0,
  totalSkuCount = 0,
  onClose,
  onConfirmReset,
  onConfirmResetAll,
  onOpenPasswordSettings,
  onPasswordSaved,
}) => {
  const [mode, setMode] = useState<ModalMode>('confirm-reset');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const hasResetTarget = isResetAll || targetItem !== null;

  useEffect(() => {
    if (!isOpen) return;
    const configured = hasResetPassword();
    if (!configured) {
      setMode('setup');
    } else if (isResetAll || targetItem) {
      setMode('confirm-reset');
    } else {
      setMode('change');
    }
    setCurrentPassword('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setIsBusy(false);
  }, [isOpen, targetItem, isResetAll]);

  if (!isOpen) return null;

  const executeResetAction = () => {
    if (isResetAll) {
      onConfirmResetAll?.();
    } else if (targetItem) {
      onConfirmReset(targetItem.id);
    }
  };

  const handleConfirmResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasResetTarget) return;
    setError(null);

    const trimmed = password.trim();
    if (!trimmed) {
      setError('Enter the reset password to continue.');
      return;
    }

    setIsBusy(true);
    try {
      const ok = await verifyResetPassword(trimmed);
      if (!ok) {
        setError('Incorrect reset password. Please try again.');
        return;
      }
      executeResetAction();
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = password.trim();
    const trimmedConfirm = confirmPassword.trim();
    if (trimmed.length < 4) {
      setError('Reset password must be at least 4 characters.');
      return;
    }
    if (trimmed !== trimmedConfirm) {
      setError('Passwords do not match.');
      return;
    }

    setIsBusy(true);
    try {
      await setResetPassword(trimmed);
      if (isResetAll) {
        onPasswordSaved?.('Reset password saved. All counts reset.');
        onConfirmResetAll?.();
      } else if (targetItem) {
        onPasswordSaved?.('Reset password saved. Row reset completed.');
        onConfirmReset(targetItem.id);
      } else {
        onPasswordSaved?.('Reset password saved.');
      }
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  const handleChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cur = currentPassword.trim();
    const next = password.trim();
    const nextConfirm = confirmPassword.trim();

    if (!cur) {
      setError('Enter your current reset password.');
      return;
    }
    if (next.length < 4) {
      setError('New reset password must be at least 4 characters.');
      return;
    }
    if (next !== nextConfirm) {
      setError('New passwords do not match.');
      return;
    }

    setIsBusy(true);
    try {
      const ok = await verifyResetPassword(cur);
      if (!ok) {
        setError('Current reset password is incorrect.');
        return;
      }
      await setResetPassword(next);
      onPasswordSaved?.('Reset password updated.');
      if (hasResetTarget) {
        setMode('confirm-reset');
        setCurrentPassword('');
        setPassword('');
        setConfirmPassword('');
      } else {
        onClose();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const title =
    mode === 'confirm-reset'
      ? isResetAll
        ? 'Reset All Items with Password'
        : 'Reset Item with Password'
      : mode === 'setup'
        ? 'Set Reset Password'
        : 'Change Reset Password';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'confirm-reset' ? (
              <RotateCcw className="w-4 h-4 shrink-0 text-red-600" strokeWidth={2} />
            ) : (
              <KeyRound className="w-4 h-4 shrink-0 text-[#EA580C]" strokeWidth={2} />
            )}
            <h2 className="font-display text-base font-bold text-[#0F172A] truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isResetAll ? (
          <div className="mx-6 mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <p className="font-semibold text-red-800">
                Reset all counted &amp; edited items ({resetAllCount.toLocaleString()} of{' '}
                {totalSkuCount.toLocaleString()} SKUs)
              </p>
              <p className="text-red-700 leading-relaxed">
                Uses the same single Reset Password for both individual Reset and
                Reset All. All Store, Display, Shelf, and Reject values will go back
                to <strong>0</strong>.
              </p>
            </div>
          </div>
        ) : targetItem ? (
          <div className="mx-6 mt-5 p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-[#0F172A] truncate">
                  {targetItem.displayName}
                </p>
                <p className="text-[#64748B] font-mono text-[11px]">
                  SL #{targetItem.slNo}
                  {targetItem.barcode ? ` · ${targetItem.barcode}` : ''}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 font-semibold text-[10px] shrink-0">
                {getAuditStatus(targetItem)}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 pt-1 border-t border-[#E5E7EB] text-center font-mono tabular-nums text-[11px]">
              <div>
                <span className="block text-[9px] uppercase text-[#64748B]">Store</span>
                <span className="font-semibold text-[#0F172A]">{targetItem.storeStock}</span>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-[#64748B]">Disp</span>
                <span className="font-semibold text-[#0F172A]">{targetItem.display}</span>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-[#64748B]">Shelf</span>
                <span className="font-semibold text-[#0F172A]">{targetItem.displayShelf}</span>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-[#64748B]">Rej</span>
                <span className="font-semibold text-[#0F172A]">{targetItem.reject}</span>
              </div>
              <div>
                <span className="block text-[9px] uppercase text-[#64748B]">Total</span>
                <span className="font-bold text-[#EA580C]">
                  {getPhysicalTotal(targetItem)}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {mode === 'confirm-reset' && hasResetTarget && (
          <form onSubmit={handleConfirmResetSubmit} className="p-6 pt-4 space-y-4">
            <p className="text-xs text-[#475569] leading-relaxed">
              {isResetAll ? (
                <>
                  This will reset all counted/edited rows back to{' '}
                  <span className="font-semibold text-[#0F172A]">0</span>, set their
                  status to <span className="font-semibold text-[#0F172A]">Pending</span>,
                  clear the recent scan log, and sync the reset rows to Google Sheets
                  if connected.
                </>
              ) : (
                <>
                  This will reset Store, Display, Shelf, and Reject counts back to{' '}
                  <span className="font-semibold text-[#0F172A]">0</span>, clear the
                  status to <span className="font-semibold text-[#0F172A]">Pending</span>,
                  and sync the change to Google Sheets if connected.
                </>
              )}
            </p>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#334155]">
                  Reset Password
                </label>
                <div className="flex items-center gap-3">
                  {onOpenPasswordSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPasswordSettings();
                      }}
                      className="text-[11px] font-medium text-[#64748B] hover:text-[#EA580C] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setCurrentPassword('');
                      setPassword('');
                      setConfirmPassword('');
                      setMode('change');
                    }}
                    className="text-[11px] font-medium text-[#EA580C] hover:underline"
                  >
                    Change password
                  </button>
                </div>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter reset password"
                  className="w-full h-10 pl-3 pr-10 text-sm border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-red-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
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
                onClick={onClose}
                className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isResetAll ? 'Confirm Reset All' : 'Confirm Reset'}
              </button>
            </div>
          </form>
        )}

        {mode === 'setup' && (
          <form onSubmit={handleSetupSubmit} className="p-6 pt-4 space-y-4">
            <div className="flex items-start gap-2.5 text-xs text-[#475569] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p>
                {isResetAll
                  ? 'Create a single Reset Password used for both row Reset and Reset All. Saving will also reset all counted/edited items to 0.'
                  : targetItem
                    ? 'Create a Reset Password first so nobody can accidentally reset counts. Saving will also reset this row to 0.'
                    : 'Create a single Reset Password stored securely as a salted hash in this browser. It protects both row Reset and Reset All.'}
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  New Reset Password (min 4 characters)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full h-9 pl-3 pr-9 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Confirm Reset Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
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
                onClick={onClose}
                className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {isResetAll
                  ? 'Save Password & Reset All'
                  : targetItem
                    ? 'Save Password & Reset'
                    : 'Save Password'}
              </button>
            </div>
          </form>
        )}

        {mode === 'change' && (
          <form onSubmit={handleChangeSubmit} className="p-6 pt-4 space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Current Reset Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  New Reset Password (min 4 characters)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full h-9 pl-3 pr-9 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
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
                onClick={() => {
                  if (hasResetTarget) {
                    setError(null);
                    setPassword('');
                    setConfirmPassword('');
                    setMode('confirm-reset');
                  } else {
                    onClose();
                  }
                }}
                className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
              >
                {hasResetTarget ? 'Back' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Update Password
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
