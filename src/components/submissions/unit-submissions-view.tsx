'use client';

import { useState, useMemo, useEffect } from 'react';
import type {
  Submission,
  Unit,
  User as AppUser,
  Signatories,
  Campus,
  Risk,
  UnitMonitoringRecord,
  ProgramComplianceRecord,
  AuditFinding,
  CorrectiveActionRequest,
  ManagementReviewOutput,
  Cycle,
  UnitOrgStructure,
  AcademicProgram,
} from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import {
  Loader2,
  Building,
  Eye,
  Calendar as CalendarIcon,
  FileWarning,
  CheckCircle2,
  PieChart as PieIcon,
  AlertTriangle,
  Printer,
  ShieldCheck,
  ChevronLeft,
  TrendingUp,
  Info,
  Search,
  Circle,
  HelpCircle,
  ArrowRight,
  ExternalLink,
  Building2,
  Hash,
  Calendar,
  RotateCcw,
  FileBadge,
  Link as LinkIcon,
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { format } from 'date-fns';
import { useRouter } from 'next/navigation';
import { cn, isCycleActive, isVpOffice, getSupervisedUnitIds, isProgramInUnit } from '@/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { ChartContainer, ChartTooltipContent } from '@/components/ui/chart';
import { Chart3DDefs, RenderPie3DLabel } from '@/components/ui/chart-3d-defs';
import { renderToStaticMarkup } from 'react-dom/server';
import { NoticeOfCompliance, NoticeOfNonCompliance } from './notices-print-templates';
import { useFirestore, useDoc, useMemoFirebase, useUser, useCollection } from '@/firebase';
import { doc, Timestamp, collection, query, where } from '@/firebase/firestore-wrapper';
import { StrategicSwotAnalysis } from './strategic-swot-analysis';
import { AcademicUnitChedWarningsCard } from '@/components/programs/academic-unit-ched-warnings-card';
import { TOTAL_REPORTS_PER_CYCLE, submissionTypes } from '@/lib/constants';

const COLORS: Record<string, string> = {
  Approved: 'hsl(142 71% 45%)',
  'Awaiting Approval': 'hsl(var(--chart-1))',
  Missing: 'hsl(var(--destructive))',
  Rejected: 'hsl(var(--chart-3))',
};

const getYearCycleRowColor = (year: number, cycle: string) => {
  const isFinal = cycle.toLowerCase() === 'final';
  const colors: Record<number, { first: string; final: string }> = {
    2024: {
      first: 'bg-blue-50/20 hover:bg-blue-100/40',
      final: 'bg-blue-100/40 hover:bg-blue-200/50',
    },
    2025: {
      first: 'bg-green-50/20 hover:bg-green-100/40',
      final: 'bg-green-100/40 hover:bg-blue-200/50',
    },
    2026: {
      first: 'bg-amber-50/20 hover:bg-amber-100/40',
      final: 'bg-amber-100/40 hover:bg-blue-200/50',
    },
    2027: {
      first: 'bg-purple-50/20 hover:bg-purple-100/40',
      final: 'bg-purple-100/40 hover:bg-blue-200/50',
    },
    2028: {
      first: 'bg-rose-50/20 hover:bg-rose-100/40',
      final: 'bg-rose-100/40 hover:bg-blue-200/50',
    },
  };

  const yearColor = colors[year] || {
    first: 'bg-slate-50/20 dark:bg-slate-800/20 hover:bg-slate-100/40 dark:hover:bg-slate-700/40',
    final: 'bg-slate-100/40 dark:bg-slate-700/40 hover:bg-blue-200/50',
  };

  return isFinal ? yearColor.final : yearColor.first;
};

interface UnitSubmissionsViewProps {
  allSubmissions: Submission[] | null;
  allUnits: Unit[] | null;
  allCampuses: Campus[] | null;
  userProfile: AppUser | null;
  isLoading: boolean;
  selectedYear: string;
  onNewSubmission?: () => void;
  hideNewSubmissionButton?: boolean;
}

export function UnitSubmissionsView({
  allSubmissions,
  allUnits,
  allCampuses,
  userProfile,
  isLoading,
  selectedYear,
  onNewSubmission,
  hideNewSubmissionButton = false,
}: UnitSubmissionsViewProps) {
  const router = useRouter();
  const firestore = useFirestore();
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  const signatoryRef = useMemoFirebase(() => (firestore ? doc(firestore, 'system', 'signatories') : null), [firestore]);
  const { data: signatories } = useDoc<Signatories>(signatoryRef);

  const isUserVpOffice = useMemo(() => {
    return (
      isVpOffice(userProfile?.unitId, allUnits || undefined) || isVpOffice(userProfile?.role, allUnits || undefined)
    );
  }, [userProfile?.unitId, userProfile?.role, allUnits]);

  const supervisedUnitIds = useMemo(() => {
    if (!isUserVpOffice || !allUnits) return [];
    return getSupervisedUnitIds(userProfile?.unitId, allUnits);
  }, [isUserVpOffice, userProfile?.unitId, allUnits]);

  useEffect(() => {
    if (userProfile?.unitId) {
      setSelectedUnitId(userProfile.unitId);
    }
  }, [userProfile?.unitId, userProfile?.campusId]);

  const unitsToShow = useMemo(() => {
    if (!allUnits || !userProfile?.campusId) return [];
    let filtered = allUnits;
    if (isUserVpOffice && supervisedUnitIds.length > 0) {
      filtered = allUnits.filter((u) => supervisedUnitIds.includes(u.id) || u.id === userProfile.unitId);
    } else {
      filtered = allUnits.filter((u) => u.campusIds?.includes(userProfile.campusId) || u.id === userProfile.unitId);
      const isUnitLevelOnly =
        userProfile.role === 'Unit Coordinator' ||
        userProfile.role === 'Unit ODIMO' ||
        userProfile.role === 'Unit Head';
      if (isUnitLevelOnly && userProfile.unitId) {
        filtered = filtered.filter((u) => u.id === userProfile.unitId);
      }
    }
    return filtered.sort((a, b) => a.name.localeCompare(b.name));
  }, [allUnits, userProfile, isUserVpOffice, supervisedUnitIds]);

  // Fetch contextual data for SWOT analysis
  const risksQuery = useMemoFirebase(() => {
    if (!firestore || !selectedUnitId || !selectedYear) return null;
    return query(
      collection(firestore, 'risks'),
      where('unitId', '==', selectedUnitId),
      where('year', '==', Number(selectedYear)),
    );
  }, [firestore, selectedUnitId, selectedYear]);
  const { data: unitRisks } = useCollection<Risk>(risksQuery);

  const monitoringQuery = useMemoFirebase(() => {
    if (!firestore || !selectedUnitId) return null;
    return query(collection(firestore, 'unitMonitoringRecords'), where('unitId', '==', selectedUnitId));
  }, [firestore, selectedUnitId]);
  const { data: unitMonitoring } = useCollection<UnitMonitoringRecord>(monitoringQuery);

  const compliancesQuery = useMemoFirebase(() => {
    if (!firestore || !selectedUnitId || !selectedYear) return null;
    return query(
      collection(firestore, 'programCompliances'),
      where('unitId', '==', selectedUnitId),
      where('academicYear', '==', Number(selectedYear)),
    );
  }, [firestore, selectedUnitId, selectedYear]);
  const { data: unitCompliances } = useCollection<ProgramComplianceRecord>(compliancesQuery);

  // Fetch all academic programs to detect programs under this unit
  const programsQuery = useMemoFirebase(
    () => (firestore ? collection(firestore, 'academicPrograms') : null),
    [firestore],
  );
  const { data: allAcademicPrograms } = useCollection<AcademicProgram>(programsQuery);

  // Also fetch all compliances for the target year across campus for reliable mapping
  const allYearCompliancesQuery = useMemoFirebase(() => {
    if (!firestore || !selectedYear) return null;
    return query(collection(firestore, 'programCompliances'), where('academicYear', '==', Number(selectedYear)));
  }, [firestore, selectedYear]);
  const { data: allYearCompliances } = useCollection<ProgramComplianceRecord>(allYearCompliancesQuery);

  const unitAcademicPrograms = useMemo(() => {
    if (!allAcademicPrograms || !selectedUnitId) return [];
    return allAcademicPrograms.filter((p) => isProgramInUnit(p, selectedUnitId, allUnits, userProfile?.campusId));
  }, [allAcademicPrograms, selectedUnitId, allUnits, userProfile?.campusId]);

  const effectiveUnitCompliances = useMemo(() => {
    if (!unitAcademicPrograms.length) return unitCompliances || [];
    const progIds = new Set(unitAcademicPrograms.map((p) => p.id));
    const list = (allYearCompliances || []).filter((c) => progIds.has(c.programId));
    return list.length > 0 ? list : unitCompliances || [];
  }, [unitAcademicPrograms, allYearCompliances, unitCompliances]);

  const carQuery = useMemoFirebase(() => {
    if (!firestore || !selectedUnitId || !userProfile?.campusId) return null;
    return query(
      collection(firestore, 'correctiveActionRequests'),
      where('unitId', '==', selectedUnitId),
      where('campusId', '==', userProfile.campusId),
    );
  }, [firestore, selectedUnitId, userProfile?.campusId]);
  const { data: unitCars } = useCollection<CorrectiveActionRequest>(carQuery);

  const mrOutputsQuery = useMemoFirebase(() => {
    if (!firestore || !selectedUnitId) return null;
    return collection(firestore, 'managementReviewOutputs');
  }, [firestore, selectedUnitId]);
  const { data: mrOutputs } = useCollection<ManagementReviewOutput>(mrOutputsQuery);

  const cyclesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'cycles') : null), [firestore]);
  const { data: allCycles } = useCollection<Cycle>(cyclesQuery);

  // Fetch org structure records for the selected unit + year
  const orgStructuresQuery = useMemoFirebase(
    () =>
      firestore && selectedUnitId && selectedYear
        ? query(
            collection(firestore, 'unitOrgStructures'),
            where('unitId', '==', selectedUnitId),
            where('year', '==', Number(selectedYear)),
          )
        : null,
    [firestore, selectedUnitId, selectedYear],
  );
  const { data: unitOrgStructures, isLoading: isLoadingOrgStructures } =
    useCollection<UnitOrgStructure>(orgStructuresQuery);

  const firstCycleOrgStructure = unitOrgStructures?.find((r) => r.cycleId === 'first');
  const finalCycleOrgStructure = unitOrgStructures?.find((r) => r.cycleId === 'final');

  const unitData = useMemo(() => {
    if (!selectedUnitId || !allSubmissions || !userProfile?.campusId) return null;

    const yearSubmissions = allSubmissions.filter(
      (s) => s.unitId === selectedUnitId && s.campusId === userProfile.campusId && s.year.toString() === selectedYear,
    );

    const firstSubs = yearSubmissions.filter((s) => s.cycleId === 'first');
    const finalSubs = yearSubmissions.filter((s) => s.cycleId === 'final');

    const firstRegistry = firstSubs.find((s) => s.reportType === 'Risk and Opportunity Registry');
    const isFirstActionPlanNA = firstRegistry?.riskRating === 'low';

    const finalRegistry = finalSubs.find((s) => s.reportType === 'Risk and Opportunity Registry');
    const isFinalActionPlanNA = finalRegistry?.riskRating === 'low';

    const getMissingOrUnapproved = (cycleSubs: Submission[], isActionPlanNA: boolean, cycleId: 'first' | 'final') => {
      if (!isCycleActive(cycleId, selectedYear, allCycles)) return [];
      const approvedSet = new Set(cycleSubs.filter((s) => s.statusId === 'approved').map((s) => s.reportType));
      return submissionTypes.filter((type) => {
        if (approvedSet.has(type)) return false;
        if (type === 'Risk and Opportunity Action Plan' && isActionPlanNA) return false;
        return true;
      });
    };

    const missingFirst = getMissingOrUnapproved(firstSubs, isFirstActionPlanNA, 'first');
    const missingFinal = getMissingOrUnapproved(finalSubs, isFinalActionPlanNA, 'final');

    const approved = yearSubmissions.filter((s) => s.statusId === 'approved').length;
    const pending = yearSubmissions.filter((s) => s.statusId === 'submitted').length;
    const rejected = yearSubmissions.filter((s) => s.statusId === 'rejected').length;

    const isFirstActive = isCycleActive('first', selectedYear, allCycles);
    const isFinalActive = isCycleActive('final', selectedYear, allCycles);
    let totalPossible = 0;
    if (isFirstActive) totalPossible += submissionTypes.length - (isFirstActionPlanNA ? 1 : 0);
    if (isFinalActive) totalPossible += submissionTypes.length - (isFinalActionPlanNA ? 1 : 0);

    const missingTotal = Math.max(0, totalPossible - approved - pending - rejected);

    const chartData = [
      { name: 'Approved', value: approved, fill: COLORS.Approved },
      { name: 'Awaiting Approval', value: pending, fill: COLORS['Awaiting Approval'] },
      { name: 'Rejected', value: rejected, fill: COLORS.Rejected },
      { name: 'Missing', value: missingTotal, fill: COLORS.Missing },
    ].filter((d) => d.value >= 0);

    const score = Math.round((approved / (totalPossible || 1)) * 100);

    return {
      firstCycle: firstSubs,
      finalCycle: finalSubs,
      isFirstActionPlanNA,
      isFinalActionPlanNA,
      missingFirst,
      missingFinal,
      chartData,
      score,
      totalPossible,
      approved,
      yearSubmissions,
    };
  }, [selectedUnitId, allSubmissions, userProfile, selectedYear, allCycles]);

  const handlePrintNotice = (type: 'Compliance' | 'Non-Compliance', cycleOverride?: 'first' | 'final' | 'both') => {
    if (!unitData || !selectedUnitId || !allUnits || !userProfile || !allCampuses) return;
    const unit = allUnits.find((u) => u.id === selectedUnitId);
    const campus = allCampuses.find((c) => c.id === userProfile.campusId);

    let cycleText = undefined;
    if (type === 'Compliance') {
      if (cycleOverride === 'first') cycleText = 'First Submission Cycle';
      else if (cycleOverride === 'final') cycleText = 'Final Submission Cycle';
      else if (cycleOverride === 'both') cycleText = 'First & Final Submission Cycles';
    }

    const props = {
      unitName: unit?.name || 'Unknown Unit',
      campusName: campus?.name || 'Institutional Campus',
      year: Number(selectedYear),
      missingFirst: unitData.missingFirst,
      missingFinal: unitData.missingFinal,
      totalApproved: unitData.approved,
      totalPossible: unitData.totalPossible,
      qaoDirector: signatories?.qaoDirector || '____________________',
      qmsHead: signatories?.qmsHead || 'QMS Head',
      cycle: cycleText,
    };
    try {
      const reportHtml = renderToStaticMarkup(
        type === 'Compliance' ? <NoticeOfCompliance {...props} /> : <NoticeOfNonCompliance {...props} />,
      );
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(`
                <html>
                    <head>
                        <title>QA Notice - ${unit?.name}</title>
                        <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
                        <style>
                            @page { 
                                size: 8.5in 13in !important; 
                                margin: 0 !important; 
                            }
                            * { box-sizing: border-box !important; }
                            body { 
                                font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; 
                                background: #e2e8f0; 
                                padding: 24px 0; 
                                margin: 0;
                                color: black; 
                            }
                            .memo-root-document { 
                                margin: 0 auto !important; 
                                width: 8.5in !important; 
                            }
                            .memo-page-1, .memo-attachment-page {
                                width: 8.5in !important;
                                min-height: 13in !important;
                                background: white !important;
                                position: relative !important;
                                box-sizing: border-box !important;
                                padding: 0.35in 0.45in 0.75in 0.45in !important;
                                margin: 0 auto 30px auto !important;
                                box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12) !important;
                            }
                            .memo-footer-banner {
                                position: absolute !important;
                                bottom: 0.25in !important;
                                left: 0.45in !important;
                                right: 0.45in !important;
                            }
                            @media print { 
                                html, body { 
                                    margin: 0 !important; 
                                    padding: 0 !important; 
                                    background: white !important; 
                                    -webkit-print-color-adjust: exact !important; 
                                    print-color-adjust: exact !important; 
                                } 
                                .no-print { display: none !important; } 
                                #print-content { padding: 0 !important; margin: 0 !important; width: 100% !important; }
                                .memo-root-document { padding: 0 !important; margin: 0 !important; width: 100% !important; }
                                .memo-page-1 {
                                    page-break-after: always !important;
                                    break-after: page !important;
                                    page-break-inside: avoid !important;
                                    break-inside: avoid !important;
                                    position: relative !important;
                                    box-sizing: border-box !important;
                                    padding: 0.35in 0.45in 0.75in 0.45in !important;
                                    margin: 0 !important;
                                    box-shadow: none !important;
                                    width: 8.5in !important;
                                    height: 13in !important;
                                    max-height: 13in !important;
                                    overflow: hidden !important;
                                }
                                .memo-attachment-page {
                                    page-break-before: always !important;
                                    break-before: page !important;
                                    position: relative !important;
                                    box-sizing: border-box !important;
                                    padding: 0.35in 0.45in 0.75in 0.45in !important;
                                    margin: 0 !important;
                                    box-shadow: none !important;
                                    width: 8.5in !important;
                                    min-height: 13in !important;
                                }
                                .memo-footer-banner {
                                    position: absolute !important;
                                    bottom: 0.25in !important;
                                    left: 0.45in !important;
                                    right: 0.45in !important;
                                }
                            } 
                            table { border-collapse: collapse !important; width: 100% !important; }
                            td, th { overflow: hidden; word-wrap: break-word; }
                        </style>
                    </head>
                    <body>
                        <div class="no-print mb-8 flex justify-center">
                            <button onclick="window.print()" class="bg-blue-600 text-white px-8 py-3 rounded shadow-xl font-black uppercase text-xs tracking-widest transition-all">Click to Print Folio Notice</button>
                        </div>
                        <div id="print-content">
                            ${reportHtml}
                        </div>
                    </body>
                </html>
            `);
        printWindow.document.close();
      }
    } catch (err) {
      console.error('Print error:', err);
    }
  };

  if (isLoading)
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );

  const currentUnit = allUnits?.find((u) => u.id === selectedUnitId);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 border-none">
      <Card className="border-primary/10 shadow-sm bg-muted/10">
        <CardContent className="p-4 flex flex-col md:flex-row items-center gap-4">
          <div className="flex-1 w-full space-y-1.5">
            <label className="text-[10px] font-black uppercase text-primary tracking-widest ml-1 flex items-center gap-1.5">
              <Building className="h-3 w-3" /> Select Unit / Office to View Profile
            </label>
            <Select value={selectedUnitId || ''} onValueChange={setSelectedUnitId}>
              <SelectTrigger className="bg-white h-11 font-bold shadow-sm">
                <SelectValue placeholder="Select Unit..." />
              </SelectTrigger>
              <SelectContent>
                {unitsToShow.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {selectedUnitId && unitData && currentUnit ? (
        <div className="space-y-8 pb-20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
            <div className="space-y-1">
              <h3 className="font-black text-xl uppercase tracking-tight text-primary">{currentUnit.name}</h3>
              <div className="flex items-center gap-4 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                <span className="flex items-center gap-1.5">
                  <CalendarIcon className="h-3 w-3" /> Monitoring Cycle: {selectedYear}
                </span>
              </div>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    'h-9 text-[10px] font-black uppercase shadow-sm bg-white',
                    unitData.score >= 100 ? 'text-emerald-600 border-emerald-200' : 'text-rose-600 border-rose-200',
                  )}
                >
                  <Printer className="h-4 w-4 mr-2" /> Print QA Notice
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-64 bg-white rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 p-1.5 z-[100]"
              >
                <DropdownMenuLabel className="text-[9px] uppercase font-black tracking-wider text-slate-400 px-2.5 py-2">
                  Select Notice Type
                </DropdownMenuLabel>

                {unitData.missingFirst.length === 0 && (
                  <DropdownMenuItem
                    onClick={() => handlePrintNotice('Compliance', 'first')}
                    className="text-[11px] font-bold text-slate-700 dark:text-slate-300 focus:bg-emerald-50 focus:text-emerald-700 cursor-pointer rounded-lg px-2.5 py-2"
                  >
                    Notice of Compliance (First Cycle)
                  </DropdownMenuItem>
                )}
                {unitData.missingFinal.length === 0 && (
                  <DropdownMenuItem
                    onClick={() => handlePrintNotice('Compliance', 'final')}
                    className="text-[11px] font-bold text-slate-700 dark:text-slate-300 focus:bg-emerald-50 focus:text-emerald-700 cursor-pointer rounded-lg px-2.5 py-2"
                  >
                    Notice of Compliance (Final Cycle)
                  </DropdownMenuItem>
                )}
                {unitData.score >= 100 && (
                  <DropdownMenuItem
                    onClick={() => handlePrintNotice('Compliance', 'both')}
                    className="text-[11px] font-black text-emerald-600 focus:bg-emerald-50 focus:text-emerald-800 cursor-pointer rounded-lg px-2.5 py-2"
                  >
                    Notice of Compliance (Full Year)
                  </DropdownMenuItem>
                )}

                {(unitData.missingFirst.length > 0 || unitData.missingFinal.length > 0) && (
                  <>
                    <DropdownMenuSeparator className="my-1.5" />
                    <DropdownMenuItem
                      onClick={() => handlePrintNotice('Non-Compliance')}
                      className="text-[11px] font-bold text-rose-600 focus:bg-rose-50 focus:text-rose-700 cursor-pointer rounded-lg px-2.5 py-2"
                    >
                      Notice of Non-Compliance
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {unitAcademicPrograms.length > 0 && (
            <AcademicUnitChedWarningsCard
              unit={currentUnit}
              programs={unitAcademicPrograms}
              compliances={effectiveUnitCompliances}
              selectedYear={Number(selectedYear)}
            />
          )}

          <StrategicSwotAnalysis
            submissions={unitData.yearSubmissions}
            risks={unitRisks || []}
            monitoringRecords={unitMonitoring || []}
            programCompliances={effectiveUnitCompliances}
            correctiveActionRequests={unitCars || []}
            mrOutputs={mrOutputs?.filter((o) => o.assignments?.some((a) => a.unitId === selectedUnitId)) || []}
            scope="unit"
            name={currentUnit.name}
            selectedYear={Number(selectedYear)}
            cycles={allCycles}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 3D SVG GRADIENTS & DEPTH FILTERS */}
            <Chart3DDefs idPrefix="unitsub3d" />

            <Card className="lg:col-span-1 flex flex-col items-center justify-center bg-background rounded-2xl border-primary/10 shadow-lg hover:shadow-xl transition-all p-8 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-5">
                <PieIcon className="h-20 w-20" />
              </div>
              <span className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-6">
                Unit Verified Maturity
              </span>
              <ChartContainer config={{}} className="h-[180px] w-[180px]">
                <ResponsiveContainer>
                  <PieChart>
                    <RechartsTooltip content={<ChartTooltipContent hideLabel />} />
                    <Pie
                      data={unitData.chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={65}
                      paddingAngle={4}
                      dataKey="value"
                      label={RenderPie3DLabel}
                      labelLine={false}
                    >
                      {unitData.chartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={index === 0 ? 'url(#unitsub3d-grad-emerald)' : 'url(#unitsub3d-grad-amber)'}
                          filter="url(#unitsub3d-soft-depth)"
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
              <div className="mt-6 text-center space-y-1">
                <span className="text-5xl font-black tabular-nums tracking-tighter text-primary drop-shadow-sm">
                  {unitData.score}%
                </span>
                <p className="text-[10px] font-black text-emerald-600 uppercase tracking-[0.1em]">
                  Quality Achievement Index
                </p>
              </div>
              <CardFooter className="bg-muted/5 border-t py-3 px-6 flex items-start gap-2.5 w-full mt-6">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <p className="text-[11px] text-muted-foreground leading-relaxed font-medium text-left">
                  This maturity gauge calculates the unit's documentary verification rate by dividing officially
                  validated deliverables by total required compliance artifacts. Scores at or above 90% qualify the
                  office for premier status during annual internal quality audits and executive review assessments.
                </p>
              </CardFooter>
            </Card>

            <div className="lg:col-span-2 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Card className="shadow-none border-dashed bg-primary/5 border-primary/20 p-5">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    <span className="text-[10px] font-black uppercase text-primary/70">Verified Archive</span>
                  </div>
                  <p className="text-3xl font-black text-primary">
                    {unitData.approved} / {unitData.totalPossible}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-2 font-medium">
                    Documents successfully reviewed and approved for this cycle.
                  </p>
                </Card>
                <Card
                  className={cn(
                    'shadow-none border-dashed p-5 relative overflow-hidden transition-all',
                    unitData.missingFirst.length + unitData.missingFinal.length > 0
                      ? 'animate-warning-banner border-rose-300 dark:border-rose-800 shadow-sm'
                      : 'bg-emerald-50 border-emerald-200',
                  )}
                >
                  {unitData.missingFirst.length + unitData.missingFinal.length > 0 && (
                    <>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 animate-warning-stripes opacity-70"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-warning-shimmer"
                      />
                    </>
                  )}
                  <div className="relative z-10 flex items-center gap-2 mb-2">
                    {unitData.missingFirst.length + unitData.missingFinal.length > 0 ? (
                      <AlertTriangle className="h-4 w-4 text-rose-600 animate-pulse" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    )}
                    <span
                      className={cn(
                        'text-[10px] font-black uppercase',
                        unitData.missingFirst.length + unitData.missingFinal.length > 0
                          ? 'text-rose-700'
                          : 'text-emerald-700',
                      )}
                    >
                      Outstanding Gaps
                    </span>
                  </div>
                  <p
                    className={cn(
                      'relative z-10 text-3xl font-black',
                      unitData.missingFirst.length + unitData.missingFinal.length > 0
                        ? 'text-rose-600'
                        : 'text-emerald-600',
                    )}
                  >
                    {unitData.missingFirst.length + unitData.missingFinal.length} Items
                  </p>
                  <p className="relative z-10 text-[11px] text-muted-foreground mt-2 font-medium">
                    Requirements either missing or requiring corrective resubmission.
                  </p>
                </Card>
              </div>

              {(unitData.missingFirst.length > 0 || unitData.missingFinal.length > 0) && (
                <div className="space-y-4">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-2 text-rose-600">
                    <FileWarning className="h-4 w-4 animate-pulse" /> Compliance Gap Audit
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {unitData.missingFirst.length > 0 && (
                      <div className="relative overflow-hidden animate-warning-banner rounded-xl p-5 border border-rose-300 dark:border-rose-800 shadow-sm">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 animate-warning-stripes opacity-70"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-warning-shimmer"
                        />
                        <p className="relative z-10 text-[9px] font-black uppercase text-rose-600 mb-3 bg-white/90 dark:bg-slate-900/90 w-fit px-2 py-0.5 rounded border border-rose-200">
                          1st Cycle To-Do
                        </p>
                        <ul className="relative z-10 space-y-1.5">
                          {unitData.missingFirst.map((doc) => (
                            <li
                              key={doc}
                              className="flex items-center gap-2 text-[11px] font-bold text-slate-800 dark:text-slate-200"
                            >
                              <div className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" /> {doc}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {unitData.missingFinal.length > 0 && (
                      <div className="relative overflow-hidden animate-warning-banner rounded-xl p-5 border border-rose-300 dark:border-rose-800 shadow-sm">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 animate-warning-stripes opacity-70"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 dark:via-white/10 to-transparent animate-warning-shimmer"
                        />
                        <p className="relative z-10 text-[9px] font-black uppercase text-rose-600 mb-3 bg-white/90 dark:bg-slate-900/90 w-fit px-2 py-0.5 rounded border border-rose-200">
                          Final Cycle To-Do
                        </p>
                        <ul className="relative z-10 space-y-1.5">
                          {unitData.missingFinal.map((doc) => (
                            <li
                              key={doc}
                              className="flex items-center gap-2 text-[11px] font-bold text-slate-800 dark:text-slate-200"
                            >
                              <div className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" /> {doc}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl p-4 border border-rose-200 dark:border-rose-900/50 space-y-2 shadow-sm">
                    <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-400 font-extrabold text-[10px] uppercase tracking-wider">
                      <HelpCircle className="h-4 w-4 text-rose-600" />
                      <span>How the Unit Should Solve the Problem:</span>
                    </div>
                    <ol className="list-decimal pl-5 space-y-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      <li>
                        Click the <strong>Submit New Document</strong> button below to open the submission portal.
                      </li>
                      <li>
                        Select Academic Year <strong>{selectedYear}</strong> and select the target submission cycle
                        (First or Final Cycle).
                      </li>
                      <li>Choose the missing report type from the list and use the interactive form or wizard.</li>
                      <li>
                        Input required data directly into the system and attach your Google Drive folder for PPA{' '}
                        <strong>implementation evidences</strong> (CSW Terminal Report).
                      </li>
                    </ol>
                    <Button
                      size="sm"
                      onClick={() =>
                        onNewSubmission
                          ? onNewSubmission()
                          : router.push(hideNewSubmissionButton ? '/operational-plan?tab=wizard' : '/submissions/new')
                      }
                      className={
                        hideNewSubmissionButton
                          ? 'w-full h-8 text-[10px] font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm mt-2'
                          : 'w-full h-8 text-[10px] font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white shadow-sm mt-2'
                      }
                    >
                      {hideNewSubmissionButton ? 'Guided Compliance Wizard (All-in-One)' : 'Submit New Document'}{' '}
                      <ArrowRight className="ml-1.5 h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="flex items-center gap-3 border-b pb-2">
              <CalendarIcon className="h-5 w-5 text-primary" />
              <h4 className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-slate-100">
                Submission Registry Logs
              </h4>
            </div>
            <div className="space-y-8">
              <div className="space-y-3">
                <Badge
                  variant="outline"
                  className="bg-blue-50 text-blue-700 border-blue-200 px-4 h-6 font-black text-[9px] uppercase"
                >
                  1st Cycle Registry
                </Badge>
                <UnitTable cycleSubs={unitData.firstCycle} onView={(id) => router.push(`/submissions/${id}`)} />
              </div>
              <div className="space-y-3">
                <Badge
                  variant="outline"
                  className="bg-green-50 text-green-700 border-green-200 px-4 h-6 font-black text-[9px] uppercase"
                >
                  Final Cycle Registry
                </Badge>
                <UnitTable cycleSubs={unitData.finalCycle} onView={(id) => router.push(`/submissions/${id}`)} />
              </div>
            </div>
          </div>

          {/* Organizational Structure History */}
          <div className="space-y-4">
            <div className="flex items-center gap-3 border-b pb-2">
              <Building2 className="h-5 w-5 text-primary" />
              <h4 className="text-sm font-black uppercase tracking-widest text-slate-900 dark:text-slate-100">
                Organizational Structure History
              </h4>
            </div>
            {isLoadingOrgStructures ? (
              <div className="flex items-center justify-center py-8 opacity-30">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : !firstCycleOrgStructure && !finalCycleOrgStructure ? (
              <div className="rounded-xl border border-dashed p-8 text-center bg-muted/5">
                <Building2 className="h-8 w-8 mx-auto mb-2 opacity-10" />
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">
                  No organizational structure uploaded for {selectedYear}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[firstCycleOrgStructure, finalCycleOrgStructure].map((record, idx) => {
                  const label = idx === 0 ? '1st Cycle' : 'Final Cycle';
                  const badgeColor =
                    idx === 0
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-green-50 text-green-700 border-green-200';
                  if (!record) {
                    return (
                      <div key={idx} className="rounded-xl border border-dashed p-6 text-center bg-muted/5">
                        <Badge
                          variant="outline"
                          className={`${badgeColor} px-3 h-5 font-black text-[9px] uppercase mb-3`}
                        >
                          {label}
                        </Badge>
                        <p className="text-[10px] font-bold uppercase text-muted-foreground opacity-50 mt-2">
                          Not yet uploaded
                        </p>
                      </div>
                    );
                  }
                  return (
                    <div key={idx} className="rounded-xl border bg-white shadow-sm overflow-hidden">
                      <div className="bg-muted/20 border-b px-4 py-3 flex items-center justify-between gap-2">
                        <Badge variant="outline" className={`${badgeColor} px-3 h-5 font-black text-[9px] uppercase`}>
                          {label}
                        </Badge>
                        <div className="flex items-center gap-1.5">
                          {record.isCarriedOver && (
                            <Badge className="bg-slate-100 text-slate-600 border-none h-4 text-[7px] font-black uppercase gap-1 px-1.5">
                              <RotateCcw className="h-2 w-2" /> Carried Over
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="p-4 space-y-3">
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="space-y-0.5">
                            <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest flex items-center gap-1">
                              <Hash className="h-2.5 w-2.5" /> Revision
                            </p>
                            <p className="font-black text-slate-800">{record.revisionNumber}</p>
                          </div>
                          <div className="space-y-0.5">
                            <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest flex items-center gap-1">
                              <Calendar className="h-2.5 w-2.5" /> Date
                            </p>
                            <p className="font-bold text-slate-800">{record.revisionDate}</p>
                          </div>
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest flex items-center gap-1">
                            <FileBadge className="h-2.5 w-2.5" /> Uploaded By
                          </p>
                          <p className="font-bold text-xs text-slate-700 truncate">{record.submittedBy}</p>
                        </div>
                        <div className="pt-2 border-t flex items-center gap-2">
                          <div className="flex-1 bg-muted/30 rounded px-2 py-1.5 flex items-center gap-1.5 min-w-0">
                            <LinkIcon className="h-3 w-3 text-muted-foreground shrink-0" />
                            <span className="text-[9px] font-mono text-muted-foreground truncate">
                              {record.googleDriveLink}
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[9px] font-black uppercase shrink-0"
                            onClick={() => window.open(record.googleDriveLink, '_blank')}
                          >
                            <ExternalLink className="h-2.5 w-2.5 mr-1" /> Open
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-muted-foreground py-20 border-dashed border-2 rounded-2xl">
          <Building className="h-12 w-12 opacity-10" />
          <p className="text-sm font-medium">Select a unit from the dropdown above to view its compliance history.</p>
        </div>
      )}
    </div>
  );
}

function UnitTable({ cycleSubs, onView }: { cycleSubs: any[]; onView: (id: string) => void }) {
  if (cycleSubs.length === 0)
    return (
      <div className="rounded-xl border border-dashed p-10 text-center bg-muted/5">
        <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest opacity-40">
          No entries recorded
        </p>
      </div>
    );
  return (
    <div className="rounded-xl border shadow-sm overflow-hidden bg-white">
      <Table>
        <TableHeader className="bg-muted/30">
          <TableRow>
            <TableHead className="text-[10px] font-black uppercase pl-6 py-3">Report Details</TableHead>
            <TableHead className="text-center text-[10px] font-black uppercase py-3">Status</TableHead>
            <TableHead className="text-right text-[10px] font-black uppercase pr-6 py-3">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {cycleSubs.map((sub) => (
            <TableRow key={sub.id} className="transition-colors hover:bg-muted/10">
              <TableCell className="pl-6 py-4">
                <div className="flex flex-col gap-1">
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{sub.reportType}</span>
                  <span className="text-[9px] text-muted-foreground font-mono uppercase tracking-tighter">
                    {sub.controlNumber}
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-center">
                <div className="flex flex-col items-center justify-center gap-1">
                  <Badge
                    className={cn(
                      'capitalize font-black text-[9px] px-2 py-0.5 border-none shadow-sm',
                      sub.statusId === 'approved' && 'bg-emerald-600 text-white',
                      sub.statusId === 'rejected' && 'bg-rose-600 text-white',
                      sub.statusId === 'submitted' && 'bg-amber-50 text-amber-950',
                    )}
                  >
                    {sub.statusId === 'submitted' ? 'AWAITING' : sub.statusId.toUpperCase()}
                  </Badge>
                  {sub.submissionNeedsEntry && (
                    <Badge className="bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950 dark:text-amber-200 text-[8px] font-black uppercase tracking-wider">
                      Needs Entry
                    </Badge>
                  )}
                  {sub.dataEntryCompleted && (
                    <Badge className="bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 text-[8px] font-black uppercase tracking-wider">
                      Data Encoded
                    </Badge>
                  )}
                </div>
              </TableCell>
              <TableCell className="text-right pr-6">
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => onView(sub.id)}
                  className="h-8 text-[10px] font-bold bg-primary shadow-sm"
                >
                  VIEW RECORD
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
