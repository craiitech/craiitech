'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Award,
  GraduationCap,
  TriangleAlert,
  ListChecks,
  Zap,
  CheckCircle2,
  Clock,
  TrendingUp,
  Building,
  Flame,
  ShieldCheck,
  Calendar,
  AlertTriangle,
  ArrowUpRight,
  TrendingDown,
  ShieldAlert,
  Info,
} from 'lucide-react';
import type {
  Submission,
  Risk,
  CorrectiveActionRequest,
  ProgramComplianceRecord,
  AcademicProgram,
  AuditSchedule,
  Unit,
  Campus,
  Cycle,
} from '@/lib/types';
import { getChedCopcCategory } from '@/lib/ched-monitoring';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn, isCycleActive, isProgramInUnit, UNIT_CODES } from '@/lib/utils';
import { TOTAL_REPORTS_PER_CYCLE } from '@/lib/constants';
import { AiExecutiveBriefing } from '@/components/ai/ai-executive-briefing';
import { isAaccupAccredited } from '@/lib/aaccup-coverage';

interface ExecutiveOverviewProps {
  submissions: Submission[] | null;
  risks: Risk[] | null;
  cars: CorrectiveActionRequest[] | null;
  allCompliances: ProgramComplianceRecord[] | null;
  academicPrograms: AcademicProgram[] | null;
  schedules: AuditSchedule[] | null;
  units: Unit[] | null;
  campuses: Campus[] | null;
  cycles?: Cycle[] | null;
  selectedYear: number;
  scope?: 'university' | 'campus' | 'unit';
  scopeId?: string;
}

