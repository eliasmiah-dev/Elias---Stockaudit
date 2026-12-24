import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  ActiveView,
  AuditFilter,
  AuditMetrics,
  InventoryItem,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';
import { formatCurrency, formatNumber } from '../lib/inventoryParser';

interface OverviewViewProps {
  items: InventoryItem[];
  metrics: AuditMetrics;
  onNavigate: (view: ActiveView, filter?: AuditFilter, category?: string) => void;
  onInspectItem: (item: InventoryItem) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  items,
  metrics,
  onNavigate,
  onInspectItem,
}) => {
  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        category: string;
        skus: number;
        onHand: number;
        physical: number;
        shortUnits: number;
        overUnits: number;
        counted: number;
      }
    >();

    for (const item of items) {
      const existing = map.get(item.category) ?? {
        category: item.category,
        skus: 0,
        onHand: 0,
        physical: 0,
        shortUnits: 0,
        overUnits: 0,
        counted: 0,
      };
      const physical = getPhysicalTotal(item);
      const diff = getShortOver(item);
      existing.skus += 1;
      existing.onHand += item.quantityOnHand;
      existing.physical += physical;
      if (diff < 0) existing.shortUnits += Math.abs(diff);
      if (diff > 0) existing.overUnits += diff;
      if (getAuditStatus(item) !== 'Pending') existing.counted += 1;
      map.set(item.category, existing);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.onHand - a.onHand || b.skus - a.skus
    );
  }, [items]);

  const topDiscrepancies = useMemo(() => {
    return items
      .filter((item) => getShortOver(item) !== 0)
      .sort((a, b) => {
        const diffA = Math.abs(getShortOver(a));
        const diffB = Math.abs(getShortOver(b));
        if (diffB !== diffA) return diffB - diffA;
        return (
          Math.abs(getShortOver(b) * b.salesPrice) -
          Math.abs(getShortOver(a) * a.salesPrice)
        );
      })
      .slice(0, 8);
  }, [items]);

  const locationRows = [
    { label: 'Store Stock', value: metrics.storeStockTotal },
    { label: 'Display', value: metrics.displayTotal },
    { label: 'Display Shelf', value: metrics.displayShelfTotal },
    { label: 'Reject', value: metrics.rejectTotal },
  ];
  const maxLocation = Math.max(1, ...locationRows.map((r) => r.value));

  return (
    <div className="space-y-6">
      {/* Primary KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-6 bg-[#111114] border border-[#27272A] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#27272A]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">Total SKUs</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#FAFAFA]">
            {formatNumber(metrics.totalSkus)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] font-mono tabular-nums">
            {formatNumber(metrics.activeSkusWithStock)} in stock
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">Qty On Hand</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#FAFAFA]">
            {formatNumber(metrics.totalOnHandQty)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] font-mono tabular-nums">
            {formatCurrency(metrics.systemInventoryValue)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">Physical Count</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#FB923C]">
            {formatNumber(metrics.totalPhysicalQty)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] font-mono tabular-nums">
            {formatNumber(metrics.countedSkus)} SKUs counted
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">Net Short / Over</p>
          <p
            className={`mt-2 font-mono tabular-nums text-2xl font-semibold ${
              metrics.netShortOverQty < 0
                ? 'text-red-400'
                : metrics.netShortOverQty > 0
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          >
            {metrics.netShortOverQty > 0
              ? `+${formatNumber(metrics.netShortOverQty)}`
              : formatNumber(metrics.netShortOverQty)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] font-mono tabular-nums">
            -{formatNumber(metrics.totalShortUnits)} short · +
            {formatNumber(metrics.totalOverUnits)} over
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">Variance Value</p>
          <p
            className={`mt-2 font-mono tabular-nums text-xl font-semibold ${
              metrics.netVarianceValue < 0
                ? 'text-red-400'
                : metrics.netVarianceValue > 0
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          >
            {formatCurrency(metrics.netVarianceValue)}
          </p>
          <p className="mt-1 text-xs text-[#71717A] font-mono tabular-nums">
            At retail price
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#A1A1AA]">Audit Progress</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#F97316]">
            {metrics.completionPercent}%
          </p>
          <p className="mt-1 text-xs text-[#71717A] font-mono tabular-nums">
            {formatNumber(metrics.matchedSkus)} matched
          </p>
        </div>
      </section>

      {/* Progress & Location Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-[#111114] border border-[#27272A] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
                  Reconciliation Progress
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Tracked across active stock SKUs
                </p>
              </div>
              <span className="font-mono tabular-nums text-sm font-semibold text-[#FB923C]">
                {metrics.completionPercent}%
              </span>
            </div>

            <div className="mt-4 h-2.5 w-full bg-[#27272A] rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#F97316] transition-[width] duration-300"
                style={{ width: `${metrics.completionPercent}%` }}
              />
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-4 pt-5 border-t border-[#1F1F23]">
              <button
                type="button"
                onClick={() => onNavigate('grid', 'matched')}
                className="text-left group"
              >
                <p className="text-xs text-[#A1A1AA] group-hover:text-[#FAFAFA] transition-colors">
                  Matched
                </p>
                <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-emerald-400">
                  {formatNumber(metrics.matchedSkus)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('grid', 'declined')}
                className="text-left group"
              >
                <p className="text-xs text-[#A1A1AA] group-hover:text-[#FAFAFA] transition-colors">
                  Declined
                </p>
                <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-red-400">
                  {formatNumber(metrics.declinedSkus)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('grid', 'short')}
                className="text-left group"
              >
                <p className="text-xs text-[#A1A1AA] group-hover:text-[#FAFAFA] transition-colors">
                  Short SKUs
                </p>
                <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-red-400">
                  {formatNumber(metrics.shortSkus)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('grid', 'over')}
                className="text-left group"
              >
                <p className="text-xs text-[#A1A1AA] group-hover:text-[#FAFAFA] transition-colors">
                  Over SKUs
                </p>
                <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-amber-400">
                  {formatNumber(metrics.overSkus)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('grid', 'no-barcode')}
                className="text-left group"
              >
                <p className="text-xs text-[#A1A1AA] group-hover:text-[#FAFAFA] transition-colors">
                  Missing Barcode
                </p>
                <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#D4D4D8]">
                  {formatNumber(metrics.noBarcodeSkus)}
                </p>
              </button>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#27272A] flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="h-9 px-4 text-xs font-semibold bg-[#F97316] text-[#09090B] rounded-md hover:bg-[#FB923C] transition-colors inline-flex items-center gap-1.5"
            >
              Open Scan &amp; Manual Entry
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('grid', 'discrepancy')}
              className="text-xs font-medium text-[#FB923C] hover:text-[#FDBA74] hover:underline"
            >
              Review all discrepancies
            </button>
          </div>
        </section>

        {/* Physical count by location */}
        <section className="lg:col-span-5 bg-[#111114] border border-[#27272A] rounded-lg p-6">
          <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
            Counted Stock by Location
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Total units entered across audit buckets
          </p>

          <div className="mt-5 space-y-4">
            {locationRows.map((row) => {
              const pct =
                metrics.totalPhysicalQty > 0
                  ? Math.round((row.value / maxLocation) * 100)
                  : 0;
              return (
                <div key={row.label}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#E4E4E7]">
                      {row.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#A1A1AA]">
                      {formatNumber(row.value)} units
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#27272A] rounded-sm overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-300 ${
                        row.label === 'Reject' ? 'bg-red-500' : 'bg-[#F97316]'
                      }`}
                      style={{ width: `${row.value > 0 ? Math.max(pct, 2) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Category Breakdown + Top Discrepancies */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-[#111114] border border-[#27272A] rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
              Stock by Product Category
            </h2>
            <span className="text-xs text-[#A1A1AA] font-mono tabular-nums">
              {categoryBreakdown.length} categories
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#18181B] border-b border-[#27272A] text-[#A1A1AA] font-medium">
                <tr>
                  <th className="py-2.5 px-6 text-left">Category</th>
                  <th className="py-2.5 px-3 text-right">SKUs</th>
                  <th className="py-2.5 px-3 text-right">On Hand</th>
                  <th className="py-2.5 px-3 text-right">Physical</th>
                  <th className="py-2.5 px-6 text-right">Short / Over</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1F23]">
                {categoryBreakdown.map((cat) => {
                  const net = cat.physical - cat.onHand;
                  return (
                    <tr
                      key={cat.category}
                      onClick={() => onNavigate('grid', 'all', cat.category)}
                      className="hover:bg-[#18181B] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-6 font-medium text-[#F4F4F5] whitespace-nowrap">
                        {cat.category}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#A1A1AA]">
                        {formatNumber(cat.skus)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E4E4E7]">
                        {formatNumber(cat.onHand)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#E4E4E7]">
                        {formatNumber(cat.physical)}
                      </td>
                      <td
                        className={`py-2.5 px-6 text-right font-mono tabular-nums font-medium ${
                          net < 0
                            ? 'text-red-400'
                            : net > 0
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                        }`}
                      >
                        {net > 0 ? `+${formatNumber(net)}` : formatNumber(net)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-[#111114] border border-[#27272A] rounded-lg overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#27272A] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
              Largest Discrepancies
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('discrepancies')}
              className="text-xs font-medium text-[#FB923C] hover:text-[#FDBA74] hover:underline"
            >
              View all
            </button>
          </div>
          {topDiscrepancies.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
              <p className="text-sm font-medium text-emerald-400">
                All quantities balanced
              </p>
              <p className="text-xs text-[#A1A1AA] mt-1">
                No Short or Over items found in the loaded sheet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#1F1F23]">
              {topDiscrepancies.map((item) => {
                const diff = getShortOver(item);
                const physical = getPhysicalTotal(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onInspectItem(item)}
                    className="w-full px-6 py-3 flex items-center justify-between gap-4 text-left hover:bg-[#18181B] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#F4F4F5] truncate">
                        {item.displayName}
                      </p>
                      <p className="text-[11px] font-mono text-[#71717A] mt-0.5 tabular-nums">
                        {item.barcode || 'No barcode'} · System{' '}
                        {item.quantityOnHand} / Count {physical}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums text-xs font-semibold shrink-0 ${
                        diff < 0 ? 'text-red-400' : 'text-amber-400'
                      }`}
                    >
                      {diff > 0 ? `+${diff}` : diff}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
