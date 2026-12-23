'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { renderToStaticMarkup } from 'react-dom/server';
import { LedgerNumber, LedgerRule } from '@/components/motion/motion-primitives';

const Compliance4DSkyline = dynamic(
  () => import('./strategic/compliance-4d-skyline').then((m) => m.Compliance4DSkyline),
  {
    ssr: false,
    loading: () => (
      <div className="h-[520px] w-full rounded-xl border border-border bg-card flex items-center justify-center text-xs text-muted-foreground">
        Loading 4D WebGL Compliance Skyline...
      </div>
    ),
  },
);
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  LayoutDashboard,
  Compass,
  Award,
  GraduationCap,
  ShieldCheck,
  Layers,
  AlertTriangle,
  Building2,
  Printer,
  ExternalLink,
  Briefcase,
  Settings,
  ArrowRight,
  Target,
  Landmark,
  Box,
} from 'lucide-react';
import type {
  Submission,
  Risk,
  CorrectiveActionRequest,
  ProgramComplianceRecord,
  AcademicProgram,
  AuditSchedule,
  Unit,
  Campus,
  Cycle,
  User as AppUser,
  ArchipelagicStatements,
} from '@/lib/types';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from '@/firebase/firestore-wrapper';
import { ArchipelagicIntelligenceTab } from '@/components/dashboard/executive/archipelagic-intelligence-tab';
import { SucLevellingDashboardTab } from '@/components/dashboard/strategic/suc-levelling-dashboard-tab';
import { ChedMonitoringView } from '@/components/programs/ched-monitoring-view';
import { ChedIsaDashboardTab } from '@/components/dashboard/strategic/ched-isa-dashboard-tab';
import { AccreditationPerformanceTab } from '@/components/dashboard/executive/accreditation-performance-tab';
import { ExecutiveRiskIntelligence } from '@/components/dashboard/executive/executive-risk-intelligence';
import { IslandCampusEquityTab } from '@/components/dashboard/strategic/island-campus-equity-tab';
import { ExecutiveOverview } from '@/components/dashboard/executive-overview';
import { KpiDashboardTab } from '@/components/dashboard/kpi-dashboard-tab';
import { DashboardDataReviewRibbon } from '@/components/dashboard/dashboard-data-review-ribbon';
import { UnifiedDashboardPrintTemplate } from '@/components/dashboard/unified-dashboard-print-template';
import { openInstitutionalPrintPreview } from '@/lib/print-preview';
import { useToast } from '@/hooks/use-toast';
import { getUnitProgramsChedWarnings } from '@/lib/ched-compliance-warnings';
import { calculateAaccupCoverage } from '@/lib/aaccup-coverage';
import { calculateBaselineKraScores, evaluateSucClassification } from '@/lib/suc-levelling-engine';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const DASHBOARD_TAB_LABELS: Record<string, string> = {
  overview: '1. Executive Overview',
  'archipelagic-intelligence': '2. Archipelagic Intelligence (AQ)',
  'suc-levelling': '3. SUC Levelling',
  'ched-monitoring': '4. CHED Program Monitoring',
  eoms: '5. EOMS (ISO 21001:2025)',
  'ched-isa': '6. CHED ISA',
  aaccup: '7. AACCUP Accreditation',
  'risk-intelligence': '8. Risk Intelligence',
  'campus-equity': '9. Island Campus Equity',
  kpis: '10. KPIs & Scorecards',
};

const DASHBOARD_PRINT_EXTRA_CSS = `
    #print-content { width: 100%; }
    #print-content *, #print-content *::before, #print-content *::after {
      animation: none !important;
      transition: none !important;
    }
    #print-content .sticky {
      position: static !important;
      top: auto !important;
      margin-left: 0 !important;
      margin-right: 0 !important;
      padding-left: 0 !important;
      padding-right: 0 !important;
      backdrop-filter: none !important;
    }
    #print-content .institutional-header {
      background: #fff !important;
      border-bottom: 1px solid #cbd5e1 !important;
    }
    #print-content [data-radix-scroll-area-viewport] {
      overflow: visible !important;
      height: auto !important;
      max-height: none !important;
    }
    #print-content div:has(> [data-radix-scroll-area-viewport]) {
      overflow: visible !important;
      height: auto !important;
      max-height: none !important;
    }
    #print-content [data-radix-scroll-area-scrollbar] { display: none !important; }
    #print-content button, #print-content select, #print-content textarea,
    #print-content input, #print-content [role="tablist"] { display: none !important; }
    #print-content table { width: 100% !important; font-size: 8pt; }
    #print-content thead { display: table-header-group; }
    #print-content tr, #print-content svg, #print-content .recharts-wrapper,
    #print-content .recharts-responsive-container { break-inside: avoid; page-break-inside: avoid; }
    #print-content svg { max-width: 100% !important; height: auto !important; }
    #print-content img { max-width: 100%; }
    #print-content a { color: inherit !important; text-decoration: none !important; }
    .print-heading { break-after: avoid; page-break-after: avoid; }
`;

