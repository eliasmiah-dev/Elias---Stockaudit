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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Count ${item.displayName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#111114] border border-[#27272A] rounded-lg w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header with Barcode & Name */}
        <div className="px-6 py-4 border-b border-[#27272A] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
              <span className="inline-flex items-center gap-1 font-mono font-medium text-[#FAFAFA]">
                <Barcode className="w-3.5 h-3.5 text-[#F97316]" />
                {item.barcode || 'No barcode'}
              </span>
              <span aria-hidden="true" className="text-[#3F3F46]">·</span>
              <span className="font-mono tabular-nums">Sl #{item.slNo}</span>
              <span aria-hidden="true" className="text-[#3F3F46]">·</span>
              <span>{item.category}</span>
              {positionLabel && (
                <>
                  <span aria-hidden="true" className="text-[#3F3F46]">·</span>
                  <span className="font-mono tabular-nums text-[#FB923C]">
                    {positionLabel}
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-1.5 font-display text-lg font-semibold text-[#FAFAFA] leading-snug">
              {item.displayName}
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A] font-mono tabular-nums">
              Price: {item.salesPrice > 0 ? formatCurrency(item.salesPrice) : '—'} ·
              Current Status:{' '}
              <span
                className={
                  currentStatus === 'Declined' || currentStatus === 'Short'
                    ? 'text-red-400 font-medium'
                    : currentStatus === 'Over'
                      ? 'text-amber-400 font-medium'
                      : currentStatus === 'Match'
                        ? 'text-emerald-400 font-medium'
                        : 'text-[#D4D4D8] font-medium'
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
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#27272A] shrink-0"
            aria-label="Close counting popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Live comparison strip */}
          <div className="grid grid-cols-3 bg-[#18181B] border border-[#27272A] rounded-lg divide-x divide-[#27272A]">
            <div className="p-4 text-center">
              <p className="text-[11px] font-medium text-[#A1A1AA]">
                System On Hand
              </p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#FAFAFA]">
                {item.quantityOnHand}
              </p>
            </div>
            <div className="p-4 text-center">
              <p className="text-[11px] font-medium text-[#A1A1AA]">
                Physical Count
              </p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#FB923C]">
                {physicalTotal}
              </p>
            </div>
            <div className="p-4 text-center">
              <p className="text-[11px] font-medium text-[#A1A1AA]">
                Short / Over
              </p>
              <p
                className={`mt-1 font-mono tabular-nums text-2xl font-semibold ${
                  diff < 0
                    ? 'text-red-400'
                    : diff > 0
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {diff > 0 ? `+${diff}` : diff}
              </p>
            </div>
          </div>

          {/* 4-bucket counting grid */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-medium text-[#A1A1AA]">
                Count by Location
              </p>
              {physicalTotal !== item.quantityOnHand && (
                <button
                  type="button"
                  onClick={fillToSystemQty}
                  className="text-xs font-medium text-[#FB923C] hover:text-[#FDBA74] hover:underline"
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
                    className={`p-3.5 rounded-md border ${
                      isDefault
                        ? 'border-[#F97316] bg-[#F97316]/10'
                        : 'border-[#27272A] bg-[#18181B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <p
                        className={`text-xs font-medium ${
                          isDefault ? 'text-[#FB923C]' : 'text-[#A1A1AA]'
                        }`}
                      >
                        {label}
                      </p>
                      {isDefault && (
                        <span className="text-[10px] font-medium text-[#FB923C]">
                          Scan ON
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustBucket(key, -1)}
                        disabled={counts[key] <= 0}
                        className="h-10 w-10 flex items-center justify-center border border-[#3F3F46] bg-[#0D0D10] rounded-md text-[#FAFAFA] hover:bg-[#27272A] disabled:opacity-40 shrink-0"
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
                        className="w-full h-10 text-center font-mono tabular-nums text-lg font-semibold border border-[#3F3F46] bg-[#0D0D10] rounded-md text-[#FAFAFA] focus:outline-none focus:border-[#F97316]"
                      />
                      <button
                        type="button"
                        onClick={() => adjustBucket(key, 1)}
                        className="h-10 w-10 flex items-center justify-center border border-[#3F3F46] bg-[#0D0D10] rounded-md text-[#FAFAFA] hover:bg-[#27272A] shrink-0"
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
            <div className="p-4 rounded-md border border-red-500/40 bg-red-950/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-red-400">
                  Reason for Decline
                </p>
                <button
                  type="button"
                  onClick={() => setShowDeclineBox(false)}
                  className="text-xs text-[#A1A1AA] hover:text-[#FAFAFA]"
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
                    className={`px-2.5 py-1 text-xs rounded border transition-colors ${
                      declineNote === reason
                        ? 'border-red-500 bg-red-600 text-white'
                        : 'border-[#3F3F46] bg-[#0D0D10] text-[#D4D4D8] hover:border-[#52525B]'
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
                className="w-full h-9 px-3 text-xs border border-[#3F3F46] rounded-md bg-[#0D0D10] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:border-red-500"
              />
            </div>
          )}
        </div>

        {/* Footer Actions: Prev/Next + Auto-Sync + Cancel + Decline + Match */}
        <div className="px-6 py-4 border-t border-[#27272A] bg-[#18181B] flex flex-col gap-3">
          {onToggleAutoSync && (
            <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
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
                      ? 'bg-[#F97316]'
                      : 'bg-[#3F3F46]'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
                      autoSyncEnabled && canAutoSync
                        ? 'translate-x-3.5'
                        : 'translate-x-0.5'
                    }`}
                  />
                </span>
                <span
                  className={
                    autoSyncEnabled && canAutoSync ? 'text-[#FB923C]' : ''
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
                  className="text-xs font-medium text-[#A1A1AA] hover:text-red-400 inline-flex items-center gap-1"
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
                className="h-10 px-2.5 border border-[#3F3F46] bg-[#111114] rounded-md text-xs font-medium text-[#FAFAFA] hover:border-[#F97316] disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!canNext || !onNext}
                onClick={onNext}
                className="h-10 px-2.5 border border-[#3F3F46] bg-[#111114] rounded-md text-xs font-medium text-[#FAFAFA] hover:border-[#F97316] disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDeclineSubmit}
                className="h-10 px-4 text-xs font-semibold rounded-md border border-red-500/60 bg-red-950/40 text-red-400 hover:bg-red-950/70 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <XCircle className="w-4 h-4" />
                {showDeclineBox ? 'Confirm Decline' : 'Decline'}
              </button>
              <button
                type="button"
                onClick={handleMatchClick}
                className="h-10 px-5 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-500 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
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
