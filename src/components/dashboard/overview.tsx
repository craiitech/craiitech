'use client';

import { useMemo, useState, useEffect } from 'react';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, Cell, LabelList, CartesianGrid } from 'recharts';
import { format, subMonths } from 'date-fns';
import type { Submission } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartContainer } from '@/components/ui/chart';
import type { ChartConfig } from '@/components/ui/chart';
import { RenderBar3DLabel } from '@/components/ui/chart-3d-defs';
import { Button } from '@/components/ui/button';
import { Play, Pause, RotateCcw, Activity } from 'lucide-react';

interface OverviewProps {
  submissions: Submission[] | null;
  isLoading: boolean;
}

const chartConfig = {
  total: {
    label: 'Submissions',
    color: 'hsl(var(--primary))',
  },
} satisfies ChartConfig;

export function Overview({ submissions, isLoading }: OverviewProps) {
  const [timelineIndex, setTimelineIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const fullMonthlyData = useMemo(() => {
    const monthlyData: { [key: string]: { name: string; fullDate: string; total: number } } = {};
    const now = new Date();

    for (let i = 11; i >= 0; i--) {
      const month = subMonths(now, i);
      const monthKey = format(month, 'yyyy-MM');
      monthlyData[monthKey] = {
        name: format(month, 'MMM'),
        fullDate: format(month, 'MMMM yyyy'),
        total: 0,
      };
    }

    if (submissions) {
      submissions.forEach((submission) => {
        const submissionDate = new Date(submission.submissionDate);
        if (submissionDate && !isNaN(submissionDate.getTime())) {
          const monthKey = format(submissionDate, 'yyyy-MM');
          if (monthlyData[monthKey]) {
            monthlyData[monthKey].total += 1;
          }
        }
      });
    }

    return Object.values(monthlyData);
  }, [submissions]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setTimelineIndex((prev) => {
        if (prev === null) return 0;
        if (prev >= fullMonthlyData.length - 1) return 0;
        return prev + 1;
      });
    }, 1200);
    return () => clearInterval(interval);
  }, [isPlaying, fullMonthlyData.length]);

  const displayData = useMemo(() => {
    if (timelineIndex === null) {
      return fullMonthlyData.map((d) => ({
        ...d,
        isFocused: true,
      }));
    }
    return fullMonthlyData.map((d, i) => ({
      ...d,
      isFocused: i === timelineIndex,
    }));
  }, [fullMonthlyData, timelineIndex]);

  const { totalLogged, monthlyAverage, peakMonth } = useMemo(() => {
    const total = fullMonthlyData.reduce((acc, curr) => acc + curr.total, 0);
    const avg = fullMonthlyData.length > 0 ? (total / fullMonthlyData.length).toFixed(1) : '0.0';
    const peak = fullMonthlyData.reduce(
      (best, curr) => (curr.total > best.total ? curr : best),
      fullMonthlyData[0] || { fullDate: '—', total: 0 },
    );
    return { totalLogged: total, monthlyAverage: avg, peakMonth: peak };
  }, [fullMonthlyData]);

  if (isLoading) {
    return <Skeleton className="h-[360px] w-full rounded-lg" />;
  }

  if (!submissions || submissions.length === 0) {
    return (
      <div className="flex h-[320px] w-full flex-col items-center justify-center text-muted-foreground gap-2">
        <Activity className="h-8 w-8 opacity-35" />
        <p className="text-sm font-medium">No submissions recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
        <div className="flex items-baseline gap-2.5">
          <span className="text-xs font-medium text-muted-foreground">12-Month Submission Trend</span>
          <span className="font-data text-sm font-semibold tabular-nums text-foreground">
            {timelineIndex === null
              ? `${totalLogged.toLocaleString()} total`
              : `${fullMonthlyData[timelineIndex]?.fullDate}: ${fullMonthlyData[timelineIndex]?.total}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsPlaying(!isPlaying)}
            className="h-8 px-3 text-xs font-medium gap-1.5"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pause' : 'Replay Months'}
          </Button>

          {timelineIndex !== null && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setIsPlaying(false);
                setTimelineIndex(null);
              }}
              aria-label="Reset timeline focus"
              className="h-8 px-2 text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      <ChartContainer config={chartConfig} className="min-h-[280px] w-full">
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={displayData} margin={{ top: 24, right: 12, left: -20, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.22} />
            <XAxis
              dataKey="name"
              stroke="hsl(var(--muted-foreground))"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke="hsl(var(--muted-foreground))"
              fontSize={12}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted) / 0.45)' }}
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                borderColor: 'hsl(var(--border))',
                borderRadius: '6px',
                color: 'hsl(var(--card-foreground))',
                fontSize: '12px',
                fontVariantNumeric: 'tabular-nums',
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)',
              }}
            />
            <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={42}>
              <LabelList content={<RenderBar3DLabel />} />
              {displayData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.isFocused ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'}
                  opacity={entry.isFocused ? 1 : 0.25}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartContainer>

      <div className="pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground font-data tabular-nums">
        <span>Total logged: {totalLogged.toLocaleString()}</span>
        <span>Monthly average: {monthlyAverage}</span>
        <span>
          Peak month: {peakMonth.fullDate} ({peakMonth.total})
        </span>
      </div>
    </div>
  );
}