export function ExecutiveOverview({
  submissions = [],
  risks = [],
  cars = [],
  allCompliances = [],
  academicPrograms = [],
  schedules = [],
  units = [],
  campuses = [],
  cycles = [],
  selectedYear,
  scope = 'university',
  scopeId,
}: ExecutiveOverviewProps) {
  const [startIndex, setStartIndex] = useState(0);

  // Filter collections by scope
  const {
    scopedSubmissions,
    scopedRisks,
    scopedCars,
    scopedCompliances,
    scopedPrograms,
    scopedSchedules,
    scopedUnits,
  } = useMemo(() => {
    let sub = submissions || [];
    let rsk = risks || [];
    let cr = cars || [];
    let comp = allCompliances || [];
    let prog = academicPrograms || [];
    let sched = schedules || [];
    let unt = units || [];

    if (scope === 'campus' && scopeId) {
      sub = sub.filter((s) => s.campusId === scopeId);
      rsk = rsk.filter((r) => r.campusId === scopeId);
      cr = cr.filter((c) => c.campusId === scopeId);
      comp = comp.filter((c) => c.campusId === scopeId);
      prog = prog.filter((p) => p.campusId === scopeId);
      sched = sched.filter((s) => s.campusId === scopeId);
      unt = unt.filter((u) => u.campusIds?.includes(scopeId));
    } else if (scope === 'unit' && scopeId) {
      sub = sub.filter((s) => s.unitId === scopeId);
      rsk = rsk.filter((r) => r.unitId === scopeId);
      cr = cr.filter((c) => c.unitId === scopeId);
      prog = prog.filter((p) => isProgramInUnit(p, scopeId, unt));
      const progIds = new Set(prog.map((p) => p.id));
      const currentUnit = unt.find((u) => u.id === scopeId || u.name === scopeId);
      const unitCode = currentUnit?.name ? UNIT_CODES[currentUnit.name] : null;
      comp = comp.filter((c) => {
        if (progIds.has(c.programId)) return true;
        if (c.unitId === scopeId || c.programId === scopeId) return true;
        if (currentUnit && (c.unitId === currentUnit.id || c.unitId === currentUnit.name)) return true;
        if (unitCode && c.unitId?.toUpperCase() === unitCode.toUpperCase()) return true;
        return false;
      });
      sched = sched.filter((s) => s.targetId === scopeId);
      unt = unt.filter((u) => u.id === scopeId);
    }
    return {
      scopedSubmissions: sub,
      scopedRisks: rsk,
      scopedCars: cr,
      scopedCompliances: comp,
      scopedPrograms: prog,
      scopedSchedules: sched,
      scopedUnits: unt,
    };
  }, [submissions, risks, cars, allCompliances, academicPrograms, schedules, units, scope, scopeId]);

  // 1. SUBMISSION COMPLIANCE RATE
  const pendingSubs = useMemo(
    () => scopedSubmissions.filter((s) => Number(s.year) === Number(selectedYear) && s.statusId === 'submitted'),
    [scopedSubmissions, selectedYear],
  );

  const isIqaUnit = useMemo(() => {
    return (
      scope === 'unit' &&
      scopedUnits.some((u) => u.name?.toLowerCase() === 'internal quality audit' || u.name?.toLowerCase() === 'iqa')
    );
  }, [scope, scopedUnits]);

  const nonIqaUnitsForExpected = useMemo(() => {
    return scopedUnits.filter(
      (u) => u.name?.toLowerCase() !== 'internal quality audit' && u.name?.toLowerCase() !== 'iqa',
    );
  }, [scopedUnits]);

  const approvedComboCount = useMemo(() => {
    const yearApproved = scopedSubmissions.filter(
      (s) => Number(s.year) === Number(selectedYear) && s.statusId === 'approved',
    );
    return new Set(yearApproved.map((s) => `${s.unitId}-${s.reportType}-${s.cycleId}`)).size;
  }, [scopedSubmissions, selectedYear]);

  const expectedSubs = useMemo(() => {
    const isFirstActive = isCycleActive('first', selectedYear, cycles);
    const isFinalActive = isCycleActive('final', selectedYear, cycles);

    if (scope === 'unit') {
      if (isIqaUnit) return 0;
      let total = 0;
      if (isFirstActive) {
        const firstRor = scopedSubmissions.find(
          (s) => s.cycleId === 'first' && s.reportType === 'Risk and Opportunity Registry',
        );
        total += TOTAL_REPORTS_PER_CYCLE - (firstRor?.riskRating === 'low' ? 1 : 0);
      }
      if (isFinalActive) {
        const finalRor = scopedSubmissions.find(
          (s) => s.cycleId === 'final' && s.reportType === 'Risk and Opportunity Registry',
        );
        total += TOTAL_REPORTS_PER_CYCLE - (finalRor?.riskRating === 'low' ? 1 : 0);
      }
      return total;
    }

    return (
      nonIqaUnitsForExpected.reduce((total, unit) => {
        const unitSubs = scopedSubmissions.filter(
          (s) => s.unitId === unit.id && Number(s.year) === Number(selectedYear),
        );
        if (isFirstActive) {
          const firstRor = unitSubs.find(
            (s) => s.cycleId === 'first' && s.reportType === 'Risk and Opportunity Registry',
          );
          total += TOTAL_REPORTS_PER_CYCLE - (firstRor?.riskRating === 'low' ? 1 : 0);
        }
        if (isFinalActive) {
          const finalRor = unitSubs.find(
            (s) => s.cycleId === 'final' && s.reportType === 'Risk and Opportunity Registry',
          );
          total += TOTAL_REPORTS_PER_CYCLE - (finalRor?.riskRating === 'low' ? 1 : 0);
        }
        return total;
      }, 0) || 1
    );
  }, [scopedSubmissions, nonIqaUnitsForExpected, scope, isIqaUnit, selectedYear, cycles]);

  const submissionRate = useMemo(
    () => (expectedSubs > 0 ? Math.min(100, Math.round((approvedComboCount / expectedSubs) * 100)) : 0),
    [approvedComboCount, expectedSubs],
  );

  // Filter submissions for the selected year
  const yearSubmissions = useMemo(
    () => scopedSubmissions.filter((s) => Number(s.year) === Number(selectedYear)),
    [scopedSubmissions, selectedYear],
  );

  const approvedSubmissions = useMemo(
    () => yearSubmissions.filter((s) => s.statusId === 'approved'),
    [yearSubmissions],
  );

  // 2. IQA PROGRESS RATE
  const yearSchedules = useMemo(
    () =>
      scopedSchedules.filter((s) => {
        if (!s.scheduledDate) return false;
        const date = s.scheduledDate.toDate ? s.scheduledDate.toDate() : new Date(s.scheduledDate);
        return date.getFullYear() === selectedYear;
      }),
    [scopedSchedules, selectedYear],
  );
  const completedAudits = useMemo(() => yearSchedules.filter((s) => s.status === 'Completed'), [yearSchedules]);
  const inProgressAudits = useMemo(() => yearSchedules.filter((s) => s.status === 'In Progress'), [yearSchedules]);
  const iqaProgressRate = useMemo(
    () =>
      yearSchedules.length > 0 ? Math.min(100, Math.round((completedAudits.length / yearSchedules.length) * 100)) : 0,
    [completedAudits, yearSchedules],
  );

  // 3. CORRECTIVE ACTION REQUEST (CAR) CLOSURE RATE
  const yearCars = useMemo(
    () =>
      scopedCars.filter((c) => {
        if (!c.createdAt) return true;
        const date = c.createdAt.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
        return date.getFullYear() === selectedYear;
      }),
    [scopedCars, selectedYear],
  );
  const closedCars = useMemo(() => yearCars.filter((c) => c.status === 'Closed'), [yearCars]);
  const carResolutionRate = useMemo(
    () => (yearCars.length > 0 ? Math.min(100, Math.round((closedCars.length / yearCars.length) * 100)) : 0),
    [closedCars, yearCars],
  );

  // 4. ACCREDITATION PERFORMANCE RATE (level achievement + mandatory gap closure combined)
  const recommendationsList = useMemo(() => {
    const eligibleProgramIds = new Set(
      scopedPrograms.filter((program) => program.isActive && !program.isNewProgram).map((program) => program.id),
    );
    return scopedCompliances.reduce((acc: any[], c) => {
      if (!eligibleProgramIds.has(c.programId)) return acc;
      c.accreditationRecords?.forEach((ar) => {
        ar.recommendations?.forEach((rec) => {
          if (rec.type !== 'Mandatory') return;
          acc.push({
            ...rec,
            programName: units?.find((u) => u.id === c.programId)?.name || 'Academic Program',
            campusId: c.campusId,
          });
        });
      });
      return acc;
    }, []);
  }, [scopedCompliances, scopedPrograms, units]);
  const closedRecs = useMemo(() => recommendationsList.filter((r) => r.status === 'Closed'), [recommendationsList]);
  const accreditationResolutionRate = useMemo(
    () =>
      recommendationsList.length > 0
        ? Math.min(100, Math.round((closedRecs.length / recommendationsList.length) * 100))
        : 0,
    [closedRecs, recommendationsList],
  );

  // Accreditation Level Achievement Score (per-program level mapped to score)
  const levelScoreMap: Record<string, number> = {
    'Level IV': 100,
    'Level III': 80,
    'Level II': 60,
    'Level I': 40,
    Candidate: 20,
    PSV: 20,
  };
  const accreditationLevelRate = useMemo(() => {
    const scored = scopedPrograms
      .filter((p) => p.isActive && !p.isNewProgram)
      .map((p) => {
        const compliance =
          scopedCompliances.find((c) => c.programId === p.id && c.academicYear === selectedYear) ||
          scopedCompliances.find((c) => c.programId === p.id);
        const records = compliance?.accreditationRecords || [];
        const current = records.find((r) => r.lifecycleStatus === 'Current') || records[records.length - 1];
        const level = current?.level?.trim() || 'Non Accredited';
        if (level.toLowerCase().includes('candidate') || level.includes('PSV')) return 20;
        if (!isAaccupAccredited(p, compliance)) return 0;
        for (const [key, score] of Object.entries(levelScoreMap)) {
          if (level.includes(key) || level === key) return score;
        }
        return 0;
      });
    return scored.length > 0 ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : 0;
  }, [scopedPrograms, scopedCompliances, selectedYear]);

  // Combined Accreditation Rate (50% level achievement + 50% gap closure)
  const accreditationRate = useMemo(() => {
    const hasRecommends = recommendationsList.length > 0;
    const hasPrograms = scopedPrograms.some((p) => p.isActive && !p.isNewProgram);
    if (!hasRecommends && !hasPrograms) return 0;
    if (!hasRecommends) return accreditationLevelRate;
    if (!hasPrograms) return accreditationResolutionRate;
    return Math.round(accreditationLevelRate * 0.5 + accreditationResolutionRate * 0.5);
  }, [accreditationLevelRate, accreditationResolutionRate, recommendationsList, scopedPrograms]);

  // Undergrad vs Graduate breakdown for display
  const accreditationByLevel = useMemo(() => {
    const undergrad: { level: string; count: number }[] = [];
    const graduate: { level: string; count: number }[] = [];
    const levelOrder = ['Level IV', 'Level III', 'Level II', 'Level I', 'Candidate', 'Non Accredited'];
    const countByLevel = (programs: typeof scopedPrograms) => {
      const counts: Record<string, number> = {};
      levelOrder.forEach((l) => (counts[l] = 0));
      programs
        .filter((p) => p.isActive)
        .filter((p) => !p.isNewProgram)
        .forEach((p) => {
          const compliance =
            scopedCompliances.find((c) => c.programId === p.id && c.academicYear === selectedYear) ||
            scopedCompliances.find((c) => c.programId === p.id);
          const records = compliance?.accreditationRecords || [];
          const current = records.find((r) => r.lifecycleStatus === 'Current') || records[records.length - 1];
          const level = current?.level?.trim() || 'Non Accredited';
          let matched = 'Non Accredited';
          if (level.toLowerCase().includes('candidate') || level.includes('PSV')) {
            matched = 'Candidate';
          } else if (isAaccupAccredited(p, compliance)) {
            for (const key of levelOrder) {
              if (level.includes(key) || level === key) {
                matched = key;
                break;
              }
            }
          }
          counts[matched] = (counts[matched] || 0) + 1;
        });
      return levelOrder.map((l) => ({ level: l, count: counts[l] || 0 })).filter((x) => x.count > 0);
    };
    return {
      undergrad: countByLevel(scopedPrograms.filter((p) => p.level === 'Undergraduate' || p.level === 'TVET')),
      graduate: countByLevel(scopedPrograms.filter((p) => p.level === 'Graduate')),
    };
  }, [scopedPrograms, scopedCompliances, selectedYear]);

  // 5. CHED COPC RATE
  const copcCompliant = useMemo(
    () => scopedCompliances.filter((c) => c.ched?.copcStatus === 'With COPC'),
    [scopedCompliances],
  );
  const totalProgramsCount = useMemo(() => scopedPrograms.length, [scopedPrograms]);
  const copcComplianceRate = useMemo(
    () => (totalProgramsCount > 0 ? Math.min(100, Math.round((copcCompliant.length / totalProgramsCount) * 100)) : 0),
    [copcCompliant, totalProgramsCount],
  );

  // 6. RISK MITIGATION RATE
  const yearRisks = useMemo(
    () => scopedRisks.filter((r) => Number(r.year) === Number(selectedYear)),
    [scopedRisks, selectedYear],
  );
  const mitigatedRisks = useMemo(
    () =>
      yearRisks.filter(
        (r) => r.status === 'Closed' || r.preTreatment?.rating === 'low' || r.postTreatment?.rating === 'low',
      ),
    [yearRisks],
  );
  const riskControlRate = useMemo(
    () => (yearRisks.length > 0 ? Math.min(100, Math.round((mitigatedRisks.length / yearRisks.length) * 100)) : 0),
    [mitigatedRisks, yearRisks],
  );

  // COMPOSITE EOMS QUALITY SCORE
  const activeMetrics = useMemo(() => {
    const metrics = [
      {
        name: 'Submission compliance',
        value: submissionRate,
        weight: 0.25,
        color: 'bg-emerald-500',
        active: !isIqaUnit,
      },
      {
        name: 'IQA Audit Progress',
        value: iqaProgressRate,
        weight: 0.2,
        color: 'bg-indigo-500',
        active: yearSchedules.length > 0,
      },
      {
        name: 'CAR Resolution Rate',
        value: carResolutionRate,
        weight: 0.2,
        color: 'bg-rose-500',
        active: yearCars.length > 0,
      },
      {
        name: 'Risk Control Index',
        value: riskControlRate,
        weight: 0.15,
        color: 'bg-amber-500',
        active: yearRisks.length > 0,
      },
      {
        name: 'CHED Program COPC',
        value: copcComplianceRate,
        weight: 0.1,
        color: 'bg-blue-500',
        active: totalProgramsCount > 0,
      },
      {
        name: 'Accreditation Performance',
        value: accreditationRate,
        weight: 0.1,
        color: 'bg-teal-500',
        active: scopedPrograms.filter((p) => p.isActive).length > 0,
      },
    ];
    return metrics.filter((m) => m.active);
  }, [
    submissionRate,
    iqaProgressRate,
    carResolutionRate,
    riskControlRate,
    copcComplianceRate,
    accreditationRate,
    yearSchedules,
    yearCars,
    yearRisks,
    totalProgramsCount,
    scopedPrograms,
    isIqaUnit,
  ]);

  const eomsQualityScore = useMemo(() => {
    const totalWeight = activeMetrics.reduce((sum, m) => sum + m.weight, 0);
    return totalWeight > 0
      ? Math.round(activeMetrics.reduce((sum, m) => sum + m.value * m.weight, 0) / totalWeight)
      : 0;
  }, [activeMetrics]);

  // EOMS Quality Status Text & Badge
  const statusDetails = useMemo(() => {
    if (eomsQualityScore >= 85)
      return {
        text: 'Optimal Compliance',
        desc:
          scope === 'unit'
            ? 'The department exhibits outstanding alignment with EOMS standards.'
            : scope === 'campus'
              ? 'The campus exhibits outstanding alignment with EOMS standards.'
              : 'The University exhibits outstanding alignment with EOMS standards.',
        color: 'text-emerald-600 border-emerald-200 bg-emerald-50',
      };
    if (eomsQualityScore >= 65)
      return {
        text: 'Good standing',
        desc:
          scope === 'unit'
            ? 'Department operations are stable, though minor gaps require correction.'
            : scope === 'campus'
              ? 'Campus is stable, though minor compliance gaps require correction.'
              : 'System is stable, though minor compliance gaps require correction.',
        color: 'text-blue-600 border-blue-200 bg-blue-50',
      };
    if (eomsQualityScore >= 45)
      return {
        text: 'Needs Improvement',
        desc: 'Active non-conformities and missing evidence registries detected.',
        color: 'text-amber-600 border-amber-200 bg-amber-50',
      };
    return {
      text: 'Critical Attention Required',
      desc:
        scope === 'unit'
          ? 'Substantial compliance deficiencies found in this department.'
          : scope === 'campus'
            ? 'Substantial compliance deficiencies found across campus departments.'
            : 'Substantial compliance deficiencies found across several sites.',
      color: 'text-rose-600 border-rose-200 bg-rose-50',
    };
  }, [eomsQualityScore, scope]);

  // Scoped standings/comparison rate
  const complianceStandings = useMemo(() => {
    const isFirstActive = isCycleActive('first', selectedYear, cycles);
    const isFinalActive = isCycleActive('final', selectedYear, cycles);

    const getUnitExpected = (unitId: string) => {
      const unitSubs = (submissions || []).filter(
        (s) => s.unitId === unitId && Number(s.year) === Number(selectedYear),
      );
      let total = 0;
      if (isFirstActive) {
        const firstRor = unitSubs.find(
          (s) => s.cycleId === 'first' && s.reportType === 'Risk and Opportunity Registry',
        );
        total += TOTAL_REPORTS_PER_CYCLE - (firstRor?.riskRating === 'low' ? 1 : 0);
      }
      if (isFinalActive) {
        const finalRor = unitSubs.find(
          (s) => s.cycleId === 'final' && s.reportType === 'Risk and Opportunity Registry',
        );
        total += TOTAL_REPORTS_PER_CYCLE - (finalRor?.riskRating === 'low' ? 1 : 0);
      }
      return total;
    };

    const getUnitApprovedComboCount = (unitId: string) => {
      const unitApproved = (submissions || []).filter(
        (s) => s.unitId === unitId && Number(s.year) === Number(selectedYear) && s.statusId === 'approved',
      );
      return new Set(unitApproved.map((s) => `${s.reportType}-${s.cycleId}`)).size;
    };

    if (scope === 'campus' && scopeId) {
      const campusUnits =
        units?.filter(
          (u) =>
            u.campusIds?.includes(scopeId) &&
            u.name?.toLowerCase() !== 'internal quality audit' &&
            u.name?.toLowerCase() !== 'iqa',
        ) || [];
      return campusUnits
        .map((unit) => {
          const approved = getUnitApprovedComboCount(unit.id);
          const expected = getUnitExpected(unit.id);
          const rate = expected > 0 ? Math.min(100, Math.round((approved / expected) * 100)) : 0;
          return { name: unit.name, approved, expected, rate };
        })
        .sort((a, b) => b.rate - a.rate);
    } else if (scope === 'unit' && scopeId) {
      return [];
    } else {
      if (!campuses?.length) return [];
      return campuses
        .map((campus) => {
          const campusUnits =
            units?.filter(
              (u) =>
                u.campusIds?.includes(campus.id) &&
                u.name?.toLowerCase() !== 'internal quality audit' &&
                u.name?.toLowerCase() !== 'iqa',
            ) || [];
          let totalApproved = 0;
          let totalExpected = 0;
          campusUnits.forEach((unit) => {
            totalApproved += getUnitApprovedComboCount(unit.id);
            totalExpected += getUnitExpected(unit.id);
          });
          const rate = totalExpected > 0 ? Math.min(100, Math.round((totalApproved / totalExpected) * 100)) : 0;
          return { name: campus.name, approved: totalApproved, expected: totalExpected, rate };
        })
        .sort((a, b) => b.rate - a.rate);
    }
  }, [scope, scopeId, campuses, units, submissions, selectedYear, cycles]);

  const maxVal = useMemo(() => Math.max(0, complianceStandings.length - 10), [complianceStandings]);
  const currentStartIndex = Math.min(startIndex, maxVal);
  const visibleStandings = useMemo(() => {
    if (scope === 'campus' && complianceStandings.length > 10) {
      return complianceStandings.slice(currentStartIndex, currentStartIndex + 10);
    }
    return complianceStandings;
  }, [complianceStandings, currentStartIndex, scope]);

  const { avgStandingRate, topStanding, lowestStanding } = useMemo(() => {
    if (complianceStandings.length === 0) {
      return { avgStandingRate: 0, topStanding: null, lowestStanding: null };
    }
    const sum = complianceStandings.reduce((acc, s) => acc + s.rate, 0);
    return {
      avgStandingRate: Math.round(sum / complianceStandings.length),
      topStanding: complianceStandings[0],
      lowestStanding: complianceStandings[complianceStandings.length - 1],
    };
  }, [complianceStandings]);

  // Dynamic rule-based insights and recommendations (without using AI)
  const insights = useMemo(() => {
    const analysis: string[] = [];
    const recommendations: string[] = [];

    // 1. Analyze Submission Compliance
    if (submissionRate === 100) {
      analysis.push('Submission Compliance is optimal (100%).');
    } else if (submissionRate >= 75) {
      analysis.push(`Submission Compliance is good (${submissionRate}%), but some units are missing evidence logs.`);
      recommendations.push('Ensure all outstanding unit evidence logs are submitted and approved.');
    } else {
      analysis.push(
        `Submission Compliance is critical (${submissionRate}%) due to multiple missing evidence registries.`,
      );
      recommendations.push('Urgent: Instruct all departments to submit their required cycle deliverables.');
    }

    // 2. Analyze Audits
    if (yearSchedules.length > 0) {
      const pendingAudits = yearSchedules.length - completedAudits.length;
      if (iqaProgressRate === 100) {
        analysis.push('All scheduled internal audits have been completed.');
      } else if (iqaProgressRate >= 70) {
        analysis.push(`IQA audit progress is satisfactory at ${iqaProgressRate}%.`);
        recommendations.push(`Complete the remaining ${pendingAudits} scheduled internal quality audits (IQA).`);
      } else {
        analysis.push(
          `Internal quality audits are lagging heavily with only ${iqaProgressRate}% completed (${completedAudits.length}/${yearSchedules.length}).`,
        );
        recommendations.push(
          `Expedite the ${pendingAudits} pending internal quality audits (IQA) to document compliance findings.`,
        );
      }
    }

    // 3. Analyze CARs
    if (yearCars.length > 0) {
      const openCars = yearCars.length - closedCars.length;
      if (carResolutionRate === 100) {
        analysis.push('All Corrective Action Requests (CARs) are fully closed.');
      } else if (carResolutionRate >= 60) {
        analysis.push(`CAR resolution is at ${carResolutionRate}%.`);
        recommendations.push(`Verify and close the remaining ${openCars} active Corrective Action Requests (CARs).`);
      } else {
        analysis.push(
          `A high volume of unresolved Corrective Action Requests (${openCars} open CARs) is holding back compliance health.`,
        );
        recommendations.push(
          `Follow up on the ${openCars} open CARs and request verification evidence from responsible offices.`,
        );
      }
    }

    // 4. Analyze Risks
    if (yearRisks.length > 0) {
      const unmitigated = yearRisks.length - mitigatedRisks.length;
      if (riskControlRate === 100) {
        analysis.push('All identified risks have verified treatment plans.');
      } else if (riskControlRate >= 50) {
        analysis.push(`Risk mitigation is moderate (${riskControlRate}%).`);
        recommendations.push(`Implement treatment plans for the remaining ${unmitigated} unmitigated risk registers.`);
      } else {
        analysis.push(
          `Risk registers are largely untreated with only ${riskControlRate}% mitigated (${mitigatedRisks.length}/${yearRisks.length}).`,
        );
        recommendations.push(
          `Ensure mitigation actions and treatment evidence are logged for the ${unmitigated} open risks.`,
        );
      }
    }

    // 5. Analyze CHED COPC
    if (totalProgramsCount > 0) {
      const missingCopcCount = totalProgramsCount - copcCompliant.length;
      if (copcComplianceRate === 100) {
        analysis.push('All academic programs possess valid CHED COPC certificates.');
      } else if (copcComplianceRate >= 75) {
        analysis.push(`CHED COPC compliance is strong at ${copcComplianceRate}%.`);
        if (missingCopcCount > 0) {
          recommendations.push(
            `Apply for CHED COPC certificate for the remaining ${missingCopcCount} academic program(s).`,
          );
        }
      } else {
        analysis.push(
          `A significant number of programs (${missingCopcCount} out of ${totalProgramsCount}) lack CHED COPC certificates.`,
        );
        recommendations.push(
          `Initiate CHED quality reviews to obtain COPC status for the ${missingCopcCount} program(s) in need.`,
        );
      }
    }

    // 6. Analyze Accreditation Performance
    if (recommendationsList.length > 0 || scopedPrograms.filter((p) => p.isActive).length > 0) {
      if (accreditationRate === 100) {
        analysis.push('All programs meet the highest accreditation standards.');
      } else if (accreditationRate >= 75) {
        analysis.push(
          `Accreditation performance is strong at ${accreditationRate}%, combining level achievement and gap resolution.`,
        );
      } else if (accreditationRate >= 50) {
        analysis.push(
          `Accreditation performance is at ${accreditationRate}%. Programs need improvement in accreditation level or gap closure.`,
        );
        const openRecs = recommendationsList.length - closedRecs.length;
        if (openRecs > 0)
          recommendations.push(
            `Action and close the remaining ${openRecs} pending mandatory accreditation survey recommendations.`,
          );
      } else {
        analysis.push(
          `Accreditation performance is at ${accreditationRate}%, requiring significant improvement in program accreditation levels and gap resolution.`,
        );
        const openRecs = recommendationsList.length - closedRecs.length;
        if (openRecs > 0)
          recommendations.push(
            `Resolve and document compliance evidence for the ${openRecs} pending mandatory accreditation gaps.`,
          );
      }
    }

    // Construct explanation sentence
    let overallExplanation = '';
    if (eomsQualityScore >= 85) {
      overallExplanation = 'The system is in optimal health. Most quality gates are fully checked and verified.';
    } else if (eomsQualityScore >= 65) {
      overallExplanation =
        'The system is in good standing, but overall performance is capped by minor outstanding quality actions.';
    } else {
      // Find the two worst-performing metrics
      const activeStats = [
        { name: 'Submission Compliance', rate: submissionRate, active: true },
        { name: 'IQA Audit Progress', rate: iqaProgressRate, active: yearSchedules.length > 0 },
        { name: 'CAR Resolution Rate', rate: carResolutionRate, active: yearCars.length > 0 },
        { name: 'Risk Control Index', rate: riskControlRate, active: yearRisks.length > 0 },
        { name: 'CHED COPC', rate: copcComplianceRate, active: totalProgramsCount > 0 },
        {
          name: 'Accreditation Performance',
          rate: accreditationRate,
          active: scopedPrograms.filter((p) => p.isActive).length > 0,
        },
      ]
        .filter((m) => m.active)
        .sort((a, b) => a.rate - b.rate);

      if (activeStats.length > 0) {
        const worst = activeStats[0];
        const secondWorst = activeStats[1];
        if (secondWorst) {
          overallExplanation = `Performance is heavily constrained by low ${worst.name} (${worst.rate}%) and ${secondWorst.name} (${secondWorst.rate}%).`;
        } else {
          overallExplanation = `Performance is heavily constrained by low ${worst.name} (${worst.rate}%).`;
        }
      } else {
        overallExplanation = 'Active metrics are not fully populated, resulting in a low overall EOMS rating.';
      }
    }

    // If no specific recommendations are compiled, add a generic one
    if (recommendations.length === 0) {
      recommendations.push('Maintain current compliance monitoring schedule and verified registries.');
    }

    return {
      explanation: overallExplanation,
      details: analysis,
      recommendations,
    };
  }, [
    submissionRate,
    iqaProgressRate,
    carResolutionRate,
    riskControlRate,
    copcComplianceRate,
    accreditationResolutionRate,
    yearSchedules,
    completedAudits,
    yearCars,
    closedCars,
    yearRisks,
    mitigatedRisks,
    totalProgramsCount,
    copcCompliant,
    recommendationsList,
    closedRecs,
    eomsQualityScore,
  ]);

  // High-Priority EOMS Bottlenecks
  const bottlenecks = useMemo(() => {
    const alerts: { title: string; subtitle: string; severity: 'high' | 'medium'; icon: any; section: string }[] = [];

    // 1. Critical Overdue CARs
    const openMajorCars = yearCars.filter((c) => c.status !== 'Closed' && c.natureOfFinding === 'NC');
    if (openMajorCars.length > 0) {
      alerts.push({
        title: `${openMajorCars.length} Active Non-Conformances`,
        subtitle: 'Outstanding CARs need corrective action verification.',
        severity: 'high',
        icon: Flame,
        section: 'Corrective Actions',
      });
    }

    // 2. High Risks
    const highRisks = yearRisks.filter(
      (r) => r.status !== 'Closed' && (r.preTreatment?.rating === 'high' || r.preTreatment?.rating === 'critical'),
    );
    if (highRisks.length > 0) {
      alerts.push({
        title: `${highRisks.length} Unmitigated High Risks`,
        subtitle: 'Critical risk registers lack verified treatment plan implementations.',
        severity: 'high',
        icon: AlertTriangle,
        section: 'Risk Management',
      });
    }

    // 3. Impending Audits In Progress
    if (inProgressAudits.length > 0) {
      alerts.push({
        title: `${inProgressAudits.length} Audits Currently In Progress`,
        subtitle: 'Field IQA in progress. Awaiting findings documentation.',
        severity: 'medium',
        icon: Clock,
        section: 'Internal Quality Audit',
      });
    }

    // 4. Critical Accreditation Gaps
    const openRecommendations = recommendationsList.filter((r) => r.status !== 'Closed' && r.type === 'Mandatory');
    if (openRecommendations.length > 0) {
      alerts.push({
        title: `${openRecommendations.length} Mandatory Accreditation Gaps`,
        subtitle: 'Pending directives assigned to academic units require closure.',
        severity: 'high',
        icon: Award,
        section: 'Accreditation',
      });
    }

    // 4b. Non-Accredited Programs
    const nonAccredited = scopedPrograms.filter((ap) => {
      if (!ap.isActive || ap.isNewProgram) return false;
      const comp = scopedCompliances.find((c) => c.programId === ap.id);
      const records = comp?.accreditationRecords || [];
      const current = records.find((r) => r.lifecycleStatus === 'Current') || records[records.length - 1];
      const level = current?.level || 'Non Accredited';
      return level === 'Non Accredited' || level.toLowerCase().includes('non accredited');
    });
    if (nonAccredited.length > 0) {
      alerts.push({
        title: `${nonAccredited.length} Non-Accredited Program${nonAccredited.length > 1 ? 's' : ''}`,
        subtitle: 'Programs without active accreditation status require immediate attention.',
        severity: nonAccredited.length > 3 ? 'high' : 'medium',
        icon: Award,
        section: 'Accreditation',
      });
    }

    // 5. Missing COPCs
    const nonCopc =
      scopedPrograms.filter((ap) => {
        const comp = scopedCompliances.find((c) => c.programId === ap.id);
        const category = getChedCopcCategory(comp);
        return category === 'No COPC' || category === 'In Progress';
      }) || [];
    if (nonCopc.length > 0) {
      alerts.push({
        title: `${nonCopc.length} Programs Without Issued COPC`,
        subtitle:
          'Includes programs with COPC applications in progress; missing or unknown statuses are tracked separately.',
        severity: 'high',
        icon: GraduationCap,
        section: 'CHED Programs',
      });
    }

    return alerts.slice(0, 4); // Limit to top 4 alerts
  }, [yearCars, yearRisks, inProgressAudits, recommendationsList, scopedPrograms, scopedCompliances]);

  // SWOT / Strengths & Weaknesses derivation
  const swotAnalysis = useMemo(() => {
    const strengthsList: { title: string; desc: string; tag: string; icon: any }[] = [];
    const weaknessesList: { title: string; desc: string; tag: string; icon: any; priority?: 'High' | 'Medium' }[] = [];

    // 1. Submission Rate
    if (submissionRate >= 80) {
      strengthsList.push({
        title: 'Strong Submission Compliance',
        desc: `The overall EOMS evidence submission rate is high at ${submissionRate}%, showing consistent documentation performance.`,
        tag: '[ISO 7.5.3]',
        icon: ShieldCheck,
      });
    } else {
      weaknessesList.push({
        title: 'Evidence Submission Gaps',
        desc: `Evidence log compliance is low at ${submissionRate}%, which means critical EOMS process documents are missing or unapproved.`,
        tag: '[EOMS Gap]',
        icon: ShieldAlert,
        priority: submissionRate < 50 ? 'High' : 'Medium',
      });
    }

    // 2. IQA Progress Rate
    if (yearSchedules.length > 0) {
      if (iqaProgressRate >= 80) {
        strengthsList.push({
          title: 'Optimal Audit Pacing',
          desc: `Internal quality audit (IQA) execution is on track at ${iqaProgressRate}% completion for the academic year.`,
          tag: '[IQA Active]',
          icon: CheckCircle2,
        });
      } else {
        weaknessesList.push({
          title: 'Audit Schedule Lag',
          desc: `Scheduled IQAs are lagging at ${iqaProgressRate}% completion, indicating delays in conducting on-site audits.`,
          tag: '[Audit Backlog]',
          icon: Clock,
          priority: iqaProgressRate < 50 ? 'High' : 'Medium',
        });
      }
    }

    // 3. CAR Resolution Rate
    if (yearCars.length > 0) {
      if (carResolutionRate >= 75) {
        strengthsList.push({
          title: 'High Corrective Action Closure',
          desc: `Excellent responsiveness in resolving non-conformities, with ${carResolutionRate}% of CARs successfully closed.`,
          tag: '[ISO 10.1]',
          icon: ShieldCheck,
        });
      } else {
        weaknessesList.push({
          title: 'CAR Resolution Bottleneck',
          desc: `Corrective actions resolution rate is slow at ${carResolutionRate}%, leaving unresolved findings in the pipeline.`,
          tag: '[CAR Backlog]',
          icon: AlertTriangle,
          priority: carResolutionRate < 50 ? 'High' : 'Medium',
        });
      }
    }

    // 4. Risk Mitigation Rate
    if (yearRisks.length > 0) {
      if (riskControlRate >= 75) {
        strengthsList.push({
          title: 'Proactive Risk Control',
          desc: `Risks are actively managed with a ${riskControlRate}% mitigation rate. Treatment plans are verified and logged.`,
          tag: '[Risk Control]',
          icon: ShieldCheck,
        });
      } else {
        weaknessesList.push({
          title: 'Untreated Risk Backlog',
          desc: `Risk mitigation rate is low at ${riskControlRate}%. Several critical and high risk items lack logged treatment plans.`,
          tag: '[Risk Exposure]',
          icon: AlertTriangle,
          priority: riskControlRate < 50 ? 'High' : 'Medium',
        });
      }
    }

    // 5. CHED COPC Rate
    if (totalProgramsCount > 0) {
      if (copcComplianceRate === 100) {
        strengthsList.push({
          title: 'Academic Program Authorization',
          desc: '100% of academic programs hold active CHED Certificates of Program Compliance (COPC).',
          tag: '[CHED COPC]',
          icon: Award,
        });
      } else if (copcComplianceRate >= 80) {
        strengthsList.push({
          title: 'Satisfactory Program Compliance',
          desc: `Strong regulatory alignment with ${copcComplianceRate}% of academic programs holding verified COPCs.`,
          tag: '[Regulatory]',
          icon: Award,
        });
      } else {
        weaknessesList.push({
          title: 'Academic COPC Gaps',
          desc: `Only ${copcComplianceRate}% of programs possess COPCs. Unverified programs pose an institutional operations risk.`,
          tag: '[CHED Flag]',
          icon: ShieldAlert,
          priority: 'High',
        });
      }
    }

    // 6. Accreditation Performance (Level Achievement + Mandatory Gap Closure)
    if (scopedPrograms.filter((p) => p.isActive).length > 0) {
      if (accreditationRate >= 75) {
        strengthsList.push({
          title: 'Accreditation Performance',
          desc: `Strong overall accreditation performance at ${accreditationRate}%, with level achievement at ${accreditationLevelRate}% and gap resolution at ${accreditationResolutionRate}%.`,
          tag: '[Accreditation]',
          icon: Award,
        });
      } else {
        weaknessesList.push({
          title: 'Accreditation Performance Gap',
          desc: `Accreditation performance is at ${accreditationRate}%. Level achievement is ${accreditationLevelRate}% and mandatory gap resolution is ${accreditationResolutionRate}%.`,
          tag: '[Accreditation Gap]',
          icon: AlertTriangle,
          priority: accreditationRate < 50 ? 'High' : 'Medium',
        });
      }
    }

    // 7. Site-Specific Standings
    if (complianceStandings && complianceStandings.length > 0) {
      const topSites = complianceStandings.filter((s) => s.rate === 100);
      if (topSites.length > 0) {
        strengthsList.push({
          title: 'Exceptional Unit Performance',
          desc: `${topSites
            .map((s) => s.name.replace('Campus', '').trim())
            .slice(0, 3)
            .join(', ')} achieved 100% EOMS submission compliance.`,
          tag: '[Site Excellence]',
          icon: ShieldCheck,
        });
      }
      const lowSites = complianceStandings.filter((s) => s.rate < 40);
      if (lowSites.length > 0) {
        weaknessesList.push({
          title: 'Substandard Compliance Sites',
          desc: `${lowSites
            .map((s) => s.name.replace('Campus', '').trim())
            .slice(0, 3)
            .join(', ')} have submission rates below 40% and need support.`,
          tag: '[Site Underperformance]',
          icon: ShieldAlert,
          priority: 'High',
        });
      }
    }

    // Fallbacks to ensure the cards look full
    if (strengthsList.length === 0) {
      strengthsList.push({
        title: 'Institutional QMS Continuity',
        desc: 'The university has established QMS structures across campuses to facilitate quality reporting.',
        tag: '[QMS Baseline]',
        icon: ShieldCheck,
      });
    }
    if (weaknessesList.length === 0) {
      weaknessesList.push({
        title: 'Continuous Optimization',
        desc: 'Maintain current momentum and regularly verify the implementation of all action plans.',
        tag: '[QMS Optimization]',
        icon: ShieldCheck,
      });
    }

    return {
      strengths: strengthsList.slice(0, 4),
      weaknesses: weaknessesList.slice(0, 4),
    };
  }, [
    submissionRate,
    iqaProgressRate,
    carResolutionRate,
    riskControlRate,
    copcComplianceRate,
    accreditationResolutionRate,
    yearSchedules,
    yearCars,
    yearRisks,
    totalProgramsCount,
    recommendationsList,
    complianceStandings,
  ]);

  return (
    <div className="space-y-6">
      {/* ADMIN-ONLY: Executive AI Briefing (local WebLLM) */}
      <AiExecutiveBriefing
        contextData={{
          scope,
          eomsQualityScore,
          submissionRate,
          iqaProgressRate,
          carResolutionRate,
          riskControlRate,
          copcComplianceRate,
          accreditationRate,
          openCars: yearCars.length - closedCars.length,
          totalCars: yearCars.length,
          closedCars: closedCars.length,
          pendingAudits: yearSchedules.length - completedAudits.length,
          totalAudits: yearSchedules.length,
          completedAudits: completedAudits.length,
          openRisks: yearRisks.length - mitigatedRisks.length,
          totalRisks: yearRisks.length,
          mitigatedRisks: mitigatedRisks.length,
          missingCopc: totalProgramsCount - copcCompliant.length,
          totalPrograms: totalProgramsCount,
          copcCompliant: copcCompliant.length,
          totalSubmissions: yearSubmissions.length,
          approvedSubmissions: approvedSubmissions.length,
          selectedYear,
        }}
      />

      {/* SECTION 1: Health Index Gauge & Campus/Department comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-7 gap-6">
        {/* EQI SCORECARD */}
        <Card
          className={cn(
            'overflow-hidden flex flex-col justify-between',
            scope === 'unit' ? 'lg:col-span-7' : 'lg:col-span-4',
          )}
        >
          <CardHeader className="bg-primary/[0.04] py-4 px-6 border-b border-border">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="font-display text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  {scope === 'unit'
                    ? 'Unit EOMS Quality Score'
                    : scope === 'campus'
                      ? 'Campus EOMS Health Score'
                      : 'EOMS Executive Health Score'}
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground mt-0.5">
                  {scope === 'unit'
                    ? 'Departmental Quality Performance Index'
                    : scope === 'campus'
                      ? 'Site Quality Performance Index'
                      : 'University-Wide Quality Performance Index'}
                </CardDescription>
              </div>
              <Badge variant="outline" className={cn('text-xs font-medium px-2.5 py-0.5 border', statusDetails.color)}>
                {statusDetails.text}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-6 flex flex-col sm:flex-row items-center gap-7">
            {/* SVG Radial Progress with Target Notch */}
            <div className="relative flex items-center justify-center shrink-0 w-[192px] h-[192px]">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="40" stroke="hsl(var(--muted))" strokeWidth="8" fill="transparent" />
                {[0, 25, 50, 75].map((tick) => {
                  const angle = (tick / 100) * 2 * Math.PI;
                  const x1 = 50 + 34.5 * Math.cos(angle);
                  const y1 = 50 + 34.5 * Math.sin(angle);
                  const x2 = 50 + 45.5 * Math.cos(angle);
                  const y2 = 50 + 45.5 * Math.sin(angle);
                  return (
                    <line key={tick} x1={x1} y1={y1} x2={x2} y2={y2} stroke="hsl(var(--border))" strokeWidth="1" />
                  );
                })}
                {/* 80% institutional target notch */}
                {(() => {
                  const angle = 0.8 * 2 * Math.PI;
                  const x1 = 50 + 33 * Math.cos(angle);
                  const y1 = 50 + 33 * Math.sin(angle);
                  const x2 = 50 + 47 * Math.cos(angle);
                  const y2 = 50 + 47 * Math.sin(angle);
                  return (
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="hsl(var(--foreground))"
                      strokeOpacity="0.45"
                      strokeWidth="1.5"
                    />
                  );
                })()}
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke={
                    eomsQualityScore >= 80
                      ? '#1B6535'
                      : eomsQualityScore >= 60
                        ? '#3b5b8c'
                        : eomsQualityScore >= 40
                          ? '#c99316'
                          : '#c2414b'
                  }
                  strokeWidth="8"
                  strokeDasharray={`${2 * Math.PI * 40}`}
                  strokeDashoffset={`${2 * Math.PI * 40 * (1 - eomsQualityScore / 100)}`}
                  strokeLinecap="round"
                  fill="transparent"
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center text-center">
                <span className="font-display text-4xl font-bold text-foreground tracking-tight tabular-nums">
                  {eomsQualityScore}%
                </span>
                <span className="text-[11px] font-medium text-muted-foreground mt-0.5">of 100 · Target 80%</span>
              </div>
            </div>

            {/* Narrative verdict + Sub-Indicators progress list */}
            <div className="w-full space-y-4">
              <div className="rounded-lg bg-muted/40 border border-border px-3.5 py-2.5">
                <p className="text-xs leading-relaxed text-foreground font-medium">{insights.explanation}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
                {activeMetrics.map((metric, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex justify-between items-baseline text-xs">
                      <span className="text-muted-foreground font-medium truncate max-w-[140px]">{metric.name}</span>
                      <span className="font-data text-foreground font-semibold tabular-nums">{metric.value}%</span>
                    </div>
                    <div className="relative">
                      <Progress value={metric.value} className={cn('h-2', metric.color)} />
                      <span
                        className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>

          {/* REQUIRED ACTIONS */}
          <div className="border-t border-border bg-muted/25 px-6 py-4 space-y-2.5">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prioritized Actions</h5>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 list-none">
              {insights.recommendations.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs text-foreground/90 leading-relaxed">
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-border bg-background font-data text-[10px] font-semibold tabular-nums text-primary">
                    {idx + 1}
                  </span>
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>

          <CardFooter className="bg-muted/10 border-t border-border py-3 px-6 flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
              Composite index under ISO 21001:2018 &amp; CHED QA benchmarks
            </span>
            <span className="font-data tabular-nums hidden sm:inline">AY {selectedYear}</span>
          </CardFooter>
        </Card>

        {/* STANDINGS COMPARISON */}
        {scope !== 'unit' && (
          <Card className="lg:col-span-3 flex flex-col justify-between">
            <CardHeader className="bg-primary/[0.04] py-4 px-6 border-b border-border">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="font-display text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
                    <Building className="h-4 w-4 text-primary shrink-0" />
                    {scope === 'campus' ? 'Department Standings' : 'Campus Standings'}
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground mt-0.5">
                    {scope === 'campus'
                      ? 'Comparative submission rates per unit/dept'
                      : 'Comparative submission rates per site'}
                  </CardDescription>
                </div>
                {complianceStandings.length > 0 && (
                  <Badge
                    variant="outline"
                    className="font-data text-xs font-medium tabular-nums bg-background shrink-0"
                  >
                    Avg {avgStandingRate}%
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-6 pb-4 space-y-3.5 flex-1 overflow-y-auto">
              {visibleStandings.map((cRate, idx) => {
                const rank = currentStartIndex + idx + 1;
                const isTopThree = rank <= 3 && cRate.rate > 0;
                return (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex justify-between items-center gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            'inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-sm border font-data text-[11px] font-semibold tabular-nums',
                            isTopThree
                              ? 'border-primary/30 bg-primary/10 text-primary'
                              : 'border-border bg-muted/40 text-muted-foreground',
                          )}
                        >
                          #{rank}
                        </span>
                        <span className="text-foreground font-medium truncate max-w-[165px]">{cRate.name}</span>
                      </span>
                      <span className="font-data text-foreground font-semibold tabular-nums shrink-0">
                        {cRate.rate}%{' '}
                        <span className="text-muted-foreground font-normal text-[11px]">
                          ({cRate.approved}/{cRate.expected})
                        </span>
                      </span>
                    </div>
                    <div className="relative w-full h-2.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          cRate.rate >= 80
                            ? 'bg-primary'
                            : cRate.rate >= 60
                              ? 'bg-[#3b5b8c]'
                              : cRate.rate >= 40
                                ? 'bg-amber-600'
                                : 'bg-destructive',
                        )}
                        style={{ width: `${cRate.rate}%` }}
                      />
                      {avgStandingRate > 0 && (
                        <span
                          className="absolute top-0 bottom-0 w-0.5 bg-foreground/35 pointer-events-none"
                          style={{ left: `${avgStandingRate}%` }}
                          title={`Average: ${avgStandingRate}%`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}

              {scope === 'campus' && complianceStandings.length > 10 && (
                <div className="space-y-2 pt-3 border-t border-border">
                  <div className="flex justify-between items-center text-xs font-medium text-muted-foreground">
                    <span>Move Slider to Scroll</span>
                    <span className="font-data tabular-nums text-foreground">
                      {currentStartIndex + 1}-{currentStartIndex + visibleStandings.length} of{' '}
                      {complianceStandings.length}
                    </span>
                  </div>
                  <Slider
                    value={[currentStartIndex]}
                    onValueChange={(val) => setStartIndex(val[0])}
                    max={maxVal}
                    step={1}
                    className="py-2 cursor-pointer"
                  />
                </div>
              )}

              {visibleStandings.length === 0 && (
                <div className="py-12 text-center text-xs text-muted-foreground">No datasets recorded</div>
              )}
            </CardContent>

            <CardFooter className="bg-muted/10 border-t border-border py-3 px-6 flex items-center gap-2 text-xs text-muted-foreground font-data tabular-nums">
              <TrendingUp className="h-3.5 w-3.5 text-primary shrink-0" />
              {topStanding && lowestStanding && complianceStandings.length > 1 ? (
                <span className="truncate">
                  Leading: <strong className="text-foreground">{topStanding.name}</strong> ({topStanding.rate}%) ·
                  Lowest: <strong className="text-foreground">{lowestStanding.name}</strong> ({lowestStanding.rate}%)
                </span>
              ) : topStanding ? (
                <span>
                  {topStanding.name}: {topStanding.rate}% ({topStanding.approved}/{topStanding.expected})
                </span>
              ) : (
                <span>Comparative verified submission completion across units.</span>
              )}
            </CardFooter>
          </Card>
        )}
      </div>

      {/* SECTION 1.5: Strengths & Weaknesses / Areas for Improvement Card */}
      <Card className="overflow-hidden bg-card">
        <CardHeader className="bg-muted/25 border-b border-border py-4 px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="font-display text-base font-semibold tracking-tight flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Strengths &amp; Areas for Improvement
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Institutional quality posture derived from current academic year compliance records
              </CardDescription>
            </div>
            <Badge variant="outline" className="px-2.5 py-0.5 bg-background font-medium text-xs">
              {scope === 'university' ? 'University-Wide' : scope === 'campus' ? 'Campus-Wide' : 'Unit Evaluation'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">
            {/* STRENGTHS */}
            <div className="flex flex-col">
              <div className="bg-emerald-500/[0.06] px-6 py-3 border-b border-border flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Institutional Strengths
                </span>
                <Badge
                  variant="outline"
                  className="text-xs font-data font-medium bg-background border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                >
                  {swotAnalysis.strengths.length} Identified
                </Badge>
              </div>
              <div className="p-6 space-y-4 flex-1">
                {swotAnalysis.strengths.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-sm font-semibold text-foreground">{item.title}</span>
                        </div>
                        <Badge variant="outline" className="font-mono text-[11px] bg-muted/40 shrink-0">
                          {item.tag}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed pl-6">{item.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* WEAKNESSES / AREAS FOR IMPROVEMENT */}
            <div className="flex flex-col">
              <div className="bg-rose-500/[0.06] px-6 py-3 border-b border-border flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-rose-800 dark:text-rose-300">
                  <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  Weaknesses / Areas for Improvement
                </span>
                <Badge
                  variant="outline"
                  className="text-xs font-data font-medium bg-background border-rose-500/30 text-rose-700 dark:text-rose-400"
                >
                  {swotAnalysis.weaknesses.length} Focus Areas
                </Badge>
              </div>
              <div className="p-6 space-y-4 flex-1">
                {swotAnalysis.weaknesses.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span className="text-sm font-semibold text-foreground">{item.title}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.priority === 'High' && (
                            <Badge variant="destructive" className="text-[11px] font-medium px-2 py-0">
                              Critical
                            </Badge>
                          )}
                          <Badge variant="outline" className="font-mono text-[11px] bg-muted/40">
                            {item.tag}
                          </Badge>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed pl-6">{item.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 2: 5 EOMS Pillar Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* PILLAR 1: INTERNAL AUDITS */}
        <Card className="flex flex-col justify-between text-center">
          <CardHeader className="p-5 pb-3 space-y-2.5 items-center text-center">
            <span className="h-9 w-9 rounded-lg bg-background/80 border border-border text-primary flex items-center justify-center shrink-0">
              <Calendar className="h-4 w-4" />
            </span>
            <div className="space-y-0.5 text-center">
              <p className="text-xs font-medium text-muted-foreground">Internal Audit</p>
              <CardTitle className="font-display text-sm font-semibold text-foreground">IQA Schedule</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3 flex flex-col items-center text-center">
            <div className="space-y-1">
              <span className="font-display text-3xl font-bold tabular-nums text-foreground block">
                {iqaProgressRate}%
              </span>
              <span className="font-data text-xs text-muted-foreground tabular-nums block">
                {completedAudits.length} of {yearSchedules.length} completed
              </span>
            </div>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                iqaProgressRate >= 80
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : iqaProgressRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {iqaProgressRate >= 80 ? 'On Track' : iqaProgressRate >= 50 ? 'In Progress' : 'Needs Attention'}
            </Badge>
            <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  iqaProgressRate >= 80 ? 'bg-primary' : iqaProgressRate >= 50 ? 'bg-amber-600' : 'bg-destructive',
                )}
                style={{ width: `${Math.min(100, iqaProgressRate)}%` }}
              />
              <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
            </div>
            <p className="pt-2.5 border-t border-border text-xs text-muted-foreground w-full text-center">
              {yearSchedules.length - completedAudits.length === 0
                ? 'All scheduled audits completed.'
                : `${yearSchedules.length - completedAudits.length} scheduled audits remaining.`}
            </p>
          </CardContent>
        </Card>

        {/* PILLAR 2: CORRECTIVE ACTIONS */}
        <Card className="flex flex-col justify-between text-center">
          <CardHeader className="p-5 pb-3 space-y-2.5 items-center text-center">
            <span className="h-9 w-9 rounded-lg bg-background/80 border border-border text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ListChecks className="h-4 w-4" />
            </span>
            <div className="space-y-0.5 text-center">
              <p className="text-xs font-medium text-muted-foreground">CAR Oversight</p>
              <CardTitle className="font-display text-sm font-semibold text-foreground">Corrective Actions</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3 flex flex-col items-center text-center">
            <div className="space-y-1">
              <span className="font-display text-3xl font-bold tabular-nums text-foreground block">
                {carResolutionRate}%
              </span>
              <span className="font-data text-xs text-muted-foreground tabular-nums block">
                {closedCars.length} of {yearCars.length} closed
              </span>
            </div>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                carResolutionRate >= 80
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : carResolutionRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {carResolutionRate >= 80 ? 'On Track' : carResolutionRate >= 50 ? 'In Progress' : 'Action Required'}
            </Badge>
            <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  carResolutionRate >= 80 ? 'bg-primary' : carResolutionRate >= 50 ? 'bg-amber-600' : 'bg-destructive',
                )}
                style={{ width: `${Math.min(100, carResolutionRate)}%` }}
              />
              <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
            </div>
            <p className="pt-2.5 border-t border-border text-xs text-muted-foreground w-full text-center">
              {yearCars.length - closedCars.length === 0
                ? 'Zero open CARs remaining.'
                : `${yearCars.length - closedCars.length} open CARs pending closure.`}
            </p>
          </CardContent>
        </Card>

        {/* PILLAR 3: ACCREDITATION */}
        <Card className="flex flex-col justify-between text-center">
          <CardHeader className="p-5 pb-3 space-y-2.5 items-center text-center">
            <span className="h-9 w-9 rounded-lg bg-background/80 border border-border text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Award className="h-4 w-4" />
            </span>
            <div className="space-y-0.5 text-center">
              <p className="text-xs font-medium text-muted-foreground">Accreditation</p>
              <CardTitle className="font-display text-sm font-semibold text-foreground">Program Performance</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3 flex flex-col items-center text-center">
            <div className="space-y-1">
              <span className="font-display text-3xl font-bold tabular-nums text-foreground block">
                {accreditationRate}%
              </span>
              <span className="font-data text-xs text-muted-foreground tabular-nums block">
                Gap closure {accreditationResolutionRate}%
              </span>
            </div>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                accreditationRate >= 75
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : accreditationRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {accreditationRate >= 75 ? 'Accredited' : accreditationRate >= 50 ? 'In Progress' : 'Action Required'}
            </Badge>
            <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  accreditationRate >= 75 ? 'bg-primary' : accreditationRate >= 50 ? 'bg-amber-600' : 'bg-destructive',
                )}
                style={{ width: `${Math.min(100, accreditationRate)}%` }}
              />
              <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
            </div>
            <p className="pt-2.5 border-t border-border text-xs text-muted-foreground w-full text-center">
              Level achievement {accreditationLevelRate}% · Gap closure {accreditationResolutionRate}%
            </p>
            {accreditationByLevel.undergrad.length > 0 && (
              <div className="pt-2 border-t border-border w-full text-center">
                <p className="text-[11px] font-medium text-muted-foreground mb-1.5">Undergrad / TVET</p>
                <div className="flex flex-wrap justify-center gap-1">
                  {accreditationByLevel.undergrad.map((item) => (
                    <Badge
                      key={item.level}
                      variant="outline"
                      className="text-[11px] font-medium px-1.5 py-0 bg-muted/30"
                    >
                      {item.level}: {item.count}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {accreditationByLevel.graduate.length > 0 && (
              <div className="pt-2 border-t border-border w-full text-center">
                <p className="text-[11px] font-medium text-muted-foreground mb-1.5">Graduate</p>
                <div className="flex flex-wrap justify-center gap-1">
                  {accreditationByLevel.graduate.map((item) => (
                    <Badge
                      key={item.level}
                      variant="outline"
                      className="text-[11px] font-medium px-1.5 py-0 bg-muted/30"
                    >
                      {item.level}: {item.count}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* PILLAR 4: RISKS */}
        <Card className="flex flex-col justify-between text-center">
          <CardHeader className="p-5 pb-3 space-y-2.5 items-center text-center">
            <span className="h-9 w-9 rounded-lg bg-background/80 border border-border text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <TriangleAlert className="h-4 w-4" />
            </span>
            <div className="space-y-0.5 text-center">
              <p className="text-xs font-medium text-muted-foreground">Risks &amp; Opps</p>
              <CardTitle className="font-display text-sm font-semibold text-foreground">Risk Registers</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3 flex flex-col items-center text-center">
            <div className="space-y-1">
              <span className="font-display text-3xl font-bold tabular-nums text-foreground block">
                {riskControlRate}%
              </span>
              <span className="font-data text-xs text-muted-foreground tabular-nums block">
                {mitigatedRisks.length} of {yearRisks.length} treated
              </span>
            </div>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                riskControlRate >= 80
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : riskControlRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {riskControlRate >= 80 ? 'Controlled' : riskControlRate >= 50 ? 'Monitored' : 'Needs Mitigation'}
            </Badge>
            <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  riskControlRate >= 80 ? 'bg-primary' : riskControlRate >= 50 ? 'bg-amber-600' : 'bg-destructive',
                )}
                style={{ width: `${Math.min(100, riskControlRate)}%` }}
              />
              <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
            </div>
            <p className="pt-2.5 border-t border-border text-xs text-muted-foreground w-full text-center">
              {yearRisks.length - mitigatedRisks.length === 0
                ? 'All identified risks mitigated.'
                : `${yearRisks.length - mitigatedRisks.length} risks awaiting mitigation.`}
            </p>
          </CardContent>
        </Card>

        {/* PILLAR 5: CHED PROGRAMS */}
        <Card className="flex flex-col justify-between text-center">
          <CardHeader className="p-5 pb-3 space-y-2.5 items-center text-center">
            <span className="h-9 w-9 rounded-lg bg-background/80 border border-border text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4" />
            </span>
            <div className="space-y-0.5 text-center">
              <p className="text-xs font-medium text-muted-foreground">Academic Quality</p>
              <CardTitle className="font-display text-sm font-semibold text-foreground">CHED Compliance</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3 flex flex-col items-center text-center">
            <div className="space-y-1">
              <span className="font-display text-3xl font-bold tabular-nums text-foreground block">
                {copcComplianceRate}%
              </span>
              <span className="font-data text-xs text-muted-foreground tabular-nums block">
                {copcCompliant.length} of {totalProgramsCount} COPC
              </span>
            </div>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-medium px-2.5 py-0',
                copcComplianceRate >= 80
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : copcComplianceRate >= 50
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400',
              )}
            >
              {copcComplianceRate >= 80 ? 'Compliant' : copcComplianceRate >= 50 ? 'In Progress' : 'Non-Compliant'}
            </Badge>
            <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  copcComplianceRate >= 80
                    ? 'bg-primary'
                    : copcComplianceRate >= 50
                      ? 'bg-amber-600'
                      : 'bg-destructive',
                )}
                style={{ width: `${Math.min(100, copcComplianceRate)}%` }}
              />
              <span className="absolute top-0 bottom-0 left-[80%] w-px bg-foreground/30" aria-hidden="true" />
            </div>
            <p className="pt-2.5 border-t border-border text-xs text-muted-foreground w-full text-center">
              {totalProgramsCount - copcCompliant.length === 0
                ? '100% of programs hold COPC.'
                : `${totalProgramsCount - copcCompliant.length} programs without COPC.`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* SECTION 3: Priority alerts (Bottlenecks) */}
      {bottlenecks.length > 0 && (
        <Card className="border-rose-200/70 dark:border-rose-900/50 bg-card shadow-sm">
          <CardHeader className="py-3.5 px-6 bg-rose-500/[0.06] border-b border-border">
            <CardTitle className="font-display text-sm font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-2">
              <Flame className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              Critical EOMS Bottlenecks · Attention Required
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {bottlenecks.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div key={idx} className="flex gap-3 items-start p-3.5 bg-background border border-border rounded-lg">
                    <div
                      className={cn(
                        'p-2 rounded-md shrink-0',
                        item.severity === 'high'
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">{item.title}</span>
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[11px] font-medium px-2 py-0 uppercase',
                            item.severity === 'high'
                              ? 'border-rose-500/30 text-rose-700 dark:text-rose-400 bg-rose-500/10'
                              : 'border-amber-500/30 text-amber-800 dark:text-amber-300 bg-amber-500/10',
                          )}
                        >
                          {item.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{item.subtitle}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
