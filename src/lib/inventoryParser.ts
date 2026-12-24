import {
  AuditMetrics,
  ColumnMap,
  FormulaProtectionMap,
  InventoryItem,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';

function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9& ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseNumber(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[,৳$€£\s]/g, '').trim();
  if (!cleaned || cleaned === '-') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

export function parseNullableNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[,৳$€£\s]/g, '').trim();
  if (!cleaned || cleaned === '-') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/** Robust RFC-4180 CSV parser supporting quoted commas and escaped quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const cleaned = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Detect the header row dynamically (handles sheets where Row 1 is a summary banner
 * and Row 2 holds column headers like `Sl No, Barcode, Display Name...`).
 */
export function detectHeaderRowIndex(rows: string[][]): number {
  const keywords = [
    'barcode',
    'sku',
    'display name',
    'product name',
    'item name',
    'quantity on hand',
    'on hand',
    'sl no',
    'physical stock',
    'pysical stock',
    'store stock',
    'short & over',
    'sales price',
  ];

  let bestRow = 0;
  let bestScore = -1;
  const maxCheck = Math.min(rows.length, 12);

  for (let r = 0; r < maxCheck; r++) {
    const row = rows[r] ?? [];
    let score = 0;
    for (const cell of row) {
      const n = normalizeHeader(cell ?? '');
      if (!n) continue;
      if (keywords.some((kw) => n === kw || n.includes(kw))) {
        score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }
  }

  return bestScore > 0 ? bestRow : 0;
}

export function detectColumnMap(rows: string[][]): ColumnMap {
  const headerRowIndex = detectHeaderRowIndex(rows);
  const headerRow = rows[headerRowIndex] ?? [];

  const map: ColumnMap = {
    headerRowIndex,
    slNo: null,
    barcode: null,
    displayName: null,
    salesPrice: null,
    quantityOnHand: null,
    physicalFormula: null,
    physicalStock: null,
    shortOver: null,
    storeStock: null,
    display: null,
    displayShelf: null,
    reject: null,
    status: null,
  };

  headerRow.forEach((raw, idx) => {
    const h = normalizeHeader(raw ?? '');
    if (!h) return;

    if (map.slNo === null && (h === 'sl no' || h === 'sl' || h === 'serial' || h === 's no')) {
      map.slNo = idx;
    } else if (
      map.barcode === null &&
      (h.includes('barcode') || h.includes('bar code') || h === 'sku' || h === 'code')
    ) {
      map.barcode = idx;
    } else if (
      map.displayName === null &&
      (h.includes('display name') ||
        h.includes('product name') ||
        h.includes('item name') ||
        h === 'product' ||
        h === 'name' ||
        h === 'description')
    ) {
      map.displayName = idx;
    } else if (
      map.salesPrice === null &&
      (h.includes('sales price') || h.includes('unit price') || h === 'price' || h === 'mrp')
    ) {
      map.salesPrice = idx;
    } else if (
      map.quantityOnHand === null &&
      (h.includes('quantity on hand') ||
        h.includes('qty on hand') ||
        h.includes('on hand') ||
        h.includes('system stock') ||
        h.includes('system qty') ||
        h.includes('book qty'))
    ) {
      map.quantityOnHand = idx;
    } else if (
      map.physicalFormula === null &&
      (h.includes('pysical') || h.includes('physical')) &&
      h.includes('formula')
    ) {
      map.physicalFormula = idx;
    } else if (
      map.physicalStock === null &&
      (h.includes('pysical stock') ||
        h.includes('physical stock') ||
        h.includes('physical qty') ||
        h.includes('counted qty')) &&
      !h.includes('formula')
    ) {
      map.physicalStock = idx;
    } else if (
      map.shortOver === null &&
      (h.includes('short') || h.includes('over') || h.includes('variance') || h.includes('diff'))
    ) {
      map.shortOver = idx;
    } else if (
      map.storeStock === null &&
      (h.includes('store stock') || h === 'store' || h.includes('warehouse') || h.includes('backroom'))
    ) {
      map.storeStock = idx;
    } else if (
      map.displayShelf === null &&
      (h.includes('display shelf') || h.includes('shelf'))
    ) {
      map.displayShelf = idx;
    } else if (
      map.display === null &&
      (h === 'display' || (h.includes('display') && !h.includes('name') && !h.includes('shelf')))
    ) {
      map.display = idx;
    } else if (
      map.reject === null &&
      (h.includes('rejact') || h.includes('reject') || h.includes('damage') || h.includes('defect'))
    ) {
      map.reject = idx;
    } else if (map.status === null && h === 'status') {
      map.status = idx;
    }
  });

  // Fallback for barcode/name if headers were very sparse
  if (map.displayName === null && headerRow.length > 2) {
    map.displayName = map.barcode !== null ? map.barcode + 1 : 0;
  }

  return map;
}

export function detectFormulaProtection(
  formulasSample: string[][],
  columnMap: ColumnMap
): FormulaProtectionMap {
  const startRow = columnMap.headerRowIndex + 1;
  const endRow = Math.min(formulasSample.length, startRow + 20);

  const hasFormulaInColumn = (colIdx: number | null): boolean => {
    if (colIdx === null) return false;
    for (let r = startRow; r < endRow; r++) {
      const cell = formulasSample[r]?.[colIdx];
      if (typeof cell === 'string' && cell.trim().startsWith('=')) {
        return true;
      }
    }
    return false;
  };

  return {
    physicalFormula: hasFormulaInColumn(columnMap.physicalFormula),
    physicalStock: hasFormulaInColumn(columnMap.physicalStock),
    shortOver: hasFormulaInColumn(columnMap.shortOver),
    status: hasFormulaInColumn(columnMap.status),
    storeStock: hasFormulaInColumn(columnMap.storeStock),
    display: hasFormulaInColumn(columnMap.display),
    displayShelf: hasFormulaInColumn(columnMap.displayShelf),
    reject: hasFormulaInColumn(columnMap.reject),
  };
}

export function inferCategory(barcode: string, displayName: string): string {
  const bc = barcode.toUpperCase().trim();
  const name = displayName.toUpperCase().trim();

  if (bc.startsWith('COMBO') || name.includes('COMBO')) return 'Combos';
  if (bc.startsWith('GG') || name.includes('BACKPACK') || name.includes('DUFFLE') || name.includes('BAG')) {
    return 'Bags & Backpacks';
  }
  if (
    bc.startsWith('TS') ||
    bc.startsWith('RNT') ||
    bc.startsWith('FS') ||
    bc.startsWith('RFC') ||
    bc.startsWith('RFO') ||
    bc.startsWith('RFP') ||
    bc.startsWith('RFR') ||
    bc.startsWith('RFD') ||
    bc.startsWith('RFT') ||
    name.includes('SHIRT') ||
    name.includes('POLO') ||
    name.includes('PANT')
  ) {
    return 'Apparel';
  }
  if (bc.startsWith('HIG') || name.includes('HIGH CROWN')) return 'High Crown Caps';
  if (bc.startsWith('TRU') || name.includes('TRUCKER')) return 'Trucker Caps';
  if (bc.startsWith('FLA') || name.includes('FLAT')) return 'Flat Visor Caps';
  if (bc.startsWith('FIT') || name.includes('FITTED')) return 'Fitted Caps';
  if (bc.startsWith('DEN') || name.includes('DENIM')) return 'Denim Caps';
  if (bc.startsWith('LME') || name.includes('LIMITED EDITION')) return 'Limited Edition';
  if (bc.startsWith('BUC') || name.includes('BUCKET')) return 'Bucket Hats';
  if (bc.startsWith('DOC') || name.includes('DOCKER')) return 'Docker Caps';
  if (bc.startsWith('CAM') || name.includes('CAMPER')) return 'Camper Caps';
  if (bc.startsWith('KID') || name.includes('KIDS')) return 'Kids Caps';
  if (bc.startsWith('BAS') || name.includes('BASIC') || name.includes('SOLID')) return 'Basic & Solid Caps';
  if (bc.startsWith('CUR') || name.includes('CAP')) return 'Curved Caps';
  return 'Other';
}

export function buildInventoryItems(
  rows: string[][],
  columnMap: ColumnMap
): InventoryItem[] {
  const items: InventoryItem[] = [];
  const startIdx = columnMap.headerRowIndex + 1;

  for (let r = startIdx; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const get = (col: number | null) => (col !== null ? (row[col] ?? '').trim() : '');

    const slNo = get(columnMap.slNo);
    const barcode = get(columnMap.barcode);
    const displayName = get(columnMap.displayName);

    // Skip empty trailing/separator rows
    if (!displayName && !barcode) continue;

    const salesPrice = parseNumber(get(columnMap.salesPrice));
    const quantityOnHand = parseNumber(get(columnMap.quantityOnHand));

    const storeRaw = get(columnMap.storeStock);
    const displayRaw = get(columnMap.display);
    const shelfRaw = get(columnMap.displayShelf);
    const rejectRaw = get(columnMap.reject);
    const physicalRaw = get(columnMap.physicalStock);
    const sheetStatus = get(columnMap.status);
    const normalizedSheetStatus = sheetStatus.toLowerCase();
    const auditDecision =
      normalizedSheetStatus === 'declined'
        ? 'declined'
        : normalizedSheetStatus === 'match' || normalizedSheetStatus === 'matched'
          ? 'matched'
          : 'none';

    const storeStock = parseNumber(storeRaw);
    const display = parseNumber(displayRaw);
    const displayShelf = parseNumber(shelfRaw);
    const reject = parseNumber(rejectRaw);
    const parsedPhysical = parseNullableNumber(physicalRaw);

    const hasBucketEntry =
      storeRaw !== '' || displayRaw !== '' || shelfRaw !== '' || rejectRaw !== '';
    const hasPositiveBucket =
      storeStock > 0 || display > 0 || displayShelf > 0 || reject > 0;
    const isSheetPendingOrBlank =
      normalizedSheetStatus === '' || normalizedSheetStatus === 'pending';

    // When all buckets are empty/0 and the sheet status is blank or Pending,
    // treat a 0 physical formula cell as uncounted/cancelled so web stays Pending.
    const sheetPhysicalStock =
      !hasPositiveBucket &&
      parsedPhysical === 0 &&
      auditDecision === 'none' &&
      isSheetPendingOrBlank
        ? null
        : parsedPhysical;

    const hasCountInput =
      hasPositiveBucket ||
      (hasBucketEntry && !isSheetPendingOrBlank) ||
      (sheetPhysicalStock !== null && physicalRaw !== '') ||
      auditDecision !== 'none';

    items.push({
      id: `row-${r + 1}`,
      sheetRowNumber: r + 1, // 1-indexed for Google Sheets A1 notation
      slNo: slNo || String(items.length + 1),
      barcode,
      displayName: displayName || barcode || `Item ${r + 1}`,
      salesPrice,
      quantityOnHand,
      category: inferCategory(barcode, displayName),
      storeStock,
      display,
      displayShelf,
      reject,
      hasCountInput,
      sheetPhysicalStock,
      sheetStatus,
      auditDecision,
      declineNote: '',
      original: {
        storeStock,
        display,
        displayShelf,
        reject,
        hasCountInput,
        sheetPhysicalStock,
        auditDecision,
        declineNote: '',
      },
      initialBaseline: {
        storeStock,
        display,
        displayShelf,
        reject,
        hasCountInput,
        sheetPhysicalStock,
        auditDecision,
        declineNote: '',
      },
      sessionChanged: false,
      isDirty: false,
      lastUpdatedAt: null,
    });
  }

  return items;
}

export function computeAuditMetrics(items: InventoryItem[]): AuditMetrics {
  let activeSkusWithStock = 0;
  let countedSkus = 0;
  let pendingSkus = 0;
  let matchedSkus = 0;
  let declinedSkus = 0;
  let shortSkus = 0;
  let overSkus = 0;
  let dirtySkus = 0;
  let noBarcodeSkus = 0;

  let totalOnHandQty = 0;
  let totalPhysicalQty = 0;
  let totalShortUnits = 0;
  let totalOverUnits = 0;
  let storeStockTotal = 0;
  let displayTotal = 0;
  let displayShelfTotal = 0;
  let rejectTotal = 0;
  let systemInventoryValue = 0;
  let physicalInventoryValue = 0;

  for (const item of items) {
    if (item.quantityOnHand > 0) activeSkusWithStock++;
    if (!item.barcode.trim()) noBarcodeSkus++;
    if (item.isDirty) dirtySkus++;

    const physical = getPhysicalTotal(item);
    const diff = getShortOver(item);
    const status = getAuditStatus(item);

    if (status === 'Pending') pendingSkus++;
    else {
      countedSkus++;
      if (status === 'Declined') {
        declinedSkus++;
        if (diff < 0) shortSkus++;
        else if (diff > 0) overSkus++;
      } else if (status === 'Match') matchedSkus++;
      else if (status === 'Short') shortSkus++;
      else if (status === 'Over') overSkus++;
    }

    totalOnHandQty += item.quantityOnHand;
    totalPhysicalQty += physical;
    if (diff < 0) totalShortUnits += Math.abs(diff);
    if (diff > 0) totalOverUnits += diff;

    storeStockTotal += item.storeStock;
    displayTotal += item.display;
    displayShelfTotal += item.displayShelf;
    rejectTotal += item.reject;

    systemInventoryValue += item.quantityOnHand * item.salesPrice;
    physicalInventoryValue += physical * item.salesPrice;
  }

  // Track completion relative to SKUs that have system stock (or all SKUs if none have system stock)
  const completionDenom =
    activeSkusWithStock > 0 ? activeSkusWithStock : items.length;
  const countedRelevant =
    activeSkusWithStock > 0
      ? items.filter(
          (i) => i.quantityOnHand > 0 && getAuditStatus(i) !== 'Pending'
        ).length
      : countedSkus;

  return {
    totalSkus: items.length,
    activeSkusWithStock,
    countedSkus,
    pendingSkus,
    matchedSkus,
    declinedSkus,
    shortSkus,
    overSkus,
    dirtySkus,
    noBarcodeSkus,
    totalOnHandQty,
    totalPhysicalQty,
    netShortOverQty: totalPhysicalQty - totalOnHandQty,
    totalShortUnits,
    totalOverUnits,
    storeStockTotal,
    displayTotal,
    displayShelfTotal,
    rejectTotal,
    systemInventoryValue,
    physicalInventoryValue,
    netVarianceValue: physicalInventoryValue - systemInventoryValue,
    completionPercent:
      completionDenom > 0
        ? Math.min(100, Math.round((countedRelevant / completionDenom) * 100))
        : 0,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAuditReportCsv(items: InventoryItem[]): string {
  const headers = [
    'Sl No',
    'Barcode',
    'Display Name',
    'Category',
    'Sales Price',
    'Quantity On Hand',
    'Physical Stock',
    'Short & Over',
    'Store Stock',
    'Display',
    'Display Shelf',
    'Reject',
    'Status',
    'Audit Decision',
    'Decline Note',
    'Variance Value',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const item of items) {
    const physical = getPhysicalTotal(item);
    const diff = getShortOver(item);
    const status = getAuditStatus(item);
    const varianceValue = diff * item.salesPrice;
    lines.push(
      [
        item.slNo,
        item.barcode,
        item.displayName,
        item.category,
        item.salesPrice,
        item.quantityOnHand,
        physical,
        diff,
        item.storeStock,
        item.display,
        item.displayShelf,
        item.reject,
        status,
        item.auditDecision === 'none' ? '' : item.auditDecision,
        item.declineNote,
        varianceValue,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export function formatCurrency(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}৳${Math.abs(Math.round(value)).toLocaleString('en-US')}`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}
