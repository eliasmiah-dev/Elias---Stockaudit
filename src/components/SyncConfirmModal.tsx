import React from 'react';
import { X, ShieldCheck, Loader2, AlertTriangle } from 'lucide-react';
import {
  ColumnMap,
  FormulaProtectionMap,
  InventoryItem,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';

interface SyncConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isSyncing: boolean;
  spreadsheetName: string;
  sheetTitle: string;
  dirtyItems: InventoryItem[];
  columnMap: ColumnMap;
  formulaProtection: FormulaProtectionMap;
  headers: string[];
}

export const SyncConfirmModal: React.FC<SyncConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isSyncing,
  spreadsheetName,
  sheetTitle,
  dirtyItems,
  columnMap,
  formulaProtection,
  headers,
}) => {
  if (!isOpen) return null;

  const colLabel = (idx: number | null, fallback: string) =>
    idx !== null && headers[idx]?.trim() ? headers[idx].trim() : fallback;

  const candidateCols: Array<{
    idx: number | null;
    protected: boolean;
    label: string;
  }> = [
    {
      idx: columnMap.storeStock,
      protected: formulaProtection.storeStock,
      label: colLabel(columnMap.storeStock, 'Store Stock'),
    },
    {
      idx: columnMap.display,
      protected: formulaProtection.display,
      label: colLabel(columnMap.display, 'Display'),
    },
    {
      idx: columnMap.displayShelf,
      protected: formulaProtection.displayShelf,
      label: colLabel(columnMap.displayShelf, 'Display Shelf'),
    },
    {
      idx: columnMap.reject,
      protected: formulaProtection.reject,
      label: colLabel(columnMap.reject, 'Reject'),
    },
    {
      idx: columnMap.physicalStock,
      protected: formulaProtection.physicalStock,
      label: colLabel(columnMap.physicalStock, 'Physical Stock'),
    },
    {
      idx: columnMap.shortOver,
      protected: formulaProtection.shortOver,
      label: colLabel(columnMap.shortOver, 'Short & Over'),
    },
    {
      idx: columnMap.status,
      protected: formulaProtection.status,
      label: colLabel(columnMap.status, 'Status'),
    },
  ];

  const writableCols = candidateCols
    .filter((c) => c.idx !== null && !c.protected)
    .map((c) => c.label);
  const protectedCols = candidateCols
    .filter((c) => c.idx !== null && c.protected)
    .map((c) => c.label);

  const previewItems = dirtyItems.slice(0, 50);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm sync to Google Sheets"
    >
      <div className="bg-[#111114] border border-[#27272A] rounded-lg w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
              Update {dirtyItems.length} row{dirtyItems.length === 1 ? '' : 's'}{' '}
              in Google Sheets?
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">
              {spreadsheetName} · Tab: {sheetTitle}
            </p>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={onClose}
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#27272A] disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Summary info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-md bg-[#18181B] border border-[#27272A]">
              <p className="font-medium text-[#FAFAFA] mb-1">
                Columns to update
              </p>
              <p className="text-[#A1A1AA] leading-relaxed">
                {writableCols.length > 0
                  ? writableCols.join(', ')
                  : 'None mapped'}
              </p>
            </div>
            <div className="p-3.5 rounded-md bg-[#18181B] border border-[#27272A]">
              <p className="font-medium text-[#FAFAFA] mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Protected formula columns (skipped)
              </p>
              <p className="text-[#A1A1AA] leading-relaxed">
                {protectedCols.length > 0
                  ? protectedCols.join(', ')
                  : 'No formula columns detected'}
              </p>
            </div>
          </div>

          {writableCols.length === 0 && (
            <div className="p-3.5 rounded-md border border-amber-500/40 bg-amber-950/40 text-xs text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                No writable columns are mapped. Open Column Mapping to verify
                your sheet columns before syncing.
              </span>
            </div>
          )}

          {/* Diff preview table */}
          <div className="border border-[#27272A] rounded-lg overflow-hidden">
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-[#18181B] sticky top-0 border-b border-[#27272A]">
                  <tr className="text-left text-[#A1A1AA] font-medium">
                    <th className="py-2.5 px-3 whitespace-nowrap">Row</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Barcode</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      Store
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      Display
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      Shelf
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      Reject
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      Physical
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      Short/Over
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F1F23]">
                  {previewItems.map((item) => {
                    const physical = getPhysicalTotal(item);
                    const diff = getShortOver(item);
                    const status = getAuditStatus(item);
                    return (
                      <tr key={item.id} className="hover:bg-[#18181B]">
                        <td className="py-2 px-3 font-mono tabular-nums text-[#71717A]">
                          {item.sheetRowNumber}
                        </td>
                        <td className="py-2 px-3 font-mono text-[#E4E4E7] whitespace-nowrap">
                          {item.barcode || '—'}
                        </td>
                        <td className="py-2 px-3 text-[#FAFAFA] max-w-[200px] truncate">
                          {item.displayName}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#D4D4D8]">
                          {item.storeStock}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#D4D4D8]">
                          {item.display}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#D4D4D8]">
                          {item.displayShelf}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#D4D4D8]">
                          {item.reject}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#FB923C]">
                          {physical}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                            diff < 0
                              ? 'text-red-400'
                              : diff > 0
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                        <td
                          className={`py-2 px-3 whitespace-nowrap font-medium ${
                            status === 'Declined' || status === 'Short'
                              ? 'text-red-400'
                              : status === 'Over'
                                ? 'text-amber-400'
                                : status === 'Match'
                                  ? 'text-emerald-400'
                                  : 'text-[#71717A]'
                          }`}
                        >
                          {status}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {dirtyItems.length > previewItems.length && (
              <div className="px-3 py-2 text-xs text-[#A1A1AA] bg-[#18181B] border-t border-[#27272A]">
                Showing first {previewItems.length} of {dirtyItems.length}{' '}
                modified rows.
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#27272A] bg-[#18181B] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSyncing}
            onClick={onClose}
            className="h-9 px-4 text-xs font-medium border border-[#3F3F46] bg-[#111114] rounded-md text-[#D4D4D8] hover:text-[#FAFAFA] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSyncing || writableCols.length === 0}
            onClick={onConfirm}
            className="h-9 px-4 text-xs font-semibold bg-[#F97316] text-[#09090B] rounded-md hover:bg-[#FB923C] transition-colors inline-flex items-center gap-2 disabled:opacity-50"
          >
            {isSyncing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isSyncing
              ? 'Syncing...'
              : `Confirm Sync (${dirtyItems.length} row${dirtyItems.length === 1 ? '' : 's'})`}
          </button>
        </div>
      </div>
    </div>
  );
};
