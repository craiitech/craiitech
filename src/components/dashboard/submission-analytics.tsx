'use client';
import { useMemo } from 'react';
import type { Submission, Unit, User as AppUser } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LabelList,
  ReferenceLine,
} from 'recharts';
import { Skeleton } from '../ui/skeleton';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from '@/firebase/firestore-wrapper';
import type { Campus } from '@/lib/types';
import { ChartContainer, ChartTooltipContent } from '../ui/chart';
import { Activity, Timer, ShieldCheck } from 'lucide-react';
import { submissionTypes } from '@/lib/constants';

import { Chart3DDefs, RenderBar3DLabel, RenderPie3DLabel } from '@/components/ui/chart-3d-defs';

interface SubmissionAnalyticsProps {
  allSubmissions: Submission[] | null;
  allUnits: Unit[] | null;
  isLoading: boolean;
  isAdmin: boolean;
  userProfile: AppUser | null;
  selectedYear: number;
}

const STATUS_COLORS: Record<string, string> = {
  approved: '#1B6535',
  submitted: '#3b5b8c',
  rejected: '#c2414b',
};

const REPORT_TYPE_COLORS: Record<string, string> = {
  'Operational Plan': '#3b5b8c',
  'Quality Objectives Monitoring': '#3a7ca5',
  'Risk and Opportunity Registry': '#c99316',
  'Risk and Opportunity Action Plan': '#5c6784',
  'Needs and Expectation of Interested Parties': '#2a827d',
  'SWOT Analysis': '#1B6535',
};

const EFFICIENCY_COLORS: Record<string, string> = {
  'Rev 00 (Initial)': '#1B6535',
  'Rev 01 (Corrected)': '#c99316',
  'Rev 02+ (Complex)': '#c2414b',
};

