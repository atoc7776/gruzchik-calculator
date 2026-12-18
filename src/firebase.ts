import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const localConfigs = import.meta.glob<{ default?: FirebaseAppletConfig }>(
  '../firebase-applet-config.json',
  { eager: true }
);
const fileConfig = Object.values(localConfigs)[0]?.default;

const envConfig: Partial<FirebaseAppletConfig> = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID,
};

const resolvedConfig: Partial<FirebaseAppletConfig> = envConfig.apiKey
  ? envConfig
  : fileConfig ?? {};

export const isCloudSyncConfigured = Boolean(
  resolvedConfig.apiKey && resolvedConfig.projectId && resolvedConfig.appId
);

let app: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (isCloudSyncConfigured) {
  app = initializeApp(resolvedConfig as FirebaseAppletConfig);
  dbInstance = resolvedConfig.firestoreDatabaseId
    ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
    : getFirestore(app);
  authInstance = getAuth(app);
}

export const db = dbInstance;
export const auth = authInstance;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const AUTH_REDIRECT_ATTEMPT_KEY = 'gruzchik_auth_redirect_attempt_v1';
const REDIRECT_ATTEMPT_TTL_MS = 2 * 60 * 1000;
let redirectFailedThisSession = false;

export interface RedirectSignInOutcome {
  user: User | null;
  errorCode?: string;
  errorMessage?: string;
  redirectAttempted: boolean;
}

function isMobileOrStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const ua = navigator.userAgent.toLowerCase();
  const isMobileUA =
    /android|iphone|ipad|ipod|mobile|blackberry|iemobile|opera mini/.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone ===
      true;
  return isMobileUA || isStandalone;
}

function readPendingRedirectAttempt(): boolean {
  try {
    const raw = sessionStorage.getItem(AUTH_REDIRECT_ATTEMPT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { ts?: number };
    if (typeof parsed?.ts === 'number') {
      return Date.now() - parsed.ts < REDIRECT_ATTEMPT_TTL_MS;
    }
    return true;
  } catch {
    return false;
  }
}

function markPendingRedirectAttempt(): void {
  try {
    sessionStorage.setItem(
      AUTH_REDIRECT_ATTEMPT_KEY,
      JSON.stringify({ ts: Date.now() })
    );
  } catch {
    // Ignore sessionStorage errors
  }
}

function clearPendingRedirectAttempt(): void {
  try {
    sessionStorage.removeItem(AUTH_REDIRECT_ATTEMPT_KEY);
  } catch {
    // Ignore sessionStorage errors
  }
}

export async function completeRedirectSignIn(): Promise<RedirectSignInOutcome> {
  if (!auth) {
    return { user: null, redirectAttempted: false };
  }
  const wasPending = readPendingRedirectAttempt();
  try {
    const result = await Promise.race([
      getRedirectResult(auth),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
    ]);
    if (result?.user) {
      redirectFailedThisSession = false;
      return { user: result.user, redirectAttempted: wasPending };
    }
    if (wasPending && !auth.currentUser) {
      redirectFailedThisSession = true;
      return {
        user: null,
        errorCode: 'auth/redirect-session-lost',
        errorMessage:
          'Redirect returned without an active Google session (third-party cookies/storage may be blocked).',
        redirectAttempted: true,
      };
    }
    return { user: null, redirectAttempted: wasPending };
  } catch (err) {
    redirectFailedThisSession = true;
    const code =
      (err as { code?: string })?.code ||
      (err instanceof Error ? err.name : 'auth/redirect-failed');
    const message = err instanceof Error ? err.message : String(err);
    return {
      user: null,
      errorCode: code,
      errorMessage: message,
      redirectAttempted: wasPending,
    };
  } finally {
    if (wasPending) {
      clearPendingRedirectAttempt();
    }
  }
}

export async function signInWithGoogle(): Promise<User | 'redirect'> {
  if (!auth) {
    throw new Error('auth/not-configured');
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    redirectFailedThisSession = false;
    clearPendingRedirectAttempt();
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const isTopLevel =
      typeof window !== 'undefined' && window.self === window.top;
    // Desktop browsers often fail cross-origin redirect due to storage partitioning
    // or non-allowlisted redirect URIs. Prefer popup on desktop; allow one-shot
    // redirect fallback only on mobile/standalone top-level browsers.
    if (
      isTopLevel &&
      isMobileOrStandalone() &&
      !redirectFailedThisSession &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment')
    ) {
      markPendingRedirectAttempt();
      await signInWithRedirect(auth, googleProvider);
      return 'redirect';
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  clearPendingRedirectAttempt();
  if (!auth) return;
  await signOut(auth);
}

export function extractFirebaseErrorCodeAndMessage(err: unknown): {
  code: string;
  rawMessage: string;
} {
  const errObj = err as { code?: unknown; message?: unknown } | null;
  let rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === 'string'
        ? errObj.message
        : String(err ?? '');
  let code = typeof errObj?.code === 'string' ? errObj.code : '';

  if (rawMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: string };
      if (typeof parsed?.error === 'string') {
        rawMessage = parsed.error;
      }
    } catch {
      // Keep rawMessage
    }
  }

  if (!code) {
    const codeMatch = rawMessage.match(
      /(auth\/[a-z0-9-]+|permission-denied|unavailable|failed-precondition|resource-exhausted|unauthenticated)/i
    );
    if (codeMatch) {
      code = codeMatch[1].toLowerCase();
    } else if (/missing or insufficient permissions/i.test(rawMessage)) {
      code = 'permission-denied';
    } else if (/client is offline/i.test(rawMessage)) {
      code = 'unavailable';
    }
  }

  return { code, rawMessage };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
