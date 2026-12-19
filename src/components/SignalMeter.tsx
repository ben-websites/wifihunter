import React from 'react';
import { rssiToBars, rssiToLabel, rssiToQualityPercent } from '../services/wifiEngine';

export function SignalBars({
  rssiDbm,
  inRange = true,
  size = 'md',
}: {
  rssiDbm: number;
  inRange?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const bars = inRange ? rssiToBars(rssiDbm) : 0;
  const label = inRange ? `${rssiToLabel(rssiDbm)} (${rssiDbm} dBm)` : 'Out of range';
  const dim = size === 'sm' ? 'w-4 h-3.5' : size === 'lg' ? 'w-7 h-6' : 'w-5 h-4';

  const activeColor =
    bars >= 3 ? '#FACC15' : bars === 2 ? '#EAB308' : '#EF4444';

  return (
    <svg
      viewBox="0 0 24 20"
      className={`${dim} shrink-0`}
      role="img"
      aria-label={label}
    >
      {[1, 2, 3, 4].map((level) => {
        const height = 4 + level * 4;
        const y = 20 - height;
        const x = (level - 1) * 6 + 1;
        const filled = level <= bars;
        return (
          <rect
            key={level}
            x={x}
            y={y}
            width="4"
            height={height}
            rx="1.25"
            fill={filled ? activeColor : '#27272A'}
          />
        );
      })}
    </svg>
  );
}

export function SignalRing({
  rssiDbm,
  size = 112,
}: {
  rssiDbm: number;
  size?: number;
}) {
  const quality = rssiToQualityPercent(rssiDbm);
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (quality / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#27272A"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#FACC15"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono tabular-nums text-xl font-semibold text-white leading-none">
          {quality}%
        </span>
        <span className="font-mono tabular-nums text-[11px] text-zinc-400 mt-1">
          {rssiDbm} dBm
        </span>
      </div>
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
      } ${checked ? 'bg-[#FACC15]' : 'bg-zinc-800 border border-white/10'}`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full transition-transform duration-200 ${
          checked
            ? 'translate-x-6 bg-[#09090B]'
            : 'translate-x-1 bg-zinc-400'
        }`}
      />
    </button>
  );
}
