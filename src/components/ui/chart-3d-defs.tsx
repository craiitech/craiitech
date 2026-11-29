'use client';

import React from 'react';

/**
 * Reusable flat institutional color definitions and clean direct data labels
 * for Recharts visualizations. Preserves legacy SVG IDs so existing callers remain
 * compatible without glossy 3D gradients or drop-shadow glow filters.
 */
export function Chart3DDefs({ idPrefix = 'chart3d' }: { idPrefix?: string }) {
  return (
    <svg style={{ height: 0, width: 0, position: 'absolute' }} aria-hidden="true">
      <defs>
        {/* Clean pass-through filters (zero blur / drop-shadow noise) */}
        <filter id={`${idPrefix}-elevation-shadow`} x="0%" y="0%" width="100%" height="100%" />
        <filter id={`${idPrefix}-glow-shadow`} x="0%" y="0%" width="100%" height="100%" />
        <filter id={`${idPrefix}-soft-depth`} x="0%" y="0%" width="100%" height="100%" />

        {/* Flat Institutional Color Fills */}
        <linearGradient id={`${idPrefix}-grad-indigo`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3b5b8c" stopOpacity={1} />
          <stop offset="100%" stopColor="#3b5b8c" stopOpacity={1} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-grad-emerald`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1B6535" stopOpacity={1} />
          <stop offset="100%" stopColor="#1B6535" stopOpacity={1} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-grad-sky`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3a7ca5" stopOpacity={1} />
          <stop offset="100%" stopColor="#3a7ca5" stopOpacity={1} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-grad-amber`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#c99316" stopOpacity={1} />
          <stop offset="100%" stopColor="#c99316" stopOpacity={1} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-grad-rose`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#c2414b" stopOpacity={1} />
          <stop offset="100%" stopColor="#c2414b" stopOpacity={1} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-grad-violet`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#5c6784" stopOpacity={1} />
          <stop offset="100%" stopColor="#5c6784" stopOpacity={1} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-grad-cyan`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2a827d" stopOpacity={1} />
          <stop offset="100%" stopColor="#2a827d" stopOpacity={1} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-grad-fuchsia`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#9c5664" stopOpacity={1} />
          <stop offset="100%" stopColor="#9c5664" stopOpacity={1} />
        </linearGradient>

        {/* Subtle Area Fills */}
        <linearGradient id={`${idPrefix}-area-indigo`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3b5b8c" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#3b5b8c" stopOpacity={0.0} />
        </linearGradient>

        <linearGradient id={`${idPrefix}-area-emerald`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1B6535" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#1B6535" stopOpacity={0.0} />
        </linearGradient>
      </defs>
    </svg>
  );
}

/**
 * Clean direct bar value label (no heavy black pill background).
 */
export function RenderBar3DLabel(props: any) {
  const { x, y, width, height, value } = props;
  if (value === undefined || value === null || value === 0) return null;

  const isVertical = height > 20;
  const isHorizontal = width > 24;
  const formatted = typeof value === 'number' ? value.toLocaleString() : value;

  if (isVertical) {
    return (
      <text
        x={x + width / 2}
        y={Math.max(10, y - 6)}
        fill="hsl(var(--foreground))"
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        fontFamily="var(--font-data), sans-serif"
      >
        {formatted}
      </text>
    );
  }

  if (isHorizontal) {
    return (
      <text
        x={x + width + 6}
        y={y + height / 2 + 4}
        fill="hsl(var(--foreground))"
        textAnchor="start"
        fontSize={11}
        fontWeight={600}
        fontFamily="var(--font-data), sans-serif"
      >
        {formatted}
      </text>
    );
  }

  return null;
}

/**
 * Clean direct pie/donut percentage label without dark badge circles.
 */
export function RenderPie3DLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) {
  if (percent < 0.06) return null;

  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  const pctString = `${(percent * 100).toFixed(0)}%`;

  return (
    <text
      x={x}
      y={y}
      fill="#ffffff"
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={11}
      fontWeight={600}
      fontFamily="var(--font-data), sans-serif"
    >
      {pctString}
    </text>
  );
}
