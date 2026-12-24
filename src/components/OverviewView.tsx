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
    { label: 'Store Stock', value: metrics.storeStockTotal, isReject: false },
    { label: 'Display', value: metrics.displayTotal, isReject: false },
    { label: 'Display Shelf', value: metrics.displayShelfTotal, isReject: false },
    { label: 'Reject', value: metrics.rejectTotal, isReject: true },
  ];
  const maxLocation = Math.max(1, ...locationRows.map((r) => r.value));

  // Semi-circle gauge arc math (180deg)
  const clampedPct = Math.max(0, Math.min(100, metrics.completionPercent));
  const radius = 68;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  return (
    <div className="space-y-5">
      {/* Executive 5-Card KPI Row (matching reference style) */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Total SKUs
          </p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0F172A]">
            {formatNumber(metrics.totalSkus)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="px-1.5 py-0.5 rounded bg-[#FFF7ED] text-[#C2410C] font-mono tabular-nums font-medium">
              {formatNumber(metrics.activeSkusWithStock)} active
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Qty On Hand
          </p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0F172A]">
            {formatNumber(metrics.totalOnHandQty)}
          </p>
          <p className="mt-2 text-xs text-[#64748B] font-mono tabular-nums">
            {formatCurrency(metrics.systemInventoryValue)}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Physical Count
          </p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#EA580C]">
            {formatNumber(metrics.totalPhysicalQty)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="px-1.5 py-0.5 rounded bg-[#FFF7ED] text-[#C2410C] font-mono tabular-nums font-medium">
              {formatNumber(metrics.countedSkus)} counted
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Net Short / Over
          </p>
          <p
            className={`mt-2 font-mono tabular-nums text-2xl font-bold ${
              metrics.netShortOverQty < 0
                ? 'text-red-600'
                : metrics.netShortOverQty > 0
                  ? 'text-amber-600'
                  : 'text-[#0F172A]'
            }`}
          >
            {metrics.netShortOverQty > 0
              ? `+${formatNumber(metrics.netShortOverQty)}`
              : formatNumber(metrics.netShortOverQty)}
          </p>
          <p className="mt-2 text-xs text-[#64748B] font-mono tabular-nums">
            -{formatNumber(metrics.totalShortUnits)} short · +
            {formatNumber(metrics.totalOverUnits)} over
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] col-span-2 lg:col-span-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Variance Value
          </p>
          <p
            className={`mt-2 font-mono tabular-nums text-xl font-bold ${
              metrics.netVarianceValue < 0
                ? 'text-red-600'
                : metrics.netVarianceValue > 0
                  ? 'text-amber-600'
                  : 'text-[#0F172A]'
            }`}
          >
            {formatCurrency(metrics.netVarianceValue)}
          </p>
          <p className="mt-2 text-xs text-[#64748B] font-mono tabular-nums">
            At retail price
          </p>
        </div>
      </section>

      {/* Gauge Card + Horizontal Location Funnel (matching reference middle row) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Audit Progress Semi-Circle Gauge */}
        <section className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Audit Progress
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Completion across active stock SKUs
            </p>

            <div className="mt-4 flex flex-col items-center justify-center">
              <svg
                viewBox="0 0 180 102"
                className="w-52 h-28 overflow-visible"
                aria-label={`Audit completion ${clampedPct}%`}
              >
                <path
                  d="M 22 90 A 68 68 0 0 1 158 90"
                  fill="none"
                  stroke="#E5E7EB"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                <path
                  d="M 22 90 A 68 68 0 0 1 158 90"
                  fill="none"
                  stroke="#F97316"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-500"
                />
                <text
                  x="90"
                  y="74"
                  textAnchor="middle"
                  className="fill-[#0F172A] font-mono font-bold text-[26px]"
                >
                  {clampedPct}%
                </text>
                <text
                  x="90"
                  y="92"
                  textAnchor="middle"
                  className="fill-[#64748B] text-[9px] font-semibold uppercase tracking-widest"
                >
                  Completed
                </text>
              </svg>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigate('grid', 'matched')}
                className="rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] p-3 text-left hover:border-[#FDBA74] transition-colors"
              >
                <p className="text-[11px] text-[#64748B] font-medium">
                  Matched SKUs
                </p>
                <p className="mt-1 font-mono tabular-nums text-base font-bold text-[#0F172A]">
                  {formatNumber(metrics.matchedSkus)}
                </p>
                <p className="text-[11px] font-medium text-[#EA580C]">
                  View matched
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('grid', 'declined')}
                className="rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] p-3 text-left hover:border-red-300 transition-colors"
              >
                <p className="text-[11px] text-[#64748B] font-medium">
                  Declined SKUs
                </p>
                <p className="mt-1 font-mono tabular-nums text-base font-bold text-red-600">
                  {formatNumber(metrics.declinedSkus)}
                </p>
                <p className="text-[11px] font-medium text-red-600">
                  Needs review
                </p>
              </button>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-md hover:bg-[#C2410C] transition-colors inline-flex items-center gap-1.5"
            >
              Open Scan &amp; Manual Entry
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('grid', 'discrepancy')}
              className="text-xs font-semibold text-[#EA580C] hover:text-[#C2410C] hover:underline"
            >
              Review discrepancies
            </button>
          </div>
        </section>

        {/* Horizontal Orange Location Funnel (matching reference middle-right) */}
        <section className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-[#0F172A]">
              Counted Stock by Location
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Physical unit distribution across your 4 audit buckets
            </p>

            <div className="mt-6 space-y-4">
              {locationRows.map((row) => {
                const pct =
                  metrics.totalPhysicalQty > 0
                    ? Math.round((row.value / maxLocation) * 100)
                    : 0;
                const barWidth = row.value > 0 ? Math.max(pct, 10) : 0;
                return (
                  <div
                    key={row.label}
                    className="grid grid-cols-12 items-center gap-3"
                  >
                    <span className="col-span-3 text-xs font-medium text-[#334155] truncate">
                      {row.label}
                    </span>
                    <div className="col-span-9 h-7 bg-[#F1F5F9] rounded-md overflow-hidden relative">
                      {barWidth > 0 && (
                        <div
                          className={`h-full rounded-md transition-[width] duration-300 flex items-center px-2.5 ${
                            row.isReject ? 'bg-red-500' : 'bg-[#F97316]'
                          }`}
                          style={{ width: `${barWidth}%` }}
                        >
                          {barWidth >= 24 && (
                            <span className="font-mono tabular-nums text-[11px] font-semibold text-white whitespace-nowrap">
                              {formatNumber(row.value)} units ({pct}%)
                            </span>
                          )}
                        </div>
                      )}
                      {barWidth < 24 && (
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono tabular-nums text-[11px] font-medium text-[#475569]">
                          {formatNumber(row.value)} units ({pct}%)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#F1F5F9] grid grid-cols-3 gap-4 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('grid', 'short')}
              className="text-left group"
            >
              <p className="text-[#64748B] group-hover:text-[#0F172A]">
                Short SKUs
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-red-600">
                {formatNumber(metrics.shortSkus)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('grid', 'over')}
              className="text-left group"
            >
              <p className="text-[#64748B] group-hover:text-[#0F172A]">
                Over SKUs
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-amber-600">
                {formatNumber(metrics.overSkus)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('grid', 'no-barcode')}
              className="text-left group"
            >
              <p className="text-[#64748B] group-hover:text-[#0F172A]">
                Missing Barcode
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-[#334155]">
                {formatNumber(metrics.noBarcodeSkus)}
              </p>
            </button>
          </div>
        </section>
      </div>

      {/* Category Breakdown + Largest Discrepancies (matching reference bottom row) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Stock by Product Category
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Click any category to filter the Audit Grid
              </p>
            </div>
            <span className="text-xs text-[#64748B] font-mono tabular-nums">
              {categoryBreakdown.length} categories
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-[#64748B] uppercase tracking-wider text-[10px] font-semibold">
                <tr>
                  <th className="py-2.5 px-6 text-left">Category</th>
                  <th className="py-2.5 px-3 text-right">SKUs</th>
                  <th className="py-2.5 px-3 text-right">On Hand</th>
                  <th className="py-2.5 px-3 text-right">Physical</th>
                  <th className="py-2.5 px-6 text-right">Short / Over</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {categoryBreakdown.map((cat) => {
                  const net = cat.physical - cat.onHand;
                  return (
                    <tr
                      key={cat.category}
                      onClick={() => onNavigate('grid', 'all', cat.category)}
                      className="hover:bg-[#FFF7ED]/60 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-6 font-medium text-[#0F172A] whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              net < 0
                                ? 'bg-red-500'
                                : net > 0
                                  ? 'bg-amber-500'
                                  : 'bg-[#F97316]'
                            }`}
                          />
                          {cat.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#64748B]">
                        {formatNumber(cat.skus)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#334155]">
                        {formatNumber(cat.onHand)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#334155]">
                        {formatNumber(cat.physical)}
                      </td>
                      <td className="py-2.5 px-6 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-mono tabular-nums font-semibold ${
                            net < 0
                              ? 'bg-red-50 text-red-700'
                              : net > 0
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-[#FFF7ED] text-[#C2410C]'
                          }`}
                        >
                          {net > 0
                            ? `+${formatNumber(net)}`
                            : formatNumber(net)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col">
          <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                Largest Discrepancies
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Top variances needing attention
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('discrepancies')}
              className="text-xs font-semibold text-[#EA580C] hover:text-[#C2410C] hover:underline"
            >
              View all
            </button>
          </div>
          {topDiscrepancies.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
              <p className="text-sm font-semibold text-[#EA580C]">
                All quantities balanced
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                No Short or Over items found in the loaded sheet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {topDiscrepancies.map((item) => {
                const diff = getShortOver(item);
                const physical = getPhysicalTotal(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onInspectItem(item)}
                    className="w-full px-6 py-3 flex items-center justify-between gap-4 text-left hover:bg-[#FFF7ED]/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0F172A] truncate">
                        {item.displayName}
                      </p>
                      <p className="text-[11px] font-mono text-[#64748B] mt-0.5 tabular-nums">
                        {item.barcode || 'No barcode'} · System{' '}
                        {item.quantityOnHand} / Count {physical}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono tabular-nums text-xs font-semibold shrink-0 ${
                        diff < 0
                          ? 'bg-red-50 text-red-700'
                          : 'bg-amber-50 text-amber-700'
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
