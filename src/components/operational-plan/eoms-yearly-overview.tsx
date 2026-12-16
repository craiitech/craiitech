'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useFirestore, useUser, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, Timestamp } from '@/firebase/firestore-wrapper';
import { useYear } from '@/lib/year-provider';
import type { Submission, Cycle, Unit, Campus, Risk, QualityObjectiveItem } from '@/lib/types';
import { submissionTypes } from '@/lib/constants';
import { cn, normalizeReportType } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Building,
  Calendar as CalendarIcon,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  FileWarning,
  Gauge,
  Info,
  Search,
  ShieldAlert,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';

const REQUIRED_DOCS_PER_CYCLE = submissionTypes.length;
const REQUIRED_DOCS_PER_YEAR = REQUIRED_DOCS_PER_CYCLE * 2;
const ALERT_RATINGS = new Set(['High', 'Very High']);
const RATING_ORDER = ['Very High', 'High', 'Medium', 'Low'];
const RATING_COLORS: Record<string, string> = {
  'Very High': '#dc2626',
  High: '#f97316',
  Medium: '#f59e0b',
  Low: '#10b981',
};
const STATUS_COLORS = {
  approved: '#10b981',
  submitted: '#3b82f6',
  rejected: '#ef4444',
  draft: '#94a3b8',
};

type ProblemCategory = 'missing' | 'rejected' | 'late' | 'objective' | 'risk';

type ProblemItem = {
  id: string;
  category: ProblemCategory;
  unitId: string;
  unitName: string;
  title: string;
  detail: string;
  severity: 'high' | 'medium' | 'low';
  href: string;
};

