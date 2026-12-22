'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';

import {
  LEDGER_EASE,
  INDEX_DETENT,
  REGISTER_TIMING,
  STAGGER_CAP,
  getCappedStaggerDelay,
  getStepSlideOffset,
} from './motion-tokens';

export { LEDGER_EASE, INDEX_DETENT, REGISTER_TIMING, STAGGER_CAP, getCappedStaggerDelay, getStepSlideOffset };

/**
 * PageSheet: Crisp micro-settle for non-print views (4-6px shift, 180ms).
 */
export function PageSheet({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18, ease: LEDGER_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * LedgerRule: 2px hairline accent rule that draws left-to-right on mount.
 */
export function LedgerRule({ className = '' }: { className?: string }) {
  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: REGISTER_TIMING.rule, ease: LEDGER_EASE }}
      style={{ transformOrigin: 'left center' }}
      className={`h-[2px] w-full bg-primary/40 print:transform-none ${className}`}
    />
  );
}

/**
 * RegisterGrid / RegisterRow: Restrained stagger capped at the first 8 items.
 */
export function RegisterGrid({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

export function RegisterRow({
  children,
  index = 0,
  className = '',
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: REGISTER_TIMING.panel,
        delay: getCappedStaggerDelay(index),
        ease: LEDGER_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * LedgerNumber: Tabular-nums counter that animates on initial mount or explicit scopeKey change
 * (e.g., year/campus switch) — never replays from 0 on live Firestore updates.
 */
export function LedgerNumber({
  value,
  scopeKey,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}: {
  value: number;
  scopeKey?: string | number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const lastAnimatedScopeRef = useRef<string | number | null>(null);
  const currentValueRef = useRef<number>(safeTarget);

  useEffect(() => {
    currentValueRef.current = displayValue;
  }, [displayValue]);

  useEffect(() => {
    const scope = scopeKey ?? '__mount__';
    if (prefersReduced) {
      setDisplayValue(safeTarget);
      lastAnimatedScopeRef.current = scope;
      return;
    }

    const shouldAnimateFromZero = lastAnimatedScopeRef.current !== scope;
    lastAnimatedScopeRef.current = scope;

    const from = shouldAnimateFromZero ? 0 : currentValueRef.current;
    if (from === safeTarget) return;

    const controls = animate(from, safeTarget, {
      duration: shouldAnimateFromZero ? REGISTER_TIMING.counter : REGISTER_TIMING.panel,
      ease: LEDGER_EASE,
      onUpdate: (latest) => setDisplayValue(latest),
    });

    return () => controls.stop();
  }, [safeTarget, scopeKey, prefersReduced]);

  const formatted =
    decimals > 0
      ? displayValue.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(displayValue).toLocaleString();

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * StampBadge: Crisp AnimatePresence wrapper for morphing status labels.
 */
export function StampBadge({
  statusKey,
  children,
  className = '',
}: {
  statusKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={statusKey}
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.94 }}
        transition={{ duration: REGISTER_TIMING.micro, ease: LEDGER_EASE }}
        className={`inline-flex ${className}`}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

/**
 * StepSlide: Directional horizontal settle for multi-step wizards.
 */
export function StepSlide({
  stepKey,
  direction = 1,
  children,
  className = '',
}: {
  stepKey: string | number;
  direction?: number;
  children: React.ReactNode;
  className?: string;
}) {
  const { enter, exit } = getStepSlideOffset(direction);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={stepKey}
        initial={{ opacity: 0, x: enter }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: exit }}
        transition={{ duration: 0.2, ease: LEDGER_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
