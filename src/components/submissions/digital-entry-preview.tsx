'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useCollection, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, query, where } from '@/firebase/firestore-wrapper';
import type {
  InterestedPartyItem,
  OperationalPlanDocument,
  OperationalPlanItem,
  Submission,
  SwotAnalysisItem,
} from '@/lib/types';
import { normalizeReportType } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ExternalLink, Loader2, ShieldCheck, Users } from 'lucide-react';

interface DigitalEntryPreviewProps {
  submission: Submission;
}

export function DigitalEntryPreview({ submission }: DigitalEntryPreviewProps) {
  const firestore = useFirestore();
  const normalizedType = normalizeReportType(submission.reportType || '');
  const planId = submission.sourcePlanId || '';

  const planDocRef = useMemoFirebase(
    () => (firestore && planId ? doc(firestore, 'operationalPlans', planId) : null),
    [firestore, planId],
  );
  const { data: planDoc, isLoading: isLoadingPlan } = useDoc<OperationalPlanDocument>(planDocRef);

  const isNep = normalizedType === 'Needs and Expectation of Interested Parties';
  const isSwot = normalizedType === 'SWOT Analysis';
  const isOpOrQom = normalizedType === 'Operational Plan' || normalizedType === 'Quality Objectives Monitoring';
  const isRiskReport =
    normalizedType === 'Risk and Opportunity Registry' || normalizedType === 'Risk and Opportunity Action Plan';

  const nepQuery = useMemoFirebase(
    () =>
      firestore && planId && isNep
        ? query(collection(firestore, 'interestedPartyItems'), where('planId', '==', planId))
        : null,
    [firestore, planId, isNep],
  );
  const { data: nepItems, isLoading: isLoadingNep } = useCollection<InterestedPartyItem>(nepQuery);

  const swotQuery = useMemoFirebase(
    () =>
      firestore && planId && isSwot ? query(collection(firestore, 'swotItems'), where('planId', '==', planId)) : null,
    [firestore, planId, isSwot],
  );
  const { data: swotItems, isLoading: isLoadingSwot } = useCollection<SwotAnalysisItem>(swotQuery);

  const opItemsQuery = useMemoFirebase(
    () =>
      firestore && planId && isOpOrQom
        ? query(collection(firestore, 'operationalPlanItems'), where('planId', '==', planId))
        : null,
    [firestore, planId, isOpOrQom],
  );
  const { data: opItems, isLoading: isLoadingOpItems } = useCollection<OperationalPlanItem>(opItemsQuery);

  const sortedOpItems = useMemo(() => {
    if (!opItems) return [];
    return [...opItems].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [opItems]);

  const workspaceHref = `/operational-plan?unitId=${encodeURIComponent(submission.unitId)}&year=${encodeURIComponent(
    String(submission.year),
  )}`;

  const isLoading = isLoadingPlan || isLoadingNep || isLoadingSwot || isLoadingOpItems;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
              Digital Database Entry Preview
            </span>
            {planDoc?.status && (
              <Badge variant="outline" className="text-[9px] font-bold uppercase">
                Plan Status: {planDoc.status}
              </Badge>
            )}
            {isNep && planDoc?.nedStatus && (
              <Badge variant="secondary" className="text-[9px] font-bold uppercase">
                {planDoc.nedStatus}
              </Badge>
            )}
            {isSwot && planDoc?.swotStatus && (
              <Badge variant="secondary" className="text-[9px] font-bold uppercase">
                {planDoc.swotStatus}
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Submitted directly from the Unit EOMS Digital Document workspace
            {planDoc?.preparedByName ? ` by ${planDoc.preparedByName}` : ''}.
          </p>
        </div>
        <Button asChild size="sm" variant="outline" className="h-8 text-[10px] font-black uppercase tracking-wider">
          <Link href={workspaceHref}>
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open in Digital Workspace
          </Link>
        </Button>
      </div>

      {!planId ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground space-y-2">
          <p className="font-semibold text-foreground">No linked digital plan ID found on this submission.</p>
          <p>Use &ldquo;Open in Digital Workspace&rdquo; above to inspect this unit&apos;s encoded records.</p>
        </div>
      ) : isLoading ? (
        <div className="rounded-lg border p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading encoded digital entries...
        </div>
      ) : isNep ? (
        nepItems && nepItems.length > 0 ? (
          <div className="rounded-xl border overflow-hidden">
            <div className="px-4 py-2.5 bg-muted/40 border-b flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-primary" /> Interested Parties ({nepItems.length})
              </span>
              <span>Form QAO-01-003</span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] font-black uppercase w-[24%]">Interested Party</TableHead>
                  <TableHead className="text-[10px] font-black uppercase w-[38%]">Needs</TableHead>
                  <TableHead className="text-[10px] font-black uppercase w-[38%]">Expectations</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {nepItems.map((item) => {
                  const pairs = item.pairs && item.pairs.length > 0 ? item.pairs : null;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs font-bold align-top">{item.partyName || '—'}</TableCell>
                      <TableCell className="text-xs align-top whitespace-pre-wrap">
                        {pairs
                          ? pairs.map((p, idx) => (
                              <div key={idx} className={idx > 0 ? 'mt-2 pt-2 border-t border-dashed' : ''}>
                                {p.need || '—'}
                              </div>
                            ))
                          : item.needs || '—'}
                      </TableCell>
                      <TableCell className="text-xs align-top whitespace-pre-wrap">
                        {pairs
                          ? pairs.map((p, idx) => (
                              <div key={idx} className={idx > 0 ? 'mt-2 pt-2 border-t border-dashed' : ''}>
                                {p.expectation || '—'}
                              </div>
                            ))
                          : item.expectations || '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
            No Interested Parties entries were found for this digital plan
            {planDoc?.nedStatus === 'retained' ? ' (marked as Retained from previous cycle).' : '.'}
          </div>
        )
      ) : isSwot ? (
        swotItems && swotItems.length > 0 ? (
          <div className="space-y-3">
            {swotItems.map((item) => (
              <div key={item.id} className="rounded-xl border overflow-hidden">
                <div className="px-4 py-2 bg-muted/40 border-b flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-tight">
                    {item.focusArea || 'Institutional Focus Area'}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground">QAO-01-001</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x text-xs">
                  <div className="p-4 space-y-1">
                    <p className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400">Strengths</p>
                    <p className="whitespace-pre-wrap leading-relaxed">{item.strengths || '—'}</p>
                  </div>
                  <div className="p-4 space-y-1">
                    <p className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400">Weaknesses</p>
                    <p className="whitespace-pre-wrap leading-relaxed">{item.weaknesses || '—'}</p>
                  </div>
                  <div className="p-4 space-y-1 border-t">
                    <p className="text-[10px] font-black uppercase text-sky-700 dark:text-sky-400">Opportunities</p>
                    <p className="whitespace-pre-wrap leading-relaxed">{item.opportunities || '—'}</p>
                  </div>
                  <div className="p-4 space-y-1 border-t">
                    <p className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-400">Threats</p>
                    <p className="whitespace-pre-wrap leading-relaxed">{item.threats || '—'}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
            No SWOT Analysis entries were found for this digital plan
            {planDoc?.swotStatus === 'retained' ? ' (marked as Retained from previous cycle).' : '.'}
          </div>
        )
      ) : isOpOrQom ? (
        sortedOpItems.length > 0 ? (
          <div className="rounded-xl border overflow-hidden">
            <div className="px-4 py-2.5 bg-muted/40 border-b flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              <span>
                {normalizedType} Entries ({sortedOpItems.length})
              </span>
              {planDoc?.opControlNumber && <span className="font-mono">{planDoc.opControlNumber}</span>}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] font-black uppercase w-[24%]">Objective</TableHead>
                  <TableHead className="text-[10px] font-black uppercase w-[26%]">Activities / Tasks</TableHead>
                  <TableHead className="text-[10px] font-black uppercase w-[22%]">Success Indicator</TableHead>
                  <TableHead className="text-[10px] font-black uppercase w-[14%]">Timeline</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right w-[14%]">Budget</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedOpItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-semibold align-top whitespace-pre-wrap">
                      {item.objective || '—'}
                    </TableCell>
                    <TableCell className="text-xs align-top whitespace-pre-wrap">{item.tasks || '—'}</TableCell>
                    <TableCell className="text-xs align-top whitespace-pre-wrap">
                      {item.successIndicator || '—'}
                    </TableCell>
                    <TableCell className="text-[11px] align-top whitespace-nowrap">
                      {item.timelineStart || item.timelineEnd
                        ? `${item.timelineStart || '?'} – ${item.timelineEnd || '?'}`
                        : '—'}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right align-top">
                      {typeof item.budget === 'number'
                        ? `₱${item.budget.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
            No {normalizedType} line items were found for this digital plan.
          </div>
        )
      ) : isRiskReport ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
          Risk &amp; Opportunity entries are displayed in the <strong>Digital Register Synchronization Preview</strong>{' '}
          card below.
        </div>
      ) : (
        <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
          Use &ldquo;Open in Digital Workspace&rdquo; above to view the complete encoded digital record.
        </div>
      )}
    </div>
  );
}
