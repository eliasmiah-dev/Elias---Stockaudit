import {
  ColumnMap,
  DriveSpreadsheet,
  FormulaProtectionMap,
  InventoryItem,
  SheetTab,
  getAuditStatus,
  getPhysicalTotal,
  getShortOver,
} from '../types/inventory';

export class WorkspaceApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson<T>(
  url: string,
  options: RequestInit,
  retries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.ok) {
        return res.json() as Promise<T>;
      }

      let message = `Request failed (${res.status})`;
      try {
        const body = await res.json();
        if (body?.error?.message) {
          message = body.error.message;
        }
      } catch {
        // Ignore JSON parse errors on non-JSON bodies
      }

      const isTransient = res.status === 429 || res.status >= 500;
      if (!isTransient || attempt === retries) {
        throw new WorkspaceApiError(message, res.status);
      }
      lastError = new WorkspaceApiError(message, res.status);
    } catch (err) {
      if (err instanceof WorkspaceApiError) {
        throw err;
      }
      lastError = err;
      if (attempt === retries) {
        throw err instanceof Error
          ? err
          : new Error('Network error communicating with Google Sheets.');
      }
    }
    await sleep(500 * Math.pow(2, attempt));
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Request failed after retries.');
}

/** Extract a spreadsheet ID from either a full Google Sheets URL or a bare ID. */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

