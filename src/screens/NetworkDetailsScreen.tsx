import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  KeyRound,
  Power,
  ShieldCheck,
  Trash2,
  Wifi,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ActiveConnection,
  SavedNetwork,
  ScannedNetwork,
} from '../types/wifi';
import { BLUEPRINT_CONSTRAINTS } from '../types/wifi';
import {
  estimateLinkSpeedMbps,
  formatRelativeTime,
  rssiToLabel,
} from '../services/wifiEngine';
import { getVaultEntryMeta } from '../services/secureVault';
import { SignalRing, ToggleSwitch } from '../components/SignalMeter';

interface NetworkDetailsScreenProps {
  network: ScannedNetwork | null;
  allNetworks: ScannedNetwork[];
  savedProfile: SavedNetwork | undefined;
  activeConnection: ActiveConnection | null;
  onSelectNetwork: (networkId: string) => void;
  onBack: () => void;
  onConnect: (network: ScannedNetwork) => void;
  onDisconnect: () => void;
  onToggleAutoConnect: (networkId: string, enabled: boolean) => void;
  onUpdatePriority: (networkId: string, priority: number) => void;
  onUpdateNotes: (networkId: string, notes: string) => void;
  onForgetNetwork: (networkId: string) => void;
}

export function NetworkDetailsScreen({
  network,
  allNetworks,
  savedProfile,
  activeConnection,
  onSelectNetwork,
  onBack,
  onConnect,
  onDisconnect,
  onToggleAutoConnect,
  onUpdatePriority,
  onUpdateNotes,
  onForgetNetwork,
}: NetworkDetailsScreenProps) {
  const [notesDraft, setNotesDraft] = useState(savedProfile?.notes ?? '');
  const [notesSavedNotice, setNotesSavedNotice] = useState(false);

  useEffect(() => {
    setNotesDraft(savedProfile?.notes ?? '');
    setNotesSavedNotice(false);
  }, [savedProfile?.id, savedProfile?.notes]);

  if (!network) {
    return (
      <div className="bg-[#111114] border border-white/10 rounded-2xl p-10 text-center space-y-3">
        <Wifi className="w-8 h-8 text-zinc-600 mx-auto" />
        <h1 className="text-lg font-semibold text-white">No Network Selected</h1>
        <p className="text-sm text-zinc-400">
          Pick any access point from the Nearby Scanner or Saved Networks to inspect full RF metrics.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] cursor-pointer"
        >
          Go to Scanner
        </button>
      </div>
    );
  }

  const isConnected = activeConnection?.ssid === network.ssid;
  const vaultMeta = savedProfile
    ? getVaultEntryMeta(savedProfile.credentialKeyRef)
    : null;
  const estSpeed = estimateLinkSpeedMbps(network.rssiDbm, network.maxLinkSpeedMbps);

  const handleSaveNotes = () => {
    if (!savedProfile) return;
    onUpdateNotes(savedProfile.id, notesDraft.trim().slice(0, BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN));
    setNotesSavedNotice(true);
    setTimeout(() => setNotesSavedNotice(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Context Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to scanner"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#111114] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white hover:bg-[#18181C] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-white truncate">
              {network.ssid}
            </h1>
            <p className="text-xs text-zinc-400 font-mono tabular-nums truncate">
              {network.bssid} · {network.vendor}
            </p>
          </div>
        </div>

        <select
          aria-label="Switch inspected network"
          value={network.id}
          onChange={(e) => onSelectNetwork(e.target.value)}
          className="h-11 px-3.5 rounded-xl bg-[#111114] border border-white/10 text-xs font-medium text-zinc-200 focus:border-[#FACC15] focus:outline-none cursor-pointer"
        >
          {allNetworks.map((n) => (
            <option key={n.id} value={n.id}>
              {n.ssid} ({n.band})
            </option>
          ))}
        </select>
      </div>

      {/* Signal Hero & Live RSSI Sparkline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-[#111114] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-zinc-400">Connection State</p>
              <p className="text-lg font-semibold text-white">
                {isConnected ? 'Connected' : network.inRange ? 'Available in Range' : 'Out of Range'}
              </p>
              <p className="text-xs text-[#FACC15] font-medium">
                {network.inRange ? `${rssiToLabel(network.rssiDbm)} Signal` : 'Last seen ' + formatRelativeTime(network.lastSeenAt)}
              </p>
            </div>
            <SignalRing rssiDbm={network.rssiDbm} size={104} />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-white/10">
            {isConnected ? (
              <button
                type="button"
                onClick={onDisconnect}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#18181C] border border-white/10 text-sm font-semibold text-white hover:bg-zinc-800 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Power className="w-4 h-4 text-[#FACC15]" />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                disabled={!network.inRange}
                onClick={() => onConnect(network)}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] disabled:opacity-40 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wifi className="w-4 h-4" />
                {savedProfile ? 'Connect with Vault' : 'Authorize & Connect'}
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#111114] border border-white/10 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Live RSSI Telemetry (dBm)
              </h2>
              <p className="text-xs text-zinc-400">
                Real-time signal attenuation over recent scan cycles
              </p>
            </div>
            <span className="font-mono tabular-nums text-sm font-semibold text-[#FACC15]">
              {network.rssiDbm} dBm
            </span>
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={network.signalHistory}
                margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="rssiFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FACC15" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#FACC15" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="time"
                  stroke="#71717A"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[-95, -30]}
                  stroke="#71717A"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#18181C',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F4F4F5',
                  }}
                  formatter={(val) => [`${val} dBm`, 'RSSI']}
                />
                <Area
                  type="monotone"
                  dataKey="rssiDbm"
                  stroke="#FACC15"
                  strokeWidth={2}
                  fill="url(#rssiFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Technical RF Specifications & Authorized Profile Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">
            RF & Protocol Specifications
          </h2>
          <dl className="divide-y divide-white/8 text-sm">
            {[
              ['SSID', network.ssid],
              ['BSSID (MAC)', network.bssid],
              ['Security Suite', `${network.securityType} (${network.cipherSuite})`],
              ['Wi-Fi Standard', network.wifiStandard],
              ['Frequency & Band', `${network.frequencyMhz} MHz · ${network.band}`],
              ['Channel & Width', `Channel ${network.channel} · ${network.channelWidthMhz} MHz`],
              ['Estimated Link Rate', `${estSpeed} Mbps (Max ${network.maxLinkSpeedMbps} Mbps)`],
              ['Capabilities', network.capabilities.join(' · ')],
            ].map(([label, value]) => (
              <div
                key={label}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <dt className="text-xs text-zinc-400">{label}</dt>
                <dd className="font-mono tabular-nums text-xs sm:text-sm text-zinc-100 sm:text-right break-all">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-6 bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              Authorized Profile & Credential Vault
            </h2>
            {savedProfile && (
              <ShieldCheck className="w-5 h-5 text-[#FACC15]" />
            )}
          </div>

          {savedProfile ? (
            <div className="space-y-5">
              <div className="py-3 border-y border-white/10 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Vault Key Reference</span>
                  <span className="font-mono text-zinc-200">
                    {savedProfile.credentialKeyRef}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Local Encryption</span>
                  <span className="font-mono text-[#FACC15]">
                    {vaultMeta ? vaultMeta.algorithm : 'AES-256-GCM Ready'}
                  </span>
                </div>
                {vaultMeta && (
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Credential Fingerprint</span>
                    <span className="font-mono text-zinc-300">
                      {vaultMeta.fingerprint}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Last Connected</span>
                  <span className="font-mono tabular-nums text-zinc-300">
                    {formatRelativeTime(savedProfile.lastConnectedAt)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">
                    Smart Auto-Connect
                  </p>
                  <p className="text-xs text-zinc-400">
                    Automatically join when detected above signal floor
                  </p>
                </div>
                <ToggleSwitch
                  checked={savedProfile.autoConnect}
                  onChange={(val) => onToggleAutoConnect(savedProfile.id, val)}
                  label="Toggle auto-connect for this network"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300 font-medium">
                    Android Suggestion Priority
                  </span>
                  <span className="font-mono tabular-nums text-[#FACC15] font-semibold">
                    {savedProfile.priority} / 100
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={savedProfile.priority}
                  onChange={(e) =>
                    onUpdatePriority(savedProfile.id, Number(e.target.value))
                  }
                  className="w-full accent-[#FACC15] cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="detail-notes"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Profile Notes
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="detail-notes"
                    type="text"
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    maxLength={BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN}
                    placeholder="Add location or access point notes..."
                    className="flex-1 h-11 px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    className="min-h-[44px] px-4 rounded-xl bg-[#18181C] border border-white/10 text-xs font-semibold text-white hover:border-[#FACC15] cursor-pointer whitespace-nowrap"
                  >
                    {notesSavedNotice ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => onConnect(network)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#18181C] border border-white/10 text-xs font-medium text-zinc-200 hover:text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-[#FACC15]" />
                  Rotate Credentials
                </button>
                <button
                  type="button"
                  onClick={() => onForgetNetwork(savedProfile.id)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Forget Network
                </button>
              </div>
            </div>
          ) : (
            <div className="py-8 space-y-4">
              <p className="text-sm text-zinc-400 leading-relaxed">
                This network is not yet in your authorized profile list. WiFi Hunter never connects or bypasses authentication without your explicit authorization and valid credentials.
              </p>
              <button
                type="button"
                disabled={!network.inRange}
                onClick={() => onConnect(network)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] disabled:opacity-40 cursor-pointer"
              >
                Authorize & Save Network
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
