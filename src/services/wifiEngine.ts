import type {
  ActiveConnection,
  ConnectionEvent,
  SavedNetwork,
  ScannedNetwork,
  UserPreferences,
  WifiBand,
} from '../types/wifi';

export function rssiToQualityPercent(rssiDbm: number): number {
  if (rssiDbm >= -50) return 100;
  if (rssiDbm <= -100) return 0;
  return Math.round(2 * (rssiDbm + 100));
}

export function rssiToBars(rssiDbm: number): 0 | 1 | 2 | 3 | 4 {
  if (rssiDbm >= -55) return 4;
  if (rssiDbm >= -67) return 3;
  if (rssiDbm >= -78) return 2;
  if (rssiDbm >= -88) return 1;
  return 0;
}

export function rssiToLabel(rssiDbm: number): string {
  if (rssiDbm >= -55) return 'Excellent';
  if (rssiDbm >= -67) return 'Strong';
  if (rssiDbm >= -78) return 'Fair';
  if (rssiDbm >= -88) return 'Weak';
  return 'Unusable';
}

export function frequencyToBand(freqMhz: number): WifiBand {
  if (freqMhz >= 5925) return '6 GHz';
  if (freqMhz >= 4900) return '5 GHz';
  return '2.4 GHz';
}

export function estimateLinkSpeedMbps(
  rssiDbm: number,
  maxSpeedMbps: number
): number {
  const quality = rssiToQualityPercent(rssiDbm) / 100;
  const factor = Math.max(0.15, Math.min(1, 0.25 + quality * 0.78));
  return Math.round(maxSpeedMbps * factor);
}

function buildInitialHistory(baseRssi: number): { time: string; rssiDbm: number }[] {
  const now = Date.now();
  return Array.from({ length: 12 }, (_, idx) => {
    const t = new Date(now - (11 - idx) * 5000);
    const jitter = Math.round(Math.sin(idx * 1.1) * 2.5 + ((idx % 3) - 1));
    return {
      time: t.toLocaleTimeString([], { minute: '2-digit', second: '2-digit' }),
      rssiDbm: Math.max(-96, Math.min(-32, baseRssi + jitter)),
    };
  });
}

