'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { resolveCurrentSubmissionCycle } from '@/lib/eoms-cycle-data';
import type { Cycle } from '@/lib/types';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  Layers,
  ListChecks,
  Printer,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';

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
    title: 'Context of the Organization — SWOT Analysis',
    icon: Layers,
    description:
      'Answer the Status Inquiry ("Yes, We Have Updates to Encode" or "No Changes (Retain Existing Baseline)" when an existing baseline is recorded), then click + Add Focus Area to encode Strengths, Weaknesses, Opportunities, and Threats.',
  },
  {
    step: 'Step 2',
    code: 'Form QAO-01-003',
    title: 'Needs & Expectations of Interested Parties (NED)',
    icon: Users,
    description:
      'Complete the Status Inquiry and add Stakeholder / Interested Party pairs with their corresponding Needs and Expectations for the selected Academic Year and cycle.',
  },
  {
    step: 'Step 3',
    code: 'Form QAO-01-025',
    title: 'Operational Plan',
    icon: FileSpreadsheet,
    description:
      'Encode or review your unit programs, activities, performance indicators, targets, timelines, and resource requirements linked to your SWOT and Interested Parties.',
  },
  {
    step: 'Step 4',
    code: '12-Mo. Matrix · RSU-QAO-QOM-001',
    title: 'Monthly Setting & Objectives Monitoring',
    icon: BarChart3,
    description:
      'Set monthly targets and baselines across the 12-month monitoring matrix so your Quality Objectives Monitoring grid stays aligned throughout the cycle.',
  },
  {
    step: 'Step 5',
    code: 'Form QAO-00-027',
    title: 'Risk & Opportunity Registry & Action Plan (ROAP)',
    icon: ShieldAlert,
    description:
      'Encode identified Risks and Opportunities and assign likelihood/impact ratings. Entries rated Medium or High automatically require a corresponding Action Plan (ROAP).',
  },
  {
    step: 'Step 6',
    code: '6-in-1 Print Hub',
    title: 'Official Forms Review & Package Submission',
    icon: Send,
    description:
      'Inspect all 6 synchronized forms in one hub, print or save copies as needed, and click "Submit Entire EOMS Package to VP" once everything is verified.',
  },
] as const;

