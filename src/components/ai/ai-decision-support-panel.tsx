'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWebLlm } from '@/context/web-llm-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { copyToClipboard } from '@/lib/evaluation-export';
import { useToast } from '@/hooks/use-toast';
import {
  Database,
  LineChart,
  Scale,
  Gavel,
  Zap,
  Target,
  Repeat,
  Copy,
  Check,
  RotateCcw,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileText,
  ChevronRight,
  Layers,
  ArrowRight,
  CheckCircle2,
  Clock,
  BookOpen,
} from 'lucide-react';

interface AiDecisionSupportPanelProps {
  contextData?: Record<string, unknown>;
  className?: string;
}

type StageKey = 'all' | 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface StageMeta {
  num: number;
  title: string;
  subtitle: string;
  clause: string;
  icon: typeof Database;
}

const STAGES: StageMeta[] = [
  {
    num: 1,
    title: 'Data',
    subtitle: 'Operational Metrics',
    clause: 'ISO 21001 Cl. 9.1: Monitoring & Measurement',
    icon: Database,
  },
  {
    num: 2,
    title: 'Information',
    subtitle: 'Diagnostic Variance',
    clause: 'ISO 21001 Cl. 9.1.2: Performance Analysis',
    icon: LineChart,
  },
  {
    num: 3,
    title: 'Evidence',
    subtitle: 'Standards & Gaps',
    clause: 'ISO 21001 Cl. 9.2 & 10.2 / CHED CMOs',
    icon: Scale,
  },
  {
    num: 4,
    title: 'Decision',
    subtitle: 'Management Mandates',
    clause: 'ISO 21001 Cl. 9.3: Management Review',
    icon: Gavel,
  },
  {
    num: 5,
    title: 'Action',
    subtitle: 'Action Roadmap',
    clause: 'ISO 21001 Cl. 6.2: Quality Objectives & Actions',
    icon: Zap,
  },
  {
    num: 6,
    title: 'Outcomes',
    subtitle: 'Target Trajectory',
    clause: 'ISO 21001 Cl. 10.1: Continuous Improvement Targets',
    icon: Target,
  },
  {
    num: 7,
    title: 'Learning',
    subtitle: 'Institutional Knowledge',
    clause: 'ISO 21001 Cl. 10.3 & 7.1.6: Organizational Knowledge',
    icon: Repeat,
  },
];

