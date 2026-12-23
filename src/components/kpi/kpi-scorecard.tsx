'use client';

import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { KPI_STATUS_COLORS } from '@/lib/constants';
import type { KpiSnapshot } from '@/lib/types';

import { CardAnalyticsStrip } from '@/components/ui/card-analytics-strip';

interface KpiScorecardProps {
  name: string;
  value: number;
  target: number;
  unit?: string;
  status: 'good' | 'satisfactory' | 'poor';
  trend?: 'up' | 'down' | 'stable';
  description?: string;
  rank?: number;
  totalRank?: number;
  number?: string | number;
  index?: string | number;
  percentage?: string | number;
  rating?: string;
  ratio?: string;
  ranking?: string | number;
}

export function KpiScorecard({
  name,
  value,
  target,
  unit = '%',
  status,
  trend,
  description,
  rank,
  totalRank,
  number,
  index,
  percentage,
  rating,
  ratio,
  ranking,
}: KpiScorecardProps) {
  const bgColor = KPI_STATUS_COLORS[status] || KPI_STATUS_COLORS.satisfactory;
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus;
  const trendColor = trend === 'up' ? 'text-emerald-500' : trend === 'down' ? 'text-rose-500' : 'text-slate-400';

  // Compute 6 default analytical metrics if not explicitly passed
  const displayNum = number !== undefined ? number : `${value}${unit}`;
  const displayIdx = index !== undefined ? index : (value / (target || 100)).toFixed(2);
  const displayPct = percentage !== undefined ? percentage : `${Math.round((value / (target || 1)) * 100)}%`;
  const displayRating =
    rating !== undefined
      ? rating
      : status === 'good'
        ? 'On Target'
        : status === 'satisfactory'
          ? 'In Progress'
          : 'Below Target';
  const displayRatio = ratio !== undefined ? ratio : `${Math.round(value)}:${Math.round(target)}`;
  const displayRank =
    ranking !== undefined ? ranking : rank ? `#${rank}${totalRank ? `/${totalRank}` : ''}` : undefined;

  return (
    <Card className="shadow-md border-primary/10 overflow-hidden group hover:shadow-lg transition-all duration-300">
      <CardContent className="p-5 pt-5 sm:p-5 sm:pt-5">
        <div className="flex items-start justify-between gap-2 mb-3">
          <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground leading-snug">{name}</p>
          {trend && (
            <div className={cn('flex items-center gap-1 text-xs font-bold shrink-0', trendColor)}>
              <TrendIcon className="h-3.5 w-3.5" />
            </div>
          )}
        </div>
        <div className="flex items-end justify-between gap-2">
          <div>
            <span className="text-3xl font-black tracking-tight tabular-nums">{value}</span>
            <span className="text-sm font-bold text-muted-foreground ml-1">{unit}</span>
          </div>
          <div className={cn('text-[10px] font-black px-2 py-1 rounded-full border whitespace-nowrap', bgColor)}>
            {status === 'good' ? 'On Track' : status === 'satisfactory' ? 'At Risk' : 'Critical'}
          </div>
        </div>
        <div className="mt-3">
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                status === 'good' ? 'bg-emerald-500' : status === 'satisfactory' ? 'bg-amber-500' : 'bg-rose-500',
              )}
              style={{ width: `${Math.min(value, 100)}%` }}
            />
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-[10px] font-bold text-muted-foreground">
              Target: {target}
              {unit}
            </span>
            <span className={cn('text-[10px] font-bold', value >= target ? 'text-emerald-600' : 'text-amber-600')}>
              {value >= target ? 'Met' : `${Math.round(target - value)}${unit} to go`}
            </span>
          </div>
        </div>

        {/* 6-Dimensional Information & Visualization Strip */}
        <div className="mt-3">
          <CardAnalyticsStrip
            number={displayNum}
            index={displayIdx}
            percentage={displayPct}
            rating={displayRating}
            ratio={displayRatio}
            ranking={displayRank}
            variant="mini-grid"
          />
        </div>

        {description && <p className="mt-2.5 text-[11px] text-muted-foreground leading-relaxed">{description}</p>}
      </CardContent>
    </Card>
  );
}

export function KpiScorecardGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">{children}</div>;
}
