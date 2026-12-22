import { describe, expect, it } from 'vitest';
import { INDEX_DETENT, LEDGER_EASE, STAGGER_CAP, getCappedStaggerDelay, getStepSlideOffset } from './motion-tokens';

describe('motion-primitives tokens and helpers', () => {
  it('uses institutional non-bouncy easing and detent spring tokens', () => {
    expect(LEDGER_EASE).toEqual([0.16, 1, 0.3, 1]);
    expect(INDEX_DETENT.type).toBe('spring');
    expect(INDEX_DETENT.damping).toBeGreaterThanOrEqual(40);
  });

  it('caps stagger delays at STAGGER_CAP so large lists never stall', () => {
    expect(getCappedStaggerDelay(0)).toBe(0);
    expect(getCappedStaggerDelay(3, 0.025)).toBe(0.075);
    expect(getCappedStaggerDelay(50, 0.025)).toBe(STAGGER_CAP * 0.025);
    expect(getCappedStaggerDelay(-2)).toBe(0);
  });

  it('computes directional step slide offsets cleanly', () => {
    expect(getStepSlideOffset(1)).toEqual({ enter: 18, exit: -18 });
    expect(getStepSlideOffset(-1)).toEqual({ enter: -18, exit: 18 });
  });
});
