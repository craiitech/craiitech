'use client';

import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import type { Submission, Cycle, Unit } from '@/lib/types';
import { TOTAL_REQUIRED_SUBMISSIONS_PER_UNIT } from '@/lib/constants';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import { Activity } from 'lucide-react';

interface ComplianceOverTimeProps {
  allSubmissions: Submission[] | null;
  allCycles: Cycle[] | null;
  allUnits: Unit[] | null;
}

export function ComplianceOverTime({ allSubmissions, allCycles, allUnits }: ComplianceOverTimeProps) {
  const chartData = useMemo(() => {
    if (!allSubmissions || !allCycles || !allUnits) return [];

    const cyclesByYear = allCycles.reduce(
      (acc, cycle) => {
        if (!acc[cycle.year]) {
          acc[cycle.year] = [];
        }
        acc[cycle.year].push(cycle);
        return acc;
      },
      {} as Record<number, Cycle[]>,
    );

    const data = Object.entries(cyclesByYear).map(([year]) => {
      const yearNum = Number(year);
      const totalRequired = allUnits.length * TOTAL_REQUIRED_SUBMISSIONS_PER_UNIT;

      const yearSubmissions = allSubmissions.filter((s) => s.year === yearNum);
      const uniqueSubmissions = new Set(yearSubmissions.map((s) => `${s.unitId}-${s.reportType}-${s.cycleId}`));

      const completionRate = totalRequired > 0 ? (uniqueSubmissions.size / totalRequired) * 100 : 0;

      return {
        year,
        'Completion Rate': parseFloat(completionRate.toFixed(2)),
      };
    });

    return data.sort((a, b) => Number(a.year) - Number(b.year));
  }, [allSubmissions, allCycles, allUnits]);

  const latestPoint = chartData[chartData.length - 1];
  const previousPoint = chartData.length >= 2 ? chartData[chartData.length - 2] : null;
  const deltaPoints =
    latestPoint && previousPoint
      ? (latestPoint['Completion Rate'] - previousPoint['Completion Rate']).toFixed(1)
      : null;

  return (
    <Card>
      <CardHeader className="border-b border-border py-4">
        <CardTitle>Compliance Over Time</CardTitle>
        <CardDescription>
          Year-over-year submission completion rate across {allUnits?.length ?? 0} university units.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        {chartData.length > 0 ? (
          <ChartContainer config={{}} className="h-[290px] w-full">
            <ResponsiveContainer>
              <LineChart data={chartData} margin={{ top: 24, right: 24, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.22} />
                <XAxis
                  dataKey="year"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                />
                <YAxis
                  unit="%"
                  domain={[0, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                />
                <Tooltip content={<ChartTooltipContent />} />
                <Line
                  type="monotone"
                  dataKey="Completion Rate"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: 'hsl(var(--primary))', stroke: 'hsl(var(--card))', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: 'hsl(var(--primary))' }}
                >
                  <LabelList
                    dataKey="Completion Rate"
                    position="top"
                    offset={10}
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      fill: 'hsl(var(--foreground))',
                      fontFamily: 'var(--font-data), sans-serif',
                    }}
                    formatter={(v: number) => `${v}%`}
                  />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </ChartContainer>
        ) : (
          <div className="h-[280px] flex flex-col items-center justify-center text-muted-foreground gap-2">
            <Activity className="h-8 w-8 opacity-35" />
            <p className="text-sm font-medium">No multi-year cycle data recorded yet.</p>
          </div>
        )}
      </CardContent>
      {latestPoint && (
        <CardFooter className="border-t border-border py-3 px-6 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground font-data tabular-nums">
          <span>
            Latest ({latestPoint.year}): <strong className="text-foreground">{latestPoint['Completion Rate']}%</strong>
          </span>
          {deltaPoints !== null && previousPoint && (
            <span>
              Change vs {previousPoint.year}: {Number(deltaPoints) >= 0 ? `+${deltaPoints}` : deltaPoints} pts
            </span>
          )}
        </CardFooter>
      )}
    </Card>
  );
}
