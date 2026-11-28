import type { Cycle } from './types';

export type EomsCycle = 'first' | 'final';

export interface ResolvedSubmissionCycle {
  cycleLabel: string;
  year: number;
  cycleName: EomsCycle;
  deadlineText: string;
  statusText: string;
  questionText: string;
  hasConfiguredCycle: boolean;
}

function parseCycleDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    const parsed = (value as { toDate: () => Date }).toDate();
    return parsed instanceof Date && !Number.isNaN(parsed.getTime()) ? parsed : null;
  }
  if (typeof (value as { seconds?: number }).seconds === 'number') {
    const parsed = new Date((value as { seconds: number }).seconds * 1000);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(value as string | number);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatCycleDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function formatCycleName(name: EomsCycle): string {
  return name === 'first' ? '1st Cycle' : 'Final Cycle';
}

export function resolveCurrentSubmissionCycle(
  cycles: Cycle[] | null | undefined,
  now: Date = new Date(),
): ResolvedSubmissionCycle {
  const normalizedCycles = (cycles ?? [])
    .filter((cycle): cycle is Cycle => Boolean(cycle && (cycle.name === 'first' || cycle.name === 'final')))
    .map((cycle) => {
      const start = parseCycleDate(cycle.submissionStartDate ?? cycle.startDate);
      const end = parseCycleDate(cycle.endDate);
      const endInclusiveMs = end
        ? new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999).getTime()
        : null;
      return {
        cycle,
        start,
        end,
        startMs: start ? start.getTime() : null,
        endInclusiveMs,
      };
    });

  if (normalizedCycles.length === 0) {
    const fallbackYear = now.getFullYear();
    const fallbackCycle: EomsCycle = now.getMonth() < 6 ? 'first' : 'final';
    const cycleLabel = `${formatCycleName(fallbackCycle)} AY ${fallbackYear}`;
    return {
      cycleLabel,
      year: fallbackYear,
      cycleName: fallbackCycle,
      deadlineText: 'No deadline set yet',
      statusText: 'No active submission cycle has been configured in Settings yet.',
      questionText: `Are you submitting the EOMS Documents for ${cycleLabel} (No deadline set yet)?`,
      hasConfiguredCycle: false,
    };
  }

  const nowMs = now.getTime();

  // 1. Prefer a cycle whose window currently encompasses `now`.
  const active = normalizedCycles
    .filter((item) => {
      if (item.startMs !== null && item.endInclusiveMs !== null) {
        return nowMs >= item.startMs && nowMs <= item.endInclusiveMs;
      }
      if (item.endInclusiveMs !== null) {
        return nowMs <= item.endInclusiveMs;
      }
      return false;
    })
    .sort((a, b) => (a.endInclusiveMs ?? Number.MAX_SAFE_INTEGER) - (b.endInclusiveMs ?? Number.MAX_SAFE_INTEGER))[0];

  // 2. Otherwise pick the earliest upcoming cycle whose start or deadline is in the future.
  const upcoming = !active
    ? normalizedCycles
        .filter(
          (item) =>
            (item.startMs !== null && item.startMs > nowMs) ||
            (item.endInclusiveMs !== null && item.endInclusiveMs >= nowMs),
        )
        .sort((a, b) => {
          const aRef = a.startMs ?? a.endInclusiveMs ?? Number.MAX_SAFE_INTEGER;
          const bRef = b.startMs ?? b.endInclusiveMs ?? Number.MAX_SAFE_INTEGER;
          return aRef - bRef;
        })[0]
    : undefined;

  // 3. Otherwise fall back to the most recent configured cycle.
  const latest =
    active ??
    upcoming ??
    [...normalizedCycles].sort((a, b) => {
      const yearDiff = Number(b.cycle.year) - Number(a.cycle.year);
      if (yearDiff !== 0) return yearDiff;
      const bEnd = b.endInclusiveMs ?? 0;
      const aEnd = a.endInclusiveMs ?? 0;
      if (bEnd !== aEnd) return bEnd - aEnd;
      if (b.cycle.name !== a.cycle.name) return b.cycle.name === 'final' ? 1 : -1;
      return 0;
    })[0];

  const cycleLabel = `${formatCycleName(latest.cycle.name)} AY ${latest.cycle.year}`;
  const deadlineText = latest.end ? formatCycleDate(latest.end) : 'No deadline set yet';

  let statusText: string;
  if (active) {
    statusText = latest.end
      ? `Submission window is currently open until ${deadlineText}.`
      : 'Submission window is currently open.';
  } else if (upcoming) {
    statusText = upcoming.start
      ? `Upcoming submission window opens on ${formatCycleDate(upcoming.start)}${latest.end ? ` (deadline: ${deadlineText})` : ''}.`
      : `Upcoming submission deadline is ${deadlineText}.`;
  } else {
    statusText = latest.end
      ? `The submission deadline (${deadlineText}) has passed.`
      : 'No deadline is configured for this cycle.';
  }

  return {
    cycleLabel,
    year: Number(latest.cycle.year),
    cycleName: latest.cycle.name,
    deadlineText,
    statusText,
    questionText: `Are you submitting the EOMS Documents for ${cycleLabel} (Deadline: ${deadlineText})?`,
    hasConfiguredCycle: true,
  };
}

export function getEomsPlanDataIds(year: number, cycle: EomsCycle, unitId: string): string[] {
  if (!unitId) return [];

  const cycles: EomsCycle[] = cycle === 'final' ? ['first', 'final'] : ['first'];
  return cycles.flatMap((cycleId) => [`op_${year}_${cycleId}_${unitId}`, `${year}-${unitId}-${cycleId}`]);
}
