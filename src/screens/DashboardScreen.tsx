import React from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Clock,
  Power,
  Radar,
  ShieldCheck,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import type {
  ActiveConnection,
  AppScreen,
  ConnectionEvent,
  SavedNetwork,
  ScannedNetwork,
  UserPreferences,
} from '../types/wifi';
import {
  formatDuration,
  formatRelativeTime,
  rssiToLabel,
  type AutomationDecision,
} from '../services/wifiEngine';
import { SignalBars, SignalRing, ToggleSwitch } from '../components/SignalMeter';

interface DashboardScreenProps {
  activeConnection: ActiveConnection | null;
  sessionSeconds: number;
  scannedNetworks: ScannedNetwork[];
  savedNetworks: SavedNetwork[];
  events: ConnectionEvent[];
  prefs: UserPreferences;
  automationDecision: AutomationDecision;
  isScanning: boolean;
  onRunScan: () => void;
  onDisconnect: () => void;
  onInspectNetwork: (networkId: string) => void;
  onNavigate: (screen: AppScreen) => void;
  onToggleAutoConnect: (enabled: boolean) => void;
  onRunAutomationNow: () => void;
}

export function DashboardScreen({
  activeConnection,
  sessionSeconds,
  scannedNetworks,
  savedNetworks,
  events,
  prefs,
  automationDecision,
  isScanning,
  onRunScan,
  onDisconnect,
  onInspectNetwork,
  onNavigate,
  onToggleAutoConnect,
  onRunAutomationNow,
}: DashboardScreenProps) {
  const inRangeNetworks = scannedNetworks.filter((n) => n.inRange);
  const autoConnectCount = events.filter((e) => e.eventType === 'AUTO_CONNECTED').length;
  const recognizedInRange = inRangeNetworks.filter((n) =>
    savedNetworks.some((s) => s.ssid === n.ssid)
  );

  return (
    <div className="space-y-8">
      {/* Hero Active Connection Panel */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-[#111114] border border-white/10 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          {activeConnection ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#FACC15] font-medium">
                    <Wifi className="w-4 h-4 shrink-0" />
                    <span>Connected via Authorized Profile</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
                    {activeConnection.ssid}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 font-mono tabular-nums">
                    <span>{activeConnection.band}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeConnection.frequencyMhz} MHz</span>
                    <span aria-hidden="true">·</span>
                    <span>Ch {activeConnection.channel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeConnection.securityType}</span>
                  </div>
                </div>

                <SignalRing rssiDbm={activeConnection.rssiDbm} size={108} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-white/10">
                <div>
                  <p className="text-xs text-zinc-500">Link Speed</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-white mt-0.5">
                    {activeConnection.linkSpeedMbps} Mbps
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">IPv4 Address</p>
                  <p className="font-mono tabular-nums text-sm font-medium text-zinc-200 mt-1">
                    {activeConnection.ipAddress}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Session Time</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-white mt-0.5">
                    {formatDuration(sessionSeconds)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-500">Signal State</p>
                  <p className="text-sm font-medium text-[#FACC15] mt-1">
                    {rssiToLabel(activeConnection.rssiDbm)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onInspectNetwork(activeConnection.networkId)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  Inspect Network
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#18181C] border border-white/10 text-zinc-200 text-sm font-medium hover:bg-zinc-800 transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Power className="w-4 h-4 text-zinc-400" />
                  Disconnect
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col justify-between h-full gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-zinc-400 font-medium">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span>Not Connected</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Ready to Discover Authorized Wi-Fi
                </h1>
                <p className="text-sm text-zinc-400 max-w-xl leading-relaxed">
                  Scan nearby 2.4 GHz, 5 GHz, and 6 GHz access points or run Smart Auto-Connect to join your highest-priority saved network.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('scanner')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Radar className="w-4 h-4" />
                  Open Nearby Scanner
                </button>
                <button
                  type="button"
                  onClick={onRunAutomationNow}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#18181C] border border-white/10 text-zinc-200 text-sm font-medium hover:bg-zinc-800 transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-4 h-4 text-[#FACC15]" />
                  Run Auto-Connect Check
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Smart Automation Control Card */}
        <div className="lg:col-span-4 bg-[#111114] border border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Smart Automation
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Android WifiNetworkSuggestion Engine
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.autoConnectEnabled}
                onChange={onToggleAutoConnect}
                label="Toggle Smart Auto-Connect"
              />
            </div>

            <div className="py-4 border-y border-white/10 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Monitoring State</span>
                <span className="font-medium text-white">
                  {prefs.autoMonitorEnabled ? 'Active' : 'Paused'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Signal Floor</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {prefs.minSignalThresholdDbm} dBm
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Recognized Nearby</span>
                <span className="font-mono tabular-nums text-[#FACC15] font-medium">
                  {recognizedInRange.length} saved
                </span>
              </div>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              {automationDecision.reason}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onRunScan}
              disabled={isScanning}
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#18181C] border border-white/10 text-sm font-medium text-white hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {isScanning ? 'Scanning...' : 'Scan Now'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('automation')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium text-[#FACC15] hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
            >
              Rules
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Metric Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('scanner')}
          className="text-left bg-[#111114] border border-white/10 hover:border-white/20 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium">Nearby Networks</span>
            <Radar className="w-4 h-4 text-[#FACC15]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-white mt-3">
            {inRangeNetworks.length}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            2.4 · 5 · 6 GHz spectrum
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('saved')}
          className="text-left bg-[#111114] border border-white/10 hover:border-white/20 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium">Authorized Saved</span>
            <BookmarkCheck className="w-4 h-4 text-[#FACC15]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-white mt-3">
            {savedNetworks.length}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            {savedNetworks.filter((s) => s.autoConnect).length} auto-connect enabled
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="text-left bg-[#111114] border border-white/10 hover:border-white/20 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium">Auto-Connects</span>
            <Zap className="w-4 h-4 text-[#FACC15]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-white mt-3">
            {autoConnectCount}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            {events.length} total logged events
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="text-left bg-[#111114] border border-white/10 hover:border-white/20 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs font-medium">Credential Vault</span>
            <ShieldCheck className="w-4 h-4 text-[#FACC15]" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-white mt-3">
            AES-256
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            On-device GCM encryption
          </p>
        </button>
      </section>

      {/* Bottom Split: Strongest Recognized Networks + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#111114] border border-white/10 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <h2 className="text-base font-semibold text-white">
              Strongest Nearby Networks
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="text-xs font-medium text-[#FACC15] hover:text-[#FDE047] cursor-pointer whitespace-nowrap"
            >
              View all
            </button>
          </div>

          <div className="divide-y divide-white/5 mt-2">
            {[...inRangeNetworks]
              .sort((a, b) => b.rssiDbm - a.rssiDbm)
              .slice(0, 4)
              .map((net) => {
                const isSaved = savedNetworks.some((s) => s.ssid === net.ssid);
                const isCurrent = activeConnection?.ssid === net.ssid;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => onInspectNetwork(net.id)}
                    className="w-full min-h-[60px] py-3 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <SignalBars rssiDbm={net.rssiDbm} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {net.ssid}
                        </p>
                        <p className="text-xs text-zinc-400 font-mono tabular-nums truncate">
                          {net.band} · {net.securityType}
                          {isCurrent ? ' · Connected' : isSaved ? ' · Saved' : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-zinc-300 shrink-0">
                      {net.rssiDbm} dBm
                    </span>
                  </button>
                );
              })}
          </div>
        </div>

        <div className="lg:col-span-6 bg-[#111114] border border-white/10 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <h2 className="text-base font-semibold text-white">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-[#FACC15] hover:text-[#FDE047] cursor-pointer whitespace-nowrap"
            >
              Full history
            </button>
          </div>

          {events.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Clock className="w-6 h-6 text-zinc-600 mx-auto" />
              <p className="text-sm text-zinc-400">No connection events recorded yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5 mt-2">
              {events.slice(0, 4).map((evt) => (
                <div
                  key={evt.id}
                  className="min-h-[60px] py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      {evt.ssid}
                    </p>
                    <p className="text-xs text-zinc-400 truncate">
                      {evt.eventType.replace('_', ' ')} · {evt.trigger.replace('_', ' ')} ·{' '}
                      <span className="font-mono tabular-nums">{evt.rssiDbm} dBm</span>
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-zinc-500 shrink-0">
                    {formatRelativeTime(evt.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
