'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where } from '@/firebase/firestore-wrapper';
import { useMemo, useState } from 'react';
import type { Submission, User as AppUser, Campus } from '@/lib/types';
import { format } from 'date-fns';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCode2,
  LayoutList,
  Loader2,
  Search,
  User,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

const getYearRowColor = (year: number) => {
  const colors: Record<number, string> = {
    2024: 'bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-100/50 dark:hover:bg-blue-950/35',
    2025: 'bg-green-50/50 dark:bg-green-950/20 hover:bg-green-100/50 dark:hover:bg-green-950/35',
    2026: 'bg-amber-50/50 dark:bg-amber-950/20 hover:bg-amber-100/50 dark:hover:bg-amber-950/35',
  };
  return colors[year] || 'bg-slate-50/50 dark:bg-slate-800/50 hover:bg-slate-100/50 dark:hover:bg-slate-700/50';
};

const isDigitalEomsSubmission = (sub: Submission): boolean =>
  sub.source === 'unit-eoms-digital-document' || Boolean(sub.sourcePlanId);

const getDigitalStatusMeta = (sub: Submission) => {
  if (sub.statusId === 'approved') {
    return {
      key: 'approved' as const,
      label: sub.isDraft ? 'Draft Cleared' : 'Approved',
      badgeClass: 'bg-emerald-600 text-white border-transparent',
      icon: CheckCircle2,
    };
  }
  if (sub.statusId === 'rejected') {
    return {
      key: 'rejected' as const,
      label: 'Needs Revision',
      badgeClass: 'bg-rose-600 text-white border-transparent',
      icon: AlertTriangle,
    };
  }
  return {
    key: 'needs_review' as const,
    label: 'Needs Review',
    badgeClass: 'bg-amber-500 text-slate-950 border-transparent',
    icon: Clock,
  };
};

type DigitalStatusFilter = 'all' | 'approved' | 'needs_review' | 'rejected';

