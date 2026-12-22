import { signal } from '@preact/signals';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

let app: FirebaseApp | null = null;
let authInst: Auth | null = null;
let dbInst: Firestore | null = null;

if (typeof window !== 'undefined' && firebaseConfig?.apiKey && firebaseConfig?.projectId) {
  app = initializeApp(firebaseConfig);
  authInst = getAuth(app);
  dbInst = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const auth = authInst;
export const db = dbInst;
export const firebaseProjectId = firebaseConfig.projectId;

export const cloudUser = signal<User | null>(null);
export const cloudAuthReady = signal<boolean>(false);
export const cloudSyncState = signal<'idle' | 'syncing' | 'synced' | 'error'>('idle');
export const cloudError = signal<string | null>(null);
export const authPopupFallbackUrl = signal<string | null>(null);

if (authInst) {
  onAuthStateChanged(authInst, (u) => {
    cloudUser.value = u;
    cloudAuthReady.value = true;
    if (u) {
      cloudError.value = null;
      authPopupFallbackUrl.value = null;
    } else {
      cloudSyncState.value = 'idle';
    }
  });
} else {
  cloudAuthReady.value = true;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const u = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  cloudSyncState.value = 'error';
  cloudError.value = errInfo.error;
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle(): Promise<User | null> {
  if (!auth) return null;
  cloudError.value = null;
  authPopupFallbackUrl.value = null;

  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return null;
  }

  const inIframe = (() => {
    try { return window.self !== window.top; } catch { return true; }
  })();

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const res = await signInWithPopup(auth, provider);
    cloudUser.value = res.user;
    return res.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      inIframe ||
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      authPopupFallbackUrl.value = standaloneUrl.toString();
    }
    cloudError.value = code || (err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
  cloudUser.value = null;
  cloudSyncState.value = 'idle';
  cloudError.value = null;
}

export async function getAuthIdToken(): Promise<string | null> {
  const u = auth?.currentUser;
  if (!u) return null;
  try {
    return await u.getIdToken();
  } catch {
    return null;
  }
}