export interface UnifiedHomeDashboardProps {
  submissions: Submission[];
  risks: Risk[];
  cars: CorrectiveActionRequest[];
  allCompliances: ProgramComplianceRecord[];
  academicPrograms: AcademicProgram[];
  schedules: AuditSchedule[];
  units: Unit[];
  campuses: Campus[];
  cycles?: Cycle[];
  selectedYear: number;
  defaultTab?: string;
  allowWorkspaceSwitch?: boolean;
  onSwitchToWorkspace?: () => void;
  userRole?: string | null;
  isAdmin?: boolean;
  initialScope?: 'university' | 'unit';
  userProfile?: AppUser | null;
  reviewableUnitIds?: string[];
}

export function UnifiedHomeDashboard({
  submissions = [],
  risks = [],
  cars = [],
  allCompliances = [],
  academicPrograms = [],
  schedules = [],
  units = [],
  campuses = [],
  cycles = [],
  selectedYear,
  defaultTab = 'overview',
  allowWorkspaceSwitch = true,
  onSwitchToWorkspace,
  userRole,
  isAdmin,
  initialScope = 'university',
  userProfile,
  reviewableUnitIds = [],
}: UnifiedHomeDashboardProps) {
  const [activeTab, setActiveTab] = useState(defaultTab || 'overview');
  const [scope, setScope] = useState<'university' | 'unit'>(initialScope);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(userProfile?.unitId || units?.[0]?.id || '');
  const dashboardRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const firestore = useFirestore();
  const statementsRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system', 'archipelagicStatements') : null),
    [firestore],
  );
  const { data: archipelagicStatements, isLoading: isLoadingStatements } =
    useDoc<ArchipelagicStatements>(statementsRef);

  const currentUnit = useMemo(() => {
    return units.find((u) => u.id === selectedUnitId);
  }, [units, selectedUnitId]);
  const canSelectAnyUnit =
    isAdmin ||
    userRole?.toLowerCase()?.includes('director') ||
    userRole?.toLowerCase()?.includes('supervisor') ||
    userRole?.toLowerCase()?.includes('vice president') ||
    userRole?.toLowerCase()?.includes('president');
  const availableUnitOptions = canSelectAnyUnit
    ? units
    : units.filter((unit) => unit.id === userProfile?.unitId || reviewableUnitIds.includes(unit.id));

  useEffect(() => {
    if (userProfile?.unitId) {
      setSelectedUnitId(userProfile.unitId);
    } else if (
      !canSelectAnyUnit &&
      availableUnitOptions.length === 1 &&
      selectedUnitId !== availableUnitOptions[0].id
    ) {
      setSelectedUnitId(availableUnitOptions[0].id);
    }
  }, [userProfile?.unitId, userProfile?.campusId, availableUnitOptions, canSelectAnyUnit]);

  // Filter metrics and datasets when in unit scope
  const scopedSubmissions = useMemo(() => {
    if (scope === 'university') return submissions;
    return submissions.filter((s) => s.unitId === selectedUnitId);
  }, [submissions, scope, selectedUnitId]);

  const scopedCars = useMemo(() => {
    if (scope === 'university') return cars;
    return cars.filter(
      (c) => c.unitId === selectedUnitId || c.assignedUnits?.some((au) => au.unitId === selectedUnitId),
    );
  }, [cars, scope, selectedUnitId]);

  const scopedRisks = useMemo(() => {
    if (scope === 'university') return risks;
    return risks.filter((r) => r.unitId === selectedUnitId);
  }, [risks, scope, selectedUnitId]);

  const scopedPrograms = useMemo(() => {
    if (scope === 'university') return academicPrograms;
    if (!currentUnit) return academicPrograms;
    const campusList = currentUnit.campusIds || [];
    const progs = academicPrograms.filter((p) => campusList.includes(p.campusId));
    return progs.length > 0 ? progs : academicPrograms;
  }, [academicPrograms, scope, currentUnit]);

  // Compute key executive pulse metrics
  const executivePulse = useMemo(() => {
    const activeProgs = scopedPrograms.filter((p) => p.isActive !== false);
    const totalPrograms = activeProgs.length;

    // Compliance lookup
    const complianceMap = new Map<string, ProgramComplianceRecord>();
    allCompliances.forEach((c) => {
      if (!complianceMap.has(c.programId) || c.academicYear === selectedYear) {
        complianceMap.set(c.programId, c);
      }
    });

    let copcCount = 0;

    activeProgs.forEach((p) => {
      const comp = complianceMap.get(p.id);
      if (comp?.ched?.copcStatus === 'With COPC') copcCount++;
    });

    const copcRate = totalPrograms > 0 ? Math.round((copcCount / totalPrograms) * 100) : 0;
    const aaccupCoverage = calculateAaccupCoverage(activeProgs, complianceMap);

    // Warnings & Enrollment from CHED Engine
    const warningSummary = getUnitProgramsChedWarnings(activeProgs, allCompliances, selectedYear);
    const totalRecordedStudents = warningSummary.summaries.reduce(
      (sum, s) => sum + (s.enrollmentSummary.firstSemCount || s.enrollmentSummary.secondSemCount || 0),
      0,
    );

    // CARs resolution rate
    const totalCars = scopedCars.length;
    const closedCars = scopedCars.filter((c) => c.status === 'Closed').length;
    const carResolutionRate = totalCars > 0 ? Math.round((closedCars / totalCars) * 100) : 100;

    // High Risks
    const highRisksCount = scopedRisks.filter(
      (r) => (r.preTreatment?.rating === 'High' || r.preTreatment?.rating === 'Very High') && r.status !== 'Closed',
    ).length;

    // Live SUC Levelling Evaluation from real database metrics
    const baselineSuc = calculateBaselineKraScores(
      scopedPrograms,
      allCompliances,
      scopedSubmissions,
      selectedYear,
      undefined,
      scopedCars,
      scopedRisks,
    );
    const sucEval = evaluateSucClassification(baselineSuc);

    return {
      totalPrograms,
      copcCount,
      copcRate,
      accreditedCount: aaccupCoverage.accreditedCount,
      accreditedRate: aaccupCoverage.rate,
      accreditableProgramCount: aaccupCoverage.eligibleCount,
      totalRecordedStudents,
      warningCount: warningSummary.warningProgramsCount,
      totalCars,
      closedCars,
      carResolutionRate,
      highRisksCount,
      sucLevel: sucEval.achievedLevel,
      sucScore: sucEval.totalScore,
    };
  }, [scopedPrograms, allCompliances, scopedCars, scopedRisks, scopedSubmissions, selectedYear]);

  const handlePrintBriefing = () => {
    const dashboardNode = dashboardRef.current;
    if (!dashboardNode) {
      toast({
        title: 'Print unavailable',
        description: 'The dashboard is not ready yet. Please try again.',
        variant: 'destructive',
      });
      return;
    }

    try {
      const clone = dashboardNode.cloneNode(true) as HTMLElement;

      clone
        .querySelectorAll('[role="tablist"], button, select, textarea, input, [role="combobox"], [data-print-hide]')
        .forEach((node) => node.remove());
      clone.querySelectorAll('[role="tabpanel"][data-state="inactive"]').forEach((node) => node.remove());
      clone.querySelectorAll('[data-radix-scroll-area-scrollbar]').forEach((node) => node.remove());
      clone.querySelectorAll('.sticky').forEach((node) => {
        const element = node as HTMLElement;
        element.style.position = 'static';
        element.style.top = 'auto';
      });

      const activeTabLabel = DASHBOARD_TAB_LABELS[activeTab] || 'Dashboard Briefing';
      const generatedAt = new Date();
      const generatedBy = userProfile
        ? [userProfile.firstName, userProfile.lastName].filter(Boolean).join(' ').trim()
        : '';

      const reportHtml = renderToStaticMarkup(
        <UnifiedDashboardPrintTemplate
          activeTabLabel={activeTabLabel}
          scope={scope}
          unitName={currentUnit?.name}
          selectedYear={selectedYear}
          generatedBy={generatedBy || undefined}
          generatedAt={generatedAt}
          contentHtml={clone.outerHTML}
        />,
      );

      const documentTitle = `${
        scope === 'university' ? 'Institutional' : 'Unit'
      } Briefing — ${activeTabLabel} — AY ${selectedYear}`;

      const printWindow = openInstitutionalPrintPreview({
        title: documentTitle,
        contentHtml: reportHtml,
        pageSize: '13in 8.5in',
        previewWidth: '13in',
        toolbarLabel: 'Print / Save as PDF',
        description: 'Preview the briefing below, then print or save it as a PDF.',
        extraCss: DASHBOARD_PRINT_EXTRA_CSS,
      });

      if (!printWindow) {
        toast({
          title: 'Print window blocked',
          description: 'Allow pop-ups for this site to generate the printable briefing.',
          variant: 'destructive',
        });
        return;
      }
    } catch (error) {
      console.error('Failed to generate dashboard print briefing', error);
      toast({
        title: 'Print generation failed',
        description: 'An error occurred while building the printable briefing. Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <Tabs ref={dashboardRef} value={activeTab} onValueChange={setActiveTab} className="space-y-6">
      {/* Institutional Top Control Bar */}
      <div className="sticky top-0 z-30 pt-2 pb-3 -mx-4 px-4 lg:-mx-8 lg:px-8 bg-background/95 backdrop-blur-md border-b institutional-header space-y-3">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase tracking-wider">
                {scope === 'university' ? 'Institutional Decision Support' : 'Delivery Unit Operations'}
              </Badge>
              <Badge
                variant="outline"
                className="text-emerald-700 border-emerald-300 bg-emerald-50 text-[9px] font-bold"
              >
                AY {selectedYear}
              </Badge>
              <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                Romblon State University EOMS
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 mt-1">
              {scope === 'university' ? 'Unified Institutional Home Dashboard' : 'Unit Operations & Decision Dashboard'}
            </h1>
            {scope === 'unit' && currentUnit && (
              <p className="text-xs text-slate-500 font-semibold mt-0.5 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-primary" />
                <span>
                  Unit View: <strong className="text-slate-800 dark:text-slate-200">{currentUnit.name}</strong>
                </span>
              </p>
            )}
          </div>

          {/* Quick Actions, Scope Switcher & Workspace Switcher */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Prominent Scope Switcher (Institutional vs Unit) */}
            <div className="flex items-center p-0.5 bg-slate-200/80 dark:bg-slate-800 rounded-lg border border-slate-300/60 dark:border-slate-700">
              <Button
                type="button"
                variant={scope === 'university' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setScope('university')}
                className={cn(
                  'h-7 px-2.5 text-[10px] font-black uppercase tracking-wider rounded-md transition-all gap-1.5',
                  scope === 'university' && 'bg-primary text-primary-foreground shadow-sm',
                )}
              >
                <Landmark className="h-3 w-3" />
                <span>Institutional</span>
              </Button>
              <Button
                type="button"
                variant={scope === 'unit' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setScope('unit')}
                className={cn(
                  'h-7 px-2.5 text-[10px] font-black uppercase tracking-wider rounded-md transition-all gap-1.5',
                  scope === 'unit' && 'bg-primary text-primary-foreground shadow-sm',
                )}
              >
                <Building2 className="h-3 w-3" />
                <span>Unit View</span>
              </Button>
            </div>

            {/* If in unit scope, allow selection if Admin/Supervisor or show unit name badge */}
            {scope === 'unit' && (
              <>
                {canSelectAnyUnit || availableUnitOptions.length > 1 ? (
                  <Select value={selectedUnitId} onValueChange={setSelectedUnitId}>
                    <SelectTrigger className="h-8 text-xs font-bold w-[200px] bg-white dark:bg-slate-900 border-slate-300">
                      <SelectValue placeholder="Select Unit..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableUnitOptions.map((u) => (
                        <SelectItem key={u.id} value={u.id} className="text-xs">
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge
                    variant="outline"
                    className="h-8 px-2.5 text-xs font-bold bg-white dark:bg-slate-900 border-primary/30 text-primary"
                  >
                    {currentUnit?.name || 'Assigned Unit'}
                  </Badge>
                )}
              </>
            )}

            {allowWorkspaceSwitch && onSwitchToWorkspace && (
              <Button
                onClick={onSwitchToWorkspace}
                variant="outline"
                size="sm"
                className="h-8 text-xs font-black uppercase tracking-wider gap-1.5 border-slate-300 hover:bg-slate-100"
              >
                <Briefcase className="h-3.5 w-3.5 text-primary" />
                <span>My Unit Workspace</span>
              </Button>
            )}

            {isAdmin && (
              <Link href="/settings?tab=home-dashboard">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs font-bold uppercase tracking-wider gap-1 text-slate-600 hover:text-primary"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Settings</span>
                </Button>
              </Link>
            )}

            <Button
              onClick={handlePrintBriefing}
              variant="outline"
              size="sm"
              className="h-8 text-xs font-black uppercase tracking-wider gap-1 shadow-sm"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Print Briefing</span>
            </Button>
          </div>
        </div>

        <DashboardDataReviewRibbon
          scope={scope}
          selectedUnitId={selectedUnitId}
          selectedYear={selectedYear}
          units={units}
          submissions={submissions}
          risks={risks}
          cars={cars}
          compliances={allCompliances}
          programs={academicPrograms}
          schedules={schedules}
        />

        {/* 9 Framework Tabs Navigation List */}
        <ScrollArea className="w-full">
          <TabsList className="bg-muted p-1 border shadow-sm w-max min-w-max h-10 animate-tab-highlight rounded-md whitespace-nowrap">
            <TabsTrigger
              value="overview"
              onClick={() => setActiveTab('overview')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-indigo-600" />
              1. Overview
            </TabsTrigger>

            <TabsTrigger
              value="archipelagic-intelligence"
              onClick={() => setActiveTab('archipelagic-intelligence')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <Compass className="h-3.5 w-3.5 text-sky-600" />
              2. Archipelagic Intelligence (AQ)
            </TabsTrigger>

            <TabsTrigger
              value="suc-levelling"
              onClick={() => setActiveTab('suc-levelling')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <Award className="h-3.5 w-3.5 text-amber-600" />
              3. SUC Levelling
            </TabsTrigger>

            <TabsTrigger
              value="ched-monitoring"
              onClick={() => setActiveTab('ched-monitoring')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <GraduationCap className="h-3.5 w-3.5 text-emerald-600" />
              4. CHED Program Monitoring
              {executivePulse.warningCount > 0 && (
                <span className="ml-1 px-1 py-0.2 rounded-full text-[8px] bg-amber-500 text-white font-mono font-bold">
                  {executivePulse.warningCount}
                </span>
              )}
            </TabsTrigger>

            <TabsTrigger
              value="eoms"
              onClick={() => setActiveTab('eoms')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
              5. EOMS (ISO 21001:2025)
            </TabsTrigger>

            <TabsTrigger
              value="ched-isa"
              onClick={() => setActiveTab('ched-isa')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <Layers className="h-3.5 w-3.5 text-purple-600" />
              6. CHED ISA
            </TabsTrigger>

            <TabsTrigger
              value="aaccup"
              onClick={() => setActiveTab('aaccup')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <Award className="h-3.5 w-3.5 text-rose-600" />
              7. AACCUP Accreditation
            </TabsTrigger>

            <TabsTrigger
              value="risk-intelligence"
              onClick={() => setActiveTab('risk-intelligence')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-orange-600" />
              8. Risk Intelligence
            </TabsTrigger>

            <TabsTrigger
              value="campus-equity"
              onClick={() => setActiveTab('campus-equity')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <Building2 className="h-3.5 w-3.5 text-teal-600" />
              9. Island Campus Equity
            </TabsTrigger>

            <TabsTrigger
              value="kpis"
              onClick={() => setActiveTab('kpis')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <Target className="h-3.5 w-3.5 text-indigo-600" />
              10. KPIs & Scorecards
            </TabsTrigger>

            <TabsTrigger
              value="4d-skyline"
              onClick={() => setActiveTab('4d-skyline')}
              className="text-[10px] font-black uppercase tracking-wider px-3.5 h-8 gap-1.5"
            >
              <Box className="h-3.5 w-3.5 text-emerald-700" />
              11. 4D Skyline
            </TabsTrigger>
          </TabsList>
        </ScrollArea>
      </div>

      {/* TAB 1: OVERVIEW */}
      <TabsContent value="overview" className="space-y-6 animate-in fade-in duration-300">
        {/* Archipelagic University Institutional Charter */}
        <Card className="overflow-hidden border border-border bg-card shadow-sm">
          <div className="bg-primary/[0.04] border-b border-border px-6 py-4 text-center flex flex-col items-center justify-center gap-1">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-foreground">
              Bridging Islands, Building Futures.
            </h2>
            <span className="font-mono text-xs text-muted-foreground">
              Romblon State University · AY {selectedYear}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border">
            <div className="p-6 space-y-2.5 text-center flex flex-col items-center">
              <div className="flex flex-col items-center gap-2">
                <span className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Target className="h-4 w-4" />
                </span>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Archipelagic University Vision
                </h3>
              </div>
              {isLoadingStatements ? (
                <div className="space-y-2.5 py-1 w-full">
                  <div className="h-4 w-full animate-pulse rounded bg-muted" />
                  <div className="h-4 w-5/6 mx-auto animate-pulse rounded bg-muted" />
                  <div className="h-4 w-2/3 mx-auto animate-pulse rounded bg-muted" />
                </div>
              ) : (
                <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-foreground/90">
                  {archipelagicStatements?.vision?.trim() || 'No vision statement has been set yet.'}
                </p>
              )}
            </div>

            <div className="p-6 space-y-2.5 text-center flex flex-col items-center">
              <div className="flex flex-col items-center gap-2">
                <span className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Compass className="h-4 w-4" />
                </span>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Archipelagic University Mission
                </h3>
              </div>
              {isLoadingStatements ? (
                <div className="space-y-2.5 py-1 w-full">
                  <div className="h-4 w-full animate-pulse rounded bg-muted" />
                  <div className="h-4 w-5/6 mx-auto animate-pulse rounded bg-muted" />
                  <div className="h-4 w-2/3 mx-auto animate-pulse rounded bg-muted" />
                </div>
              ) : (
                <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-foreground/90">
                  {archipelagicStatements?.mission?.trim() || 'No mission statement has been set yet.'}
                </p>
              )}
            </div>

            <div className="p-6 space-y-2.5 text-center flex flex-col items-center">
              <div className="flex flex-col items-center gap-2">
                <span className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Archipelagic University Quality Policy
                </h3>
              </div>
              {isLoadingStatements ? (
                <div className="space-y-2.5 py-1 w-full">
                  <div className="h-4 w-full animate-pulse rounded bg-muted" />
                  <div className="h-4 w-5/6 mx-auto animate-pulse rounded bg-muted" />
                  <div className="h-4 w-2/3 mx-auto animate-pulse rounded bg-muted" />
                </div>
              ) : (
                <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-foreground/90">
                  {archipelagicStatements?.qualityPolicy?.trim() || 'No quality policy statement has been set yet.'}
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Interactive Executive Pulse Scorecards */}
        <LedgerRule className="mb-1" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <button
            type="button"
            onClick={() => setActiveTab('ched-monitoring')}
            className="group text-center items-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-card card-institutional-surface p-4 hover:border-primary/45 transition-all flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="text-xs font-medium text-muted-foreground">Active Programs</span>
            <span className="font-display text-3xl font-bold tabular-nums text-foreground">
              <LedgerNumber value={executivePulse.totalPrograms} scopeKey={selectedYear} />
            </span>
            <Badge variant="outline" className="text-[11px] font-medium px-2.5 py-0 bg-background/80">
              Catalog
            </Badge>
            <span className="inline-flex items-center justify-center gap-1 text-xs text-muted-foreground">
              Across {campuses.length || 8} Campuses
              <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ched-monitoring')}
            className="group text-center items-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-card card-institutional-surface p-4 hover:border-primary/45 transition-all flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="text-xs font-medium text-muted-foreground">COPC Compliance</span>
            <span className="font-display text-3xl font-bold tabular-nums text-foreground">
              <LedgerNumber value={executivePulse.copcRate} suffix="%" scopeKey={selectedYear} />
            </span>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                executivePulse.copcRate >= 80
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : executivePulse.copcRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {executivePulse.copcRate >= 80 ? 'On Track' : executivePulse.copcRate >= 50 ? 'Monitor' : 'Action'}
            </Badge>
            <div className="space-y-1.5 w-full">
              <div className="relative h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    executivePulse.copcRate >= 80
                      ? 'bg-primary'
                      : executivePulse.copcRate >= 50
                        ? 'bg-amber-600'
                        : 'bg-destructive',
                  )}
                  style={{ width: `${Math.min(100, executivePulse.copcRate)}%` }}
                />
                <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center justify-center gap-1 text-xs text-muted-foreground font-data tabular-nums">
                {executivePulse.copcCount} of {executivePulse.totalPrograms} certified
                <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('aaccup')}
            className="group text-center items-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-card card-institutional-surface p-4 hover:border-primary/45 transition-all flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="text-xs font-medium text-muted-foreground">AACCUP Accredited</span>
            <span className="font-display text-3xl font-bold tabular-nums text-foreground">
              <LedgerNumber value={executivePulse.accreditedRate} suffix="%" scopeKey={selectedYear} />
            </span>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                executivePulse.accreditedRate >= 80
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : executivePulse.accreditedRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {executivePulse.accreditedRate >= 80
                ? 'On Track'
                : executivePulse.accreditedRate >= 50
                  ? 'Monitor'
                  : 'Action'}
            </Badge>
            <div className="space-y-1.5 w-full">
              <div className="relative h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    executivePulse.accreditedRate >= 80
                      ? 'bg-primary'
                      : executivePulse.accreditedRate >= 50
                        ? 'bg-amber-600'
                        : 'bg-destructive',
                  )}
                  style={{ width: `${Math.min(100, executivePulse.accreditedRate)}%` }}
                />
                <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center justify-center gap-1 text-xs text-muted-foreground font-data tabular-nums">
                {executivePulse.accreditedCount} of {executivePulse.accreditableProgramCount} eligible
                <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('suc-levelling')}
            className="group text-center items-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-card card-institutional-surface p-4 hover:border-primary/45 transition-all flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="text-xs font-medium text-muted-foreground">SUC Levelling</span>
            <span className="font-display text-3xl font-bold tabular-nums text-foreground">
              {executivePulse.sucLevel}
            </span>
            <Badge
              variant="outline"
              className="text-[11px] font-data font-medium px-2.5 py-0 border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            >
              {executivePulse.sucScore.toFixed(1)} pts
            </Badge>
            <div className="space-y-1.5 w-full">
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-600 dark:bg-amber-500 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, executivePulse.sucScore))}%` }}
                />
              </div>
              <span className="inline-flex items-center justify-center gap-1 text-xs text-muted-foreground">
                DBM-CHED classification
                <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('eoms')}
            className="group text-center items-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-card card-institutional-surface p-4 hover:border-primary/45 transition-all flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="text-xs font-medium text-muted-foreground">CAR Resolution</span>
            <span className="font-display text-3xl font-bold tabular-nums text-foreground">
              <LedgerNumber value={executivePulse.carResolutionRate} suffix="%" scopeKey={selectedYear} />
            </span>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                executivePulse.carResolutionRate >= 80
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : executivePulse.carResolutionRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {executivePulse.carResolutionRate >= 80
                ? 'On Track'
                : executivePulse.carResolutionRate >= 50
                  ? 'Monitor'
                  : 'Action'}
            </Badge>
            <div className="space-y-1.5 w-full">
              <div className="relative h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    executivePulse.carResolutionRate >= 80
                      ? 'bg-primary'
                      : executivePulse.carResolutionRate >= 50
                        ? 'bg-amber-600'
                        : 'bg-destructive',
                  )}
                  style={{ width: `${Math.min(100, executivePulse.carResolutionRate)}%` }}
                />
                <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center justify-center gap-1 text-xs text-muted-foreground font-data tabular-nums">
                {executivePulse.closedCars} of {executivePulse.totalCars} closed
                <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ched-monitoring')}
            className="group text-center items-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-card card-institutional-surface p-4 hover:border-primary/45 transition-all flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="text-xs font-medium text-muted-foreground">CHED Warnings</span>
            <span
              className={cn(
                'font-display text-3xl font-bold tabular-nums',
                executivePulse.warningCount === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive',
              )}
            >
              <LedgerNumber value={executivePulse.warningCount} scopeKey={selectedYear} />
            </span>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                executivePulse.warningCount === 0
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {executivePulse.warningCount === 0 ? 'Clear' : 'Needs Review'}
            </Badge>
            <span className="inline-flex items-center justify-center gap-1 text-xs text-muted-foreground">
              {executivePulse.warningCount === 0 ? 'All enrollment logs clear' : 'Programs flagged for review'}
              <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </span>
          </button>
        </div>

        {/* Institutional Crosswalk Banner */}
        <Card className="border-border bg-card shadow-sm p-5 rounded-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="text-xs font-medium bg-muted/40">
                  Institutional Alignment Matrix
                </Badge>
                <span className="text-xs text-muted-foreground">Linked governance frameworks</span>
              </div>
              <h3 className="font-display text-base font-semibold tracking-tight text-foreground">
                Cross-Framework Institutional Decision-Making
              </h3>
              <p className="text-xs text-muted-foreground max-w-3xl leading-relaxed">
                Every metric in the RSU EOMS feeds directly into national regulatory and quality assurance standards:
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {[
                  { label: 'SUC Levelling (DBM-CHED)', tab: 'suc-levelling' },
                  { label: 'CHED COPC & Monitoring', tab: 'ched-monitoring' },
                  { label: 'EOMS ISO 21001:2025', tab: 'eoms' },
                  { label: 'CHED ISA', tab: 'ched-isa' },
                  { label: 'AACCUP Accreditation', tab: 'aaccup' },
                ].map((fw) => (
                  <button
                    key={fw.tab}
                    type="button"
                    onClick={() => setActiveTab(fw.tab)}
                    className="rounded-md border border-border bg-muted/40 hover:bg-primary/10 hover:border-primary/40 px-2.5 py-1 text-xs font-medium text-foreground transition-colors"
                  >
                    {fw.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                onClick={() => setActiveTab('suc-levelling')}
                size="sm"
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs h-9 px-4"
              >
                Explore SUC Levelling <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
              </Button>
            </div>
          </div>
        </Card>

        {/* Embedded Full Executive Overview */}
        <ExecutiveOverview
          submissions={submissions}
          risks={risks}
          cars={cars}
          allCompliances={allCompliances}
          academicPrograms={academicPrograms}
          schedules={schedules}
          units={units}
          campuses={campuses}
          cycles={cycles}
          selectedYear={selectedYear}
          scope="university"
        />
      </TabsContent>

      {/* TAB 2: ARCHIPELAGIC INTELLIGENCE (AQ) */}
      <TabsContent value="archipelagic-intelligence" className="space-y-6 animate-in fade-in duration-300">
        <ArchipelagicIntelligenceTab
          campuses={campuses}
          allUnits={units}
          academicPrograms={academicPrograms}
          allCompliances={allCompliances}
          selectedYear={selectedYear}
        />
      </TabsContent>

      {/* TAB 3: SUC LEVELLING */}
      <TabsContent value="suc-levelling" className="space-y-6 animate-in fade-in duration-300">
        <SucLevellingDashboardTab
          academicPrograms={academicPrograms}
          allCompliances={allCompliances}
          submissions={submissions}
          campuses={campuses}
          units={units}
          selectedYear={selectedYear}
          cars={cars}
          risks={risks}
        />
      </TabsContent>

      {/* TAB 4: CHED PROGRAM MONITORING */}
      <TabsContent value="ched-monitoring" className="space-y-6 animate-in fade-in duration-300">
        <ChedMonitoringView
          programs={academicPrograms}
          compliances={allCompliances}
          campuses={campuses}
          units={units}
          selectedYear={selectedYear}
        />
      </TabsContent>

      {/* TAB 5: EOMS (ISO 21001:2025) */}
      <TabsContent value="eoms" className="space-y-6 animate-in fade-in duration-300">
        <Card className="border-border bg-card text-card-foreground p-6 rounded-xl shadow-sm">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="space-y-1.5">
              <Badge variant="outline" className="bg-muted/40 text-xs font-medium">
                International Standard
              </Badge>
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
                <ShieldCheck className="h-6 w-6 text-primary shrink-0" />
                EOMS (ISO 21001:2025) Quality Management System
              </h2>
              <p className="text-xs text-muted-foreground max-w-2xl">
                Plan-Do-Check-Act (PDCA) governance, Internal Quality Audit (IQA) performance, and Corrective Action
                Requests (CAR) aging.
              </p>
            </div>
          </div>
        </Card>

        <ExecutiveOverview
          submissions={submissions}
          risks={risks}
          cars={cars}
          allCompliances={allCompliances}
          academicPrograms={academicPrograms}
          schedules={schedules}
          units={units}
          campuses={campuses}
          cycles={cycles}
          selectedYear={selectedYear}
          scope="university"
        />
      </TabsContent>

      {/* TAB 6: CHED ISA */}
      <TabsContent value="ched-isa" className="space-y-6 animate-in fade-in duration-300">
        <ChedIsaDashboardTab
          academicPrograms={academicPrograms}
          allCompliances={allCompliances}
          submissions={submissions}
          campuses={campuses}
          units={units}
          selectedYear={selectedYear}
          cars={cars}
          risks={risks}
        />
      </TabsContent>

      {/* TAB 7: AACCUP ACCREDITATION */}
      <TabsContent value="aaccup" className="space-y-6 animate-in fade-in duration-300">
        <AccreditationPerformanceTab
          academicPrograms={academicPrograms}
          allCompliances={allCompliances}
          campuses={campuses}
          selectedYear={selectedYear}
        />
      </TabsContent>

      {/* TAB 8: RISK INTELLIGENCE */}
      <TabsContent value="risk-intelligence" className="space-y-6 animate-in fade-in duration-300">
        <ExecutiveRiskIntelligence risks={risks} allUnits={units} campuses={campuses} selectedYear={selectedYear} />
      </TabsContent>

      {/* TAB 9: ISLAND CAMPUS EQUITY */}
      <TabsContent value="campus-equity" className="space-y-6 animate-in fade-in duration-300">
        <IslandCampusEquityTab
          campuses={campuses}
          academicPrograms={academicPrograms}
          allCompliances={allCompliances}
          submissions={submissions}
          units={units}
          selectedYear={selectedYear}
        />
      </TabsContent>

      {/* TAB 10: KPIS & SCORECARDS */}
      <TabsContent value="kpis" className="space-y-6 animate-in fade-in duration-300">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5 bg-card border border-border rounded-xl shadow-sm">
          <div className="space-y-1.5">
            <Badge variant="outline" className="text-xs font-medium bg-muted/40">
              Institutional &amp; Unit Performance
            </Badge>
            <h2 className="font-display text-xl md:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Target className="h-5 w-5 text-primary shrink-0" />
              Key Performance Indicators (KPIs) &amp; Scorecards
            </h2>
            <p className="text-xs text-muted-foreground max-w-2xl">
              Continuous quality metrics, institutional targets, delivery unit performance, ISO compliance, and client
              satisfaction scorecards.
            </p>
          </div>
          <Link href="/kpi-dashboard">
            <Button size="sm" variant="outline" className="h-8 text-xs font-medium gap-1.5">
              <ExternalLink className="h-3.5 w-3.5" /> Open Dedicated KPI Studio
            </Button>
          </Link>
        </div>

        <KpiDashboardTab
          submissions={scopedSubmissions}
          risks={scopedRisks}
          allUnits={units}
          allCycles={cycles || []}
          allCars={scopedCars}
          allAuditPlans={[]}
          selectedYear={selectedYear}
          initialScope={scope === 'unit' ? 'unit' : 'institution'}
          unitId={selectedUnitId}
        />
      </TabsContent>

      {/* TAB 11: 4D COMPLIANCE SKYLINE */}
      <TabsContent value="4d-skyline" className="space-y-6 animate-in fade-in duration-300">
        <Compliance4DSkyline campuses={campuses} units={units} submissions={submissions} selectedYear={selectedYear} />
      </TabsContent>
    </Tabs>
  );
}
