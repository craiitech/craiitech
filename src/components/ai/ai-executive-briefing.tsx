'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useWebLlm } from '@/context/web-llm-provider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { copyToClipboard } from '@/lib/evaluation-export';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2,
  Copy,
  Check,
  RotateCcw,
  FileText,
  Gauge,
  Activity,
  ShieldAlert,
  Cpu,
  BookOpen,
  ChevronDown,
  Layers,
} from 'lucide-react';
import { AiDecisionSupportPanel } from './ai-decision-support-panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface AiExecutiveBriefingProps {
  contextData?: Record<string, unknown>;
  className?: string;
  defaultTab?: 'telemetry' | 'decision-support';
}

type BriefingTab = 'telemetry' | 'decision-support';

type Tier = 'NOMINAL' | 'STABLE' | 'ATTENTION' | 'CRITICAL';

function inspectRatio(value: number): {
  tier: Tier;
  label: string;
  textClass: string;
  barClass: string;
  badgeClass: string;
} {
  if (value >= 80) {
    return {
      tier: 'NOMINAL',
      label: 'Nominal',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barClass: 'bg-primary',
      badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    };
  }
  if (value >= 60) {
    return {
      tier: 'STABLE',
      label: 'Stable',
      textClass: 'text-primary',
      barClass: 'bg-primary/80',
      badgeClass: 'border-primary/30 bg-primary/10 text-primary',
    };
  }
  if (value >= 40) {
    return {
      tier: 'ATTENTION',
      label: 'Attention',
      textClass: 'text-amber-700 dark:text-amber-400',
      barClass: 'bg-amber-600 dark:bg-amber-500',
      badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    };
  }
  return {
    tier: 'CRITICAL',
    label: 'Critical',
    textClass: 'text-destructive',
    barClass: 'bg-destructive',
    badgeClass: 'border-destructive/30 bg-destructive/10 text-destructive',
  };
}

// ─── Data glossary: complete description of every presented metric ────────
interface GlossaryEntry {
  label: string;
  what: string;
  read: string;
}

const METRIC_DEFS: GlossaryEntry[] = [
  {
    label: 'Submission Compliance',
    what: 'Share of required institutional documents, reports, and quality records actually submitted against the planned submission list for the reporting period.',
    read: 'A lower rate signals documentation backlogs and delayed ISO 21001:2018 evidence; push toward higher coverage to keep the quality record complete.',
  },
  {
    label: 'IQA Progress',
    what: 'Progress against the scheduled Internal Quality Audit (IQA) plan — the share of planned internal audits already performed in the current cycle.',
    read: 'Below-full progress means audit intervals are slipping, leaving gaps in independent assurance of the quality management system.',
  },
  {
    label: 'CAR Resolution',
    what: 'Effectiveness of Corrective Action Requests (CARs) — the share of corrective actions submitted for a period that were actually resolved/closed.',
    read: 'Lower resolution than submission means known nonconformities stay open and may recur; unresolved items accumulate into the Open CARs counter.',
  },
  {
    label: 'Risk Control',
    what: 'Share of identified risks in the risk register that are actively controlled or mitigated with a defined treatment.',
    read: 'A low rate exposes unaddressed threats to processes and objectives; the residual count feeds the Open Risks counter.',
  },
  {
    label: 'CHED COPC Compliance',
    what: 'Share of academic programs holding a valid CHED COPC (Certificate of Program Compliance) status for the reporting year.',
    read: 'Programs missing certification are flagged by the Missing COPC counter and are ineligible to advance toward external accreditation.',
  },
  {
    label: 'Accreditation Performance',
    what: 'Progress of academic programs toward their target external accreditation maturity (accredited or in an approved accreditation level).',
    read: 'Lower progress slows institutional quality recognition and drives program-level readiness work.',
  },
];

const COUNT_DEFS: GlossaryEntry[] = [
  {
    label: 'Open CARs',
    what: 'Total number of Corrective Action Requests still open and not yet closed within the reporting period.',
    read: 'Every open CAR is an unresolved nonconformity; prioritize the highest-impact items and verify closure evidence.',
  },
  {
    label: 'Pending Audits',
    what: 'Number of scheduled internal quality audits not yet executed in the current cycle.',
    read: 'A backlog of pending audits delays assurance; schedule and complete them to keep the audit cadence intact.',
  },
  {
    label: 'Open Risks',
    what: 'Number of risk register entries still without a fully implemented control or mitigation.',
    read: 'Uncontrolled risks remain as live threats to institutional objectives; treat or accept them explicitly.',
  },
  {
    label: 'Missing COPC',
    what: 'Count of academic programs lacking a valid CHED COPC certificate for the current year.',
    read: 'Each missing certificate blocks program eligibility for external accreditation; prioritize renewal for expiring programs.',
  },
];

