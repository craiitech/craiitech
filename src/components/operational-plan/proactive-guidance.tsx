'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Info,
  ListChecks,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';

export const OPERATIONAL_PLAN_TOUR_EVENT = 'rsu-start-operational-plan-tour';

export interface GuidedTourStep {
  id: string;
  target: string | string[];
  title: string;
  content: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
}

interface OperationalPlanTourProps {
  steps: GuidedTourStep[];
  storageKey?: string;
  eventName?: string;
  autoStart?: boolean;
  autoStartDelay?: number;
  onStart?: () => void;
}

function findTarget(target: string | string[]): HTMLElement | null {
  const selectors = Array.isArray(target) ? target : [target];
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) return el;
  }
  return null;
}

export function OperationalPlanTour({
  steps,
  storageKey = 'rsu_operational_plan_tour_v1',
  eventName = OPERATIONAL_PLAN_TOUR_EVENT,
  autoStart = true,
  autoStartDelay = 1200,
  onStart,
}: OperationalPlanTourProps) {
  const [isActive, setIsActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [cardSize, setCardSize] = useState({ width: 340, height: 220 });
  const cardRef = useRef<HTMLDivElement | null>(null);
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;

  const currentStep = steps[stepIndex];

  const startTour = useCallback(() => {
    if (!steps.length) return;
    onStartRef.current?.();
    setStepIndex(0);
    setIsActive(true);
  }, [steps.length]);

  useEffect(() => {
    if (!autoStart) return;
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(storageKey) === 'true') return;

    let cancelled = false;
    let started = false;

    const attemptAutoStart = () => {
      if (cancelled || started) return;
      const systemTourDone = window.localStorage.getItem('rsu_eoms_tour_completed') === 'true';
      if (!systemTourDone) return;
      started = true;
      startTour();
    };

    const initialTimer = window.setTimeout(attemptAutoStart, autoStartDelay);
    const poll = window.setInterval(attemptAutoStart, 1500);
    const stopPolling = window.setTimeout(() => window.clearInterval(poll), 60000);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearTimeout(stopPolling);
      window.clearInterval(poll);
    };
  }, [autoStart, autoStartDelay, storageKey, startTour]);

  useEffect(() => {
    const handleManualStart = () => startTour();
    window.addEventListener(eventName, handleManualStart);
    return () => window.removeEventListener(eventName, handleManualStart);
  }, [eventName, startTour]);

  useEffect(() => {
    if (!isActive) {
      setTargetRect(null);
      return;
    }

    const updatePosition = () => {
      if (!currentStep) return;
      const element = findTarget(currentStep.target);
      if (!element) {
        setTargetRect(null);
        return;
      }
      element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
      setTargetRect(element.getBoundingClientRect());
      window.setTimeout(() => {
        const el = findTarget(currentStep.target);
        if (el) setTargetRect(el.getBoundingClientRect());
      }, 350);
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isActive, currentStep]);

  useEffect(() => {
    if (!isActive || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setCardSize({ width: rect.width, height: rect.height });
  }, [isActive, stepIndex]);

  useEffect(() => {
    if (!isActive) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        window.localStorage.setItem(storageKey, 'true');
        setIsActive(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isActive, storageKey]);

  const completeTour = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(storageKey, 'true');
    }
    setIsActive(false);
  }, [storageKey]);

  const handleNext = () => {
    if (stepIndex < steps.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      completeTour();
    }
  };

  const handleBack = () => {
    if (stepIndex > 0) setStepIndex((prev) => prev - 1);
  };

  const cardPosition = useMemo(() => {
    if (typeof window === 'undefined') return { top: 120, left: 24 };
    const margin = 14;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(cardSize.width, viewportWidth - margin * 2);

    if (!targetRect) {
      return {
        top: Math.max(margin, (viewportHeight - cardSize.height) / 2),
        left: Math.max(margin, (viewportWidth - width) / 2),
      };
    }

    const placement = currentStep?.placement || 'bottom';
    let top = targetRect.bottom + 14;
    let left = targetRect.left + targetRect.width / 2 - width / 2;

    if (placement === 'top') {
      top = targetRect.top - cardSize.height - 14;
      if (top < margin) top = targetRect.bottom + 14;
    } else if (placement === 'bottom') {
      top = targetRect.bottom + 14;
      if (top + cardSize.height > viewportHeight - margin) {
        top = targetRect.top - cardSize.height - 14;
      }
    } else if (placement === 'left') {
      left = targetRect.left - width - 14;
      top = targetRect.top + targetRect.height / 2 - cardSize.height / 2;
      if (left < margin) left = targetRect.right + 14;
    } else if (placement === 'right') {
      left = targetRect.right + 14;
      top = targetRect.top + targetRect.height / 2 - cardSize.height / 2;
      if (left + width > viewportWidth - margin) left = targetRect.left - width - 14;
    }

    top = Math.min(Math.max(top, margin), Math.max(margin, viewportHeight - cardSize.height - margin));
    left = Math.min(Math.max(left, margin), Math.max(margin, viewportWidth - width - margin));
    return { top, left };
  }, [cardSize, currentStep?.placement, targetRect]);

  if (!isActive || !currentStep) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[9992]">
      {targetRect ? (
        <div
          className="pointer-events-none fixed rounded-xl border-[3px] border-primary shadow-[0_0_0_9999px_rgba(15,23,42,0.55)] transition-all duration-300 ease-out"
          style={{
            top: targetRect.top - 6,
            left: targetRect.left - 6,
            width: targetRect.width + 12,
            height: targetRect.height + 12,
          }}
        />
      ) : (
        <div className="pointer-events-auto fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]" />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Walkthrough step ${stepIndex + 1} of ${steps.length}`}
        className="pointer-events-auto fixed w-[340px] max-w-[calc(100vw-1.75rem)] animate-in fade-in zoom-in-95 duration-200"
        style={{ top: cardPosition.top, left: cardPosition.left }}
      >
        <div className="overflow-hidden rounded-xl border border-primary/25 bg-card text-card-foreground shadow-2xl">
          <div className="flex items-center justify-between border-b bg-primary/5 px-4 py-2.5">
            <div className="flex items-center gap-2 text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              <span className="text-[10px] font-black uppercase tracking-[0.16em]">Unit EOMS Walkthrough</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[9px] font-bold uppercase text-muted-foreground">
                {stepIndex + 1} / {steps.length}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-5 w-5 rounded-full"
                onClick={completeTour}
                aria-label="Close walkthrough"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="space-y-2 px-4 py-3.5">
            <h4 className="text-xs font-black uppercase tracking-tight text-foreground">{currentStep.title}</h4>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{currentStep.content}</p>
            <div className="flex items-center gap-1.5 pt-1" aria-hidden="true">
              {steps.map((step, idx) => (
                <span
                  key={step.id}
                  className={cn(
                    'h-1.5 rounded-full transition-all',
                    idx === stepIndex ? 'w-5 bg-primary' : idx < stepIndex ? 'w-1.5 bg-primary/50' : 'w-1.5 bg-muted',
                  )}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t bg-muted/30 px-4 py-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-[10px] font-bold uppercase"
              onClick={handleBack}
              disabled={stepIndex === 0}
            >
              <ArrowLeft className="mr-1 h-3 w-3" />
              Back
            </Button>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[10px] font-bold uppercase"
                onClick={completeTour}
              >
                Skip
              </Button>
              <Button type="button" size="sm" className="h-7 px-3 text-[10px] font-bold uppercase" onClick={handleNext}>
                {stepIndex === steps.length - 1 ? (
                  <>
                    Finish
                    <Check className="ml-1 h-3 w-3" />
                  </>
                ) : (
                  <>
                    Next
                    <ArrowRight className="ml-1 h-3 w-3" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CoachMarkProps {
  id: string;
  title: string;
  description: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  className?: string;
}

export function CoachMark({
  id,
  title,
  description,
  placement = 'bottom',
  align = 'center',
  className,
}: CoachMarkProps) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const beaconRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const storageKey = `rsu_operational_coach_${id}`;
  const visible = pinned || hovered;

  useEffect(() => {
    try {
      if (window.localStorage.getItem(storageKey) === 'true') setDismissed(true);
    } catch {
      // ignore storage access issues
    }
  }, [storageKey]);

  const updatePosition = useCallback(() => {
    if (!beaconRef.current) return;
    const rect = beaconRef.current.getBoundingClientRect();
    const tooltipWidth = 256;
    const tooltipHeight = tooltipRef.current?.offsetHeight || 150;
    const margin = 8;
    let top = rect.bottom + margin;
    let left = rect.left + rect.width / 2 - tooltipWidth / 2;

    if (placement === 'top') {
      top = rect.top - tooltipHeight - margin;
    } else if (placement === 'left') {
      left = rect.left - tooltipWidth - margin;
      top = rect.top + rect.height / 2 - tooltipHeight / 2;
    } else if (placement === 'right') {
      left = rect.right + margin;
      top = rect.top + rect.height / 2 - tooltipHeight / 2;
    }

    if (placement === 'bottom' || placement === 'top') {
      if (align === 'start') left = rect.left;
      else if (align === 'end') left = rect.right - tooltipWidth;
    }

    if (top < margin) top = rect.bottom + margin;
    if (top + tooltipHeight > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - tooltipHeight - margin);
    }
    left = Math.min(Math.max(left, margin), Math.max(margin, window.innerWidth - tooltipWidth - margin));

    setPosition({ top, left });
  }, [align, placement]);

  useEffect(() => {
    if (!visible) {
      setPosition(null);
      return;
    }
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    const handlePositionChange = () => updatePosition();
    window.addEventListener('resize', handlePositionChange);
    window.addEventListener('scroll', handlePositionChange, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', handlePositionChange);
      window.removeEventListener('scroll', handlePositionChange, true);
    };
  }, [visible, updatePosition]);

  useEffect(() => {
    if (!visible) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [visible]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (dismissed) return null;

  const clearHideTimer = () => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const scheduleHide = () => {
    if (pinned) return;
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => setHovered(false), 160);
  };

  const handleDismiss = (event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      window.localStorage.setItem(storageKey, 'true');
    } catch {
      // ignore storage access issues
    }
    clearHideTimer();
    setPinned(false);
    setHovered(false);
    setDismissed(true);
  };

  const tooltip =
    visible && position && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{ top: position.top, left: position.left, width: 256 }}
            onMouseEnter={() => {
              clearHideTimer();
              setHovered(true);
            }}
            onMouseLeave={scheduleHide}
            className="fixed z-[120] rounded-lg border bg-popover p-3 text-left text-popover-foreground shadow-xl animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-primary">
                <Sparkles className="h-3 w-3" />
                <span>{title}</span>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label={`Dismiss coach mark: ${title}`}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">{description}</p>
            <button
              type="button"
              onClick={handleDismiss}
              className="mt-2 text-[10px] font-bold uppercase tracking-wide text-primary hover:underline"
            >
              Got it
            </button>
          </div>,
          document.body,
        )
      : null;

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => {
        clearHideTimer();
        setHovered(true);
      }}
      onMouseLeave={scheduleHide}
    >
      <button
        ref={beaconRef}
        type="button"
        aria-label={`Coach mark: ${title}`}
        aria-expanded={visible}
        onFocus={() => {
          clearHideTimer();
          setHovered(true);
        }}
        onBlur={scheduleHide}
        onClick={(event) => {
          event.stopPropagation();
          if (pinned) {
            setPinned(false);
            setHovered(false);
          } else {
            setPinned(true);
            setHovered(true);
          }
        }}
        className="relative flex h-4 w-4 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
      >
        <span className="absolute inline-flex h-3.5 w-3.5 animate-ping rounded-full bg-primary/40 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full border border-primary/50 bg-primary shadow-sm" />
      </button>
      {tooltip}
    </span>
  );
}

interface InlineHintProps {
  children: React.ReactNode;
  tone?: 'default' | 'info' | 'warning';
  className?: string;
}

export function InlineHint({ children, tone = 'default', className }: InlineHintProps) {
  const toneClass =
    tone === 'warning'
      ? 'text-amber-700 dark:text-amber-300'
      : tone === 'info'
        ? 'text-blue-700 dark:text-blue-300'
        : 'text-muted-foreground';
  return (
    <p className={cn('flex items-start gap-1.5 text-[10px] leading-snug', toneClass, className)}>
      <Info className="mt-0.5 h-3 w-3 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

interface GuidedEmptyStateProps {
  icon?: React.ReactNode;
  eyebrow?: string;
  title: string;
  description: string;
  preview?: React.ReactNode;
  primaryAction?: { label: string; onClick: () => void; icon?: React.ReactNode };
  secondaryAction?: { label: string; onClick: () => void };
  hints?: string[];
  className?: string;
}

export function GuidedEmptyState({
  icon,
  eyebrow,
  title,
  description,
  preview,
  primaryAction,
  secondaryAction,
  hints,
  className,
}: GuidedEmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-4 bg-gradient-to-b from-muted/25 to-background px-4 py-10 text-center',
        className,
      )}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border bg-background text-primary shadow-xs">
        {icon || <Sparkles className="h-6 w-6" />}
      </div>
      <div className="max-w-xl space-y-1.5">
        {eyebrow && (
          <Badge variant="outline" className="mb-1 text-[9px] font-black uppercase tracking-[0.16em] text-primary">
            {eyebrow}
          </Badge>
        )}
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>

      {preview && (
        <div className="w-full max-w-lg rounded-xl border bg-background p-3 text-left shadow-xs">
          <div className="mb-2 text-[9px] font-black uppercase tracking-[0.14em] text-muted-foreground">
            Sample preview
          </div>
          {preview}
        </div>
      )}

      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {primaryAction && (
            <Button type="button" size="sm" onClick={primaryAction.onClick} className="text-xs font-bold">
              {primaryAction.icon}
              {primaryAction.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={secondaryAction.onClick}
              className="text-xs font-bold"
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}

      {hints && hints.length > 0 && (
        <ul className="max-w-lg space-y-1 text-left">
          {hints.map((hint, idx) => (
            <li key={idx} className="flex items-start gap-1.5 text-[10px] leading-snug text-muted-foreground">
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
              <span>{hint}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface SetupChecklistStep {
  id: string;
  title: string;
  description: string;
  complete: boolean;
  actionLabel: string;
  onClick: () => void;
}

interface SetupChecklistProps {
  steps: SetupChecklistStep[];
  title?: string;
  description?: string;
  storageKey?: string;
  dataTour?: string;
  onReplayTour?: () => void;
}

export function SetupChecklist({
  steps,
  title = 'Unit EOMS Setup Checklist',
  description = 'Follow these steps to prepare a complete digital document.',
  storageKey = 'rsu_operational_checklist_collapsed_v1',
  dataTour = 'op-checklist',
  onReplayTour,
}: SetupChecklistProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(storageKey) === 'true') setCollapsed(true);
    } catch {
      // ignore storage access issues
    }
  }, [storageKey]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(storageKey, String(next));
      } catch {
        // ignore storage access issues
      }
      return next;
    });
  };

  const completedCount = steps.filter((step) => step.complete).length;
  const total = steps.length;
  const allComplete = total > 0 && completedCount === total;
  const progressPercent = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  if (collapsed) {
    return (
      <div data-tour={dataTour} className="fixed bottom-20 right-4 z-[60] sm:bottom-4 sm:right-24">
        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex items-center gap-2 rounded-full border bg-background px-3 py-2 text-[10px] font-black uppercase tracking-wide text-foreground shadow-xl transition hover:border-primary/40 hover:bg-primary/5"
          aria-label={`Expand ${title}`}
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
          </span>
          <ListChecks className="h-3.5 w-3.5 text-primary" />
          Setup {completedCount}/{total}
        </button>
      </div>
    );
  }

  return (
    <div
      data-tour={dataTour}
      className="fixed bottom-20 right-4 z-[60] w-[320px] max-w-[calc(100vw-2rem)] sm:bottom-4 sm:right-24"
    >
      <div className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b bg-primary/5 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <ListChecks className="h-3.5 w-3.5 shrink-0 text-primary" />
              <p className="truncate text-[10px] font-black uppercase tracking-[0.12em] text-foreground">{title}</p>
            </div>
            <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">{description}</p>
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={`Collapse ${title}`}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="border-b px-3.5 py-2.5">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {allComplete ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-primary" />
              )}
              {allComplete ? 'Setup complete' : `${completedCount} of ${total} steps complete`}
            </span>
            <span className={cn('font-mono', allComplete ? 'text-emerald-600' : 'text-primary')}>
              {progressPercent}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                allComplete ? 'bg-emerald-600' : 'bg-primary',
              )}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="max-h-[45vh] overflow-y-auto px-1.5 py-1.5">
          <ol className="space-y-0.5">
            {steps.map((step) => (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={step.onClick}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/60',
                    step.complete && 'bg-emerald-50/40 dark:bg-emerald-950/10',
                  )}
                >
                  {step.complete ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        'block text-[11px] font-bold leading-snug',
                        step.complete ? 'text-muted-foreground line-through' : 'text-foreground',
                      )}
                    >
                      {step.title}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                      {step.description}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 self-center rounded px-1.5 py-0.5 text-[9px] font-black uppercase',
                      step.complete ? 'text-emerald-700 dark:text-emerald-300' : 'bg-primary/10 text-primary',
                    )}
                  >
                    {step.complete ? 'Done' : step.actionLabel}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        {onReplayTour && (
          <div className="border-t bg-muted/20 px-3.5 py-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReplayTour}
              className="h-7 w-full gap-1.5 text-[10px] font-bold uppercase tracking-wide"
            >
              <RotateCcw className="h-3 w-3" />
              Replay walkthrough
              <ChevronUp className="ml-auto h-3 w-3 opacity-50" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
