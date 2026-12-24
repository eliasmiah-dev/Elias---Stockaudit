import React, { useEffect, useState } from 'react';
import {
  X,
  Check,
  XCircle,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
  Barcode,
  RotateCcw,
} from 'lucide-react';
import {
  InventoryItem,
  StockBucket,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';
import { formatCurrency } from '../lib/inventoryParser';

const BUCKET_OPTIONS: Array<{ key: StockBucket; label: string }> = [
  { key: 'storeStock', label: 'Store Stock' },
  { key: 'display', label: 'Display' },
  { key: 'displayShelf', label: 'Display Shelf' },
  { key: 'reject', label: 'Reject' },
];

const QUICK_DECLINE_REASONS = [
  'Shortage',
  'Over count',
  'Damaged / Reject',
  'Recount needed',
];

interface CountingModalProps {
  item: InventoryItem | null;
  defaultBucket?: StockBucket;
  positionLabel?: string;
  canPrev?: boolean;
  canNext?: boolean;
  canAutoSync?: boolean;
  autoSyncEnabled?: boolean;
  onToggleAutoSync?: () => void;
  onCancelItem?: (itemId: string) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
  onSaveMatch: (
    itemId: string,
    counts: Record<StockBucket, number>
  ) => void;
  onSaveDecline: (
    itemId: string,
    counts: Record<StockBucket, number>,
    note: string
  ) => void;
}

export const CountingModal: React.FC<CountingModalProps> = ({
  item,
  defaultBucket = 'storeStock',
  positionLabel,
  canPrev = false,
  canNext = false,
  canAutoSync = false,
  autoSyncEnabled = false,
  onToggleAutoSync,
  onCancelItem,
  onPrev,
  onNext,
  onClose,
  onSaveMatch,
  onSaveDecline,
}) => {
  const [counts, setCounts] = useState<Record<StockBucket, number>>({
    storeStock: 0,
    display: 0,
    displayShelf: 0,
    reject: 0,
  });
  const [declineNote, setDeclineNote] = useState('');
  const [showDeclineBox, setShowDeclineBox] = useState(false);

  useEffect(() => {
    if (!item) return;
    setCounts({
      storeStock: item.storeStock,
      display: item.display,
      displayShelf: item.displayShelf,
      reject: item.reject,
    });
    setDeclineNote(item.declineNote || '');
    setShowDeclineBox(item.auditDecision === 'declined');
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const physicalTotal =
    counts.storeStock + counts.display + counts.displayShelf + counts.reject;
  const diff = physicalTotal - item.quantityOnHand;
  const currentStatus = getAuditStatus(item);
  const previousPhysical = getPhysicalTotal(item);
  const previousDiff = getShortOver(item);

  const adjustBucket = (bucket: StockBucket, delta: number) => {
    setCounts((prev) => ({
      ...prev,
      [bucket]: Math.max(0, prev[bucket] + delta),
    }));
  };

  const setBucket = (bucket: StockBucket, raw: string) => {
    const val = raw === '' ? 0 : Math.max(0, Math.floor(Number(raw) || 0));
    setCounts((prev) => ({ ...prev, [bucket]: val }));
  };

  const fillToSystemQty = () => {
    const remaining = item.quantityOnHand - (physicalTotal - counts[defaultBucket]);
    setCounts((prev) => ({
      ...prev,
      [defaultBucket]: Math.max(0, remaining),
    }));
  };

  const handleMatchClick = () => {
    // If physical doesn't equal system qty yet, fill active bucket to match On Hand
    const finalCounts =
      physicalTotal === item.quantityOnHand
        ? counts
        : {
            ...counts,
            [defaultBucket]: Math.max(
              0,
              item.quantityOnHand - (physicalTotal - counts[defaultBucket])
            ),
          };
    onSaveMatch(item.id, finalCounts);
    if (canNext && onNext) {
      onNext();
    } else {
      onClose();
    }
  };

  const handleDeclineSubmit = () => {
    if (!showDeclineBox) {
      setShowDeclineBox(true);
      if (!declineNote) {
        setDeclineNote(
          diff < 0
            ? 'Shortage'
            : diff > 0
              ? 'Over count'
              : 'Recount needed'
        );
      }
      return;
    }
    onSaveDecline(item.id, counts, declineNote.trim());
    if (canNext && onNext) {
      onNext();
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Count ${item.displayName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header with Barcode & Name */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#0F172A]">
                <Barcode className="w-3.5 h-3.5 text-[#EA580C]" />
                {item.barcode || 'No barcode'}
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="font-mono tabular-nums">Sl #{item.slNo}</span>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span>{item.category}</span>
              {positionLabel && (
                <>
                  <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                  <span className="font-mono tabular-nums font-semibold text-[#EA580C]">
                    {positionLabel}
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-1.5 font-display text-lg font-bold text-[#0F172A] leading-snug">
              {item.displayName}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] font-mono tabular-nums">
              Price: {item.salesPrice > 0 ? formatCurrency(item.salesPrice) : '—'} ·
              Current Status:{' '}
              <span
                className={
                  currentStatus === 'Declined' || currentStatus === 'Short'
                    ? 'text-red-700 font-semibold'
                    : currentStatus === 'Over'
                      ? 'text-amber-700 font-semibold'
                      : currentStatus === 'Match'
                        ? 'text-emerald-700 font-semibold'
                        : 'text-[#334155] font-semibold'
                }
              >
                {currentStatus}
              </span>
              {previousPhysical !== physicalTotal || previousDiff !== diff
                ? ' (unsaved edits)'
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] shrink-0"
            aria-label="Close counting popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Live comparison strip */}
          <div className="grid grid-cols-3 bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl divide-x divide-[#E5E7EB]">
            <div className="p-4 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
                System On Hand
              </p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#0F172A]">
                {item.quantityOnHand}
              </p>
            </div>
            <div className="p-4 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
                Physical Count
              </p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#EA580C]">
                {physicalTotal}
              </p>
            </div>
            <div className="p-4 text-center">
              <p className="text-[11px] font-medium uppercase tracking-wide text-[#64748B]">
                Short / Over
              </p>
              <p
                className={`mt-1 font-mono tabular-nums text-2xl font-bold ${
                  diff < 0
                    ? 'text-red-700'
                    : diff > 0
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {diff > 0 ? `+${diff}` : diff}
              </p>
            </div>
          </div>

          {/* 4-bucket counting grid */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-semibold text-[#334155]">
                Count by Location
              </p>
              {physicalTotal !== item.quantityOnHand && (
                <button
                  type="button"
                  onClick={fillToSystemQty}
                  className="text-xs font-semibold text-[#EA580C] hover:text-[#C2410C] hover:underline"
                >
                  Fill exact qty ({item.quantityOnHand})
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {BUCKET_OPTIONS.map(({ key, label }) => {
                const isDefault = key === defaultBucket;
                return (
                  <div
                    key={key}
                    className={`p-3.5 rounded-lg border ${
                      isDefault
                        ? 'border-[#F97316] bg-[#FFF7ED]'
                        : 'border-[#E5E7EB] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <p
                        className={`text-xs font-semibold ${
                          isDefault ? 'text-[#C2410C]' : 'text-[#475569]'
                        }`}
                      >
                        {label}
                      </p>
                      {isDefault && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#EA580C]">
                          Scan ON
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustBucket(key, -1)}
                        disabled={counts[key] <= 0}
                        className="h-10 w-10 flex items-center justify-center border border-[#D1D5DB] bg-white rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-40 shrink-0"
                        aria-label={`Decrease ${label}`}
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        autoFocus={isDefault}
                        value={counts[key]}
                        onChange={(e) => setBucket(key, e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full h-10 text-center font-mono tabular-nums text-lg font-bold border border-[#D1D5DB] bg-white rounded-lg text-[#0F172A] focus:outline-none focus:border-[#EA580C]"
                      />
                      <button
                        type="button"
                        onClick={() => adjustBucket(key, 1)}
                        className="h-10 w-10 flex items-center justify-center border border-[#D1D5DB] bg-white rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] shrink-0"
                        aria-label={`Increase ${label}`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Decline Reason Input */}
          {showDeclineBox && (
            <div className="p-4 rounded-lg border border-red-200 bg-red-50 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-red-700">
                  Reason for Decline
                </p>
                <button
                  type="button"
                  onClick={() => setShowDeclineBox(false)}
                  className="text-xs text-red-700/80 hover:text-red-900 font-medium"
                >
                  Hide
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_DECLINE_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setDeclineNote(reason)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                      declineNote === reason
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-red-200 bg-white text-red-800 hover:border-red-400'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={declineNote}
                onChange={(e) => setDeclineNote(e.target.value)}
                placeholder="Optional note (e.g. 2 pcs missing from shelf)"
                className="w-full h-9 px-3 text-xs border border-red-200 rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-red-500"
              />
            </div>
          )}
        </div>

        {/* Footer Actions: Prev/Next + Auto-Sync + Cancel + Decline + Match */}
        <div className="px-6 py-4 border-t border-[#E5E7EB] bg-[#F8FAFC] flex flex-col gap-3">
          {onToggleAutoSync && (
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <button
                type="button"
                role="switch"
                aria-checked={autoSyncEnabled}
                disabled={!canAutoSync}
                onClick={onToggleAutoSync}
                className="inline-flex items-center gap-2 font-medium disabled:opacity-50"
              >
                <span
                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                    autoSyncEnabled && canAutoSync
                      ? 'bg-[#EA580C]'
                      : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
                      autoSyncEnabled && canAutoSync
                        ? 'translate-x-3.5'
                        : 'translate-x-0.5'
                    }`}
                  />
                </span>
                <span
                  className={
                    autoSyncEnabled && canAutoSync
                      ? 'text-[#C2410C] font-semibold'
                      : ''
                  }
                >
                  {!canAutoSync
                    ? 'Auto-Sync unavailable for CSV'
                    : autoSyncEnabled
                      ? 'Auto-Sync ON · updates sheet live'
                      : 'Auto-Sync OFF'}
                </span>
              </button>
              {onCancelItem && (item.isDirty || item.sessionChanged) && (
                <button
                  type="button"
                  onClick={() => {
                    onCancelItem(item.id);
                    onClose();
                  }}
                  className="text-xs font-medium text-[#64748B] hover:text-red-700 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {autoSyncEnabled && canAutoSync
                    ? 'Cancel & revert sheet'
                    : 'Revert changes'}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canPrev || !onPrev}
                onClick={onPrev}
                className="h-10 px-3 border border-[#D1D5DB] bg-white rounded-lg text-xs font-medium text-[#334155] hover:border-[#EA580C] hover:text-[#C2410C] disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!canNext || !onNext}
                onClick={onNext}
                className="h-10 px-3 border border-[#D1D5DB] bg-white rounded-lg text-xs font-medium text-[#334155] hover:border-[#EA580C] hover:text-[#C2410C] disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDeclineSubmit}
                className="h-10 px-4 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <XCircle className="w-4 h-4" />
                {showDeclineBox ? 'Confirm Decline' : 'Decline'}
              </button>
              <button
                type="button"
                onClick={handleMatchClick}
                className="h-10 px-5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                {physicalTotal === item.quantityOnHand
                  ? 'Match'
                  : `Match (${item.quantityOnHand})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
