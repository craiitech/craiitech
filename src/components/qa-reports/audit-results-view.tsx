'use client';

import { useState, useMemo } from 'react';
import type {
  AuditPlan,
  AuditSchedule,
  AuditFinding,
  Unit,
  Campus,
  CorrectiveActionRequest,
  Signatories,
  ISOClause,
} from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  FileText,
  AlertTriangle,
  CheckCircle2,
  Printer,
  TrendingUp,
  Info,
  ShieldAlert,
  Target,
  Zap,
  Search,
  Gavel,
  History,
  ShieldCheck,
  Loader2,
  User,
  Building,
  School,
  Filter,
  Activity,
  ClipboardCheck,
  Star,
  Layers,
  Calendar,
  Clock,
  Building2,
  Undo2,
} from 'lucide-react';
import { Timestamp, collection, doc, query, where } from '@/firebase/firestore-wrapper';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn, parseDate } from '@/lib/utils';
import { format } from 'date-fns';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConsolidatedAuditReportTemplate } from './consolidated-audit-report-template';
import { useFirestore, useUser, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface AuditResultsViewProps {
  selectedYear: number;
  plans: AuditPlan[];
  schedules: AuditSchedule[];
  findings: AuditFinding[];
  units: Unit[];
  campuses: Campus[];
  cars: CorrectiveActionRequest[];
  isLoading: boolean;
}

export function AuditResultsView({
  selectedYear,
  plans,
  schedules,
  findings,
  units,
  campuses,
  cars,
  isLoading,
}: AuditResultsViewProps) {
  const firestore = useFirestore();
  const { user, userProfile, isAdmin, userRole } = useUser();
  const { toast } = useToast();
  const router = useRouter();

  const [isProcessingReport, setIsProcessingReport] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [vpFilter, setVpFilter] = useState<string>('all');
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [processTypeFilter, setProcessTypeFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState('non-conformance');

  const campusMap = useMemo(() => new Map(campuses.map((c) => [c.id, c.name])), [campuses]);
  const unitMap = useMemo(() => new Map(units.map((u) => [u.id, u.name])), [units]);

  const isoClausesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'isoClauses') : null), [firestore]);
  const { data: isoClauses } = useCollection<ISOClause>(isoClausesQuery);

  const signatoryRef = useMemoFirebase(() => (firestore ? doc(firestore, 'system', 'signatories') : null), [firestore]);
  const { data: signatories } = useDoc<Signatories>(signatoryRef);

  const vpUnitOptions = useMemo(() => {
    if (!units) return [];
    const assignedVpIds = new Set(units.map((u) => u.vicePresidentId).filter(Boolean) as string[]);
    return units
      .filter((u) => {
        const name = u.name.toLowerCase();
        const isExecutive =
          name.includes('vice president') ||
          name.includes('president') ||
          name.includes('chancellor') ||
          name.includes('ovp');
        return isExecutive || assignedVpIds.has(u.id);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [units]);

  const filteredUnits = useMemo(() => {
    let list = units;
    if (campusFilter !== 'all') {
      list = list.filter((u) => u.campusIds?.includes(campusFilter));
    }
    if (vpFilter !== 'all') {
      if (vpFilter === 'unassigned') {
        list = list.filter((u) => !u.vicePresidentId);
      } else {
        list = list.filter((u) => u.vicePresidentId === vpFilter || u.id === vpFilter);
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [units, campusFilter, vpFilter]);

  const getSupervisingOfficeName = (targetId?: string, targetName?: string) => {
    if (!units) return null;
    const u = units.find(
      (unit) => unit.id === targetId || unit.name.toLowerCase() === (targetName || '').toLowerCase(),
    );
    if (!u?.vicePresidentId) return null;
    return unitMap.get(u.vicePresidentId) || null;
  };

  /**
   * DATA PROCESSING PIPELINE WITH FILTERS
   */
  const kpis = useMemo(() => {
    const yearPlans = plans.filter((p) => Number(p.year) === Number(selectedYear));
    const planIds = new Set(yearPlans.map((p) => p.id));
    let filteredSchedules = schedules.filter((s) => {
      if (planIds.size > 0 && s.auditPlanId) {
        return planIds.has(s.auditPlanId);
      }
      if (s.scheduledDate) {
        try {
          const d = parseDate(s.scheduledDate);
          return d.getFullYear() === Number(selectedYear);
        } catch {
          return true;
        }
      }
      return true;
    });

    if (campusFilter !== 'all') filteredSchedules = filteredSchedules.filter((s) => s.campusId === campusFilter);

    if (vpFilter !== 'all') {
      const matchingUnitIds = new Set(
        units
          .filter((u) => {
            if (vpFilter === 'unassigned') return !u.vicePresidentId;
            return u.vicePresidentId === vpFilter || u.id === vpFilter;
          })
          .map((u) => u.id),
      );
      const matchingUnitNames = new Set(
        units
          .filter((u) => {
            if (vpFilter === 'unassigned') return !u.vicePresidentId;
            return u.vicePresidentId === vpFilter || u.id === vpFilter;
          })
          .map((u) => u.name.toLowerCase()),
      );

      filteredSchedules = filteredSchedules.filter((s) => {
        if (matchingUnitIds.has(s.targetId)) return true;
        if (matchingUnitNames.has((s.targetName || '').toLowerCase())) return true;
        const u = units.find(
          (unit) => unit.id === s.targetId || unit.name.toLowerCase() === (s.targetName || '').toLowerCase(),
        );
        if (u) {
          if (vpFilter === 'unassigned') return !u.vicePresidentId;
          return u.vicePresidentId === vpFilter || u.id === vpFilter;
        }
        return false;
      });
    }

    if (unitFilter !== 'all') filteredSchedules = filteredSchedules.filter((s) => s.targetId === unitFilter);
    if (processTypeFilter !== 'all')
      filteredSchedules = filteredSchedules.filter((s) => s.processCategory === processTypeFilter);
    if (searchTerm) {
      const low = searchTerm.toLowerCase();
      filteredSchedules = filteredSchedules.filter(
        (s) => s.targetName.toLowerCase().includes(low) || (s.auditorName || '').toLowerCase().includes(low),
      );
    }

    const scheduleIds = new Set(filteredSchedules.map((s) => s.id));
    const filteredFindings = findings.filter((f) => scheduleIds.has(f.auditScheduleId));

    const totalFindings = filteredFindings.length;
    const ncCount = filteredFindings.filter((f) => f.type === 'Non-Conformance').length;
    const ofiCount = filteredFindings.filter((f) => f.type === 'Observation for Improvement').length;
    const carsIssued = cars.filter((car) => filteredFindings.some((f) => f.id === car.findingId)).length;
    const closureRate = ncCount > 0 ? Math.round((carsIssued / ncCount) * 100) : 100;

    const complianceRate =
      totalFindings > 0
        ? Math.round(
            (filteredFindings.filter((f) => f.type === 'Compliance').length /
              (totalFindings - filteredFindings.filter((f) => f.type === 'Not Applicable').length || 1)) *
              100,
          )
        : 0;

    const activePlan = yearPlans[0] ||
      plans.find((p) => Number(p.year) === Number(selectedYear)) ||
      plans[0] || {
        id: `plan_${selectedYear}`,
        year: Number(selectedYear) || new Date().getFullYear(),
        auditNumber: `RSU-IQA-${selectedYear}-01`,
        campusId: campusFilter !== 'all' ? campusFilter : 'all',
        status: 'In Progress',
        title: `Annual IQA Plan AY ${selectedYear}`,
        objective: 'Evaluate organizational management system compliance and performance.',
        scope: 'All academic, administrative, and support units.',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

    return {
      totalFindings,
      ncCount,
      ofiCount,
      complianceRate,
      closureRate,
      activePlan,
      yearSchedules: filteredSchedules,
      yearFindings: filteredFindings,
    };
  }, [
    plans,
    schedules,
    findings,
    units,
    cars,
    selectedYear,
    campusFilter,
    vpFilter,
    unitFilter,
    processTypeFilter,
    searchTerm,
  ]);

  const commendableRegistry = useMemo(() => {
    return kpis.yearSchedules.filter((s) => s.summaryCommendable && s.summaryCommendable.trim() !== '');
  }, [kpis.yearSchedules]);

  const ofiRegistry = useMemo(() => {
    return kpis.yearSchedules.filter((s) => s.summaryOFI && s.summaryOFI.trim() !== '');
  }, [kpis.yearSchedules]);

  const ncRegistry = useMemo(() => {
    return kpis.yearFindings
      .filter((f) => f.type === 'Non-Conformance')
      .map((finding) => {
        const schedule = kpis.yearSchedules.find((s) => s.id === finding.auditScheduleId);
        const linkedCar = cars.find((car) => car.findingId === finding.id);
        return { finding, schedule, linkedCar, isIssued: !!linkedCar };
      })
      .sort((a, b) => {
        if (!a.schedule || !b.schedule) return 0;
        const dateA = parseDate(a.schedule.scheduledDate).getTime();
        const dateB = parseDate(b.schedule.scheduledDate).getTime();
        return dateA - dateB;
      });
  }, [kpis, cars]);

  const handleNavigateToIssueCar = (item: any) => {
    const { finding } = item;
    const params = new URLSearchParams();
    params.set('tab', 'car');
    params.set('action', 'new');
    params.set('findingId', finding.id);
    params.set('scheduleId', finding.auditScheduleId);
    router.push(`/qa-reports?${params.toString()}`);
  };

  const handlePrintConsolidated = () => {
    setIsProcessingReport(true);
    try {
      const activePlan = kpis?.activePlan ||
        plans.find((p) => Number(p.year) === Number(selectedYear)) ||
        plans[0] || {
          id: `plan_${selectedYear}`,
          year: Number(selectedYear) || new Date().getFullYear(),
          auditNumber: `RSU-IQA-${selectedYear}-01`,
          campusId: campusFilter !== 'all' ? campusFilter : 'all',
          status: 'In Progress',
          title: `Annual IQA Plan AY ${selectedYear}`,
          objective: 'Evaluate organizational management system compliance and performance.',
          scope: 'All academic, administrative, and support units.',
          createdAt: new Date(),
          updatedAt: new Date(),
        };

      const isAllCampuses = campusFilter === 'all' && unitFilter === 'all';
      const vpOfficeName =
        vpFilter !== 'all'
          ? vpFilter === 'unassigned'
            ? 'DIRECT / UNASSIGNED UNITS'
            : unitMap.get(vpFilter) || 'SUPERVISING OFFICE'
          : '';
      const cName =
        unitFilter !== 'all'
          ? unitMap.get(unitFilter) || 'UNIT'
          : campusFilter !== 'all'
            ? campusMap.get(campusFilter) || 'UNIVERSITY-WIDE'
            : vpFilter !== 'all'
              ? vpOfficeName
              : 'UNIVERSITY-WIDE';

      const reportHtml = renderToStaticMarkup(
        <ConsolidatedAuditReportTemplate
          plan={activePlan}
          schedules={kpis.yearSchedules}
          findings={kpis.yearFindings}
          clauses={isoClauses || []}
          units={units}
          campuses={campuses}
          signatories={signatories || undefined}
          campusName={isAllCampuses ? undefined : cName}
          supervisingOfficeName={vpOfficeName || undefined}
          perCampus={isAllCampuses}
        />,
      );

      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(`
                <html>
                <head>
                    <title>Audit Report - ${cName}</title>
                    <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
                    <style>
                        @page { size: 8.5in 13in !important; margin: 0.5in !important; }
                        @media print { body { margin: 0 !important; padding: 0 !important; background: white; -webkit-print-color-adjust: exact; } .no-print { display: none !important; } .break-before-page { page-break-before: always; } }
                        body { font-family: serif; background: #f9fafb; padding: 40px; color: black; font-size: 11pt; }
                    </style>
                </head>
                <body>
                    <div class="no-print mb-8 flex justify-center">
                        <button onclick="window.print()" class="bg-blue-600 text-white px-8 py-3 rounded shadow-xl hover:bg-blue-700 font-black uppercase text-xs tracking-widest transition-all">Click to Print Report</button>
                    </div>
                    <div id="print-content" style="padding: 0.1in;">${reportHtml}</div>
                </body>
                </html>
            `);
        printWindow.document.close();
      } else {
        toast({
          title: 'Pop-up Blocked',
          description: 'Please allow pop-ups in your browser to view the printable audit report.',
          variant: 'destructive',
        });
      }
    } catch (err: any) {
      console.error('Error generating report:', err);
      toast({
        title: 'Report Generation Failed',
        description: err?.message || 'Unable to open print preview.',
        variant: 'destructive',
      });
    } finally {
      setIsProcessingReport(false);
    }
  };

  const handlePrintByUnit = () => {
    setIsProcessingReport(true);
    try {
      const yearPlans = plans.filter((p) => Number(p.year) === Number(selectedYear));
      const planIds = new Set(yearPlans.map((p) => p.id));
      const activePlan = kpis?.activePlan ||
        yearPlans[0] ||
        plans.find((p) => Number(p.year) === Number(selectedYear)) ||
        plans[0] || {
          id: `plan_${selectedYear}`,
          year: Number(selectedYear) || new Date().getFullYear(),
          auditNumber: `RSU-IQA-${selectedYear}-01`,
          campusId: campusFilter !== 'all' ? campusFilter : 'all',
          status: 'In Progress',
          title: `Annual IQA Plan AY ${selectedYear}`,
          objective: 'Evaluate compliance and institutional effectiveness.',
          scope: 'All academic and administrative units.',
          createdAt: new Date(),
          updatedAt: new Date(),
        };

      let printSchedules = schedules.filter((s) => {
        if (planIds.size > 0 && s.auditPlanId) {
          return planIds.has(s.auditPlanId);
        }
        if (s.scheduledDate) {
          try {
            const d = parseDate(s.scheduledDate);
            return d.getFullYear() === Number(selectedYear);
          } catch {
            return true;
          }
        }
        return true;
      });

      if (!isAdmin) {
        printSchedules = printSchedules.filter((s) => s.auditorId === user?.uid);
      }
      if (campusFilter !== 'all') {
        printSchedules = printSchedules.filter((s) => s.campusId === campusFilter);
      }
      if (vpFilter !== 'all') {
        const matchingUnitIds = new Set(
          units
            .filter((u) => {
              if (vpFilter === 'unassigned') return !u.vicePresidentId;
              return u.vicePresidentId === vpFilter || u.id === vpFilter;
            })
            .map((u) => u.id),
        );
        const matchingUnitNames = new Set(
          units
            .filter((u) => {
              if (vpFilter === 'unassigned') return !u.vicePresidentId;
              return u.vicePresidentId === vpFilter || u.id === vpFilter;
            })
            .map((u) => u.name.toLowerCase()),
        );

        printSchedules = printSchedules.filter((s) => {
          if (matchingUnitIds.has(s.targetId)) return true;
          if (matchingUnitNames.has((s.targetName || '').toLowerCase())) return true;
          const u = units.find(
            (unit) => unit.id === s.targetId || unit.name.toLowerCase() === (s.targetName || '').toLowerCase(),
          );
          if (u) {
            if (vpFilter === 'unassigned') return !u.vicePresidentId;
            return u.vicePresidentId === vpFilter || u.id === vpFilter;
          }
          return false;
        });
      }
      if (unitFilter !== 'all') {
        printSchedules = printSchedules.filter((s) => s.targetId === unitFilter);
      }
      if (processTypeFilter !== 'all') {
        printSchedules = printSchedules.filter((s) => s.processCategory === processTypeFilter);
      }
      if (searchTerm) {
        const low = searchTerm.toLowerCase();
        printSchedules = printSchedules.filter(
          (s) => s.targetName.toLowerCase().includes(low) || (s.auditorName || '').toLowerCase().includes(low),
        );
      }

      const scheduleIds = new Set(printSchedules.map((s) => s.id));
      const printFindings = findings.filter((f) => scheduleIds.has(f.auditScheduleId));

      const vpOfficeName =
        vpFilter !== 'all'
          ? vpFilter === 'unassigned'
            ? 'DIRECT / UNASSIGNED UNITS'
            : unitMap.get(vpFilter) || 'SUPERVISING OFFICE'
          : '';
      const uName =
        unitFilter !== 'all'
          ? unitMap.get(unitFilter) || 'UNIT'
          : vpFilter !== 'all'
            ? `ALL UNITS UNDER ${vpOfficeName}`
            : 'ALL UNITS';

      const reportHtml = renderToStaticMarkup(
        <ConsolidatedAuditReportTemplate
          plan={activePlan}
          schedules={printSchedules}
          findings={printFindings}
          clauses={isoClauses || []}
          units={units}
          campuses={campuses}
          signatories={signatories || undefined}
          campusName={uName}
          supervisingOfficeName={vpOfficeName || undefined}
          byUnit={true}
          unitFilter={unitFilter}
        />,
      );

      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(`
                <html>
                <head>
                    <title>IQA Report by Unit - ${uName}</title>
                    <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
                    <style>
                        @page { size: 8.5in 13in !important; margin: 0.5in !important; }
                        @media print { body { margin: 0 !important; padding: 0 !important; background: white; -webkit-print-color-adjust: exact; } .no-print { display: none !important; } .break-before-page { page-break-before: always; } }
                        body { font-family: serif; background: #f9fafb; padding: 40px; color: black; font-size: 11pt; }
                    </style>
                </head>
                <body>
                    <div class="no-print mb-8 flex justify-center">
                        <button onclick="window.print()" class="bg-blue-600 text-white px-8 py-3 rounded shadow-xl hover:bg-blue-700 font-black uppercase text-xs tracking-widest transition-all">Click to Print Report</button>
                    </div>
                    <div id="print-content" style="padding: 0.1in;">${reportHtml}</div>
                </body>
                </html>
            `);
        printWindow.document.close();
      } else {
        toast({
          title: 'Pop-up Blocked',
          description: 'Please allow pop-ups in your browser to view the printable audit report.',
          variant: 'destructive',
        });
      }
    } catch (err: any) {
      console.error('Error generating report by unit:', err);
      toast({
        title: 'Report Generation Failed',
        description: err?.message || 'Unable to open print preview.',
        variant: 'destructive',
      });
    } finally {
      setIsProcessingReport(false);
    }
  };

  if (isLoading)
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
      </div>
    );

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* 1. KPI LAYER */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-primary/5 border-primary/10 shadow-sm flex flex-col">
          <CardHeader className="pb-2 pt-5 px-6">
            <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
              Compliance index
            </CardTitle>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-3xl font-black text-primary tabular-nums">{kpis?.complianceRate}%</div>
          </CardContent>
        </Card>
        <Card className="bg-rose-50 border-rose-100 shadow-sm flex flex-col">
          <CardHeader className="pb-2 pt-5 px-6">
            <CardTitle className="text-[10px] font-black uppercase text-rose-700">Critical Gaps (NC)</CardTitle>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-3xl font-black text-rose-600 tabular-nums">{kpis?.ncCount}</div>
          </CardContent>
        </Card>
        <Card className="bg-amber-50 border-amber-100 shadow-sm flex flex-col">
          <CardHeader className="pb-2 pt-5 px-6">
            <CardTitle className="text-[10px] font-black uppercase text-amber-700">OFI Observations</CardTitle>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-3xl font-black text-amber-600 tabular-nums">{kpis?.ofiCount}</div>
          </CardContent>
        </Card>
        <Card className="bg-indigo-50 border-indigo-100 shadow-sm flex flex-col">
          <CardHeader className="pb-2 pt-5 px-6">
            <CardTitle className="text-[10px] font-black uppercase text-indigo-700">CAR Transition</CardTitle>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-3xl font-black text-primary dark:text-emerald-400 tabular-nums">
              {kpis?.closureRate}%
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. REGISTRY FILTERS */}
      <Card className="border-primary/10 shadow-sm bg-muted/10">
        <CardContent className="p-4 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search finding by auditee or auditor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-11 shadow-sm bg-white border-primary/10 font-medium"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                <School className="h-2.5 w-2.5" /> Campus / Site
              </label>
              <Select
                value={campusFilter}
                onValueChange={(v) => {
                  setCampusFilter(v);
                  setUnitFilter('all');
                }}
              >
                <SelectTrigger className="h-10 bg-white font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Institutional View (All)</SelectItem>
                  {campuses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                <Building2 className="h-2.5 w-2.5" /> Supervising Office / VP
              </label>
              <Select
                value={vpFilter}
                onValueChange={(v) => {
                  setVpFilter(v);
                  setUnitFilter('all');
                  setProcessTypeFilter('all');
                }}
              >
                <SelectTrigger className="h-10 bg-white font-bold text-xs">
                  <div className="truncate">
                    <SelectValue placeholder="All Supervising Offices" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="font-semibold">
                    All Supervising Offices
                  </SelectItem>
                  <SelectItem value="unassigned" className="text-muted-foreground">
                    Unassigned / Direct Units Only
                  </SelectItem>
                  {vpUnitOptions.map((vp) => (
                    <SelectItem key={vp.id} value={vp.id}>
                      {vp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                <Building className="h-2.5 w-2.5" /> Unit / Office
              </label>
              <Select
                value={unitFilter}
                onValueChange={setUnitFilter}
                disabled={(campusFilter === 'all' && vpFilter === 'all' && !isAdmin) || processTypeFilter !== 'all'}
              >
                <SelectTrigger className="h-10 bg-white font-bold text-xs">
                  <div className="truncate">
                    <SelectValue />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {vpFilter !== 'all' ? 'All Units Under Office' : 'All Units in Campus'}
                  </SelectItem>
                  {filteredUnits.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                <Layers className="h-2.5 w-2.5" /> Process Type
              </label>
              <Select
                value={processTypeFilter}
                onValueChange={(v) => {
                  setProcessTypeFilter(v);
                  setUnitFilter('all');
                }}
              >
                <SelectTrigger className="h-10 bg-white font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Process Types</SelectItem>
                  <SelectItem value="Management Processes">Management</SelectItem>
                  <SelectItem value="Operation Processes">Operation</SelectItem>
                  <SelectItem value="Support Processes">Support</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex flex-col sm:flex-row items-stretch gap-2 pt-1">
              <Button
                onClick={handlePrintConsolidated}
                className="flex-1 h-10 font-black uppercase text-[10px] tracking-widest"
              >
                {isProcessingReport ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Printer className="h-4 w-4 mr-1.5" />
                )}
                {unitFilter !== 'all'
                  ? `Print ${unitMap.get(unitFilter) || 'Unit'} Report`
                  : vpFilter !== 'all'
                    ? `Print ${vpFilter === 'unassigned' ? 'Unassigned Units' : unitMap.get(vpFilter) || 'Supervising Office'} Report`
                    : campusFilter === 'all'
                      ? 'Print IQA Report'
                      : `Print ${campusMap.get(campusFilter)} Report`}
              </Button>
              <Button
                onClick={handlePrintByUnit}
                variant="outline"
                className="flex-1 h-10 font-black uppercase text-[10px] border-primary/20 text-primary bg-white hover:bg-slate-50 dark:hover:bg-slate-800/50 shadow-sm gap-1.5"
              >
                {isProcessingReport ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Printer className="h-4 w-4 mr-1.5" />
                )}
                Print IQA Report by Unit
              </Button>
              {(campusFilter !== 'all' ||
                vpFilter !== 'all' ||
                unitFilter !== 'all' ||
                processTypeFilter !== 'all' ||
                searchTerm) && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setCampusFilter('all');
                    setVpFilter('all');
                    setUnitFilter('all');
                    setProcessTypeFilter('all');
                    setSearchTerm('');
                  }}
                  className="h-10 text-[10px] font-black uppercase text-muted-foreground hover:text-foreground shrink-0"
                >
                  <Undo2 className="h-3.5 w-3.5 mr-1" />
                  Reset Filters
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. CATEGORIZED FINDINGS TABS */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-muted p-1 border shadow-sm w-fit h-10">
          <TabsTrigger value="commendable" className="gap-2 text-[10px] font-black uppercase tracking-widest px-6 h-8">
            <Star className="h-3.5 w-3.5 text-amber-500" /> Commendable (P)
          </TabsTrigger>
          <TabsTrigger value="ofi" className="gap-2 text-[10px] font-black uppercase tracking-widest px-6 h-8">
            <TrendingUp className="h-3.5 w-3.5 text-blue-600" /> Opportunities (OFI)
          </TabsTrigger>
          <TabsTrigger
            value="non-conformance"
            className="gap-2 text-[10px] font-black uppercase tracking-widest px-6 h-8 data-[state=active]:bg-rose-600 data-[state=active]:text-white"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Non-Conformance (NC)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="commendable" className="animate-in fade-in duration-500">
          <Card className="shadow-md border-primary/10 overflow-hidden">
            <CardHeader className="bg-emerald-50 border-b py-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <CardTitle className="text-sm font-black uppercase tracking-tight">
                  Institutional Commendable Practices Registry
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="pl-8 py-3 text-[10px] font-black uppercase">Source Unit</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Auditor Commendation</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {commendableRegistry.map((s) => {
                    const supervisingOffice = getSupervisingOfficeName(s.targetId, s.targetName);
                    return (
                      <TableRow key={s.id} className="hover:bg-emerald-50/20">
                        <TableCell className="pl-8 py-5 w-[250px]">
                          <p className="font-bold text-xs uppercase">{s.targetName}</p>
                          {supervisingOffice && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-primary/80 bg-primary/5 px-1.5 py-0.5 rounded border border-primary/10 mt-1">
                              <Building2 className="h-2.5 w-2.5 shrink-0" />
                              {supervisingOffice}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-5">
                          <p className="text-sm text-slate-700 dark:text-slate-300 italic leading-relaxed">
                            "{s.summaryCommendable}"
                          </p>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {commendableRegistry.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="h-40 text-center opacity-20">
                        <Activity className="h-10 w-10 mx-auto" />
                        <p className="text-[10px] font-black uppercase">No commendable findings logged</p>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ofi" className="animate-in fade-in duration-500">
          <Card className="shadow-md border-primary/10 overflow-hidden">
            <CardHeader className="bg-amber-50 border-b py-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-amber-600" />
                <CardTitle className="text-sm font-black uppercase tracking-tight text-amber-900">
                  Institutional Opportunities for Improvement
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="pl-8 py-3 text-[10px] font-black uppercase">Source Unit</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">OFI Finding / Recommendation</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ofiRegistry.map((s) => {
                    const supervisingOffice = getSupervisingOfficeName(s.targetId, s.targetName);
                    return (
                      <TableRow key={s.id} className="hover:bg-amber-50/20">
                        <TableCell className="pl-8 py-5 w-[250px]">
                          <p className="font-bold text-xs uppercase">{s.targetName}</p>
                          {supervisingOffice && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-primary/80 bg-primary/5 px-1.5 py-0.5 rounded border border-primary/10 mt-1">
                              <Building2 className="h-2.5 w-2.5 shrink-0" />
                              {supervisingOffice}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-5">
                          <p className="text-sm text-slate-700 dark:text-slate-300 italic leading-relaxed">
                            "{s.summaryOFI}"
                          </p>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {ofiRegistry.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="h-40 text-center opacity-20">
                        <Target className="h-10 w-10 mx-auto" />
                        <p className="text-[10px] font-black uppercase">No OFIs recorded</p>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="non-conformance" className="animate-in fade-in duration-500">
          <Card className="shadow-lg border-rose-200 overflow-hidden">
            <CardHeader className="bg-rose-50 border-b py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-rose-600" />
                  <CardTitle className="text-sm font-black uppercase tracking-tight text-rose-900">
                    Institutional Non-Conformance (NC) Registry
                  </CardTitle>
                </div>
                <Badge variant="destructive" className="h-5 text-[9px] font-black">
                  {ncRegistry.length} GAPS
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="pl-8 py-4 text-[10px] font-black uppercase">Unit & Auditor</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Audit Date & Time</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">NC Statement</TableHead>
                    <TableHead className="text-center text-[10px] font-black uppercase">Status</TableHead>
                    <TableHead className="text-right pr-8 text-[10px] font-black uppercase">CAR Bridge</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ncRegistry.map((item) => {
                    const supervisingOffice = getSupervisingOfficeName(
                      item.schedule?.targetId,
                      item.schedule?.targetName,
                    );
                    return (
                      <TableRow key={item.finding.id} className="hover:bg-rose-50/20 transition-colors group">
                        <TableCell className="pl-8 py-5">
                          <div className="space-y-1">
                            <p className="font-black text-sm text-slate-900 dark:text-slate-100 leading-tight uppercase group-hover:text-primary transition-colors">
                              {item.schedule?.targetName}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[9px] font-bold text-muted-foreground uppercase">
                              <span className="flex items-center gap-1">
                                <User className="h-3 w-3" />
                                {item.schedule?.auditorName}
                              </span>
                              {supervisingOffice && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-primary/80 bg-primary/5 px-1.5 py-0.5 rounded border border-primary/10">
                                  <Building2 className="h-2.5 w-2.5 shrink-0" />
                                  {supervisingOffice}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="py-5 font-bold text-xs uppercase text-slate-700 dark:text-slate-300">
                          {item.schedule?.scheduledDate ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <Calendar className="h-3.5 w-3.5 text-[#1B6535]" />
                                <span>{format(parseDate(item.schedule.scheduledDate), 'PPP')}</span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                <span>{format(parseDate(item.schedule.scheduledDate), 'p')}</span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic">N/A</span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-md py-5">
                          <div className="space-y-2">
                            <Badge className="bg-rose-600 text-white border-none h-4 px-1.5 text-[8px] font-black">
                              Clause {item.finding.isoClause}
                            </Badge>
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-relaxed italic">
                              "{item.finding.ncStatement || item.finding.description}"
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          {item.linkedCar ? (
                            <Badge className="bg-emerald-600 text-white font-black text-[9px] h-5 px-2">
                              CAR {item.linkedCar.carNumber}
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-rose-600 border-rose-200 bg-rose-50 h-5 text-[9px] font-black uppercase"
                            >
                              PENDING
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right pr-8">
                          {item.isIssued ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-[9px] font-black uppercase tracking-widest bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50 gap-1.5"
                              onClick={() => router.push('/qa-reports?tab=car')}
                            >
                              <Target className="h-3.5 w-3.5" /> View CAR
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => handleNavigateToIssueCar(item)}
                              className="h-8 text-[9px] font-black uppercase bg-indigo-600 hover:bg-indigo-700 shadow-md gap-1.5"
                            >
                              <Gavel className="h-3.5 w-3.5" /> Issue CAR
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {ncRegistry.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="h-40 text-center opacity-20">
                        <CheckCircle2 className="h-10 w-10 mx-auto" />
                        <p className="text-[10px] font-black uppercase">Registry Clean</p>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