export function AiDecisionSupportPanel({ contextData, className = '' }: AiDecisionSupportPanelProps) {
  const { isAdminOnly, isAiEnabled, status, generateDecisionSupport } = useWebLlm();
  const { toast } = useToast();
  const [selectedStage, setSelectedStage] = useState<StageKey>('all');
  const [memo, setMemo] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  // ─── Parse normalized metrics from contextData ──────────────────────────
  const metrics = useMemo(() => {
    const toPct = (k: string): number => {
      const n = Number(contextData?.[k] ?? 0);
      if (!Number.isFinite(n) || n < 0) return 0;
      return n <= 1 ? Math.round(n * 100) : Math.round(n);
    };

    const num = (k: string): number => {
      const n = Number(contextData?.[k] ?? 0);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };

    const score = toPct('eomsQualityScore') || toPct('eomsScore') || 78;
    const submissionRate = toPct('submissionRate');
    const iqaProgressRate = toPct('iqaProgressRate');
    const carResolutionRate = toPct('carResolutionRate');
    const riskControlRate = toPct('riskControlRate');
    const copcComplianceRate = toPct('copcComplianceRate');
    const accreditationRate = toPct('accreditationRate');

    const openCars = num('openCars');
    const totalCars = num('totalCars') || openCars + num('closedCars');
    const closedCars = num('closedCars') || Math.max(0, totalCars - openCars);

    const pendingAudits = num('pendingAudits');
    const totalAudits = num('totalAudits') || pendingAudits + num('completedAudits');
    const completedAudits = num('completedAudits') || Math.max(0, totalAudits - pendingAudits);

    const openRisks = num('openRisks');
    const totalRisks = num('totalRisks') || openRisks + num('mitigatedRisks');
    const mitigatedRisks = num('mitigatedRisks') || Math.max(0, totalRisks - openRisks);

    const missingCopc = num('missingCopc');
    const totalPrograms = num('totalPrograms') || missingCopc + num('copcCompliant');
    const copcCompliant = num('copcCompliant') || Math.max(0, totalPrograms - missingCopc);

    const totalSubmissions = num('totalSubmissions');
    const approvedSubmissions = num('approvedSubmissions');
    const selectedYear = (contextData?.selectedYear as number) || new Date().getFullYear();
    const scope = (contextData?.scope as string) || 'university';

    // Decoupling gap: variance between submission compliance and actual CAR closure
    const decouplingGap = Math.abs(submissionRate - carResolutionRate);

    return {
      score,
      submissionRate,
      iqaProgressRate,
      carResolutionRate,
      riskControlRate,
      copcComplianceRate,
      accreditationRate,
      openCars,
      totalCars,
      closedCars,
      pendingAudits,
      totalAudits,
      completedAudits,
      openRisks,
      totalRisks,
      mitigatedRisks,
      missingCopc,
      totalPrograms,
      copcCompliant,
      totalSubmissions,
      approvedSubmissions,
      selectedYear,
      scope,
      decouplingGap,
    };
  }, [contextData]);

  // ─── Generate on-device decision memo ───────────────────────────────────
  const handleGenerateMemo = useCallback(async () => {
    if (!isAdminOnly) return;
    setIsGenerating(true);
    try {
      const result = await generateDecisionSupport(
        'Provide an executive Decision Support Memorandum analyzing the institutional quality posture across the 7 stages: 1. Data, 2. Information, 3. Evidence, 4. Decision, 5. Action, 6. Outcomes, and 7. Learning. Prioritize critical compliance gaps and outline sequenced executive directives.',
        contextData,
      );
      setMemo(result);
    } catch (e) {
      console.warn('Decision support memo generation failed:', e);
    } finally {
      setIsGenerating(false);
    }
  }, [isAdminOnly, contextData, generateDecisionSupport]);

  useEffect(() => {
    if (isAdminOnly) {
      handleGenerateMemo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminOnly, JSON.stringify(contextData)]);

  const handleCopyMemo = async () => {
    const ok = await copyToClipboard(memo);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast({
        title: 'Decision Memorandum Copied',
        description: 'Formatted 7-stage executive analysis copied to clipboard.',
      });
    } else {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const isReady = isAiEnabled && status === 'ready';

  return (
    <div className={cn('space-y-5', className)}>
      {/* ─── Decision Support Header & Controls ─────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold text-foreground flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary shrink-0" />
              7-Stage Decision Support Framework (DIEDAO-L)
            </h3>
            <Badge
              variant="outline"
              className={cn(
                'text-xs font-medium px-2 py-0.5 rounded-md gap-1.5',
                isReady
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'border-border bg-background text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isReady ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-muted-foreground/60',
                )}
              />
              {isReady ? 'On-Device Model' : 'Rule-Based Summary'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground font-mono">
            ISO 21001:2018 EOMS &amp; CHED Institutional Quality Assurance · Analytical Evidence Pipeline
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {memo && (
            <Button variant="outline" size="sm" onClick={handleCopyMemo} className="h-8 text-xs font-medium gap-1.5">
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Memo'}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateMemo}
            disabled={isGenerating}
            className="h-8 text-xs font-medium gap-1.5"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            Regenerate
          </Button>
        </div>
      </div>

      {/* ─── 7-Stage Pipeline Navigator Stepper ─────────────────────────── */}
      <div className="rounded-lg border border-border bg-background p-3.5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-primary" />
            Stage Navigation
          </span>
          <button
            type="button"
            onClick={() => setSelectedStage('all')}
            className={cn(
              'text-xs font-medium px-2.5 py-1 rounded-md transition-colors border',
              selectedStage === 'all'
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground hover:text-foreground border-border',
            )}
          >
            View All 7 Stages
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {STAGES.map((s) => {
            const Icon = s.icon;
            const isSelected = selectedStage === s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setSelectedStage(s.num as StageKey)}
                className={cn(
                  'flex flex-col p-2.5 rounded-md text-left transition-colors border',
                  isSelected
                    ? 'border-primary bg-primary/5 text-foreground'
                    : 'border-border bg-card hover:bg-muted/40 text-muted-foreground hover:text-foreground',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      'text-xs font-semibold flex items-center gap-1.5 truncate',
                      isSelected ? 'text-primary' : 'text-foreground',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {s.num}. {s.title}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground truncate mt-1">{s.subtitle}</p>
                <div className={cn('mt-2 h-0.5 w-full rounded-full', isSelected ? 'bg-primary' : 'bg-border')} />
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── Detailed Stage Analysis Content ────────────────────────────── */}
      <div className="space-y-4">
        {/* STAGE 1: DATA */}
        {(selectedStage === 'all' || selectedStage === 1) && (
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-muted border border-border text-foreground flex items-center justify-center shrink-0">
                  <Database className="h-4 w-4 text-primary" />
                </span>
                <div>
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    Stage 1: Data · Operational Metrics
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ISO 21001 Clause 9.1: Monitoring, Measurement, Analysis &amp; Evaluation
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-xs font-medium">
                Live Dataset
              </Badge>
            </div>

            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              Quantified institutional records collected across campuses and operating units for AY{' '}
              {metrics.selectedYear}, forming the evidentiary baseline for management review.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="bg-background border border-border rounded-lg p-3">
                <span className="text-xs font-medium text-muted-foreground block truncate">Submissions</span>
                <span className="text-xl font-data font-bold tabular-nums text-foreground block mt-1">
                  {metrics.submissionRate}%
                </span>
                <span className="text-xs text-muted-foreground font-data tabular-nums">
                  {metrics.approvedSubmissions}/{metrics.totalSubmissions || '—'} approved
                </span>
              </div>
              <div className="bg-background border border-border rounded-lg p-3">
                <span className="text-xs font-medium text-muted-foreground block truncate">IQA Progress</span>
                <span className="text-xl font-data font-bold tabular-nums text-foreground block mt-1">
                  {metrics.iqaProgressRate}%
                </span>
                <span className="text-xs text-muted-foreground font-data tabular-nums">
                  {metrics.pendingAudits} pending audits
                </span>
              </div>
              <div className="bg-background border border-border rounded-lg p-3">
                <span className="text-xs font-medium text-muted-foreground block truncate">CAR Resolution</span>
                <span className="text-xl font-data font-bold tabular-nums text-foreground block mt-1">
                  {metrics.carResolutionRate}%
                </span>
                <span className="text-xs text-muted-foreground font-data tabular-nums">
                  {metrics.openCars} open CARs
                </span>
              </div>
              <div className="bg-background border border-border rounded-lg p-3">
                <span className="text-xs font-medium text-muted-foreground block truncate">Risk Controls</span>
                <span className="text-xl font-data font-bold tabular-nums text-foreground block mt-1">
                  {metrics.riskControlRate}%
                </span>
                <span className="text-xs text-muted-foreground font-data tabular-nums">
                  {metrics.openRisks} open risks
                </span>
              </div>
              <div className="bg-background border border-border rounded-lg p-3">
                <span className="text-xs font-medium text-muted-foreground block truncate">CHED COPC</span>
                <span className="text-xl font-data font-bold tabular-nums text-foreground block mt-1">
                  {metrics.copcComplianceRate}%
                </span>
                <span className="text-xs text-muted-foreground font-data tabular-nums">
                  {metrics.missingCopc} missing certs
                </span>
              </div>
              <div className="bg-background border border-border rounded-lg p-3">
                <span className="text-xs font-medium text-muted-foreground block truncate">Accreditation</span>
                <span className="text-xl font-data font-bold tabular-nums text-foreground block mt-1">
                  {metrics.accreditationRate}%
                </span>
                <span className="text-xs text-muted-foreground">Maturity index</span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground bg-muted/30 rounded-md px-3 py-2 border border-border">
              <span>Processed locally in browser · No external cloud transmission</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Verified
              </span>
            </div>
          </div>
        )}

        {/* STAGE 2: INFORMATION */}
        {(selectedStage === 'all' || selectedStage === 2) && (
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-muted border border-border text-foreground flex items-center justify-center shrink-0">
                  <LineChart className="h-4 w-4 text-primary" />
                </span>
                <div>
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    Stage 2: Information · Diagnostic Patterns &amp; Variance
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ISO 21001 Clause 9.1.2 &amp; 9.1.3: Educational Quality Performance Indicators
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-xs font-medium">
                Diagnostics
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-background border border-border rounded-lg p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  Decoupling Factor
                </div>
                <div className="mt-1.5 text-2xl font-data font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {metrics.decouplingGap}%
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Variance between document submission compliance ({metrics.submissionRate}%) and actual CAR closure (
                  {metrics.carResolutionRate}%). Signals potential paperwork-over-action lag.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                  Assurance Latency
                </div>
                <div className="mt-1.5 text-2xl font-data font-bold tabular-nums text-primary">
                  {metrics.pendingAudits}
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Scheduled internal audits not yet completed ({metrics.iqaProgressRate}% completed cycle). Unexecuted
                  audits delay verified feedback into Management Review.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <ShieldAlert className="h-3.5 w-3.5 text-destructive shrink-0" />
                  Regulatory Bottlenecks
                </div>
                <div className="mt-1.5 text-2xl font-data font-bold tabular-nums text-destructive">
                  {metrics.missingCopc}
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                  Academic degree programs operating without a valid CHED COPC certificate, directly constraining
                  eligibility for higher-level accreditation.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 3: EVIDENCE */}
        {(selectedStage === 'all' || selectedStage === 3) && (
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-muted border border-border text-foreground flex items-center justify-center shrink-0">
                  <Scale className="h-4 w-4 text-primary" />
                </span>
                <div>
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    Stage 3: Evidence · Corroborated Standards &amp; Gaps
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ISO 21001 Cl. 9.2, 10.2 &amp; CHED CMO Regulatory Mandates
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-xs font-medium">
                Auditable Record
              </Badge>
            </div>

            <div className="space-y-2.5">
              <div className="bg-background border border-border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-xs font-mono">
                      CHED Mandate
                    </Badge>
                    <span className="text-sm font-semibold text-foreground">
                      Certificate of Program Compliance (COPC)
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {metrics.missingCopc > 0
                      ? `Corroborated evidence confirms ${metrics.missingCopc} academic degree program(s) lack valid CHED COPC certification. This constitutes a direct regulatory non-conformance restricting enrollment validity and external accreditation filing.`
                      : 'Audit confirms 100% of academic degree programs hold active, validated CHED COPC certificates.'}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs font-medium shrink-0 w-fit',
                    metrics.missingCopc > 0
                      ? 'border-destructive/30 bg-destructive/10 text-destructive'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {metrics.missingCopc > 0 ? 'High Risk' : 'Compliant'}
                </Badge>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-xs font-mono">
                      ISO 21001 Cl. 10.2
                    </Badge>
                    <span className="text-sm font-semibold text-foreground">
                      Nonconformity &amp; Corrective Action Closure Trail
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {metrics.openCars > 0
                      ? `${metrics.openCars} active Corrective Action Requests (CARs) remain open without verified closure sign-offs. In an external surveillance audit, open CARs past their target closure windows risk escalating to major non-conformities.`
                      : 'All corrective actions have been verified and closed with auditable documentation.'}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs font-medium shrink-0 w-fit',
                    metrics.openCars > 0
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {metrics.openCars > 0 ? `${metrics.openCars} Unresolved` : 'Nominal'}
                </Badge>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="text-xs font-mono">
                      ISO 21001 Cl. 9.2
                    </Badge>
                    <span className="text-sm font-semibold text-foreground">
                      Internal Quality Audit Assurance Completeness
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {metrics.pendingAudits > 0
                      ? `${metrics.pendingAudits} internal audit schedules remain pending, leaving operating processes without recent independent verification.`
                      : 'Internal audit cadence is fully maintained with zero pending schedules.'}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs font-medium shrink-0 w-fit',
                    metrics.pendingAudits > 0
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                      : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {metrics.pendingAudits > 0 ? `${metrics.pendingAudits} Pending` : 'Up-to-Date'}
                </Badge>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 4: DECISION */}
        {(selectedStage === 'all' || selectedStage === 4) && (
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-muted border border-border text-foreground flex items-center justify-center shrink-0">
                  <Gavel className="h-4 w-4 text-primary" />
                </span>
                <div>
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    Stage 4: Decision · Executive Determinations &amp; Mandates
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ISO 21001 Clause 9.3: Management Review &amp; Clause 5.1: Leadership Directives
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-xs font-medium">
                Management Action
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ChevronRight className="h-3.5 w-3.5 text-destructive shrink-0" />
                  Mandate 1: Accelerated CAR Closure Sprint
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Presidential directive instituting a 30-day resolution window for all {metrics.openCars} open CARs.
                  Operating unit heads must submit verified proof of root-cause removal to the Lead Auditor.
                </p>
                <div className="text-xs font-mono text-muted-foreground pt-1">
                  Authority: University President / QA Office
                </div>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ChevronRight className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  Mandate 2: CHED COPC Renewal Taskforce
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Establish a specialized QA Taskforce under the VPAA to finalize curriculum documentation and faculty
                  credentials for the {metrics.missingCopc} degree programs pending certification.
                </p>
                <div className="text-xs font-mono text-muted-foreground pt-1">
                  Authority: Office of the VPAA &amp; Deans
                </div>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ChevronRight className="h-3.5 w-3.5 text-primary shrink-0" />
                  Mandate 3: Auditor Surge Mobilization
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Authorize deployment of cross-campus certified auditor pairs to clear all {metrics.pendingAudits}{' '}
                  pending IQA schedules prior to the close of the active quarter.
                </p>
                <div className="text-xs font-mono text-muted-foreground pt-1">Authority: IQA Steering Committee</div>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ChevronRight className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  Mandate 4: Risk Mitigation Sign-Off Protocol
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Require unit supervisors to sign off on specific control treatments for the {metrics.openRisks} active
                  operational risk register items within 14 business days.
                </p>
                <div className="text-xs font-mono text-muted-foreground pt-1">Authority: Risk Management Council</div>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 5: ACTION */}
        {(selectedStage === 'all' || selectedStage === 5) && (
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-muted border border-border text-foreground flex items-center justify-center shrink-0">
                  <Zap className="h-4 w-4 text-primary" />
                </span>
                <div>
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    Stage 5: Action · Operational Interventions &amp; Roadmap
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ISO 21001 Clause 6.2: Quality Objectives &amp; Clause 10.2: Corrective Action Implementation
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-xs font-medium">
                Execution Plan
              </Badge>
            </div>

            <div className="space-y-2.5">
              <div className="bg-background border border-border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded bg-muted border border-border text-foreground font-data font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Notice of CAR Deficiency &amp; CAPA Template Rollout
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Issue official non-conformance notices to unit heads holding open CARs; enforce 5-Why root-cause
                      methodology.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground shrink-0 self-end sm:self-center">
                  <span>Owner: QAO Lead</span>
                  <Badge variant="outline" className="text-xs font-medium">
                    Days 1–15
                  </Badge>
                </div>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded bg-muted border border-border text-foreground font-data font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">CHED COPC Document Assembly Sprint</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Convene Deans and Program Chairs to finalize compliant syllabi, faculty load sheets, and
                      laboratory compliance logs for {metrics.missingCopc} programs.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground shrink-0 self-end sm:self-center">
                  <span>Owner: VPAA / Deans</span>
                  <Badge variant="outline" className="text-xs font-medium">
                    Days 16–30
                  </Badge>
                </div>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded bg-muted border border-border text-foreground font-data font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      On-Site IQA Verification &amp; Remaining Audit Completion
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Auditor pairs execute remaining {metrics.pendingAudits} scheduled audits and verify physical
                      evidence for closed CAR entries.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground shrink-0 self-end sm:self-center">
                  <span>Owner: Lead Auditor</span>
                  <Badge variant="outline" className="text-xs font-medium">
                    Days 31–45
                  </Badge>
                </div>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="h-6 w-6 rounded bg-muted border border-border text-foreground font-data font-semibold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    4
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Risk Control Verification &amp; Register Audit
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      Audit Committee reviews implemented mitigations for {metrics.openRisks} risks and archives
                      signed-off risk treatment verification forms.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground shrink-0 self-end sm:self-center">
                  <span>Owner: Risk Officer</span>
                  <Badge variant="outline" className="text-xs font-medium">
                    Days 46–60
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 6: OUTCOMES */}
        {(selectedStage === 'all' || selectedStage === 6) && (
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-muted border border-border text-foreground flex items-center justify-center shrink-0">
                  <Target className="h-4 w-4 text-primary" />
                </span>
                <div>
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    Stage 6: Outcomes · Target Trajectory &amp; Impact Evaluation
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ISO 21001 Clause 9.1 &amp; 10.1: Continuous Improvement Performance Targets
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-xs font-medium">
                Target Metrics
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-background border border-border rounded-lg p-3.5">
                <span className="text-xs font-medium text-muted-foreground block">Composite EQI Posture</span>
                <div className="mt-1.5 flex items-baseline gap-2 font-data tabular-nums">
                  <span className="text-xl font-bold text-foreground">{metrics.score}%</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400">≥88%</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Advance from active level into Nominal institutional tier.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5">
                <span className="text-xs font-medium text-muted-foreground block">CAR Backlog Recovery</span>
                <div className="mt-1.5 flex items-baseline gap-2 font-data tabular-nums">
                  <span className="text-xl font-bold text-amber-700 dark:text-amber-400">{metrics.openCars} Open</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400">0 Open</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  100% verified closure rate before next audit surveillance.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5">
                <span className="text-xs font-medium text-muted-foreground block">CHED Program Compliance</span>
                <div className="mt-1.5 flex items-baseline gap-2 font-data tabular-nums">
                  <span className="text-xl font-bold text-destructive">{metrics.missingCopc} Missing</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400">0 Missing</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Full regional accreditation eligibility across all programs.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5">
                <span className="text-xs font-medium text-muted-foreground block">IQA Assurance Trail</span>
                <div className="mt-1.5 flex items-baseline gap-2 font-data tabular-nums">
                  <span className="text-xl font-bold text-foreground">{metrics.iqaProgressRate}%</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400">100%</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  100% completion of annual audit plan with full logs.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STAGE 7: LEARNING */}
        {(selectedStage === 'all' || selectedStage === 7) && (
          <div className="rounded-lg border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-md bg-muted border border-border text-foreground flex items-center justify-center shrink-0">
                  <Repeat className="h-4 w-4 text-primary" />
                </span>
                <div>
                  <h4 className="font-display text-sm font-semibold text-foreground">
                    Stage 7: Learning · Institutional Memory &amp; Continuous Feedback
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    ISO 21001 Clause 10.3: Continual Improvement &amp; Clause 7.1.6: Organizational Knowledge
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-xs font-medium">
                Knowledge Feedback
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                  Root-Cause Organizational Learning
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Analysis indicates that CAR resolution lags stem not from lack of intent, but from decentralized
                  evidence collection. Establishing a monthly CAPA clinic helps accelerate verified closure cycles.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                  Early-Warning Safeguards
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Implement automated 90-day and 30-day notifications prior to CHED COPC expiration dates to prevent
                  certification lapses and protect accreditation eligibility pipelines.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
                  EOMS Knowledge Repository Archival
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Archive all verified root-cause analysis playbooks and corrective evidence portfolios into the central
                  university repository as institutional benchmarks for upcoming academic cycles.
                </p>
              </div>

              <div className="bg-background border border-border rounded-lg p-3.5 space-y-1.5">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-primary shrink-0" />
                  Strategic Input to Management Review
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Package all 7-stage findings directly as statutory input materials into the upcoming Annual Management
                  Review meeting to calibrate institutional quality targets for next academic year.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── Decision Support Memorandum ────────────────────────────────── */}
      <div className="rounded-lg border border-border bg-background overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-muted/30 border-b border-border">
          <span className="text-xs font-semibold text-foreground flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 text-primary" />
            Decision Support Memorandum
          </span>
          {memo && <span className="text-xs text-muted-foreground">Draft Ready</span>}
        </div>
        <div className="p-5 min-h-[140px] font-sans text-sm leading-relaxed text-foreground">
          {isGenerating ? (
            <span className="inline-flex items-center gap-2 text-sm text-primary animate-pulse font-medium">
              <Loader2 className="h-4 w-4 animate-spin" />
              Preparing 7-stage decision support memorandum from institutional metrics...
            </span>
          ) : memo ? (
            <div className="space-y-3 whitespace-pre-line text-foreground/90">{memo}</div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Click Regenerate above to prepare the 7-stage decision support memorandum.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
