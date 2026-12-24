import { LockedSheetConfig } from '../types/inventory';

const LOCK_STORAGE_KEY = 'stockaudit_locked_sheet_v1';

/** Hash an optional unlock PIN with SHA-256 (never stores plaintext PIN). */
export async function hashPin(pin: string): Promise<string> {
  const trimmed = pin.trim();
  const enc = new TextEncoder().encode(`stockaudit:${trimmed}`);
  const buffer = await crypto.subtle.digest('SHA-256', enc);
  const bytes = Array.from(new Uint8Array(buffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(
  pin: string,
  expectedHash: string | null
): Promise<boolean> {
  if (!expectedHash) return true;
  const computed = await hashPin(pin);
  return computed === expectedHash;
}

export function loadLockedSheetConfig(): LockedSheetConfig | null {
  try {
    const raw = localStorage.getItem(LOCK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LockedSheetConfig;
    if (!parsed?.spreadsheetName || !parsed?.sheetTitle) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLockedSheetConfig(config: LockedSheetConfig): void {
  try {
    localStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLockedSheetConfig(): void {
  try {
    localStorage.removeItem(LOCK_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