export const INITIAL_SCANNED_NETWORKS: ScannedNetwork[] = [
  {
    id: 'net_studio_5g',
    ssid: 'Studio_Core_5G',
    bssid: 'D4:6E:0E:9A:41:2C',
    vendor: 'Ubiquiti Networks',
    rssiDbm: -46,
    frequencyMhz: 5180,
    band: '5 GHz',
    channel: 36,
    channelWidthMhz: 80,
    wifiStandard: 'Wi-Fi 6',
    securityType: 'WPA3-SAE',
    cipherSuite: 'GCMP-256 / SAE',
    maxLinkSpeedMbps: 1201,
    inRange: true,
    capabilities: ['WPA3-SAE', 'PMF-Required', 'OFDMA', 'TWT', '802.11k/v'],
    lastSeenAt: new Date().toISOString(),
    signalHistory: buildInitialHistory(-46),
  },
  {
    id: 'net_home_mesh_6e',
    ssid: 'Residence_Mesh_6E',
    bssid: 'A8:5E:45:12:F8:09',
    vendor: 'ASUS Router Systems',
    rssiDbm: -54,
    frequencyMhz: 6175,
    band: '6 GHz',
    channel: 45,
    channelWidthMhz: 160,
    wifiStandard: 'Wi-Fi 6E',
    securityType: 'WPA3-SAE',
    cipherSuite: 'GCMP-256 / 6GHz-SAE',
    maxLinkSpeedMbps: 2402,
    inRange: true,
    capabilities: ['WPA3-SAE', 'PMF-Required', '160MHz', 'MU-MIMO'],
    lastSeenAt: new Date().toISOString(),
    signalHistory: buildInitialHistory(-54),
  },
  {
    id: 'net_office_corp',
    ssid: 'Northwind_Corp_8021X',
    bssid: '00:1A:1E:7C:88:10',
    vendor: 'Aruba HPE',
    rssiDbm: -61,
    frequencyMhz: 5745,
    band: '5 GHz',
    channel: 149,
    channelWidthMhz: 80,
    wifiStandard: 'Wi-Fi 6',
    securityType: 'WPA2-Enterprise',
    cipherSuite: 'CCMP-128 / EAP-TLS',
    maxLinkSpeedMbps: 866,
    inRange: true,
    capabilities: ['802.1X-EAP', '802.11r-FastRoaming', 'PMF-Capable'],
    lastSeenAt: new Date().toISOString(),
    signalHistory: buildInitialHistory(-61),
  },
  {
    id: 'net_atelier_24g',
    ssid: 'Workshop_Lab_24G',
    bssid: 'BC:99:11:44:2E:7A',
    vendor: 'TP-Link Omada',
    rssiDbm: -58,
    frequencyMhz: 2437,
    band: '2.4 GHz',
    channel: 6,
    channelWidthMhz: 20,
    wifiStandard: 'Wi-Fi 6',
    securityType: 'WPA2-PSK',
    cipherSuite: 'CCMP-128 / PSK',
    maxLinkSpeedMbps: 286,
    inRange: true,
    capabilities: ['WPA2-PSK', 'WPS-Disabled', '20MHz'],
    lastSeenAt: new Date().toISOString(),
    signalHistory: buildInitialHistory(-58),
  },
  {
    id: 'net_cowork_5g',
    ssid: 'Foundry_CoWork_5G',
    bssid: '68:D7:9A:30:1B:E4',
    vendor: 'Cisco Meraki',
    rssiDbm: -69,
    frequencyMhz: 5220,
    band: '5 GHz',
    channel: 44,
    channelWidthMhz: 40,
    wifiStandard: 'Wi-Fi 5',
    securityType: 'WPA2-PSK',
    cipherSuite: 'CCMP-128 / PSK',
    maxLinkSpeedMbps: 433,
    inRange: true,
    capabilities: ['WPA2-PSK', '802.11k', 'Client-Isolation'],
    lastSeenAt: new Date().toISOString(),
    signalHistory: buildInitialHistory(-69),
  },
  {
    id: 'net_roastery_owe',
    ssid: 'Roastery_Guest_OWE',
    bssid: '2C:F0:5D:61:92:3B',
    vendor: 'Ruckus Wireless',
    rssiDbm: -74,
    frequencyMhz: 5260,
    band: '5 GHz',
    channel: 52,
    channelWidthMhz: 40,
    wifiStandard: 'Wi-Fi 6',
    securityType: 'OWE',
    cipherSuite: 'Enhanced Open (OWE)',
    maxLinkSpeedMbps: 400,
    inRange: true,
    capabilities: ['OWE-Encrypted-Open', 'Captive-Portal-None'],
    lastSeenAt: new Date().toISOString(),
    signalHistory: buildInitialHistory(-74),
  },
  {
    id: 'net_transit_open',
    ssid: 'Metro_Public_Free',
    bssid: '90:EC:77:04:AA:18',
    vendor: 'Netgear Business',
    rssiDbm: -81,
    frequencyMhz: 2412,
    band: '2.4 GHz',
    channel: 1,
    channelWidthMhz: 20,
    wifiStandard: 'Wi-Fi 5',
    securityType: 'Open',
    cipherSuite: 'None (Unencrypted)',
    maxLinkSpeedMbps: 144,
    inRange: true,
    capabilities: ['Open-Unencrypted', 'Captive-Portal'],
    lastSeenAt: new Date().toISOString(),
    signalHistory: buildInitialHistory(-81),
  },
  {
    id: 'net_backup_24g',
    ssid: 'Studio_Core_IoT',
    bssid: 'D4:6E:0E:9A:41:2D',
    vendor: 'Ubiquiti Networks',
    rssiDbm: -63,
    frequencyMhz: 2462,
    band: '2.4 GHz',
    channel: 11,
    channelWidthMhz: 20,
    wifiStandard: 'Wi-Fi 5',
    securityType: 'WPA2-PSK',
    cipherSuite: 'CCMP-128 / PSK',
    maxLinkSpeedMbps: 192,
    inRange: false,
    capabilities: ['WPA2-PSK', 'VLAN-Isolated'],
    lastSeenAt: new Date(Date.now() - 180000).toISOString(),
    signalHistory: buildInitialHistory(-63),
  },
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  userId: 'local_device',
  autoMonitorEnabled: true,
  autoConnectEnabled: true,
  minSignalThresholdDbm: -74,
  scanIntervalSec: 30,
  prefer5Ghz: true,
  avoidOpenNetworks: true,
  logAvailabilityEvents: true,
  notifyOnAutoConnect: true,
  batterySaverRespect: true,
  locationPermissionGranted: true,
  nearbyDevicesPermissionGranted: true,
  backgroundMonitoringTransparent: true,
  credentialEncryptionMode: 'WEB_CRYPTO_AES_GCM',
  cloudSyncEnabled: true,
};

