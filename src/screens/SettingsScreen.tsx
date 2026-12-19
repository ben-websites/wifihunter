import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  CloudOff,
  Code2,
  Copy,
  Download,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { UserPreferences } from '../types/wifi';
import {
  listVaultKeysCount,
  runVaultSelfTest,
  wipeLocalVault,
} from '../services/secureVault';
import { ANDROID_NATIVE_SOURCE_FILES } from '../data/androidNativeCode';
import { ToggleSwitch } from '../components/SignalMeter';

interface SettingsScreenProps {
  user: User | null;
  authLoading: boolean;
  cloudSyncStatus: 'synced' | 'local' | 'syncing' | 'error';
  cloudError: string | null;
  prefs: UserPreferences;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncLocalToCloud: () => Promise<void>;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onVaultWiped: () => void;
}

export function SettingsScreen({
  user,
  authLoading,
  cloudSyncStatus,
  cloudError,
  prefs,
  onSignIn,
  onSignOut,
  onSyncLocalToCloud,
  onUpdatePrefs,
  onVaultWiped,
}: SettingsScreenProps) {
  const [selectedFileId, setSelectedFileId] = useState(
    ANDROID_NATIVE_SOURCE_FILES[0].id
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [vaultTestResult, setVaultTestResult] = useState<string | null>(null);
  const [vaultKeysCount, setVaultKeysCount] = useState(() => listVaultKeysCount());
  const [confirmWipe, setConfirmWipe] = useState(false);

  const selectedFile =
    ANDROID_NATIVE_SOURCE_FILES.find((f) => f.id === selectedFileId) ||
    ANDROID_NATIVE_SOURCE_FILES[0];

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(selectedFile.content);
    setCopiedId(selectedFile.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadFile = () => {
    const blob = new Blob([selectedFile.content], {
      type: 'text/plain;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedFile.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAllBundle = () => {
    const bundle = {
      project: 'WiFi Hunter — React Native CLI + Kotlin Native Android',
      exportedAt: new Date().toISOString(),
      files: ANDROID_NATIVE_SOURCE_FILES.map((f) => ({
        path: f.path,
        language: f.language,
        content: f.content,
      })),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wifi-hunter-android-kotlin-bundle.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleVaultSelfTest = async () => {
    setVaultTestResult('Running AES-256-GCM verification...');
    const res = await runVaultSelfTest();
    setVaultTestResult(
      res.passed
        ? `Verified (${res.algorithm} · ${res.latencyMs}ms)`
        : 'Verification failed in current browser context.'
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">
          App Settings & Android Native Core
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          Firebase cloud sync, Android runtime permissions, AES-256 local vault, and Kotlin native module exports
        </p>
      </div>

      {/* Firebase Cloud Account & Sync */}
      <section className="bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            {user ? (
              <Cloud className="w-5 h-5 text-[#FACC15] shrink-0" />
            ) : (
              <CloudOff className="w-5 h-5 text-zinc-500 shrink-0" />
            )}
            <div>
              <h2 className="text-base font-semibold text-white">
                Firebase Cloud Storage & Authentication
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {user
                  ? `Signed in as ${user.displayName || user.email} · Firestore status: ${cloudSyncStatus}`
                  : 'Sign in with Google to sync saved profiles, connection history, and automation rules across Android devices.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={onSyncLocalToCloud}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#18181C] border border-white/10 text-xs font-semibold text-white hover:border-[#FACC15] cursor-pointer whitespace-nowrap"
                >
                  Push Local to Cloud
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Connecting...' : 'Sign in with Google'}
              </button>
            )}
          </div>
        </div>

        {cloudError && (
          <p role="alert" className="text-xs text-red-400">
            {cloudError}
          </p>
        )}

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-white">
              Automatic Cloud Firestore Sync
            </p>
            <p className="text-xs text-zinc-400">
              Sync network metadata & history only. Plaintext Wi-Fi passwords are excluded by design and blocked by Firestore security rules.
            </p>
          </div>
          <ToggleSwitch
            checked={prefs.cloudSyncEnabled}
            onChange={(val) => onUpdatePrefs({ cloudSyncEnabled: val })}
            label="Toggle automatic cloud Firestore sync"
          />
        </div>
      </section>

      {/* Android Permissions & Credential Vault Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 pb-4 border-b border-white/10">
            <Smartphone className="w-4 h-4 text-[#FACC15]" />
            <h2 className="text-base font-semibold text-white">
              Android Permissions & Transparency
            </h2>
          </div>

          <div className="divide-y divide-white/8">
            <div className="py-3.5 first:pt-0 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white font-mono">
                  NEARBY_WIFI_DEVICES
                </p>
                <p className="text-xs text-zinc-400">
                  Android 13+ scoped Wi-Fi discovery (neverForLocation)
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.nearbyDevicesPermissionGranted}
                onChange={(val) =>
                  onUpdatePrefs({ nearbyDevicesPermissionGranted: val })
                }
                label="Toggle NEARBY_WIFI_DEVICES permission"
              />
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white font-mono">
                  ACCESS_FINE_LOCATION
                </p>
                <p className="text-xs text-zinc-400">
                  Required by Android 10–12 WifiManager.getScanResults()
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.locationPermissionGranted}
                onChange={(val) =>
                  onUpdatePrefs({ locationPermissionGranted: val })
                }
                label="Toggle ACCESS_FINE_LOCATION permission"
              />
            </div>

            <div className="py-3.5 last:pb-0 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Transparent Foreground Notification
                </p>
                <p className="text-xs text-zinc-400">
                  Keep background monitoring visible to the user at all times
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.backgroundMonitoringTransparent}
                onChange={(val) =>
                  onUpdatePrefs({ backgroundMonitoringTransparent: val })
                }
                label="Toggle transparent foreground notification"
              />
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-[#111114] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pb-4 border-b border-white/10">
              <KeyRound className="w-4 h-4 text-[#FACC15]" />
              <h2 className="text-base font-semibold text-white">
                Local Credential Vault (AES-256-GCM)
              </h2>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Encrypted Local Keys</span>
                <span className="font-mono tabular-nums text-white font-semibold">
                  {vaultKeysCount} stored
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Android Target Backing</span>
                <span className="font-mono text-zinc-200">
                  Android Keystore · EncryptedSharedPreferences
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Web Preview Backing</span>
                <span className="font-mono text-zinc-200">
                  Web Crypto PBKDF2 + AES-256-GCM
                </span>
              </div>
            </div>

            {vaultTestResult && (
              <p className="text-xs font-mono text-[#FACC15] pt-1">
                {vaultTestResult}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={handleVaultSelfTest}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#18181C] border border-white/10 text-xs font-semibold text-white hover:border-[#FACC15] inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#FACC15]" />
              Verify Encryption
            </button>

            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Wipe Local Keys
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    wipeLocalVault();
                    setVaultKeysCount(0);
                    setConfirmWipe(false);
                    onVaultWiped();
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#18181C] text-xs text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* React Native CLI + Kotlin Native Android Codebase Explorer */}
      <section className="bg-[#111114] border border-white/10 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Code2 className="w-5 h-5 text-[#FACC15] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-white">
                React Native CLI & Kotlin Android Native Modules
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Production-ready Kotlin WifiManager, WorkManager, Keystore, and React Navigation source files for Android builds
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadAllBundle}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FACC15] text-[#09090B] text-xs font-semibold hover:bg-[#FDE047] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export Full Android Bundle
          </button>
        </div>

        {/* File Tabs */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#0D0D10] flex items-center gap-1.5 overflow-x-auto">
          {ANDROID_NATIVE_SOURCE_FILES.map((file) => (
            <button
              key={file.id}
              type="button"
              onClick={() => setSelectedFileId(file.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg font-mono text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedFile.id === file.id
                  ? 'bg-[#FACC15] text-[#09090B] font-semibold'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {file.filename}
            </button>
          ))}
        </div>

        {/* Selected File Header & Source Code */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs text-[#FACC15] truncate">
                {selectedFile.path}
              </p>
              <p className="text-xs text-zinc-400 mt-1">{selectedFile.summary}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyCode}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#18181C] border border-white/10 text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedId === selectedFile.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#FACC15]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#18181C] border border-white/10 text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          <pre className="p-4 rounded-xl bg-[#09090B] border border-white/10 overflow-x-auto max-h-[420px] font-mono text-xs text-zinc-200 leading-relaxed">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </section>
    </div>
  );
}
