import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Barcode,
  ClipboardList,
  Download,
  Loader2,
  RotateCcw,
  Save,
  Search,
} from 'lucide-react';
import {
  InventoryItem,
  ScanLogEntry,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';
import { exportAuditReportCsv } from '../lib/inventoryParser';

export type ScannedListScope = 'session' | 'discrepancy' | 'all-counted';
type ScannedSortKey =
  | 'recent'
  | 'slNo'
  | 'displayName'
  | 'quantityOnHand'
  | 'scanQty'
  | 'shortOver'
  | 'status';

interface ScannedSkusListProps {
  items: InventoryItem[];
  scanLog: ScanLogEntry[];
  title?: string;
  defaultScope?: ScannedListScope;
  selectedId?: string | null;
  onSelectItem?: (item: InventoryItem) => void;
  onOpenCountPopup: (item: InventoryItem) => void;
  onOpenInScanner?: (item: InventoryItem) => void;
  onSaveRow?: (itemId: string) => void;
  savingRowIds?: Set<string>;
  onRequestResetRow?: (item: InventoryItem) => void;
  resettingRowIds?: Set<string>;
  onCancelItem: (itemId: string) => void;
}

const STATUS_RANK: Record<string, number> = {
  Short: 0,
  Declined: 1,
  Over: 2,
  Pending: 3,
  Match: 4,
};

export const ScannedSkusList: React.FC<ScannedSkusListProps> = ({
  items,
  scanLog,
  title = 'Scanned SKUs List',
  defaultScope = 'session',
  selectedId = null,
  onSelectItem,
  onOpenCountPopup,
  onOpenInScanner,
  onSaveRow,
  savingRowIds,
  onRequestResetRow,
  resettingRowIds,
  onCancelItem,
}) => {
  const [scope, setScope] = useState<ScannedListScope>(defaultScope);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<ScannedSortKey>('recent');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (key: ScannedSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      if (key === 'scanQty' || key === 'quantityOnHand') {
        setSortDir('desc');
      } else {
        setSortDir('asc');
      }
    }
  };

  const scannedIdsFromLog = useMemo(() => {
    const set = new Set<string>();
    for (const entry of scanLog) set.add(entry.itemId);
    return set;
  }, [scanLog]);

  const scanCountByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of scanLog) {
      map.set(entry.itemId, (map.get(entry.itemId) ?? 0) + 1);
    }
    return map;
  }, [scanLog]);

  const sessionScannedItems = useMemo(() => {
    return items.filter(
      (i) =>
        getPhysicalTotal(i) > 0 &&
        (i.sessionChanged || scannedIdsFromLog.has(i.id))
    );
  }, [items, scannedIdsFromLog]);

  const allCountedItems = useMemo(() => {
    return items.filter((i) => getPhysicalTotal(i) > 0);
  }, [items]);

  const scannedDiscrepancyItems = useMemo(() => {
    return allCountedItems.filter((i) => {
      const diff = getShortOver(i);
      const status = getAuditStatus(i);
      return diff !== 0 || status === 'Declined';
    });
  }, [allCountedItems]);

  const visibleItems = useMemo(() => {
    const base =
      scope === 'session'
        ? sessionScannedItems
        : scope === 'discrepancy'
          ? scannedDiscrepancyItems
          : allCountedItems;
    const q = search.trim().toLowerCase();
    const filtered = !q
      ? [...base]
      : base.filter(
          (i) =>
            i.displayName.toLowerCase().includes(q) ||
            i.barcode.toLowerCase().includes(q) ||
            i.slNo.toLowerCase() === q ||
            i.category.toLowerCase().includes(q)
        );

    filtered.sort((a, b) => {
      if (sortKey === 'recent') {
        const tDiff = (b.lastUpdatedAt ?? 0) - (a.lastUpdatedAt ?? 0);
        if (tDiff !== 0) return tDiff;
        return (Number(a.slNo) || 0) - (Number(b.slNo) || 0);
      }
      let cmp = 0;
      if (sortKey === 'slNo') {
        cmp = (Number(a.slNo) || 0) - (Number(b.slNo) || 0);
      } else if (sortKey === 'displayName') {
        cmp = a.displayName.localeCompare(b.displayName);
      } else if (sortKey === 'quantityOnHand') {
        cmp = a.quantityOnHand - b.quantityOnHand;
      } else if (sortKey === 'scanQty') {
        cmp = getPhysicalTotal(a) - getPhysicalTotal(b);
      } else if (sortKey === 'shortOver') {
        cmp = getShortOver(a) - getShortOver(b);
      } else if (sortKey === 'status') {
        cmp =
          (STATUS_RANK[getAuditStatus(a)] ?? 99) -
          (STATUS_RANK[getAuditStatus(b)] ?? 99);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return filtered;
  }, [
    scope,
    sessionScannedItems,
    scannedDiscrepancyItems,
    allCountedItems,
    search,
    sortKey,
    sortDir,
  ]);

  const totalScanQty = useMemo(
    () => visibleItems.reduce((sum, item) => sum + getPhysicalTotal(item), 0),
    [visibleItems]
  );

  const totalDiscrepancyNet = useMemo(
    () => visibleItems.reduce((sum, item) => sum + getShortOver(item), 0),
    [visibleItems]
  );

  const handleSortSelectChange = (value: string) => {
    if (value === 'recent') {
      setSortKey('recent');
      setSortDir('asc');
    } else if (value === 'short-first') {
      setSortKey('shortOver');
      setSortDir('asc');
    } else if (value === 'over-first') {
      setSortKey('shortOver');
      setSortDir('desc');
    } else if (value === 'scan-desc') {
      setSortKey('scanQty');
      setSortDir('desc');
    } else if (value === 'sl-asc') {
      setSortKey('slNo');
      setSortDir('asc');
    } else if (value === 'name-asc') {
      setSortKey('displayName');
      setSortDir('asc');
    } else if (value === 'status') {
      setSortKey('status');
      setSortDir('asc');
    }
  };

  const sortSelectValue =
    sortKey === 'recent'
      ? 'recent'
      : sortKey === 'shortOver'
        ? sortDir === 'asc'
          ? 'short-first'
          : 'over-first'
        : sortKey === 'scanQty'
          ? 'scan-desc'
          : sortKey === 'slNo'
            ? 'sl-asc'
            : sortKey === 'displayName'
              ? 'name-asc'
              : 'status';

  const handleExportCsv = () => {
    if (visibleItems.length === 0) return;
    const csv = exportAuditReportCsv(visibleItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      scope === 'session'
        ? 'scanned_skus_session.csv'
        : scope === 'discrepancy'
          ? 'scanned_discrepancies.csv'
          : 'counted_skus_all.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const SortHeader: React.FC<{
    label: string;
    colKey: ScannedSortKey;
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

  const tabOrder: Array<{ id: ScannedListScope; label: string; count: number }> =
    defaultScope === 'discrepancy'
      ? [
          {
            id: 'discrepancy',
            label: 'Discrepancies',
            count: scannedDiscrepancyItems.length,
          },
          {
            id: 'session',
            label: 'This Session',
            count: sessionScannedItems.length,
          },
          {
            id: 'all-counted',
            label: 'All Counted',
            count: allCountedItems.length,
          },
        ]
      : [
          {
            id: 'session',
            label: 'This Session',
            count: sessionScannedItems.length,
          },
          {
            id: 'discrepancy',
            label: 'Discrepancies',
            count: scannedDiscrepancyItems.length,
          },
          {
            id: 'all-counted',
            label: 'All Counted',
            count: allCountedItems.length,
          },
        ];

  const hasSaveCol = Boolean(onSaveRow);
  const hasResetCol = Boolean(onRequestResetRow);
  const totalColSpan = 12 + (hasSaveCol ? 1 : 0) + (hasResetCol ? 1 : 0);

  return (
    <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-[#FFF7ED] text-[#EA580C] shrink-0">
            <ClipboardList className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-[#0F172A] truncate">
              {title}
            </h3>
            <p className="text-xs text-[#64748B] font-mono tabular-nums">
              {visibleItems.length.toLocaleString()} SKU
              {visibleItems.length === 1 ? '' : 's'} ·{' '}
              <span className="text-[#EA580C] font-semibold">
                {totalScanQty.toLocaleString()} scan qty
              </span>
              {visibleItems.length > 0 && (
                <>
                  {' '}
                  · Net:{' '}
                  <span
                    className={
                      totalDiscrepancyNet < 0
                        ? 'text-red-700 font-semibold'
                        : totalDiscrepancyNet > 0
                          ? 'text-amber-700 font-semibold'
                          : 'text-emerald-700 font-semibold'
                    }
                  >
                    {totalDiscrepancyNet > 0
                      ? `+${totalDiscrepancyNet}`
                      : totalDiscrepancyNet}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] border border-[#E5E7EB] rounded-md">
            {tabOrder.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScope(tab.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  scope === tab.id
                    ? 'bg-white text-[#EA580C] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          <select
            value={sortSelectValue}
            onChange={(e) => handleSortSelectChange(e.target.value)}
            aria-label="Sort scanned SKUs"
            className="h-8 px-2 text-xs font-medium border border-[#D1D5DB] rounded-md bg-white text-[#0F172A] focus:outline-none focus:border-[#EA580C]"
          >
            <option value="recent">Sort: Recent</option>
            <option value="short-first">Short First</option>
            <option value="over-first">Over First</option>
            <option value="scan-desc">Scan Qty (High)</option>
            <option value="sl-asc">SL No (Asc)</option>
            <option value="name-asc">Name (A–Z)</option>
            <option value="status">Status</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter scanned..."
              className="h-8 pl-8 pr-2.5 text-xs border border-[#D1D5DB] rounded-md bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#EA580C] w-36"
            />
          </div>

          <button
            type="button"
            disabled={visibleItems.length === 0}
            onClick={handleExportCsv}
            className="h-8 px-2.5 text-xs font-semibold border border-[#D1D5DB] bg-white rounded-md text-[#0F172A] hover:border-[#EA580C] hover:text-[#EA580C] inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
        <table className="w-full text-xs border-collapse min-w-[920px]">
          <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-[#64748B] uppercase tracking-wider text-[10px] font-semibold sticky top-0 z-10">
            <tr>
              <SortHeader label="Sl" colKey="slNo" className="pl-3.5 pr-1 w-10" />
              <th className="py-2.5 px-1.5 text-left whitespace-nowrap w-[108px]">
                Barcode
              </th>
              <SortHeader label="Product Name" colKey="displayName" />
              <SortHeader
                label="On Hand"
                colKey="quantityOnHand"
                align="right"
                className="w-16"
              />
              <th className="py-2.5 px-1 text-right whitespace-nowrap w-11">
                Store
              </th>
              <th className="py-2.5 px-1 text-right whitespace-nowrap w-12">
                Disp
              </th>
              <th className="py-2.5 px-1 text-right whitespace-nowrap w-11">
                Shelf
              </th>
              <th className="py-2.5 px-1 text-right whitespace-nowrap w-11">
                Rej
              </th>
              <SortHeader
                label="Scan Qty"
                colKey="scanQty"
                align="right"
                className="w-16"
              />
              <SortHeader
                label="Short/Over"
                colKey="shortOver"
                align="right"
                className="w-20"
              />
              <SortHeader
                label="Status"
                colKey="status"
                className="w-[72px]"
              />
              {hasSaveCol && (
                <th className="py-2.5 px-1 text-center whitespace-nowrap w-[62px]">
                  Save
                </th>
              )}
              {hasResetCol && (
                <th className="py-2.5 px-1 text-center whitespace-nowrap w-[66px]">
                  Reset
                </th>
              )}
              <th className="py-2.5 pr-3.5 pl-1 text-right whitespace-nowrap w-[96px]">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {visibleItems.length === 0 ? (
              <tr>
                <td
                  colSpan={totalColSpan}
                  className="py-10 text-center text-xs text-[#94A3B8]"
                >
                  {scope === 'session'
                    ? 'No SKUs scanned in this session yet. Scan a barcode or add a manual count to populate this list.'
                    : scope === 'discrepancy'
                      ? 'No scanned SKUs with discrepancies right now.'
                      : 'No counted SKUs found matching your filter.'}
                </td>
              </tr>
            ) : (
              visibleItems.map((item) => {
                const scanQty = getPhysicalTotal(item);
                const diff = getShortOver(item);
                const status = getAuditStatus(item);
                const isActiveRow = selectedId === item.id;
                const scanEvents = scanCountByItem.get(item.id) ?? 0;
                const isSessionScanned = item.sessionChanged || scanEvents > 0;
                return (
                  <tr
                    key={item.id}
                    className={`h-10 transition-colors ${
                      status === 'Match'
                        ? isActiveRow
                          ? 'bg-emerald-100/70'
                          : 'bg-emerald-50/45 hover:bg-emerald-50/80'
                        : isActiveRow
                          ? 'bg-[#FFF7ED]'
                          : status === 'Declined'
                            ? 'bg-red-50/50 hover:bg-red-50'
                            : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="pl-3.5 pr-1 font-mono tabular-nums text-[#64748B] text-[11px]">
                      {item.slNo}
                    </td>
                    <td
                      className="px-1.5 font-mono text-[10.5px] text-[#334155] whitespace-nowrap truncate max-w-[116px]"
                      title={item.barcode}
                    >
                      {item.barcode || '—'}
                    </td>
                    <td className="px-1.5 max-w-[200px] min-w-[120px]">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectItem
                            ? onSelectItem(item)
                            : onOpenCountPopup(item)
                        }
                        title={item.displayName}
                        className="text-left block w-full group"
                      >
                        <div className="truncate font-medium text-[#0F172A] group-hover:text-[#EA580C]">
                          {item.displayName}
                        </div>
                        {(isSessionScanned || item.declineNote) && (
                          <div className="text-[10px] text-[#64748B] truncate">
                            {isSessionScanned && (
                              <span
                                className={`font-semibold ${
                                  status === 'Match'
                                    ? 'text-emerald-700'
                                    : 'text-[#EA580C]'
                                }`}
                              >
                                Scanned
                                {scanEvents > 1 ? ` (${scanEvents}×)` : ''}
                              </span>
                            )}
                            {isSessionScanned && item.declineNote ? ' · ' : ''}
                            {item.declineNote || ''}
                          </div>
                        )}
                      </button>
                    </td>
                    <td className="px-1.5 text-right font-mono tabular-nums font-semibold text-[#0F172A]">
                      {item.quantityOnHand}
                    </td>
                    <td className="px-1 text-right font-mono tabular-nums text-[#334155]">
                      {item.storeStock}
                    </td>
                    <td className="px-1 text-right font-mono tabular-nums text-[#334155]">
                      {item.display}
                    </td>
                    <td className="px-1 text-right font-mono tabular-nums text-[#334155]">
                      {item.displayShelf}
                    </td>
                    <td className="px-1 text-right font-mono tabular-nums text-[#334155]">
                      {item.reject}
                    </td>
                    <td
                      className={`px-1.5 text-right font-mono tabular-nums font-bold ${
                        status === 'Match'
                          ? 'text-emerald-700'
                          : 'text-[#EA580C]'
                      }`}
                    >
                      {scanQty}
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
                    {hasSaveCol && (
                      <td className="px-1 text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={savingRowIds?.has(item.id)}
                          onClick={() => onSaveRow?.(item.id)}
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
                      </td>
                    )}
                    {hasResetCol && (
                      <td className="px-1 text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={resettingRowIds?.has(item.id)}
                          onClick={() => onRequestResetRow?.(item)}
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
                      </td>
                    )}
                    <td className="pr-3.5 pl-1 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenCountPopup(item)}
                          className="h-7 px-2 text-[11px] font-semibold border border-[#D1D5DB] bg-white rounded text-[#0F172A] hover:border-[#EA580C] hover:text-[#EA580C]"
                        >
                          Popup
                        </button>
                        {onOpenInScanner && (
                          <button
                            type="button"
                            onClick={() => onOpenInScanner(item)}
                            className="p-1 text-[#64748B] hover:text-[#EA580C] rounded hover:bg-[#FFF7ED]"
                            title="Open in scanner view"
                            aria-label="Open in scanner view"
                          >
                            <Barcode className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onCancelItem(item.id)}
                          className="p-1 text-[#64748B] hover:text-red-600 rounded hover:bg-red-50"
                          title="Cancel / revert this SKU"
                          aria-label="Cancel SKU"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
