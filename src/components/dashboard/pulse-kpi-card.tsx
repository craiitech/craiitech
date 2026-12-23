'use client';

import React from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LedgerNumber } from '@/components/motion/motion-primitives';

export type PulseKpiTheme = 'violet' | 'azure' | 'emerald' | 'amber' | 'teal' | 'crimson';

const THEME_CLASSES: Record<
  PulseKpiTheme,
  {
    gradient: string;
    shadow: string;
    progressTrack: string;
    progressFill: string;
  }
> = {
  violet: {
    gradient: 'from-indigo-600 via-violet-600 to-purple-600',
    shadow: 'shadow-indigo-500/25 hover:shadow-indigo-500/40',
    progressTrack: 'bg-white/25',
    progressFill: 'bg-white',
  },
  azure: {
    gradient: 'from-sky-600 via-blue-600 to-indigo-600',
    shadow: 'shadow-sky-500/25 hover:shadow-sky-500/40',
    progressTrack: 'bg-white/25',
    progressFill: 'bg-white',
  },
  emerald: {
    gradient: 'from-emerald-600 via-green-600 to-teal-600',
    shadow: 'shadow-emerald-500/25 hover:shadow-emerald-500/40',
    progressTrack: 'bg-white/25',
    progressFill: 'bg-white',
  },
  amber: {
    gradient: 'from-amber-500 via-orange-500 to-amber-600',
    shadow: 'shadow-amber-500/25 hover:shadow-amber-500/40',
    progressTrack: 'bg-white/25',
    progressFill: 'bg-white',
  },
  teal: {
    gradient: 'from-teal-600 via-cyan-600 to-sky-600',
    shadow: 'shadow-teal-500/25 hover:shadow-teal-500/40',
    progressTrack: 'bg-white/25',
    progressFill: 'bg-white',
  },
  crimson: {
    gradient: 'from-rose-600 via-red-600 to-pink-600',
    shadow: 'shadow-rose-500/25 hover:shadow-rose-500/40',
    progressTrack: 'bg-white/25',
    progressFill: 'bg-white',
  },
};

export interface PulseKpiCardProps {
  label: string;
  value: number | string;
  suffix?: string;
  scopeKey?: string | number;
  badgeText: string;
  subtitle: string;
  theme: PulseKpiTheme;
  icon: React.ComponentType<{ className?: string }>;
  progress?: number;
  showTargetTick?: boolean;
  onClick?: () => void;
  waveDelaySec?: number;
}

export function PulseKpiCard({
  label,
  value,
  suffix = '',
  scopeKey,
  badgeText,
  subtitle,
  theme,
  icon: Icon,
  progress,
  showTargetTick = false,
  onClick,
  waveDelaySec = 0,
}: PulseKpiCardProps) {
  const styles = THEME_CLASSES[theme];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group relative overflow-hidden rounded-2xl p-4 text-left text-white shadow-lg transition-all duration-300',
        'hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary',
        'flex flex-col justify-between gap-2.5 min-h-[158px]',
        'bg-gradient-to-br',
        styles.gradient,
        styles.shadow,
      )}
    >
      {/* Large animated translucent background illustration tied to card function */}
      <div
        className="pointer-events-none absolute -right-4 -bottom-3 text-white/[0.14] kpi-backdrop-float transition-transform duration-500 group-hover:scale-110"
        style={{ animationDelay: `${waveDelaySec}s` }}
        aria-hidden="true"
      >
        <Icon className="h-28 w-28 stroke-[1.5]" />
      </div>

      {/* Top glow highlight */}
      <div
        className="pointer-events-none absolute -top-10 -left-10 h-24 w-24 rounded-full bg-white/15 blur-2xl"
        aria-hidden="true"
      />

      {/* Header row: Icon badge + Status pill */}
      <div className="relative z-10 flex items-center justify-between gap-2 w-full">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 border border-white/25 shadow-sm backdrop-blur-[2px] transition-transform duration-300 group-hover:scale-105">
          <Icon className="h-4.5 w-4.5 text-white" />
        </span>
        <span className="rounded-full bg-white/20 border border-white/25 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white whitespace-nowrap">
          {badgeText}
        </span>
      </div>

      {/* Metric value */}
      <div className="relative z-10 space-y-0.5">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-white/85">{label}</span>
        <span className="block font-display text-3xl font-extrabold leading-none tracking-tight tabular-nums text-white drop-shadow-sm">
          {typeof value === 'number' ? <LedgerNumber value={value} suffix={suffix} scopeKey={scopeKey} /> : value}
        </span>
      </div>

      {/* Optional progress bar + subtitle */}
      <div className="relative z-10 w-full space-y-1.5">
        {typeof progress === 'number' && (
          <div className={cn('relative h-1.5 w-full rounded-full overflow-hidden', styles.progressTrack)}>
            <div
              className={cn('h-full rounded-full transition-all duration-500', styles.progressFill)}
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
            {showTargetTick && (
              <span
                className="absolute top-0 bottom-0 left-[80%] w-[2px] bg-slate-900/35"
                aria-hidden="true"
                title="80% Target"
              />
            )}
          </div>
        )}
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/90 font-data tabular-nums">
          <span>{subtitle}</span>
          <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
        </span>
      </div>

      {/* Animated drifting wave sparkline ribbon across bottom */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-8 overflow-hidden opacity-35"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 240 24"
          preserveAspectRatio="none"
          className="h-full w-[200%] kpi-wave-flow"
          style={{ animationDelay: `${-waveDelaySec}s` }}
        >
          <path
            d="M0,14 C20,4 40,22 60,12 C80,2 100,20 120,14 C140,4 160,22 180,12 C200,2 220,20 240,14 L240,24 L0,24 Z"
            fill="rgba(255,255,255,0.28)"
          />
          <path
            d="M0,14 C20,4 40,22 60,12 C80,2 100,20 120,14 C140,4 160,22 180,12 C200,2 220,20 240,14"
            fill="none"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.6"
          />
        </svg>
      </div>
    </button>
  );
}
