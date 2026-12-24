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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Enable Auto-Sync to Google Sheets"
    >
      <div className="bg-[#111114] border border-[#27272A] rounded-lg w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <RefreshCw className="w-4 h-4 text-[#F97316] shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#FAFAFA] truncate">
              Turn On Auto-Sync to Sheet?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#27272A]"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs text-[#A1A1AA] leading-relaxed">
          <div className="p-3.5 rounded-md bg-[#18181B] border border-[#27272A] space-y-1">
            <p className="font-medium text-[#FAFAFA] truncate">
              {spreadsheetName}
            </p>
            <p className="text-[#A1A1AA]">Tab: {sheetTitle}</p>
          </div>

          <p>
            While Auto-Sync is turned on, every barcode scan, manual entry,{' '}
            <strong className="text-[#FAFAFA]">Match</strong>, and{' '}
            <strong className="text-[#FAFAFA]">Decline</strong> will
            automatically update that row in your Google Sheet. Clicking{' '}
            <strong className="text-[#FAFAFA]">Cancel</strong> on an item will
            revert that row back to its original value in the sheet as well.
          </p>

          <div className="flex items-start gap-2 p-3 rounded-md bg-emerald-950/40 border border-emerald-500/40 text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>
              {protectedFormulaLabels.length > 0
                ? `Protected formula columns (${protectedFormulaLabels.join(
                    ', '
                  )}) will never be overwritten.`
                : 'Any detected formula columns remain protected and untouched.'}
            </span>
          </div>

          <p className="text-[11px] text-[#71717A]">
            You can switch Auto-Sync off anytime using the toggle switch.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-[#27272A] bg-[#18181B] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-xs font-medium border border-[#3F3F46] bg-[#111114] rounded-md text-[#D4D4D8] hover:text-[#FAFAFA] hover:border-[#52525B]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-9 px-4 text-xs font-semibold bg-[#F97316] text-[#09090B] rounded-md hover:bg-[#FB923C] transition-colors"
          >
            Turn On Auto-Sync
          </button>
        </div>
      </div>
    </div>
  );
};
