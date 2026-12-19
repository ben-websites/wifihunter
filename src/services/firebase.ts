import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BLUEPRINT_CONSTRAINTS,
  type ConnectionEvent,
  type SavedNetwork,
  type UserPreferences,
} from '../types/wifi';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, BLUEPRINT_CONSTRAINTS.ID_MAX_LEN);
  if (cleaned.length > 0 && BLUEPRINT_CONSTRAINTS.ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function normalizeBssid(bssid: string): string {
  if (BLUEPRINT_CONSTRAINTS.BSSID_PATTERN.test(bssid)) {
    return bssid.toUpperCase();
  }
  return '00:1A:2B:3C:4D:5E';
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  await ensureUserRoot(result.user);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserRoot(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || 'WiFi Hunter User').slice(0, 100),
        email: (user.email || 'user@wifihunter.app').slice(0, 200),
        deviceModel: 'Android 14 · React Native Bridge',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSavedNetworks(
  userId: string,
  onData: (networks: SavedNetwork[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/savedNetworks`;
  const q = query(
    collection(db, 'users', userId, 'savedNetworks'),
    where('userId', '==', userId),
    orderBy('priority', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedNetwork[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          userId: String(data.userId ?? userId),
          ssid: String(data.ssid ?? ''),
          bssid: String(data.bssid ?? ''),
          securityType: data.securityType,
          frequencyMhz: Number(data.frequencyMhz ?? 5180),
          band: data.band,
          channel: Number(data.channel ?? 36),
          autoConnect: Boolean(data.autoConnect),
          priority: Number(data.priority ?? 50),
          credentialKeyRef: String(data.credentialKeyRef ?? ''),
          authorizationConfirmed: Boolean(data.authorizationConfirmed),
          notes: String(data.notes ?? ''),
          lastConnectedAt: String(data.lastConnectedAt ?? ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function saveNetworkToCloud(
  userId: string,
  network: SavedNetwork
): Promise<void> {
  const id = sanitizeId(network.id, 'net');
  const path = `users/${userId}/savedNetworks/${id}`;
  const ref = doc(db, 'users', userId, 'savedNetworks', id);

  try {
    const existingSnap = await getDoc(ref);
    const credRef = sanitizeId(network.credentialKeyRef || `vault_${id}`, 'vault');
    const safeSsid = network.ssid.trim().slice(0, BLUEPRINT_CONSTRAINTS.SSID_MAX_LEN) || 'Unnamed_AP';
    const safeNotes = (network.notes || '').slice(0, BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN);
    const safeLastConnected = (network.lastConnectedAt || '').slice(0, BLUEPRINT_CONSTRAINTS.LAST_CONNECTED_MAX_LEN);

    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ssid: safeSsid,
        securityType: network.securityType,
        autoConnect: Boolean(network.autoConnect),
        priority: clamp(Math.round(network.priority), BLUEPRINT_CONSTRAINTS.PRIORITY_MIN, BLUEPRINT_CONSTRAINTS.PRIORITY_MAX),
        notes: safeNotes,
        credentialKeyRef: credRef.length >= 4 ? credRef : `vault_${credRef}`,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        userId,
        ssid: safeSsid,
        bssid: normalizeBssid(network.bssid),
        securityType: network.securityType,
        frequencyMhz: clamp(Math.round(network.frequencyMhz), BLUEPRINT_CONSTRAINTS.FREQ_MIN, BLUEPRINT_CONSTRAINTS.FREQ_MAX),
        band: network.band,
        channel: clamp(Math.round(network.channel), BLUEPRINT_CONSTRAINTS.CHANNEL_MIN, BLUEPRINT_CONSTRAINTS.CHANNEL_MAX),
        autoConnect: Boolean(network.autoConnect),
        priority: clamp(Math.round(network.priority), BLUEPRINT_CONSTRAINTS.PRIORITY_MIN, BLUEPRINT_CONSTRAINTS.PRIORITY_MAX),
        credentialKeyRef: credRef.length >= 4 ? credRef : `vault_${credRef}`,
        authorizationConfirmed: true,
        notes: safeNotes,
        lastConnectedAt: safeLastConnected,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSavedNetworkFields(
  userId: string,
  networkId: string,
  action: 'autoConnect' | 'priority' | 'notes' | 'lastConnected',
  payload: Partial<SavedNetwork>
): Promise<void> {
  const id = sanitizeId(networkId, 'net');
  const path = `users/${userId}/savedNetworks/${id}`;
  const ref = doc(db, 'users', userId, 'savedNetworks', id);

  try {
    if (action === 'autoConnect') {
      await updateDoc(ref, {
        autoConnect: Boolean(payload.autoConnect),
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'priority') {
      await updateDoc(ref, {
        priority: clamp(
          Math.round(payload.priority ?? 50),
          BLUEPRINT_CONSTRAINTS.PRIORITY_MIN,
          BLUEPRINT_CONSTRAINTS.PRIORITY_MAX
        ),
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'notes') {
      await updateDoc(ref, {
        notes: (payload.notes ?? '').slice(0, BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN),
        updatedAt: serverTimestamp(),
      });
    } else if (action === 'lastConnected') {
      await updateDoc(ref, {
        lastConnectedAt: (payload.lastConnectedAt ?? new Date().toISOString()).slice(
          0,
          BLUEPRINT_CONSTRAINTS.LAST_CONNECTED_MAX_LEN
        ),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNetworkFromCloud(
  userId: string,
  networkId: string
): Promise<void> {
  const id = sanitizeId(networkId, 'net');
  const path = `users/${userId}/savedNetworks/${id}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'savedNetworks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeConnectionEvents(
  userId: string,
  onData: (events: ConnectionEvent[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/connectionEvents`;
  const q = query(
    collection(db, 'users', userId, 'connectionEvents'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ConnectionEvent[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          userId: String(data.userId ?? userId),
          ssid: String(data.ssid ?? ''),
          bssid: String(data.bssid ?? ''),
          eventType: data.eventType,
          rssiDbm: Number(data.rssiDbm ?? -65),
          frequencyMhz: Number(data.frequencyMhz ?? 5180),
          securityType: data.securityType,
          trigger: data.trigger,
          durationSec: Number(data.durationSec ?? 0),
          details: String(data.details ?? ''),
          createdAt: toIsoString(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function logConnectionEventToCloud(
  userId: string,
  event: ConnectionEvent
): Promise<void> {
  const id = sanitizeId(event.id, 'evt');
  const path = `users/${userId}/connectionEvents/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'connectionEvents', id), {
      id,
      userId,
      ssid: event.ssid.trim().slice(0, BLUEPRINT_CONSTRAINTS.SSID_MAX_LEN) || 'Unknown',
      bssid: normalizeBssid(event.bssid),
      eventType: event.eventType,
      rssiDbm: clamp(Math.round(event.rssiDbm), BLUEPRINT_CONSTRAINTS.RSSI_MIN, BLUEPRINT_CONSTRAINTS.RSSI_MAX),
      frequencyMhz: clamp(Math.round(event.frequencyMhz), BLUEPRINT_CONSTRAINTS.FREQ_MIN, BLUEPRINT_CONSTRAINTS.FREQ_MAX),
      securityType: event.securityType,
      trigger: event.trigger,
      durationSec: clamp(Math.round(event.durationSec), 0, BLUEPRINT_CONSTRAINTS.DURATION_MAX),
      details: (event.details || '').slice(0, BLUEPRINT_CONSTRAINTS.DETAILS_MAX_LEN),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearConnectionEventsInCloud(userId: string): Promise<void> {
  const path = `users/${userId}/connectionEvents`;
  try {
    const q = query(
      collection(db, 'users', userId, 'connectionEvents'),
      where('userId', '==', userId),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadPreferencesFromCloud(
  userId: string
): Promise<UserPreferences | null> {
  const path = `users/${userId}/preferences/main`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'preferences', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      userId,
      autoMonitorEnabled: Boolean(data.autoMonitorEnabled),
      autoConnectEnabled: Boolean(data.autoConnectEnabled),
      minSignalThresholdDbm: Number(data.minSignalThresholdDbm ?? -72),
      scanIntervalSec: Number(data.scanIntervalSec ?? 30),
      prefer5Ghz: Boolean(data.prefer5Ghz),
      avoidOpenNetworks: Boolean(data.avoidOpenNetworks),
      logAvailabilityEvents: Boolean(data.logAvailabilityEvents),
      notifyOnAutoConnect: Boolean(data.notifyOnAutoConnect),
      batterySaverRespect: Boolean(data.batterySaverRespect),
      locationPermissionGranted: Boolean(data.locationPermissionGranted),
      nearbyDevicesPermissionGranted: Boolean(data.nearbyDevicesPermissionGranted),
      backgroundMonitoringTransparent: Boolean(data.backgroundMonitoringTransparent),
      credentialEncryptionMode: data.credentialEncryptionMode || 'WEB_CRYPTO_AES_GCM',
      cloudSyncEnabled: Boolean(data.cloudSyncEnabled),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePreferencesToCloud(
  userId: string,
  prefs: UserPreferences
): Promise<void> {
  const path = `users/${userId}/preferences/main`;
  const ref = doc(db, 'users', userId, 'preferences', 'main');
  try {
    const snap = await getDoc(ref);
    const payload = {
      userId,
      autoMonitorEnabled: Boolean(prefs.autoMonitorEnabled),
      autoConnectEnabled: Boolean(prefs.autoConnectEnabled),
      minSignalThresholdDbm: clamp(
        Math.round(prefs.minSignalThresholdDbm),
        BLUEPRINT_CONSTRAINTS.MIN_SIGNAL_THRESHOLD_MIN,
        BLUEPRINT_CONSTRAINTS.MIN_SIGNAL_THRESHOLD_MAX
      ),
      scanIntervalSec: clamp(
        Math.round(prefs.scanIntervalSec),
        BLUEPRINT_CONSTRAINTS.SCAN_INTERVAL_MIN,
        BLUEPRINT_CONSTRAINTS.SCAN_INTERVAL_MAX
      ),
      prefer5Ghz: Boolean(prefs.prefer5Ghz),
      avoidOpenNetworks: Boolean(prefs.avoidOpenNetworks),
      logAvailabilityEvents: Boolean(prefs.logAvailabilityEvents),
      notifyOnAutoConnect: Boolean(prefs.notifyOnAutoConnect),
      batterySaverRespect: Boolean(prefs.batterySaverRespect),
      locationPermissionGranted: Boolean(prefs.locationPermissionGranted),
      nearbyDevicesPermissionGranted: Boolean(prefs.nearbyDevicesPermissionGranted),
      backgroundMonitoringTransparent: Boolean(prefs.backgroundMonitoringTransparent),
      credentialEncryptionMode: prefs.credentialEncryptionMode,
      cloudSyncEnabled: Boolean(prefs.cloudSyncEnabled),
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      const { userId: _ignored, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
