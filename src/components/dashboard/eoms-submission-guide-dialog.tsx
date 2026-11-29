'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { resolveCurrentSubmissionCycle } from '@/lib/eoms-cycle-data';
import type { Cycle } from '@/lib/types';
import { ArrowRight, BarChart3, X } from 'lucide-react';

interface EomsSubmissionGuideDialogProps {
  isOpen: boolean;
  onClose: () => void;
  cycles?: Cycle[] | null;
  unitName?: string;
  onNavigate: (href: string) => void;
}

const WIZARD_STEPS = [
  {
    step: 'Step 1',
    code: 'Form QAO-01-001',
    title: 'SWOT Analysis (Context of the Organization)',
    description:
      'Answer the Status Inquiry ("Yes, We Have Updates to Encode" or "No Changes" when a baseline exists), then add focus areas for Strengths, Weaknesses, Opportunities, and Threats.',
  },
  {
    step: 'Step 2',
    code: 'Form QAO-01-003',
    title: 'Needs & Expectations of Interested Parties',
    description:
      'Complete the Status Inquiry and record each stakeholder group with its needs and expectations for the selected Academic Year and cycle.',
  },
  {
    step: 'Step 3',
    code: 'Form QAO-01-025',
    title: 'Operational Plan',
    description:
      'Encode or update unit programs, activities, performance indicators, targets, timelines, and required resources.',
  },
  {
    step: 'Step 4',
    code: 'RSU-QAO-QOM-001',
    title: 'Monthly Setting & Objectives Monitoring',
    description:
      'Define monthly targets across the 12-month matrix so ongoing monitoring stays synchronized with the unit grid.',
  },
  {
    step: 'Step 5',
    code: 'Form QAO-00-027',
    title: 'Risk & Opportunity Registry and Action Plan',
    description:
      'Log unit risks and opportunities with likelihood and impact ratings; Medium or High ratings automatically require an Action Plan (ROAP).',
  },
  {
    step: 'Step 6',
    code: '6-in-1 Print Hub',
    title: 'Review Official Forms & Submit Package',
    description:
      'Review all six synchronized ISO forms, print copies for signing or filing if needed, and select "Submit Entire EOMS Package to VP".',
  },
] as const;

const QOM_STEPS = [
  {
    step: '1',
    code: 'Default Tab',
    title: 'Open Quality Objectives Monitoring',
    description:
      'Open Unit EOMS Digital Document from the navigation menu and stay on Quality Objectives Monitoring. Verify Form Metadata and link VP Strategic Goals where applicable.',
  },
  {
    step: '2',
    code: '12-Mo. Matrix',
    title: 'Review Monthly Targets',
    description:
      'Inspect each quality objective alongside its monthly schedule and target values across the Academic Year.',
  },
  {
    step: '3',
    code: 'Month Cell',
    title: 'Record Monthly Accomplishments',
    description:
      'Click any month cell to log attainment percentage, status (Pending, Ongoing, Achieved, or Delayed), actual output, Means of Verification, remarks, and GAD/SDD notes.',
  },
  {
    step: '4',
    code: 'Baseline & Submit',
    title: 'Print, Lock Baseline, and Submit to VP',
    description:
      'Use Print Quality Objectives Monitoring or Print Form QAO-01-025 for hardcopy records, select Approve & Lock Baseline when targets are final, and submit updates to the VP.',
  },
] as const;

