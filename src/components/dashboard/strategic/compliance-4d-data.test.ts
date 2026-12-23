import { describe, expect, it } from 'vitest';
import type { Campus, Submission, Unit } from '@/lib/types';
import {
  buildCampusArcNetwork,
  buildCompliance4DDataset,
  getBarTimelineSeries,
  getSkylineBarColor,
  getSkylineStatusLabel,
  getSparklinePaths,
  shortenCampusName,
} from './compliance-4d-data';

describe('compliance-4d-data builder', () => {
  it('shortens campus names cleanly for 3D axis labels', () => {
    expect(shortenCampusName('SITE 1 - MAIN CAMPUS')).toBe('MAIN');
    expect(shortenCampusName('San Agustin Campus')).toBe('San Agustin');
  });

  it('maps completion percentages to RSU institutional colors and labels', () => {
    expect(getSkylineBarColor(0)).toBe('#94a3b8');
    expect(getSkylineStatusLabel(0)).toBe('No Data');
    expect(getSkylineBarColor(35)).toBe('#BE123C');
    expect(getSkylineStatusLabel(35)).toBe('Needs Action');
    expect(getSkylineBarColor(65)).toBe('#D4AF37');
    expect(getSkylineStatusLabel(65)).toBe('Developing');
    expect(getSkylineBarColor(92)).toBe('#1B6535');
    expect(getSkylineStatusLabel(92)).toBe('On Track');
  });

  it('builds 4D timeline frames across years and cycles while excluding drafts', () => {
    const campuses = [{ id: 'c1', name: 'SITE 1 - MAIN CAMPUS' }] as Campus[];
    const units = [
      { id: 'u1', name: 'Unit 1', campusIds: ['c1'] },
      { id: 'u2', name: 'Unit 2', campusIds: ['c1'] },
    ] as unknown as Unit[];
    const submissions = [
      {
        id: 's1',
        campusId: 'c1',
        unitId: 'u1',
        year: 2025,
        cycleId: 'first',
        statusId: 'approved',
        reportType: 'SWOT Analysis',
        isDraft: false,
      },
      {
        id: 's2',
        campusId: 'c1',
        unitId: 'u2',
        year: 2025,
        cycleId: 'first',
        statusId: 'submitted',
        reportType: 'SWOT Analysis',
        isDraft: true, // Draft must be excluded
      },
    ] as unknown as Submission[];

    const dataset = buildCompliance4DDataset({
      campuses,
      units,
      submissions,
      fallbackYear: 2026,
    });

    expect(dataset.campusLabels).toEqual(['MAIN']);
    expect(dataset.frames.map((f) => f.key)).toEqual(['2025-first', '2025-final', '2026-first', '2026-final']);

    const first2025 = dataset.frames[0];
    // SWOT Analysis is index 0 -> 1 of 2 units completed = 50%
    expect(first2025.bars[0]).toEqual([0, 0, 50, 1, 2]);
  });

  it('extracts bar timeline series across all frames for the inspector drawer', () => {
    const campuses = [{ id: 'c1', name: 'SITE 1 - MAIN CAMPUS' }] as Campus[];
    const units = [{ id: 'u1', name: 'Unit 1', campusIds: ['c1'] }] as unknown as Unit[];
    const submissions = [
      {
        id: 's1',
        campusId: 'c1',
        unitId: 'u1',
        year: 2025,
        cycleId: 'first',
        statusId: 'approved',
        reportType: 'SWOT Analysis',
        isDraft: false,
      },
    ] as unknown as Submission[];

    const dataset = buildCompliance4DDataset({ campuses, units, submissions, fallbackYear: 2025 });
    const series = getBarTimelineSeries(dataset, 0, 0);
    expect(series).toHaveLength(2);
    expect(series[0].rate).toBe(100);
    expect(series[1].rate).toBe(0);
  });

  it('builds a radial campus arc network centered on Main Campus', () => {
    const campuses = [
      { id: 'c2', name: 'San Agustin Campus' },
      { id: 'c1', name: 'SITE 1 - MAIN CAMPUS' },
      { id: 'c3', name: 'Cajidiocan Campus' },
    ] as Campus[];
    const units = [
      { id: 'u1', name: 'U1', campusIds: ['c1'] },
      { id: 'u2', name: 'U2', campusIds: ['c2'] },
      { id: 'u3', name: 'U3', campusIds: ['c3'] },
    ] as unknown as Unit[];
    const submissions = [
      {
        id: 's1',
        campusId: 'c1',
        unitId: 'u1',
        year: 2026,
        cycleId: 'first',
        statusId: 'approved',
        reportType: 'SWOT Analysis',
        isDraft: false,
      },
    ] as unknown as Submission[];

    const dataset = buildCompliance4DDataset({ campuses, units, submissions, fallbackYear: 2026 });
    const network = buildCampusArcNetwork(dataset, dataset.frames[0]);
    expect(network.nodes).toHaveLength(3);
    expect(network.nodes[network.hubIndex].label).toBe('MAIN');
    expect(network.links).toHaveLength(2);
    expect(network.links.every((l) => l.fromIndex === network.hubIndex)).toBe(true);
  });

  it('generates valid SVG sparkline paths for timeline density', () => {
    const { linePath, areaPath, points } = getSparklinePaths([20, 60, 80, 40], 200, 40);
    expect(points).toHaveLength(4);
    expect(linePath.startsWith('M')).toBe(true);
    expect(areaPath.endsWith('Z')).toBe(true);
    expect(getSparklinePaths([]).points).toEqual([]);
  });
});
