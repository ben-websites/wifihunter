import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Lock,
  LockOpen,
  Radar,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ActiveConnection,
  SavedNetwork,
  ScannedNetwork,
  WifiBand,
} from '../types/wifi';
import { rssiToQualityPercent } from '../services/wifiEngine';
import { SignalBars } from '../components/SignalMeter';

interface ScannerScreenProps {
  networks: ScannedNetwork[];
  savedNetworks: SavedNetwork[];
  activeConnection: ActiveConnection | null;
  isScanning: boolean;
  scansRemainingInWindow: number;
  lastScanAt: string;
  onTriggerScan: () => void;
  onSelectNetwork: (networkId: string) => void;
  onRequestConnect: (network: ScannedNetwork) => void;
  onToggleNetworkRange: (networkId: string) => void;
}

type BandFilter = 'ALL' | WifiBand;
type SortKey = 'signal' | 'ssid' | 'frequency';

export function ScannerScreen({
  networks,
  savedNetworks,
  activeConnection,
  isScanning,
  scansRemainingInWindow,
  lastScanAt,
  onTriggerScan,
  onSelectNetwork,
  onRequestConnect,
  onToggleNetworkRange,
}: ScannerScreenProps) {
  const [search, setSearch] = useState('');
  const [bandFilter, setBandFilter] = useState<BandFilter>('ALL');
  const [savedOnly, setSavedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('signal');
  const [showSimulatorDrawer, setShowSimulatorDrawer] = useState(false);

  const inRangeNetworks = useMemo(
    () => networks.filter((n) => n.inRange),
    [networks]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inRangeNetworks
      .filter((net) => {
        if (bandFilter !== 'ALL' && net.band !== bandFilter) return false;
        if (savedOnly && !savedNetworks.some((s) => s.ssid === net.ssid)) {
          return false;
        }
        if (
          q &&
          !net.ssid.toLowerCase().includes(q) &&
          !net.bssid.toLowerCase().includes(q) &&
          !net.vendor.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'signal') return b.rssiDbm - a.rssiDbm;
        if (sortBy === 'frequency') return b.frequencyMhz - a.frequencyMhz;
        return a.ssid.localeCompare(b.ssid);
      });
  }, [inRangeNetworks, bandFilter, savedOnly, search, sortBy, savedNetworks]);

  const chartData = useMemo(
    () =>
      filtered.slice(0, 7).map((n) => ({
        name: n.ssid.length > 14 ? `${n.ssid.slice(0, 12)}…` : n.ssid,
        fullSsid: n.ssid,
        quality: rssiToQualityPercent(n.rssiDbm),
        rssi: n.rssiDbm,
        band: n.band,
        isConnected: activeConnection?.ssid === n.ssid,
      })),
    [filtered, activeConnection]
  );

  return (
    <div className="space-y-6">
      {/* Header Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Nearby Wi-Fi Scanner
          </h1>
          <p className="text-xs text-zinc-400 mt-1 font-mono tabular-nums">
            {inRangeNetworks.length} access points detected · Android scan quota: {scansRemainingInWindow}/4 remaining · Updated {lastScanAt}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowSimulatorDrawer((v) => !v)}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#111114] border border-white/10 text-xs font-medium text-zinc-300 hover:text-white hover:bg-[#18181C] transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Range Test
          </button>
          <button
            type="button"
            onClick={onTriggerScan}
            disabled={isScanning}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] transition-colors inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
            {isScanning ? 'Scanning Spectrum...' : 'Scan Nearby'}
          </button>
        </div>
      </div>

      {/* Interactive Range Test Panel (for testing Smart Auto-Connect live) */}
      {showSimulatorDrawer && (
        <div className="bg-[#111114] border border-white/10 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                RF Proximity Simulator (Web Preview Testing)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Toggle access points into or out of range to watch Smart Automation detect and auto-connect to authorized networks.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {networks.map((net) => (
              <button
                key={net.id}
                type="button"
                onClick={() => onToggleNetworkRange(net.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  net.inRange
                    ? 'bg-[#18181C] border-[#FACC15]/40 text-white'
                    : 'bg-[#09090B] border-white/10 text-zinc-500'
                }`}
              >
                <span className="text-xs font-medium truncate">{net.ssid}</span>
                <span className="font-mono text-[11px] shrink-0">
                  {net.inRange ? 'In Range' : 'Away'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Spectrum Bar Chart */}
      <div className="bg-[#111114] border border-white/10 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Signal Strength Distribution
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Live relative RF quality across detected access points
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-zinc-400">
            0 – 100% Quality
          </span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
              <XAxis
                dataKey="name"
                stroke="#71717A"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                domain={[0, 100]}
                stroke="#71717A"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                contentStyle={{
                  backgroundColor: '#18181C',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F4F4F5',
                }}
                formatter={(value, _name, item) => [
                  `${value}% (${item.payload.rssi} dBm · ${item.payload.band})`,
                  item.payload.fullSsid,
                ]}
              />
              <Bar dataKey="quality" radius={[6, 6, 0, 0]} maxBarSize={44}>
                {chartData.map((entry, idx) => (
                  <Cell
                    key={idx}
                    fill={entry.isConnected ? '#FACC15' : '#3F3F46'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by SSID, BSSID, or hardware vendor..."
            className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#111114] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/10">
            {(['ALL', '2.4 GHz', '5 GHz', '6 GHz'] as BandFilter[]).map((band) => (
              <button
                key={band}
                type="button"
                onClick={() => setBandFilter(band)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  bandFilter === band
                    ? 'bg-[#FACC15] text-[#09090B] font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {band === 'ALL' ? 'All Bands' : band}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSavedOnly((v) => !v)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              savedOnly
                ? 'bg-[#FACC15]/15 border-[#FACC15] text-[#FACC15]'
                : 'bg-[#111114] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            Authorized Only
          </button>

          <select
            aria-label="Sort networks"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-11 px-3 rounded-xl bg-[#111114] border border-white/10 text-xs font-medium text-zinc-200 focus:border-[#FACC15] focus:outline-none cursor-pointer"
          >
            <option value="signal">Sort: Strongest Signal</option>
            <option value="ssid">Sort: SSID (A–Z)</option>
            <option value="frequency">Sort: Highest Band</option>
          </select>
        </div>
      </div>

      {/* Detected Networks List */}
      <div className="bg-[#111114] border border-white/10 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Radar className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm font-medium text-white">
              No matching Wi-Fi networks in range
            </p>
            <p className="text-xs text-zinc-400">
              Clear your band filter or trigger a fresh scan.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {filtered.map((net) => {
              const savedProfile = savedNetworks.find((s) => s.ssid === net.ssid);
              const isConnected = activeConnection?.ssid === net.ssid;
              const isOpen = net.securityType === 'Open';

              return (
                <div
                  key={net.id}
                  className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectNetwork(net.id)}
                    className="flex items-center gap-4 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <SignalBars rssiDbm={net.rssiDbm} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-semibold text-white truncate">
                          {net.ssid}
                        </span>
                        {isOpen ? (
                          <LockOpen
                            className="w-3.5 h-3.5 text-amber-400 shrink-0"
                            aria-label="Open network"
                          />
                        ) : (
                          <Lock
                            className="w-3.5 h-3.5 text-zinc-500 shrink-0"
                            aria-label="Secured network"
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400 mt-1 font-mono tabular-nums">
                        <span>{net.band}</span>
                        <span aria-hidden="true">·</span>
                        <span>{net.frequencyMhz} MHz (Ch {net.channel})</span>
                        <span aria-hidden="true">·</span>
                        <span>{net.securityType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{net.rssiDbm} dBm</span>
                        {isConnected && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#FACC15] font-sans font-medium">
                              Connected
                            </span>
                          </>
                        )}
                        {!isConnected && savedProfile && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-zinc-200 font-sans font-medium">
                              Authorized{savedProfile.autoConnect ? ' (Auto)' : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {!isConnected && (
                      <button
                        type="button"
                        onClick={() => onRequestConnect(net)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#18181C] border border-white/10 text-xs font-semibold text-white hover:border-[#FACC15] hover:text-[#FACC15] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Connect
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectNetwork(net.id)}
                      aria-label={`Inspect ${net.ssid}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
