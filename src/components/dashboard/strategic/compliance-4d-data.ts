import type { Campus, Submission, Unit } from '@/lib/types';
import { submissionTypes } from '@/lib/constants';
import { normalizeReportType } from '@/lib/utils';

export type SkylineFrame = {
  key: string;
  label: string;
  year: number;
  cycleId: 'first' | 'final';
  averageRate: number;
  totalCompleted: number;
  totalExpected: number;
  /** [campusIndex, reportIndex, completionRate, completedCount, expectedCount] */
  bars: Array<[number, number, number, number, number]>;
};

export type SkylineDataset = {
  campusLabels: string[];
  campusIds: string[];
  reportLabels: string[];
  reportTypes: string[];
  frames: SkylineFrame[];
};

const SHORT_REPORT_LABELS: Record<string, string> = {
  'SWOT Analysis': 'SWOT',
  'Needs and Expectation of Interested Parties': 'Interested Parties',
  'Operational Plan': 'Op. Plan',
  'Quality Objectives Monitoring': 'QOM',
  'Risk and Opportunity Registry': 'Risk Registry',
  'Risk and Opportunity Action Plan': 'ROAP',
};

export function shortenCampusName(name: string): string {
  return name
    .replace(/^SITE\s*\d+\s*[-–—]\s*/i, '')
    .replace(/\s*CAMPUS$/i, '')
    .trim();
}

export function getSkylineBarColor(rate: number): string {
  if (rate <= 0) return '#94a3b8'; // Slate (No Data)
  if (rate >= 80) return '#1B6535'; // RSU Forest Green (On Track)
  if (rate >= 50) return '#D4AF37'; // RSU Brass Gold (Developing)
  return '#BE123C'; // Crimson (Needs Action)
}

export function getSkylineStatusLabel(rate: number): string {
  if (rate <= 0) return 'No Data';
  if (rate >= 80) return 'On Track';
  if (rate >= 50) return 'Developing';
  return 'Needs Action';
}

/**
 * Builds a 4D dataset:
 *   X = Campus
 *   Y = EOMS Document Type
 *   Z = Completion % (0–100)
 *   T = Year × Cycle timeline frame
 */
export function buildCompliance4DDataset({
  campuses,
  units,
  submissions,
  fallbackYear,
}: {
  campuses: Campus[];
  units: Unit[];
  submissions: Submission[];
  fallbackYear: number;
}): SkylineDataset {
  const sortedCampuses = [...campuses].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const campusIds = sortedCampuses.map((c) => c.id);
  const campusLabels = sortedCampuses.map((c) => shortenCampusName(c.name || c.id));
  const reportTypes = [...submissionTypes];
  const reportLabels = reportTypes.map((t) => SHORT_REPORT_LABELS[t] || t);

  // Expected unit count per campus (fallback to 1 so division is always safe)
  const expectedUnitsByCampus = new Map<string, number>();
  sortedCampuses.forEach((campus) => {
    const unitCount = units.filter((u) => u.campusIds?.includes(campus.id)).length;
    expectedUnitsByCampus.set(campus.id, Math.max(1, unitCount));
  });

  // Derive timeline years from real submissions, always including fallbackYear
  const yearsSet = new Set<number>([fallbackYear]);
  submissions.forEach((s) => {
    const yr = Number(s.year);
    if (Number.isInteger(yr) && yr >= 2020 && yr <= 2100) {
      yearsSet.add(yr);
    }
  });
  const sortedYears = Array.from(yearsSet).sort((a, b) => a - b);

  // Only count non-draft submissions (submitted or approved)
  const validSubmissions = submissions.filter((s) => {
    if (s.isDraft === true) return false;
    const status = (s.statusId || '').toLowerCase();
    return status === 'approved' || status === 'submitted' || status === 'awaiting approval';
  });

  const frames: SkylineFrame[] = [];
  for (const year of sortedYears) {
    for (const cycleId of ['first', 'final'] as const) {
      const cycleLabel = cycleId === 'first' ? 'First' : 'Final';
      const frameSubs = validSubmissions.filter(
        (s) => Number(s.year) === year && String(s.cycleId).toLowerCase() === cycleId,
      );

      // Unique unit IDs that submitted each (campusId, normalizedReportType)
      const submittedUnitsMap = new Map<string, Set<string>>();
      frameSubs.forEach((sub) => {
        const key = `${sub.campusId}::${normalizeReportType(sub.reportType || '')}`;
        let set = submittedUnitsMap.get(key);
        if (!set) {
          set = new Set<string>();
          submittedUnitsMap.set(key, set);
        }
        if (sub.unitId) set.add(sub.unitId);
      });

      const bars: Array<[number, number, number, number, number]> = [];
      let totalCompleted = 0;
      let totalExpected = 0;

      sortedCampuses.forEach((campus, cIdx) => {
        const expected = expectedUnitsByCampus.get(campus.id) || 1;
        reportTypes.forEach((reportType, rIdx) => {
          const completed = submittedUnitsMap.get(`${campus.id}::${normalizeReportType(reportType)}`)?.size || 0;
          const clampedCompleted = Math.min(completed, expected);
          const rate = Math.round((clampedCompleted / expected) * 100);
          bars.push([cIdx, rIdx, rate, clampedCompleted, expected]);
          totalCompleted += clampedCompleted;
          totalExpected += expected;
        });
      });

      const averageRate = totalExpected > 0 ? Math.round((totalCompleted / totalExpected) * 100) : 0;

      frames.push({
        key: `${year}-${cycleId}`,
        label: `${year} · ${cycleLabel}`,
        year,
        cycleId,
        averageRate,
        totalCompleted,
        totalExpected,
        bars,
      });
    }
  }

  return {
    campusLabels,
    campusIds,
    reportLabels,
    reportTypes,
    frames,
  };
}
