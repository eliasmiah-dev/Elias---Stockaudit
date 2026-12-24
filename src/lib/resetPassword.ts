const RESET_PASSWORD_STORAGE_KEY = 'stockaudit_reset_password_v1';

interface StoredResetPassword {
  salt: string;
  hash: string;
  updatedAt: number;
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computeSaltedHash(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder().encode(`stockaudit-reset:${salt}:${password.trim()}`);
  const buffer = await crypto.subtle.digest('SHA-256', enc);
  const bytes = Array.from(new Uint8Array(buffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function loadStoredResetPassword(): StoredResetPassword | null {
  try {
    const raw = window.localStorage.getItem(RESET_PASSWORD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredResetPassword>;
    if (
      typeof parsed.salt === 'string' &&
      parsed.salt.length > 0 &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length > 0
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function hasResetPassword(): boolean {
  return loadStoredResetPassword() !== null;
}

export async function setResetPassword(password: string): Promise<void> {
  const salt = generateSalt();
  const hash = await computeSaltedHash(password, salt);
  const record: StoredResetPassword = {
    salt,
    hash,
    updatedAt: Date.now(),
  };
  window.localStorage.setItem(RESET_PASSWORD_STORAGE_KEY, JSON.stringify(record));
}

export async function verifyResetPassword(password: string): Promise<boolean> {
  const stored = loadStoredResetPassword();
  if (!stored) return false;
  const computed = await computeSaltedHash(password, stored.salt);
  return computed === stored.hash;
}

export function clearResetPassword(): void {
  try {
    window.localStorage.removeItem(RESET_PASSWORD_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
