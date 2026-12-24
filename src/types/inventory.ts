export type StockBucket = 'storeStock' | 'display' | 'displayShelf' | 'reject';

export type AuditDecision = 'none' | 'matched' | 'declined';

export type AuditStatus = 'Match' | 'Short' | 'Over' | 'Declined' | 'Pending';

export type AuditFilter =
  | 'all'
  | 'counted'
  | 'pending'
  | 'discrepancy'
  | 'short'
  | 'over'
  | 'matched'
  | 'declined'
  | 'edited'
  | 'no-barcode';

export type ActiveView = 'overview' | 'grid' | 'scan' | 'discrepancies';

export interface LockedSheetConfig {
  kind: 'google-sheet' | 'csv';
  spreadsheetId?: string;
  spreadsheetName: string;
  sheetTitle: string;
  webViewLink?: string;
  lockedAt: number;
  pinHash: string | null;
}

export interface InventoryItem {
  /** Unique client key */
  id: string;
  /** 1-indexed row number in the Google Sheet */
  sheetRowNumber: number;
  slNo: string;
  barcode: string;
  displayName: string;
  salesPrice: number;
  quantityOnHand: number;
  category: string;
  /** Editable physical count buckets */
  storeStock: number;
  display: number;
  displayShelf: number;
  reject: number;
  /** Track whether a count was explicitly entered/recorded in this session or existed in sheet */
  hasCountInput: boolean;
  /** Explicit physical stock value from sheet (when buckets are empty) */
  sheetPhysicalStock: number | null;
  /** Sheet status string */
  sheetStatus: string;
  /** Explicit auditor decision from Counting Popup */
  auditDecision: AuditDecision;
  /** Optional reason/note when declined */
  declineNote: string;
  /** Baseline snapshot from last load/sync so we compute dirty changes accurately */
  original: {
    storeStock: number;
    display: number;
    displayShelf: number;
    reject: number;
    hasCountInput: boolean;
    sheetPhysicalStock: number | null;
    auditDecision: AuditDecision;
    declineNote: string;
  };
  /** Snapshot from when the sheet was first loaded so Cancel can revert even after auto-sync */
  initialBaseline: {
    storeStock: number;
    display: number;
    displayShelf: number;
    reject: number;
    hasCountInput: boolean;
    sheetPhysicalStock: number | null;
    auditDecision: AuditDecision;
    declineNote: string;
  };
  /** True if item was modified or synced during this audit session */
  sessionChanged: boolean;
  /** User modified locally and not yet synced to Google Sheets */
  isDirty: boolean;
  /** Timestamp of last local edit/scan */
  lastUpdatedAt: number | null;
}

export interface ColumnMap {
  /** 0-indexed row index where headers live */
  headerRowIndex: number;
  slNo: number | null;
  barcode: number | null;
  displayName: number | null;
  salesPrice: number | null;
  quantityOnHand: number | null;
  physicalFormula: number | null;
  physicalStock: number | null;
  shortOver: number | null;
  storeStock: number | null;
  display: number | null;
  displayShelf: number | null;
  reject: number | null;
  status: number | null;
}

export interface FormulaProtectionMap {
  physicalFormula: boolean;
  physicalStock: boolean;
  shortOver: boolean;
  status: boolean;
  storeStock: boolean;
  display: boolean;
  displayShelf: boolean;
  reject: boolean;
}

export interface DriveSpreadsheet {
  id: string;
  name: string;
  modifiedTime?: string;
  owners?: { displayName?: string; emailAddress?: string }[];
  webViewLink?: string;
}

export interface SheetTab {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface LoadedSheetSource {
  kind: 'google-sheet' | 'csv';
  spreadsheetId?: string;
  spreadsheetName: string;
  sheetTitle: string;
  headers: string[];
  rawRows: string[][];
  columnMap: ColumnMap;
  formulaProtection: FormulaProtectionMap;
  lastLoadedAt: number;
  webViewLink?: string;
}

export interface ScanLogEntry {
  id: string;
  itemId: string;
  barcode: string;
  displayName: string;
  bucket: StockBucket;
  delta: number;
  previousValue: number;
  newValue: number;
  timestamp: number;
}

export interface AuditMetrics {
  totalSkus: number;
  activeSkusWithStock: number;
  countedSkus: number;
  pendingSkus: number;
  matchedSkus: number;
  declinedSkus: number;
  shortSkus: number;
  overSkus: number;
  dirtySkus: number;
  noBarcodeSkus: number;
  totalOnHandQty: number;
  totalPhysicalQty: number;
  netShortOverQty: number;
  totalShortUnits: number;
  totalOverUnits: number;
  storeStockTotal: number;
  displayTotal: number;
  displayShelfTotal: number;
  rejectTotal: number;
  systemInventoryValue: number;
  physicalInventoryValue: number;
  netVarianceValue: number;
  completionPercent: number;
}

export function getPhysicalTotal(item: InventoryItem): number {
  const bucketSum =
    item.storeStock + item.display + item.displayShelf + item.reject;
  if (
    bucketSum === 0 &&
    !item.hasCountInput &&
    item.sheetPhysicalStock !== null
  ) {
    return item.sheetPhysicalStock;
  }
  return bucketSum;
}

export function getShortOver(item: InventoryItem): number {
  return getPhysicalTotal(item) - item.quantityOnHand;
}

export function getAuditStatus(item: InventoryItem): AuditStatus {
  if (item.auditDecision === 'declined') return 'Declined';
  const physical = getPhysicalTotal(item);
  const diff = physical - item.quantityOnHand;
  if (item.auditDecision === 'matched' && diff === 0) return 'Match';
  if (!item.hasCountInput && physical === 0 && item.quantityOnHand >= 0) {
    return 'Pending';
  }
  if (diff === 0) return 'Match';
  return diff < 0 ? 'Short' : 'Over';
}
