'use client';

import { useMemo, useState, useEffect } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  LabelList,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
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

  const { totalLogged, monthlyAverageNum, monthlyAverage, peakMonth } = useMemo(() => {
    const total = fullMonthlyData.reduce((acc, curr) => acc + curr.total, 0);
    const avgNum = fullMonthlyData.length > 0 ? total / fullMonthlyData.length : 0;
    const avg = avgNum.toFixed(1);
    const peak = fullMonthlyData.reduce(
      (best, curr) => (curr.total > best.total ? curr : best),
      fullMonthlyData[0] || { fullDate: '—', name: '—', total: 0 },
    );
    return { totalLogged: total, monthlyAverageNum: avgNum, monthlyAverage: avg, peakMonth: peak };
  }, [fullMonthlyData]);

  const displayData = useMemo(() => {
    if (timelineIndex === null) {
      return fullMonthlyData.map((d) => ({
        ...d,
        isFocused: true,
        isPeak: peakMonth.total > 0 && d.fullDate === peakMonth.fullDate,
        isAboveAvg: d.total >= monthlyAverageNum && d.total > 0,
      }));
    }
    return fullMonthlyData.map((d, i) => ({
      ...d,
      isFocused: i === timelineIndex,
      isPeak: peakMonth.total > 0 && d.fullDate === peakMonth.fullDate,
      isAboveAvg: d.total >= monthlyAverageNum && d.total > 0,
    }));
  }, [fullMonthlyData, timelineIndex, peakMonth.fullDate, peakMonth.total, monthlyAverageNum]);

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
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-border">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-xs text-muted-foreground block">12-Month Total</span>
            <span className="font-display text-lg font-bold tabular-nums text-foreground">
              {totalLogged.toLocaleString()}
            </span>
          </div>
          <div className="h-7 w-px bg-border hidden sm:block" />
          <div>
            <span className="text-xs text-muted-foreground block">Monthly Average</span>
            <span className="font-data text-base font-semibold tabular-nums text-foreground">{monthlyAverage}</span>
          </div>
          <div className="h-7 w-px bg-border hidden sm:block" />
          <div>
            <span className="text-xs text-muted-foreground block">Peak Month</span>
            <span className="font-data text-base font-semibold tabular-nums text-primary">
              {peakMonth.name} ({peakMonth.total})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {timelineIndex !== null && (
            <span className="text-xs font-data font-medium text-foreground bg-muted px-2.5 py-1 rounded-md border border-border">
              {fullMonthlyData[timelineIndex]?.fullDate}: {fullMonthlyData[timelineIndex]?.total}
            </span>
          )}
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
          <BarChart data={displayData} margin={{ top: 24, right: 16, left: -16, bottom: 4 }}>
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
            {monthlyAverageNum > 0 && (
              <ReferenceLine
                y={monthlyAverageNum}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="4 4"
                strokeOpacity={0.65}
                label={{
                  value: `Avg ${monthlyAverage}`,
                  position: 'insideTopRight',
                  fill: 'hsl(var(--muted-foreground))',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
            )}
            <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={42}>
              <LabelList content={<RenderBar3DLabel />} />
              {displayData.map((entry, index) => {
                let fill = 'hsl(var(--muted-foreground))';
                let opacity = 0.42;

                if (timelineIndex !== null) {
                  fill = entry.isFocused ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))';
                  opacity = entry.isFocused ? 1 : 0.25;
                } else if (entry.isPeak) {
                  fill = 'hsl(var(--primary))';
                  opacity = 1;
                } else if (entry.isAboveAvg) {
                  fill = 'hsl(var(--chart-2))';
                  opacity = 0.9;
                }

                return <Cell key={`cell-${index}`} fill={fill} opacity={opacity} />;
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartContainer>

      <div className="pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-primary inline-block" />
            Peak month
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs inline-block" style={{ backgroundColor: 'hsl(var(--chart-2))' }} />
            Above average
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-muted-foreground/45 inline-block" />
            Below average
          </span>
        </div>
        <span className="font-data tabular-nums">
          Peak: {peakMonth.fullDate} ({peakMonth.total})
        </span>
      </div>
    </div>
  );
}
