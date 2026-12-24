import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  RotateCcw,
  Barcode,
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
  onRevertRow: (itemId: string) => void;
  onOpenInScanner: (item: InventoryItem) => void;
  onOpenCountPopup: (item: InventoryItem) => void;
  emptyMessage?: string;
}

const PAGE_SIZE_OPTIONS = [50, 100, 200];

export const InventoryTable: React.FC<InventoryTableProps> = ({
  items,
  onSetBucket,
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
      className={`py-2.5 px-2.5 whitespace-nowrap ${
        align === 'right' ? 'text-right' : 'text-left'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => toggleSort(colKey)}
        className={`inline-flex items-center gap-1 hover:text-[#FAFAFA] transition-colors ${
          sortKey === colKey ? 'text-[#FB923C]' : 'text-[#A1A1AA]'
        }`}
      >
        <span>{label}</span>
        <ArrowUpDown className="w-3 h-3 opacity-70" />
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
    <div className="bg-[#111114] border border-[#27272A] rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[1060px]">
          <thead className="bg-[#18181B] border-b border-[#27272A] font-medium">
            <tr>
              <SortHeader label="Sl" colKey="slNo" className="pl-4 w-12" />
              <th className="py-2.5 px-2.5 text-left text-[#A1A1AA] whitespace-nowrap w-36">
                Barcode
              </th>
              <SortHeader label="Display Name" colKey="displayName" />
              <SortHeader label="Price" colKey="salesPrice" align="right" className="w-20" />
              <SortHeader
                label="On Hand"
                colKey="quantityOnHand"
                align="right"
                className="w-20"
              />
              <th className="py-2.5 px-2 text-right text-[#A1A1AA] whitespace-nowrap w-20">
                Store
              </th>
              <th className="py-2.5 px-2 text-right text-[#A1A1AA] whitespace-nowrap w-20">
                Display
              </th>
              <th className="py-2.5 px-2 text-right text-[#A1A1AA] whitespace-nowrap w-20">
                Shelf
              </th>
              <th className="py-2.5 px-2 text-right text-[#A1A1AA] whitespace-nowrap w-20">
                Reject
              </th>
              <SortHeader
                label="Physical"
                colKey="physical"
                align="right"
                className="w-20"
              />
              <SortHeader
                label="Short/Over"
                colKey="shortOver"
                align="right"
                className="w-24"
              />
              <th className="py-2.5 px-2.5 text-left text-[#A1A1AA] whitespace-nowrap w-24">
                Status
              </th>
              <th className="py-2.5 pr-4 pl-2 text-right text-[#A1A1AA] whitespace-nowrap w-28">
                Action
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#1F1F23]">
            {pagedItems.length === 0 ? (
              <tr>
                <td
                  colSpan={13}
                  className="py-16 text-center text-sm text-[#A1A1AA]"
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
                        ? 'bg-red-950/25 hover:bg-red-950/40'
                        : item.isDirty
                          ? 'bg-[#F97316]/10 hover:bg-[#F97316]/15'
                          : 'hover:bg-[#18181B]'
                    }`}
                  >
                    <td className="pl-4 pr-2 font-mono tabular-nums text-[#71717A]">
                      {item.slNo}
                    </td>
                    <td className="px-2.5 font-mono text-[11px] text-[#D4D4D8] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenCountPopup(item)}
                        className="hover:text-[#FB923C] hover:underline text-left"
                      >
                        {item.barcode || (
                          <span className="text-[#52525B]">—</span>
                        )}
                      </button>
                    </td>
                    <td className="px-2.5 max-w-[300px]">
                      <button
                        type="button"
                        onClick={() => onOpenCountPopup(item)}
                        className="text-left w-full group"
                      >
                        <div className="truncate font-medium text-[#F4F4F5] group-hover:text-[#FB923C]">
                          {item.displayName}
                        </div>
                        <div className="text-[11px] text-[#71717A] truncate">
                          {item.category}
                          {item.declineNote ? ` · ${item.declineNote}` : ''}
                          {item.isDirty ? ' · Edited' : ''}
                        </div>
                      </button>
                    </td>
                    <td className="px-2.5 text-right font-mono tabular-nums text-[#A1A1AA] whitespace-nowrap">
                      {item.salesPrice > 0 ? formatCurrency(item.salesPrice) : '—'}
                    </td>
                    <td className="px-2.5 text-right font-mono tabular-nums font-medium text-[#FAFAFA]">
                      {item.quantityOnHand}
                    </td>

                    {/* Inline editable bucket inputs */}
                    {(
                      ['storeStock', 'display', 'displayShelf', 'reject'] as StockBucket[]
                    ).map((bucket) => (
                      <td key={bucket} className="px-1.5 py-1">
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
                          className="w-16 h-7 px-1.5 text-right font-mono tabular-nums text-xs border border-[#3F3F46] rounded bg-[#0D0D10] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:border-[#F97316] ml-auto block"
                        />
                      </td>
                    ))}

                    <td className="px-2.5 text-right font-mono tabular-nums font-semibold text-[#FB923C]">
                      {physical}
                    </td>
                    <td
                      className={`px-2.5 text-right font-mono tabular-nums font-semibold ${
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
                      className={`px-2.5 whitespace-nowrap font-medium ${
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
                    <td className="pr-4 pl-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenCountPopup(item)}
                          className="h-7 px-2.5 text-[11px] font-medium border border-[#3F3F46] bg-[#18181B] rounded text-[#F4F4F5] hover:border-[#F97316] hover:text-[#FB923C] transition-colors"
                        >
                          Count
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInScanner(item)}
                          className="p-1 text-[#A1A1AA] hover:text-[#FB923C] rounded hover:bg-[#27272A]"
                          title="Open in scanner view"
                          aria-label="Open in scanner view"
                        >
                          <Barcode className="w-3.5 h-3.5" />
                        </button>
                        {item.isDirty && (
                          <button
                            type="button"
                            onClick={() => onRevertRow(item.id)}
                            className="p-1 text-[#A1A1AA] hover:text-red-400 rounded hover:bg-red-950/50"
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
      <div className="px-4 py-3 border-t border-[#27272A] bg-[#18181B] flex flex-wrap items-center justify-between gap-3 text-xs text-[#A1A1AA]">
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
            className="h-7 px-2 border border-[#3F3F46] rounded bg-[#0D0D10] text-[#FAFAFA] text-xs focus:outline-none focus:border-[#F97316]"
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
            className="h-7 px-2 border border-[#3F3F46] bg-[#111114] rounded text-[#FAFAFA] disabled:opacity-40 hover:border-[#F97316] inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="font-mono tabular-nums px-1 text-[#D4D4D8]">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-7 px-2 border border-[#3F3F46] bg-[#111114] rounded text-[#FAFAFA] disabled:opacity-40 hover:border-[#F97316] inline-flex items-center gap-1"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
