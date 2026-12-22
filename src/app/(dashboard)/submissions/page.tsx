'use client';

import {
  PlusCircle,
  Trash2,
  Loader2,
  Calendar as CalendarIcon,
  Building,
  School,
  User,
  ArrowUpDown,
  Search,
  FileText,
  BarChart3,
  List,
  Filter,
  Download,
  ShieldCheck,
  XCircle,
  CheckCircle2,
  ChevronRight,
  LayoutList,
  Info,
  Sparkles,
  Building2,
} from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, where, doc, deleteDoc, Timestamp } from '@/firebase/firestore-wrapper';
import type { Submission, Campus, Unit, User as AppUser, Cycle, Risk, Signatories } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { useState, useMemo, useEffect } from 'react';
import { FeedbackDialog } from '@/components/dashboard/feedback-dialog';
import { RiskDecisionReportsDialog } from '@/components/risk/risk-decision-reports-dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { TooltipProvider, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UnitSubmissionsView } from '@/components/submissions/unit-submissions-view';
import { CampusSubmissionsView } from '@/components/submissions/campus-submissions-view';
import { OrgStructureDirectoryView } from '@/components/submissions/org-structure-directory-view';
import { SubmissionDashboard } from '@/components/submissions/submission-dashboard';
import { NewSubmissionGuidanceDialog } from '@/components/submissions/new-submission-guidance-dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { format } from 'date-fns';
import { cn, normalizeReportType, getSupervisedUnitIds, isVpOffice } from '@/lib/utils';
import { submissionTypes } from '@/lib/constants';
import { printManagementReviewEvidenceReport } from '@/components/qa-reports/management-review-evidence-print';
import Link from 'next/link';

const getYearCycleRowColor = (year: number, cycle: string) => {
  const isFinal = cycle.toLowerCase() === 'final';
  const colors: Record<number, { first: string; final: string }> = {
    2024: {
      first: 'bg-blue-50/20 hover:bg-blue-100/40 dark:bg-blue-900/5 dark:hover:bg-blue-900/10',
      final: 'bg-blue-100/40 hover:bg-blue-200/50 dark:bg-blue-900/20 dark:hover:bg-blue-900/30',
    },
    2025: {
      first: 'bg-green-50/20 hover:bg-green-100/40 dark:bg-green-900/5 dark:hover:bg-green-900/10',
      final: 'bg-green-100/40 hover:bg-blue-200/50 dark:bg-green-900/20 dark:hover:bg-green-900/30',
    },
    2026: {
      first: 'bg-amber-50/20 hover:bg-amber-100/40 dark:bg-amber-900/5 dark:hover:bg-amber-900/10',
      final: 'bg-amber-100/40 hover:bg-amber-200/50 dark:bg-green-900/20 dark:hover:bg-green-900/30',
    },
    2027: {
      first: 'bg-purple-50/20 hover:bg-purple-100/40 dark:bg-purple-900/5 dark:hover:bg-purple-900/10',
      final: 'bg-purple-100/40 hover:bg-blue-200/50 dark:bg-green-900/20 dark:hover:bg-green-900/30',
    },
    2028: {
      first: 'bg-rose-50/20 hover:bg-rose-100/40 dark:bg-rose-900/5 dark:hover:bg-rose-900/10',
      final: 'bg-rose-100/40 hover:bg-rose-200/50 dark:bg-green-900/20 dark:hover:bg-green-900/30',
    },
  };

  const yearColor = colors[year] || {
    first:
      'bg-slate-50/20 dark:bg-slate-800/20 hover:bg-slate-100/40 dark:hover:bg-slate-700/40 dark:bg-slate-900/5 dark:hover:bg-slate-900/10',
    final: 'bg-slate-100/40 dark:bg-slate-700/40 hover:bg-slate-200/50 dark:bg-slate-900/20 dark:hover:bg-slate-900/30',
  };

  return isFinal ? yearColor.final : yearColor.first;
};

const safeFormatDate = (date: any) => {
  if (!date) return 'N/A';
  try {
    const d = date instanceof Timestamp ? date.toDate() : new Date(date);
    if (isNaN(d.getTime())) return 'Invalid Date';
    return format(d, 'PP');
  } catch (e) {
    return 'Invalid Date';
  }
};

