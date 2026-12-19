/**
 * WiFi Hunter — Firestore Security Rules TDD Specification
 * Verifies the "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 *
 * Run against Firebase Emulator Suite with @firebase/rules-unit-testing when testing locally.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on savedNetworks',
    operation: 'get',
    path: '/users/alice/savedNetworks/net_home',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-tenant PII read on user profile',
    operation: 'get',
    path: '/users/alice',
    auth: { uid: 'bob', email: 'bob@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email write attempt',
    operation: 'create',
    path: '/users/alice/savedNetworks/net_home',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: false },
    payload: { id: 'net_home', userId: 'alice', ssid: 'Home_5G' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field (plaintext password) injection',
    operation: 'create',
    path: '/users/alice/savedNetworks/net_home',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: {
      id: 'net_home',
      userId: 'alice',
      ssid: 'Home_5G',
      bssid: 'AA:BB:CC:DD:EE:FF',
      securityType: 'WPA3-SAE',
      frequencyMhz: 5180,
      band: '5 GHz',
      channel: 36,
      autoConnect: true,
      priority: 10,
      credentialKeyRef: 'vault_key_1234',
      authorizationConfirmed: true,
      notes: '',
      lastConnectedAt: '2026-12-19T00:00:00Z',
      password: 'plaintext_leak_attempt',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing via mismatched userId',
    operation: 'create',
    path: '/users/alice/savedNetworks/net_spoof',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: {
      id: 'net_spoof',
      userId: 'bob',
      ssid: 'Office_WiFi',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unauthorized network bypass (authorizationConfirmed: false)',
    operation: 'create',
    path: '/users/alice/savedNetworks/net_unauth',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: {
      id: 'net_unauth',
      userId: 'alice',
      ssid: 'Neighbor_AP',
      authorizationConfirmed: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Path ID poisoning with invalid characters',
    operation: 'create',
    path: '/users/alice/savedNetworks/invalid$id!../admin',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { id: 'invalid$id!../admin', userId: 'alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized SSID resource exhaustion',
    operation: 'create',
    path: '/users/alice/savedNetworks/net_big',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: {
      id: 'net_big',
      userId: 'alice',
      ssid: 'A'.repeat(200),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Backdated client timestamp injection',
    operation: 'create',
    path: '/users/alice/connectionEvents/evt_1',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: {
      id: 'evt_1',
      userId: 'alice',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable field mutation on saved network update',
    operation: 'update',
    path: '/users/alice/savedNetworks/net_home',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { userId: 'mallory' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Append-only audit log tampering attempt',
    operation: 'update',
    path: '/users/alice/connectionEvents/evt_1',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { eventType: 'CONNECTED' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Out-of-bounds automation signal threshold and scan interval',
    operation: 'update',
    path: '/users/alice/preferences/main',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    payload: { minSignalThresholdDbm: -500, scanIntervalSec: 1 },
    expected: 'PERMISSION_DENIED',
  },
];
