import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import {
  clearAccessToken,
  FIREBASE_PROJECT_ID,
  googleSignIn,
  initAuth,
  logout,
} from './lib/auth';
import { SignedOutScreen } from './components/SignedOutScreen';
import { Dashboard } from './components/Dashboard';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setAuthNotice(null);
        setIsCheckingAuth(false);
      },
      (signedInUser) => {
        // Keep the user signed into the app even if the short-lived Google OAuth token expired.
        setUser(signedInUser);
        setToken(null);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          `Domain "${host}" is not authorized in Firebase Auth yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains (project: ${FIREBASE_PROJECT_ID}), then try again.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice(
          'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.'
        );
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setAuthNotice('Sign-in was cancelled before completing.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthNotice(
          `Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method (project: ${FIREBASE_PROJECT_ID}).`
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthNotice(
          'Network error while contacting Google Sign-In. Check your connection or ad-blocker and try again.'
        );
      } else {
        setAuthNotice(
          `Could not sign in with Google${code ? ` (${code})` : ''}. Please try again and allow Drive and Sheets access.`
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleAuthExpired = () => {
    // Do NOT log the user out — only mark the Google Sheets token for 1-click reconnect.
    clearAccessToken();
    setToken(null);
    setAuthNotice(
      'Google Sheets access token expired (Google expires it after ~1 hour). Click Reconnect Google to keep working on your sheet.'
    );
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(null);
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F6F7F8] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 text-[#EA580C] animate-spin" />
        <p className="text-xs text-[#64748B]">Checking Google session...</p>
      </div>
    );
  }

  if (needsAuth || !user) {
    return (
      <SignedOutScreen
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  return (
    <Dashboard
      user={user}
      accessToken={token ?? ''}
      sessionNeedsReconnect={!token}
      isReconnecting={isLoggingIn}
      reconnectNotice={authNotice}
      onReconnect={handleLogin}
      onAuthError={handleAuthExpired}
      onSignOut={handleSignOut}
    />
  );
}