function toMillis(value: any): number | null {
  if (!value) return null;
  try {
    if (value instanceof Timestamp) return value.toMillis();
    if (typeof value?.toMillis === 'function') return value.toMillis();
    if (value instanceof Date) return value.getTime();
    if (typeof value?.seconds === 'number') return value.seconds * 1000;
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function formatDate(value: any): string {
  const ms = toMillis(value);
  if (!ms) return '—';
  return new Intl.DateTimeFormat('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(ms));
}

function StatCard({
  title,
  value,
  helper,
  icon,
  tone = 'default',
}: {
  title: string;
  value: string | number;
  helper: string;
  icon: React.ReactNode;
  tone?: 'default' | 'good' | 'warning' | 'danger';
}) {
  const toneClass =
    tone === 'good'
      ? 'border-emerald-200/70 bg-emerald-50/50 dark:bg-emerald-950/20'
      : tone === 'warning'
        ? 'border-amber-200/70 bg-amber-50/50 dark:bg-amber-950/20'
        : tone === 'danger'
          ? 'border-rose-200/70 bg-rose-50/50 dark:bg-rose-950/20'
          : 'border-border bg-card';
  return (
    <div className={cn('rounded-xl border p-4 shadow-xs flex items-start gap-3', toneClass)}>
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-background text-primary shadow-xs">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[9px] font-black uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
        <p className="mt-1 text-2xl font-black tabular-nums leading-none text-foreground">{value}</p>
        <p className="mt-1 text-[10px] font-medium leading-snug text-muted-foreground">{helper}</p>
      </div>
    </div>
  );
}

export function EomsYearlyOverview() {
  const { userProfile, isAdmin, isVp, userRole, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { selectedYear, setSelectedYear } = useYear();

  const [unitSearch, setUnitSearch] = useState('');
  const [problemFilter, setProblemFilter] = useState<'all' | ProblemCategory>('all');

  const roleLower = (userRole || '').toLowerCase();
  const isUniversityExecutive =
    isAdmin ||
    isVp ||
    (roleLower.includes('president') && !roleLower.includes('vice')) ||
    roleLower.includes('quality management') ||
    roleLower.includes('qms') ||
    roleLower.includes('qao');
  const isCampusLevel =
    roleLower.includes('campus director') ||
    roleLower.includes('campus odimo') ||
    roleLower.includes('campus supervisor') ||
    roleLower.includes('dean of instruction') ||
    roleLower === 'doi';
  const isCampusScope = !isUniversityExecutive && isCampusLevel && Boolean(userProfile?.campusId);
  const isUnitRole = !isUniversityExecutive && !isCampusScope;

  const submissionsQuery = useMemoFirebase(() => {
    if (!firestore || !userProfile || isUserLoading) return null;
    const col = collection(firestore, 'submissions');
    if (isUnitRole && userProfile.unitId) {
      return query(col, where('unitId', '==', userProfile.unitId));
    }
    if (isCampusScope && userProfile.campusId) {
      return query(col, where('campusId', '==', userProfile.campusId));
    }
    return col;
  }, [firestore, userProfile, isUserLoading, isUnitRole, isCampusScope]);
  const { data: rawSubmissions, isLoading: isLoadingSubmissions } = useCollection<Submission>(submissionsQuery);

  const risksQuery = useMemoFirebase(() => {
    if (!firestore || !userProfile || isUserLoading) return null;
    const col = collection(firestore, 'risks');
    if (isUnitRole && userProfile.unitId) {
      return query(col, where('unitId', '==', userProfile.unitId));
    }
    if (isCampusScope && userProfile.campusId) {
      return query(col, where('campusId', '==', userProfile.campusId));
    }
    return col;
  }, [firestore, userProfile, isUserLoading, isUnitRole, isCampusScope]);
  const { data: rawRisks, isLoading: isLoadingRisks } = useCollection<Risk>(risksQuery);

  const unitsQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'units') : null), [firestore]);
  const { data: allUnits, isLoading: isLoadingUnits } = useCollection<Unit>(unitsQuery);

  const campusesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'campuses') : null), [firestore]);
  const { data: allCampuses } = useCollection<Campus>(campusesQuery);

  const cyclesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'cycles') : null), [firestore]);
  const { data: cycles, isLoading: isLoadingCycles } = useCollection<Cycle>(cyclesQuery);

  const objectivesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'qualityObjectives'), where('year', '==', selectedYear));
  }, [firestore, selectedYear]);
  const { data: rawObjectives, isLoading: isLoadingObjectives } = useCollection<QualityObjectiveItem>(objectivesQuery);

  const normalizedSubmissions = useMemo(() => {
    return (rawSubmissions || []).map((s) => ({
      ...s,
      reportType: normalizeReportType(s.reportType),
      year: Number(s.year),
    }));
  }, [rawSubmissions]);

  const scopedUnits = useMemo(() => {
    let units = allUnits || [];
    if (isUnitRole) {
      units = userProfile?.unitId ? units.filter((u) => u.id === userProfile.unitId) : [];
    } else if (isCampusScope) {
      units = userProfile?.campusId ? units.filter((u) => u.campusIds?.includes(userProfile.campusId!)) : [];
    }
    return units;
  }, [allUnits, isUnitRole, isCampusScope, userProfile?.unitId, userProfile?.campusId]);

  const scopedUnitIds = useMemo(() => new Set(scopedUnits.map((u) => u.id)), [scopedUnits]);

  const unitNameMap = useMemo(() => new Map((allUnits || []).map((u) => [u.id, u.name])), [allUnits]);

  const campusNameMap = useMemo(() => new Map((allCampuses || []).map((c) => [c.id, c.name])), [allCampuses]);

  const belongsToScope = (unitId: string) => {
    if (isUnitRole) return Boolean(userProfile?.unitId && unitId === userProfile.unitId);
    if (isCampusScope) return scopedUnitIds.has(unitId);
    return true;
  };

  const allScopedSubmissions = useMemo(
    () => normalizedSubmissions.filter((s) => belongsToScope(s.unitId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [normalizedSubmissions, isUnitRole, userProfile?.unitId, isCampusScope, scopedUnitIds],
  );

  const allScopedRisks = useMemo(
    () => (rawRisks || []).filter((r) => belongsToScope(r.unitId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawRisks, isUnitRole, userProfile?.unitId, isCampusScope, scopedUnitIds],
  );

  const yearSubmissions = useMemo(
    () => allScopedSubmissions.filter((s) => s.year === Number(selectedYear)),
    [allScopedSubmissions, selectedYear],
  );

  const yearRisks = useMemo(
    () => allScopedRisks.filter((r) => Number(r.year) === Number(selectedYear)),
    [allScopedRisks, selectedYear],
  );

  const yearObjectives = useMemo(
    () =>
      (rawObjectives || []).filter((item) => Number(item.year) === Number(selectedYear) && belongsToScope(item.unitId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawObjectives, selectedYear, isUnitRole, userProfile?.unitId, isCampusScope, scopedUnitIds],
  );

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    (cycles || []).forEach((c) => {
      const y = Number(c.year);
      if (Number.isFinite(y)) years.add(y);
    });
    allScopedSubmissions.forEach((s) => {
      const y = Number(s.year);
      if (Number.isFinite(y)) years.add(y);
    });
    allScopedRisks.forEach((r) => {
      const y = Number(r.year);
      if (Number.isFinite(y)) years.add(y);
    });
    if (Number.isFinite(selectedYear)) years.add(Number(selectedYear));
    if (years.size === 0) years.add(new Date().getFullYear());
    const maxYear = Math.max(...Array.from(years));
    years.add(maxYear + 1);
    return Array.from(years).sort((a, b) => b - a);
  }, [cycles, allScopedSubmissions, allScopedRisks, selectedYear]);

  const isLateSubmission = useCallback(
    (sub: (typeof normalizedSubmissions)[number]) => {
      const cycle = (cycles || []).find(
        (c) => c.name?.toLowerCase() === String(sub.cycleId || '').toLowerCase() && Number(c.year) === Number(sub.year),
      );
      const deadline = toMillis(cycle?.endDate);
      const submittedAt = toMillis(sub.submissionDate);
      return Boolean(deadline && submittedAt && submittedAt > deadline);
    },
    [cycles],
  );

  const unitPerformance = useMemo(() => {
    return scopedUnits
      .map((unit) => {
        const unitSubs = yearSubmissions.filter((s) => s.unitId === unit.id);
        const cycleDetails = (['first', 'final'] as const).map((cycleId) => {
          const cycleSubs = unitSubs.filter((s) => s.cycleId?.toLowerCase() === cycleId);
          const submittedTypes = submissionTypes.filter((type) => cycleSubs.some((s) => s.reportType === type));
          const approvedTypes = submissionTypes.filter((type) =>
            cycleSubs.some((s) => s.reportType === type && s.statusId === 'approved'),
          );
          const missingTypes = submissionTypes.filter((type) => !submittedTypes.includes(type));
          return {
            cycleId,
            submitted: submittedTypes.length,
            approved: approvedTypes.length,
            missingTypes,
          };
        });

        const totalSubmitted = cycleDetails.reduce((sum, c) => sum + c.submitted, 0);
        const totalApproved = cycleDetails.reduce((sum, c) => sum + c.approved, 0);
        const missingFirst = cycleDetails.find((c) => c.cycleId === 'first')?.missingTypes || [];
        const missingFinal = cycleDetails.find((c) => c.cycleId === 'final')?.missingTypes || [];
        const completionRate = Math.round((totalSubmitted / REQUIRED_DOCS_PER_YEAR) * 100);
        const approvalRate = totalSubmitted > 0 ? Math.round((totalApproved / totalSubmitted) * 100) : 0;
        const rejected = unitSubs.filter((s) => s.statusId === 'rejected').length;
        const pending = unitSubs.filter((s) => s.statusId === 'submitted' && !s.isDraft).length;
        const drafts = unitSubs.filter((s) => s.isDraft).length;
        const late = unitSubs.filter((s) => isLateSubmission(s)).length;
        const timelinessRate =
          unitSubs.length > 0 ? Math.round(((unitSubs.length - late) / unitSubs.length) * 100) : 100;
        const unitRisks = yearRisks.filter((r) => r.unitId === unit.id);
        const highOpenRisks = unitRisks.filter(
          (r) => r.type === 'Risk' && r.status !== 'Closed' && ALERT_RATINGS.has(r.preTreatment?.rating || ''),
        ).length;
        const unitObjectives = yearObjectives.filter((o) => o.unitId === unit.id);
        const delayedObjectives = unitObjectives.filter(
          (o) =>
            o.status === 'Delayed' ||
            o.status === 'Pending' ||
            (o.status === 'Ongoing' && (o.attainmentPercentage ?? 0) < 50),
        ).length;

        return {
          unitId: unit.id,
          unitName: unit.name,
          campusName:
            unit.campusIds && unit.campusIds.length > 0
              ? unit.campusIds
                  .map((id) => campusNameMap.get(id))
                  .filter(Boolean)
                  .join(', ') || '—'
              : '—',
          firstSubmitted: cycleDetails[0].submitted,
          firstApproved: cycleDetails[0].approved,
          finalSubmitted: cycleDetails[1].submitted,
          finalApproved: cycleDetails[1].approved,
          totalSubmitted,
          totalApproved,
          completionRate,
          approvalRate,
          rejected,
          pending,
          drafts,
          late,
          timelinessRate,
          missingFirst,
          missingFinal,
          missingCount: missingFirst.length + missingFinal.length,
          highOpenRisks,
          totalRisks: unitRisks.length,
          delayedObjectives,
          totalObjectives: unitObjectives.length,
          problemCount: missingFirst.length + missingFinal.length + rejected + late + delayedObjectives + highOpenRisks,
        };
      })
      .sort(
        (a, b) =>
          a.completionRate - b.completionRate ||
          b.problemCount - a.problemCount ||
          a.unitName.localeCompare(b.unitName),
      );
  }, [scopedUnits, yearSubmissions, yearRisks, yearObjectives, campusNameMap, isLateSubmission]);

  const filteredUnitPerformance = useMemo(() => {
    const term = unitSearch.trim().toLowerCase();
    if (!term) return unitPerformance;
    return unitPerformance.filter(
      (u) => u.unitName.toLowerCase().includes(term) || u.campusName.toLowerCase().includes(term),
    );
  }, [unitPerformance, unitSearch]);

  const summary = useMemo(() => {
    const totalSlots = scopedUnits.length * REQUIRED_DOCS_PER_YEAR;
    const submittedSlots = unitPerformance.reduce((sum, unit) => sum + unit.totalSubmitted, 0);
    const approvedSlots = unitPerformance.reduce((sum, unit) => sum + unit.totalApproved, 0);
    const reportingUnits = unitPerformance.filter((u) => u.totalSubmitted > 0).length;
    const completionRate = totalSlots > 0 ? Math.round((submittedSlots / totalSlots) * 100) : 0;
    const approvalRate = submittedSlots > 0 ? Math.round((approvedSlots / submittedSlots) * 100) : 0;
    const watchlistItems = unitPerformance.reduce((sum, unit) => sum + unit.problemCount, 0);
    const openRisks = yearRisks.filter((r) => r.status !== 'Closed');
    const highOpenRisks = openRisks.filter(
      (r) => r.type === 'Risk' && ALERT_RATINGS.has(r.preTreatment?.rating || ''),
    ).length;
    return {
      totalUnits: scopedUnits.length,
      reportingUnits,
      totalSlots,
      submittedSlots,
      approvedSlots,
      completionRate,
      approvalRate,
      watchlistItems,
      openRisks: openRisks.length,
      highOpenRisks,
    };
  }, [scopedUnits.length, unitPerformance, yearRisks]);

  const statusData = useMemo(() => {
    const counts = { approved: 0, submitted: 0, rejected: 0, draft: 0 };
    yearSubmissions.forEach((s) => {
      if (s.isDraft) counts.draft += 1;
      else if (s.statusId === 'approved') counts.approved += 1;
      else if (s.statusId === 'submitted') counts.submitted += 1;
      else if (s.statusId === 'rejected') counts.rejected += 1;
      else counts.draft += 1;
    });
    return [
      { name: 'Approved', key: 'approved', value: counts.approved, fill: STATUS_COLORS.approved },
      { name: 'Awaiting Approval', key: 'submitted', value: counts.submitted, fill: STATUS_COLORS.submitted },
      { name: 'Rejected', key: 'rejected', value: counts.rejected, fill: STATUS_COLORS.rejected },
      { name: 'Draft', key: 'draft', value: counts.draft, fill: STATUS_COLORS.draft },
    ].filter((item) => item.value > 0);
  }, [yearSubmissions]);

  const trendData = useMemo(() => {
    const years = yearOptions
      .filter((year) => year <= selectedYear + 1)
      .slice()
      .sort((a, b) => a - b);
    const denominator = scopedUnits.length * REQUIRED_DOCS_PER_YEAR;
    return years.map((year) => {
      const yearSubs = allScopedSubmissions.filter((s) => s.year === year);
      const submittedKeys = new Set<string>();
      const approvedKeys = new Set<string>();
      yearSubs.forEach((s) => {
        if (!submissionTypes.includes(s.reportType)) return;
        const key = `${s.unitId}|${s.cycleId?.toLowerCase() || ''}|${s.reportType}`;
        submittedKeys.add(key);
        if (s.statusId === 'approved') approvedKeys.add(key);
      });
      const submitted = submittedKeys.size;
      const approved = approvedKeys.size;
      const yearRiskList = allScopedRisks.filter((r) => Number(r.year) === year);
      const openRiskCount = yearRiskList.filter((r) => r.status !== 'Closed').length;
      const rejected = yearSubs.filter((s) => s.statusId === 'rejected').length;
      const late = yearSubs.filter((s) => isLateSubmission(s)).length;
      return {
        year,
        label: `AY ${year}`,
        completionRate: denominator > 0 ? Math.min(100, Math.round((submitted / denominator) * 100)) : 0,
        approvalRate: submitted > 0 ? Math.round((approved / submitted) * 100) : 0,
        submissions: yearSubs.length,
        openRisks: openRiskCount,
        rejected,
        late,
      };
    });
  }, [yearOptions, selectedYear, scopedUnits.length, allScopedSubmissions, allScopedRisks, isLateSubmission]);

  const riskStats = useMemo(() => {
    const open = yearRisks.filter((r) => r.status !== 'Closed');
    const highOpen = open.filter((r) => r.type === 'Risk' && ALERT_RATINGS.has(r.preTreatment?.rating || ''));
    const escalated = open.filter((r) => r.isEscalated || (r.escalationHistory && r.escalationHistory.length > 0));
    const overdue = open.filter((r) => {
      const due = toMillis(r.nextReviewDue) || toMillis(r.targetDate);
      return Boolean(due && due < Date.now());
    });
    const riskOnly = yearRisks.filter((r) => r.type === 'Risk');
    const opportunities = yearRisks.filter((r) => r.type === 'Opportunity');
    return {
      total: yearRisks.length,
      riskOnly: riskOnly.length,
      opportunities: opportunities.length,
      open: open.length,
      closed: yearRisks.length - open.length,
      highOpen: highOpen.length,
      escalated: escalated.length,
      overdue: overdue.length,
    };
  }, [yearRisks]);

  const riskRatingData = useMemo(() => {
    const counts: Record<string, number> = { 'Very High': 0, High: 0, Medium: 0, Low: 0 };
    yearRisks.forEach((r) => {
      const rating = r.preTreatment?.rating || 'Low';
      counts[rating] = (counts[rating] || 0) + 1;
    });
    return RATING_ORDER.map((rating) => ({
      name: rating,
      value: counts[rating] || 0,
      fill: RATING_COLORS[rating],
    })).filter((item) => item.value > 0);
  }, [yearRisks]);

  const riskTrendData = useMemo(() => {
    const years = yearOptions
      .filter((year) => year <= selectedYear + 1)
      .slice()
      .sort((a, b) => a - b);
    return years.map((year) => {
      const yearRisksForYear = allScopedRisks.filter((r) => Number(r.year) === year);
      return {
        year,
        label: `AY ${year}`,
        risks: yearRisksForYear.filter((r) => r.type === 'Risk').length,
        opportunities: yearRisksForYear.filter((r) => r.type === 'Opportunity').length,
        open: yearRisksForYear.filter((r) => r.status !== 'Closed').length,
      };
    });
  }, [yearOptions, selectedYear, allScopedRisks]);

  const topRisks = useMemo(() => {
    return yearRisks
      .filter((r) => r.status !== 'Closed')
      .slice()
      .sort((a, b) => {
        const aRank = ALERT_RATINGS.has(a.preTreatment?.rating || '') ? 1 : 0;
        const bRank = ALERT_RATINGS.has(b.preTreatment?.rating || '') ? 1 : 0;
        return bRank - aRank || (b.preTreatment?.magnitude || 0) - (a.preTreatment?.magnitude || 0);
      })
      .slice(0, 10);
  }, [yearRisks]);

  const problems = useMemo<ProblemItem[]>(() => {
    const list: ProblemItem[] = [];

    unitPerformance.forEach((unit) => {
      if (unit.missingCount > 0) {
        const parts: string[] = [];
        if (unit.missingFirst.length > 0) parts.push(`First: ${unit.missingFirst.join(', ')}`);
        if (unit.missingFinal.length > 0) parts.push(`Final: ${unit.missingFinal.join(', ')}`);
        list.push({
          id: `missing-${unit.unitId}`,
          category: 'missing',
          unitId: unit.unitId,
          unitName: unit.unitName,
          title: `${unit.missingCount} missing EOMS document${unit.missingCount > 1 ? 's' : ''}`,
          detail: parts.join(' • '),
          severity: unit.missingCount >= 4 ? 'high' : unit.missingCount >= 2 ? 'medium' : 'low',
          href: `/operational-plan?tab=university-submissions&year=${selectedYear}`,
        });
      }
      if (unit.rejected > 0) {
        list.push({
          id: `rejected-${unit.unitId}`,
          category: 'rejected',
          unitId: unit.unitId,
          unitName: unit.unitName,
          title: `${unit.rejected} rejected submission${unit.rejected > 1 ? 's' : ''}`,
          detail: 'Rejected documents need revision and resubmission for the selected year.',
          severity: 'high',
          href: `/operational-plan?tab=university-submissions&year=${selectedYear}`,
        });
      }
      if (unit.late > 0) {
        list.push({
          id: `late-${unit.unitId}`,
          category: 'late',
          unitId: unit.unitId,
          unitName: unit.unitName,
          title: `${unit.late} late submission${unit.late > 1 ? 's' : ''}`,
          detail: 'Submitted after the cycle deadline based on recorded cycle end dates.',
          severity: 'medium',
          href: `/operational-plan?tab=university-submissions&year=${selectedYear}`,
        });
      }
      if (unit.delayedObjectives > 0) {
        list.push({
          id: `objective-${unit.unitId}`,
          category: 'objective',
          unitId: unit.unitId,
          unitName: unit.unitName,
          title: `${unit.delayedObjectives} objective${unit.delayedObjectives > 1 ? 's' : ''} delayed or at risk`,
          detail: `${unit.delayedObjectives} of ${unit.totalObjectives} quality objectives are Pending, Delayed, or below 50% attainment.`,
          severity: unit.delayedObjectives >= 3 ? 'high' : 'medium',
          href: `/operational-plan?tab=kpis&year=${selectedYear}`,
        });
      }
    });

    yearRisks
      .filter(
        (r) =>
          r.type === 'Risk' &&
          r.status !== 'Closed' &&
          (ALERT_RATINGS.has(r.preTreatment?.rating || '') ||
            r.isEscalated ||
            (r.escalationHistory && r.escalationHistory.length > 0)),
      )
      .forEach((risk) => {
        list.push({
          id: `risk-${risk.id}`,
          category: 'risk',
          unitId: risk.unitId,
          unitName: unitNameMap.get(risk.unitId) || 'Unassigned unit',
          title: `${risk.preTreatment?.rating || 'Open'} risk${risk.isEscalated ? ' • escalated' : ''}`,
          detail: risk.description || risk.objective || 'Open EOMS risk requires review.',
          severity: ALERT_RATINGS.has(risk.preTreatment?.rating || '') ? 'high' : 'medium',
          href: `/risk-register?year=${selectedYear}&unitId=${risk.unitId}`,
        });
      });

    const severityRank = { high: 0, medium: 1, low: 2 };
    return list.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  }, [unitPerformance, yearRisks, selectedYear, unitNameMap]);

  const filteredProblems = useMemo(() => {
    if (problemFilter === 'all') return problems;
    return problems.filter((problem) => problem.category === problemFilter);
  }, [problems, problemFilter]);

  const problemCounts = useMemo(
    () => ({
      all: problems.length,
      missing: problems.filter((p) => p.category === 'missing').length,
      rejected: problems.filter((p) => p.category === 'rejected').length,
      late: problems.filter((p) => p.category === 'late').length,
      objective: problems.filter((p) => p.category === 'objective').length,
      risk: problems.filter((p) => p.category === 'risk').length,
    }),
    [problems],
  );

  const isLoading = isLoadingSubmissions || isLoadingRisks || isLoadingUnits || isLoadingCycles || isLoadingObjectives;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Skeleton className="h-[320px] w-full rounded-xl lg:col-span-2" />
          <Skeleton className="h-[320px] w-full rounded-xl" />
        </div>
        <Skeleton className="h-[360px] w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 font-data" data-tour="overview-root">
      <Card className="shadow-sm border-primary/10 overflow-hidden" data-tour="overview-header">
        <CardHeader className="bg-gradient-to-r from-primary/10 via-primary/5 to-background border-b py-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-background text-primary shadow-xs">
                <Gauge className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base font-black uppercase tracking-tight">
                  EOMS Yearly Performance &amp; Risk Visualization
                </CardTitle>
                <CardDescription className="text-xs font-medium mt-1">
                  Unit submission performance, operational problems, and risk posture for AY {selectedYear}. Every tab
                  follows the selected reporting year.
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2" data-tour="overview-year">
              <div className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-1.5 shadow-xs">
                <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                <label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Reporting Year
                </label>
                <Select value={String(selectedYear)} onValueChange={(value) => setSelectedYear(Number(value))}>
                  <SelectTrigger className="h-8 w-[112px] border-0 bg-transparent px-1 text-xs font-black shadow-none focus:ring-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((year) => (
                      <SelectItem key={year} value={String(year)} className="text-xs font-semibold">
                        AY {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Badge variant="outline" className="h-8 px-3 text-[10px] font-black uppercase tracking-wider">
                {scopedUnits.length} unit{scopedUnits.length === 1 ? '' : 's'} in scope
              </Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3" data-tour="overview-summary">
        <StatCard
          title="Units Reporting"
          value={`${summary.reportingUnits}/${summary.totalUnits}`}
          helper="Units with at least one submitted document this year"
          icon={<Building className="h-4 w-4" />}
        />
        <StatCard
          title="EOMS Completion"
          value={`${summary.completionRate}%`}
          helper={`${summary.submittedSlots} of ${summary.totalSlots} required document slots`}
          icon={<FileText className="h-4 w-4" />}
          tone={summary.completionRate >= 80 ? 'good' : summary.completionRate >= 50 ? 'warning' : 'danger'}
        />
        <StatCard
          title="Approval Rate"
          value={`${summary.approvalRate}%`}
          helper={`${summary.approvedSlots} approved of ${summary.submittedSlots} submitted`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone={summary.approvalRate >= 80 ? 'good' : summary.approvalRate >= 50 ? 'warning' : 'danger'}
        />
        <StatCard
          title="Watchlist Items"
          value={summary.watchlistItems}
          helper="Missing, rejected, late, delayed objectives, and high risks"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={summary.watchlistItems > 0 ? 'warning' : 'good'}
        />
        <StatCard
          title="Open Risks"
          value={riskStats.open}
          helper={`${riskStats.riskOnly} risks / ${riskStats.opportunities} opportunities logged`}
          icon={<ShieldAlert className="h-4 w-4" />}
          tone={riskStats.open > 0 ? 'warning' : 'good'}
        />
        <StatCard
          title="High Open Risks"
          value={riskStats.highOpen}
          helper={`${riskStats.escalated} escalated • ${riskStats.overdue} overdue`}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={riskStats.highOpen > 0 ? 'danger' : 'good'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2 shadow-sm border-border overflow-hidden" data-tour="overview-trend">
          <CardHeader className="border-b bg-muted/20 py-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" /> Year-over-Year EOMS Submission Trend
                </CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Completion and approval rates across years; selected year highlighted
                </CardDescription>
              </div>
              <Badge variant="outline" className="w-fit text-[9px] font-black uppercase tracking-wider">
                AY {selectedYear} selected
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart data={trendData} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fontWeight: 700 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fontWeight: 700 }} unit="%" />
                  <RechartsTooltip
                    formatter={(value: number, name: string) => [`${value}%`, name]}
                    labelFormatter={(label: string) => label}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid hsl(var(--border))',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 10, fontWeight: 700 }} />
                  <ReferenceLine
                    x={`AY ${selectedYear}`}
                    stroke="hsl(var(--primary))"
                    strokeDasharray="4 4"
                    label={{
                      value: `AY ${selectedYear}`,
                      position: 'insideTopRight',
                      fontSize: 9,
                      fontWeight: 800,
                    }}
                  />
                  <Bar dataKey="completionRate" name="Completion %" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="approvalRate"
                    name="Approval %"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <TrendingUp className="h-10 w-10 opacity-20" />
                <p className="text-xs font-bold uppercase tracking-wider">No trend data available</p>
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-muted/5 border-t py-2.5 px-6">
            <p className="text-[9px] text-muted-foreground flex items-start gap-1.5">
              <Info className="h-3 w-3 mt-0.5 shrink-0 text-primary/60" />
              Completion uses 12 required EOMS document slots per unit (6 per cycle); approval compares unique approved
              slots to submitted slots.
            </p>
          </CardFooter>
        </Card>

        <Card className="shadow-sm border-border overflow-hidden" data-tour="overview-status">
          <CardHeader className="border-b bg-muted/20 py-3">
            <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-primary" /> Submission Status (AY {selectedYear})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {statusData.length > 0 ? (
              <div className="space-y-2">
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {statusData.map((entry) => (
                        <Cell key={entry.key} fill={entry.fill} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      contentStyle={{
                        borderRadius: 10,
                        border: '1px solid hsl(var(--border))',
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-2">
                  {statusData.map((item) => (
                    <div key={item.key} className="flex items-center justify-between rounded-lg border px-2.5 py-1.5">
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.fill }} />
                        {item.name}
                      </span>
                      <span className="text-xs font-black tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-[260px] flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <FileText className="h-10 w-10 opacity-20" />
                <p className="text-xs font-bold uppercase tracking-wider">No submissions for AY {selectedYear}</p>
                <Button asChild size="sm" variant="outline" className="text-[10px] font-bold mt-1">
                  <Link href={`/operational-plan?tab=university-submissions&year=${selectedYear}`}>
                    Open Audit Log <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2 shadow-sm border-border overflow-hidden" data-tour="overview-units">
          <CardHeader className="border-b bg-muted/20 py-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                  <Building className="h-4 w-4 text-primary" /> Unit EOMS Performance
                </CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Worst-performing units first • search by unit or campus
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={unitSearch}
                  onChange={(e) => setUnitSearch(e.target.value)}
                  placeholder="Search unit or campus..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[360px]">
              <Table className="text-xs">
                <TableHeader className="sticky top-0 z-10 bg-muted/60 backdrop-blur">
                  <TableRow>
                    <TableHead className="text-[9px] font-black uppercase tracking-wider">Unit / Campus</TableHead>
                    <TableHead className="text-center text-[9px] font-black uppercase tracking-wider">First</TableHead>
                    <TableHead className="text-center text-[9px] font-black uppercase tracking-wider">Final</TableHead>
                    <TableHead className="text-[9px] font-black uppercase tracking-wider">Completion</TableHead>
                    <TableHead className="text-center text-[9px] font-black uppercase tracking-wider">
                      Approval
                    </TableHead>
                    <TableHead className="text-center text-[9px] font-black uppercase tracking-wider">
                      Problems
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUnitPerformance.length > 0 ? (
                    filteredUnitPerformance.map((unit) => (
                      <TableRow key={unit.unitId} className="hover:bg-muted/30">
                        <TableCell className="py-2.5">
                          <p className="font-bold text-[11px] leading-tight text-foreground">{unit.unitName}</p>
                          <p className="text-[9px] text-muted-foreground truncate max-w-[170px]">{unit.campusName}</p>
                        </TableCell>
                        <TableCell className="text-center tabular-nums font-bold">
                          {unit.firstSubmitted}/{REQUIRED_DOCS_PER_CYCLE}
                        </TableCell>
                        <TableCell className="text-center tabular-nums font-bold">
                          {unit.finalSubmitted}/{REQUIRED_DOCS_PER_CYCLE}
                        </TableCell>
                        <TableCell className="min-w-[110px]">
                          <div className="flex items-center gap-2">
                            <Progress value={unit.completionRate} className="h-1.5 flex-1" />
                            <span
                              className={cn(
                                'text-[10px] font-black tabular-nums w-8 text-right',
                                unit.completionRate >= 90
                                  ? 'text-emerald-600'
                                  : unit.completionRate >= 60
                                    ? 'text-amber-600'
                                    : 'text-rose-600',
                              )}
                            >
                              {unit.completionRate}%
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-center tabular-nums font-bold">{unit.approvalRate}%</TableCell>
                        <TableCell className="text-center">
                          {unit.problemCount > 0 ? (
                            <Badge variant="destructive" className="text-[9px] font-black h-5 px-1.5">
                              {unit.problemCount}
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-600 text-white text-[9px] font-black h-5 px-1.5">0</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-xs text-muted-foreground">
                        No units match your search.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>

        <Card className="shadow-sm border-border overflow-hidden" data-tour="overview-risk">
          <CardHeader className="border-b bg-muted/20 py-3">
            <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600" /> Risk &amp; Opportunity Snapshot
            </CardTitle>
            <CardDescription className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              AY {selectedYear} • {riskStats.total} total entries
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border p-2.5">
                <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">Open</p>
                <p className="text-xl font-black tabular-nums">{riskStats.open}</p>
              </div>
              <div className="rounded-lg border p-2.5">
                <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">Closed</p>
                <p className="text-xl font-black tabular-nums">{riskStats.closed}</p>
              </div>
              <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-2.5 dark:bg-rose-950/20">
                <p className="text-[9px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  High Open
                </p>
                <p className="text-xl font-black tabular-nums text-rose-700 dark:text-rose-300">{riskStats.highOpen}</p>
              </div>
              <div className="rounded-lg border p-2.5">
                <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">Escalated</p>
                <p className="text-xl font-black tabular-nums">{riskStats.escalated}</p>
              </div>
            </div>

            {riskRatingData.length > 0 ? (
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie data={riskRatingData} dataKey="value" nameKey="name" outerRadius={74} label={{ fontSize: 9 }}>
                    {riskRatingData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid hsl(var(--border))',
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[160px] flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <ShieldAlert className="h-8 w-8 opacity-20" />
                <p className="text-[10px] font-bold uppercase tracking-wider">No risks logged for AY {selectedYear}</p>
              </div>
            )}

            <div className="rounded-lg border bg-muted/20 p-2.5">
              <p className="text-[9px] font-black uppercase tracking-wider text-muted-foreground mb-2">
                Risk vs Opportunity by Year
              </p>
              <ResponsiveContainer width="100%" height={120}>
                <BarChart data={riskTrendData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
                  <XAxis dataKey="label" tick={{ fontSize: 8, fontWeight: 700 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 8, fontWeight: 700 }} />
                  <RechartsTooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid hsl(var(--border))',
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                  <Bar dataKey="risks" name="Risks" fill="#f97316" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="opportunities" name="Opportunities" fill="#10b981" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
          <CardFooter className="bg-muted/5 border-t py-2.5 px-4">
            <Button asChild size="sm" variant="outline" className="w-full h-8 text-[10px] font-bold">
              <Link href={`/risk-register?year=${selectedYear}`}>
                Open Risk Register for AY {selectedYear} <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <Card className="xl:col-span-3 shadow-sm border-border overflow-hidden" data-tour="overview-problems">
          <CardHeader className="border-b bg-muted/20 py-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                  <FileWarning className="h-4 w-4 text-amber-600" /> Problems &amp; Watchlist
                </CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Missing documents, rejections, late filings, delayed objectives, and high risks for AY {selectedYear}
                </CardDescription>
              </div>
              <Select
                value={problemFilter}
                onValueChange={(value) => setProblemFilter(value as 'all' | ProblemCategory)}
              >
                <SelectTrigger className="h-8 w-full sm:w-[170px] text-[10px] font-black uppercase">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs font-semibold">
                    All Problems ({problemCounts.all})
                  </SelectItem>
                  <SelectItem value="missing" className="text-xs font-semibold">
                    Missing Documents ({problemCounts.missing})
                  </SelectItem>
                  <SelectItem value="rejected" className="text-xs font-semibold">
                    Rejected ({problemCounts.rejected})
                  </SelectItem>
                  <SelectItem value="late" className="text-xs font-semibold">
                    Late Submissions ({problemCounts.late})
                  </SelectItem>
                  <SelectItem value="objective" className="text-xs font-semibold">
                    Objectives at Risk ({problemCounts.objective})
                  </SelectItem>
                  <SelectItem value="risk" className="text-xs font-semibold">
                    High / Escalated Risks ({problemCounts.risk})
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[360px]">
              {filteredProblems.length > 0 ? (
                <div className="divide-y">
                  {filteredProblems.map((problem) => (
                    <div key={problem.id} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/20">
                      <div
                        className={cn(
                          'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                          problem.severity === 'high'
                            ? 'border-rose-200 bg-rose-50 text-rose-600 dark:bg-rose-950/30'
                            : problem.severity === 'medium'
                              ? 'border-amber-200 bg-amber-50 text-amber-600 dark:bg-amber-950/30'
                              : 'border-muted bg-muted/30 text-muted-foreground',
                        )}
                      >
                        {problem.category === 'missing' ? (
                          <FileWarning className="h-4 w-4" />
                        ) : problem.category === 'rejected' ? (
                          <XCircle className="h-4 w-4" />
                        ) : problem.category === 'late' ? (
                          <Clock className="h-4 w-4" />
                        ) : problem.category === 'objective' ? (
                          <Target className="h-4 w-4" />
                        ) : (
                          <ShieldAlert className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[11px] font-bold text-foreground">{problem.unitName}</p>
                          <Badge variant="outline" className="text-[8px] font-black uppercase">
                            {problem.category === 'objective'
                              ? 'Objective'
                              : problem.category === 'risk'
                                ? 'Risk'
                                : problem.category}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-muted-foreground">{problem.title}</p>
                        <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground line-clamp-2">
                          {problem.detail}
                        </p>
                      </div>
                      <Button
                        asChild
                        size="sm"
                        variant="ghost"
                        className="h-7 shrink-0 text-[9px] font-black uppercase px-2"
                      >
                        <Link href={problem.href}>Review</Link>
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-[300px] flex flex-col items-center justify-center gap-2 text-muted-foreground">
                  <CheckCircle2 className="h-10 w-10 text-emerald-500/50" />
                  <p className="text-xs font-black uppercase tracking-wider">No problems in this filter</p>
                  <p className="text-[10px]">Nothing to review for AY {selectedYear} under the selected category.</p>
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2 shadow-sm border-border overflow-hidden" data-tour="overview-top-risks">
          <CardHeader className="border-b bg-muted/20 py-3">
            <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-600" /> Priority Risk Watch
            </CardTitle>
            <CardDescription className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Top open risks by rating and magnitude
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[360px]">
              {topRisks.length > 0 ? (
                <div className="divide-y">
                  {topRisks.map((risk) => (
                    <div key={risk.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                            {unitNameMap.get(risk.unitId) || 'Unassigned unit'}
                          </p>
                          <p className="mt-0.5 text-[11px] font-bold text-foreground line-clamp-2">
                            {risk.description || risk.objective || 'Untitled risk'}
                          </p>
                        </div>
                        <Badge
                          variant={ALERT_RATINGS.has(risk.preTreatment?.rating || '') ? 'destructive' : 'secondary'}
                          className="shrink-0 text-[8px] font-black uppercase"
                        >
                          {risk.preTreatment?.rating || 'Low'}
                        </Badge>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[9px] font-semibold text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="h-2.5 w-2.5" /> {risk.status}
                        </span>
                        <span className="flex items-center gap-1">
                          <Gauge className="h-2.5 w-2.5" /> Magnitude {risk.preTreatment?.magnitude ?? '—'}
                        </span>
                        {risk.targetDate && (
                          <span className="flex items-center gap-1">
                            <CalendarIcon className="h-2.5 w-2.5" /> Target {formatDate(risk.targetDate)}
                          </span>
                        )}
                        {risk.isEscalated && <Badge className="text-[8px] h-4 px-1.5">ESCALATED</Badge>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-[300px] flex flex-col items-center justify-center gap-2 text-muted-foreground">
                  <ShieldAlert className="h-10 w-10 opacity-20" />
                  <p className="text-xs font-bold uppercase tracking-wider">No open risks</p>
                  <p className="text-[10px]">Open risks for AY {selectedYear} will appear here.</p>
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
