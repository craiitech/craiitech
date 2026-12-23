'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface CardAnalyticsStripProps {
  number?: string | number;
  index?: string | number;
  percentage?: string | number;
  rating?: string;
  ratio?: string;
  ranking?: string | number;
  className?: string;
  variant?: 'badges' | 'grid' | 'mini-grid';
  isDarkCard?: boolean;
}

export function CardAnalyticsStrip({
  number,
  index,
  percentage,
  rating,
  ratio,
  ranking,
  className,
  variant = 'badges',
  isDarkCard = false,
}: CardAnalyticsStripProps) {
  if (
    number === undefined &&
    index === undefined &&
    percentage === undefined &&
    rating === undefined &&
    ratio === undefined &&
    ranking === undefined
  ) {
    return null;
  }

  const formattedPct =
    percentage === undefined
      ? undefined
      : typeof percentage === 'number'
        ? `${percentage}%`
        : percentage.toString().includes('%')
          ? percentage
          : `${percentage}%`;

  const formattedRank =
    ranking === undefined
      ? undefined
      : typeof ranking === 'number'
        ? `#${ranking}`
        : ranking.toString().startsWith('#')
          ? ranking
          : `#${ranking}`;

  const items = [
    number !== undefined && { key: 'number', label: 'Count', value: number },
    index !== undefined && { key: 'index', label: 'Index', value: index },
    formattedPct !== undefined && { key: 'percentage', label: 'Rate', value: formattedPct },
    rating !== undefined && { key: 'rating', label: 'Rating', value: rating },
    ratio !== undefined && { key: 'ratio', label: 'Ratio', value: ratio },
    formattedRank !== undefined && { key: 'ranking', label: 'Rank', value: formattedRank },
  ].filter(Boolean) as {
    key: string;
    label: string;
    value: string | number;
  }[];

  if (variant === 'mini-grid') {
    return (
      <dl
        className={cn(
          'grid grid-cols-3 gap-x-3 gap-y-2 pt-2.5 border-t text-left',
          isDarkCard ? 'border-white/15' : 'border-border',
          className,
        )}
      >
        {items.map((item) => (
          <div key={item.key} className="min-w-0">
            <dt className={cn('text-[10px] font-medium', isDarkCard ? 'text-white/65' : 'text-muted-foreground')}>
              {item.label}
            </dt>
            <dd
              className={cn(
                'font-data text-[11px] font-semibold tabular-nums leading-snug break-words',
                isDarkCard ? 'text-white' : 'text-foreground',
              )}
              title={String(item.value)}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  if (variant === 'grid') {
    return (
      <dl
        className={cn(
          'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-2 pt-3 border-t text-left',
          isDarkCard ? 'border-white/15' : 'border-border',
          className,
        )}
      >
        {items.map((item) => (
          <div key={item.key} className="min-w-0">
            <dt className={cn('text-xs font-medium truncate', isDarkCard ? 'text-white/65' : 'text-muted-foreground')}>
              {item.label}
            </dt>
            <dd
              className={cn(
                'font-data text-sm font-semibold tabular-nums truncate mt-0.5',
                isDarkCard ? 'text-white' : 'text-foreground',
              )}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2.5 border-t text-xs',
        isDarkCard ? 'border-white/15 text-white/80' : 'border-border text-muted-foreground',
        className,
      )}
    >
      {items.map((item) => (
        <span key={item.key} className="inline-flex items-baseline gap-1.5" title={`${item.label}: ${item.value}`}>
          <span className="font-medium">{item.label}</span>
          <span className={cn('font-data font-semibold tabular-nums', isDarkCard ? 'text-white' : 'text-foreground')}>
            {item.value}
          </span>
        </span>
      ))}
    </div>
  );
}
