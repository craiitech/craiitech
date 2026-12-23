'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Box, Pause, Play, RotateCcw, Table2, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Campus, Submission, Unit } from '@/lib/types';
import { useUser } from '@/firebase';
import { LedgerNumber, LedgerRule } from '@/components/motion/motion-primitives';
import { buildCompliance4DDataset, getSkylineBarColor, getSkylineStatusLabel } from './compliance-4d-data';

interface Compliance4DSkylineProps {
  campuses: Campus[];
  units: Unit[];
  submissions: Submission[];
  selectedYear: number;
}

type SelectedBarInfo = {
  campusLabel: string;
  reportType: string;
  rate: number;
  completed: number;
  expected: number;
};

export function Compliance4DSkyline({ campuses, units, submissions, selectedYear }: Compliance4DSkylineProps) {
  const { userProfile } = useUser();
  const reducedMotion = Boolean(userProfile?.accessibility?.reducedMotion);

  const chartHostRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<any>(null);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedBar, setSelectedBar] = useState<SelectedBarInfo | null>(null);
  const [cameraSeed, setCameraSeed] = useState(0);

  const dataset = useMemo(
    () =>
      buildCompliance4DDataset({
        campuses,
        units,
        submissions,
        fallbackYear: selectedYear,
      }),
    [campuses, units, submissions, selectedYear],
  );

  // Start on the frame matching selectedYear (preferring 'first' cycle if empty? pick latest with data or first of selectedYear)
  const defaultFrameIndex = useMemo(() => {
    const idx = dataset.frames.findIndex((f) => f.year === selectedYear && f.totalCompleted > 0);
    if (idx >= 0) return idx;
    const yearIdx = dataset.frames.findIndex((f) => f.year === selectedYear);
    return yearIdx >= 0 ? yearIdx : Math.max(0, dataset.frames.length - 1);
  }, [dataset.frames, selectedYear]);

  const [frameIndex, setFrameIndex] = useState(defaultFrameIndex);

  useEffect(() => {
    setFrameIndex((prev) => (prev >= dataset.frames.length ? defaultFrameIndex : prev));
  }, [dataset.frames.length, defaultFrameIndex]);

  // Play / Pause the 4th dimension (Time: Year × Cycle)
  useEffect(() => {
    if (!isPlaying || dataset.frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % dataset.frames.length);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [isPlaying, dataset.frames.length]);

  const activeFrame = dataset.frames[frameIndex] || dataset.frames[0];

  // Detect dark mode dynamically for axis/label contrast
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const check = () => setIsDark(document.documentElement.classList.contains('dark'));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Initialize & update ECharts-GL 3D scene
  useEffect(() => {
    if (viewMode !== '3d' || !chartHostRef.current || !activeFrame) return;

    let disposed = false;

    const initAndRender = async () => {
      try {
        const echarts = await import('echarts');
        await import('echarts-gl');

        if (disposed || !chartHostRef.current) return;

        if (!chartInstanceRef.current) {
          chartInstanceRef.current = echarts.init(chartHostRef.current, undefined, {
            renderer: 'canvas',
          });
          chartInstanceRef.current.on('click', (params: any) => {
            const val = params?.data?.value;
            if (!Array.isArray(val) || val.length < 5) return;
            const [cIdx, rIdx, rate, completed, expected] = val;
            setSelectedBar({
              campusLabel: dataset.campusLabels[cIdx] || 'Campus',
              reportType: dataset.reportTypes[rIdx] || 'Report',
              rate,
              completed,
              expected,
            });
          });
        }

        const axisTextColor = isDark ? '#cbd5e1' : '#334155';
        const axisLineColor = isDark ? '#334155' : '#cbd5e1';
        const gridLineColor = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.09)';

        const seriesData = activeFrame.bars.map(([cIdx, rIdx, rate, completed, expected]) => ({
          value: [cIdx, rIdx, Math.max(rate, 2), completed, expected, rate],
          itemStyle: {
            color: getSkylineBarColor(rate),
            opacity: rate === 0 ? 0.35 : 0.94,
          },
        }));

        const option = {
          backgroundColor: 'transparent',
          animation: !reducedMotion,
          animationDurationUpdate: reducedMotion ? 0 : 620,
          animationEasingUpdate: 'cubicOut',
          tooltip: {
            trigger: 'item',
            backgroundColor: isDark ? '#0f172a' : '#ffffff',
            borderColor: isDark ? '#334155' : '#e2e8f0',
            textStyle: { color: isDark ? '#f8fafc' : '#0f172a', fontSize: 12 },
            formatter: (params: any) => {
              const val = params?.data?.value;
              if (!Array.isArray(val)) return '';
              const [cIdx, rIdx, , completed, expected, actualRate] = val;
              const campus = dataset.campusLabels[cIdx] || 'Campus';
              const report = dataset.reportTypes[rIdx] || 'Report';
              const status = getSkylineStatusLabel(actualRate);
              return `
                <div style="font-family: ui-sans-serif, system-ui; min-width: 190px; padding: 2px 4px;">
                  <div style="font-weight: 700; font-size: 12px; margin-bottom: 2px;">${campus}</div>
                  <div style="font-size: 11px; opacity: 0.78; margin-bottom: 6px;">${report}</div>
                  <div style="display:flex; justify-content:space-between; font-variant-numeric: tabular-nums; font-size: 12px;">
                    <span>Completion</span><strong>${actualRate}%</strong>
                  </div>
                  <div style="display:flex; justify-content:space-between; font-variant-numeric: tabular-nums; font-size: 11px; opacity: 0.85;">
                    <span>Units</span><span>${completed} / ${expected}</span>
                  </div>
                  <div style="margin-top: 4px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;">
                    ${status} · ${activeFrame.label}
                  </div>
                </div>
              `;
            },
          },
          xAxis3D: {
            type: 'category',
            name: 'Campus',
            data: dataset.campusLabels,
            axisLabel: { color: axisTextColor, fontSize: 10, interval: 0, margin: 10 },
            axisLine: { lineStyle: { color: axisLineColor, width: 1 } },
            nameTextStyle: { color: axisTextColor, fontSize: 11, fontWeight: 700 },
          },
          yAxis3D: {
            type: 'category',
            name: 'EOMS Report',
            data: dataset.reportLabels,
            axisLabel: { color: axisTextColor, fontSize: 10, interval: 0, margin: 10 },
            axisLine: { lineStyle: { color: axisLineColor, width: 1 } },
            nameTextStyle: { color: axisTextColor, fontSize: 11, fontWeight: 700 },
          },
          zAxis3D: {
            type: 'value',
            name: '%',
            min: 0,
            max: 100,
            axisLabel: { color: axisTextColor, fontSize: 10, formatter: '{value}%' },
            axisLine: { lineStyle: { color: axisLineColor, width: 1 } },
            splitLine: { lineStyle: { color: gridLineColor } },
            nameTextStyle: { color: axisTextColor, fontSize: 11, fontWeight: 700 },
          },
          grid3D: {
            boxWidth: Math.max(120, dataset.campusLabels.length * 19),
            boxDepth: 96,
            boxHeight: 72,
            environment: 'auto',
            viewControl: {
              projection: 'perspective',
              alpha: 26,
              beta: 38,
              distance: 215,
              minDistance: 120,
              maxDistance: 360,
              rotateSensitivity: 1.2,
              zoomSensitivity: 1.0,
              autoRotate: false,
            },
            light: {
              main: { intensity: 1.15, shadow: true, alpha: 42, beta: 36 },
              ambient: { intensity: 0.42 },
            },
            axisPointer: {
              lineStyle: { color: '#D4AF37', width: 1.5 },
              label: { show: false },
            },
          },
          series: [
            {
              type: 'bar3D',
              name: activeFrame.label,
              data: seriesData,
              shading: 'lambert',
              bevelSize: 0.08,
              bevelSmoothness: 2,
              barSize: 10,
              emphasis: {
                itemStyle: { color: '#D4AF37' },
                label: { show: false },
              },
            },
          ],
        };

        chartInstanceRef.current.setOption(option, { notMerge: true });
        setWebglError(null);
      } catch (err) {
        console.error('4D WebGL initialization failed:', err);
        if (!disposed) {
          setWebglError('WebGL 3D view is unavailable in this browser. Showing the 2D Matrix instead.');
          setViewMode('2d');
        }
      }
    };

    initAndRender();

    const handleResize = () => {
      chartInstanceRef.current?.resize();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
    };
  }, [viewMode, activeFrame, dataset, isDark, reducedMotion, cameraSeed]);

  // Clean up WebGL instance on unmount or switch to 2D
  useEffect(() => {
    if (viewMode === '2d' && chartInstanceRef.current) {
      chartInstanceRef.current.dispose();
      chartInstanceRef.current = null;
    }
    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
    };
  }, [viewMode]);

  return (
    <Card className="overflow-hidden border border-border bg-card shadow-sm">
      <LedgerRule />
      <CardHeader className="pb-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            <CardTitle className="font-display text-lg font-bold tracking-tight">
              4D Archipelagic Compliance Skyline
            </CardTitle>
            <Badge variant="outline" className="font-mono text-[10px] font-bold">
              X: Campus · Y: Report · Z: % · T: Cycle
            </Badge>
          </div>
          <CardDescription className="text-xs">
            Interactive WebGL compliance elevation across {dataset.campusLabels.length} campuses and 6 ISO 21001 EOMS
            documents, scrubbed over time. Drag to orbit, scroll to zoom, click any column to inspect.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === '3d' ? 'default' : 'ghost'}
              className="h-7 px-3 text-[10px] font-bold uppercase tracking-wider gap-1.5"
              onClick={() => setViewMode('3d')}
              disabled={Boolean(webglError)}
            >
              <Box className="h-3.5 w-3.5" /> 3D Skyline
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === '2d' ? 'default' : 'ghost'}
              className="h-7 px-3 text-[10px] font-bold uppercase tracking-wider gap-1.5"
              onClick={() => setViewMode('2d')}
            >
              <Table2 className="h-3.5 w-3.5" /> 2D Matrix
            </Button>
          </div>
          {viewMode === '3d' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-3 text-[10px] font-bold uppercase tracking-wider gap-1.5"
              onClick={() => setCameraSeed((s) => s + 1)}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset View
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {webglError && (
          <div className="mx-4 mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">
            {webglError}
          </div>
        )}

        {/* Frame Telemetry Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border border-b border-border bg-muted/20">
          <div className="p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Active Period</p>
            <p className="font-mono text-sm font-bold text-foreground mt-0.5">{activeFrame?.label || '—'}</p>
          </div>
          <div className="p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
              System Compliance
            </p>
            <p className="font-display text-lg font-bold text-foreground">
              <LedgerNumber value={activeFrame?.averageRate || 0} suffix="%" scopeKey={activeFrame?.key} />
            </p>
          </div>
          <div className="p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Completed Slots</p>
            <p className="font-mono text-sm font-bold text-foreground mt-0.5 tabular-nums">
              {activeFrame?.totalCompleted || 0} / {activeFrame?.totalExpected || 0}
            </p>
          </div>
          <div className="p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Selected Bar</p>
            <p className="text-xs font-bold text-foreground mt-0.5 truncate">
              {selectedBar ? `${selectedBar.campusLabel} · ${selectedBar.rate}%` : 'Click any column'}
            </p>
          </div>
        </div>

        {/* Main Stage: 3D WebGL Canvas or 2D Matrix Fallback */}
        {viewMode === '3d' ? (
          <div className="relative w-full h-[460px] bg-gradient-to-b from-slate-50 via-card to-slate-100/70 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
            <div ref={chartHostRef} className="w-full h-full" aria-label="4D Compliance Skyline WebGL Chart" />
            {selectedBar && (
              <div className="absolute top-3 right-3 max-w-xs rounded-lg border border-border bg-card/95 backdrop-blur-sm p-3 shadow-md text-xs space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-bold text-foreground">{selectedBar.campusLabel}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px] font-bold',
                      selectedBar.rate >= 80
                        ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                        : selectedBar.rate >= 50
                          ? 'border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'border-rose-500/40 text-rose-700 dark:text-rose-400',
                    )}
                  >
                    {getSkylineStatusLabel(selectedBar.rate)}
                  </Badge>
                </div>
                <p className="text-muted-foreground">{selectedBar.reportType}</p>
                <p className="font-mono font-bold tabular-nums text-foreground">
                  {selectedBar.rate}% ({selectedBar.completed} / {selectedBar.expected} units)
                </p>
              </div>
            )}
            {/* Legend */}
            <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card/90 backdrop-blur-sm px-3 py-1.5 text-[10px] font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#1B6535]" /> 80–100% On Track
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#D4AF37]" /> 50–79% Developing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#BE123C]" /> 1–49% Needs Action
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#94a3b8]" /> 0% No Data
              </span>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto p-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] font-bold uppercase">Campus</TableHead>
                  {dataset.reportLabels.map((label) => (
                    <TableHead key={label} className="text-[10px] font-bold uppercase text-center">
                      {label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {dataset.campusLabels.map((campusLabel, cIdx) => (
                  <TableRow key={dataset.campusIds[cIdx]}>
                    <TableCell className="text-xs font-bold whitespace-nowrap">{campusLabel}</TableCell>
                    {dataset.reportLabels.map((_, rIdx) => {
                      const bar = activeFrame?.bars.find(([c, r]) => c === cIdx && r === rIdx);
                      const rate = bar ? bar[2] : 0;
                      const completed = bar ? bar[3] : 0;
                      const expected = bar ? bar[4] : 0;
                      return (
                        <TableCell key={rIdx} className="text-center">
                          <span
                            className="inline-flex flex-col items-center rounded-md px-2 py-1 text-[10px] font-mono font-bold tabular-nums text-white min-w-[54px]"
                            style={{ backgroundColor: getSkylineBarColor(rate) }}
                            title={`${completed} / ${expected} units`}
                          >
                            <span>{rate}%</span>
                            <span className="text-[9px] font-normal opacity-90">
                              {completed}/{expected}
                            </span>
                          </span>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {/* 4th Dimension Time Scrubber Controls */}
        <div className="border-t border-border bg-muted/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              onClick={() => setFrameIndex((i) => (i - 1 + dataset.frames.length) % dataset.frames.length)}
              disabled={dataset.frames.length <= 1}
              aria-label="Previous cycle"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 px-3 text-[10px] font-bold uppercase tracking-wider gap-1.5"
              onClick={() => setIsPlaying((p) => !p)}
              disabled={dataset.frames.length <= 1}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play Timeline'}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              onClick={() => setFrameIndex((i) => (i + 1) % dataset.frames.length)}
              disabled={dataset.frames.length <= 1}
              aria-label="Next cycle"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex-1 flex flex-wrap items-center gap-1.5 justify-start sm:justify-end">
            {dataset.frames.map((frame, idx) => (
              <button
                key={frame.key}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setFrameIndex(idx);
                }}
                className={cn(
                  'rounded-md border px-2.5 py-1 font-mono text-[10px] font-bold transition-colors',
                  idx === frameIndex
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground hover:border-primary/40',
                )}
              >
                {frame.label}
              </button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