export default function ApprovalsPage() {
  const { userProfile, isUserLoading, isAdmin, userRole, isSupervisor } = useUser();
  const firestore = useFirestore();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<'pending' | 'digital'>('pending');
  const [digitalFilter, setDigitalFilter] = useState<DigitalStatusFilter>('all');
  const [digitalSearch, setDigitalSearch] = useState('');

  // REAL-TIME SUBMISSIONS LISTENER
  const submissionsQuery = useMemoFirebase(() => {
    if (!firestore || !userProfile || !isSupervisor) return null;
    const baseRef = collection(firestore, 'submissions');

    const isGlobalViewer =
      isAdmin ||
      userRole?.toLowerCase().includes('president') ||
      userRole?.toLowerCase().includes('quality management') ||
      userRole?.toLowerCase().includes('qms');

    if (isGlobalViewer) {
      return query(baseRef, where('statusId', 'in', ['submitted', 'approved', 'rejected']));
    }

    return query(
      baseRef,
      where('statusId', 'in', ['submitted', 'approved', 'rejected']),
      where('campusId', '==', userProfile.campusId),
    );
  }, [firestore, userProfile, isAdmin, isSupervisor, userRole]);

  const { data: rawSubmissions, isLoading: isLoadingSubmissions } = useCollection<Submission>(submissionsQuery);

  const usersQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers } = useCollection<AppUser>(usersQuery);
  const userMap = useMemo(() => new Map(allUsers?.map((u) => [u.id, u])), [allUsers]);

  const campusesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'campuses') : null), [firestore]);
  const { data: campuses } = useCollection<Campus>(campusesQuery);
  const campusMap = useMemo(() => new Map(campuses?.map((c) => [c.id, c.name])), [campuses]);

  const getSubmissionDate = (sub: Submission): Date => {
    if (sub.submissionDate instanceof Date) return sub.submissionDate;
    const ts = (sub.submissionDate as any)?.toDate?.();
    return ts instanceof Date ? ts : new Date(0);
  };

  const pendingSubmissions = useMemo(() => {
    return (rawSubmissions || [])
      .filter((s) => s.statusId === 'submitted')
      .sort((a, b) => getSubmissionDate(b).getTime() - getSubmissionDate(a).getTime());
  }, [rawSubmissions]);

  const allDigitalSubmissions = useMemo(() => {
    return (rawSubmissions || [])
      .filter((s) => isDigitalEomsSubmission(s))
      .sort((a, b) => getSubmissionDate(b).getTime() - getSubmissionDate(a).getTime());
  }, [rawSubmissions]);

  const digitalStats = useMemo(() => {
    let approved = 0;
    let needsReview = 0;
    let rejected = 0;
    for (const sub of allDigitalSubmissions) {
      const status = getDigitalStatusMeta(sub).key;
      if (status === 'approved') approved++;
      else if (status === 'rejected') rejected++;
      else needsReview++;
    }
    return {
      total: allDigitalSubmissions.length,
      approved,
      needsReview,
      rejected,
    };
  }, [allDigitalSubmissions]);

  const filteredDigitalSubmissions = useMemo(() => {
    const q = digitalSearch.trim().toLowerCase();
    return allDigitalSubmissions.filter((sub) => {
      const statusKey = getDigitalStatusMeta(sub).key;
      if (digitalFilter !== 'all' && statusKey !== digitalFilter) return false;
      if (!q) return true;
      const campusName = (campusMap.get(sub.campusId) || '').toLowerCase();
      const submitter = userMap.get(sub.userId);
      const submitterName = submitter ? `${submitter.firstName} ${submitter.lastName}`.toLowerCase() : '';
      return (
        (sub.unitName || '').toLowerCase().includes(q) ||
        (sub.reportType || '').toLowerCase().includes(q) ||
        campusName.includes(q) ||
        submitterName.includes(q)
      );
    });
  }, [allDigitalSubmissions, digitalFilter, digitalSearch, campusMap, userMap]);

  if (isUserLoading || isLoadingSubmissions) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 opacity-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-[10px] font-black uppercase tracking-widest">Synchronizing Approval Queue...</p>
      </div>
    );
  }

  if (!isSupervisor) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-black uppercase text-slate-900 dark:text-slate-100">Access Denied</h2>
        <p className="text-muted-foreground text-sm mt-2">You do not have administrative oversight permissions.</p>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md pt-2 pb-4 -mx-4 px-4 lg:-mx-8 lg:px-8 border-b">
          <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
            Institutional Approvals
          </h2>
          <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest">
            Review pending submissions and monitor Digital EOMS unit approval status.
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'pending' | 'digital')} className="space-y-4">
          <TabsList className="h-auto flex-wrap gap-1 bg-muted p-1 rounded-lg">
            <TabsTrigger value="pending" className="text-xs font-black uppercase tracking-wider gap-2 px-4 h-9">
              <ClipboardCheck className="h-4 w-4" />
              Pending Queue
              <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">
                {pendingSubmissions.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="digital" className="text-xs font-black uppercase tracking-wider gap-2 px-4 h-9">
              <FileCode2 className="h-4 w-4" />
              Digital EOMS Submissions
              <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">
                {digitalStats.total}
              </Badge>
              {digitalStats.needsReview > 0 && (
                <Badge className="bg-amber-500 text-slate-950 border-transparent font-mono text-[10px] px-1.5 py-0">
                  {digitalStats.needsReview} review
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: EXISTING PENDING APPROVAL QUEUE */}
          <TabsContent value="pending" className="mt-0">
            <Card className="shadow-lg border-primary/10 overflow-hidden">
              <CardHeader className="bg-muted/10 border-b py-6">
                <CardTitle className="text-lg">Approval Queue</CardTitle>
                <CardDescription className="text-xs">
                  Review {pendingSubmissions.length} active applications. Only <strong>Approved</strong> documents
                  achieve quality maturity index status.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow>
                      <TableHead className="text-[10px] font-black uppercase pl-6">Document Type</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Submitter &amp; Origin</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Submitted At</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Cycle Info</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase pr-6">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingSubmissions.map((submission) => {
                      const submitter = userMap.get(submission.userId);
                      const subDate = getSubmissionDate(submission);
                      const isDigital = isDigitalEomsSubmission(submission);

                      return (
                        <TableRow
                          key={submission.id}
                          className={cn('transition-colors group', getYearRowColor(submission.year))}
                        >
                          <TableCell className="pl-6 py-5">
                            <div className="flex flex-col gap-1">
                              <span className="font-black text-sm text-slate-900 dark:text-slate-100 uppercase group-hover:text-primary transition-colors">
                                {submission.reportType}
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {submission.isDraft && (
                                  <Badge className="bg-blue-600 text-white border-none h-4 px-1 text-[8px] font-black uppercase w-fit">
                                    DRAFT
                                  </Badge>
                                )}
                                {isDigital && (
                                  <Badge className="bg-indigo-600 text-white border-none h-4 px-1.5 text-[8px] font-black uppercase w-fit">
                                    DIGITAL EOMS
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2">
                                <User className="h-3.5 w-3.5 text-muted-foreground" />
                                <span className="font-bold text-xs">
                                  {submitter ? `${submitter.firstName} ${submitter.lastName}` : '...'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[9px] font-black text-primary/70 uppercase tracking-tighter">
                                <Building2 className="h-2.5 w-2.5" />
                                {submission.unitName} &bull; {campusMap.get(submission.campusId)}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            {subDate.getTime() > 0 ? format(subDate, 'PPp') : '—'}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge
                                variant="outline"
                                className="h-4 text-[8px] font-black uppercase w-fit bg-background text-foreground"
                              >
                                {submission.year}
                              </Badge>
                              <span className="text-[10px] font-bold capitalize text-muted-foreground">
                                {submission.cycleId} Cycle
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            <Button
                              variant={submission.isDraft ? 'secondary' : 'default'}
                              size="sm"
                              onClick={() => router.push(`/submissions/${submission.id}`)}
                              className="h-8 text-[10px] font-black uppercase tracking-widest shadow-md"
                            >
                              {submission.isDraft ? (
                                <LayoutList className="mr-1.5 h-3 w-3" />
                              ) : (
                                <ClipboardCheck className="mr-1.5 h-3 w-3" />
                              )}
                              {submission.isDraft ? 'Audit Draft' : 'Evaluate'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {pendingSubmissions.length === 0 && (
                  <div className="text-center py-20 text-muted-foreground flex flex-col items-center justify-center gap-3 opacity-60">
                    <CheckCircle2 className="h-10 w-10 text-emerald-600" />
                    <p className="text-xs font-black uppercase tracking-[0.2em]">Zero Pending Verifications</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: DIGITAL EOMS SUBMISSIONS & APPROVAL STATUS */}
          <TabsContent value="digital" className="mt-0 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setDigitalFilter('all')}
                className={cn(
                  'rounded-xl border p-4 text-left transition-colors bg-card',
                  digitalFilter === 'all' ? 'border-primary ring-1 ring-primary/30' : 'border-border',
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Digital</p>
                <p className="font-display text-2xl font-bold tabular-nums text-foreground mt-0.5">
                  {digitalStats.total}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDigitalFilter('approved')}
                className={cn(
                  'rounded-xl border p-4 text-left transition-colors bg-card',
                  digitalFilter === 'approved' ? 'border-emerald-600 ring-1 ring-emerald-500/30' : 'border-border',
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Approved
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-foreground mt-0.5">
                  {digitalStats.approved}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDigitalFilter('needs_review')}
                className={cn(
                  'rounded-xl border p-4 text-left transition-colors bg-card',
                  digitalFilter === 'needs_review' ? 'border-amber-500 ring-1 ring-amber-500/30' : 'border-border',
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Needs Review
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-foreground mt-0.5">
                  {digitalStats.needsReview}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDigitalFilter('rejected')}
                className={cn(
                  'rounded-xl border p-4 text-left transition-colors bg-card',
                  digitalFilter === 'rejected' ? 'border-rose-600 ring-1 ring-rose-500/30' : 'border-border',
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Needs Revision
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-foreground mt-0.5">
                  {digitalStats.rejected}
                </p>
              </button>
            </div>

            <Card className="shadow-lg border-primary/10 overflow-hidden">
              <CardHeader className="bg-muted/10 border-b py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileCode2 className="h-5 w-5 text-primary" />
                    Digital EOMS Unit Submissions
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Tracks every unit that submitted through the Unit EOMS Digital Document workflow and its review
                    status.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={digitalSearch}
                    onChange={(e) => setDigitalSearch(e.target.value)}
                    placeholder="Search unit, campus, report..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow>
                      <TableHead className="text-[10px] font-black uppercase pl-6">Unit &amp; Campus</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Document Type</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Submitted By</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Cycle</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Status</TableHead>
                      <TableHead className="text-right text-[10px] font-black uppercase pr-6">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDigitalSubmissions.map((sub) => {
                      const submitter = userMap.get(sub.userId);
                      const subDate = getSubmissionDate(sub);
                      const statusMeta = getDigitalStatusMeta(sub);
                      const StatusIcon = statusMeta.icon;

                      return (
                        <TableRow key={sub.id} className="hover:bg-muted/30 transition-colors">
                          <TableCell className="pl-6 py-4">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-bold text-xs text-foreground flex items-center gap-1.5">
                                <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                                {sub.unitName || 'Unnamed Unit'}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {campusMap.get(sub.campusId) || sub.campusId}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="font-semibold text-xs text-foreground">{sub.reportType}</span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-xs font-medium text-foreground">
                                {submitter ? `${submitter.firstName} ${submitter.lastName}` : '...'}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {subDate.getTime() > 0 ? format(subDate, 'PPp') : '—'}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-0.5">
                              <Badge
                                variant="outline"
                                className="h-4 text-[9px] font-bold uppercase w-fit bg-background text-foreground"
                              >
                                {sub.year}
                              </Badge>
                              <span className="text-[10px] capitalize text-muted-foreground">{sub.cycleId} Cycle</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn('text-[10px] font-bold uppercase gap-1', statusMeta.badgeClass)}>
                              <StatusIcon className="h-3 w-3" />
                              {statusMeta.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            <Button
                              variant={statusMeta.key === 'needs_review' ? 'default' : 'outline'}
                              size="sm"
                              onClick={() => router.push(`/submissions/${sub.id}`)}
                              className="h-8 text-[10px] font-black uppercase tracking-widest"
                            >
                              {statusMeta.key === 'needs_review' ? 'Review' : 'View'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {filteredDigitalSubmissions.length === 0 && (
                  <div className="text-center py-16 text-muted-foreground flex flex-col items-center justify-center gap-2">
                    <FileCode2 className="h-8 w-8 opacity-40" />
                    <p className="text-xs font-bold uppercase tracking-wider">No matching Digital EOMS submissions</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </TooltipProvider>
  );
}
