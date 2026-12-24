import React from 'react';
import { X, ShieldCheck, RefreshCw } from 'lucide-react';

interface AutoSyncConfirmModalProps {
  isOpen: boolean;
  spreadsheetName: string;
  sheetTitle: string;
  protectedFormulaLabels: string[];
  onConfirm: () => void;
  onClose: () => void;
}

export const AutoSyncConfirmModal: React.FC<AutoSyncConfirmModalProps> = ({
  isOpen,
  spreadsheetName,
  sheetTitle,
  protectedFormulaLabels,
  onConfirm,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Enable Auto-Sync to Google Sheets"
    >
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <RefreshCw className="w-4 h-4 text-[#EA580C] shrink-0" />
            <h2 className="font-display text-base font-bold text-[#0F172A] truncate">
              Turn On Auto-Sync to Sheet?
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

        <div className="p-6 space-y-4 text-xs text-[#475569] leading-relaxed">
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] space-y-1">
            <p className="font-semibold text-[#0F172A] truncate">
              {spreadsheetName}
            </p>
            <p className="text-[#64748B]">Tab: {sheetTitle}</p>
          </div>

          <p>
            While Auto-Sync is turned on, every barcode scan, manual entry,{' '}
            <strong className="text-[#0F172A]">Match</strong>, and{' '}
            <strong className="text-[#0F172A]">Decline</strong> will
            automatically update that row in your Google Sheet. Clicking{' '}
            <strong className="text-[#0F172A]">Cancel</strong> on an item will
            revert that row back to its original value in the sheet as well.
          </p>

          <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>
              {protectedFormulaLabels.length > 0
                ? `Protected formula columns (${protectedFormulaLabels.join(
                    ', '
                  )}) will never be overwritten.`
                : 'Any detected formula columns remain protected and untouched.'}
            </span>
          </div>

          <p className="text-[11px] text-[#64748B]">
            You can switch Auto-Sync off anytime using the toggle switch.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F1F5F9]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] transition-colors"
          >
            Turn On Auto-Sync
          </button>
        </div>
      </div>
    </div>
  );
};
