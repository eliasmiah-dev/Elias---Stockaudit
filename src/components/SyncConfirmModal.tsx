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
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm sync to Google Sheets"
    >
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xl w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Update {dirtyItems.length} row{dirtyItems.length === 1 ? '' : 's'}{' '}
              in Google Sheets?
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 truncate">
              {spreadsheetName} · Tab: {sheetTitle}
            </p>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Summary info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB]">
              <p className="font-semibold text-[#0F172A] mb-1">
                Columns to update
              </p>
              <p className="text-[#475569] leading-relaxed">
                {writableCols.length > 0
                  ? writableCols.join(', ')
                  : 'None mapped'}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200">
              <p className="font-semibold text-emerald-800 mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Protected formula columns (skipped)
              </p>
              <p className="text-emerald-700 leading-relaxed">
                {protectedCols.length > 0
                  ? protectedCols.join(', ')
                  : 'No formula columns detected'}
              </p>
            </div>
          </div>

          {writableCols.length === 0 && (
            <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                No writable columns are mapped. Open Column Mapping to verify
                your sheet columns before syncing.
              </span>
            </div>
          )}

          {/* Diff preview table */}
          <div className="border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-[#F8FAFC] sticky top-0 border-b border-[#E5E7EB]">
                  <tr className="text-left text-[#64748B] uppercase tracking-wide text-[11px] font-semibold">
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
                <tbody className="divide-y divide-[#F1F5F9]">
                  {previewItems.map((item) => {
                    const physical = getPhysicalTotal(item);
                    const diff = getShortOver(item);
                    const status = getAuditStatus(item);
                    return (
                      <tr key={item.id} className="hover:bg-[#FFF7ED]/50">
                        <td className="py-2 px-3 font-mono tabular-nums text-[#64748B]">
                          {item.sheetRowNumber}
                        </td>
                        <td className="py-2 px-3 font-mono text-[#334155] whitespace-nowrap">
                          {item.barcode || '—'}
                        </td>
                        <td className="py-2 px-3 font-medium text-[#0F172A] max-w-[200px] truncate">
                          {item.displayName}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#334155]">
                          {item.storeStock}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#334155]">
                          {item.display}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#334155]">
                          {item.displayShelf}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#334155]">
                          {item.reject}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#EA580C]">
                          {physical}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                            diff < 0
                              ? 'text-red-700'
                              : diff > 0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                        <td
                          className={`py-2 px-3 whitespace-nowrap font-semibold ${
                            status === 'Declined' || status === 'Short'
                              ? 'text-red-700'
                              : status === 'Over'
                                ? 'text-amber-700'
                                : status === 'Match'
                                  ? 'text-emerald-700'
                                  : 'text-[#64748B]'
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
              <div className="px-3 py-2 text-xs text-[#64748B] bg-[#F8FAFC] border-t border-[#E5E7EB]">
                Showing first {previewItems.length} of {dirtyItems.length}{' '}
                modified rows.
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSyncing}
            onClick={onClose}
            className="h-9 px-4 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSyncing || writableCols.length === 0}
            onClick={onConfirm}
            className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] transition-colors inline-flex items-center gap-2 disabled:opacity-50"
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