const TIER_LEGEND: Array<{ tier: string; textClass: string; meaning: string }> = [
  {
    tier: 'Nominal',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    meaning: '80+ — healthy range; maintain the current cadence.',
  },
  {
    tier: 'Stable',
    textClass: 'text-primary',
    meaning: '60–79 — acceptable; monitor for drift.',
  },
  {
    tier: 'Attention',
    textClass: 'text-amber-700 dark:text-amber-400',
    meaning: '40–59 — underperforming; schedule corrective focus.',
  },
  {
    tier: 'Critical',
    textClass: 'text-destructive',
    meaning: 'Below 40 — significant gap; immediate prioritized action.',
  },
];

// ─── Single metric ledger cell ───────────────────────────────────────────
function MetricCell({ label, value }: { label: string; value: number }) {
  const { textClass, barClass, badgeClass, label: tierLabel } = inspectRatio(value);
  return (
    <div className="rounded-lg border border-border bg-background p-3.5 flex flex-col justify-between gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground leading-snug">{label}</span>
        <span className={cn('text-xs font-medium px-2 py-0.5 rounded-sm border shrink-0', badgeClass)}>
          {tierLabel}
        </span>
      </div>

      <div className="flex items-baseline gap-1">
        <span className={cn('text-2xl font-data font-bold leading-none tabular-nums', textClass)}>
          {Math.round(value)}
        </span>
        <span className="text-xs font-data font-medium text-muted-foreground">%</span>
      </div>

      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-300', barClass)}
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );
}

// ─── Open compliance item counter ────────────────────────────────────────
function CountCell({ label, value, tier }: { label: string; value: number; tier: Tier }) {
  const valueClass =
    tier === 'CRITICAL'
      ? 'text-destructive'
      : tier === 'ATTENTION'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-emerald-700 dark:text-emerald-400';

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3.5 py-2.5">
      <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
        <ShieldAlert className={cn('h-3.5 w-3.5 shrink-0', valueClass)} />
        {label}
      </span>
      <span className={cn('text-lg font-data font-bold tabular-nums', valueClass)}>{value}</span>
    </div>
  );
}

