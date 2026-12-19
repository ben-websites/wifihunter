import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  ChevronRight,
  Plus,
  Search,
  Trash2,
  Wifi,
} from 'lucide-react';
import type {
  ActiveConnection,
  SavedNetwork,
  ScannedNetwork,
} from '../types/wifi';
import { formatRelativeTime } from '../services/wifiEngine';
import { getVaultEntryMeta } from '../services/secureVault';
import { ToggleSwitch } from '../components/SignalMeter';

interface SavedNetworksScreenProps {
  savedNetworks: SavedNetwork[];
  scannedNetworks: ScannedNetwork[];
  activeConnection: ActiveConnection | null;
  onOpenAddModal: () => void;
  onInspectNetwork: (networkId: string) => void;
  onConnectSaved: (saved: SavedNetwork) => void;
  onToggleAutoConnect: (networkId: string, enabled: boolean) => void;
  onAdjustPriority: (networkId: string, delta: number) => void;
  onForgetNetwork: (networkId: string) => void;
}

export function SavedNetworksScreen({
  savedNetworks,
  scannedNetworks,
  activeConnection,
  onOpenAddModal,
  onInspectNetwork,
  onConnectSaved,
  onToggleAutoConnect,
  onAdjustPriority,
  onForgetNetwork,
}: SavedNetworksScreenProps) {
  const [query, setQuery] = useState('');

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...savedNetworks]
      .filter((n) => {
        if (!q) return true;
        return (
          n.ssid.toLowerCase().includes(q) ||
          n.bssid.toLowerCase().includes(q) ||
          n.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.priority - a.priority);
  }, [savedNetworks, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Saved Authorized Networks
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Ordered by Android WifiNetworkSuggestion priority · Credentials encrypted locally via AES-256-GCM
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Network
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search saved SSIDs, BSSIDs, or notes..."
          className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#111114] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
        />
      </div>

      {sorted.length === 0 ? (
        <div className="bg-[#111114] border border-white/10 rounded-2xl p-12 text-center space-y-4">
          <BookmarkCheck className="w-8 h-8 text-zinc-600 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-white">
              No saved authorized networks
            </h2>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              Authorize a network from the Nearby Scanner or add an authorized profile manually to enable Smart Auto-Connect.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] cursor-pointer"
          >
            Add First Network
          </button>
        </div>
      ) : (
        <div className="bg-[#111114] border border-white/10 rounded-2xl divide-y divide-white/8 overflow-hidden">
          {sorted.map((saved, index) => {
            const liveScan = scannedNetworks.find(
              (n) => n.ssid === saved.ssid && n.inRange
            );
            const isConnected = activeConnection?.ssid === saved.ssid;
            const vaultMeta = getVaultEntryMeta(saved.credentialKeyRef);

            return (
              <div
                key={saved.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-white/[0.015] transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono tabular-nums text-xs text-zinc-500">
                      #{index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectNetwork(saved.id)}
                      className="text-base font-semibold text-white hover:text-[#FACC15] transition-colors truncate cursor-pointer text-left"
                    >
                      {saved.ssid}
                    </button>
                    {isConnected && (
                      <span className="text-xs font-medium text-[#FACC15]">
                        · Connected
                      </span>
                    )}
                    {!isConnected && liveScan && (
                      <span className="text-xs font-medium text-emerald-400">
                        · In Range ({liveScan.rssiDbm} dBm)
                      </span>
                    )}
                    {!liveScan && (
                      <span className="text-xs text-zinc-500">
                        · Out of Range
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400 font-mono tabular-nums">
                    <span>{saved.band}</span>
                    <span aria-hidden="true">·</span>
                    <span>{saved.securityType}</span>
                    <span aria-hidden="true">·</span>
                    <span>Priority {saved.priority}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {vaultMeta ? 'AES-256 Key Stored' : 'Vault Ready'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Last used {formatRelativeTime(saved.lastConnectedAt)}</span>
                  </div>

                  {saved.notes && (
                    <p className="text-xs text-zinc-400 pt-1">{saved.notes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onAdjustPriority(saved.id, 5)}
                      aria-label={`Increase priority for ${saved.ssid}`}
                      className="min-h-[40px] min-w-[40px] rounded-lg bg-[#18181C] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-[#FACC15] cursor-pointer"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdjustPriority(saved.id, -5)}
                      aria-label={`Decrease priority for ${saved.ssid}`}
                      className="min-h-[40px] min-w-[40px] rounded-lg bg-[#18181C] border border-white/10 flex items-center justify-center text-zinc-300 hover:text-[#FACC15] cursor-pointer"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 px-2">
                    <span className="text-xs text-zinc-400">Auto</span>
                    <ToggleSwitch
                      checked={saved.autoConnect}
                      onChange={(val) => onToggleAutoConnect(saved.id, val)}
                      label={`Toggle auto-connect for ${saved.ssid}`}
                    />
                  </div>

                  {!isConnected && liveScan && (
                    <button
                      type="button"
                      onClick={() => onConnectSaved(saved)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FACC15] text-[#09090B] text-xs font-semibold hover:bg-[#FDE047] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      Connect
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onInspectNetwork(saved.id)}
                    aria-label={`Details for ${saved.ssid}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onForgetNetwork(saved.id)}
                    aria-label={`Forget ${saved.ssid}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl text-zinc-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
