import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  User,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyCVp21g2YcN4UpD1hsrjFLjCwOoTDvks4k',
  authDomain: 'eliasstockaudit.firebaseapp.com',
  projectId: 'eliasstockaudit',
  storageBucket: 'eliasstockaudit.firebasestorage.app',
  messagingSenderId: '127947463292',
  appId: '1:127947463292:web:43cecfdf3bb0eb2054c7f9',
  measurementId: 'G-5XZH76KQGF',
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

const TOKEN_STORAGE_KEY = 'stockaudit_token_v1';
// Google OAuth access tokens typically expire in 60 minutes; refresh slightly early.
const TOKEN_TTL_MS = 55 * 60 * 1000;

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Keep Firebase user signed in across tab close & browser restart until explicit logout.
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback silently if browser blocks persistence
});

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

function readStoredToken(): string | null {
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredToken>;
    if (
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken.trim() !== '' &&
      typeof parsed.expiresAt === 'number' &&
      Date.now() < parsed.expiresAt
    ) {
      return parsed.accessToken;
    }
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

function saveStoredToken(accessToken: string): void {
  try {
    const payload: StoredToken = {
      accessToken,
      expiresAt: Date.now() + TOKEN_TTL_MS,
    };
    window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function removeStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

let isSigningIn = false;
let cachedAccessToken: string | null = readStoredToken();

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onSignedInNeedsToken?: (user: User) => void,
  onSignedOut?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (!cachedAccessToken) {
        cachedAccessToken = readStoredToken();
      }
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        onSignedInNeedsToken?.(user);
      }
    } else {
      cachedAccessToken = null;
      removeStoredToken();
      onSignedOut?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Workspace access token.');
    }
    cachedAccessToken = credential.accessToken;
    saveStoredToken(cachedAccessToken);
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null =>
  cachedAccessToken ?? readStoredToken();

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
  removeStoredToken();
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  removeStoredToken();
  await auth.signOut();
};
