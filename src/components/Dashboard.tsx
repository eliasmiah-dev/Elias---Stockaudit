import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  LayoutDashboard,
  Table2,
  Barcode,
  AlertTriangle,
  FileSpreadsheet,
  SlidersHorizontal,
  Download,
  RefreshCw,
  LogOut,
  Search,
  ExternalLink,
  UploadCloud,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  Unlock,
  KeyRound,
  RotateCcw,
} from 'lucide-react';
import {
  ActiveView,
  AuditDecision,
  AuditFilter,
  ColumnMap,
  FormulaProtectionMap,
  InventoryItem,
  LoadedSheetSource,
  LockedSheetConfig,
  ScanLogEntry,
  StockBucket,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';
import {
  fetchSheetValues,
  syncChangesToGoogleSheet,
  WorkspaceApiError,
} from '../lib/googleWorkspace';
import {
  buildInventoryItems,
  computeAuditMetrics,
  detectColumnMap,
  detectFormulaProtection,
  exportAuditReportCsv,
  parseCsv,
} from '../lib/inventoryParser';
import {
  clearLockedSheetConfig,
  loadLockedSheetConfig,
  saveLockedSheetConfig,
} from '../lib/sheetLock';
import { OverviewView } from './OverviewView';
import { InventoryTable } from './InventoryTable';
import { BarcodeScannerView } from './BarcodeScannerView';
import { ScannedSkusList } from './ScannedSkusList';
import { SheetPickerModal } from './SheetPickerModal';
import { ColumnMapModal } from './ColumnMapModal';
import { SyncConfirmModal } from './SyncConfirmModal';
import { SheetLockModal } from './SheetLockModal';
import { CountingModal } from './CountingModal';
import { AutoSyncConfirmModal } from './AutoSyncConfirmModal';
import { ResetPasswordModal } from './ResetPasswordModal';
import {
  PasswordSettingsModal,
  PasswordSettingsTab,
} from './PasswordSettingsModal';

const SCAN_BUCKET_STORAGE_KEY = 'stockaudit_scan_bucket_v1';
const ACTIVE_SHEET_STORAGE_KEY = 'stockaudit_active_sheet_v1';
const AUTO_SYNC_STORAGE_KEY = 'stockaudit_auto_sync_v1';

function loadSavedAutoSync(): boolean {
  try {
    return window.localStorage.getItem(AUTO_SYNC_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveAutoSyncPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_SYNC_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}
const VALID_BUCKETS: StockBucket[] = [
  'storeStock',
  'display',
  'displayShelf',
  'reject',
];

interface SavedActiveSheet {
  spreadsheetId: string;
  spreadsheetName: string;
  sheetTitle: string;
  webViewLink?: string;
}

function loadSavedActiveSheet(): SavedActiveSheet | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_SHEET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedActiveSheet>;
    if (
      typeof parsed.spreadsheetId === 'string' &&
      parsed.spreadsheetId.trim() !== '' &&
      typeof parsed.spreadsheetName === 'string' &&
      typeof parsed.sheetTitle === 'string' &&
      parsed.sheetTitle.trim() !== ''
    ) {
      return {
        spreadsheetId: parsed.spreadsheetId,
        spreadsheetName: parsed.spreadsheetName,
        sheetTitle: parsed.sheetTitle,
        webViewLink:
          typeof parsed.webViewLink === 'string' ? parsed.webViewLink : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveActiveSheet(sheet: SavedActiveSheet): void {
  try {
    window.localStorage.setItem(
      ACTIVE_SHEET_STORAGE_KEY,
      JSON.stringify(sheet)
    );
  } catch {
    // Ignore storage errors
  }
}

function loadSavedScanBucket(): StockBucket {
  try {
    const saved = window.localStorage.getItem(SCAN_BUCKET_STORAGE_KEY);
    if (saved && VALID_BUCKETS.includes(saved as StockBucket)) {
      return saved as StockBucket;
    }
  } catch {
    // Ignore storage errors
  }
  return 'storeStock';
}

interface DashboardProps {
  user: User;
  accessToken: string;
  sessionNeedsReconnect?: boolean;
  isReconnecting?: boolean;
  reconnectNotice?: string | null;
  onReconnect?: () => void;
  onAuthError: () => void;
  onSignOut: () => void;
}

const FILTER_TABS: Array<{ id: AuditFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'discrepancy', label: 'Discrepancy' },
  { id: 'declined', label: 'Declined' },
  { id: 'short', label: 'Short' },
  { id: 'over', label: 'Over' },
  { id: 'matched', label: 'Match' },
  { id: 'pending', label: 'Pending' },
  { id: 'edited', label: 'Edited' },
  { id: 'no-barcode', label: 'No Barcode' },
];

export const Dashboard: React.FC<DashboardProps> = ({
  user,
  accessToken,
  sessionNeedsReconnect = false,
  isReconnecting = false,
  reconnectNotice = null,
  onReconnect,
  onAuthError,
  onSignOut,
}) => {
  const [source, setSource] = useState<LoadedSheetSource | null>(null);
  const [savedSheet, setSavedSheet] = useState<SavedActiveSheet | null>(() =>
    loadSavedActiveSheet()
  );
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [scanLog, setScanLog] = useState<ScanLogEntry[]>([]);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);

  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [filter, setFilter] = useState<AuditFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [columnMapOpen, setColumnMapOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [lockedConfig, setLockedConfig] = useState<LockedSheetConfig | null>(
    () => loadLockedSheetConfig()
  );
  const [countingItemId, setCountingItemId] = useState<string | null>(null);
  const [activeBucket, setActiveBucket] = useState<StockBucket>(() =>
    loadSavedScanBucket()
  );
  const [countingBucket, setCountingBucket] = useState<StockBucket>(() =>
    loadSavedScanBucket()
  );
  const autoLoadedLockRef = useRef(false);

  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() =>
    loadSavedAutoSync()
  );
  const [autoSyncConfirmOpen, setAutoSyncConfirmOpen] = useState(false);
  const [autoSyncStatus, setAutoSyncStatus] = useState<
    'idle' | 'syncing' | 'saved' | 'error'
  >('idle');
  const [autoSyncMessage, setAutoSyncMessage] = useState<string | null>(null);
  const [savingRowIds, setSavingRowIds] = useState<Set<string>>(() => new Set());
  const [resetTargetItem, setResetTargetItem] = useState<InventoryItem | null>(
    null
  );
  const [resetPasswordModalOpen, setResetPasswordModalOpen] = useState(false);
  const [resetAllModalOpen, setResetAllModalOpen] = useState(false);
  const [passwordSettingsOpen, setPasswordSettingsOpen] = useState(false);
  const [passwordSettingsTab, setPasswordSettingsTab] =
    useState<PasswordSettingsTab>('reset');
  const [resettingRowIds, setResettingRowIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isResettingAll, setIsResettingAll] = useState(false);

  const latestItemsRef = useRef<InventoryItem[]>(items);
  latestItemsRef.current = items;
  const latestSourceRef = useRef<LoadedSheetSource | null>(source);
  latestSourceRef.current = source;
  const accessTokenRef = useRef<string>(accessToken);
  accessTokenRef.current = accessToken;
  const autoSyncEnabledRef = useRef(autoSyncEnabled);
  autoSyncEnabledRef.current = autoSyncEnabled;
  const pendingAutoSyncIdsRef = useRef<Set<string>>(new Set());
  const autoSyncTimerRef = useRef<number | null>(null);
  const autoSyncChainRef = useRef<Promise<void>>(Promise.resolve());
  const pushInFlightCountRef = useRef<number>(0);
  const pullInFlightRef = useRef<boolean>(false);

  const [toast, setToast] = useState<{
    kind: 'success' | 'error';
    message: string;
    shownAt: number;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [matchPopup, setMatchPopup] = useState<{
    id: string;
    name: string;
    barcode: string;
    slNo: string;
    qty: number;
    onHand: number;
    shownAt: number;
  } | null>(null);
  const matchPopupTimerRef = useRef<number | null>(null);

  const [declinePopup, setDeclinePopup] = useState<{
    id: string;
    name: string;
    barcode: string;
    slNo: string;
    qty: number;
    onHand: number;
    note: string;
  } | null>(null);

  const showMatchPopup = (item: InventoryItem) => {
    const qty = getPhysicalTotal(item);
    const payload = {
      id: item.id,
      name: item.displayName,
      barcode: item.barcode,
      slNo: item.slNo,
      qty,
      onHand: item.quantityOnHand,
      shownAt: Date.now(),
    };
    setMatchPopup(payload);
    if (matchPopupTimerRef.current !== null) {
      window.clearTimeout(matchPopupTimerRef.current);
    }
    matchPopupTimerRef.current = window.setTimeout(() => {
      setMatchPopup((curr) =>
        curr?.shownAt === payload.shownAt ? null : curr
      );
      matchPopupTimerRef.current = null;
    }, 4000);
  };

  useEffect(() => {
    return () => {
      if (matchPopupTimerRef.current !== null) {
        window.clearTimeout(matchPopupTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (kind: 'success' | 'error', message: string) => {
    const payload = { kind, message, shownAt: Date.now() };
    setToast(payload);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.shownAt === payload.shownAt ? null : curr));
      toastTimerRef.current = null;
    }, 3800);
  };

  const metrics = useMemo(() => computeAuditMetrics(items), [items]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => set.add(i.category));
    return Array.from(set).sort();
  }, [items]);

  const dirtyItems = useMemo(() => items.filter((i) => i.isDirty), [items]);

  const resettableItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.storeStock > 0 ||
          i.display > 0 ||
          i.displayShelf > 0 ||
          i.reject > 0 ||
          (i.sheetPhysicalStock !== null && i.sheetPhysicalStock !== 0) ||
          i.hasCountInput ||
          i.auditDecision !== 'none' ||
          i.declineNote.trim() !== '' ||
          i.sessionChanged ||
          i.isDirty
      ),
    [items]
  );

  const protectedFormulaLabels = useMemo(() => {
    if (!source) return [] as string[];
    const labelOf = (idx: number | null, fallback: string) =>
      idx !== null && source.headers[idx]?.trim()
        ? source.headers[idx].trim()
        : fallback;
    const labels: string[] = [];
    const fp = source.formulaProtection;
    const cm = source.columnMap;
    if (fp.physicalFormula && cm.physicalFormula !== null)
      labels.push(labelOf(cm.physicalFormula, 'Physical Formula'));
    if (fp.physicalStock && cm.physicalStock !== null)
      labels.push(labelOf(cm.physicalStock, 'Physical Stock'));
    if (fp.shortOver && cm.shortOver !== null)
      labels.push(labelOf(cm.shortOver, 'Short & Over'));
    if (fp.status && cm.status !== null)
      labels.push(labelOf(cm.status, 'Status'));
    if (fp.storeStock && cm.storeStock !== null)
      labels.push(labelOf(cm.storeStock, 'Store Stock'));
    if (fp.display && cm.display !== null)
      labels.push(labelOf(cm.display, 'Display'));
    if (fp.displayShelf && cm.displayShelf !== null)
      labels.push(labelOf(cm.displayShelf, 'Display Shelf'));
    if (fp.reject && cm.reject !== null)
      labels.push(labelOf(cm.reject, 'Reject'));
    return labels;
  }, [source]);

  const handleChangeActiveBucket = (bucket: StockBucket) => {
    setActiveBucket(bucket);
    setCountingBucket(bucket);
    try {
      window.localStorage.setItem(SCAN_BUCKET_STORAGE_KEY, bucket);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }

      const status = getAuditStatus(item);
      const diff = getShortOver(item);

      if (
        activeView === 'discrepancies' &&
        diff === 0 &&
        status !== 'Declined'
      ) {
        return false;
      }

      if (activeView !== 'discrepancies') {
        if (filter === 'counted' && status === 'Pending') return false;
        if (filter === 'pending' && status !== 'Pending') return false;
        if (filter === 'discrepancy' && diff === 0 && status !== 'Declined')
          return false;
        if (filter === 'declined' && status !== 'Declined') return false;
        if (filter === 'short' && diff >= 0) return false;
        if (filter === 'over' && diff <= 0) return false;
        if (filter === 'matched' && status !== 'Match') return false;
        if (filter === 'edited' && !item.isDirty) return false;
        if (filter === 'no-barcode' && item.barcode.trim() !== '') return false;
      }

      if (q) {
        const matches =
          item.displayName.toLowerCase().includes(q) ||
          item.barcode.toLowerCase().includes(q) ||
          item.slNo.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [items, activeView, filter, categoryFilter, searchQuery]);

  const loadGoogleSheetTab = async (
    spreadsheetId: string,
    spreadsheetName: string,
    sheetTitle: string,
    webViewLink?: string
  ) => {
    if (!accessToken) {
      onAuthError();
      return;
    }
    setIsLoadingSheet(true);
    try {
      const { values, formulasSample } = await fetchSheetValues(
        accessToken,
        spreadsheetId,
        sheetTitle
      );

      if (values.length === 0) {
        setSource({
          kind: 'google-sheet',
          spreadsheetId,
          spreadsheetName,
          sheetTitle,
          headers: [],
          rawRows: [],
          columnMap: detectColumnMap([]),
          formulaProtection: {
            physicalFormula: false,
            physicalStock: false,
            shortOver: false,
            status: false,
            storeStock: false,
            display: false,
            displayShelf: false,
            reject: false,
          },
          lastLoadedAt: Date.now(),
          webViewLink,
        });
        setItems([]);
        setScanLog([]);
        showToast('error', `Sheet tab "${sheetTitle}" is empty.`);
        return;
      }

      const columnMap = detectColumnMap(values);
      const headers = values[columnMap.headerRowIndex] ?? [];
      const formulaProtection = detectFormulaProtection(
        formulasSample,
        columnMap
      );
      const builtItems = buildInventoryItems(values, columnMap);

      const nextSaved: SavedActiveSheet = {
        spreadsheetId,
        spreadsheetName,
        sheetTitle,
        webViewLink,
      };
      saveActiveSheet(nextSaved);
      setSavedSheet(nextSaved);
      setSource({
        kind: 'google-sheet',
        spreadsheetId,
        spreadsheetName,
        sheetTitle,
        headers,
        rawRows: values,
        columnMap,
        formulaProtection,
        lastLoadedAt: Date.now(),
        webViewLink,
      });
      setItems(builtItems);
      setScanLog([]);
      setAutoSyncStatus('idle');
      setAutoSyncMessage(null);
      pendingAutoSyncIdsRef.current.clear();
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
      setActiveView('overview');
      setFilter('all');
      setCategoryFilter('all');
      setSearchQuery('');
      showToast(
        'success',
        `Loaded ${builtItems.length.toLocaleString()} items from "${sheetTitle}".`
      );
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthError();
        return;
      }
      throw err;
    } finally {
      setIsLoadingSheet(false);
    }
  };

  const handleLoadCsv = (fileName: string, text: string) => {
    const rows = parseCsv(text);
    const columnMap = detectColumnMap(rows);
    const headers = rows[columnMap.headerRowIndex] ?? [];
    const builtItems = buildInventoryItems(rows, columnMap);

    setSource({
      kind: 'csv',
      spreadsheetName: fileName,
      sheetTitle: 'Local CSV',
      headers,
      rawRows: rows,
      columnMap,
      formulaProtection: {
        physicalFormula: true,
        physicalStock: false,
        shortOver: false,
        status: false,
        storeStock: false,
        display: false,
        displayShelf: false,
        reject: false,
      },
      lastLoadedAt: Date.now(),
    });
    setItems(builtItems);
    setScanLog([]);
    setAutoSyncEnabled(false);
    setAutoSyncStatus('idle');
    setAutoSyncMessage(null);
    pendingAutoSyncIdsRef.current.clear();
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }
    setActiveView('overview');
    setFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
    showToast(
      'success',
      `Opened ${builtItems.length.toLocaleString()} items from ${fileName}.`
    );
  };

  const handleRefreshSheet = async () => {
    if (!source || source.kind !== 'google-sheet' || !source.spreadsheetId) {
      return;
    }
    if (dirtyItems.length > 0) {
      const ok = window.confirm(
        `You have ${dirtyItems.length} unsaved change(s). Reloading from Google Sheets will discard them. Continue?`
      );
      if (!ok) return;
    }
    try {
      await loadGoogleSheetTab(
        source.spreadsheetId,
        source.spreadsheetName,
        source.sheetTitle,
        source.webViewLink
      );
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to refresh sheet.'
      );
    }
  };

  const checkDirty = (
    item: InventoryItem,
    next: Pick<
      InventoryItem,
      | 'storeStock'
      | 'display'
      | 'displayShelf'
      | 'reject'
      | 'auditDecision'
      | 'declineNote'
    >
  ): boolean => {
    return (
      next.storeStock !== item.original.storeStock ||
      next.display !== item.original.display ||
      next.displayShelf !== item.original.displayShelf ||
      next.reject !== item.original.reject ||
      next.auditDecision !== item.original.auditDecision ||
      next.declineNote !== item.original.declineNote
    );
  };

  // Auto-open the locked or last-connected Google Sheet whenever a valid token is active.
  useEffect(() => {
    if (!accessToken || autoLoadedLockRef.current || source) {
      return;
    }
    const target =
      lockedConfig &&
      lockedConfig.kind === 'google-sheet' &&
      lockedConfig.spreadsheetId
        ? {
            spreadsheetId: lockedConfig.spreadsheetId,
            spreadsheetName: lockedConfig.spreadsheetName,
            sheetTitle: lockedConfig.sheetTitle,
            webViewLink: lockedConfig.webViewLink,
            label: 'locked',
          }
        : savedSheet
          ? {
              spreadsheetId: savedSheet.spreadsheetId,
              spreadsheetName: savedSheet.spreadsheetName,
              sheetTitle: savedSheet.sheetTitle,
              webViewLink: savedSheet.webViewLink,
              label: 'saved',
            }
          : null;

    if (!target) return;

    autoLoadedLockRef.current = true;
    loadGoogleSheetTab(
      target.spreadsheetId,
      target.spreadsheetName,
      target.sheetTitle,
      target.webViewLink
    ).catch((err) => {
      autoLoadedLockRef.current = false;
      showToast(
        'error',
        err instanceof Error
          ? `Could not auto-load ${target.label} sheet: ${err.message}`
          : `Could not auto-load ${target.label} sheet.`
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, lockedConfig, savedSheet, source]);

  const checkDirtySnapshot = (
    baseline: InventoryItem['original'],
    next: Pick<
      InventoryItem,
      | 'storeStock'
      | 'display'
      | 'displayShelf'
      | 'reject'
      | 'auditDecision'
      | 'declineNote'
    >
  ): boolean => {
    return (
      next.storeStock !== baseline.storeStock ||
      next.display !== baseline.display ||
      next.displayShelf !== baseline.displayShelf ||
      next.reject !== baseline.reject ||
      next.auditDecision !== baseline.auditDecision ||
      next.declineNote !== baseline.declineNote
    );
  };

  const pushRowsToSheet = (
    rowsToSync: InventoryItem[],
    opts?: { isCancel?: boolean }
  ): Promise<void> => {
    const run = async () => {
      const currentSource = latestSourceRef.current;
      if (
        !currentSource ||
        currentSource.kind !== 'google-sheet' ||
        !currentSource.spreadsheetId ||
        rowsToSync.length === 0
      ) {
        return;
      }

      const token = accessTokenRef.current;
      if (!token) {
        onAuthError();
        return;
      }

      pushInFlightCountRef.current += 1;
      setAutoSyncStatus('syncing');
      setAutoSyncMessage(null);
      try {
        await syncChangesToGoogleSheet(
          token,
          currentSource.spreadsheetId,
          currentSource.sheetTitle,
          rowsToSync,
          currentSource.columnMap,
          currentSource.formulaProtection,
          currentSource.headers
        );

        const syncedById = new Map(rowsToSync.map((r) => [r.id, r]));
        const nextItems = latestItemsRef.current.map((item) => {
          const written = syncedById.get(item.id);
          if (!written) return item;
          const nextOriginal = {
            storeStock: written.storeStock,
            display: written.display,
            displayShelf: written.displayShelf,
            reject: written.reject,
            hasCountInput: written.hasCountInput,
            sheetPhysicalStock: written.sheetPhysicalStock,
            auditDecision: written.auditDecision,
            declineNote: written.declineNote,
          };
          const stillDirty = checkDirtySnapshot(nextOriginal, item);
          return {
            ...item,
            original: nextOriginal,
            initialBaseline: opts?.isCancel && !stillDirty
              ? nextOriginal
              : item.initialBaseline,
            isDirty: stillDirty,
            sessionChanged: opts?.isCancel ? stillDirty : true,
          };
        });
        latestItemsRef.current = nextItems;
        setItems(nextItems);

        setAutoSyncStatus('saved');
        setAutoSyncMessage(
          opts?.isCancel ? 'Reverted on sheet' : 'Saved to sheet'
        );
      } catch (err) {
        if (err instanceof WorkspaceApiError && err.status === 401) {
          onAuthError();
          return;
        }
        const msg =
          err instanceof Error ? err.message : 'Auto-sync failed.';
        setAutoSyncStatus('error');
        setAutoSyncMessage(msg);
        showToast('error', `Sheet sync failed: ${msg}`);
      } finally {
        pushInFlightCountRef.current = Math.max(
          0,
          pushInFlightCountRef.current - 1
        );
      }
    };

    autoSyncChainRef.current = autoSyncChainRef.current.then(run, run);
    return autoSyncChainRef.current;
  };

  /**
   * Strong Sheet -> Web pull sync:
   * - Matches rows by unique barcode (falling back to SL + Display Name / row number)
   * - Auto-corrects sheetRowNumber if rows were inserted/reordered in Google Sheets
   * - Never overwrites rows that are currently dirty locally or queued for push
   * - Propagates edits AND cancellations/resets made directly in Google Sheets to the web app
   */
  const pullLatestFromSheetQuietly = async () => {
    const currentSource = latestSourceRef.current;
    const token = accessTokenRef.current;
    if (
      !currentSource ||
      currentSource.kind !== 'google-sheet' ||
      !currentSource.spreadsheetId ||
      !token ||
      pullInFlightRef.current ||
      pushInFlightCountRef.current > 0 ||
      isLoadingSheet ||
      isSyncing ||
      isResettingAll
    ) {
      return;
    }

    pullInFlightRef.current = true;
    try {
      const { values, formulasSample } = await fetchSheetValues(
        token,
        currentSource.spreadsheetId,
        currentSource.sheetTitle
      );
      if (values.length === 0) return;

      // Skip applying if a push started while we were fetching.
      if (pushInFlightCountRef.current > 0) return;

      const latestSourceNow = latestSourceRef.current;
      if (
        !latestSourceNow ||
        latestSourceNow.spreadsheetId !== currentSource.spreadsheetId ||
        latestSourceNow.sheetTitle !== currentSource.sheetTitle
      ) {
        return;
      }

      const remoteItems = buildInventoryItems(values, latestSourceNow.columnMap);
      const nextProtection = detectFormulaProtection(
        formulasSample,
        latestSourceNow.columnMap
      );

      // Build strong identity indexes for remote rows
      const barcodeCounts = new Map<string, number>();
      for (const r of remoteItems) {
        const key = r.barcode.trim().toLowerCase();
        if (key) barcodeCounts.set(key, (barcodeCounts.get(key) ?? 0) + 1);
      }

      const remoteByUniqueBarcode = new Map<string, InventoryItem>();
      const remoteBySlAndName = new Map<string, InventoryItem>();
      const remoteByRowNum = new Map<number, InventoryItem>();

      for (const r of remoteItems) {
        const bc = r.barcode.trim().toLowerCase();
        if (bc && barcodeCounts.get(bc) === 1) {
          remoteByUniqueBarcode.set(bc, r);
        }
        const slName = `${r.slNo.trim().toLowerCase()}|${r.displayName.trim().toLowerCase()}`;
        if (slName !== '|') {
          remoteBySlAndName.set(slName, r);
        }
        remoteByRowNum.set(r.sheetRowNumber, r);
      }

      let updatedCount = 0;
      let cancelledIds = new Set<string>();
      const currentItems = latestItemsRef.current;

      const mergedItems = currentItems.map((local) => {
        if (
          local.isDirty ||
          pendingAutoSyncIdsRef.current.has(local.id)
        ) {
          return local;
        }

        const bc = local.barcode.trim().toLowerCase();
        const slName = `${local.slNo.trim().toLowerCase()}|${local.displayName.trim().toLowerCase()}`;
        const remote =
          (bc ? remoteByUniqueBarcode.get(bc) : undefined) ??
          remoteBySlAndName.get(slName) ??
          remoteByRowNum.get(local.sheetRowNumber);

        if (!remote) return local;

        const rowShifted = remote.sheetRowNumber !== local.sheetRowNumber;
        const valuesChanged =
          remote.storeStock !== local.storeStock ||
          remote.display !== local.display ||
          remote.displayShelf !== local.displayShelf ||
          remote.reject !== local.reject ||
          remote.sheetPhysicalStock !== local.sheetPhysicalStock ||
          remote.hasCountInput !== local.hasCountInput ||
          remote.auditDecision !== local.auditDecision ||
          remote.sheetStatus !== local.sheetStatus ||
          remote.quantityOnHand !== local.quantityOnHand ||
          remote.salesPrice !== local.salesPrice;

        if (!rowShifted && !valuesChanged) {
          return local;
        }

        updatedCount += 1;
        const localWasCounted =
          getPhysicalTotal(local) > 0 ||
          local.hasCountInput ||
          local.auditDecision !== 'none';
        const remoteIsCleared =
          getPhysicalTotal(remote) === 0 &&
          !remote.hasCountInput &&
          remote.auditDecision === 'none';
        const wasCancelledOnSheet = localWasCounted && remoteIsCleared;

        if (wasCancelledOnSheet) {
          cancelledIds.add(local.id);
        }

        const nextOriginal = {
          storeStock: remote.storeStock,
          display: remote.display,
          displayShelf: remote.displayShelf,
          reject: remote.reject,
          hasCountInput: remote.hasCountInput,
          sheetPhysicalStock: remote.sheetPhysicalStock,
          auditDecision: remote.auditDecision,
          declineNote: wasCancelledOnSheet ? '' : local.declineNote,
        };

        return {
          ...local,
          sheetRowNumber: remote.sheetRowNumber,
          quantityOnHand: remote.quantityOnHand,
          salesPrice: remote.salesPrice,
          storeStock: remote.storeStock,
          display: remote.display,
          displayShelf: remote.displayShelf,
          reject: remote.reject,
          hasCountInput: remote.hasCountInput,
          sheetPhysicalStock: remote.sheetPhysicalStock,
          sheetStatus: remote.sheetStatus,
          auditDecision: remote.auditDecision,
          declineNote: wasCancelledOnSheet ? '' : local.declineNote,
          original: nextOriginal,
          initialBaseline: wasCancelledOnSheet
            ? nextOriginal
            : local.initialBaseline,
          isDirty: false,
          sessionChanged: wasCancelledOnSheet ? false : local.sessionChanged,
          lastUpdatedAt: wasCancelledOnSheet ? null : local.lastUpdatedAt,
        };
      });

      if (updatedCount > 0) {
        latestItemsRef.current = mergedItems;
        setItems(mergedItems);
        setSource((prev) =>
          prev
            ? {
                ...prev,
                rawRows: values,
                formulaProtection: nextProtection,
              }
            : prev
        );
        if (cancelledIds.size > 0) {
          setScanLog((prev) =>
            prev.filter((entry) => !cancelledIds.has(entry.itemId))
          );
          setMatchPopup((curr) =>
            curr && cancelledIds.has(curr.id) ? null : curr
          );
          showToast(
            'success',
            `Synced ${cancelledIds.size} cancelled row${cancelledIds.size === 1 ? '' : 's'} from Google Sheet.`
          );
        } else {
          showToast(
            'success',
            `Updated ${updatedCount} row${updatedCount === 1 ? '' : 's'} from Google Sheet.`
          );
        }
      }
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthError();
      }
      // Keep quiet on transient background pull errors; next tick retries cleanly.
    } finally {
      pullInFlightRef.current = false;
    }
  };

  // Live Sheet -> Web sync: poll every 12s while visible and immediately on window focus/visibility.
  useEffect(() => {
    if (!accessToken || source?.kind !== 'google-sheet' || !source.spreadsheetId) {
      return;
    }

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void pullLatestFromSheetQuietly();
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullLatestFromSheetQuietly();
      }
    }, 12000);

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, source?.kind, source?.spreadsheetId, source?.sheetTitle]);

  const flushAutoSync = () => {
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }
    if (!autoSyncEnabledRef.current) {
      pendingAutoSyncIdsRef.current.clear();
      return;
    }
    const ids = Array.from(pendingAutoSyncIdsRef.current);
    pendingAutoSyncIdsRef.current.clear();
    if (ids.length === 0) return;

    const currentItems = latestItemsRef.current;
    const rows = ids
      .map((id) => currentItems.find((i) => i.id === id))
      .filter((item): item is InventoryItem => Boolean(item));
    if (rows.length > 0) {
      void pushRowsToSheet(rows);
    }
  };

  const scheduleAutoSync = (itemIds: string[], immediate = false) => {
    if (!autoSyncEnabledRef.current) return;
    if (latestSourceRef.current?.kind !== 'google-sheet') return;

    itemIds.forEach((id) => pendingAutoSyncIdsRef.current.add(id));
    if (immediate) {
      flushAutoSync();
      return;
    }
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      flushAutoSync();
    }, 350);
  };

  const handleToggleAutoSync = () => {
    if (autoSyncEnabled) {
      setAutoSyncEnabled(false);
      autoSyncEnabledRef.current = false;
      saveAutoSyncPref(false);
      pendingAutoSyncIdsRef.current.clear();
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
      setAutoSyncStatus('idle');
      setAutoSyncMessage(null);
      showToast(
        'success',
        'Auto-Sync OFF. Click "Push to Sheet" when ready to update Google Sheets.'
      );
      return;
    }
    if (source?.kind !== 'google-sheet') {
      showToast('error', 'Auto-Sync requires a connected Google Sheet.');
      return;
    }
    setAutoSyncConfirmOpen(true);
  };

  const handleConfirmEnableAutoSync = () => {
    setAutoSyncConfirmOpen(false);
    setAutoSyncEnabled(true);
    autoSyncEnabledRef.current = true;
    saveAutoSyncPref(true);
    showToast('success', 'Auto-Sync is now ON. Changes save to Google Sheets.');
    const currentDirty = latestItemsRef.current.filter((i) => i.isDirty);
    if (currentDirty.length > 0) {
      void pushRowsToSheet(currentDirty);
    }
  };

  const handleSetBucket = (
    itemId: string,
    bucket: StockBucket,
    value: number
  ) => {
    const cleanVal = Math.max(0, Math.floor(value));
    const current = latestItemsRef.current.find((i) => i.id === itemId);
    if (!current || (current[bucket] === cleanVal && current.hasCountInput)) {
      return;
    }

    const nextCounts = {
      storeStock: current.storeStock,
      display: current.display,
      displayShelf: current.displayShelf,
      reject: current.reject,
      [bucket]: cleanVal,
      hasCountInput: true,
      auditDecision: current.auditDecision,
      declineNote: current.declineNote,
    };
    const updatedItem: InventoryItem = {
      ...current,
      ...nextCounts,
      sessionChanged: true,
      isDirty: checkDirty(current, nextCounts),
      lastUpdatedAt: Date.now(),
    };

    const nextItems = latestItemsRef.current.map((item) =>
      item.id === itemId ? updatedItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    if (
      getAuditStatus(updatedItem) === 'Match' &&
      getAuditStatus(current) !== 'Match'
    ) {
      showMatchPopup(updatedItem);
    }
    scheduleAutoSync([itemId], false);
  };

  const handleIncrementBucket = (
    itemId: string,
    bucket: StockBucket,
    delta: number
  ) => {
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (!target) return;
    const previousValue = target[bucket];
    const newValue = Math.max(0, previousValue + delta);
    const actualDelta = newValue - previousValue;
    if (actualDelta === 0) return;

    setScanLog((log) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        itemId: target.id,
        barcode: target.barcode,
        displayName: target.displayName,
        bucket,
        delta: actualDelta,
        previousValue,
        newValue,
        timestamp: Date.now(),
      },
      ...log.slice(0, 99),
    ]);

    const nextCounts = {
      storeStock: target.storeStock,
      display: target.display,
      displayShelf: target.displayShelf,
      reject: target.reject,
      [bucket]: newValue,
      hasCountInput: true,
      auditDecision: target.auditDecision,
      declineNote: target.declineNote,
    };
    const updatedItem: InventoryItem = {
      ...target,
      ...nextCounts,
      sessionChanged: true,
      isDirty: checkDirty(target, nextCounts),
      lastUpdatedAt: Date.now(),
    };

    const nextItems = latestItemsRef.current.map((item) =>
      item.id === itemId ? updatedItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    if (
      getAuditStatus(updatedItem) === 'Match' &&
      getAuditStatus(target) !== 'Match'
    ) {
      showMatchPopup(updatedItem);
    }
    scheduleAutoSync([itemId], true);
  };

  const handleUndoScan = (entryId: string) => {
    const entry = scanLog.find((e) => e.id === entryId);
    if (!entry) return;
    setScanLog((prev) => prev.filter((e) => e.id !== entryId));

    const current = latestItemsRef.current.find((i) => i.id === entry.itemId);
    if (!current) return;
    const cleanVal = Math.max(0, Math.floor(entry.previousValue));
    const nextCounts = {
      storeStock: current.storeStock,
      display: current.display,
      displayShelf: current.displayShelf,
      reject: current.reject,
      [entry.bucket]: cleanVal,
      hasCountInput: true,
      auditDecision: current.auditDecision,
      declineNote: current.declineNote,
    };
    const updatedItem: InventoryItem = {
      ...current,
      ...nextCounts,
      sessionChanged: true,
      isDirty: checkDirty(current, nextCounts),
      lastUpdatedAt: Date.now(),
    };
    const nextItems = latestItemsRef.current.map((item) =>
      item.id === entry.itemId ? updatedItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    if (
      getAuditStatus(updatedItem) === 'Match' &&
      getAuditStatus(current) !== 'Match'
    ) {
      showMatchPopup(updatedItem);
    }
    scheduleAutoSync([entry.itemId], true);
  };

  const handleCancelItem = (itemId: string) => {
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (!target) return;

    const base = target.initialBaseline;
    const revertedItem: InventoryItem = {
      ...target,
      storeStock: base.storeStock,
      display: base.display,
      displayShelf: base.displayShelf,
      reject: base.reject,
      hasCountInput: base.hasCountInput,
      sheetPhysicalStock: base.sheetPhysicalStock,
      auditDecision: base.auditDecision,
      declineNote: base.declineNote,
      sessionChanged: false,
      isDirty: checkDirtySnapshot(target.original, base),
      lastUpdatedAt: null,
    };

    const nextItems = latestItemsRef.current.map((item) =>
      item.id === itemId ? revertedItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    setScanLog((prev) => prev.filter((entry) => entry.itemId !== itemId));
    setMatchPopup((curr) => (curr?.id === itemId ? null : curr));
    pendingAutoSyncIdsRef.current.delete(itemId);

    if (
      latestSourceRef.current?.kind === 'google-sheet' &&
      checkDirtySnapshot(target.original, base)
    ) {
      void pushRowsToSheet([revertedItem], { isCancel: true });
      showToast('success', `Cancelled & synced to sheet: ${target.displayName}`);
    } else {
      showToast('success', `Reverted: ${target.displayName}`);
    }
  };

  const handleRevertRow = (itemId: string) => {
    if (autoSyncEnabledRef.current) {
      handleCancelItem(itemId);
      return;
    }
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        return {
          ...item,
          storeStock: item.original.storeStock,
          display: item.original.display,
          displayShelf: item.original.displayShelf,
          reject: item.original.reject,
          hasCountInput: item.original.hasCountInput,
          sheetPhysicalStock: item.original.sheetPhysicalStock,
          auditDecision: item.original.auditDecision,
          declineNote: item.original.declineNote,
          isDirty: false,
          sessionChanged: checkDirtySnapshot(
            item.initialBaseline,
            item.original
          ),
          lastUpdatedAt: null,
        };
      })
    );
  };

  const applyDecision = (
    itemId: string,
    counts: Record<StockBucket, number>,
    auditDecision: AuditDecision,
    declineNote: string
  ) => {
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (!target) return;
    const nextCounts = {
      storeStock: Math.max(0, Math.floor(counts.storeStock)),
      display: Math.max(0, Math.floor(counts.display)),
      displayShelf: Math.max(0, Math.floor(counts.displayShelf)),
      reject: Math.max(0, Math.floor(counts.reject)),
      hasCountInput: true,
      auditDecision,
      declineNote,
    };
    const updatedItem: InventoryItem = {
      ...target,
      ...nextCounts,
      sessionChanged: true,
      isDirty: checkDirty(target, nextCounts),
      lastUpdatedAt: Date.now(),
    };
    const nextItems = latestItemsRef.current.map((item) =>
      item.id === itemId ? updatedItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    scheduleAutoSync([itemId], true);
  };

  const handleSaveMatch = (
    itemId: string,
    counts: Record<StockBucket, number>
  ) => {
    applyDecision(itemId, counts, 'matched', '');
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (target) {
      showMatchPopup(target);
      showToast('success', `Matched: ${target.displayName}`);
    }
  };

  const handleSaveDecline = (
    itemId: string,
    counts: Record<StockBucket, number>,
    note: string
  ) => {
    applyDecision(itemId, counts, 'declined', note);
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (target) {
      const qty =
        Math.max(0, Math.floor(counts.storeStock)) +
        Math.max(0, Math.floor(counts.display)) +
        Math.max(0, Math.floor(counts.displayShelf)) +
        Math.max(0, Math.floor(counts.reject));
      setDeclinePopup({
        id: target.id,
        name: target.displayName,
        barcode: target.barcode,
        slNo: target.slNo,
        qty,
        onHand: target.quantityOnHand,
        note: note.trim(),
      });
    }
  };

  const handleManualSaveCounts = (
    itemId: string,
    counts: Record<StockBucket, number>,
    note?: string
  ) => {
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (!target) return;

    const clean: Record<StockBucket, number> = {
      storeStock: Math.max(0, Math.floor(counts.storeStock)),
      display: Math.max(0, Math.floor(counts.display)),
      displayShelf: Math.max(0, Math.floor(counts.displayShelf)),
      reject: Math.max(0, Math.floor(counts.reject)),
    };

    const buckets: StockBucket[] = [
      'storeStock',
      'display',
      'displayShelf',
      'reject',
    ];
    const now = Date.now();
    const newEntries: ScanLogEntry[] = [];
    for (const bucket of buckets) {
      const previousValue = target[bucket];
      const newValue = clean[bucket];
      const delta = newValue - previousValue;
      if (delta !== 0) {
        newEntries.push({
          id: `${now}-${bucket}-${Math.random().toString(36).slice(2, 7)}`,
          itemId: target.id,
          barcode: target.barcode,
          displayName: target.displayName,
          bucket,
          delta,
          previousValue,
          newValue,
          timestamp: now,
        });
      }
    }

    if (newEntries.length > 0) {
      setScanLog((log) => [...newEntries, ...log].slice(0, 100));
    }

    const nextCounts = {
      ...clean,
      hasCountInput: true,
      auditDecision: target.auditDecision,
      declineNote: note !== undefined ? note : target.declineNote,
    };

    const updatedItem: InventoryItem = {
      ...target,
      ...nextCounts,
      sessionChanged: true,
      isDirty: checkDirty(target, nextCounts),
      lastUpdatedAt: now,
    };
    const nextItems = latestItemsRef.current.map((item) =>
      item.id === itemId ? updatedItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    if (
      getAuditStatus(updatedItem) === 'Match' &&
      getAuditStatus(target) !== 'Match'
    ) {
      showMatchPopup(updatedItem);
    }
    if (latestSourceRef.current?.kind === 'google-sheet') {
      setSavingRowIds((prev) => new Set(prev).add(itemId));
      void pushRowsToSheet([updatedItem]).finally(() => {
        setSavingRowIds((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      });
      showToast('success', `Saved to sheet: ${target.displayName}`);
    } else {
      showToast('success', `Saved count: ${target.displayName}`);
    }
  };

  const handleSaveRow = (itemId: string) => {
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (!target) return;

    const nextCounts = {
      storeStock: target.storeStock,
      display: target.display,
      displayShelf: target.displayShelf,
      reject: target.reject,
      hasCountInput: true,
      auditDecision: target.auditDecision,
      declineNote: target.declineNote,
    };

    const updatedItem: InventoryItem = {
      ...target,
      ...nextCounts,
      sessionChanged: true,
      isDirty: checkDirty(target, nextCounts),
      lastUpdatedAt: Date.now(),
    };

    const nextItems = latestItemsRef.current.map((item) =>
      item.id === itemId ? updatedItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    pendingAutoSyncIdsRef.current.delete(itemId);

    if (
      getAuditStatus(updatedItem) === 'Match' &&
      getAuditStatus(target) !== 'Match'
    ) {
      showMatchPopup(updatedItem);
    }

    if (latestSourceRef.current?.kind === 'google-sheet') {
      setSavingRowIds((prev) => new Set(prev).add(itemId));
      void pushRowsToSheet([updatedItem]).finally(() => {
        setSavingRowIds((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      });
      showToast('success', `Saved to sheet: ${target.displayName}`);
    } else {
      showToast('success', `Saved: ${target.displayName}`);
    }
  };

  const handleResetRow = (itemId: string) => {
    const target = latestItemsRef.current.find((i) => i.id === itemId);
    if (!target) return;

    const freshBaseline = {
      storeStock: 0,
      display: 0,
      displayShelf: 0,
      reject: 0,
      hasCountInput: false,
      sheetPhysicalStock: null as number | null,
      auditDecision: 'none' as AuditDecision,
      declineNote: '',
    };

    const resetItem: InventoryItem = {
      ...target,
      ...freshBaseline,
      sheetStatus: 'Pending',
      initialBaseline: freshBaseline,
      sessionChanged: false,
      isDirty: checkDirtySnapshot(target.original, freshBaseline),
      lastUpdatedAt: null,
    };

    const nextItems = latestItemsRef.current.map((item) =>
      item.id === itemId ? resetItem : item
    );
    latestItemsRef.current = nextItems;
    setItems(nextItems);
    setScanLog((prev) => prev.filter((entry) => entry.itemId !== itemId));
    setMatchPopup((curr) => (curr?.id === itemId ? null : curr));
    pendingAutoSyncIdsRef.current.delete(itemId);

    if (latestSourceRef.current?.kind === 'google-sheet') {
      setResettingRowIds((prev) => new Set(prev).add(itemId));
      void pushRowsToSheet([resetItem], { isCancel: true }).finally(() => {
        setResettingRowIds((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      });
      showToast('success', `Reset fresh & synced to sheet: ${target.displayName}`);
    } else {
      showToast('success', `Reset fresh to 0: ${target.displayName}`);
    }
  };

  const handleResetAll = () => {
    const currentItems = latestItemsRef.current;
    const rowsToReset: InventoryItem[] = [];
    const freshBaseline = {
      storeStock: 0,
      display: 0,
      displayShelf: 0,
      reject: 0,
      hasCountInput: false,
      sheetPhysicalStock: null as number | null,
      auditDecision: 'none' as AuditDecision,
      declineNote: '',
    };

    const nextItems = currentItems.map((item) => {
      const needsReset =
        item.storeStock > 0 ||
        item.display > 0 ||
        item.displayShelf > 0 ||
        item.reject > 0 ||
        (item.sheetPhysicalStock !== null && item.sheetPhysicalStock !== 0) ||
        item.hasCountInput ||
        item.auditDecision !== 'none' ||
        item.declineNote.trim() !== '' ||
        item.sessionChanged ||
        item.isDirty;

      if (!needsReset) return item;

      const resetItem: InventoryItem = {
        ...item,
        ...freshBaseline,
        sheetStatus: 'Pending',
        initialBaseline: freshBaseline,
        sessionChanged: false,
        isDirty: checkDirtySnapshot(item.original, freshBaseline),
        lastUpdatedAt: null,
      };
      rowsToReset.push(resetItem);
      return resetItem;
    });

    if (rowsToReset.length === 0) {
      showToast('success', 'All items are already fresh at 0.');
      return;
    }

    latestItemsRef.current = nextItems;
    setItems(nextItems);
    setScanLog([]);
    setMatchPopup(null);
    setFocusedItemId(null);
    setCountingItemId(null);
    pendingAutoSyncIdsRef.current.clear();
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }

    if (latestSourceRef.current?.kind === 'google-sheet') {
      setIsResettingAll(true);
      void pushRowsToSheet(rowsToReset, { isCancel: true }).finally(() => {
        setIsResettingAll(false);
      });
      showToast(
        'success',
        `Fresh reset ${rowsToReset.length.toLocaleString()} item(s) to 0 and syncing to Google Sheets.`
      );
    } else {
      showToast(
        'success',
        `Fresh reset ${rowsToReset.length.toLocaleString()} item(s) to 0.`
      );
    }
  };

  const handleQuickMatch = (item: InventoryItem, bucket: StockBucket) => {
    const others =
      item.storeStock +
      item.display +
      item.displayShelf +
      item.reject -
      item[bucket];
    const nextCounts: Record<StockBucket, number> = {
      storeStock: item.storeStock,
      display: item.display,
      displayShelf: item.displayShelf,
      reject: item.reject,
      [bucket]: Math.max(0, item.quantityOnHand - others),
    };
    handleSaveMatch(item.id, nextCounts);
  };

  const handleLockSheet = (pinHash: string | null) => {
    if (!source) return;
    const cfg: LockedSheetConfig = {
      kind: source.kind,
      spreadsheetId: source.spreadsheetId,
      spreadsheetName: source.spreadsheetName,
      sheetTitle: source.sheetTitle,
      webViewLink: source.webViewLink,
      lockedAt: Date.now(),
      pinHash,
    };
    saveLockedSheetConfig(cfg);
    setLockedConfig(cfg);
    showToast('success', `Locked sheet "${source.spreadsheetName}".`);
  };

  const handleUnlockSheet = () => {
    clearLockedSheetConfig();
    setLockedConfig(null);
    showToast('success', 'Sheet unlocked.');
  };

  const handleUpdateLockPin = (pinHash: string | null) => {
    if (!lockedConfig) return;
    const nextCfg: LockedSheetConfig = {
      ...lockedConfig,
      pinHash,
    };
    saveLockedSheetConfig(nextCfg);
    setLockedConfig(nextCfg);
  };

  const openPasswordSettings = (tab: PasswordSettingsTab = 'reset') => {
    setPasswordSettingsTab(tab);
    setPasswordSettingsOpen(true);
    setMobileMenuOpen(false);
  };

  const tryOpenSheetPicker = () => {
    if (lockedConfig) {
      setLockModalOpen(true);
      showToast('error', 'Unlock the active sheet before switching sheets.');
      return;
    }
    setPickerOpen(true);
    setMobileMenuOpen(false);
  };

  const tryOpenColumnMap = () => {
    if (lockedConfig) {
      setLockModalOpen(true);
      showToast('error', 'Unlock the active sheet to edit column mapping.');
      return;
    }
    setColumnMapOpen(true);
    setMobileMenuOpen(false);
  };

  const handleApplyColumnMap = (
    nextMap: ColumnMap,
    nextProtection: FormulaProtectionMap
  ) => {
    if (!source) return;
    const rebuilt = buildInventoryItems(source.rawRows, nextMap);
    setSource({
      ...source,
      columnMap: nextMap,
      formulaProtection: nextProtection,
    });
    setItems(rebuilt);
    setScanLog([]);
    showToast('success', 'Column mapping updated.');
  };

  const handleConfirmSync = async () => {
    if (
      !source ||
      source.kind !== 'google-sheet' ||
      !source.spreadsheetId ||
      dirtyItems.length === 0
    ) {
      return;
    }
    setIsSyncing(true);
    pushInFlightCountRef.current += 1;
    try {
      const result = await syncChangesToGoogleSheet(
        accessToken,
        source.spreadsheetId,
        source.sheetTitle,
        dirtyItems,
        source.columnMap,
        source.formulaProtection,
        source.headers
      );

      const syncedIds = new Set(dirtyItems.map((d) => d.id));
      const nextItems = latestItemsRef.current.map((item) => {
        if (!syncedIds.has(item.id)) return item;
        return {
          ...item,
          original: {
            storeStock: item.storeStock,
            display: item.display,
            displayShelf: item.displayShelf,
            reject: item.reject,
            hasCountInput: item.hasCountInput,
            sheetPhysicalStock: item.sheetPhysicalStock,
            auditDecision: item.auditDecision,
            declineNote: item.declineNote,
          },
          isDirty: false,
        };
      });
      latestItemsRef.current = nextItems;
      setItems(nextItems);

      setSyncModalOpen(false);
      showToast(
        'success',
        `Synced ${result.updatedRows} row(s) (${result.updatedCells} cells) to Google Sheets.`
      );
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.status === 401) {
        onAuthError();
        return;
      }
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to sync to Google Sheets.'
      );
    } finally {
      pushInFlightCountRef.current = Math.max(
        0,
        pushInFlightCountRef.current - 1
      );
      setIsSyncing(false);
    }
  };

  const handleExportCsv = () => {
    if (items.length === 0) return;
    const csv = exportAuditReportCsv(items);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = (source?.spreadsheetName ?? 'inventory')
      .replace(/[^a-zA-Z0-9-_]+/g, '_')
      .toLowerCase();
    a.download = `${baseName}_audit_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'Audit report CSV downloaded.');
  };

  const navigate = (
    nextView: ActiveView,
    nextFilter?: AuditFilter,
    nextCategory?: string
  ) => {
    setActiveView(nextView);
    if (nextFilter) setFilter(nextFilter);
    if (nextCategory) setCategoryFilter(nextCategory);
    setMobileMenuOpen(false);
  };

  const inspectItem = (item: InventoryItem) => {
    setCountingBucket(activeBucket);
    setCountingItemId(item.id);
  };

  const openCountPopup = (item: InventoryItem, bucket: StockBucket = activeBucket) => {
    setCountingBucket(bucket);
    setCountingItemId(item.id);
  };

  const openInScanner = (item: InventoryItem) => {
    setFocusedItemId(item.id);
    setActiveView('scan');
  };

  const popupPool =
    activeView === 'grid' || activeView === 'discrepancies'
      ? filteredItems
      : items;
  const countingIndex = countingItemId
    ? popupPool.findIndex((i) => i.id === countingItemId)
    : -1;
  const activeCountingItem = countingItemId
    ? items.find((i) => i.id === countingItemId) ?? null
    : null;

  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'scan', label: 'Scan & Manual', icon: Barcode },
    {
      id: 'grid',
      label: 'Audit Grid',
      icon: Table2,
      count: items.length > 0 ? items.length : undefined,
    },
    {
      id: 'discrepancies',
      label: 'Discrepancies',
      icon: AlertTriangle,
      count:
        items.length > 0
          ? items.filter(
              (i) =>
                getShortOver(i) !== 0 || getAuditStatus(i) === 'Declined'
            ).length
          : undefined,
    },
  ];

  const userInitials = (user.displayName || user.email || 'U')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#14100D] border-r border-[#2A211A]">
      {/* Brand */}
      <div className="h-16 px-5 border-b border-[#2A211A] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0 font-display font-bold text-sm">
            S
          </div>
          <div className="min-w-0 leading-tight">
            <span className="font-display text-[15px] font-bold tracking-tight text-white whitespace-nowrap block truncate">
              Elias - Stock<span className="text-[#FB923C]">Audit</span>
            </span>
            <span className="text-[10px] tracking-[0.08em] uppercase text-[#9E958C] block truncate">
              Inventory Console
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-[#C7C2BD] hover:text-white rounded-md hover:bg-[#221A14]"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="p-3 space-y-1">
        <p className="px-3 pt-2 pb-1.5 text-[10px] font-semibold tracking-[0.1em] uppercase text-[#FB923C]">
          Workspace
        </p>
        {navItems.map((nav) => {
          const Icon = nav.icon;
          const active = activeView === nav.id;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => navigate(nav.id)}
              disabled={!source && nav.id !== 'overview'}
              className={`w-full px-3 py-2.5 rounded-lg text-[13px] flex items-center justify-between gap-2 transition-colors whitespace-nowrap disabled:opacity-40 border ${
                active
                  ? 'bg-[#EA580C]/20 text-white border-[#F97316]/35 font-semibold'
                  : 'border-transparent text-[#C7C2BD] hover:text-white hover:bg-[#221A14] font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#FB923C]' : 'text-[#9E958C]'
                  }`}
                  strokeWidth={1.85}
                />
                {nav.label}
              </span>
              {nav.count !== undefined && (
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    active ? 'text-[#FDBA74] font-semibold' : 'text-[#9E958C]'
                  }`}
                >
                  {nav.count.toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Sheet tools */}
      <div className="px-3 py-2 space-y-1 border-t border-[#2A211A] mt-2">
        <p className="px-3 pt-2 pb-1.5 text-[10px] font-semibold tracking-[0.1em] uppercase text-[#FB923C]">
          Data Source
        </p>
        <button
          type="button"
          onClick={tryOpenSheetPicker}
          className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#C7C2BD] hover:text-white hover:bg-[#221A14] flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2.5 truncate">
            <FileSpreadsheet
              className="w-4 h-4 shrink-0 text-[#9E958C]"
              strokeWidth={1.8}
            />
            {source ? 'Switch Sheet' : 'Select Sheet'}
          </span>
          {lockedConfig && (
            <Lock className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
          )}
        </button>
        {source && (
          <>
            <button
              type="button"
              onClick={() => {
                setLockModalOpen(true);
                setMobileMenuOpen(false);
              }}
              className={`w-full px-3 py-2 rounded-lg text-[13px] flex items-center gap-2.5 transition-colors whitespace-nowrap border ${
                lockedConfig
                  ? 'text-[#FDBA74] bg-[#EA580C]/15 hover:bg-[#EA580C]/25 font-medium border-[#F97316]/35'
                  : 'border-transparent font-medium text-[#C7C2BD] hover:text-white hover:bg-[#221A14]'
              }`}
            >
              {lockedConfig ? (
                <Unlock className="w-4 h-4 shrink-0 text-[#FB923C]" strokeWidth={1.8} />
              ) : (
                <Lock className="w-4 h-4 shrink-0 text-[#9E958C]" strokeWidth={1.8} />
              )}
              {lockedConfig ? 'Locked · Unlock' : 'Lock Sheet'}
            </button>
            <button
              type="button"
              onClick={() => openPasswordSettings('reset')}
              className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#C7C2BD] hover:text-white hover:bg-[#221A14] flex items-center gap-2.5 transition-colors whitespace-nowrap"
            >
              <KeyRound
                className="w-4 h-4 shrink-0 text-[#9E958C]"
                strokeWidth={1.8}
              />
              Password Settings
            </button>
            <button
              type="button"
              onClick={tryOpenColumnMap}
              className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#C7C2BD] hover:text-white hover:bg-[#221A14] flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5 truncate">
                <SlidersHorizontal
                  className="w-4 h-4 shrink-0 text-[#9E958C]"
                  strokeWidth={1.8}
                />
                Column Mapping
              </span>
              {lockedConfig && (
                <Lock className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
              )}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#C7C2BD] hover:text-white hover:bg-[#221A14] flex items-center gap-2.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0 text-[#9E958C]" strokeWidth={1.8} />
              Export CSV Report
            </button>
          </>
        )}
      </div>

      {/* Account footer */}
      <div className="mt-auto p-3 border-t border-[#2A211A]">
        <div className="p-3 rounded-lg bg-[#1E1712] border border-[#30251C]">
          <div className="flex items-center gap-2.5 mb-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#EA580C] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {userInitials || 'U'}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {user.displayName || 'Google Account'}
              </p>
              <p className="text-[11px] text-[#A89F96] truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full h-8 px-3 text-xs font-medium border border-[#3D2F24] bg-[#14100D] rounded-md text-[#E7E2DC] hover:text-white hover:border-[#F97316]/60 inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 sticky top-0 z-30 bg-white border-b border-[#E5E7EB] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1 text-[#64748B] hover:text-[#0F172A] rounded-md hover:bg-[#F1F5F9]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] truncate max-w-[200px] sm:max-w-xs">
                {source ? source.spreadsheetName : 'No sheet selected'}
              </span>
              {source && (
                <>
                  <span className="text-[#CBD5E1]" aria-hidden="true">
                    /
                  </span>
                  <span className="font-semibold text-[#0F172A] truncate">
                    {source.sheetTitle}
                  </span>
                </>
              )}
              {source?.webViewLink && (
                <a
                  href={source.webViewLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#94A3B8] hover:text-[#EA580C] ml-0.5 shrink-0 transition-colors"
                  title="Open in Google Sheets"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {source && (
              <button
                type="button"
                onClick={() => setLockModalOpen(true)}
                className={`h-9 px-3 text-xs font-medium border rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  lockedConfig
                    ? 'border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5]'
                    : 'border-[#D1D5DB] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {lockedConfig ? 'Locked' : 'Lock Sheet'}
                </span>
              </button>
            )}

            {source?.kind === 'google-sheet' && (
              <button
                type="button"
                role="switch"
                aria-checked={autoSyncEnabled}
                onClick={handleToggleAutoSync}
                title="Automatically sync edits to Google Sheets"
                className={`h-9 px-3 text-xs font-semibold border rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  autoSyncEnabled
                    ? 'border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]'
                    : 'border-[#D1D5DB] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="hidden sm:inline">Auto-Sync</span>
                <span
                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                    autoSyncEnabled ? 'bg-[#EA580C]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
                      autoSyncEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>
            )}

            {source?.kind === 'google-sheet' && (
              <button
                type="button"
                onClick={handleRefreshSheet}
                disabled={isLoadingSheet}
                className="h-9 px-3 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingSheet ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}

            {source?.kind === 'google-sheet' && dirtyItems.length > 0 ? (
              <button
                type="button"
                onClick={() => setSyncModalOpen(true)}
                className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-xs"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Sync to Sheet ({dirtyItems.length})
              </button>
            ) : (
              <button
                type="button"
                onClick={tryOpenSheetPicker}
                className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] whitespace-nowrap shrink-0 transition-colors shadow-xs"
              >
                {source ? 'Switch Sheet' : 'Select Google Sheet'}
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:px-6 lg:py-7 max-w-[1520px] w-full mx-auto">
          {/* Session Reconnect Banner (keeps user & active sheet intact if Google token expires after ~1hr) */}
          {sessionNeedsReconnect && (
            <div
              role="alert"
              className="mb-5 px-4 py-3.5 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] text-xs flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[#9A3412]">
                  Google Sheets permission needs a quick refresh
                </p>
                <p className="text-[#C2410C] mt-0.5 leading-relaxed">
                  {reconnectNotice ||
                    'You are still signed in. Reconnect Google to keep syncing with your connected sheet.'}
                </p>
              </div>
              {onReconnect && (
                <button
                  type="button"
                  onClick={onReconnect}
                  disabled={isReconnecting}
                  className="h-9 px-4 text-xs font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                >
                  {isReconnecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  {isReconnecting ? 'Reconnecting...' : 'Reconnect Google'}
                </button>
              )}
            </div>
          )}

          {isLoadingSheet ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 flex flex-col items-center justify-center text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <Loader2 className="w-6 h-6 text-[#EA580C] animate-spin mb-3" />
              <p className="text-sm font-semibold text-[#0F172A]">
                Loading spreadsheet data...
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                Detecting columns and protecting formula cells
              </p>
            </div>
          ) : !source && savedSheet && sessionNeedsReconnect ? (
            <div className="bg-white border border-[#E5E7EB] rounded-xl px-6 py-16 lg:py-24 text-center max-w-2xl mx-auto mt-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="w-12 h-12 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-center mx-auto mb-4">
                <FileSpreadsheet
                  className="w-6 h-6 text-[#EA580C]"
                  strokeWidth={1.75}
                />
              </div>
              <h1 className="font-display text-xl font-semibold text-[#0F172A]">
                Ready to resume your connected sheet
              </h1>
              <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
                Your saved sheet{' '}
                <span className="text-[#0F172A] font-semibold">
                  {savedSheet.spreadsheetName} / {savedSheet.sheetTitle}
                </span>{' '}
                is still connected. Refresh Google access once to load it back.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                {onReconnect && (
                  <button
                    type="button"
                    onClick={onReconnect}
                    disabled={isReconnecting}
                    className="h-10 px-5 text-sm font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] transition-colors inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {isReconnecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    {isReconnecting
                      ? 'Reconnecting...'
                      : 'Reconnect & Open Sheet'}
                  </button>
                )}
              </div>
            </div>
          ) : !source ? (
            /* Empty signed-in state: no fake data */
            <div className="bg-white border border-[#E5E7EB] rounded-xl px-6 py-16 lg:py-24 text-center max-w-2xl mx-auto mt-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="w-12 h-12 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-center mx-auto mb-4">
                <FileSpreadsheet
                  className="w-6 h-6 text-[#EA580C]"
                  strokeWidth={1.75}
                />
              </div>
              <h1 className="font-display text-xl font-semibold text-[#0F172A]">
                Choose an inventory sheet to begin
              </h1>
              <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
                Select a spreadsheet from your Google Drive, paste a Google
                Sheets link, or open your uploaded CSV snapshot to start
                scanning, entering counts, and auditing stock.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="h-10 px-5 text-sm font-semibold bg-[#EA580C] text-white rounded-lg hover:bg-[#C2410C] transition-colors inline-flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Browse Google Drive
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* View Title & Metadata */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                    {activeView === 'overview'
                      ? 'Audit Overview'
                      : activeView === 'scan'
                        ? 'Scan & Manual Entry'
                        : activeView === 'discrepancies'
                          ? 'Discrepancy Review'
                          : 'Inventory Audit Grid'}
                  </h1>
                  <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
                    {source.kind === 'google-sheet'
                      ? 'Google Sheet'
                      : 'Local CSV (read-only source)'}
                    {lockedConfig ? ' · Locked' : ''} ·{' '}
                    {metrics.totalSkus.toLocaleString()} SKUs ·{' '}
                    <span
                      className={
                        metrics.dirtySkus > 0
                          ? 'text-[#EA580C] font-semibold'
                          : ''
                      }
                    >
                      {metrics.dirtySkus} unsaved edit
                      {metrics.dirtySkus === 1 ? '' : 's'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {source.kind === 'csv' && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="h-9 px-3.5 text-xs font-medium border border-[#D1D5DB] bg-white rounded-lg text-[#334155] hover:border-[#EA580C] hover:text-[#C2410C] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Updated CSV
                    </button>
                  )}

                  {activeView === 'grid' && (
                    <button
                      type="button"
                      disabled={isResettingAll || resettableItems.length === 0}
                      onClick={() => {
                        setResetTargetItem(null);
                        setResetPasswordModalOpen(false);
                        setResetAllModalOpen(true);
                      }}
                      title="Fresh reset all counts back to 0 so you can re-audit from scratch (same Reset Password)"
                      className="h-9 px-3.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors shadow-xs"
                    >
                      {isResettingAll ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      {isResettingAll
                        ? 'Resetting All...'
                        : `Reset All${resettableItems.length > 0 ? ` (${resettableItems.length})` : ''}`}
                    </button>
                  )}
                </div>
              </div>

              {activeView === 'overview' && (
                <OverviewView
                  items={items}
                  metrics={metrics}
                  onNavigate={navigate}
                  onInspectItem={inspectItem}
                />
              )}

              {activeView === 'scan' && (
                <BarcodeScannerView
                  items={items}
                  focusedItemId={focusedItemId}
                  scanLog={scanLog}
                  activeBucket={activeBucket}
                  onChangeActiveBucket={handleChangeActiveBucket}
                  autoSyncEnabled={autoSyncEnabled}
                  autoSyncStatus={autoSyncStatus}
                  autoSyncMessage={autoSyncMessage}
                  canAutoSync={source.kind === 'google-sheet'}
                  dirtyCount={dirtyItems.length}
                  onPushAllToSheet={() => setSyncModalOpen(true)}
                  onToggleAutoSync={handleToggleAutoSync}
                  onCancelItem={handleCancelItem}
                  onClearFocusedItem={() => setFocusedItemId(null)}
                  onIncrementBucket={handleIncrementBucket}
                  onSetBucket={handleSetBucket}
                  onSaveRow={handleSaveRow}
                  savingRowIds={savingRowIds}
                  isSavingRow={(id) => savingRowIds.has(id)}
                  onRequestResetRow={(item) => setResetTargetItem(item)}
                  resettingRowIds={resettingRowIds}
                  onManualSaveCounts={handleManualSaveCounts}
                  onSaveDecline={handleSaveDecline}
                  onUndoScan={handleUndoScan}
                  onOpenCountPopup={(item) => openCountPopup(item, activeBucket)}
                  onQuickMatch={handleQuickMatch}
                />
              )}

              {(activeView === 'grid' || activeView === 'discrepancies') && (
                <div className="space-y-4">
                  {activeView === 'discrepancies' && (
                    <ScannedSkusList
                      items={items}
                      scanLog={scanLog}
                      title="Scanned SKUs List (Connected)"
                      defaultScope="discrepancy"
                      onOpenCountPopup={(item) =>
                        openCountPopup(item, activeBucket)
                      }
                      onOpenInScanner={openInScanner}
                      onSaveRow={handleSaveRow}
                      savingRowIds={savingRowIds}
                      onRequestResetRow={(item) => setResetTargetItem(item)}
                      resettingRowIds={resettingRowIds}
                      onCancelItem={handleCancelItem}
                    />
                  )}

                  {/* Search + Filter Controls */}
                  <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative flex-1 min-w-[220px]">
                        <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search by product name, barcode, Sl No, or category..."
                          className="w-full h-9 pl-9 pr-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#EA580C]"
                        />
                      </div>
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        aria-label="Filter by category"
                        className="h-9 px-3 text-xs border border-[#D1D5DB] rounded-lg bg-white text-[#0F172A] focus:outline-none focus:border-[#EA580C]"
                      >
                        <option value="all">All Categories</option>
                        {categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      {(searchQuery ||
                        categoryFilter !== 'all' ||
                        filter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setCategoryFilter('all');
                            setFilter('all');
                          }}
                          className="h-9 px-3 text-xs font-medium text-[#64748B] hover:text-[#EA580C] transition-colors"
                        >
                          Clear filters
                        </button>
                      )}
                    </div>

                    {activeView === 'grid' && (
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                        {FILTER_TABS.map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setFilter(tab.id)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                              filter === tab.id
                                ? 'bg-[#EA580C] text-white font-semibold'
                                : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <InventoryTable
                    items={filteredItems}
                    onSetBucket={handleSetBucket}
                    onSaveRow={handleSaveRow}
                    savingRowIds={savingRowIds}
                    onRequestResetRow={(item) => setResetTargetItem(item)}
                    resettingRowIds={resettingRowIds}
                    onRevertRow={handleRevertRow}
                    onOpenInScanner={openInScanner}
                    onOpenCountPopup={(item) => openCountPopup(item)}
                    emptyMessage={
                      activeView === 'discrepancies'
                        ? 'No Short, Over, or Declined items found.'
                        : 'No inventory items match your search or filter.'
                    }
                  />
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <SheetPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        accessToken={accessToken}
        onAuthError={onAuthError}
        onSelectGoogleSheet={loadGoogleSheetTab}
        onUploadCsv={handleLoadCsv}
        canClose={true}
      />

      {source && (
        <ColumnMapModal
          key={`${source.spreadsheetName}-${source.sheetTitle}-${source.lastLoadedAt}`}
          isOpen={columnMapOpen}
          onClose={() => setColumnMapOpen(false)}
          headers={source.headers}
          columnMap={source.columnMap}
          formulaProtection={source.formulaProtection}
          onApply={handleApplyColumnMap}
        />
      )}

      {source && source.kind === 'google-sheet' && (
        <SyncConfirmModal
          isOpen={syncModalOpen}
          onClose={() => setSyncModalOpen(false)}
          onConfirm={handleConfirmSync}
          isSyncing={isSyncing}
          spreadsheetName={source.spreadsheetName}
          sheetTitle={source.sheetTitle}
          dirtyItems={dirtyItems}
          columnMap={source.columnMap}
          formulaProtection={source.formulaProtection}
          headers={source.headers}
        />
      )}

      {source && (
        <SheetLockModal
          isOpen={lockModalOpen}
          onClose={() => setLockModalOpen(false)}
          lockedConfig={lockedConfig}
          currentSpreadsheetName={source.spreadsheetName}
          currentSheetTitle={source.sheetTitle}
          onLock={handleLockSheet}
          onUnlock={handleUnlockSheet}
          onOpenPasswordSettings={() => openPasswordSettings('lock')}
        />
      )}

      <ResetPasswordModal
        isOpen={
          resetPasswordModalOpen ||
          resetTargetItem !== null ||
          resetAllModalOpen
        }
        targetItem={resetTargetItem}
        isResetAll={resetAllModalOpen}
        resetAllCount={resettableItems.length}
        totalSkuCount={items.length}
        onClose={() => {
          setResetTargetItem(null);
          setResetPasswordModalOpen(false);
          setResetAllModalOpen(false);
        }}
        onConfirmReset={handleResetRow}
        onConfirmResetAll={handleResetAll}
        onOpenPasswordSettings={() => openPasswordSettings('reset')}
        onPasswordSaved={(message) => showToast('success', message)}
      />

      <PasswordSettingsModal
        isOpen={passwordSettingsOpen}
        initialTab={passwordSettingsTab}
        accountEmail={user.email || ''}
        lockedConfig={lockedConfig}
        hasActiveSheet={Boolean(source)}
        onClose={() => setPasswordSettingsOpen(false)}
        onUpdateLockPin={handleUpdateLockPin}
        onUnlockSheet={handleUnlockSheet}
        onOpenLockSheetModal={() => setLockModalOpen(true)}
        onNotice={(kind, message) => showToast(kind, message)}
      />

      <CountingModal
        item={activeCountingItem}
        defaultBucket={countingBucket}
        positionLabel={
          countingIndex >= 0
            ? `${countingIndex + 1} / ${popupPool.length}`
            : undefined
        }
        canPrev={countingIndex > 0}
        canNext={countingIndex >= 0 && countingIndex < popupPool.length - 1}
        canAutoSync={source?.kind === 'google-sheet'}
        autoSyncEnabled={autoSyncEnabled}
        onToggleAutoSync={handleToggleAutoSync}
        onCancelItem={handleCancelItem}
        onPrev={
          countingIndex > 0
            ? () => setCountingItemId(popupPool[countingIndex - 1].id)
            : undefined
        }
        onNext={
          countingIndex >= 0 && countingIndex < popupPool.length - 1
            ? () => setCountingItemId(popupPool[countingIndex + 1].id)
            : undefined
        }
        onClose={() => setCountingItemId(null)}
        onSaveMatch={handleSaveMatch}
        onSaveDecline={handleSaveDecline}
      />

      {source && source.kind === 'google-sheet' && (
        <AutoSyncConfirmModal
          isOpen={autoSyncConfirmOpen}
          spreadsheetName={source.spreadsheetName}
          sheetTitle={source.sheetTitle}
          protectedFormulaLabels={protectedFormulaLabels}
          onConfirm={handleConfirmEnableAutoSync}
          onClose={() => setAutoSyncConfirmOpen(false)}
        />
      )}

      {/* Right-side compact auto-dismissing notifications (Match + Toast) */}
      {(matchPopup || toast) && (
        <div
          aria-live="polite"
          className="fixed top-20 right-4 z-50 w-72 max-w-[calc(100vw-2rem)] flex flex-col gap-2 pointer-events-none"
        >
          {matchPopup && (
            <div
              role="status"
              className="pointer-events-auto bg-white border border-emerald-200 rounded-xl shadow-[0_8px_24px_rgba(16,185,129,0.18)] p-3 flex items-start gap-2.5"
            >
              <div className="w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-bold text-emerald-700">
                    Stock Matched!
                  </p>
                  <button
                    type="button"
                    onClick={() => setMatchPopup(null)}
                    aria-label="Close match popup"
                    className="p-0.5 text-[#94A3B8] hover:text-[#0F172A] rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 text-[11px] font-semibold text-[#0F172A] truncate">
                  {matchPopup.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-mono tabular-nums">
                  <span className="text-[#64748B]">
                    {matchPopup.barcode || `Sl #${matchPopup.slNo}`}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                    {matchPopup.onHand} = {matchPopup.qty}
                  </span>
                </div>
              </div>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className={`pointer-events-auto rounded-xl border p-2.5 flex items-start gap-2 shadow-[0_8px_20px_rgba(15,23,42,0.1)] text-[11px] font-medium ${
                toast.kind === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {toast.kind === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600 mt-0.5" />
              )}
              <span className="min-w-0 flex-1 leading-snug break-words">
                {toast.message}
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Blocking right-side Decline notification (must be manually checked & cancelled) */}
      {declinePopup && (
        <>
          <div
            className="fixed inset-0 z-[55] bg-slate-900/25 backdrop-blur-[1px]"
            aria-hidden="true"
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Decline notification"
            className="fixed top-20 right-4 z-[60] w-72 max-w-[calc(100vw-2rem)] bg-white border border-red-300 rounded-xl shadow-[0_14px_34px_rgba(220,38,38,0.24)] p-3.5 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-bold text-red-700">
                    Item Declined
                  </p>
                  <button
                    type="button"
                    onClick={() => setDeclinePopup(null)}
                    aria-label="Close decline notification"
                    className="p-0.5 text-[#94A3B8] hover:text-red-700 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 text-[11px] font-semibold text-[#0F172A] truncate">
                  {declinePopup.name}
                </p>
                <p className="text-[10px] font-mono tabular-nums text-[#64748B]">
                  {declinePopup.barcode || `Sl #${declinePopup.slNo}`} · On Hand{' '}
                  {declinePopup.onHand} · Scan {declinePopup.qty}
                </p>
              </div>
            </div>

            <div className="px-2.5 py-2 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-800 leading-snug">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-red-600 mb-0.5">
                Decline Message
              </span>
              {declinePopup.note || 'Item declined during audit.'}
            </div>

            <button
              type="button"
              onClick={() => setDeclinePopup(null)}
              className="w-full h-8 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              OK, Checked
            </button>
          </div>
        </>
      )}
    </div>
  );
};
