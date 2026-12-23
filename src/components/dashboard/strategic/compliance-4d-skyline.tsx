'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Table2,
  TrendingDown,
  TrendingUp,
  Unlock,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Campus, Submission, Unit } from '@/lib/types';
import { useUser } from '@/firebase';
import { LedgerNumber, LedgerRule } from '@/components/motion/motion-primitives';
import {
  buildCampusArcNetwork,
  buildCompliance4DDataset,
  getBarTimelineSeries,
  getSkylineBarColor,
  getSkylineStatusLabel,
  getSparklinePaths,
} from './compliance-4d-data';

interface Compliance4DSkylineProps {
  campuses: Campus[];
  units: Unit[];
  submissions: Submission[];
  selectedYear: number;
}

type ViewMode = '3d' | 'arc' | '2d';

type SelectedBarInfo = {
  kind: 'bar' | 'campus';
  campusIndex: number;
  reportIndex?: number;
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

  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [orbitLocked, setOrbitLocked] = useState(true);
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

  // Start on the frame matching selectedYear (preferring latest with data)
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
  const previousFrame = frameIndex > 0 ? dataset.frames[frameIndex - 1] : undefined;

  const arcNetwork = useMemo(() => buildCampusArcNetwork(dataset, activeFrame), [dataset, activeFrame]);

  // Timeline density sparkline for the 4D scrubber
  const sparkline = useMemo(() => {
    const rates = dataset.frames.map((f) => f.averageRate);
    return getSparklinePaths(rates, 420, 40);
  }, [dataset.frames]);

  // Historical series for the click-to-inspect side drawer
  const inspectedSeries = useMemo(() => {
    if (!selectedBar) return [];
    if (selectedBar.kind === 'bar' && selectedBar.reportIndex !== undefined) {
      return getBarTimelineSeries(dataset, selectedBar.campusIndex, selectedBar.reportIndex);
    }
    // Campus aggregate across all 6 EOMS reports
    return dataset.frames.map((frame) => {
      const bars = frame.bars.filter(([c]) => c === selectedBar.campusIndex);
      const completed = bars.reduce((sum, b) => sum + b[3], 0);
      const expected = bars.reduce((sum, b) => sum + b[4], 0);
      return {
        key: frame.key,
        label: frame.label,
        rate: expected > 0 ? Math.round((completed / expected) * 100) : 0,
        completed,
        expected,
      };
    });
  }, [selectedBar, dataset]);

  const inspectedActivePoint = selectedBar && inspectedSeries.length > frameIndex ? inspectedSeries[frameIndex] : null;
  const displayedRate = inspectedActivePoint?.rate ?? selectedBar?.rate ?? 0;
  const displayedCompleted = inspectedActivePoint?.completed ?? selectedBar?.completed ?? 0;
  const displayedExpected = inspectedActivePoint?.expected ?? selectedBar?.expected ?? 0;

  const inspectedDelta = useMemo(() => {
    if (!selectedBar || frameIndex <= 0 || inspectedSeries.length <= frameIndex) return null;
    const curr = inspectedSeries[frameIndex]?.rate ?? 0;
    const prev = inspectedSeries[frameIndex - 1]?.rate ?? 0;
    return curr - prev;
  }, [selectedBar, frameIndex, inspectedSeries]);

  const systemDelta = previousFrame ? activeFrame.averageRate - previousFrame.averageRate : null;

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

  // Initialize & update ECharts-GL 3D scene (Skyline or Arc Network)
  useEffect(() => {
    if (viewMode === '2d' || !chartHostRef.current || !activeFrame) return;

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
        }

        // Rebind click handler cleanly when dataset/viewMode changes
        chartInstanceRef.current.off('click');
        chartInstanceRef.current.on('click', (params: any) => {
          if (params?.seriesType === 'scatter3D' && params?.data?.campusMeta) {
            const meta = params.data.campusMeta;
            setSelectedBar({
              kind: 'campus',
              campusIndex: meta.campusIndex,
              campusLabel: meta.label,
              reportType: 'All 6 EOMS Documents (Campus Aggregate)',
              rate: meta.rate,
              completed: meta.completed,
              expected: meta.expected,
            });
            return;
          }
          const val = params?.data?.value;
          if (!Array.isArray(val) || val.length < 5) return;
          const [cIdx, rIdx, , completed, expected, actualRate] = val;
          setSelectedBar({
            kind: 'bar',
            campusIndex: cIdx,
            reportIndex: rIdx,
            campusLabel: dataset.campusLabels[cIdx] || 'Campus',
            reportType: dataset.reportTypes[rIdx] || 'Report',
            rate: typeof actualRate === 'number' ? actualRate : val[2],
            completed,
            expected,
          });
        });

        const axisTextColor = isDark ? '#cbd5e1' : '#334155';
        const axisLineColor = isDark ? '#334155' : '#cbd5e1';
        const gridLineColor = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.09)';

        let option: Record<string, unknown>;

        if (viewMode === 'arc') {
          // Shopify-BFCM-style glowing 3D Archipelago Arc Network
          const nodeData = arcNetwork.nodes.map((node) => ({
            name: node.label,
            value: [node.x, node.y, Math.max(8, node.rate * 0.45), node.rate, node.completed, node.expected],
            symbolSize: node.isHub ? 24 : Math.max(12, Math.min(20, 10 + Math.round(node.rate / 10))),
            campusMeta: node,
            itemStyle: {
              color: node.isHub ? '#0284c7' : node.color,
              borderColor: '#ffffff',
              borderWidth: node.isHub ? 2.5 : 1.5,
              opacity: 0.96,
            },
            label: {
              show: true,
              position: 'top',
              formatter: `${node.label}\n${node.rate}%`,
              color: '#f8fafc',
              fontSize: 10,
              fontWeight: 700,
              backgroundColor: 'rgba(15, 23, 42, 0.88)',
              borderColor: node.isHub ? '#38bdf8' : node.color,
              borderWidth: 1,
              borderRadius: 6,
              padding: [3, 6],
            },
          }));

          const arcLines = arcNetwork.links.map((link) => ({
            coords: [link.fromCoords, link.toCoords],
            name: link.label,
            lineStyle: {
              color: link.color,
              width: Math.max(1.5, Math.min(4.2, 1.5 + (link.rate / 100) * 2.7)),
              opacity: link.rate === 0 ? 0.35 : 0.9,
              curveness: 0.38,
            },
          }));

          option = {
            backgroundColor: 'transparent',
            animation: !reducedMotion,
            tooltip: {
              trigger: 'item',
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              textStyle: { color: '#f8fafc', fontSize: 12 },
              formatter: (params: any) => {
                if (params?.seriesType === 'scatter3D' && params?.data?.campusMeta) {
                  const m = params.data.campusMeta;
                  return `
                    <div style="font-family: ui-sans-serif, system-ui; min-width: 180px; padding: 2px 4px;">
                      <div style="font-weight: 700; font-size: 12px; margin-bottom: 2px;">${m.label}${m.isHub ? ' (Hub)' : ''}</div>
                      <div style="font-size: 11px; opacity: 0.8; margin-bottom: 6px;">${activeFrame.label}</div>
                      <div style="display:flex; justify-content:space-between; font-variant-numeric: tabular-nums;">
                        <span>Overall Rate</span><strong>${m.rate}%</strong>
                      </div>
                      <div style="display:flex; justify-content:space-between; font-variant-numeric: tabular-nums; font-size: 11px; opacity: 0.85;">
                        <span>Slots</span><span>${m.completed} / ${m.expected}</span>
                      </div>
                    </div>
                  `;
                }
                return `${params?.name || 'Compliance Arc'}`;
              },
            },
            xAxis3D: {
              type: 'value',
              min: -80,
              max: 80,
              axisLine: { show: false },
              axisLabel: { show: false },
              splitLine: { lineStyle: { color: 'rgba(148,163,184,0.12)' } },
              name: '',
            },
            yAxis3D: {
              type: 'value',
              min: -80,
              max: 80,
              axisLine: { show: false },
              axisLabel: { show: false },
              splitLine: { lineStyle: { color: 'rgba(148,163,184,0.12)' } },
              name: '',
            },
            zAxis3D: {
              type: 'value',
              min: 0,
              max: 65,
              axisLine: { show: false },
              axisLabel: { show: false },
              splitLine: { show: false },
              name: '',
            },
            grid3D: {
              boxWidth: 160,
              boxDepth: 160,
              boxHeight: 55,
              viewControl: {
                projection: 'perspective',
                alpha: 34,
                beta: 18,
                distance: 195,
                minDistance: 110,
                maxDistance: 320,
                rotateSensitivity: orbitLocked ? 0 : 1.2,
                zoomSensitivity: orbitLocked ? 0 : 1.0,
                panSensitivity: orbitLocked ? 0 : 0.8,
                autoRotate: !reducedMotion && orbitLocked,
                autoRotateSpeed: 6,
              },
              light: {
                main: { intensity: 1.2, shadow: false },
                ambient: { intensity: 0.65 },
              },
            },
            series: [
              {
                type: 'lines3D',
                coordinateSystem: 'cartesian3D',
                effect: {
                  show: !reducedMotion,
                  constantSpeed: 28,
                  trailWidth: 3.5,
                  trailLength: 0.45,
                  trailOpacity: 0.95,
                },
                blendMode: 'lighter',
                data: arcLines,
              },
              {
                type: 'bar3D',
                name: 'Elevation Pillars',
                barSize: 5,
                shading: 'lambert',
                data: arcNetwork.nodes.map((n) => ({
                  value: [n.x, n.y, Math.max(4, n.rate * 0.45)],
                  itemStyle: { color: n.isHub ? '#0284c7' : n.color, opacity: 0.72 },
                })),
              },
              {
                type: 'scatter3D',
                name: 'Campuses',
                data: nodeData,
              },
            ],
          };
        } else {
          // 3D Compliance Skyline
          const seriesData = activeFrame.bars.map(([cIdx, rIdx, rate, completed, expected]) => ({
            value: [cIdx, rIdx, Math.max(rate, 2), completed, expected, rate],
            itemStyle: {
              color: getSkylineBarColor(rate),
              opacity: rate === 0 ? 0.35 : 0.94,
            },
          }));

          option = {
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
                rotateSensitivity: orbitLocked ? 0 : 1.2,
                zoomSensitivity: orbitLocked ? 0 : 1.0,
                panSensitivity: orbitLocked ? 0 : 0.8,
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
        }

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
  }, [viewMode, activeFrame, arcNetwork, dataset, isDark, reducedMotion, cameraSeed, orbitLocked]);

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
      <CardHeader className="pb-4 border-b border-border flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Box className="h-5 w-5 text-primary" />
            <CardTitle className="font-display text-lg font-bold tracking-tight">
              4D Archipelagic Compliance Skyline
            </CardTitle>
            <Badge variant="outline" className="font-mono text-[10px] font-bold">
              {viewMode === 'arc' ? 'Live Campus Arcs · Hub View' : 'X: Campus · Y: Report · Z: % · T: Cycle'}
            </Badge>
          </div>
          <CardDescription className="text-xs">
            Interactive WebGL compliance elevation &amp; Romblon archipelago arc network across{' '}
            {dataset.campusLabels.length} campuses and 6 ISO 21001 EOMS documents. Click any node, column, or cell to
            inspect its cycle history.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === '3d' ? 'default' : 'ghost'}
              className="h-7 px-2.5 text-[10px] font-bold uppercase tracking-wider gap-1.5"
              onClick={() => setViewMode('3d')}
              disabled={Boolean(webglError)}
            >
              <Box className="h-3.5 w-3.5" /> 3D Skyline
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === 'arc' ? 'default' : 'ghost'}
              className="h-7 px-2.5 text-[10px] font-bold uppercase tracking-wider gap-1.5"
              onClick={() => setViewMode('arc')}
              disabled={Boolean(webglError)}
            >
              <Radio className="h-3.5 w-3.5" /> Arc Network
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === '2d' ? 'default' : 'ghost'}
              className="h-7 px-2.5 text-[10px] font-bold uppercase tracking-wider gap-1.5"
              onClick={() => setViewMode('2d')}
            >
              <Table2 className="h-3.5 w-3.5" /> 2D Matrix
            </Button>
          </div>
          {viewMode !== '2d' && (
            <>
              <Button
                type="button"
                size="sm"
                variant={orbitLocked ? 'outline' : 'secondary'}
                className="h-8 px-2.5 text-[10px] font-bold uppercase tracking-wider gap-1.5"
                onClick={() => setOrbitLocked((l) => !l)}
                title={
                  orbitLocked
                    ? 'Unlock 3D orbit & zoom (locks page scroll over canvas)'
                    : 'Lock camera so page scrolling passes through smoothly'
                }
              >
                {orbitLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {orbitLocked ? 'Scroll Safe' : 'Orbit Live'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-[10px] font-bold uppercase tracking-wider gap-1.5"
                onClick={() => setCameraSeed((s) => s + 1)}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
            </>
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
            <div className="flex items-center justify-center gap-1.5">
              <p className="font-display text-lg font-bold text-foreground">
                <LedgerNumber value={activeFrame?.averageRate || 0} suffix="%" scopeKey={activeFrame?.key} />
              </p>
              {systemDelta !== null && systemDelta !== 0 && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-mono text-[10px] font-bold',
                    systemDelta > 0
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-400',
                  )}
                >
                  {systemDelta > 0 ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
                  {systemDelta > 0 ? `+${systemDelta}` : systemDelta}%
                </span>
              )}
            </div>
          </div>
          <div className="p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Completed Slots</p>
            <p className="font-mono text-sm font-bold text-foreground mt-0.5 tabular-nums">
              {activeFrame?.totalCompleted || 0} / {activeFrame?.totalExpected || 0}
            </p>
          </div>
          <div className="p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Selected Item</p>
            <p className="text-xs font-bold text-foreground mt-0.5 truncate">
              {selectedBar ? `${selectedBar.campusLabel} · ${displayedRate}%` : 'Click any bar / node'}
            </p>
          </div>
        </div>

        {/* Main Stage + Optional Click-to-Inspect Side Panel */}
        <div className={cn('grid', selectedBar ? 'lg:grid-cols-[1fr_320px]' : 'grid-cols-1')}>
          {viewMode !== '2d' ? (
            <div
              className={cn(
                'relative w-full h-[460px]',
                viewMode === 'arc'
                  ? 'bg-[radial-gradient(ellipse_at_center,_#0f2942_0%,_#091322_62%,_#050a14_100%)] text-white'
                  : 'bg-gradient-to-b from-slate-50 via-card to-slate-100/70 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950',
              )}
            >
              <div
                ref={chartHostRef}
                className="w-full h-full"
                aria-label={
                  viewMode === 'arc' ? '4D Romblon Campus Arc Network WebGL Chart' : '4D Compliance Skyline WebGL Chart'
                }
              />

              {/* Scroll-safe vs Orbit hint pill */}
              <div
                className={cn(
                  'absolute top-3 left-3 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold',
                  viewMode === 'arc'
                    ? 'border-sky-400/30 bg-slate-950/85 text-slate-100'
                    : 'border-border bg-card/95 text-muted-foreground',
                )}
              >
                {orbitLocked ? (
                  <>
                    <Lock className="h-3 w-3 text-emerald-500" />
                    <span>Page scroll unlocked · click &ldquo;Scroll Safe&rdquo; to orbit/zoom</span>
                  </>
                ) : (
                  <>
                    <Unlock className="h-3 w-3 text-amber-500" />
                    <span>Orbit live · drag to rotate, wheel to zoom</span>
                  </>
                )}
              </div>

              {/* Legend */}
              <div
                className={cn(
                  'absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-lg border px-3 py-1.5 text-[10px] font-semibold',
                  viewMode === 'arc'
                    ? 'border-slate-700 bg-slate-950/90 text-slate-100'
                    : 'border-border bg-card/95 text-foreground',
                )}
              >
                {viewMode === 'arc' && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0284c7]" /> Main Hub
                  </span>
                )}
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
                      <TableCell className="text-xs font-bold whitespace-nowrap">
                        <button
                          type="button"
                          className="hover:text-primary hover:underline text-left"
                          onClick={() => {
                            const campusBars = activeFrame?.bars.filter(([c]) => c === cIdx) || [];
                            const completed = campusBars.reduce((sum, b) => sum + b[3], 0);
                            const expected = campusBars.reduce((sum, b) => sum + b[4], 0);
                            setSelectedBar({
                              kind: 'campus',
                              campusIndex: cIdx,
                              campusLabel,
                              reportType: 'All 6 EOMS Documents (Campus Aggregate)',
                              rate: expected > 0 ? Math.round((completed / expected) * 100) : 0,
                              completed,
                              expected,
                            });
                          }}
                        >
                          {campusLabel}
                        </button>
                      </TableCell>
                      {dataset.reportLabels.map((_, rIdx) => {
                        const bar = activeFrame?.bars.find(([c, r]) => c === cIdx && r === rIdx);
                        const rate = bar ? bar[2] : 0;
                        const completed = bar ? bar[3] : 0;
                        const expected = bar ? bar[4] : 0;
                        const isSelected =
                          selectedBar?.kind === 'bar' &&
                          selectedBar.campusIndex === cIdx &&
                          selectedBar.reportIndex === rIdx;
                        return (
                          <TableCell key={rIdx} className="text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedBar({
                                  kind: 'bar',
                                  campusIndex: cIdx,
                                  reportIndex: rIdx,
                                  campusLabel,
                                  reportType: dataset.reportTypes[rIdx] || 'Report',
                                  rate,
                                  completed,
                                  expected,
                                })
                              }
                              className={cn(
                                'inline-flex flex-col items-center rounded-md px-2 py-1 text-[10px] font-mono font-bold tabular-nums text-white min-w-[54px] transition-transform hover:scale-105',
                                isSelected && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
                              )}
                              style={{ backgroundColor: getSkylineBarColor(rate) }}
                              title={`Inspect ${campusLabel} · ${dataset.reportTypes[rIdx]} (${completed}/${expected})`}
                            >
                              <span>{rate}%</span>
                              <span className="text-[9px] font-normal opacity-90">
                                {completed}/{expected}
                              </span>
                            </button>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Click-to-Inspect Side Panel (Solid high-contrast card surface) */}
          {selectedBar && (
            <aside className="border-t lg:border-t-0 lg:border-l border-border bg-card p-4 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Node Inspector · {activeFrame?.label}
                  </p>
                  <h4 className="font-display text-base font-bold text-foreground truncate">
                    {selectedBar.campusLabel}
                  </h4>
                  <p className="text-xs text-muted-foreground leading-snug mt-0.5">{selectedBar.reportType}</p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 shrink-0"
                  onClick={() => setSelectedBar(null)}
                  aria-label="Close inspector"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="rounded-lg border border-border bg-muted/30 p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Completion</p>
                  <p className="font-display text-2xl font-bold tabular-nums text-foreground">{displayedRate}%</p>
                  <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {displayedCompleted} / {displayedExpected} units
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px] font-bold',
                      displayedRate >= 80
                        ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                        : displayedRate >= 50
                          ? 'border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'border-rose-500/40 text-rose-700 dark:text-rose-400',
                    )}
                  >
                    {getSkylineStatusLabel(displayedRate)}
                  </Badge>
                  {inspectedDelta !== null && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-0.5 font-mono text-[10px] font-bold',
                        inspectedDelta > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : inspectedDelta < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-muted-foreground',
                      )}
                    >
                      {inspectedDelta > 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : inspectedDelta < 0 ? (
                        <TrendingDown className="h-3 w-3" />
                      ) : null}
                      {inspectedDelta > 0 ? `+${inspectedDelta}%` : `${inspectedDelta}%`} vs prev cycle
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Historical Cycle Progression
                </p>
                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
                  {inspectedSeries.map((pt, idx) => (
                    <button
                      key={pt.key}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setFrameIndex(idx);
                      }}
                      className={cn(
                        'w-full rounded-md border px-2.5 py-1.5 text-left transition-colors',
                        idx === frameIndex
                          ? 'border-primary bg-primary/10'
                          : 'border-border bg-background hover:border-primary/40',
                      )}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                        <span className="font-semibold text-foreground">{pt.label}</span>
                        <span className="font-bold tabular-nums text-foreground">
                          {pt.rate}% ({pt.completed}/{pt.expected})
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(pt.rate, pt.rate > 0 ? 4 : 0)}%`,
                            backgroundColor: getSkylineBarColor(pt.rate),
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* 4th Dimension Time Scrubber with Density Sparkline */}
        <div className="border-t border-border bg-muted/25 px-4 py-3 space-y-2.5">
          {dataset.frames.length > 1 && (
            <div className="w-full rounded-lg border border-border bg-card px-3 py-1.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                  Compliance Density Sparkline (Click any peak to jump in time)
                </span>
                <span className="font-mono text-[10px] font-bold text-foreground">
                  {activeFrame?.label} · {activeFrame?.averageRate}%
                </span>
              </div>
              <svg
                viewBox="0 0 420 40"
                className="w-full h-10 overflow-visible"
                role="img"
                aria-label="Timeline compliance density sparkline"
              >
                <defs>
                  <linearGradient id="skylineSparkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1B6535" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#1B6535" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path d={sparkline.areaPath} fill="url(#skylineSparkGrad)" />
                <path d={sparkline.linePath} fill="none" stroke="#1B6535" strokeWidth="2" strokeLinejoin="round" />
                {sparkline.points.map((pt, idx) => {
                  const isActive = idx === frameIndex;
                  return (
                    <g
                      key={dataset.frames[idx]?.key || idx}
                      className="cursor-pointer"
                      onClick={() => {
                        setIsPlaying(false);
                        setFrameIndex(idx);
                      }}
                    >
                      <title>
                        {dataset.frames[idx]?.label}: {pt.value}%
                      </title>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5 : 3.2}
                        fill={isActive ? '#D4AF37' : getSkylineBarColor(pt.value)}
                        stroke="#ffffff"
                        strokeWidth={isActive ? 2 : 1.2}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
        </div>
      </CardContent>
    </Card>
  );
}
