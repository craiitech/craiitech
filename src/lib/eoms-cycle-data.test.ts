import { describe, expect, it } from 'vitest';
import { getEomsPlanDataIds, resolveCurrentSubmissionCycle } from './eoms-cycle-data';
import type { Cycle } from './types';

describe('getEomsPlanDataIds', () => {
  it('uses only First Cycle data in the First Cycle', () => {
    expect(getEomsPlanDataIds(2026, 'first', 'unit-1')).toEqual(['op_2026_first_unit-1', '2026-unit-1-first']);
  });

  it('loads First Cycle baseline and Final Cycle updates in the Final Cycle', () => {
    expect(getEomsPlanDataIds(2026, 'final', 'unit-1')).toEqual([
      'op_2026_first_unit-1',
      '2026-unit-1-first',
      'op_2026_final_unit-1',
      '2026-unit-1-final',
    ]);
  });

  it('returns no plan IDs before a unit is selected', () => {
    expect(getEomsPlanDataIds(2026, 'final', '')).toEqual([]);
  });
});

describe('resolveCurrentSubmissionCycle', () => {
  const sampleCycles: Cycle[] = [
    {
      id: 'c-2026-first',
      name: 'first',
      year: 2026,
      startDate: new Date('2026-06-01T00:00:00Z'),
      endDate: new Date('2026-07-15T00:00:00Z'),
    },
    {
      id: 'c-2026-final',
      name: 'final',
      year: 2026,
      startDate: new Date('2026-11-01T00:00:00Z'),
      endDate: new Date('2026-12-15T00:00:00Z'),
    },
  ];

  it('selects the active cycle when now is inside its submission window', () => {
    const result = resolveCurrentSubmissionCycle(sampleCycles, new Date('2026-06-20T10:00:00Z'));

    expect(result.hasConfiguredCycle).toBe(true);
    expect(result.cycleLabel).toBe('1st Cycle AY 2026');
    expect(result.cycleName).toBe('first');
    expect(result.year).toBe(2026);
    expect(result.deadlineText).toBe('July 15, 2026');
    expect(result.questionText).toBe(
      'Are you submitting the EOMS Documents for 1st Cycle AY 2026 (Deadline: July 15, 2026)?',
    );
    expect(result.statusText).toContain('currently open');
  });

  it('selects the next upcoming cycle when between windows', () => {
    const result = resolveCurrentSubmissionCycle(sampleCycles, new Date('2026-09-01T10:00:00Z'));

    expect(result.hasConfiguredCycle).toBe(true);
    expect(result.cycleLabel).toBe('Final Cycle AY 2026');
    expect(result.cycleName).toBe('final');
    expect(result.deadlineText).toBe('December 15, 2026');
    expect(result.statusText).toContain('Upcoming submission window');
  });

  it('falls back to the most recent cycle when all configured deadlines have passed', () => {
    const result = resolveCurrentSubmissionCycle(sampleCycles, new Date('2027-02-01T10:00:00Z'));

    expect(result.hasConfiguredCycle).toBe(true);
    expect(result.cycleLabel).toBe('Final Cycle AY 2026');
    expect(result.deadlineText).toBe('December 15, 2026');
    expect(result.statusText).toContain('has passed');
  });

  it('parses Firestore Timestamp-like objects and submissionStartDate overrides', () => {
    const tsCycles: Cycle[] = [
      {
        id: 'c-ts',
        name: 'final',
        year: 2026,
        startDate: { seconds: Math.floor(new Date('2026-10-01T00:00:00Z').getTime() / 1000) },
        submissionStartDate: { toDate: () => new Date('2026-11-10T00:00:00Z') },
        endDate: { seconds: Math.floor(new Date('2026-12-20T00:00:00Z').getTime() / 1000) },
      },
    ];

    const result = resolveCurrentSubmissionCycle(tsCycles, new Date('2026-11-28T08:00:00Z'));

    expect(result.hasConfiguredCycle).toBe(true);
    expect(result.cycleLabel).toBe('Final Cycle AY 2026');
    expect(result.deadlineText).toBe('December 20, 2026');
    expect(result.statusText).toContain('currently open');
  });

  it('returns a safe fallback when no cycles are configured', () => {
    const result = resolveCurrentSubmissionCycle([], new Date('2026-11-28T08:00:00Z'));

    expect(result.hasConfiguredCycle).toBe(false);
    expect(result.cycleLabel).toBe('Final Cycle AY 2026');
    expect(result.deadlineText).toBe('No deadline set yet');
    expect(result.questionText).toBe(
      'Are you submitting the EOMS Documents for Final Cycle AY 2026 (No deadline set yet)?',
    );
  });
});