export const INITIAL_SAVED_NETWORKS: SavedNetwork[] = [
  {
    id: 'net_studio_5g',
    userId: 'local_device',
    ssid: 'Studio_Core_5G',
    bssid: 'D4:6E:0E:9A:41:2C',
    securityType: 'WPA3-SAE',
    frequencyMhz: 5180,
    band: '5 GHz',
    channel: 36,
    autoConnect: true,
    priority: 95,
    credentialKeyRef: 'vault_net_studio_5g',
    authorizationConfirmed: true,
    notes: 'Primary engineering studio access point (WPA3-SAE).',
    lastConnectedAt: new Date(Date.now() - 420000).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
    updatedAt: new Date(Date.now() - 420000).toISOString(),
  },
  {
    id: 'net_home_mesh_6e',
    userId: 'local_device',
    ssid: 'Residence_Mesh_6E',
    bssid: 'A8:5E:45:12:F8:09',
    securityType: 'WPA3-SAE',
    frequencyMhz: 6175,
    band: '6 GHz',
    channel: 45,
    autoConnect: true,
    priority: 88,
    credentialKeyRef: 'vault_net_home_mesh_6e',
    authorizationConfirmed: true,
    notes: 'Home 6 GHz mesh backhaul authorized profile.',
    lastConnectedAt: new Date(Date.now() - 3600000 * 6).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 30).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 6).toISOString(),
  },
  {
    id: 'net_atelier_24g',
    userId: 'local_device',
    ssid: 'Workshop_Lab_24G',
    bssid: 'BC:99:11:44:2E:7A',
    securityType: 'WPA2-PSK',
    frequencyMhz: 2437,
    band: '2.4 GHz',
    channel: 6,
    autoConnect: false,
    priority: 62,
    credentialKeyRef: 'vault_net_atelier_24g',
    authorizationConfirmed: true,
    notes: 'Fallback hardware test bench network.',
    lastConnectedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
];

