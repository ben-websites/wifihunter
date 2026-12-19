import React, { useMemo, useState } from 'react';
import { Clock, Download, Search, Trash2 } from 'lucide-react';
import type { ConnectionEvent, ConnectionEventType } from '../types/wifi';
import { formatDuration } from '../services/wifiEngine';

interface HistoryScreenProps {
  events: ConnectionEvent[];
  onClearHistory: () => Promise<void>;
}

type EventFilter = 'ALL' | ConnectionEventType;

const EVENT_LABELS: Record<ConnectionEventType, string> = {
  CONNECTED: 'Connected',
  DISCONNECTED: 'Disconnected',
  AUTO_CONNECTED: 'Auto-Connected',
  DETECTED: 'Detected',
  AUTH_FAILED: 'Auth Failed',
};

export function HistoryScreen({ events, onClearHistory }: HistoryScreenProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<EventFilter>('ALL');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (typeFilter !== 'ALL' && e.eventType !== typeFilter) return false;
      if (
        q &&
        !e.ssid.toLowerCase().includes(q) &&
        !e.bssid.toLowerCase().includes(q) &&
        !e.details.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [events, search, typeFilter]);

  const stats = useMemo(() => {
    const uniqueSsids = new Set(events.map((e) => e.ssid)).size;
    const autoCount = events.filter((e) => e.eventType === 'AUTO_CONNECTED').length;
    const avgRssi =
      events.length > 0
        ? Math.round(events.reduce((sum, e) => sum + e.rssiDbm, 0) / events.length)
        : 0;
    return { uniqueSsids, autoCount, avgRssi };
  }, [events]);

  const handleExportCsv = () => {
    const header = [
      'Timestamp',
      'Event',
      'SSID',
      'BSSID',
      'Signal (dBm)',
      'Frequency (MHz)',
      'Security',
      'Trigger',
      'Duration (s)',
      'Details',
    ].join(',');

    const rows = filtered.map((e) =>
      [
        e.createdAt,
        e.eventType,
        `"${e.ssid.replace(/"/g, '""')}"`,
        e.bssid,
        e.rssiDbm,
        e.frequencyMhz,
        e.securityType,
        e.trigger,
        e.durationSec,
        `"${e.details.replace(/"/g, '""')}"`,
      ].join(',')
    );

    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wifi-hunter-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Connection History
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Append-only audit trail of Wi-Fi connections, disconnections, and automated detections
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#111114] border border-white/10 text-xs font-medium text-zinc-200 hover:text-white hover:bg-[#18181C] disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#FACC15]" />
            Export CSV
          </button>

          {events.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              Clear
            </button>
          )}

          {confirmClear && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearHistory();
                  setConfirmClear(false);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-500 text-white text-xs font-semibold hover:bg-red-600 cursor-pointer whitespace-nowrap"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#18181C] text-xs text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111114] border border-white/10 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Logged Events</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-white mt-2">
            {events.length}
          </p>
        </div>
        <div className="bg-[#111114] border border-white/10 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Auto-Connected</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#FACC15] mt-2">
            {stats.autoCount}
          </p>
        </div>
        <div className="bg-[#111114] border border-white/10 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Average Signal</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-white mt-2">
            {events.length > 0 ? `${stats.avgRssi} dBm` : '—'}
          </p>
        </div>
        <div className="bg-[#111114] border border-white/10 rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Unique Networks</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-white mt-2">
            {stats.uniqueSsids}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search history by SSID, BSSID, or reason..."
            className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#111114] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
          />
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/10">
          {(
            ['ALL', 'CONNECTED', 'AUTO_CONNECTED', 'DISCONNECTED', 'DETECTED'] as EventFilter[]
          ).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setTypeFilter(f)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === f
                  ? 'bg-[#FACC15] text-[#09090B] font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {f === 'ALL' ? 'All Events' : EVENT_LABELS[f]}
            </button>
          ))}
        </div>
      </div>

      {/* Audit Table / Mobile Cards */}
      <div className="bg-[#111114] border border-white/10 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Clock className="w-8 h-8 text-zinc-600 mx-auto" />
            <p className="text-sm font-medium text-white">No history entries match</p>
            <p className="text-xs text-zinc-400">
              Connect, disconnect, or run Smart Auto-Connect to generate timestamped logs.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-zinc-400">
                  <th className="py-3.5 px-5 font-medium">Timestamp</th>
                  <th className="py-3.5 px-4 font-medium">Network</th>
                  <th className="py-3.5 px-4 font-medium">Event</th>
                  <th className="py-3.5 px-4 font-medium text-right">Signal</th>
                  <th className="py-3.5 px-4 font-medium text-right">Duration</th>
                  <th className="py-3.5 px-5 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 text-xs">
                {filtered.map((evt) => {
                  const date = new Date(evt.createdAt);
                  const eventTone =
                    evt.eventType === 'AUTO_CONNECTED' || evt.eventType === 'CONNECTED'
                      ? 'text-[#FACC15]'
                      : evt.eventType === 'AUTH_FAILED'
                      ? 'text-red-400'
                      : 'text-zinc-300';

                  return (
                    <tr
                      key={evt.id}
                      className="hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums text-zinc-400 whitespace-nowrap">
                        {date.toLocaleDateString([], { month: 'short', day: 'numeric' })}{' '}
                        {date.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-medium text-white text-sm">{evt.ssid}</p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          {evt.bssid} · {evt.securityType}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className={`font-semibold ${eventTone}`}>
                          {EVENT_LABELS[evt.eventType]}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {evt.trigger.replace('_', ' ')}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-200 text-right whitespace-nowrap">
                        {evt.rssiDbm} dBm
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-400 text-right whitespace-nowrap">
                        {evt.durationSec > 0 ? formatDuration(evt.durationSec) : '—'}
                      </td>
                      <td className="py-3.5 px-5 text-zinc-400 max-w-xs truncate">
                        {evt.details}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