export default function SubmissionsPage() {
  const {
    user,
    userProfile,
    isAdmin,
    isTopManagement,
    isAuditor,
    isSupervisor,
    isVp,
    isVpOffice: contextIsVpOffice,
    userRole,
    isUserLoading,
    systemSettings,
    can,
  } = useUser();
  const hideNewSubmissionButton = Boolean(systemSettings?.hideNewSubmissionButton);
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [activeDetailedTab, setActiveDetailedTab] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>(new Date().getFullYear().toString());
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'draft' | 'final' | 'needs_entry'>('all');
  const [cycleFilter, setCycleFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'recent' | 'oldest'>('recent');

  const [isFeedbackDialogOpen, setIsFeedbackDialogOpen] = useState(false);
  const [feedbackToShow, setFeedbackToShow] = useState('');
  const [isDecisionSupportOpen, setIsDecisionSupportOpen] = useState(false);
  const [showNewSubmissionGuidance, setShowNewSubmissionGuidance] = useState(false);
  const [deletingSubmission, setDeletingSubmission] = useState<Submission | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const [challengeText, setChallengeText] = useState('');

  const signatoriesDocRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system_settings', 'signatories') : null),
    [firestore],
  );
  const { data: signatories } = useDoc<Signatories>(signatoriesDocRef);

  const unitsQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'units') : null), [firestore]);
  const { data: allUnits, isLoading: isLoadingUnits } = useCollection<Unit>(unitsQuery);

  const isUserVpOffice = useMemo(() => {
    return (
      isVp ||
      contextIsVpOffice ||
      isVpOffice(userProfile?.unitId, allUnits || undefined) ||
      isVpOffice(userProfile?.unitName, allUnits || undefined)
    );
  }, [isVp, contextIsVpOffice, userProfile?.unitId, userProfile?.unitName, allUnits]);

  const supervisedUnitIds = useMemo(() => {
    if (!isUserVpOffice || !allUnits) return [];
    return getSupervisedUnitIds(userProfile?.unitId, allUnits);
  }, [isUserVpOffice, userProfile?.unitId, allUnits]);

  const roleLower = userRole?.toLowerCase() || '';

  // Strictly identify unit-level roles (all non-Top-Management designations focus on their active unit)
  const isUnitRole = !isTopManagement;

  // Institutional viewers are Admin & Top Management (President, Vice Presidents)
  const isInstitutionalViewer = isTopManagement && userRole !== 'Campus Director' && !isUserVpOffice;

  useEffect(() => {
    if (userProfile && !isUserLoading) {
      if (isUnitRole) {
        setCampusFilter(userProfile.campusId || 'all');
        setUnitFilter(userProfile.unitId);
      } else if (userRole === 'Campus Director') {
        setCampusFilter(userProfile.campusId || 'all');
        setUnitFilter('all');
      } else {
        setCampusFilter('all');
        setUnitFilter('all');
      }
    }
  }, [userProfile, isInstitutionalViewer, isUserVpOffice, isSupervisor, isUnitRole, userRole, isUserLoading]);

  const submissionsQuery = useMemoFirebase(() => {
    if (!firestore || !userProfile || isUserLoading) return null;
    if (isUnitRole && userProfile.unitId) {
      return query(
        collection(firestore, 'submissions'),
        where('unitId', '==', userProfile.unitId),
        where('campusId', '==', userProfile.campusId),
      );
    }
    if (isInstitutionalViewer) {
      return collection(firestore, 'submissions');
    }
    if (isUserVpOffice || can('submissions.view_supervised')) {
      return collection(firestore, 'submissions');
    }
    if (isSupervisor && userProfile.campusId) {
      return query(collection(firestore, 'submissions'), where('campusId', '==', userProfile.campusId));
    }
    return query(
      collection(firestore, 'submissions'),
      where('unitId', '==', userProfile.unitId),
      where('campusId', '==', userProfile.campusId),
    );
  }, [
    firestore,
    isUnitRole,
    isInstitutionalViewer,
    isUserVpOffice,
    isSupervisor,
    userRole,
    userProfile,
    isUserLoading,
    can,
  ]);

  const { data: rawSubmissions, isLoading: isLoadingSubmissions } = useCollection<Submission>(submissionsQuery);

  const risksQuery = useMemoFirebase(() => {
    if (!firestore || !userProfile || isUserLoading) return null;
    const currentYear = Number(yearFilter) || new Date().getFullYear();
    const baseRef = collection(firestore, 'risks');
    if (isInstitutionalViewer || isUserVpOffice || can('risks.view_all')) {
      return query(baseRef, where('year', '==', currentYear));
    }
    if (isSupervisor && !isUnitRole && userProfile.campusId) {
      return query(baseRef, where('campusId', '==', userProfile.campusId), where('year', '==', currentYear));
    }
    return query(
      baseRef,
      where('unitId', '==', userProfile.unitId),
      where('campusId', '==', userProfile.campusId),
      where('year', '==', currentYear),
    );
  }, [
    firestore,
    isInstitutionalViewer,
    isUserVpOffice,
    isSupervisor,
    isUnitRole,
    userRole,
    userProfile,
    isUserLoading,
    can,
    yearFilter,
  ]);

  const { data: allRisks } = useCollection<Risk>(risksQuery);

  const normalizedSubmissions = useMemo(() => {
    if (!rawSubmissions) return [];
    let list = rawSubmissions;
    if (isUnitRole && userProfile?.unitId) {
      list = list.filter((s) => s.unitId === userProfile.unitId);
    } else if (
      isUserVpOffice &&
      supervisedUnitIds.length > 0 &&
      !isAdmin &&
      !isAuditor &&
      !can('submissions.view_all')
    ) {
      list = list.filter((s) => supervisedUnitIds.includes(s.unitId));
    }
    return list.map((s) => ({
      ...s,
      reportType: normalizeReportType(s.reportType),
    }));
  }, [rawSubmissions, isUnitRole, userProfile?.unitId, isUserVpOffice, supervisedUnitIds, isAdmin, isAuditor, can]);

  const cyclesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'cycles') : null), [firestore]);
  const { data: cycles, isLoading: isLoadingCycles } = useCollection<Cycle>(cyclesQuery);

  const usersQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers } = useCollection<AppUser>(usersQuery);

  const campusesQuery = useMemoFirebase(
    () => (firestore && user ? collection(firestore, 'campuses') : null),
    [firestore, user],
  );
  const { data: campuses, isLoading: isLoadingCampuses } = useCollection<Campus>(campusesQuery);

  const campusMap = useMemo(() => new Map(campuses?.map((c) => [c.id, c.name])), [campuses]);
  const userMap = useMemo(() => {
    const map = new Map<string, string>();
    allUsers?.forEach((u) => map.set(u.id, `${u.firstName} ${u.lastName}`));
    return map;
  }, [allUsers]);

  const filteredUnitsList = useMemo(() => {
    if (!allUnits) return [];
    let list = allUnits;
    if (isUnitRole && userProfile?.unitId) {
      list = allUnits.filter((u) => u.id === userProfile.unitId);
    } else if (
      isUserVpOffice &&
      supervisedUnitIds.length > 0 &&
      !isAdmin &&
      !isAuditor &&
      !can('submissions.view_all')
    ) {
      list = allUnits.filter((u) => supervisedUnitIds.includes(u.id));
    }
    if (isUnitRole) return list;
    if (campusFilter === 'all') return list;
    return list.filter((u) => u.campusIds?.includes(campusFilter));
  }, [
    allUnits,
    campusFilter,
    isUnitRole,
    userProfile?.unitId,
    isUserVpOffice,
    supervisedUnitIds,
    isAdmin,
    isAuditor,
    can,
  ]);

  const availableYears = useMemo(() => {
    if (!normalizedSubmissions) return [new Date().getFullYear().toString()];
    const years = Array.from(new Set(normalizedSubmissions.map((s) => String(s.year))));
    if (years.length === 0) return [new Date().getFullYear().toString()];
    return years.sort((a, b) => b.localeCompare(a));
  }, [normalizedSubmissions]);

  const availableCyclesForYear = useMemo(() => {
    if (!cycles || yearFilter === 'all') return [];
    const year = parseInt(yearFilter);
    return cycles.filter((c) => c.year === year).map((c) => c.name);
  }, [cycles, yearFilter]);

  useEffect(() => {
    if (isInstitutionalViewer || isUserVpOffice) setUnitFilter('all');
  }, [campusFilter, isInstitutionalViewer, isUserVpOffice]);

  useEffect(() => {
    setCycleFilter('all');
  }, [yearFilter]);

  const dashboardSubmissions = useMemo(() => {
    if (!normalizedSubmissions) return [];
    let filtered = [...normalizedSubmissions];
    if (yearFilter !== 'all') filtered = filtered.filter((s) => String(s.year) === yearFilter);
    if (!isUnitRole) {
      if (campusFilter !== 'all') filtered = filtered.filter((s) => s.campusId === campusFilter);
      if (unitFilter !== 'all') filtered = filtered.filter((s) => s.unitId === unitFilter);
    }
    return filtered;
  }, [normalizedSubmissions, isUnitRole, yearFilter, campusFilter, unitFilter]);

  const dashboardUnits = useMemo(() => {
    if (!allUnits || !userProfile) return [];
    let filtered = [...allUnits];
    if (isUnitRole && userProfile.unitId) {
      filtered = filtered.filter((u) => u.id === userProfile.unitId);
    } else if (
      isUserVpOffice &&
      supervisedUnitIds.length > 0 &&
      !isAdmin &&
      !isAuditor &&
      !can('submissions.view_all')
    ) {
      filtered = filtered.filter((u) => supervisedUnitIds.includes(u.id));
    } else if (!isInstitutionalViewer) {
      if (isSupervisor && userRole !== 'Unit ODIMO') {
        filtered = filtered.filter((u) => u.campusIds?.includes(userProfile.campusId));
      } else {
        filtered = filtered.filter((u) => u.id === userProfile.unitId);
      }
    }
    if (!isUnitRole) {
      if (campusFilter !== 'all') filtered = filtered.filter((u) => u.campusIds?.includes(campusFilter));
      if (unitFilter !== 'all') filtered = filtered.filter((u) => u.id === unitFilter);
    }
    return filtered;
  }, [
    allUnits,
    isUnitRole,
    isInstitutionalViewer,
    isUserVpOffice,
    supervisedUnitIds,
    isSupervisor,
    userRole,
    userProfile,
    campusFilter,
    unitFilter,
    isAdmin,
    isAuditor,
    can,
  ]);

  const tableSubmissionsData = useMemo(() => {
    if (!normalizedSubmissions) return [];
    let filtered = [...normalizedSubmissions];

    // Search Logic
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.reportType.toLowerCase().includes(lowerSearch) ||
          (s.unitName || '').toLowerCase().includes(lowerSearch) ||
          (s.controlNumber || '').toLowerCase().includes(lowerSearch) ||
          (userMap.get(s.userId) || '').toLowerCase().includes(lowerSearch),
      );
    }

    if (yearFilter !== 'all') filtered = filtered.filter((s) => String(s.year) === yearFilter);
    if (campusFilter !== 'all') filtered = filtered.filter((s) => s.campusId === campusFilter);
    if (unitFilter !== 'all') filtered = filtered.filter((s) => s.unitId === unitFilter);
    if (statusFilter !== 'all') filtered = filtered.filter((s) => s.statusId === statusFilter);
    if (cycleFilter !== 'all') filtered = filtered.filter((s) => s.cycleId === cycleFilter);

    // Draft vs Final vs Needs Entry Filtering
    if (modeFilter === 'draft') filtered = filtered.filter((s) => s.isDraft === true);
    if (modeFilter === 'final') filtered = filtered.filter((s) => s.isDraft === false || s.isDraft === undefined);
    if (modeFilter === 'needs_entry') filtered = filtered.filter((s) => s.submissionNeedsEntry === true);

    // Internal Tab Filtering
    if (activeDetailedTab !== 'all') {
      filtered = filtered.filter((s) => s.reportType === activeDetailedTab);
    }

    return filtered.sort((a, b) => {
      const dateA =
        a.submissionDate instanceof Timestamp ? a.submissionDate.toMillis() : new Date(a.submissionDate).getTime();
      const dateB =
        b.submissionDate instanceof Timestamp ? b.submissionDate.toMillis() : new Date(b.submissionDate).getTime();
      return sortOrder === 'recent' ? dateB - dateA : dateA - dateB;
    });
  }, [
    normalizedSubmissions,
    activeDetailedTab,
    yearFilter,
    statusFilter,
    campusFilter,
    unitFilter,
    cycleFilter,
    sortOrder,
    modeFilter,
    searchTerm,
    userMap,
  ]);

  const isRiskRegistered = (unitId: string, year: number) => {
    if (!allRisks) return false;
    return allRisks.some((r) => r.unitId === unitId && r.year === year);
  };

  const onDeleteClick = (submission: Submission) => {
    setDeletingSubmission(submission);
    setChallengeText(`delete-${Math.floor(1000 + Math.random() * 9000)}`);
    setConfirmationText('');
  };

  const handleConfirmDelete = async () => {
    if (!firestore || !deletingSubmission) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(firestore, 'submissions', deletingSubmission.id));
      toast({ title: 'Submission Deleted', description: 'Record removed permanently.' });
    } catch (error) {
      toast({ title: 'Error', description: 'Could not delete submission.', variant: 'destructive' });
    } finally {
      setIsDeleting(false);
      setDeletingSubmission(null);
    }
  };

  const getStatusText = (sub: Submission) => {
    if (sub.statusId === 'submitted') return 'AWAITING APPROVAL';
    if (sub.statusId === 'approved' && sub.isDraft) return 'DRAFT CLEARED';
    return sub.statusId?.toUpperCase() || 'UNKNOWN';
  };

  const handlePrintManagementReviewBrief = () => {
    const reportYears =
      yearFilter === 'all'
        ? Array.from(new Set(dashboardSubmissions.map((submission) => Number(submission.year)))).sort((a, b) => a - b)
        : [Number(yearFilter)];
    const yearsToReview = reportYears.length > 0 ? reportYears : [new Date().getFullYear()];
    const cyclesToReview = ['first', 'final'] as const;
    const missingByUnitCycle = dashboardUnits.flatMap((unit) =>
      yearsToReview.flatMap((year) =>
        cyclesToReview.map((cycle) => {
          const submittedTypes = new Set(
            dashboardSubmissions
              .filter(
                (submission) =>
                  submission.unitId === unit.id &&
                  Number(submission.year) === year &&
                  submission.cycleId?.toLowerCase().includes(cycle),
              )
              .map((submission) => submission.reportType),
          );
          const missing = submissionTypes.filter((type) => !submittedTypes.has(normalizeReportType(type)));
          return { unitName: unit.name, year, cycle, missing };
        }),
      ),
    );
    const missingCount = missingByUnitCycle.reduce((count, row) => count + row.missing.length, 0);
    const uniqueUnits = new Set(dashboardSubmissions.map((submission) => submission.unitId)).size;
    const approvedCount = dashboardSubmissions.filter((submission) => submission.statusId === 'approved').length;
    const draftCount = dashboardSubmissions.filter((submission) => submission.isDraft).length;
    const needsEntryCount = dashboardSubmissions.filter((submission) => submission.submissionNeedsEntry).length;

    printManagementReviewEvidenceReport({
      title: 'EOMS Submission Management Review Analysis',
      source: 'EOMS Submission Hub',
      period:
        yearFilter === 'all' ? `Available reporting years: ${yearsToReview.join(', ')}` : `Calendar year ${yearFilter}`,
      scope: `${dashboardUnits.length} authorized unit(s)${
        campusFilter === 'all' ? '' : ` · ${campusMap.get(campusFilter) || 'selected campus'}`
      }${unitFilter === 'all' ? '' : ` · ${allUnits?.find((unit) => unit.id === unitFilter)?.name || 'selected unit'}`}`,
      summary: [
        { label: 'Submission records', value: String(dashboardSubmissions.length) },
        { label: 'Units with records', value: `${uniqueUnits} / ${dashboardUnits.length}` },
        { label: 'Approved', value: String(approvedCount) },
        { label: 'Draft / needs entry', value: `${draftCount} / ${needsEntryCount}` },
      ],
      sections: [
        {
          title: 'Submission coverage and workflow evidence',
          items: [
            `The portal defines ${submissionTypes.length} EOMS submission type(s): ${submissionTypes.join(', ')}.`,
            `${missingCount} expected unit/year/cycle submission slot(s) are not represented in this data view. Coverage counts use the two portal cycles (first and final) and this report's authorized unit/year scope.`,
            `${dashboardSubmissions.filter((submission) => submission.statusId === 'submitted').length} record(s) are awaiting approval; ${dashboardSubmissions.filter((submission) => submission.statusId === 'rejected').length} are marked rejected.`,
            'This report summarizes portal metadata and submission links only; it does not assess the completeness or conformity of files stored in external drives.',
          ],
        },
        {
          title: 'Management review decisions to consider',
          items: [
            'Review missing submissions and late/returned records with the responsible unit and confirm a recovery date.',
            'Confirm records needing data entry have assigned owners and that approved final versions—not drafts—are used as controlled evidence.',
            'Assess recurring submission gaps, portal process effectiveness, and resource or training needs.',
          ],
        },
        {
          title: 'Missing submissions by unit, year, and cycle',
          items:
            missingByUnitCycle.filter((row) => row.missing.length > 0).length > 0
              ? missingByUnitCycle
                  .filter((row) => row.missing.length > 0)
                  .map((row) => `${row.unitName} · ${row.year} · ${row.cycle} cycle: ${row.missing.join(', ')}`)
                  .slice(0, 100)
              : dashboardUnits.length > 0
                ? ['No missing submission slots were identified for the report scope.']
                : ['No units are available in the current authorized scope.'],
        },
      ],
      records: dashboardSubmissions.map((submission) => ({
        title: `${submission.reportType} · ${submission.cycleId} cycle · ${submission.year}`,
        status: getStatusText(submission),
        details: [
          `Unit / campus: ${submission.unitName || 'Not recorded'} / ${campusMap.get(submission.campusId) || 'Not recorded'}`,
          `Control number: ${submission.controlNumber || 'Not recorded'}`,
          `Submitted: ${safeFormatDate(submission.submissionDate)}`,
          `Revision: ${submission.revision ?? 'Not recorded'}`,
          `Version: ${submission.isDraft ? 'Draft' : 'Final'}`,
          `Needs data entry: ${submission.submissionNeedsEntry ? 'Yes' : 'No'}`,
          `Evidence: ${submission.googleDriveLink || 'Not linked'}`,
        ],
      })),
      references: [
        'ISO 21001:2025, clause 9.3: review EOMS performance/effectiveness, audit and monitoring results, and resource or improvement needs as applicable.',
        'The missing-slot calculation reflects the application submission types and first/final cycles; verify the current reporting calendar and applicability before management decisions.',
      ],
    });
  };

  const reportSelectedYear = yearFilter === 'all' ? new Date().getFullYear().toString() : yearFilter;
  const canSubmit = !isAuditor && (can('submissions.create') || !isSupervisor || isUnitRole);

  return (
    <TooltipProvider>
      <div className="space-y-4">
        <Tabs defaultValue="visual-insights" className="space-y-4">
          <div className="sticky top-0 z-30 pt-2 pb-4 -mx-4 px-4 lg:-mx-8 lg:px-8 space-y-4 institutional-header">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
                  EOMS SUBMISSION HUB
                </h2>
                <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest">
                  Manage unit compliance documentation and track overall performance.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-muted-foreground block">View Year</label>
                  <Select value={yearFilter} onValueChange={setYearFilter}>
                    <SelectTrigger className="w-[140px] h-9 bg-card font-semibold shadow-sm">
                      <CalendarIcon className="mr-2 h-3.5 w-3.5 opacity-50" />
                      <SelectValue placeholder="All Years" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Years</SelectItem>
                      {availableYears.map((y) => (
                        <SelectItem key={y} value={y}>
                          AY {y}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2 pt-5">
                  <Button
                    variant="outline"
                    onClick={() => setIsDecisionSupportOpen(true)}
                    className="h-9 font-black uppercase text-[10px] tracking-widest border-primary/30 text-primary hover:bg-primary/10 bg-white dark:bg-slate-900 shadow-sm"
                  >
                    <Sparkles className="mr-2 h-4 w-4 text-primary" /> Decision Support Audit
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handlePrintManagementReviewBrief}
                    className="h-9 font-black uppercase text-[10px] tracking-widest"
                  >
                    <FileText className="mr-2 h-4 w-4" /> Print MR Report
                  </Button>
                  <Button
                    variant="outline"
                    className="h-9 font-bold uppercase text-[10px] tracking-widest border-primary/20 text-primary hover:bg-primary/5 bg-white"
                    asChild
                  >
                    <a
                      href="https://drive.google.com/drive/folders/1xabubTGa7ddu05VxiL9zhX6uge_kisN1?usp=drive_link"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download className="mr-2 h-4 w-4" /> Templates
                    </a>
                  </Button>
                  {canSubmit &&
                    (hideNewSubmissionButton ? (
                      <Button
                        onClick={() => router.push('/operational-plan?tab=wizard')}
                        className="h-9 font-black uppercase text-[10px] tracking-widest bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <LayoutList className="mr-2 h-4 w-4" /> Guided Compliance Wizard (All-in-One)
                      </Button>
                    ) : (
                      <Button
                        onClick={() => setShowNewSubmissionGuidance(true)}
                        className="h-9 font-black uppercase text-[10px] tracking-widest"
                      >
                        <PlusCircle className="mr-2 h-4 w-4" /> New Submission
                      </Button>
                    ))}
                </div>
              </div>
            </div>

            <ScrollArea className="w-full">
              <TabsList className="flex md:inline-flex bg-muted/50 p-1 border animate-tab-highlight rounded-md whitespace-nowrap min-w-max w-max">
                <TabsTrigger
                  value="visual-insights"
                  className="gap-2 data-[state=active]:shadow-sm text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  <BarChart3 className="h-4 w-4" /> Visual Insights
                </TabsTrigger>
                <TabsTrigger
                  value="all-submissions"
                  className="gap-2 data-[state=active]:shadow-sm text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  <List className="h-4 w-4" /> Detailed Audit Log
                </TabsTrigger>
                {!isInstitutionalViewer && !isUserVpOffice && (
                  <TabsTrigger
                    value="by-unit"
                    className="data-[state=active]:shadow-sm text-[10px] font-black uppercase tracking-widest px-6 h-8"
                  >
                    Unit Status
                  </TabsTrigger>
                )}
                {(isInstitutionalViewer || isUserVpOffice) && (
                  <TabsTrigger
                    value="by-campus"
                    className="data-[state=active]:shadow-sm text-[10px] font-black uppercase tracking-widest px-6 h-8"
                  >
                    Site Matrix
                  </TabsTrigger>
                )}
                <TabsTrigger
                  value="org-structures"
                  className="gap-2 data-[state=active]:shadow-sm text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  <Building2 className="h-4 w-4" /> Org Structures
                </TabsTrigger>
              </TabsList>
            </ScrollArea>
          </div>

          <TabsContent value="visual-insights" className="animate-in fade-in duration-500">
            <SubmissionDashboard
              submissions={dashboardSubmissions}
              cycles={cycles || []}
              allUnits={dashboardUnits}
              allUsers={allUsers || []}
              isLoading={isLoadingSubmissions || isLoadingCycles || isLoadingUnits}
              selectedYear={yearFilter}
              isUnitRole={isUnitRole}
              isUserVpOffice={isUserVpOffice}
              userUnitId={userProfile?.unitId}
            />
          </TabsContent>

          <TabsContent value="all-submissions" className="animate-in fade-in duration-500 space-y-4">
            <Card className="border-primary/10 shadow-sm bg-muted/10">
              <CardContent className="p-4 space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by report type, document control no., or submitter..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                      <School className="h-2.5 w-2.5" /> Campus Site
                    </label>
                    <Select
                      value={campusFilter}
                      onValueChange={setCampusFilter}
                      disabled={isUnitRole || (!isInstitutionalViewer && !isUserVpOffice)}
                    >
                      <SelectTrigger className="h-9 text-xs bg-white">
                        <SelectValue placeholder="All Campuses" />
                      </SelectTrigger>
                      <SelectContent>
                        {!isUnitRole && (isInstitutionalViewer || isUserVpOffice) && (
                          <SelectItem value="all">All Campuses</SelectItem>
                        )}
                        {campuses?.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                      <Building className="h-2.5 w-2.5" /> Unit / Office
                    </label>
                    <Select
                      value={unitFilter}
                      onValueChange={setUnitFilter}
                      disabled={isUnitRole || (!isInstitutionalViewer && !isUserVpOffice && !isSupervisor)}
                    >
                      <SelectTrigger className="h-9 text-xs bg-white">
                        <SelectValue placeholder="All Units" />
                      </SelectTrigger>
                      <SelectContent>
                        {!isUnitRole && (isInstitutionalViewer || isUserVpOffice || isSupervisor) && (
                          <SelectItem value="all">All Units</SelectItem>
                        )}
                        {filteredUnitsList.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                      <Filter className="h-2.5 w-2.5" /> Workflow Status
                    </label>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="h-9 text-xs bg-white">
                        <SelectValue placeholder="All Statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="submitted">Awaiting Approval</SelectItem>
                        <SelectItem value="approved">Approved</SelectItem>
                        <SelectItem value="rejected">Rejected</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                      <LayoutList className="h-2.5 w-2.5" /> Document Version
                    </label>
                    <Select value={modeFilter} onValueChange={(val: any) => setModeFilter(val)}>
                      <SelectTrigger className="h-9 text-xs bg-white">
                        <SelectValue placeholder="All Versions" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All (Drafts & Finals)</SelectItem>
                        <SelectItem value="draft">Drafts Only</SelectItem>
                        <SelectItem value="final">Final Records Only</SelectItem>
                        <SelectItem value="needs_entry">Needs Data Entry</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                      <CalendarIcon className="h-2.5 w-2.5" /> Submission Cycle
                    </label>
                    <Select
                      value={cycleFilter}
                      onValueChange={setCycleFilter}
                      disabled={yearFilter === 'all' || availableCyclesForYear.length === 0}
                    >
                      <SelectTrigger className="h-9 text-xs bg-white">
                        <SelectValue placeholder="All Cycles" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Cycles</SelectItem>
                        {availableCyclesForYear.includes('first') && <SelectItem value="first">First Cycle</SelectItem>}
                        {availableCyclesForYear.includes('final') && <SelectItem value="final">Final Cycle</SelectItem>}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Tabs value={activeDetailedTab} onValueChange={setActiveDetailedTab} className="w-full">
              <ScrollArea className="w-full">
                <TabsList className="bg-muted/30 p-1 border h-auto flex whitespace-nowrap animate-tab-highlight rounded-md w-max min-w-max">
                  <TabsTrigger value="all" className="text-[9px] font-black uppercase px-4 py-2">
                    All Documents
                  </TabsTrigger>
                  {submissionTypes.map((type) => (
                    <TabsTrigger key={type} value={type} className="text-[9px] font-black uppercase px-4 py-2">
                      {type.replace('Needs and Expectation of Interested Parties', 'Interested Parties')}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </ScrollArea>

              <TabsContent value={activeDetailedTab} className="mt-4">
                <Card className="shadow-md border-primary/10 overflow-hidden">
                  <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-4 border-b bg-muted/5">
                    <div className="space-y-1">
                      <CardTitle className="text-lg uppercase font-black tracking-tight text-slate-900 dark:text-slate-100">
                        {activeDetailedTab === 'all' ? 'Submission Audit Log' : activeDetailedTab}
                      </CardTitle>
                      <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        Displaying {tableSubmissionsData.length} records matching selection.
                      </CardDescription>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-[10px] font-black uppercase tracking-widest gap-2 bg-white"
                      onClick={() => setSortOrder(sortOrder === 'recent' ? 'oldest' : 'recent')}
                    >
                      <ArrowUpDown className="h-3.5 w-3.5 text-primary" />
                      Sort: {sortOrder === 'recent' ? 'Recent First' : 'Oldest First'}
                    </Button>
                  </CardHeader>
                  <CardContent className="p-0">
                    {isLoadingSubmissions ? (
                      <div className="flex justify-center items-center h-48">
                        <Loader2 className="animate-spin h-8 w-8 text-primary opacity-20" />
                      </div>
                    ) : tableSubmissionsData.length > 0 ? (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader className="bg-muted/30">
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="font-bold uppercase text-[10px] pl-6 py-3 text-slate-900 dark:text-slate-100">
                                Report & Control Info
                              </TableHead>
                              <TableHead className="font-bold uppercase text-[10px] py-3 text-slate-900 dark:text-slate-100">
                                Origin Unit / Office
                              </TableHead>
                              <TableHead className="font-bold uppercase text-[10px] py-3 text-slate-900 dark:text-slate-100">
                                Uploader
                              </TableHead>
                              <TableHead className="font-bold uppercase text-[10px] py-3 text-slate-900 dark:text-slate-100">
                                Submission Date
                              </TableHead>
                              <TableHead className="text-center font-bold uppercase text-[10px] py-3 text-slate-900 dark:text-slate-100">
                                Status & Guidance
                              </TableHead>
                              <TableHead className="text-right font-bold uppercase text-[10px] py-3 pr-6 text-slate-900 dark:text-slate-100">
                                Actions
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {tableSubmissionsData.map((sub) => {
                              const isRor = sub.reportType === 'Risk and Opportunity Registry';
                              const registered = isRor && isRiskRegistered(sub.unitId, sub.year);

                              return (
                                <TableRow
                                  key={sub.id}
                                  className={cn('transition-colors group', getYearCycleRowColor(sub.year, sub.cycleId))}
                                >
                                  <TableCell className="pl-6 py-4">
                                    <div className="flex flex-col gap-1.5">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold text-sm text-black dark:text-white">
                                          {sub.reportType}
                                        </span>
                                        {sub.isDraft && (
                                          <Badge className="bg-blue-600 text-white border-none h-4 px-1.5 font-black text-[8px] gap-1 shadow-sm">
                                            <LayoutList className="h-2.5 w-2.5" /> DRAFT
                                          </Badge>
                                        )}
                                        {isRor && (
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <div>
                                                {registered ? (
                                                  <Badge
                                                    variant="outline"
                                                    className="bg-emerald-50 text-emerald-700 border-emerald-200 h-4 px-1.5 font-black text-[8px] gap-1 animate-in zoom-in duration-300"
                                                  >
                                                    <CheckCircle2 className="h-2.5 w-2.5" /> LOG
                                                  </Badge>
                                                ) : (
                                                  <Badge
                                                    variant="outline"
                                                    className="bg-rose-50 text-rose-700 border-rose-200 h-4 px-1.5 font-black text-[8px] gap-1"
                                                  >
                                                    <XCircle className="h-2.5 w-2.5" /> X
                                                  </Badge>
                                                )}
                                              </div>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                              <p className="text-xs font-bold">
                                                {registered
                                                  ? 'Entries present in digital register'
                                                  : 'No digital entries logged for this unit/year'}
                                              </p>
                                            </TooltipContent>
                                          </Tooltip>
                                        )}
                                      </div>
                                      <span className="text-[9px] text-slate-600 dark:text-slate-400 font-mono uppercase tracking-tighter">
                                        {sub.cycleId} Cycle {sub.year} & bull; {sub.controlNumber}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex flex-col text-xs">
                                      <span className="flex items-center gap-1 font-bold text-black dark:text-white">
                                        <Building className="h-3 w-3 text-primary/60" /> {sub.unitName}
                                      </span>
                                      <span className="flex items-center gap-1 text-slate-600 dark:text-slate-400 text-[10px] font-medium uppercase tracking-tighter">
                                        <School className="h-3 w-3" /> {campusMap.get(sub.campusId) || '...'}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-xs">
                                    <div className="flex items-center gap-2">
                                      <User className="h-3.5 w-3.5 text-slate-600 dark:text-slate-400 opacity-40" />
                                      <span className="font-bold text-black dark:text-white">
                                        {userMap.get(sub.userId) || '...'}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-xs">
                                    <div className="flex items-center gap-1 font-bold text-black dark:text-white">
                                      <CalendarIcon className="h-3 w-3 opacity-50" />
                                      {safeFormatDate(sub.submissionDate)}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-center">
                                    <div className="flex flex-col items-center gap-1">
                                      <Badge
                                        className={cn(
                                          'capitalize font-black text-[9px] px-2 py-0.5 shadow-sm border-none',
                                          sub.statusId === 'approved' && 'bg-emerald-600 text-white',
                                          sub.statusId === 'rejected' && 'bg-rose-600 text-white',
                                          sub.statusId === 'submitted' && 'bg-amber-50 text-amber-950',
                                          sub.statusId === 'pending' && 'bg-slate-50 dark:bg-slate-800/50 text-white',
                                        )}
                                      >
                                        {getStatusText(sub)}
                                      </Badge>
                                      {sub.submissionNeedsEntry && (
                                        <Badge className="bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 dark:bg-amber-950 dark:text-amber-200 text-[8px] font-black uppercase tracking-wider">
                                          Needs Entry
                                        </Badge>
                                      )}
                                      {sub.dataEntryCompleted && (
                                        <Badge className="bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 text-[8px] font-black uppercase tracking-wider">
                                          Data Encoded
                                        </Badge>
                                      )}
                                      {sub.comments && sub.comments.length > 0 ? (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <div className="flex items-center gap-1 cursor-help group/remark">
                                              <Info className="h-3 w-3 text-primary/60 group-hover/remark:text-primary transition-colors" />
                                              <span className="text-[8px] font-bold text-muted-foreground italic truncate max-w-[120px]">
                                                {sub.comments[sub.comments.length - 1].text}
                                              </span>
                                            </div>
                                          </TooltipTrigger>
                                          <TooltipContent className="w-80 p-0 overflow-hidden shadow-2xl border-primary/20">
                                            <div className="bg-primary/5 p-2 border-b">
                                              <p className="text-[9px] font-black uppercase tracking-widest text-primary">
                                                Conversation History
                                              </p>
                                            </div>
                                            <ScrollArea className="max-h-[300px]">
                                              <div className="p-3 space-y-4">
                                                {sub.comments
                                                  .slice()
                                                  .sort((a, b) => {
                                                    const dateA =
                                                      a.createdAt instanceof Date
                                                        ? a.createdAt.getTime()
                                                        : (a.createdAt as any)?.toDate?.()?.getTime() || 0;
                                                    const dateB =
                                                      b.createdAt instanceof Date
                                                        ? b.createdAt.getTime()
                                                        : (b.createdAt as any)?.toDate?.()?.getTime() || 0;
                                                    return dateB - dateA;
                                                  })
                                                  .map((c, i) => (
                                                    <div key={i} className="space-y-1">
                                                      <div className="flex justify-between text-[8px] font-black uppercase text-muted-foreground">
                                                        <span>
                                                          {c.authorName} ({c.authorRole})
                                                        </span>
                                                        <span>{safeFormatDate(c.createdAt)}</span>
                                                      </div>
                                                      <p className="text-[10px] text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-2 rounded border border-slate-100 dark:border-slate-700 italic">
                                                        "{c.text}"
                                                      </p>
                                                    </div>
                                                  ))}
                                              </div>
                                            </ScrollArea>
                                          </TooltipContent>
                                        </Tooltip>
                                      ) : (
                                        <span className="text-[8px] font-bold text-muted-foreground/30 uppercase tracking-tighter">
                                          No remarks
                                        </span>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-right pr-6 space-x-2 whitespace-nowrap">
                                    <Button
                                      variant="default"
                                      size="sm"
                                      className="text-[10px] h-8 px-4 font-black uppercase tracking-widest bg-primary shadow-sm"
                                      onClick={() => router.push(`/submissions/${sub.id}`)}
                                    >
                                      VIEW
                                    </Button>
                                    {isAdmin && (
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                        onClick={() => onDeleteClick(sub)}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <div className="py-24 text-center text-muted-foreground flex flex-col items-center gap-3 border-t border-dashed bg-muted/5">
                        <FileText className="h-12 w-12 opacity-10" />
                        <p className="font-bold text-xs uppercase tracking-widest">No matching records</p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-[10px] font-bold"
                          onClick={() => setActiveDetailedTab('all')}
                        >
                          View all categories
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </TabsContent>

          {!isInstitutionalViewer && (
            <TabsContent value="by-unit" className="animate-in fade-in duration-500">
              <UnitSubmissionsView
                allSubmissions={normalizedSubmissions}
                allUnits={allUnits}
                allCampuses={campuses}
                userProfile={userProfile}
                isLoading={isLoadingSubmissions}
                selectedYear={reportSelectedYear}
                hideNewSubmissionButton={hideNewSubmissionButton}
                onNewSubmission={() =>
                  hideNewSubmissionButton
                    ? router.push('/operational-plan?tab=wizard')
                    : setShowNewSubmissionGuidance(true)
                }
              />
            </TabsContent>
          )}

          {isInstitutionalViewer && (
            <TabsContent value="by-campus" className="animate-in fade-in duration-500">
              <CampusSubmissionsView
                allSubmissions={normalizedSubmissions}
                allCampuses={campuses}
                allUnits={allUnits}
                isLoading={isLoadingSubmissions}
                isAdmin={isAdmin}
                onDeleteClick={onDeleteClick}
                selectedYear={reportSelectedYear}
              />
            </TabsContent>
          )}

          <TabsContent value="org-structures" className="animate-in fade-in duration-500">
            <OrgStructureDirectoryView allUnits={allUnits} allCampuses={campuses} selectedYear={reportSelectedYear} />
          </TabsContent>
        </Tabs>

        <FeedbackDialog
          isOpen={isFeedbackDialogOpen}
          onOpenChange={setIsFeedbackDialogOpen}
          feedback={feedbackToShow}
        />

        <AlertDialog open={!!deletingSubmission} onOpenChange={() => setDeletingSubmission(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Permanent Deletion</AlertDialogTitle>
              <AlertDialogDescription>
                You are about to delete <strong>{deletingSubmission?.reportType}</strong>. This action is irreversible.
                Type <strong className="text-destructive">{challengeText}</strong> to proceed.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="py-2">
              <Input
                value={confirmationText}
                onChange={(e) => setConfirmationText(e.target.value)}
                placeholder={`Type"${challengeText}"`}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel className="font-bold text-[10px] uppercase">Abort</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmDelete}
                disabled={isDeleting || confirmationText !== challengeText}
                className="bg-destructive"
              >
                {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Delete Record
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <RiskDecisionReportsDialog
          isOpen={isDecisionSupportOpen}
          onOpenChange={setIsDecisionSupportOpen}
          filteredRisks={allRisks || []}
          selectedYear={Number(reportSelectedYear)}
          unitMap={new Map(allUnits?.map((u) => [u.id, u.name]))}
          campusMap={campusMap}
          allCampuses={campuses || []}
          allUnits={allUnits || []}
          allSubmissions={rawSubmissions || []}
          signatories={signatories || undefined}
          defaultReportId="non-submission-audit"
        />

        <NewSubmissionGuidanceDialog open={showNewSubmissionGuidance} onOpenChange={setShowNewSubmissionGuidance} />
      </div>
    </TooltipProvider>
  );
}