// ─── Complete data-glossary panel ─────────────────────────────────────────
function GlossaryPanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="mt-4 rounded-lg border border-border bg-background overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-muted/30 border-b border-border">
        <span className="text-xs font-semibold text-foreground flex items-center gap-2">
          <BookOpen className="h-3.5 w-3.5 text-primary" />
          Metric Definitions &amp; Interpretation Guide
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          Close
        </button>
      </div>
      <div className="p-4 space-y-5">
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2.5">
            Compliance Ratio Metrics
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {METRIC_DEFS.map((def) => (
              <div key={def.label} className="rounded-md border border-border bg-card p-3 space-y-1.5">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-primary shrink-0" />
                  {def.label}
                </p>
                <p className="text-xs leading-relaxed text-foreground/90">
                  <span className="font-medium text-muted-foreground">Measures: </span>
                  {def.what}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground/80">Guidance: </span>
                  {def.read}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2.5">
            Open Compliance Counters
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {COUNT_DEFS.map((def) => (
              <div key={def.label} className="rounded-md border border-border bg-card p-3 space-y-1.5">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  {def.label}
                </p>
                <p className="text-xs leading-relaxed text-foreground/90">
                  <span className="font-medium text-muted-foreground">Measures: </span>
                  {def.what}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground/80">Guidance: </span>
                  {def.read}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2.5">
            Status Thresholds
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {TIER_LEGEND.map((t) => (
              <div key={t.tier} className="rounded-md border border-border bg-card p-2.5">
                <span className={cn('text-xs font-semibold block', t.textClass)}>{t.tier}</span>
                <span className="block text-xs text-muted-foreground mt-1 leading-snug">{t.meaning}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Note: the EOMS Quality Index represents the composite compliance score across all monitored dimensions;
            thresholds above apply individually to each compliance metric card.
          </p>
        </section>
      </div>
    </div>
  );
}

// ─── Structured Executive Memorandum Renderer ─────────────────────────────

const PCT_TOKEN = /\d{1,3}%/;
const GROUP_TOKEN = /^\(\d/;

function NumberParts({ text }: { text: string }) {
  const parts = text.split(/(\(\d{1,3}%\)|\(\d+[^)]*\)|\d{1,3}%)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (PCT_TOKEN.test(p) && p.length <= 4)
          return (
            <span key={i} className="font-data font-semibold tabular-nums text-foreground">
              {p}
            </span>
          );
        if (GROUP_TOKEN.test(p))
          return (
            <span key={i} className="font-data font-medium tabular-nums text-muted-foreground">
              {p}
            </span>
          );
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

const STATUS_PAT = /\b(critical|concerning|acceptable|strong)\b/i;

function Rich({ text }: { text: string }) {
  const parts = text.split(STATUS_PAT);
  return (
    <>
      {parts.map((p, i) => {
        const key = p.toLowerCase();
        const statusClass =
          key === 'critical'
            ? 'text-destructive'
            : key === 'concerning'
              ? 'text-amber-700 dark:text-amber-400'
              : key === 'acceptable' || key === 'strong'
                ? 'text-emerald-700 dark:text-emerald-400'
                : null;
        return statusClass ? (
          <span key={i} className={cn('font-semibold', statusClass)}>
            {p}
          </span>
        ) : (
          <NumberParts key={i} text={p} />
        );
      })}
    </>
  );
}

function SectionHeading({ children }: { children: string }) {
  return (
    <div className="mt-4 mb-2 flex items-center gap-3 first:mt-0">
      <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-foreground">{children}</h4>
      <span className="flex-1 h-px bg-border" />
    </div>
  );
}

function NumberedRow({ n, children }: { n: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 py-0.5">
      <span className="mt-0.5 inline-flex items-center justify-center w-5 h-5 rounded-sm text-xs font-data font-semibold tabular-nums shrink-0 bg-muted text-foreground border border-border">
        {n}
      </span>
      <span className="text-sm text-foreground/90 leading-relaxed">{children}</span>
    </div>
  );
}

function BulletRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 pl-2">
      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-muted-foreground/60 shrink-0" />
      <span className="text-sm text-muted-foreground leading-relaxed">{children}</span>
    </div>
  );
}

function Banner({ children }: { children: ReactNode }) {
  return (
    <div className="my-2 rounded-md border border-destructive/30 bg-destructive/5 px-3.5 py-2 text-xs font-semibold text-destructive leading-relaxed">
      {children}
    </div>
  );
}

function MetricLine({ line }: { line: string }) {
  const m = line.match(/^([A-Z][A-Z0-9 &/().-]*?)\s*\((\d{1,3}%)\)(.*)$/);
  if (!m)
    return (
      <p className="text-sm text-foreground/90 leading-relaxed">
        <Rich text={line} />
      </p>
    );
  return (
    <div className="text-sm text-foreground/90 leading-relaxed">
      <span className="font-semibold text-foreground">{m[1].trim()} </span>
      <span className="font-data font-semibold tabular-nums text-foreground">({m[2]})</span>
      <Rich text={m[3]} />
    </div>
  );
}

function BriefingView({ text }: { text: string }) {
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-1.5" />;

        const sec = line.match(/^=+\s*(.*?)\s*=+$/);
        if (sec) return <SectionHeading key={i}>{sec[1]}</SectionHeading>;

        const num = line.match(/^(\d+)[.)]\s+(.*)$/);
        if (num) {
          const body = STATUS_PAT.test(num[2]) ? <MetricLine line={num[2]} /> : <Rich text={num[2]} />;
          return (
            <NumberedRow key={i} n={num[1]}>
              {body}
            </NumberedRow>
          );
        }

        if (/AT RISK/.test(line)) {
          return (
            <Banner key={i}>
              <Rich text={line} />
            </Banner>
          );
        }

        if (/^[-•·]\s+/.test(line))
          return (
            <BulletRow key={i}>
              <Rich text={line.replace(/^[-•·]\s+/, '')} />
            </BulletRow>
          );

        if (STATUS_PAT.test(line)) return <MetricLine key={i} line={line} />;

        return (
          <p key={i} className="text-sm text-foreground/90 leading-relaxed">
            <Rich text={line} />
          </p>
        );
      })}
    </div>
  );
}

/**
 * ADMIN-ONLY Executive Briefing card.
 * Renders only for admins; non-admins see nothing. Uses the locally loaded WebLLM
 * model (or a rule-based fallback when WebGPU/engine is unavailable) to produce an
 * institutional briefing formatted as an Institutional Ledger memorandum.
 */
export function AiExecutiveBriefing({
  contextData,
  className = '',
  defaultTab = 'telemetry',
}: AiExecutiveBriefingProps) {
  const { isAdminOnly, isAiEnabled, status, generateExecutiveBriefing } = useWebLlm();
  const { toast } = useToast();
  const [briefing, setBriefing] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);
  const [activeTab, setActiveTab] = useState<BriefingTab>(defaultTab);

  const handleGenerate = useCallback(async () => {
    if (!isAdminOnly) return;
    setIsGenerating(true);
    try {
      const result = await generateExecutiveBriefing(
        'Provide an executive briefing on the current institutional EOMS quality posture, its most critical gaps, and the prioritized actions required. For every metric you mention, briefly explain what the metric measures and what its value implies before stating the recommended action.',
        contextData,
      );
      setBriefing(result);
    } catch (e) {
      console.warn('Executive AI briefing generation failed:', e);
    } finally {
      setIsGenerating(false);
    }
  }, [isAdminOnly, contextData, generateExecutiveBriefing]);

  useEffect(() => {
    if (isAdminOnly) {
      handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminOnly, JSON.stringify(contextData)]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(briefing);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  // ─── Derive normalized ledger metrics ──────────────────────────────────
  const deck = useMemo(() => {
    const num = (k: string) => Number(contextData?.[k] ?? 0);
    // Metric values are stored either as a 0..1 ratio or a percentage; normalize to 0..100.
    const pct = (k: string) => {
      const n = Number(contextData?.[k] ?? 0);
      if (!Number.isFinite(n) || n < 0) return 0;
      return n <= 1 ? Math.round(n * 100) : n;
    };

    const metrics = [
      { label: 'Submission Compliance', v: pct('submissionRate') },
      { label: 'IQA Progress', v: pct('iqaProgressRate') },
      { label: 'CAR Resolution', v: pct('carResolutionRate') },
      { label: 'Risk Control', v: pct('riskControlRate') },
      { label: 'CHED COPC Compliance', v: pct('copcComplianceRate') },
      { label: 'Accreditation Performance', v: pct('accreditationRate') },
    ]
      .map((m) => ({ label: m.label, value: Math.round(m.v) }))
      .filter((m) => Number.isFinite(m.value) && m.value >= 0);

    const openCars = num('openCars');
    const pendingAudits = num('pendingAudits');
    const openRisks = num('openRisks');
    const missingCopc = num('missingCopc');

    const counts: Array<{ label: string; value: number; tier: Tier }> = [
      { label: 'Open CARs', value: openCars, tier: openCars > 0 ? 'ATTENTION' : 'NOMINAL' },
      { label: 'Pending Audits', value: pendingAudits, tier: pendingAudits > 0 ? 'ATTENTION' : 'NOMINAL' },
      {
        label: 'Open Risks',
        value: openRisks,
        tier: openRisks > 20 ? 'CRITICAL' : openRisks > 0 ? 'ATTENTION' : 'NOMINAL',
      },
      { label: 'Missing COPC', value: missingCopc, tier: missingCopc > 0 ? 'ATTENTION' : 'NOMINAL' },
    ];

    const score = Math.round(pct('eomsQualityScore') || pct('eomsScore'));
    const nCritical = metrics.filter((m) => inspectRatio(m.value).tier === 'CRITICAL').length;
    const nAttention = metrics.filter((m) => inspectRatio(m.value).tier === 'ATTENTION').length;

    return { score, metrics, counts, critical: nCritical, attention: nAttention };
  }, [contextData]);

  const scopeBadge = contextData?.scope === 'unit' ? 'Unit' : contextData?.scope === 'campus' ? 'Campus' : 'University';

  // Admin-only: render nothing for non-admins.
  if (!isAdminOnly) return null;

  const isReady = isAiEnabled && status === 'ready';
  const scoreAppearance = inspectRatio(deck.score);

  return (
    <Card className={cn('border border-border bg-card text-card-foreground shadow-sm overflow-hidden', className)}>
      <CardHeader className="border-b border-border bg-muted/30 px-6 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="font-display text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary shrink-0" />
              Executive Quality Briefing
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              On-Device Summary · Institutional Quality Posture
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge
              variant="outline"
              className={cn(
                'text-xs font-medium px-2.5 py-0.5 rounded-md gap-1.5',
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
            <Badge variant="outline" className="text-xs font-medium px-2.5 py-0.5 rounded-md bg-background">
              {scopeBadge} Scope
            </Badge>
          </div>
        </div>
      </CardHeader>

      <Tabs value={activeTab} onValueChange={(v: string) => setActiveTab(v as BriefingTab)}>
        <div className="px-6 pt-5">
          <TabsList className="grid w-full grid-cols-2 bg-muted/50 border border-border rounded-lg p-1 h-auto">
            <TabsTrigger
              value="telemetry"
              className="text-xs font-medium flex items-center justify-center gap-1.5 py-2 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs"
            >
              <Activity className="h-3.5 w-3.5 text-primary" />
              Quality Posture Briefing
            </TabsTrigger>
            <TabsTrigger
              value="decision-support"
              className="text-xs font-medium flex items-center justify-center gap-1.5 py-2 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs"
            >
              <Layers className="h-3.5 w-3.5 text-primary" />
              7-Stage Decision Support
            </TabsTrigger>
          </TabsList>
        </div>

        <CardContent className="p-6 pt-4">
          <TabsContent value="telemetry" className="space-y-4 mt-0 animate-in fade-in-0 duration-200">
            {/* Command bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Gauge className="h-3.5 w-3.5 text-primary shrink-0" />
                {status === 'ready'
                  ? 'On-device model active · Admin-only'
                  : 'Standard rule-based summary · Admin-only · Local only'}
              </p>
              <div className="flex items-center gap-2">
                {briefing && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs font-medium gap-1.5"
                    title="Copy briefing"
                    onClick={handleCopy}
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs font-medium gap-1.5"
                  title="Regenerate briefing"
                  onClick={handleGenerate}
                  disabled={isGenerating}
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

            {/* EQI + compliance metric grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="rounded-lg border border-border bg-background p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-muted-foreground">EOMS Quality Index · {scopeBadge}</div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span
                      className={cn(
                        'text-4xl font-display font-bold tracking-tight tabular-nums',
                        scoreAppearance.textClass,
                      )}
                    >
                      {deck.score}
                    </span>
                    <span className="text-lg font-data font-semibold text-muted-foreground">%</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Composite Compliance Index</p>
                </div>

                {(deck.critical > 0 || deck.attention > 0) && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border">
                    {deck.critical > 0 && (
                      <Badge
                        variant="outline"
                        className="text-xs font-medium border-destructive/30 bg-destructive/10 text-destructive"
                      >
                        {deck.critical} Critical
                      </Badge>
                    )}
                    {deck.attention > 0 && (
                      <Badge
                        variant="outline"
                        className="text-xs font-medium border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      >
                        {deck.attention} Attention
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {deck.metrics.map((m) => (
                  <MetricCell key={m.label} label={m.label} value={m.value} />
                ))}
              </div>
            </div>

            {/* Open compliance items */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {deck.counts.map((c) => (
                <CountCell key={c.label} label={c.label} value={c.value} tier={c.tier} />
              ))}
            </div>

            {/* Executive Briefing Memorandum */}
            <div className="rounded-lg border border-border bg-background overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-muted/30 border-b border-border">
                <span className="text-xs font-semibold text-foreground flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  Executive Briefing Memorandum
                </span>
                {briefing && <span className="text-xs text-muted-foreground">Draft Ready</span>}
              </div>
              <div className="p-5 min-h-[110px] font-sans text-sm leading-relaxed text-foreground">
                {isGenerating ? (
                  <span className="inline-flex items-center gap-2 text-sm text-primary animate-pulse font-medium">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing executive briefing from institutional metrics...
                  </span>
                ) : briefing ? (
                  <BriefingView text={briefing} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Click Regenerate above to prepare an executive summary of institutional posture.
                  </p>
                )}
              </div>
            </div>

            {/* Data glossary toggle */}
            <div>
              {showGlossary ? (
                <GlossaryPanel onClose={() => setShowGlossary(false)} />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowGlossary(true)}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5 text-primary" />
                  Read Metric Definitions &amp; Interpretation Guide
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </TabsContent>

          <TabsContent value="decision-support" className="mt-0 animate-in fade-in-0 duration-200">
            <AiDecisionSupportPanel contextData={contextData} />
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
