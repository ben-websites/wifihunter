export type WifiSecurityType =
  | 'WPA3-SAE'
  | 'WPA2-PSK'
  | 'WPA2-Enterprise'
  | 'OWE'
  | 'Open';

export type WifiBand = '2.4 GHz' | '5 GHz' | '6 GHz';

export type ConnectionEventType =
  | 'CONNECTED'
  | 'DISCONNECTED'
  | 'AUTO_CONNECTED'
  | 'DETECTED'
  | 'AUTH_FAILED';

export type EventTrigger = 'MANUAL' | 'AUTO_ENGINE' | 'SYSTEM';

export type EncryptionMode = 'ANDROID_KEYSTORE_AES256' | 'WEB_CRYPTO_AES_GCM';

export type AppScreen =
  | 'dashboard'
  | 'scanner'
  | 'details'
  | 'saved'
  | 'history'
  | 'automation'
  | 'settings';

// Synchronized verbatim with firebase-blueprint.json constraints
export const BLUEPRINT_CONSTRAINTS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX_LEN: 128,
  BSSID_PATTERN: /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/,
  SSID_MIN_LEN: 1,
  SSID_MAX_LEN: 64,
  NOTES_MAX_LEN: 300,
  DETAILS_MAX_LEN: 240,
  LAST_CONNECTED_MAX_LEN: 40,
  CRED_REF_MIN_LEN: 4,
  CRED_REF_MAX_LEN: 128,
  FREQ_MIN: 2400,
  FREQ_MAX: 7125,
  CHANNEL_MIN: 1,
  CHANNEL_MAX: 233,
  PRIORITY_MIN: 1,
  PRIORITY_MAX: 100,
  RSSI_MIN: -110,
  RSSI_MAX: 0,
  MIN_SIGNAL_THRESHOLD_MIN: -95,
  MIN_SIGNAL_THRESHOLD_MAX: -40,
  SCAN_INTERVAL_MIN: 10,
  SCAN_INTERVAL_MAX: 300,
  DURATION_MAX: 864000,
} as const;

export interface SignalSample {
  time: string;
  rssiDbm: number;
}

export interface ScannedNetwork {
  id: string;
  ssid: string;
  bssid: string;
  vendor: string;
  rssiDbm: number;
  frequencyMhz: number;
  band: WifiBand;
  channel: number;
  channelWidthMhz: 20 | 40 | 80 | 160;
  wifiStandard: 'Wi-Fi 6E' | 'Wi-Fi 6' | 'Wi-Fi 5' | 'Wi-Fi 4';
  securityType: WifiSecurityType;
  cipherSuite: string;
  maxLinkSpeedMbps: number;
  inRange: boolean;
  capabilities: string[];
  lastSeenAt: string;
  signalHistory: SignalSample[];
}

export interface SavedNetwork {
  id: string;
  userId: string;
  ssid: string;
  bssid: string;
  securityType: WifiSecurityType;
  frequencyMhz: number;
  band: WifiBand;
  channel: number;
  autoConnect: boolean;
  priority: number;
  credentialKeyRef: string;
  authorizationConfirmed: boolean;
  notes: string;
  lastConnectedAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ConnectionEvent {
  id: string;
  userId: string;
  ssid: string;
  bssid: string;
  eventType: ConnectionEventType;
  rssiDbm: number;
  frequencyMhz: number;
  securityType: WifiSecurityType;
  trigger: EventTrigger;
  durationSec: number;
  details: string;
  createdAt: string;
}

export interface UserPreferences {
  userId: string;
  autoMonitorEnabled: boolean;
  autoConnectEnabled: boolean;
  minSignalThresholdDbm: number;
  scanIntervalSec: number;
  prefer5Ghz: boolean;
  avoidOpenNetworks: boolean;
  logAvailabilityEvents: boolean;
  notifyOnAutoConnect: boolean;
  batterySaverRespect: boolean;
  locationPermissionGranted: boolean;
  nearbyDevicesPermissionGranted: boolean;
  backgroundMonitoringTransparent: boolean;
  credentialEncryptionMode: EncryptionMode;
  cloudSyncEnabled: boolean;
  updatedAt?: string;
}

export interface ActiveConnection {
  networkId: string;
  ssid: string;
  bssid: string;
  securityType: WifiSecurityType;
  frequencyMhz: number;
  band: WifiBand;
  channel: number;
  rssiDbm: number;
  linkSpeedMbps: number;
  ipAddress: string;
  gatewayIp: string;
  dnsServer: string;
  connectedSinceMs: number;
  trigger: EventTrigger;
}
