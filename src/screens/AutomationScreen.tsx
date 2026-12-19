import React from 'react';
import { Play, ShieldAlert, Sliders, Zap } from 'lucide-react';
import type { UserPreferences } from '../types/wifi';
import { BLUEPRINT_CONSTRAINTS } from '../types/wifi';
import type { AutomationDecision } from '../services/wifiEngine';
import { ToggleSwitch } from '../components/SignalMeter';

interface AutomationScreenProps {
  prefs: UserPreferences;
  automationDecision: AutomationDecision;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onRunAutomationNow: () => void;
}

export function AutomationScreen({
  prefs,
  automationDecision,
  onUpdatePrefs,
  onRunAutomationNow,
}: AutomationScreenProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Smart Automation Settings
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            User-controlled Android WifiNetworkSuggestion & WorkManager automation rules
          </p>
        </div>

        <button
          type="button"
          onClick={onRunAutomationNow}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Play className="w-4 h-4" />
          Evaluate Rules Now
        </button>
      </div>

      {/* Live Dry-Run Evaluation Banner */}
      <div className="bg-[#111114] border border-white/10 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <Zap className="w-5 h-5 text-[#FACC15] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white">
              Live Automation Engine Decision Preview
            </h2>
            <p className="text-xs text-zinc-300 leading-relaxed">
              {automationDecision.reason}
            </p>
          </div>
        </div>
        <div className="font-mono tabular-nums text-xs text-zinc-400 shrink-0">
          {automationDecision.candidate
            ? `Target: ${automationDecision.candidate.ssid} (${automationDecision.candidate.rssiDbm} dBm)`
            : 'No switch queued'}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Core Automation Toggles */}
        <div className="lg:col-span-7 bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-white/10">
            <Sliders className="w-4 h-4 text-[#FACC15]" />
            <h2 className="text-base font-semibold text-white">
              Monitoring & Auto-Connect Rules
            </h2>
          </div>

          <div className="divide-y divide-white/8">
            <div className="py-4 first:pt-0 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Nearby Availability Monitoring
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Periodically inspect Android WifiManager scan results when permitted by the OS
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.autoMonitorEnabled}
                onChange={(val) => onUpdatePrefs({ autoMonitorEnabled: val })}
                label="Toggle nearby availability monitoring"
              />
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Auto-Connect to Authorized Networks
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Connect automatically via Android API 29+ WifiNetworkSuggestion when a saved network is recognized
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.autoConnectEnabled}
                onChange={(val) => onUpdatePrefs({ autoConnectEnabled: val })}
                label="Toggle auto-connect to authorized networks"
              />
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Prefer 5 GHz / 6 GHz Bands
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Apply a priority boost to higher-throughput 5 GHz and 6 GHz access points
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.prefer5Ghz}
                onChange={(val) => onUpdatePrefs({ prefer5Ghz: val })}
                label="Prefer 5 GHz and 6 GHz bands"
              />
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Block Auto-Connect on Open Networks
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Never automatically associate with unencrypted Open Wi-Fi hotspots
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.avoidOpenNetworks}
                onChange={(val) => onUpdatePrefs({ avoidOpenNetworks: val })}
                label="Block auto-connect on open networks"
              />
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Log Availability Detection Events
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Record when saved networks enter range in Connection History
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.logAvailabilityEvents}
                onChange={(val) => onUpdatePrefs({ logAvailabilityEvents: val })}
                label="Log availability detection events"
              />
            </div>

            <div className="py-4 last:pb-0 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Respect Android Battery Saver & Doze
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Defer non-essential background scans when Battery Saver is active
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.batterySaverRespect}
                onChange={(val) => onUpdatePrefs({ batterySaverRespect: val })}
                label="Respect Android Battery Saver"
              />
            </div>
          </div>
        </div>

        {/* RF Thresholds & Scan Cadence */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-6">
            <h2 className="text-base font-semibold text-white pb-4 border-b border-white/10">
              RF Thresholds & Scan Cadence
            </h2>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-white">
                  Minimum Signal Floor
                </span>
                <span className="font-mono tabular-nums text-sm font-semibold text-[#FACC15]">
                  {prefs.minSignalThresholdDbm} dBm
                </span>
              </div>
              <input
                type="range"
                min={BLUEPRINT_CONSTRAINTS.MIN_SIGNAL_THRESHOLD_MIN}
                max={BLUEPRINT_CONSTRAINTS.MIN_SIGNAL_THRESHOLD_MAX}
                value={prefs.minSignalThresholdDbm}
                onChange={(e) =>
                  onUpdatePrefs({ minSignalThresholdDbm: Number(e.target.value) })
                }
                className="w-full accent-[#FACC15] cursor-pointer"
              />
              <div className="flex justify-between font-mono text-[11px] text-zinc-500">
                <span>-95 dBm (Far)</span>
                <span>-70 dBm (Balanced)</span>
                <span>-40 dBm (Near)</span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Networks weaker than {prefs.minSignalThresholdDbm} dBm are ignored by Smart Auto-Connect to prevent unstable handoffs.
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-white/10">
              <span className="text-sm font-medium text-white block">
                Foreground Scan Interval
              </span>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 60, 120].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdatePrefs({ scanIntervalSec: sec })}
                    className={`min-h-[44px] rounded-xl font-mono tabular-nums text-xs font-semibold transition-colors cursor-pointer ${
                      prefs.scanIntervalSec === sec
                        ? 'bg-[#FACC15] text-[#09090B]'
                        : 'bg-[#18181C] border border-white/10 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Android 9+ throttles foreground apps to 4 scans every 2 minutes (30s average). Choosing 30s or 60s aligns smoothly with Android OS limits.
              </p>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-white/10">
              <div>
                <p className="text-sm font-medium text-white">
                  Notify on Auto-Connect
                </p>
                <p className="text-xs text-zinc-400">
                  Show transparent notification when switching networks
                </p>
              </div>
              <ToggleSwitch
                checked={prefs.notifyOnAutoConnect}
                onChange={(val) => onUpdatePrefs({ notifyOnAutoConnect: val })}
                label="Notify on auto-connect"
              />
            </div>
          </div>

          <div className="bg-[#111114] border border-white/10 rounded-2xl p-6 space-y-2.5">
            <div className="flex items-center gap-2 text-[#FACC15]">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-semibold text-white">
                Android OS Compliance Policy
              </h3>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              On Android 10 (API 29) and newer, WiFi Hunter delegates automatic connections strictly through <span className="font-mono text-zinc-200">WifiManager.addNetworkSuggestions()</span> and <span className="font-mono text-zinc-200">ConnectivityManager.requestNetwork()</span>. Authentication is never bypassed, and background activity remains transparent to the user.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
