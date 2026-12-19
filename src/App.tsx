import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  BookmarkCheck,
  Clock,
  Cloud,
  LayoutDashboard,
  LogIn,
  Radar,
  Settings,
  Sliders,
  Wifi,
  X,
} from 'lucide-react';
import {
  type ActiveConnection,
  type AppScreen,
  BLUEPRINT_CONSTRAINTS,
  type ConnectionEvent,
  type SavedNetwork,
  type ScannedNetwork,
  type UserPreferences,
  type WifiSecurityType,
} from './types/wifi';
import {
  auth,
  clearConnectionEventsInCloud,
  deleteNetworkFromCloud,
  ensureUserRoot,
  loadPreferencesFromCloud,
  logConnectionEventToCloud,
  sanitizeId,
  saveNetworkToCloud,
  savePreferencesToCloud,
  signInWithGoogle,
  signOutUser,
  subscribeConnectionEvents,
  subscribeSavedNetworks,
  updateSavedNetworkFields,
} from './services/firebase';
import {
  deleteVaultCredential,
  getVaultEntryMeta,
  storeEncryptedCredential,
} from './services/secureVault';
import {
  buildActiveConnection,
  DEFAULT_PREFERENCES,
  estimateLinkSpeedMbps,
  evaluateAutomationCandidate,
  frequencyToBand,
  INITIAL_EVENTS,
  INITIAL_SAVED_NETWORKS,
  INITIAL_SCANNED_NETWORKS,
  jitterScannedNetworks,
} from './services/wifiEngine';
import { DashboardScreen } from './screens/DashboardScreen';
import { ScannerScreen } from './screens/ScannerScreen';
import { NetworkDetailsScreen } from './screens/NetworkDetailsScreen';
import { SavedNetworksScreen } from './screens/SavedNetworksScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { AutomationScreen } from './screens/AutomationScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AddSavedNetworkModal, ConnectModal } from './components/ConnectModal';

const LOCAL_SAVED_KEY = 'wifi_hunter_saved_v1';
const LOCAL_EVENTS_KEY = 'wifi_hunter_events_v1';
const LOCAL_PREFS_KEY = 'wifi_hunter_prefs_v1';

function loadLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const SCREEN_TITLES: Record<AppScreen, string> = {
  dashboard: 'Dashboard',
  scanner: 'Nearby Scanner',
  details: 'Network Details',
  saved: 'Saved Networks',
  history: 'Connection History',
  automation: 'Automation',
  settings: 'App Settings',
};

