import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  RotateCcw,
  Barcode,
  Save,
  Loader2,
} from 'lucide-react';
import {
  InventoryItem,
  StockBucket,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';
import { formatCurrency } from '../lib/inventoryParser';

type SortKey =
  | 'slNo'
  | 'displayName'
  | 'salesPrice'
  | 'quantityOnHand'
  | 'physical'
  | 'shortOver';

interface InventoryTableProps {
  items: InventoryItem[];
  onSetBucket: (itemId: string, bucket: StockBucket, value: number) => void;
  onSaveRow?: (itemId: string) => void;
  savingRowIds?: Set<string>;
  onRequestResetRow?: (item: InventoryItem) => void;
  resettingRowIds?: Set<string>;
  onRevertRow: (itemId: string) => void;
  onOpenInScanner: (item: InventoryItem) => void;
  onOpenCountPopup: (item: InventoryItem) => void;
  emptyMessage?: string;
}

const PAGE_SIZE_OPTIONS = [50, 100, 200];

export const InventoryTable: React.FC<InventoryTableProps> = ({
  items,
  onSetBucket,
  onSaveRow,
  savingRowIds,
  onRequestResetRow,
  resettingRowIds,
  onRevertRow,
  onOpenInScanner,
  onOpenCountPopup,
  emptyMessage = 'No inventory rows match your current search or filter.',
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('slNo');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'shortOver' || key === 'quantityOnHand' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const sortedItems = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'slNo') {
        cmp = (Number(a.slNo) || 0) - (Number(b.slNo) || 0);
      } else if (sortKey === 'displayName') {
        cmp = a.displayName.localeCompare(b.displayName);
      } else if (sortKey === 'salesPrice') {
        cmp = a.salesPrice - b.salesPrice;
      } else if (sortKey === 'quantityOnHand') {
        cmp = a.quantityOnHand - b.quantityOnHand;
      } else if (sortKey === 'physical') {
        cmp = getPhysicalTotal(a) - getPhysicalTotal(b);
      } else if (sortKey === 'shortOver') {
        cmp = Math.abs(getShortOver(a)) - Math.abs(getShortOver(b));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [items, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = sortedItems.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const SortHeader: React.FC<{
    label: string;
    colKey: SortKey;
    align?: 'left' | 'right';
    className?: string;
  }> = ({ label, colKey, align = 'left', className = '' }) => (
    <th
      className={`py-2.5 px-1.5 whitespace-nowrap ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => toggleSort(colKey)}
        className={`inline-flex items-center gap-0.5 hover:text-[#0F172A] transition-colors uppercase tracking-wider text-[10px] font-semibold ${
          sortKey === colKey ? 'text-[#EA580C]' : 'text-[#64748B]'
        }`}
      >
        <span>{label}</span>
        <ArrowUpDown className="w-2.5 h-2.5 opacity-70" />
      </button>
    </th>
  );

  const handleNumberInput = (
    itemId: string,
    bucket: StockBucket,
    raw: string
  ) => {
    const parsed = raw === '' ? 0 : Math.max(0, Math.floor(Number(raw) || 0));
    onSetBucket(itemId, bucket, parsed);
  };

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[960px]">
          <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
            <tr>
              <SortHeader label="Sl" colKey="slNo" className="pl-3 pr-1 w-10" />
              <th className="py-2.5 px-1.5 text-left text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-[108px]">
                Barcode
              </th>
              <SortHeader label="Display Name" colKey="displayName" />
              <SortHeader label="Price" colKey="salesPrice" align="right" className="w-14" />
              <SortHeader
                label="On Hand"
                colKey="quantityOnHand"
                align="right"
                className="w-16"
              />
              <th className="py-2.5 px-1 text-right text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-13">
                Store
              </th>
              <th className="py-2.5 px-1 text-right text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-13">
                Disp
              </th>
              <th className="py-2.5 px-1 text-right text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-13">
                Shelf
              </th>
              <th className="py-2.5 px-1 text-right text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-13">
                Rej
              </th>
              <SortHeader
                label="Phys"
                colKey="physical"
                align="right"
                className="w-13"
              />
              <SortHeader
                label="Short/Over"
                colKey="shortOver"
                align="right"
                className="w-[72px]"
              />
              <th className="py-2.5 px-1.5 text-left text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-[72px]">
                Status
              </th>
              <th className="py-2.5 px-1 text-center text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-[62px]">
                Save
              </th>
              <th className="py-2.5 px-1 text-center text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-[66px]">
                Reset
              </th>
              <th className="py-2.5 pr-3 pl-1 text-right text-[#64748B] uppercase tracking-wider text-[10px] font-semibold whitespace-nowrap w-[90px]">
                Action
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F1F5F9]">
            {pagedItems.length === 0 ? (
              <tr>
                <td
                  colSpan={15}
                  className="py-16 text-center text-sm text-[#64748B]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              pagedItems.map((item) => {
                const physical = getPhysicalTotal(item);
                const diff = getShortOver(item);
                const status = getAuditStatus(item);
                return (
                  <tr
                    key={item.id}
                    className={`h-10 transition-colors ${
                      status === 'Declined'
                        ? 'bg-red-50/60 hover:bg-red-50'
                        : item.isDirty
                          ? 'bg-[#FFF7ED] hover:bg-[#FFEDD5]/70'
                          : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="pl-3 pr-1 font-mono tabular-nums text-[#64748B] text-[11px]">
                      {item.slNo}
                    </td>
                    <td className="px-1.5 font-mono text-[10.5px] text-[#334155] whitespace-nowrap max-w-[112px] truncate" title={item.barcode}>
                      <button
                        type="button"
                        onClick={() => onOpenCountPopup(item)}
                        className="hover:text-[#EA580C] hover:underline text-left truncate block w-full"
                      >
                        {item.barcode || (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </button>
                    </td>
                    <td className="px-1.5 max-w-[200px] min-w-[120px]">
                      <button
                        type="button"
                        onClick={() => onOpenCountPopup(item)}
                        title={item.displayName}
                        className="text-left w-full group"
                      >
                        <div className="truncate font-medium text-[#0F172A] group-hover:text-[#EA580C]">
                          {item.displayName}
                        </div>
                        <div className="text-[10.5px] text-[#64748B] truncate">
                          {item.category}
                          {item.sessionChanged && (
                            <span className="text-[#EA580C] font-semibold">
                              {' '}
                              · Scanned
                            </span>
                          )}
                          {item.declineNote ? ` · ${item.declineNote}` : ''}
                          {item.isDirty ? ' · Edited' : ''}
                        </div>
                      </button>
                    </td>
                    <td className="px-1.5 text-right font-mono tabular-nums text-[#64748B] whitespace-nowrap text-[11px]">
                      {item.salesPrice > 0 ? formatCurrency(item.salesPrice) : '—'}
                    </td>
                    <td className="px-1.5 text-right font-mono tabular-nums font-semibold text-[#0F172A]">
                      {item.quantityOnHand}
                    </td>

                    {/* Inline editable bucket inputs */}
                    {(
                      ['storeStock', 'display', 'displayShelf', 'reject'] as StockBucket[]
                    ).map((bucket) => (
                      <td key={bucket} className="px-0.5 py-1">
                        <input
                          type="number"
                          min={0}
                          value={
                            item[bucket] === 0 && !item.hasCountInput
                              ? ''
                              : item[bucket]
                          }
                          placeholder="0"
                          aria-label={`${bucket} for ${item.displayName}`}
                          onChange={(e) =>
                            handleNumberInput(item.id, bucket, e.target.value)
                          }
                          className="w-12 h-7 px-1 text-right font-mono tabular-nums text-[11px] border border-[#D1D5DB] rounded bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C] ml-auto block"
                        />
                      </td>
                    ))}

                    <td
                      className={`px-1.5 text-right font-mono tabular-nums font-bold ${
                        status === 'Match'
                          ? 'text-emerald-700'
                          : 'text-[#EA580C]'
                      }`}
                    >
                      {physical}
                    </td>
                    <td className="px-1.5 text-right whitespace-nowrap">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded font-mono tabular-nums font-semibold text-[11px] ${
                          diff < 0
                            ? 'bg-red-50 text-red-700'
                            : diff > 0
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {diff > 0 ? `+${diff}` : diff}
                      </span>
                    </td>
                    <td className="px-1.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          status === 'Declined' || status === 'Short'
                            ? 'text-red-700'
                            : status === 'Over'
                              ? 'text-amber-700'
                              : status === 'Match'
                                ? 'text-emerald-700'
                                : 'text-[#64748B]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            status === 'Declined' || status === 'Short'
                              ? 'bg-red-500'
                              : status === 'Over'
                                ? 'bg-amber-500'
                                : status === 'Match'
                                  ? 'bg-emerald-500'
                                  : 'bg-[#CBD5E1]'
                          }`}
                        />
                        {status}
                      </span>
                    </td>
                    <td className="px-1 text-center whitespace-nowrap">
                      {onSaveRow && (
                        <button
                          type="button"
                          disabled={savingRowIds?.has(item.id)}
                          onClick={() => onSaveRow(item.id)}
                          title="Save this row to Google Sheets"
                          className={`h-7 px-2 text-[11px] font-semibold rounded inline-flex items-center gap-1 transition-colors disabled:opacity-60 ${
                            item.isDirty
                              ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                              : 'border border-[#D1D5DB] bg-white text-[#475569] hover:border-[#EA580C] hover:text-[#EA580C]'
                          }`}
                        >
                          {savingRowIds?.has(item.id) ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Save className="w-3 h-3" />
                          )}
                          {savingRowIds?.has(item.id) ? '...' : 'Save'}
                        </button>
                      )}
                    </td>
                    <td className="px-1 text-center whitespace-nowrap">
                      {onRequestResetRow && (
                        <button
                          type="button"
                          disabled={resettingRowIds?.has(item.id)}
                          onClick={() => onRequestResetRow(item)}
                          title="Reset this row to 0 (password required)"
                          className="h-7 px-2 text-[11px] font-semibold rounded inline-flex items-center gap-1 border border-red-200 bg-white text-red-600 hover:bg-red-50 hover:border-red-300 transition-colors disabled:opacity-60"
                        >
                          {resettingRowIds?.has(item.id) ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3 h-3" />
                          )}
                          {resettingRowIds?.has(item.id) ? '...' : 'Reset'}
                        </button>
                      )}
                    </td>
                    <td className="pr-3 pl-1 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenCountPopup(item)}
                          className="h-7 px-2 text-[11px] font-semibold border border-[#D1D5DB] bg-white rounded text-[#0F172A] hover:border-[#EA580C] hover:text-[#EA580C] transition-colors"
                        >
                          Count
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInScanner(item)}
                          className="p-1 text-[#64748B] hover:text-[#EA580C] rounded hover:bg-[#FFF7ED]"
                          title="Open in scanner view"
                          aria-label="Open in scanner view"
                        >
                          <Barcode className="w-3.5 h-3.5" />
                        </button>
                        {item.isDirty && (
                          <button
                            type="button"
                            onClick={() => onRevertRow(item.id)}
                            className="p-1 text-[#64748B] hover:text-red-600 rounded hover:bg-red-50"
                            title="Revert row changes"
                            aria-label="Revert row changes"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-[#E5E7EB] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums">
            {sortedItems.length === 0
              ? '0 items'
              : `${(safePage - 1) * pageSize + 1}–${Math.min(
                  safePage * pageSize,
                  sortedItems.length
                )} of ${sortedItems.length.toLocaleString()}`}
          </span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Rows per page"
            className="h-7 px-2 border border-[#D1D5DB] rounded bg-white text-[#0F172A] text-xs focus:outline-none focus:border-[#EA580C]"
          >
            {PAGE_SIZE_OPTIONS.map((sz) => (
              <option key={sz} value={sz}>
                {sz} / page
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-7 px-2 border border-[#D1D5DB] bg-white rounded text-[#0F172A] disabled:opacity-40 hover:border-[#EA580C] inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="font-mono tabular-nums px-1 text-[#334155] font-medium">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-7 px-2 border border-[#D1D5DB] bg-white rounded text-[#0F172A] disabled:opacity-40 hover:border-[#EA580C] inline-flex items-center gap-1"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