export function EomsSubmissionGuideDialog({
  isOpen,
  onClose,
  cycles,
  unitName,
  onNavigate,
}: EomsSubmissionGuideDialogProps) {
  const [view, setView] = useState<'question' | 'guide'>('question');

  useEffect(() => {
    if (isOpen) {
      setView('question');
    }
  }, [isOpen]);

  const cycleInfo = useMemo(() => resolveCurrentSubmissionCycle(cycles), [cycles]);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      onClose();
    }
  };

  const handleNavigateAndClose = (href: string) => {
    onClose();
    onNavigate(href);
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="fixed inset-0 left-0 top-0 translate-x-0 translate-y-0 slide-in-from-left-0 slide-in-from-top-0 slide-out-to-left-0 slide-out-to-top-0 z-50 flex flex-col w-screen max-w-none h-dvh max-h-dvh rounded-none sm:rounded-none border-0 p-0 gap-0 bg-background text-foreground overflow-hidden">
        {view === 'question' ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-10 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-xl border border-border bg-card text-card-foreground shadow-sm p-8 sm:p-10 space-y-6">
              <AlertDialogHeader className="space-y-3 text-left">
                {unitName && (
                  <p className="font-mono text-xs font-medium text-muted-foreground tabular-nums">{unitName}</p>
                )}

                <AlertDialogTitle className="font-display text-2xl font-bold tracking-tight text-foreground leading-snug">
                  Are you submitting the EOMS Documents for <span className="text-primary">{cycleInfo.cycleLabel}</span>{' '}
                  (Deadline: <span className="text-primary">{cycleInfo.deadlineText}</span>)?
                </AlertDialogTitle>

                <AlertDialogDescription className="text-sm text-muted-foreground max-w-[60ch] leading-relaxed">
                  {cycleInfo.statusText} Select Yes to view the Unit EOMS Digital Document guide, or No to go straight
                  to your workspace.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-y border-border py-4">
                <div>
                  <dt className="font-mono text-xs text-muted-foreground">Evaluation Cycle</dt>
                  <dd className="mt-1 text-base font-semibold text-foreground">{cycleInfo.cycleLabel}</dd>
                </div>
                <div>
                  <dt className="font-mono text-xs text-muted-foreground">Submission Deadline</dt>
                  <dd className="mt-1 font-data text-base font-semibold text-foreground tabular-nums">
                    {cycleInfo.deadlineText}
                  </dd>
                </div>
              </dl>

              <AlertDialogFooter className="flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-1">
                <Button type="button" variant="outline" size="lg" onClick={onClose}>
                  No, Continue to Dashboard
                </Button>
                <Button type="button" size="lg" onClick={() => setView('guide')} className="gap-2">
                  Yes, View Submission Guide
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </AlertDialogFooter>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col h-full overflow-hidden">
            {/* Sticky Header */}
            <header className="shrink-0 border-b border-border bg-card px-5 sm:px-8 py-4 flex items-start sm:items-center justify-between gap-4">
              <AlertDialogHeader className="text-left space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <AlertDialogTitle className="font-display text-lg sm:text-xl font-bold text-foreground">
                    Unit EOMS Digital Document Guide
                  </AlertDialogTitle>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {cycleInfo.cycleLabel} · Deadline: {cycleInfo.deadlineText}
                  </span>
                </div>
                <AlertDialogDescription className="text-sm text-muted-foreground max-w-[70ch]">
                  New digital submission workflow replacing separate file uploads.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Close submission guide"
                className="h-11 w-11 shrink-0"
              >
                <X className="h-5 w-5" />
              </Button>
            </header>

            {/* Editorial Reading Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-8">
              <div className="mx-auto max-w-4xl space-y-10">
                <p className="text-sm sm:text-base text-foreground/90 max-w-[68ch] leading-relaxed">
                  EOMS unit documents are now encoded, synchronized, printed, and submitted directly inside{' '}
                  <strong className="font-semibold text-foreground">Unit EOMS Digital Document</strong>. Complete your
                  baseline package first in the{' '}
                  <strong className="font-semibold text-foreground">Guided Compliance Wizard (All-in-One)</strong>, then
                  track monthly targets under{' '}
                  <strong className="font-semibold text-foreground">Quality Objectives Monitoring</strong>.
                </p>

                {/* Section 1 (First): Guided Compliance Wizard (All-in-One) */}
                <section className="border-t border-border pt-8 space-y-6">
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold text-foreground">
                      1. Guided Compliance Wizard (All-in-One)
                    </h3>
                    <p className="text-sm text-muted-foreground max-w-[68ch]">
                      Open <strong className="font-medium text-foreground">Unit EOMS Digital Document</strong> in the
                      sidebar and select the{' '}
                      <strong className="font-medium text-foreground">Guided Compliance Wizard (All-in-One)</strong>{' '}
                      tab.
                    </p>
                  </div>

                  <figure className="space-y-2.5">
                    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
                      <Image
                        src="/guided-compliance-wizard-preview.jpg"
                        alt="Guided Compliance Wizard (All-in-One) screen showing the Academic Year and Cycle selector, 6-step bar, and Step 1 SWOT Analysis Status Inquiry"
                        width={1024}
                        height={607}
                        className="w-full h-auto block"
                        priority
                      />
                    </div>
                    <figcaption className="text-xs text-muted-foreground max-w-[68ch] leading-relaxed">
                      Confirm your Academic Year and Cycle (<code className="font-mono">1st Cycle</code> or{' '}
                      <code className="font-mono">Final Cycle</code>) in the top-right header, then complete Steps 1
                      through 6 in sequence.
                    </figcaption>
                  </figure>

                  <ol className="divide-y divide-border border-y border-border">
                    {WIZARD_STEPS.map((item) => (
                      <li key={item.step} className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2 sm:gap-6 py-4">
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-primary">{item.step}</p>
                          <p className="font-mono text-xs text-muted-foreground">{item.code}</p>
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-sm font-semibold text-foreground">{item.title}</h4>
                          <p className="text-sm text-muted-foreground max-w-[65ch] leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>

                {/* Section 2 (Second): Quality Objectives Monitoring */}
                <section className="border-t border-border pt-8 space-y-6">
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold text-foreground">2. Quality Objectives Monitoring</h3>
                    <p className="text-sm text-muted-foreground max-w-[68ch]">
                      Use the default{' '}
                      <strong className="font-medium text-foreground">Quality Objectives Monitoring</strong> tab inside{' '}
                      <strong className="font-medium text-foreground">Unit EOMS Digital Document</strong> for ongoing
                      unit target tracking and submissions.
                    </p>
                  </div>

                  <ol className="divide-y divide-border border-y border-border">
                    {QOM_STEPS.map((item) => (
                      <li key={item.step} className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2 sm:gap-6 py-4">
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-primary">Step {item.step}</p>
                          <p className="font-mono text-xs text-muted-foreground">{item.code}</p>
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-sm font-semibold text-foreground">{item.title}</h4>
                          <p className="text-sm text-muted-foreground max-w-[65ch] leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>
            </div>

            {/* Sticky Bottom Footer */}
            <AlertDialogFooter className="shrink-0 border-t border-border bg-card px-5 sm:px-8 py-3.5 flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
              <Button type="button" variant="outline" onClick={onClose}>
                Close Guide
              </Button>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleNavigateAndClose('/operational-plan?tab=grid')}
                  className="gap-2"
                >
                  <BarChart3 className="h-4 w-4" />
                  Go to Quality Objectives Monitoring
                </Button>
                <Button
                  type="button"
                  onClick={() => handleNavigateAndClose('/operational-plan?tab=wizard')}
                  className="gap-2"
                >
                  Open Guided Compliance Wizard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </AlertDialogFooter>
          </div>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