/** Convert 0-based column index to A1 column letter(s) (0 -> A, 25 -> Z, 26 -> AA). */
export function colIndexToLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export async function listDriveSpreadsheets(
  accessToken: string,
  searchQuery = ''
): Promise<DriveSpreadsheet[]> {
  const escaped = searchQuery.trim().replace(/'/g, "\\'");
  const baseQuery =
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";
  const q = escaped ? `${baseQuery} and name contains '${escaped}'` : baseQuery;

  const params = new URLSearchParams({
    q,
    pageSize: '40',
    orderBy: 'modifiedTime desc',
    fields:
      'files(id,name,modifiedTime,webViewLink,owners(displayName,emailAddress))',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const data = await fetchJson<{ files?: DriveSpreadsheet[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  return data.files ?? [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  id: string;
  title: string;
  webViewLink: string;
  tabs: SheetTab[];
}> {
  const params = new URLSearchParams({
    fields:
      'spreadsheetId,properties(title),spreadsheetUrl,sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))',
  });

  const data = await fetchJson<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const tabs: SheetTab[] = (data.sheets ?? []).map((s, idx) => ({
    sheetId: s.properties?.sheetId ?? idx,
    title: s.properties?.title ?? `Sheet${idx + 1}`,
    rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
    columnCount: s.properties?.gridProperties?.columnCount ?? 26,
  }));

  return {
    id: data.spreadsheetId,
    title: data.properties?.title ?? 'Untitled Spreadsheet',
    webViewLink:
      data.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    tabs,
  };
}

export async function fetchSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<{ values: string[][]; formulasSample: string[][] }> {
  const range = `${escapeSheetTitle(sheetTitle)}!A1:AZ`;
  const valuesParams = new URLSearchParams({
    valueRenderOption: 'FORMATTED_VALUE',
    majorDimension: 'ROWS',
  });

  const formulaRange = `${escapeSheetTitle(sheetTitle)}!A1:AZ30`;
  const formulaParams = new URLSearchParams({
    valueRenderOption: 'FORMULA',
    majorDimension: 'ROWS',
  });

  const [valuesRes, formulasRes] = await Promise.all([
    fetchJson<{ values?: string[][] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(range)}?${valuesParams.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    ),
    fetchJson<{ values?: unknown[][] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(formulaRange)}?${formulaParams.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    ).catch(() => ({ values: [] as unknown[][] })),
  ]);

  const values = (valuesRes.values ?? []).map((row) =>
    row.map((cell) => (cell == null ? '' : String(cell)))
  );
  const formulasSample = (formulasRes.values ?? []).map((row) =>
    row.map((cell) => (cell == null ? '' : String(cell)))
  );

  return { values, formulasSample };
}

export interface SheetSyncResult {
  updatedCells: number;
  updatedRows: number;
  writtenColumns: string[];
  skippedFormulaColumns: string[];
}

/**
 * Push only modified inventory rows back to Google Sheets.
 * Automatically protects any column detected as containing formulas.
 */
export async function syncChangesToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  dirtyItems: InventoryItem[],
  columnMap: ColumnMap,
  formulaProtection: FormulaProtectionMap,
  headers: string[]
): Promise<SheetSyncResult> {
  if (dirtyItems.length === 0) {
    return {
      updatedCells: 0,
      updatedRows: 0,
      writtenColumns: [],
      skippedFormulaColumns: [],
    };
  }

  const escapedTitle = escapeSheetTitle(sheetTitle);
  const dataRanges: Array<{ range: string; values: (string | number)[][] }> = [];
  const writtenColSet = new Set<string>();
  const skippedFormulaColSet = new Set<string>();

  const colLabel = (idx: number | null, fallback: string) =>
    idx !== null && headers[idx]?.trim() ? headers[idx].trim() : fallback;

  const pushCell = (
    colIdx: number | null,
    isProtectedFormula: boolean,
    label: string,
    rowNum: number,
    value: string | number
  ) => {
    if (colIdx === null) return;
    if (isProtectedFormula) {
      skippedFormulaColSet.add(label);
      return;
    }
    const colLetter = colIndexToLetter(colIdx);
    dataRanges.push({
      range: `${escapedTitle}!${colLetter}${rowNum}`,
      values: [[value]],
    });
    writtenColSet.add(label);
  };

  for (const item of dirtyItems) {
    const r = item.sheetRowNumber;
    const physical = getPhysicalTotal(item);
    const shortOver = getShortOver(item);
    const status = getAuditStatus(item);

    pushCell(
      columnMap.storeStock,
      formulaProtection.storeStock,
      colLabel(columnMap.storeStock, 'Store Stock'),
      r,
      item.storeStock
    );
    pushCell(
      columnMap.display,
      formulaProtection.display,
      colLabel(columnMap.display, 'Display'),
      r,
      item.display
    );
    pushCell(
      columnMap.displayShelf,
      formulaProtection.displayShelf,
      colLabel(columnMap.displayShelf, 'Display Shelf'),
      r,
      item.displayShelf
    );
    pushCell(
      columnMap.reject,
      formulaProtection.reject,
      colLabel(columnMap.reject, 'Reject'),
      r,
      item.reject
    );
    pushCell(
      columnMap.physicalStock,
      formulaProtection.physicalStock,
      colLabel(columnMap.physicalStock, 'Physical Stock'),
      r,
      physical
    );
    pushCell(
      columnMap.shortOver,
      formulaProtection.shortOver,
      colLabel(columnMap.shortOver, 'Short & Over'),
      r,
      shortOver
    );
    pushCell(
      columnMap.status,
      formulaProtection.status,
      colLabel(columnMap.status, 'Status'),
      r,
      status
    );
  }

  if (dataRanges.length === 0) {
    throw new WorkspaceApiError(
      'No writable columns are mapped. Check column mapping or formula protection settings.',
      400
    );
  }

  // Sheets API batchUpdate handles hundreds of ranges smoothly; chunk at 500 just in case.
  let totalUpdatedCells = 0;
  const CHUNK_SIZE = 500;
  for (let i = 0; i < dataRanges.length; i += CHUNK_SIZE) {
    const chunk = dataRanges.slice(i, i + CHUNK_SIZE);
    const res = await fetchJson<{ totalUpdatedCells?: number }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: chunk,
        }),
      }
    );
    totalUpdatedCells += res.totalUpdatedCells ?? chunk.length;
  }

  return {
    updatedCells: totalUpdatedCells,
    updatedRows: dirtyItems.length,
    writtenColumns: Array.from(writtenColSet),
    skippedFormulaColumns: Array.from(skippedFormulaColSet),
  };
}