export function SubmissionAnalytics({
  allSubmissions,
  allUnits,
  isLoading,
  isAdmin,
  userProfile,
  selectedYear,
}: SubmissionAnalyticsProps) {
  const firestore = useFirestore();
  const campusesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'campuses') : null), [firestore]);
  const { data: allCampuses, isLoading: isLoadingCampuses } = useCollection<Campus>(campusesQuery);

  const yearSubmissions = useMemo(() => {
    if (!allSubmissions) return [];
    return allSubmissions.filter((s) => s.year === selectedYear);
  }, [allSubmissions, selectedYear]);

  const submissionStatusData = useMemo(() => {
    if (!yearSubmissions) return [];
    const statusCounts = yearSubmissions.reduce(
      (acc, submission) => {
        const name =
          submission.statusId === 'submitted'
            ? 'Awaiting Approval'
            : submission.statusId.charAt(0).toUpperCase() + submission.statusId.slice(1);
        acc[name] = (acc[name] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    return Object.entries(statusCounts)
      .map(([name, value]) => ({
        name,
        value,
        statusId: name.toLowerCase().replace('awaiting approval', 'submitted'),
        share: yearSubmissions.length > 0 ? Math.round((value / yearSubmissions.length) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [yearSubmissions]);

  const submissionsByHierarchyData = useMemo(() => {
    if (!yearSubmissions) return [];

    if (isAdmin && allCampuses) {
      const campusMap = new Map(allCampuses.map((c) => [c.id, c.name]));
      const campusCounts = yearSubmissions.reduce(
        (acc, submission) => {
          const campusName = campusMap.get(submission.campusId) || 'Unknown Campus';
          acc[campusName] = (acc[campusName] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      );
      return Object.entries(campusCounts)
        .map(([name, total]) => ({ name, total }))
        .sort((a, b) => b.total - a.total);
    } else if (allUnits && userProfile?.campusId) {
      const campusUnits = allUnits.filter((u) => u.campusIds?.includes(userProfile.campusId));
      const unitMap = new Map(campusUnits.map((u) => [u.id, u.name]));
      const unitCounts = yearSubmissions.reduce(
        (acc, submission) => {
          if (unitMap.has(submission.unitId)) {
            const unitName = submission.unitName || 'Unknown Unit';
            acc[unitName] = (acc[unitName] || 0) + 1;
          }
          return acc;
        },
        {} as Record<string, number>,
      );
      return Object.entries(unitCounts)
        .map(([name, total]) => ({ name, total }))
        .sort((a, b) => b.total - a.total);
    }
    return [];
  }, [yearSubmissions, allCampuses, allUnits, isAdmin, userProfile]);

  const avgHierarchyVolume = useMemo(() => {
    if (submissionsByHierarchyData.length === 0) return 0;
    const sum = submissionsByHierarchyData.reduce((acc, d) => acc + d.total, 0);
    return Math.round(sum / submissionsByHierarchyData.length);
  }, [submissionsByHierarchyData]);

  const topContributor = submissionsByHierarchyData[0];

  const submissionsByReportTypeData = useMemo(() => {
    if (!yearSubmissions) return [];

    const reportTypeCounts = yearSubmissions.reduce(
      (acc, submission) => {
        acc[submission.reportType] = (acc[submission.reportType] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    return submissionTypes.map((type) => ({
      name: type,
      total: reportTypeCounts[type] || 0,
    }));
  }, [yearSubmissions]);

  const topReportType = useMemo(() => {
    if (submissionsByReportTypeData.length === 0) return null;
    return submissionsByReportTypeData.reduce(
      (best, curr) => (curr.total > best.total ? curr : best),
      submissionsByReportTypeData[0],
    );
  }, [submissionsByReportTypeData]);

  const efficiencyData = useMemo(() => {
    if (!yearSubmissions) return [];

    const revisionCounts = {
      'Rev 00 (Initial)': 0,
      'Rev 01 (Corrected)': 0,
      'Rev 02+ (Complex)': 0,
    };

    yearSubmissions.forEach((s) => {
      if (s.revision === 0) revisionCounts['Rev 00 (Initial)']++;
      else if (s.revision === 1) revisionCounts['Rev 01 (Corrected)']++;
      else revisionCounts['Rev 02+ (Complex)']++;
    });

    return Object.entries(revisionCounts).map(([name, count]) => ({ name, count }));
  }, [yearSubmissions]);

  const initialSubmissionShare = useMemo(() => {
    const rev0Count = efficiencyData[0]?.count ?? 0;
    return yearSubmissions.length > 0 ? Math.round((rev0Count / yearSubmissions.length) * 100) : 0;
  }, [efficiencyData, yearSubmissions.length]);

  // First-Time-Right accuracy (% of approved submissions completed on Rev 00)
  const { accuracyScoreData, firstTimeRightPct, approvedCount } = useMemo(() => {
    const approved = yearSubmissions.filter((s) => s.statusId === 'approved');
    if (approved.length === 0) return { accuracyScoreData: [], firstTimeRightPct: 0, approvedCount: 0 };
    const firstTimeRight = approved.filter((s) => s.revision === 0).length;
    const correctionsNeeded = approved.length - firstTimeRight;
    const pct = Math.round((firstTimeRight / approved.length) * 100);

    return {
      accuracyScoreData: [
        { name: 'First-Time-Right', value: firstTimeRight, color: '#1B6535' },
        { name: 'Corrected Success', value: correctionsNeeded, color: '#3a7ca5' },
      ],
      firstTimeRightPct: pct,
      approvedCount: approved.length,
    };
  }, [yearSubmissions]);

  if (isLoading || isLoadingCampuses) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[...Array(3)].map((_, i) => (
          <Card key={i} className="h-[400px]">
            <Skeleton className="h-full w-full" />
          </Card>
        ))}
      </div>
    );
  }

  if (yearSubmissions.length === 0) {
    return (
      <div className="py-20 text-center border rounded-xl border-dashed bg-muted/5">
        <Activity className="h-12 w-12 mx-auto text-muted-foreground opacity-20 mb-4" />
        <p className="text-xl font-black text-muted-foreground uppercase tracking-widest">NO DATA YET!</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Chart3DDefs idPrefix="sub3d" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Lifecycle Status */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border bg-muted/20 py-4">
            <CardTitle>Lifecycle Status</CardTitle>
            <CardDescription>Workflow distribution for AY {selectedYear}.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5 flex-1 flex flex-col justify-between gap-4">
            <div className="relative flex items-center justify-center">
              <ChartContainer config={{}} className="h-[205px] w-full">
                <ResponsiveContainer>
                  <PieChart>
                    <RechartsTooltip content={<ChartTooltipContent hideLabel />} />
                    <Pie
                      data={submissionStatusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                      label={RenderPie3DLabel}
                      labelLine={false}
                    >
                      {submissionStatusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.statusId] || '#94a3b8'} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-2xl font-bold tabular-nums text-foreground">
                  {yearSubmissions.length}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">Total</span>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-border pt-3">
              {submissionStatusData.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-muted-foreground">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: STATUS_COLORS[item.statusId] || '#94a3b8' }}
                    />
                    <span className="text-foreground font-medium">{item.name}</span>
                  </span>
                  <span className="font-data tabular-nums font-semibold text-foreground">
                    {item.value} <span className="text-muted-foreground font-normal">({item.share}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            Total logged in AY {selectedYear}: {yearSubmissions.length.toLocaleString()}
          </CardFooter>
        </Card>

        {/* Card 2: First-Time-Right Verification Score */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border bg-muted/20 py-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <CardTitle>First-Time-Right Accuracy</CardTitle>
              </div>
              {approvedCount > 0 && (
                <Badge variant="outline" className="font-data text-xs font-semibold tabular-nums bg-background">
                  {firstTimeRightPct}% Rev 00
                </Badge>
              )}
            </div>
            <CardDescription>Approved submissions completed with zero revisions.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5 flex-1 flex flex-col justify-between gap-4">
            {accuracyScoreData.length > 0 ? (
              <>
                <div className="relative flex items-center justify-center">
                  <ChartContainer config={{}} className="h-[205px] w-full">
                    <ResponsiveContainer>
                      <PieChart>
                        <RechartsTooltip content={<ChartTooltipContent hideLabel />} />
                        <Pie
                          data={accuracyScoreData}
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={80}
                          paddingAngle={3}
                          dataKey="value"
                          label={RenderPie3DLabel}
                          labelLine={false}
                        >
                          {accuracyScoreData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-2xl font-bold tabular-nums text-primary">
                      {firstTimeRightPct}%
                    </span>
                    <span className="text-[11px] font-medium text-muted-foreground">Zero Rework</span>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-border pt-3">
                  {accuracyScoreData.map((entry) => {
                    const pct = approvedCount > 0 ? Math.round((entry.value / approvedCount) * 100) : 0;
                    return (
                      <div key={entry.name} className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ backgroundColor: entry.color }} />
                          <span className="text-foreground font-medium">{entry.name}</span>
                        </span>
                        <span className="font-data tabular-nums font-semibold text-foreground">
                          {entry.value} <span className="text-muted-foreground font-normal">({pct}%)</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
                No approved submissions recorded for AY {selectedYear}.
              </div>
            )}
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            {approvedCount} approved submissions evaluated.
          </CardFooter>
        </Card>

        {/* Card 3: Contribution Volume */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border bg-muted/20 py-4">
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Contribution Volume</CardTitle>
              {avgHierarchyVolume > 0 && (
                <Badge variant="outline" className="font-data text-xs font-medium tabular-nums bg-background">
                  Avg {avgHierarchyVolume}
                </Badge>
              )}
            </div>
            <CardDescription>Submissions ranked by campus or unit.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5 flex-1">
            <ChartContainer config={{}} className="h-[255px] w-full">
              <ResponsiveContainer>
                <BarChart
                  data={submissionsByHierarchyData}
                  layout="vertical"
                  margin={{ top: 8, right: 36, left: 10, bottom: 5 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={100}
                    tick={{ fontSize: 11, fontWeight: 500, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  {avgHierarchyVolume > 0 && (
                    <ReferenceLine
                      x={avgHierarchyVolume}
                      stroke="hsl(var(--muted-foreground))"
                      strokeDasharray="4 4"
                      strokeOpacity={0.6}
                    />
                  )}
                  <Bar dataKey="total" radius={[0, 4, 4, 0]}>
                    <LabelList content={<RenderBar3DLabel />} />
                    {submissionsByHierarchyData.map((_, index) => (
                      <Cell key={`vol-${index}`} fill={index === 0 ? '#1B6535' : '#3b5b8c'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            {topContributor
              ? `Highest volume: ${topContributor.name} (${topContributor.total})`
              : `Across ${submissionsByHierarchyData.length} organizational units/campuses.`}
          </CardFooter>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 4: Institutional Review Efficiency */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border bg-muted/20 py-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="h-4 w-4 text-primary" />
                <CardTitle>Institutional Review Efficiency</CardTitle>
              </div>
              <Badge variant="outline" className="font-data text-xs font-medium tabular-nums bg-background">
                {initialSubmissionShare}% First-Pass
              </Badge>
            </div>
            <CardDescription>Initial approvals compared with corrected revision cycles.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1">
            <ChartContainer config={{}} className="h-[280px] w-full">
              <ResponsiveContainer>
                <BarChart data={efficiencyData} margin={{ top: 24, right: 24, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.22} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} barSize={44}>
                    <LabelList content={<RenderBar3DLabel />} />
                    {efficiencyData.map((entry, index) => (
                      <Cell key={`eff-${index}`} fill={EFFICIENCY_COLORS[entry.name] || '#3a7ca5'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground font-data tabular-nums">
            <span>{initialSubmissionShare}% cleared on Rev 00</span>
            <span>Grouped by revision index (Rev 00, 01, 02+)</span>
          </CardFooter>
        </Card>

        {/* Card 5: Distribution by Document Type */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border bg-muted/20 py-4">
            <CardTitle>Distribution by Document Type</CardTitle>
            <CardDescription>Aggregate count across all cycles in AY {selectedYear}.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1">
            <ChartContainer config={{}} className="h-[280px] w-full">
              <ResponsiveContainer>
                <BarChart
                  data={submissionsByReportTypeData}
                  layout="vertical"
                  margin={{ left: 20, right: 40, bottom: 16 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} strokeOpacity={0.22} />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={140}
                    tick={{ fontSize: 11, fontWeight: 500, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="total" radius={[0, 4, 4, 0]}>
                    <LabelList content={<RenderBar3DLabel />} />
                    {submissionsByReportTypeData.map((entry, index) => (
                      <Cell key={`rep-${index}`} fill={REPORT_TYPE_COLORS[entry.name] || '#3b5b8c'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground font-data tabular-nums">
            <span>Covers {submissionsByReportTypeData.length} statutory EOMS document types</span>
            {topReportType && topReportType.total > 0 && (
              <span>
                Most frequent: {topReportType.name} ({topReportType.total})
              </span>
            )}
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