const QOM_STEPS = [
  {
    title: '1. Open the Quality Objectives Monitoring Tab',
    description:
      'Go to Unit EOMS Digital Document in the left sidebar and stay on the default "Quality Objectives Monitoring" tab. Configure Form Metadata and link VP Strategic Goals where applicable.',
  },
  {
    title: '2. Track the 12-Month Matrix',
    description:
      'Review each quality objective alongside its monthly target schedule across all 12 months of the Academic Year.',
  },
  {
    title: '3. Click Any Month Cell to Log Monthly Accomplishments',
    description:
      'Select a month cell to open the Monthly Accomplishments modal. Record attainment percentage, status (Pending, Ongoing, Achieved, or Delayed), actual output, Means of Verification (MOV), remarks, and GAD/SDD details.',
  },
  {
    title: '4. Print, Lock Baseline, and Submit to VP',
    description:
      'Use "Print Quality Objectives Monitoring" or "Print Form QAO-01-025" for official documentation, click "Approve & Lock Baseline" when targets are final, and use "Submit to VP" when submitting unit monitoring updates.',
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
      <AlertDialogContent className="fixed inset-0 left-0 top-0 translate-x-0 translate-y-0 z-50 flex flex-col w-screen max-w-none h-dvh max-h-dvh rounded-none sm:rounded-none border-0 p-0 gap-0 bg-slate-50 dark:bg-slate-950 overflow-hidden">
        {view === 'question' ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 sm:p-10 overflow-y-auto">
            <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-6 sm:p-10 space-y-6">
              <AlertDialogHeader className="space-y-4 text-center sm:text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20">
                  <CalendarClock className="h-7 w-7" />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Badge variant="outline" className="text-xs font-semibold px-3 py-1">
                    EOMS Submission Check
                  </Badge>
                  {unitName && (
                    <Badge variant="secondary" className="text-xs font-semibold px-3 py-1">
                      {unitName}
                    </Badge>
                  )}
                </div>

                <AlertDialogTitle className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-snug">
                  Are you submitting the EOMS Documents for{' '}
                  <span className="text-primary underline decoration-primary/30 underline-offset-4">
                    {cycleInfo.cycleLabel}
                  </span>{' '}
                  (Deadline: <span className="text-primary">{cycleInfo.deadlineText}</span>)?
                </AlertDialogTitle>

                <AlertDialogDescription className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
                  {cycleInfo.statusText} Choose <strong>Yes</strong> to review the new digital EOMS submission guide for
                  your unit, or <strong>No</strong> to go directly to your dashboard.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Current Evaluation Cycle
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">{cycleInfo.cycleLabel}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Submission Deadline
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                    {cycleInfo.deadlineText}
                  </p>
                </div>
              </div>

              <AlertDialogFooter className="flex-col-reverse sm:flex-row sm:justify-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={onClose}
                  className="min-w-[140px] border-slate-300 dark:border-slate-700 font-semibold"
                >
                  No, Not Now
                </Button>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setView('guide')}
                  className="min-w-[220px] font-semibold gap-2"
                >
                  Yes, Show Submission Guide
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </AlertDialogFooter>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col h-full overflow-hidden">
            {/* Sticky Top Header */}
            <header className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 flex items-center justify-between gap-4">
              <AlertDialogHeader className="text-left space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/15">
                    <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                    New Digital Submission Method
                  </Badge>
                  <Badge variant="outline">
                    {cycleInfo.cycleLabel} · Deadline: {cycleInfo.deadlineText}
                  </Badge>
                </div>
                <AlertDialogTitle className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                  Unit EOMS Digital Document — Submission & Monitoring Guide
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Review how to prepare and submit your unit&apos;s EOMS package using the Guided Compliance Wizard and
                  track monthly targets in Quality Objectives Monitoring.
                </AlertDialogDescription>
              </AlertDialogHeader>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="Close submission guide"
                className="shrink-0"
              >
                <X className="h-5 w-5" />
              </Button>
            </header>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
              <div className="mx-auto max-w-6xl space-y-8">
                {/* New Method Announcement Banner */}
                <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-5 flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                    <FileCheck2 className="h-6 w-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-amber-950 dark:text-amber-200">
                      There Is a New Digital Method to Submit Your EOMS Documents
                    </h3>
                    <p className="text-sm text-amber-900/90 dark:text-amber-100/80 leading-relaxed">
                      Instead of preparing disconnected files separately, all core unit ISO 21001:2018 forms are now
                      encoded, synchronized, printed, and submitted directly inside{' '}
                      <strong>Unit EOMS Digital Document</strong>. Start with the{' '}
                      <strong>Guided Compliance Wizard (All-in-One)</strong> to complete your baseline package, then
                      update and monitor monthly targets under <strong>Quality Objectives Monitoring</strong>.
                    </p>
                  </div>
                </div>

                {/* SECTION 1 (FIRST): Guided Compliance Wizard (All-in-One) */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                  <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-white font-bold text-sm">
                        1
                      </span>
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                          Guided Compliance Wizard (All-in-One)
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Found inside <strong>Unit EOMS Digital Document</strong> &rarr;{' '}
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            Guided Compliance Wizard (All-in-One)
                          </span>{' '}
                          tab
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleNavigateAndClose('/operational-plan?tab=wizard')}
                      className="gap-1.5 font-semibold"
                    >
                      Open Guided Compliance Wizard
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="p-6 space-y-6">
                    {/* Uploaded Screenshot Preview */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 sm:p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <ClipboardCheck className="h-4 w-4 text-amber-600" />
                          Wizard Screen Preview (Select AY &amp; Cycle, then follow Steps 1 to 6 in order)
                        </span>
                        <span>Steps 1 &amp; 2 include Status Inquiry + Mandatory Entry checks</span>
                      </div>
                      <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white">
                        <img
                          src="/guided-compliance-wizard-preview.jpg"
                          alt="Guided Compliance Wizard (All-in-One) interface inside Unit EOMS Digital Document showing the 6-step navigation bar, Academic Year and Cycle selector, and Step 1 SWOT Analysis Status Inquiry"
                          className="w-full h-auto object-contain max-h-[420px] mx-auto"
                        />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Before encoding, check the top-right <strong>Academic Year (AY)</strong> and{' '}
                        <strong>Cycle</strong> selector (<code>1st Cycle</code> or <code>Final Cycle</code>) shown in
                        the wizard header above, then work through Steps 1 to 6.
                      </p>
                    </div>

                    {/* 6-Step Guide Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {WIZARD_STEPS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.step}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                <Icon className="h-3.5 w-3.5" />
                                {item.step}
                              </span>
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {item.code}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</h4>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {item.description}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* SECTION 2 (SECOND): Quality Objectives Monitoring */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                  <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm">
                        2
                      </span>
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                          Quality Objectives Monitoring (For the Unit)
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Found inside <strong>Unit EOMS Digital Document</strong> &rarr;{' '}
                          <span className="font-semibold text-primary">Quality Objectives Monitoring</span> tab
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleNavigateAndClose('/operational-plan?tab=grid')}
                      className="gap-1.5 font-semibold border-slate-300 dark:border-slate-700"
                    >
                      Go to Quality Objectives Monitoring
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="p-6 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {QOM_STEPS.map((item) => (
                        <div
                          key={item.title}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-1.5"
                        >
                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            {item.title}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pl-6">
                            {item.description}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                        <ListChecks className="h-4 w-4 text-primary" />
                        Statuses: Pending, Ongoing, Achieved, Delayed
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                        <Printer className="h-4 w-4 text-primary" />
                        Built-in Printing: Quality Objectives Monitoring &amp; Form QAO-01-025
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                        <Send className="h-4 w-4 text-primary" />
                        Direct Unit Submission: Submit to VP &amp; Lock Baseline
                      </span>
                    </div>
                  </div>
                </section>
              </div>
            </div>

            {/* Sticky Bottom Footer */}
            <AlertDialogFooter className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="border-slate-300 dark:border-slate-700 font-semibold"
              >
                Close Guide
              </Button>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleNavigateAndClose('/operational-plan?tab=grid')}
                  className="border-slate-300 dark:border-slate-700 font-semibold gap-2"
                >
                  <BarChart3 className="h-4 w-4" />
                  Go to Quality Objectives Monitoring
                </Button>
                <Button
                  type="button"
                  onClick={() => handleNavigateAndClose('/operational-plan?tab=wizard')}
                  className="font-semibold gap-2"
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