export const INITIAL_EVENTS: ConnectionEvent[] = [
  {
    id: 'evt_boot_01',
    userId: 'local_device',
    ssid: 'Studio_Core_5G',
    bssid: 'D4:6E:0E:9A:41:2C',
    eventType: 'AUTO_CONNECTED',
    rssiDbm: -46,
    frequencyMhz: 5180,
    securityType: 'WPA3-SAE',
    trigger: 'AUTO_ENGINE',
    durationSec: 0,
    details: 'Authorized saved network matched priority #1 (-46 dBm >= -74 dBm).',
    createdAt: new Date(Date.now() - 420000).toISOString(),
  },
  {
    id: 'evt_boot_02',
    userId: 'local_device',
    ssid: 'Residence_Mesh_6E',
    bssid: 'A8:5E:45:12:F8:09',
    eventType: 'DISCONNECTED',
    rssiDbm: -79,
    frequencyMhz: 6175,
    securityType: 'WPA3-SAE',
    trigger: 'SYSTEM',
    durationSec: 18420,
    details: 'Signal dropped below roam threshold while leaving residence.',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: 'evt_boot_03',
    userId: 'local_device',
    ssid: 'Workshop_Lab_24G',
    bssid: 'BC:99:11:44:2E:7A',
    eventType: 'DETECTED',
    rssiDbm: -58,
    frequencyMhz: 2437,
    securityType: 'WPA2-PSK',
    trigger: 'AUTO_ENGINE',
    durationSec: 0,
    details: 'Saved network detected in range (auto-connect paused by user).',
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
];

export function buildActiveConnection(
  network: ScannedNetwork,
  trigger: 'MANUAL' | 'AUTO_ENGINE' | 'SYSTEM'
): ActiveConnection {
  const octet = (network.channel % 200) + 20;
  return {
    networkId: network.id,
    ssid: network.ssid,
    bssid: network.bssid,
    securityType: network.securityType,
    frequencyMhz: network.frequencyMhz,
    band: network.band,
    channel: network.channel,
    rssiDbm: network.rssiDbm,
    linkSpeedMbps: estimateLinkSpeedMbps(network.rssiDbm, network.maxLinkSpeedMbps),
    ipAddress: `192.168.${network.band === '2.4 GHz' ? '10' : '1'}.${octet}`,
    gatewayIp: `192.168.${network.band === '2.4 GHz' ? '10' : '1'}.1`,
    dnsServer: '1.1.1.1 / 8.8.8.8',
    connectedSinceMs: Date.now(),
    trigger,
  };
}

export interface AutomationDecision {
  candidate: ScannedNetwork | null;
  savedProfile: SavedNetwork | null;
  reason: string;
  evaluatedCount: number;
}

export function evaluateAutomationCandidate(
  scannedNetworks: ScannedNetwork[],
  savedNetworks: SavedNetwork[],
  prefs: UserPreferences,
  currentConnection: ActiveConnection | null
): AutomationDecision {
  if (!prefs.autoMonitorEnabled || !prefs.autoConnectEnabled) {
    return {
      candidate: null,
      savedProfile: null,
      reason: 'Smart Auto-Connect is paused in Automation Settings.',
      evaluatedCount: 0,
    };
  }

  if (!prefs.locationPermissionGranted || !prefs.nearbyDevicesPermissionGranted) {
    return {
      candidate: null,
      savedProfile: null,
      reason: 'Android Wi-Fi discovery permissions are required for monitoring.',
      evaluatedCount: 0,
    };
  }

  const inRange = scannedNetworks.filter((n) => n.inRange);
  const eligible: { scanned: ScannedNetwork; saved: SavedNetwork; score: number }[] = [];

  for (const saved of savedNetworks) {
    if (!saved.authorizationConfirmed || !saved.autoConnect) continue;
    const match = inRange.find(
      (n) => n.ssid === saved.ssid || n.bssid.toLowerCase() === saved.bssid.toLowerCase()
    );
    if (!match) continue;
    if (prefs.avoidOpenNetworks && match.securityType === 'Open') continue;
    if (match.rssiDbm < prefs.minSignalThresholdDbm) continue;

    const bandBonus =
      prefs.prefer5Ghz && (match.band === '5 GHz' || match.band === '6 GHz')
        ? 12
        : 0;
    const signalBonus = rssiToQualityPercent(match.rssiDbm) * 0.15;
    const score = saved.priority + bandBonus + signalBonus;
    eligible.push({ scanned: match, saved, score });
  }

  if (eligible.length === 0) {
    return {
      candidate: null,
      savedProfile: null,
      reason: `No authorized auto-connect networks in range above ${prefs.minSignalThresholdDbm} dBm.`,
      evaluatedCount: inRange.length,
    };
  }

  eligible.sort((a, b) => b.score - a.score);
  const best = eligible[0];

  if (currentConnection && currentConnection.ssid === best.scanned.ssid) {
    return {
      candidate: best.scanned,
      savedProfile: best.saved,
      reason: `Already connected to highest-priority authorized network (${best.scanned.ssid}).`,
      evaluatedCount: eligible.length,
    };
  }

  return {
    candidate: best.scanned,
    savedProfile: best.saved,
    reason: `Selected ${best.scanned.ssid} (Priority ${best.saved.priority}, ${best.scanned.rssiDbm} dBm, ${best.scanned.band}).`,
    evaluatedCount: eligible.length,
  };
}

export function jitterScannedNetworks(
  networks: ScannedNetwork[]
): ScannedNetwork[] {
  const timeLabel = new Date().toLocaleTimeString([], {
    minute: '2-digit',
    second: '2-digit',
  });
  return networks.map((net) => {
    if (!net.inRange) return net;
    const delta = Math.round((Math.random() - 0.5) * 4);
    const nextRssi = Math.max(-94, Math.min(-34, net.rssiDbm + delta));
    const nextHistory = [
      ...net.signalHistory.slice(-15),
      { time: timeLabel, rssiDbm: nextRssi },
    ];
    return {
      ...net,
      rssiDbm: nextRssi,
      lastSeenAt: new Date().toISOString(),
      signalHistory: nextHistory,
    };
  });
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${secs}s`;
}

export function formatRelativeTime(isoString: string): string {
  if (!isoString) return 'Never';
  const diffMs = Date.now() - new Date(isoString).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'Just now';
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}
