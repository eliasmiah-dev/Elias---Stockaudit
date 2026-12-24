import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Camera,
  Volume2,
  VolumeX,
  RotateCcw,
  Plus,
  Minus,
  Search,
  AlertCircle,
  X,
  Check,
  XCircle,
  Loader2,
  CheckCircle2,
  Keyboard,
  Save,
  UploadCloud,
} from 'lucide-react';
import {
  InventoryItem,
  ScanLogEntry,
  StockBucket,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';
import { formatCurrency } from '../lib/inventoryParser';
import { playScanBeep } from '../lib/sound';
import { ScannedSkusList } from './ScannedSkusList';

const BUCKET_LABELS: Record<StockBucket, string> = {
  storeStock: 'Store Stock',
  display: 'Display',
  displayShelf: 'Display Shelf',
  reject: 'Reject',
};

type InputMode = 'scan' | 'manual';

interface BarcodeScannerViewProps {
  items: InventoryItem[];
  focusedItemId: string | null;
  scanLog: ScanLogEntry[];
  activeBucket: StockBucket;
  onChangeActiveBucket: (bucket: StockBucket) => void;
  autoSyncEnabled: boolean;
  autoSyncStatus: 'idle' | 'syncing' | 'saved' | 'error';
  autoSyncMessage: string | null;
  canAutoSync: boolean;
  dirtyCount: number;
  onPushAllToSheet: () => void;
  onToggleAutoSync: () => void;
  onCancelItem: (itemId: string) => void;
  onClearFocusedItem: () => void;
  onIncrementBucket: (itemId: string, bucket: StockBucket, delta: number) => void;
  onSetBucket: (itemId: string, bucket: StockBucket, value: number) => void;
  onSaveRow?: (itemId: string) => void;
  savingRowIds?: Set<string>;
  isSavingRow?: (itemId: string) => boolean;
  onRequestResetRow?: (item: InventoryItem) => void;
  resettingRowIds?: Set<string>;
  onManualSaveCounts: (
    itemId: string,
    counts: Record<StockBucket, number>,
    note?: string
  ) => void;
  onSaveDecline: (
    itemId: string,
    counts: Record<StockBucket, number>,
    note: string
  ) => void;
  onUndoScan: (entryId: string) => void;
  onOpenCountPopup: (item: InventoryItem) => void;
  onQuickMatch: (item: InventoryItem, bucket: StockBucket) => void;
}

export const BarcodeScannerView: React.FC<BarcodeScannerViewProps> = ({
  items,
  focusedItemId,
  scanLog,
  activeBucket,
  onChangeActiveBucket,
  autoSyncEnabled,
  autoSyncStatus,
  autoSyncMessage,
  canAutoSync,
  dirtyCount,
  onPushAllToSheet,
  onToggleAutoSync,
  onCancelItem,
  onClearFocusedItem,
  onIncrementBucket,
  onSetBucket,
  onSaveRow,
  savingRowIds,
  isSavingRow,
  onRequestResetRow,
  resettingRowIds,
  onManualSaveCounts,
  onSaveDecline,
  onUndoScan,
  onOpenCountPopup,
  onQuickMatch,
}) => {
  const [inputMode, setInputMode] = useState<InputMode>('scan');
  const [scanInput, setScanInput] = useState('');
  const [openPopupOnScan, setOpenPopupOnScan] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('stockaudit_popup_on_scan_v1');
      return saved === 'true';
    } catch {
      return false;
    }
  });
  const setScanPopupMode = (popupOn: boolean) => {
    setOpenPopupOnScan(popupOn);
    try {
      window.localStorage.setItem(
        'stockaudit_popup_on_scan_v1',
        String(popupOn)
      );
    } catch {
      // Ignore storage errors
    }
    inputRef.current?.focus();
  };
  const [lastScanFeedback, setLastScanFeedback] = useState<{
    name: string;
    barcode: string;
    bucket: StockBucket;
    newBucketQty: number;
    newTotal: number;
  } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(focusedItemId);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Manual Entry form state
  const [manualQuery, setManualQuery] = useState('');
  const [manualQty, setManualQty] = useState('');
  const [manualQtyMode, setManualQtyMode] = useState<'add' | 'set'>('add');
  const [manualNote, setManualNote] = useState('');
  const [manualDraft, setManualDraft] = useState<Record<StockBucket, number>>({
    storeStock: 0,
    display: 0,
    displayShelf: 0,
    reject: 0,
  });

  // Optional native camera barcode scanner state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const manualSearchRef = useRef<HTMLInputElement>(null);
  const manualQtyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusedItemId) {
      setSelectedId(focusedItemId);
      onClearFocusedItem();
    }
  }, [focusedItemId, onClearFocusedItem]);

  useEffect(() => {
    if (inputMode === 'scan') {
      inputRef.current?.focus();
    } else {
      manualSearchRef.current?.focus();
    }
  }, [inputMode]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const barcodeMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) {
      const key = item.barcode.trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, item);
      }
    }
    return map;
  }, [items]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId]
  );

  // Keep manual draft synced when selected item changes
  useEffect(() => {
    if (!selectedItem) return;
    setManualDraft({
      storeStock: selectedItem.storeStock,
      display: selectedItem.display,
      displayShelf: selectedItem.displayShelf,
      reject: selectedItem.reject,
    });
    setManualNote(selectedItem.declineNote || '');
  }, [
    selectedItem?.id,
    selectedItem?.storeStock,
    selectedItem?.display,
    selectedItem?.displayShelf,
    selectedItem?.reject,
    selectedItem?.declineNote,
  ]);

  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter(
        (i) =>
          i.displayName.toLowerCase().includes(q) ||
          i.barcode.toLowerCase().includes(q) ||
          i.slNo.toLowerCase() === q
      )
      .slice(0, 10);
  }, [items, searchTerm]);

  const manualResults = useMemo(() => {
    const q = manualQuery.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter(
        (i) =>
          i.displayName.toLowerCase().includes(q) ||
          i.barcode.toLowerCase().includes(q) ||
          i.slNo.toLowerCase() === q
      )
      .slice(0, 8);
  }, [items, manualQuery]);

  const processBarcode = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;

    const match = barcodeMap.get(cleaned.toLowerCase());
    if (!match) {
      setErrorMsg(`No SKU found with barcode "${cleaned}".`);
      if (soundEnabled) playScanBeep('error');
      return;
    }

    setErrorMsg(null);
    setSelectedId(match.id);
    if (openPopupOnScan) {
      setLastScanFeedback(null);
      if (soundEnabled) playScanBeep('ok');
      onOpenCountPopup(match);
      return;
    }
    const prevPhysical = getPhysicalTotal(match);
    const nextBucketQty = match[activeBucket] + 1;
    onIncrementBucket(match.id, activeBucket, 1);
    setLastScanFeedback({
      name: match.displayName,
      barcode: match.barcode,
      bucket: activeBucket,
      newBucketQty: nextBucketQty,
      newTotal: prevPhysical + 1,
    });
    if (soundEnabled) {
      playScanBeep(
        prevPhysical + 1 === match.quantityOnHand ? 'complete' : 'ok'
      );
    }
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    processBarcode(scanInput);
    setScanInput('');
    inputRef.current?.focus();
  };

  const handleManualQuickApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) {
      setErrorMsg('Select an item first by name, barcode, or Sl No.');
      return;
    }
    const parsed = Math.max(0, Math.floor(Number(manualQty) || 0));
    if (manualQty.trim() === '' || Number.isNaN(Number(manualQty))) {
      manualQtyRef.current?.focus();
      return;
    }
    setErrorMsg(null);
    if (manualQtyMode === 'add') {
      if (parsed > 0) {
        onIncrementBucket(selectedItem.id, activeBucket, parsed);
      }
    } else {
      const nextCounts: Record<StockBucket, number> = {
        storeStock: selectedItem.storeStock,
        display: selectedItem.display,
        displayShelf: selectedItem.displayShelf,
        reject: selectedItem.reject,
        [activeBucket]: parsed,
      };
      onManualSaveCounts(selectedItem.id, nextCounts, manualNote.trim());
    }
    if (soundEnabled) playScanBeep('ok');
    setManualQty('');
    manualQtyRef.current?.focus();
  };

  const handleManualSaveAll = () => {
    if (!selectedItem) return;
    onManualSaveCounts(selectedItem.id, manualDraft, manualNote.trim());
    if (soundEnabled) playScanBeep('ok');
  };

  const handleManualDecline = () => {
    if (!selectedItem) return;
    onSaveDecline(
      selectedItem.id,
      manualDraft,
      manualNote.trim() || 'Manual entry decline'
    );
    if (soundEnabled) playScanBeep('error');
  };

  const handleSelectManualItem = (item: InventoryItem) => {
    setSelectedId(item.id);
    setManualQuery('');
    setErrorMsg(null);
    window.setTimeout(() => {
      manualQtyRef.current?.focus();
    }, 30);
  };

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (
            el: HTMLVideoElement
          ) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser.');
      return;
    }

    if (!BarcodeDetectorCtor) {
      setCameraError(
        'Live camera barcode decoding is not supported in this browser. Use a USB/Bluetooth scanner, type the barcode, or use Manual Entry.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const detector = new BarcodeDetectorCtor({
        formats: [
          'code_128',
          'code_39',
          'ean_13',
          'ean_8',
          'upc_a',
          'qr_code',
        ],
      });

      let lastCode = '';
      let lastTime = 0;

      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const code = codes[0]?.rawValue?.trim();
          const now = Date.now();
          if (code && (code !== lastCode || now - lastTime > 1500)) {
            lastCode = code;
            lastTime = now;
            processBarcode(code);
          }
        } catch {
          // Ignore single frame detection failures
        }
      }, 280);
    } catch {
      setCameraError(
        'Camera permission was denied or no camera was detected.'
      );
      stopCamera();
    }
  };

  const draftTotal =
    manualDraft.storeStock +
    manualDraft.display +
    manualDraft.displayShelf +
    manualDraft.reject;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Scan & Manual Entry workbench + Active item panel */}
        <div className="lg:col-span-8 space-y-5">
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              {/* Scan vs Manual Mode Switcher */}
              <div className="inline-flex items-center p-1 bg-[#F1F5F9] border border-[#E5E7EB] rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => setInputMode('scan')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    inputMode === 'scan'
                      ? 'bg-[#EA580C] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Barcode className="w-3.5 h-3.5" />
                  Barcode Scan
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('manual')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    inputMode === 'manual'
                      ? 'bg-[#EA580C] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  Manual Entry
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSyncEnabled}
                  disabled={!canAutoSync}
                  onClick={onToggleAutoSync}
                  title={
                    canAutoSync
                      ? autoSyncEnabled
                        ? 'Auto-Sync ON: edits update Google Sheets automatically'
                        : 'Auto-Sync OFF: edits stay local until you click Push to Sheet'
                      : 'Auto-Sync is only available when connected to a Google Sheet'
                  }
                  className={`h-8 px-2.5 text-xs font-semibold border rounded-md inline-flex items-center gap-2 transition-colors disabled:opacity-50 ${
                    autoSyncEnabled && canAutoSync
                      ? 'border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]'
                      : 'border-[#D1D5DB] bg-white text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <span>
                    Auto-Sync {autoSyncEnabled && canAutoSync ? 'ON' : 'OFF'}
                  </span>
                  <span
                    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                      autoSyncEnabled && canAutoSync
                        ? 'bg-[#EA580C]'
                        : 'bg-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full bg-white transition-transform shadow-sm ${
                        autoSyncEnabled && canAutoSync
                          ? 'translate-x-3.5'
                          : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
                {canAutoSync && !autoSyncEnabled && dirtyCount > 0 && (
                  <button
                    type="button"
                    onClick={onPushAllToSheet}
                    className="h-8 px-3 text-xs font-semibold bg-[#EA580C] text-white rounded-md hover:bg-[#C2410C] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    Push to Sheet ({dirtyCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  className="h-8 px-2.5 text-xs font-medium border border-[#D1D5DB] bg-white rounded-md text-[#475569] hover:text-[#0F172A] hover:border-[#94A3B8] inline-flex items-center gap-1.5"
                  title="Toggle scan sound"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    Sound {soundEnabled ? 'On' : 'Off'}
                  </span>
                </button>
                {inputMode === 'scan' && (
                  <button
                    type="button"
                    onClick={cameraActive ? stopCamera : startCamera}
                    className={`h-8 px-3 text-xs font-medium border rounded-md inline-flex items-center gap-1.5 transition-colors ${
                      cameraActive
                        ? 'border-red-300 bg-red-50 text-red-700'
                        : 'border-[#D1D5DB] bg-white text-[#475569] hover:text-[#0F172A] hover:border-[#94A3B8]'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {cameraActive ? 'Stop Camera' : 'Camera Scan'}
                  </button>
                )}
              </div>
            </div>

            {/* Active Fixed Location Bucket + Mutually Exclusive Auto +1 / Popup Switches */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="inline-flex items-center p-1 bg-[#F1F5F9] border border-[#E5E7EB] rounded-lg gap-1 overflow-x-auto max-w-full">
                {(Object.keys(BUCKET_LABELS) as StockBucket[]).map((bucket) => (
                  <button
                    key={bucket}
                    type="button"
                    onClick={() => {
                      onChangeActiveBucket(bucket);
                      if (inputMode === 'scan') {
                        inputRef.current?.focus();
                      } else {
                        manualQtyRef.current?.focus();
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeBucket === bucket
                        ? 'bg-white text-[#EA580C] shadow-sm border border-[#FED7AA]'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {BUCKET_LABELS[bucket]}
                  </button>
                ))}
              </div>

              {inputMode === 'scan' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!openPopupOnScan}
                    onClick={() => setScanPopupMode(!openPopupOnScan)}
                    title="When ON, every barcode scan adds +1 to the selected location and turns Popup OFF"
                    className={`h-8 px-2.5 text-xs font-semibold border rounded-md inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                      !openPopupOnScan
                        ? 'border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]'
                        : 'border-[#D1D5DB] bg-white text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <span>Auto +1 → {BUCKET_LABELS[activeBucket]}</span>
                    <span
                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                        !openPopupOnScan ? 'bg-[#EA580C]' : 'bg-[#CBD5E1]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 rounded-full bg-white transition-transform shadow-sm ${
                          !openPopupOnScan
                            ? 'translate-x-3.5'
                            : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={openPopupOnScan}
                    onClick={() => setScanPopupMode(!openPopupOnScan)}
                    title="When ON, scanning opens the counting popup and turns Auto +1 OFF"
                    className={`h-8 px-2.5 text-xs font-semibold border rounded-md inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                      openPopupOnScan
                        ? 'border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]'
                        : 'border-[#D1D5DB] bg-white text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <span>Counting Popup</span>
                    <span
                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                        openPopupOnScan ? 'bg-[#EA580C]' : 'bg-[#CBD5E1]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 rounded-full bg-white transition-transform shadow-sm ${
                          openPopupOnScan
                            ? 'translate-x-3.5'
                            : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">
                  Active location:{' '}
                  <span className="font-semibold text-[#EA580C]">
                    {BUCKET_LABELS[activeBucket]}
                  </span>
                </p>
              )}
            </div>

            {inputMode === 'scan' ? (
              /* Barcode scanner input */
              <div className="space-y-2.5">
                <form onSubmit={handleScanSubmit} className="flex gap-2">
                  <div className="relative flex-1">
                    <Barcode className="w-4 h-4 text-[#EA580C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder={
                        openPopupOnScan
                          ? `Scan barcode to open counting popup (${BUCKET_LABELS[activeBucket]})...`
                          : `Scan barcode to add +1 to ${BUCKET_LABELS[activeBucket]}...`
                      }
                      className="w-full h-12 pl-10 pr-4 font-mono text-sm border border-[#D1D5DB] rounded-lg bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-12 px-6 text-sm font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0"
                  >
                    {openPopupOnScan ? 'Count Popup' : 'Scan +1'}
                  </button>
                </form>
                {lastScanFeedback && !errorMsg && (
                  <div
                    role="status"
                    className="px-3.5 py-2.5 rounded-lg border border-[#FED7AA] bg-[#FFF7ED] text-xs text-[#9A3412] flex items-center justify-between gap-3"
                  >
                    <span className="truncate">
                      <span className="font-bold text-[#EA580C]">
                        +1 added to {BUCKET_LABELS[lastScanFeedback.bucket]}
                      </span>{' '}
                      · {lastScanFeedback.name}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-[#C2410C] whitespace-nowrap shrink-0">
                      {BUCKET_LABELS[lastScanFeedback.bucket]}:{' '}
                      {lastScanFeedback.newBucketQty} · Total:{' '}
                      {lastScanFeedback.newTotal}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              /* Manual entry fast lookup + quick quantity form */
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#EA580C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={manualSearchRef}
                    type="text"
                    value={manualQuery}
                    onChange={(e) => setManualQuery(e.target.value)}
                    placeholder="Type product name, barcode, or Sl No to select item..."
                    className="w-full h-11 pl-10 pr-4 text-sm border border-[#D1D5DB] rounded-lg bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#EA580C]"
                  />
                  {manualResults.length > 0 && (
                    <div className="absolute z-20 left-0 right-0 mt-1.5 bg-white border border-[#D1D5DB] rounded-lg divide-y divide-[#F1F5F9] max-h-60 overflow-y-auto shadow-lg">
                      {manualResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectManualItem(item)}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-[#FFF7ED] transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] truncate">
                              {item.displayName}
                            </p>
                            <p className="text-[11px] font-mono text-[#64748B] tabular-nums mt-0.5">
                              {item.barcode || 'No barcode'} · Sl #{item.slNo} ·
                              On Hand: {item.quantityOnHand}
                            </p>
                          </div>
                          <span className="text-[11px] font-mono tabular-nums font-semibold text-[#EA580C] shrink-0">
                            Count: {getPhysicalTotal(item)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleManualQuickApply}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  <div className="inline-flex items-center p-1 bg-[#F1F5F9] border border-[#E5E7EB] rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => setManualQtyMode('add')}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        manualQtyMode === 'add'
                          ? 'bg-white text-[#EA580C] shadow-sm'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      + Add Qty
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualQtyMode('set')}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        manualQtyMode === 'set'
                          ? 'bg-white text-[#EA580C] shadow-sm'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      = Set Qty
                    </button>
                  </div>

                  <input
                    ref={manualQtyRef}
                    type="number"
                    min={0}
                    value={manualQty}
                    onChange={(e) => setManualQty(e.target.value)}
                    placeholder={`Qty for ${BUCKET_LABELS[activeBucket]}`}
                    className="flex-1 min-w-[140px] h-10 px-3.5 font-mono tabular-nums text-sm border border-[#D1D5DB] rounded-lg bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#EA580C]"
                  />

                  <button
                    type="submit"
                    disabled={!selectedItem}
                    className="h-10 px-5 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    {manualQtyMode === 'add'
                      ? `Add to ${BUCKET_LABELS[activeBucket]}`
                      : `Set ${BUCKET_LABELS[activeBucket]}`}
                  </button>
                </form>
              </div>
            )}

            {errorMsg && (
              <div className="mt-3 px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {errorMsg}
                </span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  aria-label="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {cameraError && (
              <div className="mt-3 px-3.5 py-2.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
                {cameraError}
              </div>
            )}

            {cameraActive && inputMode === 'scan' && (
              <div className="mt-4 rounded-lg overflow-hidden border border-[#E5E7EB] bg-black max-h-64 flex items-center justify-center">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="w-full max-h-64 object-cover"
                />
              </div>
            )}
          </section>

          {/* Active Item Adjustment Panel */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {!selectedItem ? (
              <div className="py-10 text-center">
                {inputMode === 'scan' ? (
                  <Barcode
                    className="w-8 h-8 text-[#CBD5E1] mx-auto mb-2.5"
                    strokeWidth={1.5}
                  />
                ) : (
                  <Keyboard
                    className="w-8 h-8 text-[#CBD5E1] mx-auto mb-2.5"
                    strokeWidth={1.5}
                  />
                )}
                <p className="text-sm font-semibold text-[#0F172A]">
                  Ready to count
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  {inputMode === 'scan'
                    ? 'Scan a barcode above or search by product name on the right to adjust stock counts.'
                    : 'Search and pick an item above to enter exact quantities manually across all 4 locations.'}
                </p>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[#64748B]">
                      {selectedItem.barcode || 'No barcode'} · Sl #
                      {selectedItem.slNo} · {selectedItem.category}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold text-[#0F172A]">
                      {selectedItem.displayName}
                    </h3>
                    <p className="mt-1 text-xs text-[#64748B] font-mono tabular-nums">
                      Sales Price: {formatCurrency(selectedItem.salesPrice)}
                    </p>
                  </div>

                  <div className="flex items-center gap-6 shrink-0">
                    <div className="text-right">
                      <p className="text-[11px] font-medium text-[#64748B]">
                        System On Hand
                      </p>
                      <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A]">
                        {selectedItem.quantityOnHand}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-medium text-[#64748B]">
                        Physical Total
                      </p>
                      <p className="font-mono tabular-nums text-2xl font-bold text-[#EA580C]">
                        {inputMode === 'manual'
                          ? draftTotal
                          : getPhysicalTotal(selectedItem)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-medium text-[#64748B]">
                        Short / Over
                      </p>
                      {(() => {
                        const diff =
                          inputMode === 'manual'
                            ? draftTotal - selectedItem.quantityOnHand
                            : getShortOver(selectedItem);
                        const status = getAuditStatus(selectedItem);
                        return (
                          <p
                            className={`font-mono tabular-nums text-2xl font-bold ${
                              diff < 0 || status === 'Short'
                                ? 'text-red-600'
                                : diff > 0 || status === 'Over'
                                  ? 'text-amber-600'
                                  : status === 'Match' || diff === 0
                                    ? 'text-emerald-700'
                                    : 'text-[#64748B]'
                            }`}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </p>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {(Object.keys(BUCKET_LABELS) as StockBucket[]).map(
                    (bucket) => {
                      const val =
                        inputMode === 'manual'
                          ? manualDraft[bucket]
                          : selectedItem[bucket];
                      const isTarget = activeBucket === bucket;
                      return (
                        <div
                          key={bucket}
                          className={`p-3.5 rounded-lg border transition-colors ${
                            isTarget
                              ? 'border-[#F97316] bg-[#FFF7ED]'
                              : 'border-[#E5E7EB] bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                onChangeActiveBucket(bucket);
                                if (inputMode === 'scan') {
                                  inputRef.current?.focus();
                                }
                              }}
                              className={`text-xs font-semibold text-left truncate transition-colors ${
                                isTarget
                                  ? 'text-[#C2410C]'
                                  : 'text-[#475569] hover:text-[#0F172A]'
                              }`}
                            >
                              {BUCKET_LABELS[bucket]}
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isTarget}
                              aria-label={`Fix scanning to ${BUCKET_LABELS[bucket]}`}
                              onClick={() => {
                                onChangeActiveBucket(bucket);
                                if (inputMode === 'scan') {
                                  inputRef.current?.focus();
                                }
                              }}
                              className="inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus:outline-none"
                            >
                              <span
                                className={`text-[10px] font-semibold ${
                                  isTarget ? 'text-[#EA580C]' : 'text-[#94A3B8]'
                                }`}
                              >
                                {isTarget ? 'Scan ON' : 'Off'}
                              </span>
                              <span
                                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                                  isTarget ? 'bg-[#EA580C]' : 'bg-[#CBD5E1]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3 w-3 rounded-full bg-white transition-transform shadow-sm ${
                                    isTarget
                                      ? 'translate-x-3.5'
                                      : 'translate-x-0.5'
                                  }`}
                                />
                              </span>
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (inputMode === 'manual') {
                                  setManualDraft((prev) => ({
                                    ...prev,
                                    [bucket]: Math.max(0, prev[bucket] - 1),
                                  }));
                                } else {
                                  onIncrementBucket(
                                    selectedItem.id,
                                    bucket,
                                    -1
                                  );
                                }
                              }}
                              disabled={val <= 0}
                              className="h-9 w-9 flex items-center justify-center border border-[#D1D5DB] bg-white rounded-md text-[#0F172A] hover:border-[#EA580C] disabled:opacity-40"
                              aria-label={`Decrease ${BUCKET_LABELS[bucket]}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={val}
                              onChange={(e) => {
                                const next = Math.max(
                                  0,
                                  Math.floor(Number(e.target.value) || 0)
                                );
                                if (inputMode === 'manual') {
                                  setManualDraft((prev) => ({
                                    ...prev,
                                    [bucket]: next,
                                  }));
                                } else {
                                  onSetBucket(selectedItem.id, bucket, next);
                                }
                              }}
                              onFocus={(e) => e.currentTarget.select()}
                              className="w-full h-9 text-center font-mono tabular-nums text-base font-semibold border border-[#D1D5DB] bg-white rounded-md text-[#0F172A] focus:outline-none focus:border-[#EA580C]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (inputMode === 'manual') {
                                  setManualDraft((prev) => ({
                                    ...prev,
                                    [bucket]: prev[bucket] + 1,
                                  }));
                                } else {
                                  onIncrementBucket(selectedItem.id, bucket, 1);
                                }
                              }}
                              className="h-9 w-9 flex items-center justify-center border border-[#D1D5DB] bg-white rounded-md text-[#0F172A] hover:border-[#EA580C]"
                              aria-label={`Increase ${BUCKET_LABELS[bucket]}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>

                {inputMode === 'manual' && (
                  <div className="mt-4">
                    <input
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      placeholder="Optional note / decline reason (e.g. 2 pcs damaged on shelf)..."
                      className="w-full h-9 px-3 text-xs border border-[#D1D5DB] rounded-md bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E7EB] text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[#64748B]">
                    <span>
                      Status:{' '}
                      <strong
                        className={
                          getAuditStatus(selectedItem) === 'Declined' ||
                          getAuditStatus(selectedItem) === 'Short'
                            ? 'text-red-600'
                            : getAuditStatus(selectedItem) === 'Match'
                              ? 'text-emerald-700'
                              : 'text-[#0F172A]'
                        }
                      >
                        {getAuditStatus(selectedItem)}
                      </strong>
                      {selectedItem.declineNote
                        ? ` · ${selectedItem.declineNote}`
                        : ''}
                      {!autoSyncEnabled && selectedItem.isDirty
                        ? ' · Unsaved change'
                        : ''}
                    </span>
                    {canAutoSync &&
                      autoSyncEnabled &&
                      autoSyncStatus === 'syncing' && (
                        <span className="inline-flex items-center gap-1 text-[#EA580C] font-medium">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Saving...
                        </span>
                      )}
                    {canAutoSync &&
                      autoSyncEnabled &&
                      autoSyncStatus === 'saved' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          {autoSyncMessage || 'Synced'}
                        </span>
                      )}
                    {canAutoSync &&
                      autoSyncEnabled &&
                      autoSyncStatus === 'error' && (
                        <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                          <AlertCircle className="w-3 h-3" />
                          {autoSyncMessage || 'Sync failed'}
                        </span>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSavingRow?.(selectedItem.id)}
                      onClick={() => {
                        if (inputMode === 'manual') {
                          handleManualSaveAll();
                        } else if (onSaveRow) {
                          onSaveRow(selectedItem.id);
                          if (soundEnabled) playScanBeep('ok');
                        } else {
                          onManualSaveCounts(selectedItem.id, {
                            storeStock: selectedItem.storeStock,
                            display: selectedItem.display,
                            displayShelf: selectedItem.displayShelf,
                            reject: selectedItem.reject,
                          });
                          if (soundEnabled) playScanBeep('ok');
                        }
                      }}
                      className={`h-8 px-3 text-xs font-semibold rounded-md inline-flex items-center gap-1 transition-colors disabled:opacity-60 ${
                        selectedItem.isDirty || inputMode === 'manual'
                          ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                          : 'border border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C] hover:bg-[#EA580C] hover:text-white'
                      }`}
                    >
                      {isSavingRow?.(selectedItem.id) ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      {isSavingRow?.(selectedItem.id) ? 'Saving...' : 'Save'}
                    </button>

                    <button
                      type="button"
                      disabled={
                        !selectedItem.isDirty && !selectedItem.sessionChanged
                      }
                      onClick={() => onCancelItem(selectedItem.id)}
                      className="h-8 px-3 text-xs font-medium border border-[#D1D5DB] bg-white text-[#475569] rounded-md hover:text-[#0F172A] hover:border-[#94A3B8] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Cancel
                    </button>

                    {inputMode === 'manual' ? (
                      <button
                        type="button"
                        onClick={handleManualDecline}
                        className="h-8 px-3 text-xs font-semibold border border-red-200 bg-red-50 text-red-700 rounded-md hover:bg-red-100 inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenCountPopup(selectedItem)}
                        className="h-8 px-3 text-xs font-semibold border border-red-200 bg-red-50 text-red-700 rounded-md hover:bg-red-100 inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline / Popup
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onQuickMatch(selectedItem, activeBucket)}
                      className="h-8 px-3 text-xs font-semibold bg-emerald-600 text-white rounded-md hover:bg-emerald-700 inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Match
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right: Quick search + Recent Activity Log */}
        <div className="lg:col-span-4 space-y-5">
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <h3 className="font-display text-sm font-bold text-[#0F172A] mb-3">
              Find Item Without Barcode
            </h3>
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, code, or Sl No..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-[#D1D5DB] rounded-md bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#EA580C]"
              />
            </div>
            {searchResults.length > 0 && (
              <div className="mt-2 border border-[#E5E7EB] bg-white rounded-lg divide-y divide-[#F1F5F9] max-h-64 overflow-y-auto shadow-sm">
                {searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setSearchTerm('');
                      setErrorMsg(null);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-[#FFF7ED] transition-colors"
                  >
                    <p className="text-xs font-semibold text-[#0F172A] truncate">
                      {item.displayName}
                    </p>
                    <p className="text-[11px] font-mono text-[#64748B] tabular-nums">
                      {item.barcode || 'No barcode'} · On Hand:{' '}
                      {item.quantityOnHand} · Count: {getPhysicalTotal(item)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#0F172A]">
                Recent Activity Log
              </h3>
              <span className="px-2 py-0.5 rounded bg-[#FFF7ED] text-[11px] font-mono font-semibold tabular-nums text-[#C2410C]">
                {scanLog.length}
              </span>
            </div>
            {scanLog.length === 0 ? (
              <p className="px-5 py-8 text-xs text-center text-[#94A3B8]">
                Scanned and manual adjustments will appear here with undo
                support.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9] max-h-[340px] overflow-y-auto">
                {scanLog.slice(0, 25).map((entry) => (
                  <div
                    key={entry.id}
                    className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-[#F8FAFC]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0F172A] truncate">
                        {entry.displayName}
                      </p>
                      <p className="text-[11px] text-[#64748B] font-mono tabular-nums mt-0.5">
                        {BUCKET_LABELS[entry.bucket]}: {entry.previousValue} →{' '}
                        <span className="text-[#EA580C] font-semibold">
                          {entry.newValue}
                        </span>{' '}
                        ({entry.delta > 0 ? `+${entry.delta}` : entry.delta})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUndoScan(entry.id)}
                      className="p-1 text-[#64748B] hover:text-[#EA580C] rounded hover:bg-[#FFF7ED] shrink-0"
                      title="Undo this adjustment"
                      aria-label="Undo"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Dedicated Scanned SKUs List (full width below workbench) */}
      <ScannedSkusList
        items={items}
        scanLog={scanLog}
        title="Scanned SKUs List"
        defaultScope="session"
        selectedId={selectedId}
        onSelectItem={(item) => {
          setSelectedId(item.id);
          setErrorMsg(null);
        }}
        onOpenCountPopup={onOpenCountPopup}
        onSaveRow={onSaveRow}
        savingRowIds={savingRowIds}
        onRequestResetRow={onRequestResetRow}
        resettingRowIds={resettingRowIds}
        onCancelItem={onCancelItem}
      />
    </div>
  );
};
