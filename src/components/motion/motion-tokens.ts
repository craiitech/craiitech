/**
 * RSU UAQA "Archival Register" Motion Tokens & Pure Helpers
 * Designed for crisp, binder-tab institutional mechanics — zero bouncy overshoot.
 */
export const LEDGER_EASE = [0.16, 1, 0.3, 1] as const;

export const INDEX_DETENT = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 42,
  mass: 0.7,
};

export const REGISTER_TIMING = {
  micro: 0.16,
  panel: 0.22,
  rule: 0.28,
  counter: 0.45,
} as const;

export const STAGGER_CAP = 8;

export function getCappedStaggerDelay(index: number, stepSeconds = 0.025, cap = STAGGER_CAP): number {
  const safeIndex = Math.max(0, Math.min(index, cap));
  return Number((safeIndex * stepSeconds).toFixed(4));
}

export function getStepSlideOffset(direction: number): { enter: number; exit: number } {
  const dir = direction >= 0 ? 1 : -1;
  return { enter: dir * 18, exit: dir * -18 };
}
