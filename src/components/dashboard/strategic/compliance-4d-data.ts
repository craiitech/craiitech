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

export type BarTimelinePoint = {
  key: string;
  label: string;
  rate: number;
  completed: number;
  expected: number;
};

export type CampusArcNode = {
  campusIndex: number;
  campusId: string;
  label: string;
  isHub: boolean;
  x: number;
  y: number;
  rate: number;
  completed: number;
  expected: number;
  color: string;
  statusLabel: string;
};

export type CampusArcLink = {
  fromIndex: number;
  toIndex: number;
  fromCoords: [number, number, number];
  toCoords: [number, number, number];
  rate: number;
  color: string;
  label: string;
};

export type CampusArcNetwork = {
  hubIndex: number;
  nodes: CampusArcNode[];
  links: CampusArcLink[];
};

/**
 * Extracts the cycle-over-cycle compliance timeline for a single (campus, report) slot
 * so the click-to-inspect drawer can show real historical progression and deltas.
 */
export function getBarTimelineSeries(
  dataset: SkylineDataset,
  campusIndex: number,
  reportIndex: number,
): BarTimelinePoint[] {
  return dataset.frames.map((frame) => {
    const match = frame.bars.find(([c, r]) => c === campusIndex && r === reportIndex);
    return {
      key: frame.key,
      label: frame.label,
      rate: match ? match[2] : 0,
      completed: match ? match[3] : 0,
      expected: match ? match[4] : 0,
    };
  });
}

/**
 * Generates SVG polyline and area paths for the timeline density sparkline.
 */
export function getSparklinePaths(
  values: number[],
  width = 320,
  height = 38,
): { linePath: string; areaPath: string; points: Array<{ x: number; y: number; value: number }> } {
  if (values.length === 0) {
    return { linePath: '', areaPath: '', points: [] };
  }
  const padX = 6;
  const padY = 5;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);
  const stepX = values.length > 1 ? innerW / (values.length - 1) : 0;

  const points = values.map((raw, i) => {
    const value = Math.max(0, Math.min(100, raw));
    const x = values.length > 1 ? padX + i * stepX : width / 2;
    const y = padY + innerH - (value / 100) * innerH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), value };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const first = points[0];
  const last = points[points.length - 1];
  const baseY = height - padY;
  const areaPath = `${linePath} L${last.x},${baseY} L${first.x},${baseY} Z`;

  return { linePath, areaPath, points };
}

/**
 * Builds a Shopify-BFCM-style glowing archipelago hub-and-arc network for the active cycle.
 * Positions the Main Campus at the hub (0, 0) and distributes satellite campuses in a
 * clean radial ring so animated 3D light arcs never overlap unpredictably.
 */
export function buildCampusArcNetwork(dataset: SkylineDataset, frame: SkylineFrame | undefined): CampusArcNetwork {
  const count = dataset.campusLabels.length;
  if (count === 0) {
    return { hubIndex: 0, nodes: [], links: [] };
  }

  const detectedHub = dataset.campusLabels.findIndex((lbl) => /main|odiongan/i.test(lbl));
  const hubIndex = detectedHub >= 0 ? detectedHub : 0;

  const satelliteIndices = dataset.campusLabels.map((_, i) => i).filter((i) => i !== hubIndex);
  const radius = 58;

  const nodes: CampusArcNode[] = dataset.campusLabels.map((label, cIdx) => {
    const campusBars = frame ? frame.bars.filter(([c]) => c === cIdx) : [];
    const completed = campusBars.reduce((acc, b) => acc + b[3], 0);
    const expected = campusBars.reduce((acc, b) => acc + b[4], 0);
    const rate = expected > 0 ? Math.round((completed / expected) * 100) : 0;

    let x = 0;
    let y = 0;
    const isHub = cIdx === hubIndex;
    if (!isHub) {
      const satPos = satelliteIndices.indexOf(cIdx);
      const angle = (satPos / Math.max(1, satelliteIndices.length)) * Math.PI * 2 - Math.PI / 2;
      x = Number((Math.cos(angle) * radius).toFixed(1));
      y = Number((Math.sin(angle) * radius).toFixed(1));
    }

    return {
      campusIndex: cIdx,
      campusId: dataset.campusIds[cIdx] || String(cIdx),
      label,
      isHub,
      x,
      y,
      rate,
      completed,
      expected,
      color: getSkylineBarColor(rate),
      statusLabel: getSkylineStatusLabel(rate),
    };
  });

  const hubNode = nodes[hubIndex];
  const links: CampusArcLink[] = nodes
    .filter((n) => !n.isHub)
    .map((sat) => ({
      fromIndex: hubIndex,
      toIndex: sat.campusIndex,
      fromCoords: [hubNode.x, hubNode.y, Math.max(8, hubNode.rate * 0.45)],
      toCoords: [sat.x, sat.y, Math.max(6, sat.rate * 0.45)],
      rate: sat.rate,
      color: sat.color,
      label: `${hubNode.label} ↔ ${sat.label}`,
    }));

  return { hubIndex, nodes, links };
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
