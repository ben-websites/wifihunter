/**
 * WiFi Hunter — Local AES-256-GCM Credential Vault
 *
 * Encrypts authorized Wi-Fi passphrases strictly on-device using Web Crypto API
 * (mirroring Android Keystore + EncryptedSharedPreferences in native Kotlin).
 * Plaintext credentials NEVER leave the device or enter Cloud Firestore.
 */

const VAULT_STORAGE_KEY = 'wifi_hunter_encrypted_vault_v1';
const DEVICE_SALT_KEY = 'wifi_hunter_device_salt_v1';

interface EncryptedVaultEntry {
  keyRef: string;
  ssid: string;
  ivBase64: string;
  ciphertextBase64: string;
  fingerprint: string;
  algorithm: 'AES-256-GCM';
  updatedAt: string;
}

type VaultStore = Record<string, EncryptedVaultEntry>;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function readStore(): VaultStore {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as VaultStore;
  } catch {
    return {};
  }
}

function writeStore(store: VaultStore): void {
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(store));
}

function getOrCreateDeviceSalt(): Uint8Array {
  const existing = localStorage.getItem(DEVICE_SALT_KEY);
  if (existing) {
    return base64ToBytes(existing);
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(DEVICE_SALT_KEY, bytesToBase64(salt));
  return salt;
}

async function deriveDeviceVaultKey(): Promise<CryptoKey> {
  const salt = getOrCreateDeviceSalt();
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`wifi-hunter-keystore::${window.location.origin}`),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function computeFingerprint(secret: string): Promise<string> {
  const data = new TextEncoder().encode(secret);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(digest))
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `SHA256:${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

export async function storeEncryptedCredential(
  keyRef: string,
  ssid: string,
  passphrase: string
): Promise<{ keyRef: string; fingerprint: string }> {
  const safeRef = keyRef.replace(/[^a-zA-Z0-9_-]/g, '_');
  const key = await deriveDeviceVaultKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(passphrase);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );
  const fingerprint = await computeFingerprint(`${ssid}:${passphrase}`);

  const store = readStore();
  store[safeRef] = {
    keyRef: safeRef,
    ssid,
    ivBase64: bytesToBase64(iv),
    ciphertextBase64: bytesToBase64(new Uint8Array(encrypted)),
    fingerprint,
    algorithm: 'AES-256-GCM',
    updatedAt: new Date().toISOString(),
  };
  writeStore(store);

  return { keyRef: safeRef, fingerprint };
}

export async function retrieveEncryptedCredential(
  keyRef: string
): Promise<string | null> {
  const store = readStore();
  const entry = store[keyRef];
  if (!entry) return null;

  try {
    const key = await deriveDeviceVaultKey();
    const iv = base64ToBytes(entry.ivBase64);
    const ciphertext = base64ToBytes(entry.ciphertextBase64);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}

export function getVaultEntryMeta(keyRef: string): {
  exists: boolean;
  fingerprint: string;
  algorithm: string;
  updatedAt: string;
} | null {
  const store = readStore();
  const entry = store[keyRef];
  if (!entry) return null;
  return {
    exists: true,
    fingerprint: entry.fingerprint,
    algorithm: entry.algorithm,
    updatedAt: entry.updatedAt,
  };
}

export function deleteVaultCredential(keyRef: string): void {
  const store = readStore();
  if (store[keyRef]) {
    delete store[keyRef];
    writeStore(store);
  }
}

export function listVaultKeysCount(): number {
  return Object.keys(readStore()).length;
}

export function wipeLocalVault(): void {
  localStorage.removeItem(VAULT_STORAGE_KEY);
}

export async function runVaultSelfTest(): Promise<{
  passed: boolean;
  latencyMs: number;
  algorithm: string;
}> {
  const start = performance.now();
  const testRef = '__self_test_ephemeral__';
  const probe = `probe_${crypto.randomUUID()}`;
  try {
    await storeEncryptedCredential(testRef, 'SelfTest_AP', probe);
    const decrypted = await retrieveEncryptedCredential(testRef);
    deleteVaultCredential(testRef);
    return {
      passed: decrypted === probe,
      latencyMs: Math.max(1, Math.round(performance.now() - start)),
      algorithm: 'AES-256-GCM (PBKDF2-HMAC-SHA256)',
    };
  } catch {
    deleteVaultCredential(testRef);
    return {
      passed: false,
      latencyMs: Math.max(1, Math.round(performance.now() - start)),
      algorithm: 'AES-256-GCM',
    };
  }
}
