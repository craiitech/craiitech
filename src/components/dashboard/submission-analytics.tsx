'use client';
import { useMemo } from 'react';
import type { Submission, Unit, User as AppUser } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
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
  Legend,
  LabelList,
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

const STATUS_GRADIENTS: Record<string, string> = {
  approved: 'url(#sub3d-grad-emerald)',
  submitted: 'url(#sub3d-grad-indigo)',
  rejected: 'url(#sub3d-grad-rose)',
};

const REPORT_TYPE_COLORS: Record<string, string> = {
  'Operational Plan': '#3b5b8c',
  'Quality Objectives Monitoring': '#3a7ca5',
  'Risk and Opportunity Registry': '#c99316',
  'Risk and Opportunity Action Plan': '#5c6784',
  'Needs and Expectation of Interested Parties': '#2a827d',
  'SWOT Analysis': '#1B6535',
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

    return Object.entries(statusCounts).map(([name, value]) => ({
      name,
      value,
      statusId: name.toLowerCase().replace('awaiting approval', 'submitted'),
    }));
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
      return Object.entries(campusCounts).map(([name, total]) => ({ name, total }));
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
      return Object.entries(unitCounts).map(([name, total]) => ({ name, total }));
    }
    return [];
  }, [yearSubmissions, allCampuses, allUnits, isAdmin, userProfile]);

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

  // NEW: Accuracy Score (% of Approved Revisions that are Rev 00)
  const accuracyScoreData = useMemo(() => {
    const approved = yearSubmissions.filter((s) => s.statusId === 'approved');
    if (approved.length === 0) return [];
    const firstTimeRight = approved.filter((s) => s.revision === 0).length;
    const correctionsNeeded = approved.length - firstTimeRight;

    return [
      { name: 'First-Time-Right', value: firstTimeRight, fill: 'hsl(142 71% 45%)' },
      { name: 'Corrected Success', value: correctionsNeeded, fill: 'hsl(var(--chart-2))' },
    ];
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
      {/* 3D SVG GRADIENTS & DEPTH FILTERS */}
      <Chart3DDefs idPrefix="sub3d" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border py-4">
            <CardTitle>Lifecycle Status</CardTitle>
            <CardDescription>Workflow distribution for AY {selectedYear}.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1 flex items-center justify-center">
            <ChartContainer config={{}} className="h-[240px] w-full">
              <ResponsiveContainer>
                <PieChart>
                  <RechartsTooltip content={<ChartTooltipContent hideLabel />} />
                  <Pie
                    data={submissionStatusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    label={RenderPie3DLabel}
                    labelLine={false}
                  >
                    {submissionStatusData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={STATUS_COLORS[entry.statusId] || STATUS_GRADIENTS[entry.statusId] || '#94a3b8'}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            Total logged in AY {selectedYear}: {yearSubmissions.length.toLocaleString()}
          </CardFooter>
        </Card>

        {/* First-Time-Right Verification Score */}
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border py-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <CardTitle>First-Time-Right Accuracy</CardTitle>
            </div>
            <CardDescription>Approved submissions completed with zero revisions.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1 flex items-center justify-center">
            <ChartContainer config={{}} className="h-[240px] w-full">
              <ResponsiveContainer>
                <PieChart>
                  <RechartsTooltip content={<ChartTooltipContent hideLabel />} />
                  <Pie
                    data={accuracyScoreData}
                    cx="50%"
                    cy="50%"
                    innerRadius={44}
                    outerRadius={76}
                    dataKey="value"
                    label={RenderPie3DLabel}
                    labelLine={false}
                  >
                    {accuracyScoreData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.name === 'First-Time-Right' ? '#1B6535' : '#3a7ca5'} />
                    ))}
                  </Pie>
                  <Legend verticalAlign="bottom" height={32} wrapperStyle={{ fontSize: '11px', fontWeight: 500 }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            First-submission approvals vs. corrected revisions.
          </CardFooter>
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="border-b border-border py-4">
            <CardTitle>Contribution Volume</CardTitle>
            <CardDescription>Submissions grouped by campus or unit.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1">
            <ChartContainer config={{}} className="h-[240px] w-full">
              <ResponsiveContainer>
                <BarChart
                  data={submissionsByHierarchyData}
                  layout="vertical"
                  margin={{ top: 5, right: 36, left: 10, bottom: 5 }}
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
                  <Bar dataKey="total" fill="#3b5b8c" radius={[0, 4, 4, 0]}>
                    <LabelList content={<RenderBar3DLabel />} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            Across {submissionsByHierarchyData.length} organizational units/campuses.
          </CardFooter>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="flex flex-col">
          <CardHeader className="border-b border-border py-4">
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-primary" />
              <CardTitle>Institutional Review Efficiency</CardTitle>
            </div>
            <CardDescription>Initial approvals compared with corrected revision cycles.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1">
            <ChartContainer config={{}} className="h-[290px] w-full">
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
                  <Bar dataKey="count" fill="#3a7ca5" radius={[4, 4, 0, 0]} barSize={40}>
                    <LabelList content={<RenderBar3DLabel />} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            Counts grouped by revision index (Rev 00, Rev 01, Rev 02+).
          </CardFooter>
        </Card>

        <Card className="flex flex-col">
          <CardHeader className="border-b border-border py-4">
            <CardTitle>Distribution by Document Type</CardTitle>
            <CardDescription>Aggregate count across all cycles in AY {selectedYear}.</CardDescription>
          </CardHeader>
          <CardContent className="pt-6 flex-1">
            <ChartContainer config={{}} className="h-[290px] w-full">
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
          <CardFooter className="border-t border-border py-3 px-6 text-xs text-muted-foreground font-data tabular-nums">
            Covers all {submissionsByReportTypeData.length} statutory EOMS document types.
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
