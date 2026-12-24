import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Lock,
  Unlock,
  X,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import { LockedSheetConfig } from '../types/inventory';
import {
  clearResetPassword,
  hasResetPassword,
  setResetPassword,
  verifyResetPassword,
} from '../lib/resetPassword';
import { hashPin, verifyPin } from '../lib/sheetLock';

export type PasswordSettingsTab = 'reset' | 'lock';

interface PasswordSettingsModalProps {
  isOpen: boolean;
  initialTab?: PasswordSettingsTab;
  accountEmail: string;
  lockedConfig: LockedSheetConfig | null;
  hasActiveSheet: boolean;
  onClose: () => void;
  onUpdateLockPin: (pinHash: string | null) => void;
  onUnlockSheet: () => void;
  onOpenLockSheetModal: () => void;
  onNotice: (kind: 'success' | 'error', message: string) => void;
}

export const PasswordSettingsModal: React.FC<PasswordSettingsModalProps> = ({
  isOpen,
  initialTab = 'reset',
  accountEmail,
  lockedConfig,
  hasActiveSheet,
  onClose,
  onUpdateLockPin,
  onUnlockSheet,
  onOpenLockSheetModal,
  onNotice,
}) => {
  const [tab, setTab] = useState<PasswordSettingsTab>(initialTab);
  const [resetConfigured, setResetConfigured] = useState(false);

  // Reset Password tab state
  const [resetSubMode, setResetSubMode] = useState<'change' | 'forgot'>('change');
  const [curResetPw, setCurResetPw] = useState('');
  const [newResetPw, setNewResetPw] = useState('');
  const [confirmResetPw, setConfirmResetPw] = useState('');
  const [resetEmailVerify, setResetEmailVerify] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  // Sheet Lock PIN tab state
  const [lockSubMode, setLockSubMode] = useState<'change' | 'forgot'>('change');
  const [curLockPin, setCurLockPin] = useState('');
  const [newLockPin, setNewLockPin] = useState('');
  const [confirmLockPin, setConfirmLockPin] = useState('');
  const [lockEmailVerify, setLockEmailVerify] = useState('');
  const [showLockPin, setShowLockPin] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockBusy, setLockBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setResetConfigured(hasResetPassword());
    setResetSubMode('change');
    setCurResetPw('');
    setNewResetPw('');
    setConfirmResetPw('');
    setResetEmailVerify('');
    setShowResetPw(false);
    setResetError(null);

    setLockSubMode('change');
    setCurLockPin('');
    setNewLockPin('');
    setConfirmLockPin('');
    setLockEmailVerify('');
    setShowLockPin(false);
    setLockError(null);
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const emailMatches = (input: string) =>
    accountEmail.trim() !== '' &&
    input.trim().toLowerCase() === accountEmail.trim().toLowerCase();

  // --- Reset Password handlers ---
  const handleSaveResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);

    const next = newResetPw.trim();
    const confirm = confirmResetPw.trim();

    if (resetConfigured) {
      if (!curResetPw.trim()) {
        setResetError('Enter your current reset password.');
        return;
      }
    }
    if (next.length < 4) {
      setResetError('Reset password must be at least 4 characters.');
      return;
    }
    if (next !== confirm) {
      setResetError('Passwords do not match.');
      return;
    }

    setResetBusy(true);
    try {
      if (resetConfigured) {
        const ok = await verifyResetPassword(curResetPw.trim());
        if (!ok) {
          setResetError('Current reset password is incorrect.');
          return;
        }
      }
      await setResetPassword(next);
      setResetConfigured(true);
      setCurResetPw('');
      setNewResetPw('');
      setConfirmResetPw('');
      onNotice(
        'success',
        resetConfigured ? 'Reset password updated.' : 'Reset password saved.'
      );
    } finally {
      setResetBusy(false);
    }
  };

  const handleForgotResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);

    if (!emailMatches(resetEmailVerify)) {
      setResetError('Type your signed-in Google email exactly to verify.');
      return;
    }

    const next = newResetPw.trim();
    const confirm = confirmResetPw.trim();

    if (next.length > 0) {
      if (next.length < 4) {
        setResetError('New reset password must be at least 4 characters.');
        return;
      }
      if (next !== confirm) {
        setResetError('New passwords do not match.');
        return;
      }
    }

    setResetBusy(true);
    try {
      if (next.length > 0) {
        await setResetPassword(next);
        setResetConfigured(true);
        onNotice('success', 'Forgotten Reset Password replaced with your new password.');
      } else {
        clearResetPassword();
        setResetConfigured(false);
        onNotice('success', 'Reset Password cleared. You will set a new one on next Reset.');
      }
      setResetEmailVerify('');
      setNewResetPw('');
      setConfirmResetPw('');
      setResetSubMode('change');
    } finally {
      setResetBusy(false);
    }
  };

  // --- Sheet Lock PIN handlers ---
  const handleSaveLockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockError(null);
    if (!lockedConfig) return;

    const hasPin = Boolean(lockedConfig.pinHash);
    const next = newLockPin.trim();
    const confirm = confirmLockPin.trim();

    if (hasPin && !curLockPin.trim()) {
      setLockError('Enter your current Sheet Lock PIN.');
      return;
    }
    if (next.length < 4 || next.length > 6 || !/^\d+$/.test(next)) {
      setLockError('Sheet Lock PIN must be 4 to 6 digits.');
      return;
    }
    if (next !== confirm) {
      setLockError('PINs do not match.');
      return;
    }

    setLockBusy(true);
    try {
      if (hasPin) {
        const ok = await verifyPin(curLockPin.trim(), lockedConfig.pinHash);
        if (!ok) {
          setLockError('Current Sheet Lock PIN is incorrect.');
          return;
        }
      }
      const pinHash = await hashPin(next);
      onUpdateLockPin(pinHash);
      setCurLockPin('');
      setNewLockPin('');
      setConfirmLockPin('');
      onNotice(
        'success',
        hasPin ? 'Sheet Lock PIN updated.' : 'Sheet Lock PIN added.'
      );
    } finally {
      setLockBusy(false);
    }
  };

  const handleForgotLockPin = async (
    e: React.FormEvent,
    action: 'replace' | 'unlock'
  ) => {
    e.preventDefault();
    setLockError(null);
    if (!lockedConfig) return;

    if (!emailMatches(lockEmailVerify)) {
      setLockError('Type your signed-in Google email exactly to verify.');
      return;
    }

    if (action === 'unlock') {
      onUnlockSheet();
      setLockEmailVerify('');
      setNewLockPin('');
      setConfirmLockPin('');
      setLockSubMode('change');
      return;
    }

    const next = newLockPin.trim();
    const confirm = confirmLockPin.trim();
    if (next.length < 4 || next.length > 6 || !/^\d+$/.test(next)) {
      setLockError('New Sheet Lock PIN must be 4 to 6 digits.');
      return;
    }
    if (next !== confirm) {
      setLockError('New PINs do not match.');
      return;
    }

    setLockBusy(true);
    try {
      const pinHash = await hashPin(next);
      onUpdateLockPin(pinHash);
      setLockEmailVerify('');
      setNewLockPin('');
      setConfirmLockPin('');
      setLockSubMode('change');
      onNotice('success', 'Forgotten Sheet Lock PIN replaced with your new PIN.');
    } finally {
      setLockBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Password Settings"
    >
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <KeyRound className="w-4 h-4 shrink-0 text-[#EA580C]" strokeWidth={2} />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#0F172A] truncate">
                Password Settings
              </h2>
              <p className="text-[11px] text-[#64748B] truncate">
                Manage or recover your Reset Password and Sheet Lock PIN
              </p>
            </div>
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

        {/* Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 p-1 bg-[#F1F5F9] border border-[#E5E7EB] rounded-lg gap-1">
            <button
              type="button"
              onClick={() => setTab('reset')}
              className={`py-2 px-3 text-xs font-semibold rounded-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'reset'
                  ? 'bg-white text-[#EA580C] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Password
            </button>
            <button
              type="button"
              onClick={() => setTab('lock')}
              className={`py-2 px-3 text-xs font-semibold rounded-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'lock'
                  ? 'bg-white text-[#EA580C] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              Sheet Lock PIN
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-6 pt-5">
          {tab === 'reset' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 ${
                      resetConfigured ? 'text-emerald-600' : 'text-[#94A3B8]'
                    }`}
                  />
                  <span className="font-medium text-[#0F172A] truncate">
                    Status:{' '}
                    <span
                      className={
                        resetConfigured
                          ? 'text-emerald-700 font-semibold'
                          : 'text-[#64748B]'
                      }
                    >
                      {resetConfigured ? 'Active (protects Reset & Reset All)' : 'Not set yet'}
                    </span>
                  </span>
                </div>
                {resetConfigured && (
                  <button
                    type="button"
                    onClick={() => {
                      setResetError(null);
                      setResetSubMode((prev) =>
                        prev === 'change' ? 'forgot' : 'change'
                      );
                    }}
                    className="text-[11px] font-semibold text-[#EA580C] hover:underline shrink-0"
                  >
                    {resetSubMode === 'change' ? 'Forgot password?' : 'Back to change'}
                  </button>
                )}
              </div>

              {resetSubMode === 'change' || !resetConfigured ? (
                <form onSubmit={handleSaveResetPassword} className="space-y-3">
                  {resetConfigured && (
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Current Reset Password
                      </label>
                      <input
                        type={showResetPw ? 'text' : 'password'}
                        value={curResetPw}
                        onChange={(e) => setCurResetPw(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        {resetConfigured ? 'New Password' : 'Set Password'} (min 4)
                      </label>
                      <div className="relative">
                        <input
                          type={showResetPw ? 'text' : 'password'}
                          value={newResetPw}
                          onChange={(e) => setNewResetPw(e.target.value)}
                          placeholder="Min 4 characters"
                          className="w-full h-9 pl-3 pr-9 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetPw((p) => !p)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                          aria-label={showResetPw ? 'Hide password' : 'Show password'}
                        >
                          {showResetPw ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Confirm Password
                      </label>
                      <input
                        type={showResetPw ? 'text' : 'password'}
                        value={confirmResetPw}
                        onChange={(e) => setConfirmResetPw(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  </div>

                  {resetError && (
                    <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{resetError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={resetBusy}
                      className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {resetConfigured ? 'Update Reset Password' : 'Save Reset Password'}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleForgotResetPassword} className="space-y-3">
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Forgot your Reset Password? Confirm your signed-in Google email (
                    <span className="font-semibold text-[#0F172A]">{accountEmail}</span>
                    ) to set a new password or clear the old one.
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-[#334155] mb-1">
                      Confirm Signed-in Email
                    </label>
                    <input
                      type="email"
                      autoFocus
                      value={resetEmailVerify}
                      onChange={(e) => setResetEmailVerify(e.target.value)}
                      placeholder={accountEmail}
                      className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        New Password (optional)
                      </label>
                      <input
                        type={showResetPw ? 'text' : 'password'}
                        value={newResetPw}
                        onChange={(e) => setNewResetPw(e.target.value)}
                        placeholder="Leave blank to clear"
                        className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type={showResetPw ? 'text' : 'password'}
                        value={confirmResetPw}
                        onChange={(e) => setConfirmResetPw(e.target.value)}
                        disabled={!newResetPw.trim()}
                        placeholder="Repeat password"
                        className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] disabled:bg-[#F1F5F9] disabled:opacity-60 focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  </div>

                  {resetError && (
                    <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{resetError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResetError(null);
                        setResetSubMode('change');
                      }}
                      className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetBusy}
                      className="h-9 px-4 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      {newResetPw.trim() ? 'Reset & Save New' : 'Clear Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!lockedConfig ? (
                <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] text-xs space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Unlock className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#0F172A]">
                        Sheet is currently unlocked
                      </p>
                      <p className="text-[#64748B] mt-0.5 leading-relaxed">
                        No Sheet Lock PIN is active right now. Lock the active sheet
                        to protect it with a 4–6 digit PIN.
                      </p>
                    </div>
                  </div>
                  {hasActiveSheet && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLockSheetModal();
                        }}
                        className="h-8 px-3.5 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Lock Active Sheet
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#9A3412] truncate">
                        {lockedConfig.spreadsheetName}
                      </p>
                      <p className="text-[11px] text-[#C2410C] truncate">
                        Tab: {lockedConfig.sheetTitle} ·{' '}
                        {lockedConfig.pinHash ? 'PIN protected' : 'Locked without PIN'}
                      </p>
                    </div>
                    {lockedConfig.pinHash && (
                      <button
                        type="button"
                        onClick={() => {
                          setLockError(null);
                          setLockSubMode((prev) =>
                            prev === 'change' ? 'forgot' : 'change'
                          );
                        }}
                        className="text-[11px] font-semibold text-[#EA580C] hover:underline shrink-0"
                      >
                        {lockSubMode === 'change' ? 'Forgot PIN?' : 'Back to change'}
                      </button>
                    )}
                  </div>

                  {lockSubMode === 'change' || !lockedConfig.pinHash ? (
                    <form onSubmit={handleSaveLockPin} className="space-y-3">
                      {lockedConfig.pinHash && (
                        <div>
                          <label className="block text-xs font-semibold text-[#334155] mb-1">
                            Current PIN
                          </label>
                          <input
                            type={showLockPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={6}
                            value={curLockPin}
                            onChange={(e) => setCurLockPin(e.target.value)}
                            placeholder="Enter current PIN"
                            className="w-full h-9 px-3 font-mono tracking-widest text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                          />
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#334155] mb-1">
                            {lockedConfig.pinHash ? 'New PIN' : 'Add PIN'} (4–6 digits)
                          </label>
                          <div className="relative">
                            <input
                              type={showLockPin ? 'text' : 'password'}
                              inputMode="numeric"
                              maxLength={6}
                              value={newLockPin}
                              onChange={(e) => setNewLockPin(e.target.value)}
                              placeholder="4–6 digits"
                              className="w-full h-9 pl-3 pr-9 font-mono tracking-widest text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowLockPin((p) => !p)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                              aria-label={showLockPin ? 'Hide PIN' : 'Show PIN'}
                            >
                              {showLockPin ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#334155] mb-1">
                            Confirm PIN
                          </label>
                          <input
                            type={showLockPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={6}
                            value={confirmLockPin}
                            onChange={(e) => setConfirmLockPin(e.target.value)}
                            placeholder="Repeat PIN"
                            className="w-full h-9 px-3 font-mono tracking-widest text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                          />
                        </div>
                      </div>

                      {lockError && (
                        <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{lockError}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={onClose}
                          className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
                        >
                          Close
                        </button>
                        <button
                          type="submit"
                          disabled={lockBusy}
                          className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          {lockedConfig.pinHash ? 'Update PIN' : 'Save PIN'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form
                      onSubmit={(e) => handleForgotLockPin(e, 'replace')}
                      className="space-y-3"
                    >
                      <p className="text-xs text-[#475569] leading-relaxed">
                        Forgot your Sheet Lock PIN? Confirm your signed-in Google email (
                        <span className="font-semibold text-[#0F172A]">{accountEmail}</span>
                        ) to set a new PIN or unlock the sheet.
                      </p>
                      <div>
                        <label className="block text-xs font-semibold text-[#334155] mb-1">
                          Confirm Signed-in Email
                        </label>
                        <input
                          type="email"
                          autoFocus
                          value={lockEmailVerify}
                          onChange={(e) => setLockEmailVerify(e.target.value)}
                          placeholder={accountEmail}
                          className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#334155] mb-1">
                            New PIN (4–6 digits)
                          </label>
                          <input
                            type={showLockPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={6}
                            value={newLockPin}
                            onChange={(e) => setNewLockPin(e.target.value)}
                            placeholder="4–6 digits"
                            className="w-full h-9 px-3 font-mono tracking-widest text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#334155] mb-1">
                            Confirm New PIN
                          </label>
                          <input
                            type={showLockPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={6}
                            value={confirmLockPin}
                            onChange={(e) => setConfirmLockPin(e.target.value)}
                            placeholder="Repeat PIN"
                            className="w-full h-9 px-3 font-mono tracking-widest text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                          />
                        </div>
                      </div>

                      {lockError && (
                        <div className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center gap-2">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{lockError}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={(e) => handleForgotLockPin(e, 'unlock')}
                          className="h-9 px-3 text-xs font-semibold border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:border-red-300 hover:text-red-600 inline-flex items-center gap-1.5 mr-auto"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          Unlock Sheet
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLockError(null);
                            setLockSubMode('change');
                          }}
                          className="h-9 px-3 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={lockBusy}
                          className="h-9 px-4 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Replace PIN
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
