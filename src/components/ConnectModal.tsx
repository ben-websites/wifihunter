import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, Wifi, X } from 'lucide-react';
import type { SavedNetwork, ScannedNetwork, WifiSecurityType } from '../types/wifi';
import { BLUEPRINT_CONSTRAINTS } from '../types/wifi';
import { SignalBars, ToggleSwitch } from './SignalMeter';

interface ConnectModalProps {
  network: ScannedNetwork;
  existingSaved?: SavedNetwork;
  hasVaultSecret: boolean;
  onClose: () => void;
  onConfirmConnect: (params: {
    network: ScannedNetwork;
    passphrase: string;
    enterpriseIdentity?: string;
    saveProfile: boolean;
    autoConnect: boolean;
    priority: number;
    notes: string;
    authorizationConfirmed: boolean;
  }) => Promise<void>;
}

export function ConnectModal({
  network,
  existingSaved,
  hasVaultSecret,
  onClose,
  onConfirmConnect,
}: ConnectModalProps) {
  const isOpenNetwork = network.securityType === 'Open' || network.securityType === 'OWE';
  const [passphrase, setPassphrase] = useState('');
  const [enterpriseIdentity, setEnterpriseIdentity] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [saveProfile, setSaveProfile] = useState(true);
  const [autoConnect, setAutoConnect] = useState(existingSaved?.autoConnect ?? true);
  const [priority, setPriority] = useState(existingSaved?.priority ?? 75);
  const [notes, setNotes] = useState(existingSaved?.notes ?? '');
  const [authorized, setAuthorized] = useState(Boolean(existingSaved?.authorizationConfirmed));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const needsPassword = !isOpenNetwork && !hasVaultSecret;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!authorized) {
      setError('You must confirm ownership or explicit authorization before connecting.');
      return;
    }

    if (needsPassword && passphrase.trim().length < 8) {
      setError('Authorized WPA2/WPA3 credentials must be at least 8 characters.');
      return;
    }

    if (network.securityType === 'WPA2-Enterprise' && !hasVaultSecret && !enterpriseIdentity.trim()) {
      setError('Enter your authorized 802.1X EAP username/identity.');
      return;
    }

    setSubmitting(true);
    try {
      await onConfirmConnect({
        network,
        passphrase: passphrase.trim(),
        enterpriseIdentity: enterpriseIdentity.trim(),
        saveProfile,
        autoConnect,
        priority,
        notes: notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN),
        authorizationConfirmed: authorized,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to network.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-[#111114] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3" />

        <div className="flex items-start justify-between gap-4 p-6 border-b border-white/10">
          <div className="min-w-0">
            <h2
              id="connect-modal-title"
              className="text-lg font-semibold text-white truncate"
            >
              Connect to {network.ssid}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-1 font-mono tabular-nums">
              <span>{network.band}</span>
              <span aria-hidden="true">·</span>
              <span>Ch {network.channel}</span>
              <span aria-hidden="true">·</span>
              <span>{network.securityType}</span>
              <span aria-hidden="true">·</span>
              <span>{network.rssiDbm} dBm</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SignalBars rssiDbm={network.rssiDbm} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close connect dialog"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {hasVaultSecret && !isOpenNetwork && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-[#18181C] border border-white/10">
              <ShieldCheck className="w-5 h-5 text-[#FACC15] shrink-0 mt-0.5" />
              <div className="text-xs text-zinc-300 leading-relaxed">
                <p className="font-medium text-white">
                  Encrypted Credential Available in Local Vault
                </p>
                <p className="text-zinc-400 mt-0.5">
                  Leave passphrase blank to connect with your AES-256-GCM stored key, or enter a new passphrase to rotate it.
                </p>
              </div>
            </div>
          )}

          {network.securityType === 'WPA2-Enterprise' && (
            <div className="space-y-1.5">
              <label
                htmlFor="eap-identity"
                className="block text-sm font-medium text-zinc-200"
              >
                802.1X EAP Identity
              </label>
              <input
                id="eap-identity"
                type="text"
                value={enterpriseIdentity}
                onChange={(e) => setEnterpriseIdentity(e.target.value)}
                placeholder="engineer@company.com"
                maxLength={100}
                className="w-full h-11 px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
              />
            </div>
          )}

          {!isOpenNetwork && (
            <div className="space-y-1.5">
              <label
                htmlFor="wifi-passphrase"
                className="block text-sm font-medium text-zinc-200"
              >
                {hasVaultSecret ? 'Update Authorized Passphrase (Optional)' : 'Authorized Network Passphrase'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="wifi-passphrase"
                  type={showPassphrase ? 'text' : 'password'}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder={hasVaultSecret ? '•••••••••••• (stored locally)' : 'Enter WPA2/WPA3 passphrase'}
                  autoComplete="off"
                  maxLength={63}
                  className="w-full h-11 pl-10 pr-12 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassphrase((v) => !v)}
                  aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showPassphrase ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-zinc-500">
                Encrypted locally via AES-256-GCM. Never uploaded in plaintext to Cloud Firestore.
              </p>
            </div>
          )}

          <div className="space-y-4 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Save to Authorized Networks</p>
                <p className="text-xs text-zinc-400">
                  Register profile with Android WifiNetworkSuggestion API
                </p>
              </div>
              <ToggleSwitch
                checked={saveProfile}
                onChange={setSaveProfile}
                label="Save to authorized networks"
              />
            </div>

            {saveProfile && (
              <>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-white">Enable Smart Auto-Connect</p>
                    <p className="text-xs text-zinc-400">
                      Automatically reconnect when signal exceeds threshold
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={autoConnect}
                    onChange={setAutoConnect}
                    label="Enable smart auto-connect"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300 font-medium">Connection Priority</span>
                    <span className="font-mono tabular-nums text-[#FACC15] font-semibold">
                      {priority} / 100
                    </span>
                  </div>
                  <input
                    type="range"
                    min={BLUEPRINT_CONSTRAINTS.PRIORITY_MIN}
                    max={BLUEPRINT_CONSTRAINTS.PRIORITY_MAX}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="w-full accent-[#FACC15] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="network-notes" className="block text-xs font-medium text-zinc-300">
                    Notes (Optional)
                  </label>
                  <input
                    id="network-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN}
                    placeholder="e.g., Studio floor 3 access point"
                    className="w-full h-10 px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#09090B] border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded accent-[#FACC15] shrink-0 cursor-pointer"
            />
            <span className="text-xs text-zinc-300 leading-relaxed">
              I confirm that I own <strong className="text-white">{network.ssid}</strong> or have explicit permission to authenticate and connect using official Android APIs.
            </span>
          </label>

          {error && (
            <p role="alert" className="text-xs text-red-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#18181C] text-zinc-200 text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Wifi className="w-4 h-4" />
              {submitting ? 'Authenticating...' : 'Authorize & Connect'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AddSavedModalProps {
  onClose: () => void;
  onAdd: (params: {
    ssid: string;
    bssid: string;
    securityType: WifiSecurityType;
    frequencyMhz: number;
    passphrase: string;
    autoConnect: boolean;
    priority: number;
    notes: string;
  }) => Promise<void>;
}

export function AddSavedNetworkModal({ onClose, onAdd }: AddSavedModalProps) {
  const [ssid, setSsid] = useState('');
  const [bssid, setBssid] = useState('A4:2B:8C:10:4E:9F');
  const [securityType, setSecurityType] = useState<WifiSecurityType>('WPA3-SAE');
  const [frequencyMhz, setFrequencyMhz] = useState<number>(5180);
  const [passphrase, setPassphrase] = useState('');
  const [autoConnect, setAutoConnect] = useState(true);
  const [priority, setPriority] = useState(80);
  const [notes, setNotes] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!ssid.trim()) {
      setError('Network SSID is required.');
      return;
    }
    if (!BLUEPRINT_CONSTRAINTS.BSSID_PATTERN.test(bssid.trim())) {
      setError('BSSID must match MAC format XX:XX:XX:XX:XX:XX.');
      return;
    }
    if (!authorized) {
      setError('Confirm ownership or explicit authorization to save this network.');
      return;
    }
    if (securityType !== 'Open' && securityType !== 'OWE' && passphrase.trim().length < 8) {
      setError('Passphrase must be at least 8 characters for secured networks.');
      return;
    }

    setSaving(true);
    try {
      await onAdd({
        ssid: ssid.trim().slice(0, BLUEPRINT_CONSTRAINTS.SSID_MAX_LEN),
        bssid: bssid.trim().toUpperCase(),
        securityType,
        frequencyMhz,
        passphrase: passphrase.trim(),
        autoConnect,
        priority,
        notes: notes.trim().slice(0, BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save network.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-saved-title"
    >
      <div className="w-full sm:max-w-lg bg-[#111114] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <h2 id="add-saved-title" className="text-lg font-semibold text-white">
            Add Authorized Network
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="add-ssid" className="block text-xs font-medium text-zinc-300">
                Network SSID
              </label>
              <input
                id="add-ssid"
                type="text"
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                maxLength={BLUEPRINT_CONSTRAINTS.SSID_MAX_LEN}
                placeholder="My_Office_5G"
                className="w-full h-11 px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="add-bssid" className="block text-xs font-medium text-zinc-300">
                BSSID (MAC Address)
              </label>
              <input
                id="add-bssid"
                type="text"
                value={bssid}
                onChange={(e) => setBssid(e.target.value)}
                maxLength={17}
                className="w-full h-11 px-3.5 rounded-xl bg-[#09090B] border border-white/10 font-mono text-sm text-white focus:border-[#FACC15] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="add-sec" className="block text-xs font-medium text-zinc-300">
                Security Protocol
              </label>
              <select
                id="add-sec"
                value={securityType}
                onChange={(e) => setSecurityType(e.target.value as WifiSecurityType)}
                className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:border-[#FACC15] focus:outline-none"
              >
                <option value="WPA3-SAE">WPA3-SAE</option>
                <option value="WPA2-PSK">WPA2-PSK</option>
                <option value="WPA2-Enterprise">WPA2-Enterprise</option>
                <option value="OWE">OWE (Enhanced Open)</option>
                <option value="Open">Open</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="add-freq" className="block text-xs font-medium text-zinc-300">
                Band / Frequency
              </label>
              <select
                id="add-freq"
                value={frequencyMhz}
                onChange={(e) => setFrequencyMhz(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white focus:border-[#FACC15] focus:outline-none"
              >
                <option value={6175}>6 GHz (6175 MHz)</option>
                <option value={5180}>5 GHz (5180 MHz)</option>
                <option value={2437}>2.4 GHz (2437 MHz)</option>
              </select>
            </div>
          </div>

          {securityType !== 'Open' && securityType !== 'OWE' && (
            <div className="space-y-1.5">
              <label htmlFor="add-pass" className="block text-xs font-medium text-zinc-300">
                Authorized Passphrase (Encrypted Locally)
              </label>
              <input
                id="add-pass"
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                maxLength={63}
                placeholder="Minimum 8 characters"
                className="w-full h-11 px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-sm font-medium text-white">Auto-Connect When Detected</p>
              <p className="text-xs text-zinc-400">Allow Smart Automation to connect automatically</p>
            </div>
            <ToggleSwitch
              checked={autoConnect}
              onChange={setAutoConnect}
              label="Auto-connect when detected"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 font-medium">Priority Score</span>
              <span className="font-mono tabular-nums text-[#FACC15]">{priority}</span>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
              className="w-full accent-[#FACC15] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="add-notes" className="block text-xs font-medium text-zinc-300">
              Notes
            </label>
            <input
              id="add-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={BLUEPRINT_CONSTRAINTS.NOTES_MAX_LEN}
              placeholder="Location or access point notes"
              className="w-full h-10 px-3.5 rounded-xl bg-[#09090B] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:border-[#FACC15] focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#09090B] border border-white/10 cursor-pointer">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded accent-[#FACC15] shrink-0 cursor-pointer"
            />
            <span className="text-xs text-zinc-300 leading-relaxed">
              I confirm this network is owned by me or I hold explicit authorization to store its credentials.
            </span>
          </label>

          {error && <p className="text-xs text-red-400 font-medium">{error}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl bg-[#18181C] text-zinc-200 text-sm font-medium hover:bg-zinc-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[46px] rounded-xl bg-[#FACC15] text-[#09090B] text-sm font-semibold hover:bg-[#FDE047] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Encrypting & Saving...' : 'Save Network'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