export default function App() {
  const [activeScreen, setActiveScreen] = useState<AppScreen>('dashboard');
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>(
    INITIAL_SCANNED_NETWORKS[0].id
  );

  // Firebase Auth & Sync State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'synced' | 'local' | 'syncing' | 'error'
  >('local');
  const [cloudError, setCloudError] = useState<string | null>(null);

  // Domain State
  const [scannedNetworks, setScannedNetworks] = useState<ScannedNetwork[]>(
    INITIAL_SCANNED_NETWORKS
  );
  const [savedNetworks, setSavedNetworks] = useState<SavedNetwork[]>(() =>
    loadLocalJson<SavedNetwork[]>(LOCAL_SAVED_KEY, INITIAL_SAVED_NETWORKS)
  );
  const [events, setEvents] = useState<ConnectionEvent[]>(() =>
    loadLocalJson<ConnectionEvent[]>(LOCAL_EVENTS_KEY, INITIAL_EVENTS)
  );
  const [prefs, setPrefs] = useState<UserPreferences>(() =>
    loadLocalJson<UserPreferences>(LOCAL_PREFS_KEY, DEFAULT_PREFERENCES)
  );
  const [activeConnection, setActiveConnection] =
    useState<ActiveConnection | null>(() =>
      buildActiveConnection(INITIAL_SCANNED_NETWORKS[0], 'AUTO_ENGINE')
    );
  const [sessionSeconds, setSessionSeconds] = useState(420);

  // Scanner & UI Modal State
  const [isScanning, setIsScanning] = useState(false);
  const [scanTimestamps, setScanTimestamps] = useState<number[]>([]);
  const [lastScanAt, setLastScanAt] = useState(() =>
    new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  );
  const [connectTarget, setConnectTarget] = useState<ScannedNetwork | null>(
    null
  );
  const [showAddSavedModal, setShowAddSavedModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const prefsDebounceRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist local cache whenever state changes in local mode
  useEffect(() => {
    localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(savedNetworks));
  }, [savedNetworks]);

  useEffect(() => {
    localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(events.slice(0, 100)));
  }, [events]);

  useEffect(() => {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
  }, [prefs]);

  // Seed local encrypted vault keys once for the initial demo saved profiles
  useEffect(() => {
    const seedVaultOnce = async () => {
      for (const net of INITIAL_SAVED_NETWORKS) {
        if (!getVaultEntryMeta(net.credentialKeyRef)) {
          await storeEncryptedCredential(
            net.credentialKeyRef,
            net.ssid,
            `authorized_demo_key_${net.id}`
          );
        }
      }
    };
    void seedVaultOnce();
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCloudSyncStatus('local');
        setCloudError(null);
      }
    });
    return unsubscribe;
  }, []);

  // Live Firestore Sync when authenticated & cloudSyncEnabled
  useEffect(() => {
    if (!authReady || !user || !prefs.cloudSyncEnabled) return;

    let cancelled = false;
    let unsubSaved: (() => void) | undefined;
    let unsubEvents: (() => void) | undefined;

    const connectCloud = async () => {
      setCloudSyncStatus('syncing');
      setCloudError(null);
      try {
        await ensureUserRoot(user);
        if (cancelled) return;

        const cloudPrefs = await loadPreferencesFromCloud(user.uid);
        if (cancelled) return;

        if (cloudPrefs) {
          setPrefs(cloudPrefs);
        } else {
          await savePreferencesToCloud(user.uid, {
            ...prefs,
            userId: user.uid,
          });
        }

        unsubSaved = subscribeSavedNetworks(
          user.uid,
          (cloudSaved) => {
            if (cancelled) return;
            if (cloudSaved.length > 0) {
              setSavedNetworks(cloudSaved);
            }
            setCloudSyncStatus('synced');
          },
          (err) => {
            if (!cancelled) {
              setCloudSyncStatus('error');
              setCloudError(err.message);
            }
          }
        );

        unsubEvents = subscribeConnectionEvents(
          user.uid,
          (cloudEvents) => {
            if (cancelled) return;
            if (cloudEvents.length > 0) {
              setEvents(cloudEvents);
            }
            setCloudSyncStatus('synced');
          },
          (err) => {
            if (!cancelled) {
              setCloudSyncStatus('error');
              setCloudError(err.message);
            }
          }
        );
      } catch (err) {
        if (!cancelled) {
          setCloudSyncStatus('error');
          setCloudError(
            err instanceof Error ? err.message : 'Unable to sync with Firestore.'
          );
        }
      }
    };

    void connectCloud();

    return () => {
      cancelled = true;
      unsubSaved?.();
      unsubEvents?.();
    };
    // Intentionally keyed on primitive auth/sync gates only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, prefs.cloudSyncEnabled]);

  // Live RF signal telemetry & active connection session timer
  useEffect(() => {
    const signalTimer = window.setInterval(() => {
      setScannedNetworks((prev) => {
        const next = jitterScannedNetworks(prev);
        setActiveConnection((conn) => {
          if (!conn) return null;
          const live = next.find((n) => n.ssid === conn.ssid);
          if (!live || !live.inRange) return conn;
          return {
            ...conn,
            rssiDbm: live.rssiDbm,
            linkSpeedMbps: estimateLinkSpeedMbps(
              live.rssiDbm,
              live.maxLinkSpeedMbps
            ),
          };
        });
        return next;
      });
    }, 5000);

    return () => window.clearInterval(signalTimer);
  }, []);

  useEffect(() => {
    if (!activeConnection) return;
    const secTimer = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(secTimer);
  }, [activeConnection?.networkId]);

  const recordEvent = useCallback(
    async (
      eventInput: Omit<ConnectionEvent, 'id' | 'userId' | 'createdAt'>
    ) => {
      const id = sanitizeId(
        `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        'evt'
      );
      const fullEvent: ConnectionEvent = {
        ...eventInput,
        id,
        userId: user?.uid || 'local_device',
        createdAt: new Date().toISOString(),
      };
      setEvents((prev) => [fullEvent, ...prev].slice(0, 100));

      if (user && prefs.cloudSyncEnabled) {
        try {
          await logConnectionEventToCloud(user.uid, fullEvent);
        } catch (err) {
          setCloudError(
            err instanceof Error ? err.message : 'Failed to log event to cloud.'
          );
        }
      }
    },
    [user, prefs.cloudSyncEnabled]
  );

  const automationDecision = useMemo(
    () =>
      evaluateAutomationCandidate(
        scannedNetworks,
        savedNetworks,
        prefs,
        activeConnection
      ),
    [scannedNetworks, savedNetworks, prefs, activeConnection]
  );

  const executeAutoConnect = useCallback(
    async (
      target: ScannedNetwork,
      savedProfile: SavedNetwork,
      reason: string
    ) => {
      if (activeConnection && activeConnection.ssid !== target.ssid) {
        await recordEvent({
          ssid: activeConnection.ssid,
          bssid: activeConnection.bssid,
          eventType: 'DISCONNECTED',
          rssiDbm: activeConnection.rssiDbm,
          frequencyMhz: activeConnection.frequencyMhz,
          securityType: activeConnection.securityType,
          trigger: 'AUTO_ENGINE',
          durationSec: sessionSeconds,
          details: `Switched to higher-priority authorized network ${target.ssid}.`,
        });
      }

      const nextConn = buildActiveConnection(target, 'AUTO_ENGINE');
      setActiveConnection(nextConn);
      setSessionSeconds(0);

      const nowIso = new Date().toISOString();
      setSavedNetworks((prev) =>
        prev.map((s) =>
          s.id === savedProfile.id ? { ...s, lastConnectedAt: nowIso } : s
        )
      );

      if (user && prefs.cloudSyncEnabled) {
        try {
          await updateSavedNetworkFields(user.uid, savedProfile.id, 'lastConnected', {
            lastConnectedAt: nowIso,
          });
        } catch {
          // Local update already applied
        }
      }

      await recordEvent({
        ssid: target.ssid,
        bssid: target.bssid,
        eventType: 'AUTO_CONNECTED',
        rssiDbm: target.rssiDbm,
        frequencyMhz: target.frequencyMhz,
        securityType: target.securityType,
        trigger: 'AUTO_ENGINE',
        durationSec: 0,
        details: reason,
      });

      if (prefs.notifyOnAutoConnect) {
        notify(`Auto-connected to ${target.ssid} (${target.rssiDbm} dBm)`);
      }
    },
    [
      activeConnection,
      sessionSeconds,
      recordEvent,
      user,
      prefs.cloudSyncEnabled,
      prefs.notifyOnAutoConnect,
      notify,
    ]
  );

  const handleRunAutomationNow = useCallback(async () => {
    const decision = evaluateAutomationCandidate(
      scannedNetworks,
      savedNetworks,
      prefs,
      activeConnection
    );

    if (!decision.candidate || !decision.savedProfile) {
      notify(decision.reason);
      return;
    }

    if (activeConnection?.ssid === decision.candidate.ssid) {
      notify(`Already connected to best authorized network: ${decision.candidate.ssid}`);
      return;
    }

    await executeAutoConnect(
      decision.candidate,
      decision.savedProfile,
      decision.reason
    );
  }, [
    scannedNetworks,
    savedNetworks,
    prefs,
    activeConnection,
    executeAutoConnect,
    notify,
  ]);

  const scansRemainingInWindow = useMemo(() => {
    const cutoff = Date.now() - 120000;
    const recent = scanTimestamps.filter((ts) => ts > cutoff);
    return Math.max(0, 4 - recent.length);
  }, [scanTimestamps]);

  const handleTriggerScan = useCallback(() => {
    if (!prefs.locationPermissionGranted || !prefs.nearbyDevicesPermissionGranted) {
      notify('Grant Android Wi-Fi permissions in App Settings to scan nearby networks.');
      return;
    }
    setIsScanning(true);
    const now = Date.now();
    setScanTimestamps((prev) => [...prev.filter((t) => t > now - 120000), now]);

    window.setTimeout(() => {
      setScannedNetworks((prev) => {
        const updated = jitterScannedNetworks(prev);
        const decision = evaluateAutomationCandidate(
          updated,
          savedNetworks,
          prefs,
          activeConnection
        );
        if (
          decision.candidate &&
          decision.savedProfile &&
          (!activeConnection || activeConnection.ssid !== decision.candidate.ssid)
        ) {
          void executeAutoConnect(
            decision.candidate,
            decision.savedProfile,
            decision.reason
          );
        }
        return updated;
      });
      setLastScanAt(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setIsScanning(false);
    }, 650);
  }, [
    prefs,
    savedNetworks,
    activeConnection,
    executeAutoConnect,
    notify,
  ]);

  const handleToggleNetworkRange = useCallback(
    (networkId: string) => {
      setScannedNetworks((prev) => {
        const updated = prev.map((n) =>
          n.id === networkId
            ? {
                ...n,
                inRange: !n.inRange,
                lastSeenAt: new Date().toISOString(),
              }
            : n
        );
        const toggled = updated.find((n) => n.id === networkId);
        if (toggled) {
          // If currently connected network goes out of range, disconnect cleanly
          if (!toggled.inRange && activeConnection?.ssid === toggled.ssid) {
            setActiveConnection(null);
            void recordEvent({
              ssid: toggled.ssid,
              bssid: toggled.bssid,
              eventType: 'DISCONNECTED',
              rssiDbm: toggled.rssiDbm,
              frequencyMhz: toggled.frequencyMhz,
              securityType: toggled.securityType,
              trigger: 'SYSTEM',
              durationSec: sessionSeconds,
              details: 'Access point moved out of RF range.',
            });
            notify(`Disconnected: ${toggled.ssid} left range`);
          } else if (toggled.inRange) {
            const matchedSaved = savedNetworks.find((s) => s.ssid === toggled.ssid);
            if (matchedSaved && prefs.logAvailabilityEvents) {
              void recordEvent({
                ssid: toggled.ssid,
                bssid: toggled.bssid,
                eventType: 'DETECTED',
                rssiDbm: toggled.rssiDbm,
                frequencyMhz: toggled.frequencyMhz,
                securityType: toggled.securityType,
                trigger: 'AUTO_ENGINE',
                durationSec: 0,
                details: 'Recognized authorized saved network entered RF range.',
              });
            }
            const decision = evaluateAutomationCandidate(
              updated,
              savedNetworks,
              prefs,
              activeConnection
            );
            if (
              decision.candidate &&
              decision.savedProfile &&
              decision.candidate.id === toggled.id &&
              activeConnection?.ssid !== toggled.ssid
            ) {
              void executeAutoConnect(
                decision.candidate,
                decision.savedProfile,
                decision.reason
              );
            }
          }
        }
        return updated;
      });
    },
    [
      activeConnection,
      sessionSeconds,
      savedNetworks,
      prefs,
      recordEvent,
      executeAutoConnect,
      notify,
    ]
  );

  const handleDisconnect = useCallback(async () => {
    if (!activeConnection) return;
    const prev = activeConnection;
    const dur = sessionSeconds;
    setActiveConnection(null);
    setSessionSeconds(0);
    await recordEvent({
      ssid: prev.ssid,
      bssid: prev.bssid,
      eventType: 'DISCONNECTED',
      rssiDbm: prev.rssiDbm,
      frequencyMhz: prev.frequencyMhz,
      securityType: prev.securityType,
      trigger: 'MANUAL',
      durationSec: dur,
      details: 'Disconnected manually by user.',
    });
    notify(`Disconnected from ${prev.ssid}`);
  }, [activeConnection, sessionSeconds, recordEvent, notify]);

  const handleConfirmConnect = useCallback(
    async (params: {
      network: ScannedNetwork;
      passphrase: string;
      enterpriseIdentity?: string;
      saveProfile: boolean;
      autoConnect: boolean;
      priority: number;
      notes: string;
      authorizationConfirmed: boolean;
    }) => {
      const { network, passphrase, saveProfile, autoConnect, priority, notes } =
        params;

      const existing = savedNetworks.find((s) => s.ssid === network.ssid);
      const keyRef = sanitizeId(
        existing?.credentialKeyRef || `vault_${network.id}`,
        'vault'
      );

      if (passphrase.length > 0) {
        await storeEncryptedCredential(keyRef, network.ssid, passphrase);
      }

      if (activeConnection && activeConnection.ssid !== network.ssid) {
        await recordEvent({
          ssid: activeConnection.ssid,
          bssid: activeConnection.bssid,
          eventType: 'DISCONNECTED',
          rssiDbm: activeConnection.rssiDbm,
          frequencyMhz: activeConnection.frequencyMhz,
          securityType: activeConnection.securityType,
          trigger: 'MANUAL',
          durationSec: sessionSeconds,
          details: `User switched connection to ${network.ssid}.`,
        });
      }

      const nextConn = buildActiveConnection(network, 'MANUAL');
      setActiveConnection(nextConn);
      setSessionSeconds(0);

      const nowIso = new Date().toISOString();

      if (saveProfile) {
        const profile: SavedNetwork = {
          id: sanitizeId(existing?.id || network.id, 'net'),
          userId: user?.uid || 'local_device',
          ssid: network.ssid,
          bssid: network.bssid,
          securityType: network.securityType,
          frequencyMhz: network.frequencyMhz,
          band: network.band,
          channel: network.channel,
          autoConnect,
          priority,
          credentialKeyRef: keyRef,
          authorizationConfirmed: true,
          notes,
          lastConnectedAt: nowIso,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
        };

        setSavedNetworks((prev) => {
          const filtered = prev.filter((item) => item.id !== profile.id);
          return [profile, ...filtered];
        });

        if (user && prefs.cloudSyncEnabled) {
          await saveNetworkToCloud(user.uid, profile);
        }
      }

      await recordEvent({
        ssid: network.ssid,
        bssid: network.bssid,
        eventType: 'CONNECTED',
        rssiDbm: network.rssiDbm,
        frequencyMhz: network.frequencyMhz,
        securityType: network.securityType,
        trigger: 'MANUAL',
        durationSec: 0,
        details: saveProfile
          ? 'Authenticated via local AES-256 vault & saved to authorized profiles.'
          : 'Connected for current authorized session.',
      });

      notify(`Connected to ${network.ssid}`);
    },
    [
      savedNetworks,
      activeConnection,
      sessionSeconds,
      user,
      prefs.cloudSyncEnabled,
      recordEvent,
      notify,
    ]
  );

  const handleAddSavedNetwork = useCallback(
    async (params: {
      ssid: string;
      bssid: string;
      securityType: WifiSecurityType;
      frequencyMhz: number;
      passphrase: string;
      autoConnect: boolean;
      priority: number;
      notes: string;
    }) => {
      const id = sanitizeId(`net_${Date.now()}`, 'net');
      const keyRef = sanitizeId(`vault_${id}`, 'vault');
      if (params.passphrase.length > 0) {
        await storeEncryptedCredential(keyRef, params.ssid, params.passphrase);
      }

      const band = frequencyToBand(params.frequencyMhz);
      const channel = band === '6 GHz' ? 45 : band === '5 GHz' ? 36 : 6;
      const nowIso = new Date().toISOString();

      const profile: SavedNetwork = {
        id,
        userId: user?.uid || 'local_device',
        ssid: params.ssid,
        bssid: params.bssid,
        securityType: params.securityType,
        frequencyMhz: params.frequencyMhz,
        band,
        channel,
        autoConnect: params.autoConnect,
        priority: params.priority,
        credentialKeyRef: keyRef,
        authorizationConfirmed: true,
        notes: params.notes,
        lastConnectedAt: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setSavedNetworks((prev) => [profile, ...prev]);

      // Also register in scanner catalog (initially out of range until toggled or detected)
      setScannedNetworks((prev) => {
        if (prev.some((n) => n.ssid === params.ssid)) return prev;
        return [
          ...prev,
          {
            id,
            ssid: params.ssid,
            bssid: params.bssid,
            vendor: 'Authorized Custom AP',
            rssiDbm: -56,
            frequencyMhz: params.frequencyMhz,
            band,
            channel,
            channelWidthMhz: band === '2.4 GHz' ? 20 : 80,
            wifiStandard: band === '6 GHz' ? 'Wi-Fi 6E' : 'Wi-Fi 6',
            securityType: params.securityType,
            cipherSuite: params.securityType,
            maxLinkSpeedMbps: band === '6 GHz' ? 2402 : band === '5 GHz' ? 1201 : 286,
            inRange: true,
            capabilities: [params.securityType, 'Authorized'],
            lastSeenAt: nowIso,
            signalHistory: [{ time: 'Now', rssiDbm: -56 }],
          },
        ];
      });

      if (user && prefs.cloudSyncEnabled) {
        await saveNetworkToCloud(user.uid, profile);
      }
      notify(`Saved authorized network ${params.ssid}`);
    },
    [user, prefs.cloudSyncEnabled, notify]
  );

  const handleToggleSavedAutoConnect = useCallback(
    async (networkId: string, enabled: boolean) => {
      setSavedNetworks((prev) =>
        prev.map((s) => (s.id === networkId ? { ...s, autoConnect: enabled } : s))
      );
      if (user && prefs.cloudSyncEnabled) {
        try {
          await updateSavedNetworkFields(user.uid, networkId, 'autoConnect', {
            autoConnect: enabled,
          });
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Update failed.');
        }
      }
    },
    [user, prefs.cloudSyncEnabled]
  );

  const handleUpdatePriority = useCallback(
    async (networkId: string, priority: number) => {
      const clamped = Math.max(
        BLUEPRINT_CONSTRAINTS.PRIORITY_MIN,
        Math.min(BLUEPRINT_CONSTRAINTS.PRIORITY_MAX, priority)
      );
      setSavedNetworks((prev) =>
        prev.map((s) => (s.id === networkId ? { ...s, priority: clamped } : s))
      );
      if (user && prefs.cloudSyncEnabled) {
        try {
          await updateSavedNetworkFields(user.uid, networkId, 'priority', {
            priority: clamped,
          });
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Priority sync failed.');
        }
      }
    },
    [user, prefs.cloudSyncEnabled]
  );

  const handleUpdateNotes = useCallback(
    async (networkId: string, notes: string) => {
      setSavedNetworks((prev) =>
        prev.map((s) => (s.id === networkId ? { ...s, notes } : s))
      );
      if (user && prefs.cloudSyncEnabled) {
        try {
          await updateSavedNetworkFields(user.uid, networkId, 'notes', { notes });
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Notes sync failed.');
        }
      }
    },
    [user, prefs.cloudSyncEnabled]
  );

  const handleForgetNetwork = useCallback(
    async (networkId: string) => {
      const target = savedNetworks.find((s) => s.id === networkId);
      if (!target) return;
      deleteVaultCredential(target.credentialKeyRef);
      setSavedNetworks((prev) => prev.filter((s) => s.id !== networkId));

      if (activeConnection?.ssid === target.ssid) {
        await handleDisconnect();
      }
      if (user && prefs.cloudSyncEnabled) {
        try {
          await deleteNetworkFromCloud(user.uid, networkId);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Delete sync failed.');
        }
      }
      notify(`Forgot ${target.ssid} and purged local credential`);
    },
    [
      savedNetworks,
      activeConnection,
      handleDisconnect,
      user,
      prefs.cloudSyncEnabled,
      notify,
    ]
  );

  const handleUpdatePrefs = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPrefs((prev) => {
        const next: UserPreferences = {
          ...prev,
          ...patch,
          userId: user?.uid || prev.userId,
        };
        if (user && next.cloudSyncEnabled) {
          if (prefsDebounceRef.current) {
            window.clearTimeout(prefsDebounceRef.current);
          }
          prefsDebounceRef.current = window.setTimeout(() => {
            void savePreferencesToCloud(user.uid, next).catch((err) => {
              setCloudError(
                err instanceof Error ? err.message : 'Failed to save preferences.'
              );
            });
          }, 900);
        }
        return next;
      });
    },
    [user]
  );

  const handleClearHistory = useCallback(async () => {
    setEvents([]);
    if (user && prefs.cloudSyncEnabled) {
      await clearConnectionEventsInCloud(user.uid);
    }
    notify('Connection history cleared');
  }, [user, prefs.cloudSyncEnabled, notify]);

  const handleSignIn = useCallback(async () => {
    setAuthLoading(true);
    setCloudError(null);
    try {
      const signedIn = await signInWithGoogle();
      notify(`Signed in as ${signedIn.displayName || signedIn.email}`);
    } catch (err) {
      setCloudError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.'
      );
    } finally {
      setAuthLoading(false);
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    notify('Signed out · Switched to local encrypted mode');
  }, [notify]);

  const handleSyncLocalToCloud = useCallback(async () => {
    if (!user) return;
    setCloudSyncStatus('syncing');
    setCloudError(null);
    try {
      await ensureUserRoot(user);
      for (const net of savedNetworks.slice(0, 20)) {
        await saveNetworkToCloud(user.uid, { ...net, userId: user.uid });
      }
      for (const evt of events.slice(0, 25)) {
        await logConnectionEventToCloud(user.uid, { ...evt, userId: user.uid });
      }
      await savePreferencesToCloud(user.uid, { ...prefs, userId: user.uid });
      setCloudSyncStatus('synced');
      notify('Local profiles, history, and automation rules synced to Firestore');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudError(err instanceof Error ? err.message : 'Cloud push failed.');
    }
  }, [user, savedNetworks, events, prefs, notify]);

  const inspectedNetwork = useMemo(
    () =>
      scannedNetworks.find((n) => n.id === selectedNetworkId) ||
      scannedNetworks[0] ||
      null,
    [scannedNetworks, selectedNetworkId]
  );

  const inspectedSavedProfile = useMemo(
    () =>
      inspectedNetwork
        ? savedNetworks.find((s) => s.ssid === inspectedNetwork.ssid)
        : undefined,
    [inspectedNetwork, savedNetworks]
  );

  const handleInspectNetwork = useCallback((networkId: string) => {
    setSelectedNetworkId(networkId);
    setActiveScreen('details');
  }, []);

  const navItems: {
    id: AppScreen;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'scanner', label: 'Nearby Scanner', shortLabel: 'Scan', icon: Radar },
    { id: 'details', label: 'Network Details', shortLabel: 'Details', icon: Activity },
    { id: 'saved', label: 'Saved Networks', shortLabel: 'Saved', icon: BookmarkCheck },
    { id: 'history', label: 'Connection History', shortLabel: 'History', icon: Clock },
    { id: 'automation', label: 'Automation', shortLabel: 'Auto', icon: Sliders },
    { id: 'settings', label: 'App Settings', shortLabel: 'Settings', icon: Settings },
  ];

  // Mobile thumb-zone bottom bar: strictly 5 evenly distributed destinations
  const mobileTabItems = navItems.filter((item) =>
    ['dashboard', 'scanner', 'saved', 'history', 'automation'].includes(item.id)
  );

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0D0D10] border-r border-white/8 z-30">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-white/8">
          <div className="w-8 h-8 rounded-xl bg-[#FACC15] flex items-center justify-center shrink-0">
            <Wifi className="w-4 h-4 text-[#09090B] stroke-[2.5]" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            WiFi Hunter
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveScreen(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FACC15] text-[#09090B] font-semibold'
                    : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/8">
          {user ? (
            <button
              type="button"
              onClick={() => setActiveScreen('settings')}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#111114] border border-white/8 hover:border-white/15 flex items-center gap-3 text-left transition-colors cursor-pointer"
            >
              <Cloud className="w-4 h-4 text-[#FACC15] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-white truncate">
                  {user.displayName || 'Cloud Synced'}
                </p>
                <p className="text-[11px] text-zinc-400 truncate">
                  Firestore {cloudSyncStatus}
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={handleSignIn}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#18181C] border border-white/10 hover:border-[#FACC15] text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 text-[#FACC15]" />
              {authLoading ? 'Signing in...' : 'Sign in to Sync Cloud'}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top App Bar (Clean single row, compact 52px on mobile, 64px on desktop) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 px-4 sm:px-6 lg:px-8 bg-[#09090B]/90 backdrop-blur-md border-b border-white/8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden w-7 h-7 rounded-lg bg-[#FACC15] flex items-center justify-center shrink-0">
              <Wifi className="w-4 h-4 text-[#09090B] stroke-[2.5]" />
            </div>
            <span className="font-display text-sm sm:text-base font-semibold text-white truncate">
              {SCREEN_TITLES[activeScreen]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveScreen('settings')}
              aria-label="Open App Settings"
              className={`lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                activeScreen === 'settings'
                  ? 'bg-[#FACC15] text-[#09090B]'
                  : 'text-zinc-300 hover:bg-white/5'
              }`}
            >
              <Settings className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleTriggerScan}
              disabled={isScanning}
              className="hidden lg:inline-flex min-h-[40px] px-4 py-2 rounded-xl bg-[#FACC15] text-[#09090B] text-xs font-semibold hover:bg-[#FDE047] transition-colors items-center gap-2 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Radar className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
              {isScanning ? 'Scanning...' : 'Scan Wi-Fi'}
            </button>
          </div>
        </header>

        {/* Main Screen Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {activeScreen === 'dashboard' && (
            <DashboardScreen
              activeConnection={activeConnection}
              sessionSeconds={sessionSeconds}
              scannedNetworks={scannedNetworks}
              savedNetworks={savedNetworks}
              events={events}
              prefs={prefs}
              automationDecision={automationDecision}
              isScanning={isScanning}
              onRunScan={handleTriggerScan}
              onDisconnect={handleDisconnect}
              onInspectNetwork={handleInspectNetwork}
              onNavigate={setActiveScreen}
              onToggleAutoConnect={(val) =>
                handleUpdatePrefs({ autoConnectEnabled: val })
              }
              onRunAutomationNow={handleRunAutomationNow}
            />
          )}

          {activeScreen === 'scanner' && (
            <ScannerScreen
              networks={scannedNetworks}
              savedNetworks={savedNetworks}
              activeConnection={activeConnection}
              isScanning={isScanning}
              scansRemainingInWindow={scansRemainingInWindow}
              lastScanAt={lastScanAt}
              onTriggerScan={handleTriggerScan}
              onSelectNetwork={handleInspectNetwork}
              onRequestConnect={(net) => setConnectTarget(net)}
              onToggleNetworkRange={handleToggleNetworkRange}
            />
          )}

          {activeScreen === 'details' && (
            <NetworkDetailsScreen
              network={inspectedNetwork}
              allNetworks={scannedNetworks}
              savedProfile={inspectedSavedProfile}
              activeConnection={activeConnection}
              onSelectNetwork={setSelectedNetworkId}
              onBack={() => setActiveScreen('scanner')}
              onConnect={(net) => setConnectTarget(net)}
              onDisconnect={handleDisconnect}
              onToggleAutoConnect={handleToggleSavedAutoConnect}
              onUpdatePriority={handleUpdatePriority}
              onUpdateNotes={handleUpdateNotes}
              onForgetNetwork={handleForgetNetwork}
            />
          )}

          {activeScreen === 'saved' && (
            <SavedNetworksScreen
              savedNetworks={savedNetworks}
              scannedNetworks={scannedNetworks}
              activeConnection={activeConnection}
              onOpenAddModal={() => setShowAddSavedModal(true)}
              onInspectNetwork={handleInspectNetwork}
              onConnectSaved={(saved) => {
                const target = scannedNetworks.find((n) => n.ssid === saved.ssid);
                if (target) setConnectTarget(target);
              }}
              onToggleAutoConnect={handleToggleSavedAutoConnect}
              onAdjustPriority={(id, delta) => {
                const item = savedNetworks.find((s) => s.id === id);
                if (item) {
                  void handleUpdatePriority(id, item.priority + delta);
                }
              }}
              onForgetNetwork={handleForgetNetwork}
            />
          )}

          {activeScreen === 'history' && (
            <HistoryScreen
              events={events}
              onClearHistory={handleClearHistory}
            />
          )}

          {activeScreen === 'automation' && (
            <AutomationScreen
              prefs={prefs}
              automationDecision={automationDecision}
              onUpdatePrefs={handleUpdatePrefs}
              onRunAutomationNow={handleRunAutomationNow}
            />
          )}

          {activeScreen === 'settings' && (
            <SettingsScreen
              user={user}
              authLoading={authLoading}
              cloudSyncStatus={cloudSyncStatus}
              cloudError={cloudError}
              prefs={prefs}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onSyncLocalToCloud={handleSyncLocalToCloud}
              onUpdatePrefs={handleUpdatePrefs}
              onVaultWiped={() =>
                notify('Local AES-256-GCM credential vault keys purged')
              }
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (60px height; combined mobile sticky = 112px <= 15%) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#0D0D10]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center px-1"
      >
        {mobileTabItems.map((item) => {
          const Icon = item.icon;
          const active =
            activeScreen === item.id ||
            (item.id === 'scanner' && activeScreen === 'details');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveScreen(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                active ? 'text-[#FACC15]' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight leading-none">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {connectTarget && (
        <ConnectModal
          network={connectTarget}
          existingSaved={savedNetworks.find((s) => s.ssid === connectTarget.ssid)}
          hasVaultSecret={Boolean(
            savedNetworks.find((s) => s.ssid === connectTarget.ssid) &&
              getVaultEntryMeta(
                savedNetworks.find((s) => s.ssid === connectTarget.ssid)!
                  .credentialKeyRef
              )
          )}
          onClose={() => setConnectTarget(null)}
          onConfirmConnect={handleConfirmConnect}
        />
      )}

      {showAddSavedModal && (
        <AddSavedNetworkModal
          onClose={() => setShowAddSavedModal(false)}
          onAdd={handleAddSavedNetwork}
        />
      )}

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-50 max-w-sm bg-[#18181C] border border-[#FACC15]/40 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3"
        >
          <span className="text-xs font-medium leading-snug">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
            className="text-zinc-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
