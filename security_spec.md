# WiFi Hunter — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every user profile (`/users/{userId}`), saved network (`/users/{userId}/savedNetworks/{networkId}`), connection event (`/users/{userId}/connectionEvents/{eventId}`), and preferences document (`/users/{userId}/preferences/{prefId}`) is readable and writable ONLY by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Master Gate Parent Existence**: No subcollection document (`savedNetworks`, `connectionEvents`, `preferences`) may be created, read, updated, or deleted unless the parent `/users/{userId}` document exists.
3. **Zero Plaintext Passphrase Storage**: `SavedNetwork` documents strictly whitelist exact fields and forbid extra/ghost fields such as `password` or `passphrase`; only an opaque `credentialKeyRef` (matching `^[a-zA-Z0-9_\-]+$`, max 128 chars) is permitted.
4. **Explicit Authorization Mandate**: Every `SavedNetwork` MUST have `authorizationConfirmed == true` to enforce user ownership/permission compliance.
5. **Append-Only Audit Trail**: `ConnectionEvent` records cannot be modified (`allow update: if false`), only created with server `request.time` and optionally deleted by the verified owner when clearing history.
6. **Temporal & Identity Immutability**: `createdAt`, `userId`, and `id` cannot be altered on updates; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read (`users/alice/savedNetworks/net_1`)**: `auth = null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant PII Read (`users/alice`)**: `auth.uid = 'bob'` -> `PERMISSION_DENIED`.
3. **Unverified Email Write (`users/alice/savedNetworks/net_1`)**: `auth.uid = 'alice'`, `email_verified = false` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection (`password: "secret123"`)**: Extra field not in `hasOnly` allowlist on `savedNetworks` create -> `PERMISSION_DENIED`.
5. **Identity Spoofing (`userId: "victim_uid"`)**: Authenticated as `alice` writing `userId: "bob"` inside `users/alice/savedNetworks/net_1` -> `PERMISSION_DENIED`.
6. **Unauthorized Network Bypass (`authorizationConfirmed: false`)**: Attempting to save a network without confirmed authorization -> `PERMISSION_DENIED`.
7. **Resource Poisoning / ID Injection**: Document ID exceeding 128 chars or containing invalid symbols (`../admin`) -> `PERMISSION_DENIED`.
8. **String Exhaustion / Oversized SSID**: `ssid` length > 64 chars or `notes` > 300 chars -> `PERMISSION_DENIED`.
9. **Spoofed Client Timestamp**: `createdAt` set to a backdated timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Updating `SavedNetwork` to mutate `createdAt` or `userId` -> `PERMISSION_DENIED`.
11. **Audit History Tampering**: Sending an `update` to `/users/alice/connectionEvents/evt_1` to alter `eventType` or `rssiDbm` -> `PERMISSION_DENIED`.
12. **Out-of-Bounds Automation Threshold**: Setting `minSignalThresholdDbm: -500` or `scanIntervalSec: 1` (bypassing Android scan limits) -> `PERMISSION_DENIED`.
