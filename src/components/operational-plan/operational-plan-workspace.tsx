'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import {
  collection,
  doc,
  query,
  where,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from '@/firebase/firestore-wrapper';
import { useYear } from '@/lib/year-provider';
import { getEomsPlanDataIds } from '@/lib/eoms-cycle-data';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { printQualityObjectivesMonitoringForm } from './print-quality-objectives-monitoring';
import { printOperationalPlanForm } from './print-qao-01-025';
import { getUserVpContext } from '@/lib/utils';
import {
  DIGITAL_WORKSPACE_REPORT_TYPES,
  syncDigitalPlanStatus,
  syncDigitalPlanToSubmissions,
} from '@/lib/digital-submission-sync';
import { VpStrategicGoalsDialog } from './vp-strategic-goals-dialog';
import { DigitalSubmitterChecklistDialog } from '@/components/submissions/digital-submitter-checklist-dialog';
import type {
  OperationalPlanDocument,
  OperationalPlanItem,
  QualityObjectiveItem,
  MonthlyAccomplishmentEntry,
  VpStrategicGoal,
  Unit,
  Campus,
  GADCategory,
  GADMainstreamingPillar,
  GADSector,
} from '@/lib/types';
import { Checkbox } from '@/components/ui/checkbox';
import {
  CMO_2015_INDICATORS,
  GAD_PILLAR_OPTIONS,
  CMO_2015_MANDATE_PRESETS,
  calculateHgdgAttributionRate,
  getHgdgTierDescription,
} from '@/lib/cmo-2015-indicators';
import { syncActionPlanToGadPlan, syncMonthlyLogToGadCorner } from '@/lib/gad-eoms-sync';
import {
  CoachMark,
  GuidedEmptyState,
  GuidedTourStep,
  InlineHint,
  OPERATIONAL_PLAN_TOUR_EVENT,
  OperationalPlanTour,
  SetupChecklist,
  SetupChecklistStep,
} from '@/components/operational-plan/proactive-guidance';
import {
  Lock,
  Unlock,
  CheckCircle2,
  AlertCircle,
  Clock,
  Printer,
  Plus,
  Trash2,
  Edit,
  Save,
  Send,
  FileSpreadsheet,
  ExternalLink,
  Loader2,
  ShieldAlert,
  Calendar,
  CalendarCheck2,
  CalendarDays,
  TrendingUp,
  Settings,
  Sparkles,
  Check,
  Target,
  Search,
  Filter,
  Layers,
  FileCheck,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts';

const MONTH_NAMES = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May.', 'Jun.', 'Jul.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const MONTH_ABBRS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const GRID_TOUR_STEPS: GuidedTourStep[] = [
  {
    id: 'modes',
    target: '[data-tour="op-tabs"]',
    title: 'Choose Your Monitoring Workspace',
    content:
      'Use Yearly EOMS Visualization to review yearly performance and risks, or work in Quality Objectives Monitoring to build and submit your unit plan. Other tabs track deliverables, guide compliance, and check university submissions.',
    placement: 'bottom',
  },
  {
    id: 'context',
    target: '[data-tour="op-context"]',
    title: 'Confirm Unit, Cycle & Fiscal Year',
    content:
      'Your unit and fiscal year scope the document. Use First Cycle for the baseline plan, and switch to Final Cycle when it is time to log accomplishments and learnings.',
    placement: 'bottom',
  },
  {
    id: 'matrix',
    target: ['[data-tour="op-add-plan"]', '[data-tour="op-matrix"]'],
    title: 'Build Your Action Plan Matrix',
    content:
      'Add an action plan or program with its objective, in-charge personnel, and scheduled months. Once saved, it appears as a month-by-month row you can monitor.',
    placement: 'bottom',
  },
  {
    id: 'analysis',
    target: '[data-tour="op-analysis"]',
    title: 'Explain Results & Submit',
    content:
      'Record root causes for any below-target performance, save your monitoring notes, then submit the baseline to the VP for approval.',
    placement: 'top',
  },
  {
    id: 'checklist',
    target: '[data-tour="op-checklist"]',
    title: 'Track Setup Progress',
    content:
      'This collapsible checklist stays pinned in the corner and updates as you set up your plan. Click any step to jump straight to it, or replay this walkthrough anytime.',
    placement: 'left',
  },
];

const GAD_SECTORS_LIST: GADSector[] = [
  'Solo Parent',
  'PWD',
  'Senior Citizen',
  'Youth/Student',
  'Employee',
  'LGBTQA++',
  'Indigenous People',
];

export interface OperationalPlanWorkspaceProps {
  onNavigateToWizard?: (step: 1 | 2 | 3 | 4 | 5 | 6, itemId?: string, month?: number) => void;
}

export function OperationalPlanWorkspace({ onNavigateToWizard }: OperationalPlanWorkspaceProps = {}) {
  const firestore = useFirestore();
  const { userProfile, isAdmin, isSupervisor, userRole } = useUser();
  const { toast } = useToast();
  const { selectedYear } = useYear();

  const [selectedCycle, setSelectedCycle] = useState<'first' | 'final'>('first');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitChecklistOpen, setIsSubmitChecklistOpen] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [isFeedbackDialogOpen, setIsFeedbackDialogOpen] = useState(false);

  // VP Strategic Goals Management Dialog State
  const [isVpGoalsDialogOpen, setIsVpGoalsDialogOpen] = useState(false);

  // Metadata Dialog State
  const [isMetadataDialogOpen, setIsMetadataDialogOpen] = useState(false);
  const [metaBaselineData, setMetaBaselineData] = useState('');
  const [metaPolicyIndicator, setMetaPolicyIndicator] = useState('');
  const [metaUnitQualityObjective, setMetaUnitQualityObjective] = useState('');
  const [metaPreparedByName, setMetaPreparedByName] = useState('');
  const [metaPreparedByTitle, setMetaPreparedByTitle] = useState('');
  const [metaReviewedByName, setMetaReviewedByName] = useState('');
  const [metaReviewedByTitle, setMetaReviewedByTitle] = useState('');
  const [metaApprovedByName, setMetaApprovedByName] = useState('');
  const [metaApprovedByTitle, setMetaApprovedByTitle] = useState('');

  // Row Dialog State (Add / Edit Action Plan)
  const [isActionPlanDialogOpen, setIsActionPlanDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<QualityObjectiveItem | null>(null);
  const [formObjectiveText, setFormObjectiveText] = useState('');
  const [formTaskText, setFormTaskText] = useState('');
  const [formVpGoalId, setFormVpGoalId] = useState('none');
  const [formInCharge, setFormInCharge] = useState('QA UNIT');
  const [formResourcesNeeded, setFormResourcesNeeded] = useState('Human Resource / Budget / Supplies & Materials');
  const [formBudget, setFormBudget] = useState<number>(0);
  const [formTargetIndicator, setFormTargetIndicator] = useState('');
  const [formStatus, setFormStatus] = useState<'Pending' | 'Ongoing' | 'Achieved' | 'Delayed'>('Ongoing');
  const [formRemarks, setFormRemarks] = useState('');
  const [formActiveMonths, setFormActiveMonths] = useState<number[]>([1, 2, 3]);
  // GAD Component State in Add/Edit Action Plan Modal (CMO No. 1, s. 2015 & PCW GPB)
  const [formHasGadComponent, setFormHasGadComponent] = useState<boolean>(false);
  const [formGadCategory, setFormGadCategory] = useState<GADCategory>('CLIENT-FOCUSED ACTIVITIES');
  const [formGadPillar, setFormGadPillar] = useState<GADMainstreamingPillar>('CURRICULUM');
  const [formCmoIndicatorId, setFormCmoIndicatorId] = useState<number | undefined>(undefined);
  const [formGenderIssue, setFormGenderIssue] = useState<string>('');
  const [formCauseOfIssue, setFormCauseOfIssue] = useState<string>('');
  const [formGadObjective, setFormGadObjective] = useState<string>('');
  const [formGadBudget, setFormGadBudget] = useState<number>(0);
  const [formGadOriginalProgramBudget, setFormGadOriginalProgramBudget] = useState<number>(0);
  const [formHgdgScore, setFormHgdgScore] = useState<number>(8);
  const [formSourceOfBudget, setFormSourceOfBudget] = useState<string>('GAA');
  const [formTargetMale, setFormTargetMale] = useState<number>(0);
  const [formTargetFemale, setFormTargetFemale] = useState<number>(0);

  // Monthly Accomplishment Modal State (Actual Month Log)
  const [isMonthlyLogDialogOpen, setIsMonthlyLogDialogOpen] = useState(false);
  const [loggingItem, setLoggingItem] = useState<QualityObjectiveItem | null>(null);
  const [selectedLogMonth, setSelectedLogMonth] = useState<number>(1);
  const [logImplemented, setLogImplemented] = useState<boolean>(true);
  const [logOutput, setLogOutput] = useState<string>('');
  const [logAttainment, setLogAttainment] = useState<number>(100);
  const [logEvidenceLink, setLogEvidenceLink] = useState<string>('');
  const [logNotes, setLogNotes] = useState<string>('');
  const [isSavingLog, setIsSavingLog] = useState(false);
  // GAD & SDD State in Log Monthly Accomplishment Modal
  const [logHasGadComponent, setLogHasGadComponent] = useState<boolean>(false);
  const [logMaleJoined, setLogMaleJoined] = useState<number>(0);
  const [logFemaleJoined, setLogFemaleJoined] = useState<number>(0);
  const [logShowSectors, setLogShowSectors] = useState<boolean>(false);
  const [logSectors, setLogSectors] = useState<Partial<Record<GADSector, { male: number; female: number }>>>({});
  const [logGadActualCost, setLogGadActualCost] = useState<number>(0);
  const [logGadVarianceRemarks, setLogGadVarianceRemarks] = useState<string>('');
  const [logGadCategory, setLogGadCategory] = useState<GADCategory>('CLIENT-FOCUSED ACTIVITIES');
  const [logGadPillar, setLogGadPillar] = useState<GADMainstreamingPillar>('CURRICULUM');
  const [logCmoIndicatorId, setLogCmoIndicatorId] = useState<number | undefined>(undefined);
  const [logGenderIssue, setLogGenderIssue] = useState<string>('');

  // Analysis & Problems Encountered State
  const [analysisBelowTarget, setAnalysisBelowTarget] = useState('');
  const [problemsEncountered, setProblemsEncountered] = useState('');
  const [isSavingAnalysis, setIsSavingAnalysis] = useState(false);

  // Executive Triage, Filter & Header Presentation State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'needs-update' | 'overdue' | 'this-month' | 'achieved' | 'gad-component'
  >('all');
  const [inChargeFilter, setInChargeFilter] = useState<string>('all');
  const [isHeaderExpanded, setIsHeaderExpanded] = useState<boolean>(false);

  // Fetch Units and Campuses for Superusers
  const allUnitsQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'units') : null), [firestore]);
  const { data: allUnits } = useCollection<Unit>(allUnitsQuery);

  const allCampusesQuery = useMemoFirebase(() => (firestore ? collection(firestore, 'campuses') : null), [firestore]);
  const { data: allCampuses } = useCollection<Campus>(allCampusesQuery);

  // Set and sync selected unit when active designation changes
  useEffect(() => {
    if (userProfile?.unitId) {
      setSelectedUnitId(userProfile.unitId);
    } else if (!selectedUnitId && allUnits && allUnits.length > 0) {
      setSelectedUnitId(allUnits[0].id);
    }
  }, [userProfile?.unitId, userProfile?.campusId, allUnits]);

  const currentUnit = useMemo(() => {
    return allUnits?.find((u) => u.id === selectedUnitId) || null;
  }, [allUnits, selectedUnitId]);

  const currentCampus = useMemo(() => {
    if (!currentUnit?.campusIds || !allCampuses) return 'Main Campus';
    const c = allCampuses.find((camp) => currentUnit.campusIds?.includes(camp.id));
    return c?.name || 'Main Campus';
  }, [currentUnit, allCampuses]);

  // Fetch VP Strategic Goals for the Year
  const goalsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vpStrategicGoals'), where('year', '==', selectedYear));
  }, [firestore, selectedYear]);
  const { data: vpGoals } = useCollection<VpStrategicGoal>(goalsQuery);

  // Fetch or Create OperationalPlan Document
  const planDocId = useMemo(() => {
    if (!selectedUnitId) return null;
    return `op_${selectedYear}_${selectedCycle}_${selectedUnitId}`;
  }, [selectedYear, selectedCycle, selectedUnitId]);

  const altPlanDocId = useMemo(() => {
    if (!selectedUnitId) return null;
    return `${selectedYear}-${selectedUnitId}-${selectedCycle}`;
  }, [selectedYear, selectedCycle, selectedUnitId]);

  const monitoringPlanIds = useMemo(
    () => getEomsPlanDataIds(selectedYear, selectedCycle, selectedUnitId),
    [selectedYear, selectedCycle, selectedUnitId],
  );
  const firstCyclePlanIds = useMemo(
    () => getEomsPlanDataIds(selectedYear, 'first', selectedUnitId),
    [selectedYear, selectedUnitId],
  );

  const planRef = useMemoFirebase(() => {
    if (!firestore || !planDocId) return null;
    return doc(firestore, 'operationalPlans', planDocId);
  }, [firestore, planDocId]);
  const { data: primaryPlanDoc } = useDoc<OperationalPlanDocument>(planRef);

  const altPlanRef = useMemoFirebase(() => {
    if (!firestore || !altPlanDocId) return null;
    return doc(firestore, 'operationalPlans', altPlanDocId);
  }, [firestore, altPlanDocId]);
  const { data: altPlanDoc } = useDoc<OperationalPlanDocument>(altPlanRef);

  const planDoc = primaryPlanDoc || altPlanDoc;

  // Sync Analysis & Problems from planDoc
  useEffect(() => {
    if (planDoc) {
      setAnalysisBelowTarget(planDoc.analysisBelowTarget || '');
      setProblemsEncountered(planDoc.problemsEncountered || '');
      setMetaBaselineData(planDoc.baselineData || '2021: 100%');
      setMetaPolicyIndicator(
        planDoc.policyIndicator ||
          'Relevant and quality tertiary education is ensured and inclusive growth and access of deserving but poor students to quality tertiary education are increased',
      );
      setMetaUnitQualityObjective(
        planDoc.unitQualityObjective ||
          'To ensure that institutional systems are fully certified by National and International Assessment Bodies',
      );
      setMetaPreparedByName(
        planDoc.preparedByName || `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim(),
      );
      setMetaPreparedByTitle(planDoc.preparedByTitle || 'Accreditation Head / Unit Head');
      setMetaReviewedByName(planDoc.reviewedByName || '');
      setMetaReviewedByTitle(planDoc.reviewedByTitle || 'Supervising Official');
      setMetaApprovedByName(planDoc.approvedByName || 'DR. MERIAN P. CATAJAY-MANI');
      setMetaApprovedByTitle(planDoc.approvedByTitle || 'University President');
    }
  }, [planDoc, userProfile]);

  // Query Quality Objectives
  const qomQuery = useMemoFirebase(() => {
    if (!firestore || monitoringPlanIds.length === 0) return null;
    return query(collection(firestore, 'qualityObjectives'), where('planId', 'in', monitoringPlanIds));
  }, [firestore, monitoringPlanIds]);
  const { data: rawQomItems, isLoading: isLoadingQom } = useCollection<QualityObjectiveItem>(qomQuery);

  // Query Operational Plan Items
  const opQuery = useMemoFirebase(() => {
    if (!firestore || monitoringPlanIds.length === 0) return null;
    return query(collection(firestore, 'operationalPlanItems'), where('planId', 'in', monitoringPlanIds));
  }, [firestore, monitoringPlanIds]);
  const { data: rawOpItems, isLoading: isLoadingOp } = useCollection<OperationalPlanItem>(opQuery);

  // Unified items list merging QualityObjectives and OperationalPlanItems
  const unifiedMonitoringItems = useMemo<QualityObjectiveItem[]>(() => {
    const isFinalCycle = selectedCycle === 'final';
    const firstPlanIdSet = new Set(firstCyclePlanIds);
    const itemKey = (objective: string | undefined, task: string | undefined, fallbackId: string) => {
      const key = `${objective?.trim().toLowerCase() || ''}|${task?.trim().toLowerCase() || ''}`;
      return key === '|' ? fallbackId : key;
    };
    const allQoms = rawQomItems || [];
    const allOps = rawOpItems || [];
    const finalQoms = isFinalCycle ? allQoms.filter((item) => !firstPlanIdSet.has(item.planId || '')) : allQoms;
    const firstQoms = isFinalCycle ? allQoms.filter((item) => firstPlanIdSet.has(item.planId || '')) : [];
    const finalOps = isFinalCycle ? allOps.filter((item) => !firstPlanIdSet.has(item.planId || '')) : allOps;
    const firstOps = isFinalCycle ? allOps.filter((item) => firstPlanIdSet.has(item.planId || '')) : [];

    const finalQomKeys = new Set(finalQoms.map((item) => itemKey(item.objectiveText, item.taskText, item.id)));
    const baselineQoms = firstQoms
      .filter((item) => !finalQomKeys.has(itemKey(item.objectiveText, item.taskText, item.id)))
      .map((item) => ({
        ...item,
        id: `syn_baseline_qom_${item.id}`,
        planId: planDocId || item.planId,
        cycleId: 'final' as const,
        opItemId: undefined,
      }));
    const result: QualityObjectiveItem[] = [...finalQoms, ...baselineQoms];
    const finalOpKeys = new Set(finalOps.map((item) => itemKey(item.objective, item.tasks, item.id)));
    const ops = [
      ...finalOps,
      ...firstOps.filter((item) => !finalOpKeys.has(itemKey(item.objective, item.tasks, item.id))),
    ];

    ops.forEach((op) => {
      const alreadyLinked = result.some(
        (q) =>
          (op.planId && q.opItemId === op.id) ||
          itemKey(q.objectiveText, q.taskText, q.id) === itemKey(op.objective, op.tasks, op.id),
      );

      if (!alreadyLinked) {
        const isFirstCycleBaseline = isFinalCycle && firstPlanIdSet.has(op.planId || '');
        // Synthesize QOM entry for this OP item
        let activeM = [1, 2, 3];
        if (op.timelineStart && op.timelineEnd) {
          const s = op.timelineStart.toLowerCase();
          const e = op.timelineEnd.toLowerCase();
          const mList: number[] = [];
          MONTH_ABBRS.forEach((m, idx) => {
            if (s.includes(m.toLowerCase()) || e.includes(m.toLowerCase())) {
              mList.push(idx + 1);
            }
          });
          if (mList.length > 0) activeM = mList;
        }

        result.push({
          id: `syn_${isFirstCycleBaseline ? 'baseline_' : ''}${op.id}`,
          planId: planDocId || op.planId,
          unitId: selectedUnitId || op.unitId,
          year: selectedYear,
          cycleId: selectedCycle,
          objectiveText: op.objective || 'Unit Quality Objective',
          taskText: op.tasks || 'Action Plan Task',
          targetIndicator: op.successIndicator || '100% completion',
          activeMonths: activeM,
          inCharge: op.personsResponsible || 'QA UNIT',
          resourcesNeeded:
            op.resources ||
            (op.budget
              ? `₱${op.budget.toLocaleString()} / Materials`
              : 'Human Resource / Budget / Supplies & Materials'),
          responsiblePerson: op.personsResponsible || 'Unit Head',
          status:
            op.status === 'Approved' || op.status === 'Achieved' || op.isCompleted
              ? 'Achieved'
              : op.progressUpdates
                ? 'Ongoing'
                : 'Pending',
          actualOutput: op.progressUpdates || '',
          movLink: op.movDriveLink || '',
          remarks: op.remarks || '',
          attainmentPercentage: op.actualMetricValue ?? op.attainmentPercentage ?? 0,
          opItemId: isFirstCycleBaseline ? undefined : op.id,
          hasGadComponent: op.hasGadComponent || false,
          gadCategory: op.gadCategory,
          gadPillar: op.gadPillar,
          cmoIndicatorId: op.cmoIndicatorId,
          genderIssue: op.genderIssue,
          causeOfIssue: op.causeOfIssue,
          gadObjective: op.gadObjective,
          gadBudget: op.gadBudget ?? op.budget,
          gadOriginalProgramBudget: op.gadOriginalProgramBudget,
          hgdgScore: op.hgdgScore,
          hgdgAttributionRate: op.hgdgAttributionRate,
          sourceOfBudget: op.sourceOfBudget,
          gadTargetBeneficiaries: op.gadTargetBeneficiaries,
          gadPlanId: op.gadPlanId,
          createdAt: op.createdAt,
        });
      }
    });

    return result;
  }, [rawQomItems, rawOpItems, planDocId, selectedUnitId, selectedYear, selectedCycle, firstCyclePlanIds]);

  const isApproved = planDoc?.status === 'Approved';
  const isSubmitted = planDoc?.status === 'Submitted';
  const isNeedsRevision = planDoc?.status === 'NeedsRevision';
  const isDraft = !planDoc || planDoc.status === 'Draft' || isNeedsRevision;

  const canApprove = isAdmin || isSupervisor || userRole === 'Vice President' || userRole === 'Campus Director';
  const canEditBaseline = isDraft;
  const canEditAccomplishment = isApproved || isDraft;

  // VP Office Context detection & permissions
  const userVpContext = useMemo(() => getUserVpContext(userProfile, allUnits), [userProfile, allUnits]);
  const canManageVpGoals = isAdmin || isSupervisor || userVpContext.isVpOffice;

  // Monthly Data Calculations for Data Information Table & Illustration Chart
  const monthlyStats = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const monthNum = i + 1;
      let planCount = 0;
      let actualCount = 0;

      unifiedMonitoringItems.forEach((item) => {
        const isPlanned = item.activeMonths?.includes(monthNum);
        const isActual =
          Boolean(item.monthlyAccomplishments?.[monthNum]?.implemented) ||
          Boolean(item.actualMonths?.includes(monthNum));

        if (isPlanned) planCount++;
        if (isActual) actualCount++;
      });

      const percent = planCount > 0 ? Math.round((actualCount / planCount) * 100) : actualCount > 0 ? 100 : 0;

      return {
        monthNum,
        name: MONTH_ABBRS[i],
        fullName: MONTH_NAMES[i],
        plan: planCount,
        actual: actualCount,
        accomplishment: percent,
      };
    });
  }, [unifiedMonitoringItems]);

  const totalPlan = useMemo(() => monthlyStats.reduce((acc, curr) => acc + curr.plan, 0), [monthlyStats]);
  const totalActual = useMemo(() => monthlyStats.reduce((acc, curr) => acc + curr.actual, 0), [monthlyStats]);
  const totalAccomplishment = useMemo(() => {
    if (totalPlan > 0) return Math.round((totalActual / totalPlan) * 100);
    return totalActual > 0 ? 100 : 0;
  }, [totalPlan, totalActual]);

  const chartData = useMemo(() => {
    return [
      ...monthlyStats.map((s) => ({
        name: s.name,
        plan: s.plan,
        actual: s.actual,
        accomplishment: s.accomplishment,
      })),
      {
        name: 'TOTAL',
        plan: totalPlan,
        actual: totalActual,
        accomplishment: totalAccomplishment,
      },
    ];
  }, [monthlyStats, totalPlan, totalActual, totalAccomplishment]);

  const currentMonthNum = useMemo(() => new Date().getMonth() + 1, []);

  // Executive High-Level Performance Metrics
  const executiveMetrics = useMemo(() => {
    const totalItems = unifiedMonitoringItems.length;
    let achievedCount = 0;
    let overdueCount = 0;
    let thisMonthPlannedCount = 0;
    let thisMonthConductedCount = 0;
    let needsUpdateCount = 0;
    let movCount = 0;
    let gadComponentCount = 0;

    unifiedMonitoringItems.forEach((item) => {
      const hasGad =
        Boolean(item.hasGadComponent) ||
        Object.values(item.monthlyAccomplishments || {}).some(
          (a) => Boolean(a?.hasGadComponent) || (a?.gadParticipants?.male || 0) + (a?.gadParticipants?.female || 0) > 0,
        );
      if (hasGad) gadComponentCount++;
      const activeMonths = item.activeMonths || [];
      const actualMonths =
        item.actualMonths ||
        Object.keys(item.monthlyAccomplishments || {})
          .filter((m) => item.monthlyAccomplishments?.[Number(m)]?.implemented)
          .map(Number);

      const plannedCount = activeMonths.length;
      const conductedPlannedCount = activeMonths.filter((m) => actualMonths.includes(m)).length;
      const isAchieved =
        item.status === 'Achieved' || (plannedCount > 0 && conductedPlannedCount === plannedCount && plannedCount > 0);
      const isOverdue = activeMonths.some((m) => m < currentMonthNum && !actualMonths.includes(m)) && !isAchieved;
      const isThisMonth = activeMonths.includes(currentMonthNum);
      const isThisMonthConducted = actualMonths.includes(currentMonthNum);

      const accomplishmentEntries = Object.entries(item.monthlyAccomplishments || {}).filter(
        ([_, val]) => val && (val.implemented || val.notes || val.output || val.attainment !== undefined),
      );
      const hasUpdate =
        accomplishmentEntries.length > 0 ||
        Boolean(item.actualOutput && item.actualOutput.trim()) ||
        (item.attainmentPercentage !== undefined && item.attainmentPercentage > 0) ||
        Boolean(item.remarks && item.remarks.trim());

      const hasMov =
        Boolean(item.movLink && item.movLink.trim()) ||
        Object.values(item.monthlyAccomplishments || {}).some((a) => Boolean(a?.evidenceLink));

      if (isAchieved) achievedCount++;
      if (isOverdue) overdueCount++;
      if (isThisMonth) {
        thisMonthPlannedCount++;
        if (isThisMonthConducted) thisMonthConductedCount++;
      }
      if (hasMov) movCount++;

      if (!isAchieved && (isOverdue || (isThisMonth && !isThisMonthConducted) || !hasUpdate)) {
        needsUpdateCount++;
      }
    });

    const ongoingCount = Math.max(0, totalItems - achievedCount);
    const overallProgressPercent = totalItems > 0 ? Math.round((achievedCount / totalItems) * 100) : 0;

    return {
      totalItems,
      achievedCount,
      ongoingCount,
      overdueCount,
      thisMonthPlannedCount,
      thisMonthConductedCount,
      needsUpdateCount,
      movCount,
      gadComponentCount,
      overallProgressPercent,
    };
  }, [unifiedMonitoringItems, currentMonthNum]);

  // Distinct in-charge personnel for filter dropdown
  const distinctInChargeList = useMemo(() => {
    const set = new Set<string>();
    unifiedMonitoringItems.forEach((i) => {
      const name = (i.inCharge || i.responsiblePerson || '').trim();
      if (name) set.add(name);
    });
    return Array.from(set).sort();
  }, [unifiedMonitoringItems]);

  // Filtered monitoring items according to active triage filters & search
  const filteredMonitoringItems = useMemo(() => {
    return unifiedMonitoringItems.filter((item) => {
      const activeMonths = item.activeMonths || [];
      const actualMonths =
        item.actualMonths ||
        Object.keys(item.monthlyAccomplishments || {})
          .filter((m) => item.monthlyAccomplishments?.[Number(m)]?.implemented)
          .map(Number);

      const plannedCount = activeMonths.length;
      const conductedPlannedCount = activeMonths.filter((m) => actualMonths.includes(m)).length;
      const isAchieved =
        item.status === 'Achieved' || (plannedCount > 0 && conductedPlannedCount === plannedCount && plannedCount > 0);
      const isOverdue = activeMonths.some((m) => m < currentMonthNum && !actualMonths.includes(m)) && !isAchieved;
      const isThisMonth = activeMonths.includes(currentMonthNum);
      const isThisMonthConducted = actualMonths.includes(currentMonthNum);

      const accomplishmentEntries = Object.entries(item.monthlyAccomplishments || {}).filter(
        ([_, val]) => val && (val.implemented || val.notes || val.output || val.attainment !== undefined),
      );
      const hasUpdate =
        accomplishmentEntries.length > 0 ||
        Boolean(item.actualOutput && item.actualOutput.trim()) ||
        (item.attainmentPercentage !== undefined && item.attainmentPercentage > 0) ||
        Boolean(item.remarks && item.remarks.trim());

      const needsUpdate = !isAchieved && (isOverdue || (isThisMonth && !isThisMonthConducted) || !hasUpdate);

      const hasGad =
        Boolean(item.hasGadComponent) ||
        Object.values(item.monthlyAccomplishments || {}).some(
          (a) => Boolean(a?.hasGadComponent) || (a?.gadParticipants?.male || 0) + (a?.gadParticipants?.female || 0) > 0,
        );

      // Status Filter
      if (statusFilter === 'achieved' && !isAchieved) return false;
      if (statusFilter === 'overdue' && !isOverdue) return false;
      if (statusFilter === 'this-month' && !isThisMonth) return false;
      if (statusFilter === 'needs-update' && !needsUpdate) return false;
      if (statusFilter === 'gad-component' && !hasGad) return false;

      // In-charge filter
      if (inChargeFilter !== 'all') {
        const itemPerson = (item.inCharge || item.responsiblePerson || '').toLowerCase();
        if (!itemPerson.includes(inChargeFilter.toLowerCase())) return false;
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const textToMatch =
          `${item.taskText || ''} ${item.objectiveText || ''} ${item.targetIndicator || ''} ${item.inCharge || ''} ${item.responsiblePerson || ''} ${item.actualOutput || ''} ${item.remarks || ''}`.toLowerCase();
        if (!textToMatch.includes(q)) return false;
      }

      return true;
    });
  }, [unifiedMonitoringItems, statusFilter, inChargeFilter, searchQuery, currentMonthNum]);

  // Ensure parent OperationalPlan document exists
  const ensureParentPlanDoc = async () => {
    if (!firestore || !planDocId || !selectedUnitId || !userProfile) return;
    if (!planDoc) {
      await setDoc(doc(firestore, 'operationalPlans', planDocId), {
        id: planDocId,
        unitId: selectedUnitId,
        unitName: currentUnit?.name || userProfile.unitName || 'Unit',
        campusId: currentUnit?.campusIds?.[0] || userProfile.campusId || 'Main',
        year: selectedYear,
        cycleId: selectedCycle,
        status: 'Draft',
        opControlNumber: `QAO-01-025-${selectedYear}-${selectedUnitId.slice(0, 5).toUpperCase()}`,
        baselineData: metaBaselineData || '2021: 100%',
        policyIndicator: metaPolicyIndicator,
        unitQualityObjective: metaUnitQualityObjective,
        preparedById: userProfile.id,
        preparedByName: metaPreparedByName || `${userProfile.firstName} ${userProfile.lastName}`,
        preparedByTitle: metaPreparedByTitle,
        reviewedByName: metaReviewedByName,
        reviewedByTitle: metaReviewedByTitle,
        approvedByName: metaApprovedByName,
        approvedByTitle: metaApprovedByTitle,
        analysisBelowTarget: analysisBelowTarget || '',
        problemsEncountered: problemsEncountered || '',
        preparedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  // Open Add / Edit Action Plan Dialog
  const handleOpenActionPlanDialog = (item?: QualityObjectiveItem) => {
    if (item) {
      setEditingItem(item);
      setFormObjectiveText(item.objectiveText || '');
      setFormTaskText(item.taskText || '');
      setFormInCharge(item.inCharge || item.responsiblePerson || 'QA UNIT');
      setFormResourcesNeeded(item.resourcesNeeded || 'Human Resource / Budget / Supplies & Materials');
      setFormBudget(item.gadBudget || 0);
      setFormTargetIndicator(item.targetIndicator || '');
      setFormStatus(item.status || 'Ongoing');
      setFormRemarks(item.remarks || '');
      setFormActiveMonths(item.activeMonths || [1, 2, 3]);
      setFormVpGoalId('none');
      // GAD fields
      setFormHasGadComponent(Boolean(item.hasGadComponent));
      setFormGadCategory(item.gadCategory || 'CLIENT-FOCUSED ACTIVITIES');
      setFormGadPillar(item.gadPillar || 'CURRICULUM');
      setFormCmoIndicatorId(item.cmoIndicatorId);
      setFormGenderIssue(item.genderIssue || '');
      setFormCauseOfIssue(item.causeOfIssue || '');
      setFormGadObjective(item.gadObjective || '');
      setFormGadBudget(item.gadBudget || 0);
      setFormGadOriginalProgramBudget(item.gadOriginalProgramBudget || item.gadBudget || 0);
      setFormHgdgScore(item.hgdgScore ?? 8);
      setFormSourceOfBudget(item.sourceOfBudget || 'GAA');
      setFormTargetMale(item.gadTargetBeneficiaries?.male || 0);
      setFormTargetFemale(item.gadTargetBeneficiaries?.female || 0);
    } else {
      setEditingItem(null);
      setFormObjectiveText(metaUnitQualityObjective || 'To ensure institutional compliance and quality objectives');
      setFormTaskText('');
      setFormInCharge(currentUnit?.name || 'QA UNIT');
      setFormResourcesNeeded('Human Resource / Budget / Supplies & Materials');
      setFormBudget(0);
      setFormTargetIndicator('100% implementation of planned activities');
      setFormStatus('Ongoing');
      setFormRemarks('');
      setFormActiveMonths([new Date().getMonth() + 1]);
      setFormVpGoalId('none');
      // GAD fields reset
      setFormHasGadComponent(false);
      setFormGadCategory('CLIENT-FOCUSED ACTIVITIES');
      setFormGadPillar('CURRICULUM');
      setFormCmoIndicatorId(undefined);
      setFormGenderIssue('');
      setFormCauseOfIssue('');
      setFormGadObjective('');
      setFormGadBudget(0);
      setFormGadOriginalProgramBudget(0);
      setFormHgdgScore(8);
      setFormSourceOfBudget('GAA');
      setFormTargetMale(0);
      setFormTargetFemale(0);
    }
    setIsActionPlanDialogOpen(true);
  };

  // Save Action Plan (Writes to qualityObjectives, operationalPlanItems, AND gadPlans if GAD Component is enabled)
  const handleSaveActionPlan = async () => {
    if (!firestore || !planDocId || !selectedUnitId || !userProfile) return;
    if (!formTaskText.trim()) {
      toast({
        title: 'Action Plan Required',
        description: 'Please enter the Action Plan / Program title.',
        variant: 'destructive',
      });
      return;
    }

    try {
      await ensureParentPlanDoc();

      const vpGoal = vpGoals?.find((g) => g.id === formVpGoalId);
      const startMonthName = formActiveMonths.length > 0 ? MONTH_NAMES[Math.min(...formActiveMonths) - 1] : 'Jan.';
      const endMonthName = formActiveMonths.length > 0 ? MONTH_NAMES[Math.max(...formActiveMonths) - 1] : 'Dec.';

      const hgdgAttrRate =
        formGadCategory === 'ATTRIBUTED PROGRAM' ? calculateHgdgAttributionRate(Number(formHgdgScore) || 0) : 1;
      const computedGadBudget =
        formGadCategory === 'ATTRIBUTED PROGRAM' && Number(formGadOriginalProgramBudget) > 0
          ? Number((Number(formGadOriginalProgramBudget) * hgdgAttrRate).toFixed(2))
          : Number(formGadBudget) || Number(formBudget) || 0;

      const gadCommonFields = {
        hasGadComponent: formHasGadComponent,
        gadCategory: formHasGadComponent ? formGadCategory : null,
        gadPillar: formHasGadComponent ? formGadPillar : null,
        cmoIndicatorId: formHasGadComponent && formCmoIndicatorId ? Number(formCmoIndicatorId) : null,
        genderIssue: formHasGadComponent ? formGenderIssue.trim() : '',
        causeOfIssue: formHasGadComponent ? formCauseOfIssue.trim() : '',
        gadObjective: formHasGadComponent ? formGadObjective.trim() : '',
        gadBudget: formHasGadComponent ? computedGadBudget : 0,
        gadOriginalProgramBudget: formHasGadComponent ? Number(formGadOriginalProgramBudget) || computedGadBudget : 0,
        hgdgScore: formHasGadComponent && formGadCategory === 'ATTRIBUTED PROGRAM' ? Number(formHgdgScore) || 0 : null,
        hgdgAttributionRate: formHasGadComponent && formGadCategory === 'ATTRIBUTED PROGRAM' ? hgdgAttrRate : null,
        sourceOfBudget: formHasGadComponent ? formSourceOfBudget : 'GAA',
        gadTargetBeneficiaries: formHasGadComponent
          ? { male: Number(formTargetMale) || 0, female: Number(formTargetFemale) || 0 }
          : { male: 0, female: 0 },
      };

      let savedQomId = editingItem?.id || '';
      let savedOpId = editingItem?.opItemId || '';

      if (editingItem && !editingItem.id.startsWith('syn_')) {
        // Update existing QualityObjective
        await updateDoc(doc(firestore, 'qualityObjectives', editingItem.id), {
          objectiveText: formObjectiveText.trim(),
          taskText: formTaskText.trim(),
          targetIndicator: formTargetIndicator.trim(),
          inCharge: formInCharge.trim(),
          resourcesNeeded: formResourcesNeeded.trim(),
          responsiblePerson: formInCharge.trim(),
          activeMonths: formActiveMonths,
          status: formStatus,
          remarks: formRemarks.trim(),
          ...gadCommonFields,
          updatedAt: serverTimestamp(),
        });

        // Sync with Operational Plan Item
        if (editingItem.opItemId) {
          await updateDoc(doc(firestore, 'operationalPlanItems', editingItem.opItemId), {
            objective: formObjectiveText.trim(),
            tasks: formTaskText.trim(),
            timelineStart: `${startMonthName} ${selectedYear}`,
            timelineEnd: `${endMonthName} ${selectedYear}`,
            personsResponsible: formInCharge.trim(),
            resources: formResourcesNeeded.trim(),
            budget: Number(formBudget) || computedGadBudget || 0,
            successIndicator: formTargetIndicator.trim(),
            remarks: formRemarks.trim(),
            status: formStatus,
            ...gadCommonFields,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        // Create new item in both collections
        const newOpRef = await addDoc(collection(firestore, 'operationalPlanItems'), {
          planId: planDocId,
          unitId: selectedUnitId,
          year: selectedYear,
          sortOrder: unifiedMonitoringItems.length + 1,
          objective: formObjectiveText.trim(),
          vpObjectiveId: formVpGoalId === 'none' ? '' : formVpGoalId,
          vpObjectiveTitle: vpGoal?.title || '',
          tasks: formTaskText.trim(),
          timelineStart: `${startMonthName} ${selectedYear}`,
          timelineEnd: `${endMonthName} ${selectedYear}`,
          personsResponsible: formInCharge.trim(),
          resources: formResourcesNeeded.trim(),
          budget: Number(formBudget) || computedGadBudget || 0,
          successIndicator: formTargetIndicator.trim(),
          targetMetricValue: 100,
          targetMetricUnit: '%',
          isBaselineLocked: false,
          progressUpdates: '',
          remarks: formRemarks.trim(),
          ...gadCommonFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const newQomRef = await addDoc(collection(firestore, 'qualityObjectives'), {
          planId: planDocId,
          unitId: selectedUnitId,
          year: selectedYear,
          cycleId: selectedCycle,
          objectiveText: formObjectiveText.trim(),
          taskText: formTaskText.trim(),
          targetIndicator: formTargetIndicator.trim(),
          activeMonths: formActiveMonths,
          inCharge: formInCharge.trim(),
          resourcesNeeded: formResourcesNeeded.trim(),
          responsiblePerson: formInCharge.trim(),
          status: formStatus,
          remarks: formRemarks.trim(),
          opItemId: newOpRef.id,
          ...gadCommonFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        savedQomId = newQomRef.id;
        savedOpId = newOpRef.id;
      }

      // Sync to GAD Corner (`gadPlans` GPB Registry)
      if (savedQomId) {
        const campusObjId = currentUnit?.campusIds?.[0] || userProfile.campusId || '';
        const syncedGadPlanId = await syncActionPlanToGadPlan({
          firestore,
          planId: planDocId,
          qomId: savedQomId,
          opItemId: savedOpId,
          unitId: selectedUnitId,
          unitName: currentUnit?.name || '',
          campusId: campusObjId,
          year: selectedYear,
          objectiveText: formObjectiveText.trim(),
          taskText: formTaskText.trim(),
          targetIndicator: formTargetIndicator.trim(),
          responsiblePerson: formInCharge.trim(),
          inCharge: formInCharge.trim(),
          hasGadComponent: formHasGadComponent,
          gadCategory: formGadCategory,
          gadPillar: formGadPillar,
          cmoIndicatorId: formCmoIndicatorId,
          genderIssue: formGenderIssue,
          causeOfIssue: formCauseOfIssue,
          gadObjective: formGadObjective,
          gadBudget: computedGadBudget,
          gadOriginalProgramBudget: Number(formGadOriginalProgramBudget) || computedGadBudget,
          hgdgScore: Number(formHgdgScore) || 0,
          sourceOfBudget: formSourceOfBudget,
          gadTargetBeneficiaries: {
            male: Number(formTargetMale) || 0,
            female: Number(formTargetFemale) || 0,
          },
          existingGadPlanId: editingItem?.gadPlanId,
        });

        if (syncedGadPlanId) {
          await updateDoc(doc(firestore, 'qualityObjectives', savedQomId), { gadPlanId: syncedGadPlanId });
          if (savedOpId) {
            await updateDoc(doc(firestore, 'operationalPlanItems', savedOpId), { gadPlanId: syncedGadPlanId });
          }
        }
      }

      toast({
        title: editingItem ? 'Monitoring Updated' : 'Action Plan Created',
        description: formHasGadComponent
          ? 'Synchronized with Operational Plan and GAD Corner (GPB Monitoring).'
          : 'Synchronized with Quality Objectives Monitoring and Operational Plan.',
      });

      setIsActionPlanDialogOpen(false);
    } catch (e: any) {
      console.error('Error saving action plan:', e);
      toast({ title: 'Save Failed', description: e.message, variant: 'destructive' });
    }
  };

  // Toggle Planned Month (Red Bar)
  const handleTogglePlanMonth = async (item: QualityObjectiveItem, month: number) => {
    if (!firestore || !planDocId) return;
    if (isApproved && !canApprove) {
      toast({
        title: 'Plan Locked',
        description: 'Baseline schedule is approved. Request revision from VP to modify planned months.',
        variant: 'destructive',
      });
      return;
    }

    try {
      await ensureParentPlanDoc();
      const currentMonths = item.activeMonths || [];
      const newMonths = currentMonths.includes(month)
        ? currentMonths.filter((m) => m !== month)
        : [...currentMonths, month].sort((a, b) => a - b);

      let targetQomId = item.id;
      if (item.id.startsWith('syn_')) {
        const addedDoc = await addDoc(collection(firestore, 'qualityObjectives'), {
          planId: planDocId,
          unitId: selectedUnitId,
          year: selectedYear,
          cycleId: selectedCycle,
          objectiveText: item.objectiveText,
          taskText: item.taskText,
          targetIndicator: item.targetIndicator,
          activeMonths: newMonths,
          inCharge: item.inCharge || item.responsiblePerson || 'QA UNIT',
          resourcesNeeded: item.resourcesNeeded || 'Human Resource / Budget / Supplies & Materials',
          responsiblePerson: item.responsiblePerson || 'Unit Head',
          status: item.status || 'Ongoing',
          opItemId: item.opItemId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        targetQomId = addedDoc.id;
      } else {
        await updateDoc(doc(firestore, 'qualityObjectives', targetQomId), {
          activeMonths: newMonths,
          updatedAt: serverTimestamp(),
        });
      }

      // Sync timeline in Operational Plan Item
      if (item.opItemId && newMonths.length > 0) {
        const sM = MONTH_NAMES[Math.min(...newMonths) - 1];
        const eM = MONTH_NAMES[Math.max(...newMonths) - 1];
        await updateDoc(doc(firestore, 'operationalPlanItems', item.opItemId), {
          timelineStart: `${sM} ${selectedYear}`,
          timelineEnd: `${eM} ${selectedYear}`,
          updatedAt: serverTimestamp(),
        });
      }

      toast({
        title: 'Planned Schedule Updated',
        description: `${item.taskText}: ${newMonths.includes(month) ? 'Added' : 'Removed'} ${MONTH_NAMES[month - 1]} from plan schedule.`,
      });
    } catch (e: any) {
      console.error('Error toggling plan month:', e);
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    }
  };

  // Open Log Accomplishment Modal for Actual Month (Blue Bar)
  const handleOpenMonthlyLogDialog = (item: QualityObjectiveItem, month: number) => {
    setLoggingItem(item);
    setSelectedLogMonth(month);

    const existingAcc = item.monthlyAccomplishments?.[month];
    if (existingAcc) {
      setLogImplemented(existingAcc.implemented ?? true);
      setLogOutput(existingAcc.output || '');
      setLogAttainment(existingAcc.attainment ?? 100);
      setLogEvidenceLink(existingAcc.evidenceLink || '');
      setLogNotes(existingAcc.notes || '');
      // GAD & SDD fields for this month
      setLogHasGadComponent(Boolean(existingAcc.hasGadComponent ?? item.hasGadComponent));
      setLogMaleJoined(existingAcc.gadParticipants?.male ?? 0);
      setLogFemaleJoined(existingAcc.gadParticipants?.female ?? 0);
      setLogSectors(existingAcc.gadParticipants?.sectors || {});
      setLogShowSectors(
        Boolean(existingAcc.gadParticipants?.sectors && Object.keys(existingAcc.gadParticipants.sectors).length > 0),
      );
      setLogGadActualCost(existingAcc.gadActualCost ?? item.gadBudget ?? 0);
      setLogGadVarianceRemarks(existingAcc.gadVarianceRemarks || '');
    } else {
      const isConducted = item.actualMonths?.includes(month);
      setLogImplemented(isConducted ? true : true);
      setLogOutput(item.actualOutput || '');
      setLogAttainment(item.attainmentPercentage || 100);
      setLogEvidenceLink(item.movLink || '');
      setLogNotes(item.remarks || '');
      // Pre-fill GAD checkbox if parent Action Plan has a GAD component
      setLogHasGadComponent(Boolean(item.hasGadComponent));
      setLogMaleJoined(0);
      setLogFemaleJoined(0);
      setLogSectors({});
      setLogShowSectors(false);
      setLogGadActualCost(item.gadBudget || 0);
      setLogGadVarianceRemarks('');
    }
    setLogGadCategory(item.gadCategory || 'CLIENT-FOCUSED ACTIVITIES');
    setLogGadPillar(item.gadPillar || 'CURRICULUM');
    setLogCmoIndicatorId(item.cmoIndicatorId);
    setLogGenderIssue(item.genderIssue || '');

    setIsMonthlyLogDialogOpen(true);
  };

  // Save Monthly Accomplishment Entry (and sync Gender Component & Male/Female SDD to GAD Corner)
  const handleSaveMonthlyAccomplishment = async () => {
    if (!firestore || !loggingItem || !planDocId || !userProfile) return;
    setIsSavingLog(true);

    try {
      await ensureParentPlanDoc();

      const currentAcc = loggingItem.monthlyAccomplishments || {};
      const newAcc: Record<number, MonthlyAccomplishmentEntry> = {
        ...currentAcc,
        [selectedLogMonth]: {
          implemented: logImplemented,
          completed: logAttainment >= 100,
          output: logOutput.trim(),
          attainment: Number(logAttainment),
          evidenceLink: logEvidenceLink.trim(),
          notes: logNotes.trim(),
          reportedBy: `${userProfile.firstName} ${userProfile.lastName} (${userProfile.email})`,
          date: new Date().toISOString(),
          hasGadComponent: logHasGadComponent,
          gadParticipants: logHasGadComponent
            ? {
                male: Math.max(0, Number(logMaleJoined) || 0),
                female: Math.max(0, Number(logFemaleJoined) || 0),
                sectors: logSectors,
              }
            : undefined,
          gadActualCost: logHasGadComponent ? Math.max(0, Number(logGadActualCost) || 0) : undefined,
          gadVarianceRemarks: logHasGadComponent ? logGadVarianceRemarks.trim() : undefined,
        },
      };

      // Determine all actual conducted months
      const actualMonths = Object.keys(newAcc)
        .filter((m) => newAcc[Number(m)]?.implemented)
        .map(Number)
        .sort((a, b) => a - b);

      // Overall attainment is highest reported attainment or average of conducted months
      const reportedAttainments = Object.values(newAcc)
        .map((e) => e.attainment ?? 0)
        .filter((v) => v > 0);
      const overallAttainment = reportedAttainments.length > 0 ? Math.max(...reportedAttainments) : logAttainment;
      const computedStatus = overallAttainment >= 100 ? 'Achieved' : overallAttainment > 0 ? 'Ongoing' : 'Pending';

      const parentHasGad = Boolean(loggingItem.hasGadComponent || logHasGadComponent);
      const gadParentUpdates = parentHasGad
        ? {
            hasGadComponent: true,
            gadCategory: logGadCategory || loggingItem.gadCategory || 'CLIENT-FOCUSED ACTIVITIES',
            gadPillar: logGadPillar || loggingItem.gadPillar || 'CURRICULUM',
            cmoIndicatorId: logCmoIndicatorId ?? loggingItem.cmoIndicatorId ?? null,
            genderIssue:
              logGenderIssue.trim() ||
              loggingItem.genderIssue ||
              `CMO No. 1, s. 2015 Gender Mainstreaming in: ${loggingItem.taskText}`,
          }
        : {};

      let targetQomId = loggingItem.id;
      if (loggingItem.id.startsWith('syn_')) {
        const addedDoc = await addDoc(collection(firestore, 'qualityObjectives'), {
          planId: planDocId,
          unitId: selectedUnitId,
          year: selectedYear,
          cycleId: selectedCycle,
          objectiveText: loggingItem.objectiveText,
          taskText: loggingItem.taskText,
          targetIndicator: loggingItem.targetIndicator,
          activeMonths: loggingItem.activeMonths || [selectedLogMonth],
          actualMonths,
          monthlyAccomplishments: newAcc,
          inCharge: loggingItem.inCharge || loggingItem.responsiblePerson || 'QA UNIT',
          resourcesNeeded: loggingItem.resourcesNeeded || 'Human Resource / Budget / Supplies & Materials',
          responsiblePerson: loggingItem.responsiblePerson || 'Unit Head',
          status: computedStatus,
          actualOutput: logOutput.trim() || loggingItem.actualOutput || '',
          movLink: logEvidenceLink.trim() || loggingItem.movLink || '',
          remarks: logNotes.trim() || loggingItem.remarks || '',
          attainmentPercentage: overallAttainment,
          opItemId: loggingItem.opItemId,
          ...gadParentUpdates,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        targetQomId = addedDoc.id;
      } else {
        await updateDoc(doc(firestore, 'qualityObjectives', targetQomId), {
          monthlyAccomplishments: newAcc,
          actualMonths,
          attainmentPercentage: overallAttainment,
          status: computedStatus,
          actualOutput: logOutput.trim() || loggingItem.actualOutput || '',
          movLink: logEvidenceLink.trim() || loggingItem.movLink || '',
          remarks: logNotes.trim() || loggingItem.remarks || '',
          ...gadParentUpdates,
          updatedAt: serverTimestamp(),
        });
      }

      // Synchronize back to Operational Plan Item
      if (loggingItem.opItemId) {
        await updateDoc(doc(firestore, 'operationalPlanItems', loggingItem.opItemId), {
          progressUpdates: logOutput.trim() || `Conducted in ${MONTH_NAMES[selectedLogMonth - 1]}: ${logNotes.trim()}`,
          actualMetricValue: overallAttainment,
          attainmentPercentage: overallAttainment,
          movDriveLink: logEvidenceLink.trim() || loggingItem.movLink || '',
          remarks: logNotes.trim() || loggingItem.remarks || '',
          isCompleted: overallAttainment >= 100,
          status: computedStatus,
          ...gadParentUpdates,
          updatedAt: serverTimestamp(),
        });
      }

      // Sync Gender Component & Male/Female SDD into GAD Corner (`gadPlans`, `gadActivities`, SDD Hub, & `cmoSubmissions`)
      const campusObjId = currentUnit?.campusIds?.[0] || userProfile.campusId || '';
      const { gadPlanId: syncedGadPlanId, gadActivityId: syncedGadActId } = await syncMonthlyLogToGadCorner({
        firestore,
        planId: planDocId,
        qomId: targetQomId,
        opItemId: loggingItem.opItemId,
        unitId: selectedUnitId,
        unitName: currentUnit?.name || '',
        campusId: campusObjId,
        year: selectedYear,
        month: selectedLogMonth,
        objectiveText: loggingItem.objectiveText,
        taskText: loggingItem.taskText,
        targetIndicator: loggingItem.targetIndicator,
        responsiblePerson: loggingItem.responsiblePerson,
        inCharge: loggingItem.inCharge,
        implemented: logImplemented,
        output: logOutput.trim(),
        notes: logNotes.trim(),
        evidenceLink: logEvidenceLink.trim(),
        reportedBy: `${userProfile.firstName} ${userProfile.lastName}`,
        hasGadComponent: logHasGadComponent,
        maleParticipants: Number(logMaleJoined) || 0,
        femaleParticipants: Number(logFemaleJoined) || 0,
        sectorBreakdown: logSectors,
        gadActualCost: Number(logGadActualCost) || 0,
        gadVarianceRemarks: logGadVarianceRemarks.trim(),
        gadCategory: logGadCategory,
        gadPillar: logGadPillar,
        cmoIndicatorId: logCmoIndicatorId,
        genderIssue: logGenderIssue.trim(),
        gadBudget: loggingItem.gadBudget || Number(logGadActualCost) || 0,
        existingGadPlanId: loggingItem.gadPlanId,
        allMonthlyAccomplishments: newAcc,
      });

      if (syncedGadPlanId || syncedGadActId) {
        newAcc[selectedLogMonth] = {
          ...newAcc[selectedLogMonth],
          gadActivityId: syncedGadActId || undefined,
        };
        await updateDoc(doc(firestore, 'qualityObjectives', targetQomId), {
          gadPlanId: syncedGadPlanId || loggingItem.gadPlanId || '',
          monthlyAccomplishments: newAcc,
        });
      }

      // Update parent operational plan document timestamp
      await updateDoc(doc(firestore, 'operationalPlans', planDocId), {
        updatedAt: serverTimestamp(),
      });

      toast({
        title: 'Monthly Accomplishment Saved',
        description: logHasGadComponent
          ? `Recorded ${MONTH_NAMES[selectedLogMonth - 1]} accomplishment & synced SDD (${logMaleJoined}M / ${logFemaleJoined}F) to GAD Corner.`
          : `Recorded actual accomplishment for ${MONTH_NAMES[selectedLogMonth - 1]}. Operational Plan synchronized.`,
      });
      setIsMonthlyLogDialogOpen(false);
    } catch (e: any) {
      console.error('Error saving monthly accomplishment:', e);
      toast({ title: 'Save Failed', description: e.message, variant: 'destructive' });
    } finally {
      setIsSavingLog(false);
    }
  };

  // Delete Action Plan
  const handleDeleteActionPlan = async (item: QualityObjectiveItem) => {
    if (!firestore) return;
    if (isApproved && !canApprove) {
      toast({
        title: 'Document is Locked',
        description: 'Approved quality objectives cannot be removed without VP revision authorization.',
        variant: 'destructive',
      });
      return;
    }

    try {
      if (!item.id.startsWith('syn_')) {
        await deleteDoc(doc(firestore, 'qualityObjectives', item.id));
      }
      if (item.opItemId) {
        await deleteDoc(doc(firestore, 'operationalPlanItems', item.opItemId));
      }
      toast({
        title: 'Item Removed',
        description: 'Action plan removed from Quality Objectives and Operational Plan.',
      });
    } catch (e: any) {
      console.error('Error deleting action plan:', e);
      toast({ title: 'Delete Failed', description: e.message, variant: 'destructive' });
    }
  };

  // Save Form Metadata (Baseline Data, Policy Indicator, Unit Quality Objective, Signatories)
  const handleSaveMetadata = async () => {
    if (!firestore || !planDocId) return;
    try {
      await ensureParentPlanDoc();
      await updateDoc(doc(firestore, 'operationalPlans', planDocId), {
        baselineData: metaBaselineData.trim(),
        policyIndicator: metaPolicyIndicator.trim(),
        unitQualityObjective: metaUnitQualityObjective.trim(),
        preparedByName: metaPreparedByName.trim(),
        preparedByTitle: metaPreparedByTitle.trim(),
        reviewedByName: metaReviewedByName.trim(),
        reviewedByTitle: metaReviewedByTitle.trim(),
        approvedByName: metaApprovedByName.trim(),
        approvedByTitle: metaApprovedByTitle.trim(),
        updatedAt: serverTimestamp(),
      });

      toast({ title: 'Metadata Saved', description: 'Form header, baseline data, and signatories updated.' });
      setIsMetadataDialogOpen(false);
    } catch (e: any) {
      console.error('Error saving metadata:', e);
      toast({ title: 'Save Failed', description: e.message, variant: 'destructive' });
    }
  };

  // Save Narrative Analysis & Problems Encountered
  const handleSaveAnalysis = async () => {
    if (!firestore || !planDocId) return;
    setIsSavingAnalysis(true);
    try {
      await ensureParentPlanDoc();
      await updateDoc(doc(firestore, 'operationalPlans', planDocId), {
        analysisBelowTarget: analysisBelowTarget.trim(),
        problemsEncountered: problemsEncountered.trim(),
        updatedAt: serverTimestamp(),
      });
      toast({
        title: 'Analysis Saved',
        description: 'Performance rating analysis and problems encountered have been recorded.',
      });
    } catch (e: any) {
      console.error('Error saving analysis:', e);
      toast({ title: 'Save Failed', description: e.message, variant: 'destructive' });
    } finally {
      setIsSavingAnalysis(false);
    }
  };

  // Workflow Actions (Submit, Approve, Reject)
  const handleSubmitPlan = async () => {
    if (!firestore || !planDocId) return;
    setIsSubmitting(true);
    try {
      await ensureParentPlanDoc();
      const submittedAt = new Date();
      const submitterName = `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim();
      await updateDoc(doc(firestore, 'operationalPlans', planDocId), {
        status: 'Submitted',
        submittedAt,
        submitterChecklistCompleted: true,
        submitterChecklistCompletedAt: submittedAt,
        submitterChecklistCompletedByName: submitterName,
        updatedAt: serverTimestamp(),
      });

      await syncDigitalPlanToSubmissions({
        firestore,
        plan: {
          ...(planDoc || {}),
          id: planDocId,
          unitId: selectedUnitId,
          unitName: currentUnit?.name || userProfile?.unitName || 'Unit',
          campusId: currentUnit?.campusIds?.[0] || userProfile?.campusId || 'Main',
          year: selectedYear,
          cycleId: selectedCycle,
          status: 'Submitted',
          preparedById: userProfile?.id || '',
          preparedByName: submitterName,
          submittedAt,
          submitterChecklistCompleted: true,
          submitterChecklistCompletedAt: submittedAt,
          submitterChecklistCompletedByName: submitterName,
        } as OperationalPlanDocument,
        reportTypes: DIGITAL_WORKSPACE_REPORT_TYPES,
        status: 'submitted',
        effectiveDate: submittedAt,
        actor: {
          id: userProfile?.id,
          name: submitterName,
          role: userRole || 'User',
        },
      });

      setIsSubmitChecklistOpen(false);
      toast({
        title: 'Submitted to VP',
        description: 'Your Quality Objectives Monitoring is now queued for supervisor review.',
      });
    } catch (e: any) {
      toast({ title: 'Submission Failed', description: e.message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprovePlan = async () => {
    if (!firestore || !planDocId) return;
    setIsApproving(true);
    try {
      await ensureParentPlanDoc();
      const approvedAt = new Date();
      await updateDoc(doc(firestore, 'operationalPlans', planDocId), {
        status: 'Approved',
        approvedById: userProfile?.id,
        approvedByName: `${userProfile?.firstName} ${userProfile?.lastName}`,
        approvedAt,
        updatedAt: serverTimestamp(),
      });

      await syncDigitalPlanToSubmissions({
        firestore,
        plan: {
          ...(planDoc || {}),
          id: planDocId,
          unitId: selectedUnitId,
          unitName: currentUnit?.name || userProfile?.unitName || 'Unit',
          campusId: currentUnit?.campusIds?.[0] || userProfile?.campusId || 'Main',
          year: selectedYear,
          cycleId: selectedCycle,
          status: 'Approved',
          preparedById: planDoc?.preparedById || userProfile?.id || '',
          preparedByName:
            planDoc?.preparedByName || `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim(),
          approvedById: userProfile?.id,
          approvedByName: `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim(),
          approvedAt,
        } as OperationalPlanDocument,
        reportTypes: DIGITAL_WORKSPACE_REPORT_TYPES,
        status: 'approved',
        effectiveDate: approvedAt,
        actor: {
          id: userProfile?.id,
          name: `${userProfile?.firstName || ''} ${userProfile?.lastName || ''}`.trim(),
          role: userRole || 'User',
        },
      });
      await syncDigitalPlanStatus(firestore, planDocId, 'approved');

      toast({ title: 'Approved & Locked', description: 'Quality Objectives Monitoring baseline locked.' });
    } catch (e: any) {
      toast({ title: 'Approval Failed', description: e.message, variant: 'destructive' });
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectPlan = async () => {
    if (!firestore || !planDocId) return;
    setIsRejecting(true);
    try {
      await ensureParentPlanDoc();
      await updateDoc(doc(firestore, 'operationalPlans', planDocId), {
        status: 'NeedsRevision',
        feedbackNotes: feedbackNote.trim(),
        updatedAt: serverTimestamp(),
      });
      await syncDigitalPlanStatus(firestore, planDocId, 'rejected');
      toast({ title: 'Revision Requested', description: 'Feedback returned to unit head.' });
      setIsFeedbackDialogOpen(false);
    } catch (e: any) {
      toast({ title: 'Action Failed', description: e.message, variant: 'destructive' });
    } finally {
      setIsRejecting(false);
    }
  };

  // Print Official Monitoring Form (Landscape matching uploaded image)
  const handlePrintMonitoring = () => {
    printQualityObjectivesMonitoringForm(
      planDoc || {
        unitName: currentUnit?.name || userProfile?.unitName,
        year: selectedYear,
        baselineData: metaBaselineData,
        policyIndicator: metaPolicyIndicator,
        unitQualityObjective: metaUnitQualityObjective,
        preparedByName: metaPreparedByName,
        preparedByTitle: metaPreparedByTitle,
        reviewedByName: metaReviewedByName,
        reviewedByTitle: metaReviewedByTitle,
        approvedByName: metaApprovedByName,
        approvedByTitle: metaApprovedByTitle,
        analysisBelowTarget,
        problemsEncountered,
      },
      unifiedMonitoringItems,
      currentCampus,
    );
  };

  // Print Operational Plan Form (QAO-01-025)
  const handlePrintOpPlan = () => {
    if (!planDoc) {
      toast({
        title: 'No Plan Found',
        description: 'Please save at least one task before printing Form QAO-01-025.',
        variant: 'destructive',
      });
      return;
    }
    printOperationalPlanForm(planDoc, rawOpItems || [], currentCampus);
  };

  const hasLoggedAccomplishment = useMemo(() => {
    return unifiedMonitoringItems.some((item) => {
      const hasMonthlyEntries = Object.keys(item.monthlyAccomplishments || {}).length > 0;
      const hasActualMonths = (item.actualMonths || []).length > 0;
      return hasMonthlyEntries || hasActualMonths || item.status === 'Achieved';
    });
  }, [unifiedMonitoringItems]);

  const hasFormMetadata = Boolean(
    planDoc?.preparedByName || planDoc?.baselineData || planDoc?.unitQualityObjective || planDoc?.policyIndicator,
  );

  const setupSteps: SetupChecklistStep[] = [
    {
      id: 'context',
      title: 'Select unit & monitoring cycle',
      description: 'Choose the campus/unit and whether you are preparing the baseline or final cycle.',
      complete: Boolean(selectedUnitId && currentUnit),
      actionLabel: 'Review',
      onClick: () => {
        document.querySelector('[data-tour="op-context"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
    },
    {
      id: 'metadata',
      title: 'Complete form metadata',
      description: 'Set baseline data, policy indicator, and signatories for official printouts.',
      complete: hasFormMetadata,
      actionLabel: 'Open',
      onClick: () => setIsMetadataDialogOpen(true),
    },
    {
      id: 'action-plan',
      title: 'Add your first action plan',
      description: 'Define an objective, in-charge personnel, and scheduled months for your matrix.',
      complete: unifiedMonitoringItems.length > 0,
      actionLabel: unifiedMonitoringItems.length > 0 ? 'View' : 'Add',
      onClick: () => {
        if (canEditBaseline || canEditAccomplishment) {
          handleOpenActionPlanDialog();
        } else {
          document.querySelector('[data-tour="op-matrix"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          toast({
            title: 'Action Plan Matrix',
            description: 'This document is locked. Review the matrix or contact the VP office for revisions.',
          });
        }
      },
    },
    {
      id: 'accomplishment',
      title: 'Log a monthly accomplishment',
      description: 'Record actual output, attainment %, evidence link, and participants for a month.',
      complete: hasLoggedAccomplishment,
      actionLabel: hasLoggedAccomplishment ? 'View' : 'Log',
      onClick: () => {
        const firstItem = unifiedMonitoringItems[0];
        if (firstItem) {
          handleOpenMonthlyLogDialog(firstItem, currentMonthNum);
        } else {
          toast({
            title: 'Add an action plan first',
            description: 'Create at least one action plan before logging a monthly accomplishment.',
          });
          if (canEditBaseline || canEditAccomplishment) handleOpenActionPlanDialog();
        }
      },
    },
    {
      id: 'submit',
      title: 'Submit baseline to VP',
      description: 'Review the matrix and narrative analysis, then submit for supervisor approval.',
      complete: isSubmitted || isApproved,
      actionLabel: isApproved ? 'Locked' : isSubmitted ? 'Pending' : 'Submit',
      onClick: () => {
        const submitTarget = document.querySelector('[data-tour="op-submit"]');
        if (submitTarget) {
          submitTarget.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        } else {
          document.querySelector('[data-tour="op-context"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        toast({
          title: isApproved
            ? 'Baseline Approved & Locked'
            : isSubmitted
              ? 'Awaiting VP Review'
              : unifiedMonitoringItems.length === 0
                ? 'Add an action plan before submitting'
                : 'Ready to Submit to VP',
          description: isApproved
            ? 'Approved quality objectives are locked; continue logging monthly accomplishments.'
            : isSubmitted
              ? 'Your baseline is queued for supervisor review.'
              : unifiedMonitoringItems.length === 0
                ? 'At least one action plan is required before the draft can be submitted.'
                : 'Confirm the matrix details, then click Submit to VP in the header.',
        });
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Header Toolbar & Controls */}
      <Card className="shadow-xs border-2">
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                <CardTitle className="text-xl font-black uppercase tracking-tight">
                  QUALITY OBJECTIVES MONITORING
                </CardTitle>
              </div>
              <CardDescription className="text-xs">
                Official University ISO 9001:2015 &amp; ISO 21001:2018 matrix for tracking monthly action plan
                implementation, actual accomplishments, and performance rating.
              </CardDescription>
            </div>

            {/* Print and Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintMonitoring}
                className="font-bold text-xs gap-1.5 shadow-xs border-blue-600/30 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
              >
                <Printer className="h-4 w-4 text-blue-600" /> Print Quality Objectives Monitoring
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintOpPlan}
                className="font-bold text-xs gap-1.5 shadow-xs"
              >
                <Printer className="h-4 w-4 text-muted-foreground" /> Print Form QAO-01-025
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsMetadataDialogOpen(true)}
                className="font-bold text-xs gap-1.5 shadow-xs"
              >
                <Settings className="h-3.5 w-3.5" /> Form Metadata
              </Button>
              <CoachMark
                id="op-form-metadata"
                title="Printed form header"
                description="Set baseline data, policy indicator, and signatories once here so every printed QAO-01-025 and monitoring form is audit-ready."
                placement="bottom"
                align="center"
              />

              {canManageVpGoals && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsVpGoalsDialogOpen(true)}
                  className="font-bold text-xs gap-1.5 shadow-xs border-indigo-200 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                >
                  <Target className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  {userVpContext.isVpOffice ? `Manage ${userVpContext.vpCode || 'VP'} Goals` : 'VP Strategic Goals'}
                </Button>
              )}

              {isDraft && (
                <span className="inline-flex items-center gap-1.5">
                  <Button
                    data-tour="op-submit"
                    size="sm"
                    onClick={() => setIsSubmitChecklistOpen(true)}
                    disabled={isSubmitting || unifiedMonitoringItems.length === 0}
                    className="font-bold text-xs gap-1.5 shadow-sm bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Submit to VP
                  </Button>
                  <DigitalSubmitterChecklistDialog
                    open={isSubmitChecklistOpen}
                    onOpenChange={setIsSubmitChecklistOpen}
                    unitName={currentUnit?.name || userProfile?.unitName || 'Unit'}
                    year={selectedYear}
                    cycleId={selectedCycle}
                    scopeLabel="Operational Plan & Quality Objectives Monitoring"
                    isSubmitting={isSubmitting}
                    onConfirm={handleSubmitPlan}
                  />
                  <CoachMark
                    id="op-submit"
                    title="Submit baseline to VP"
                    description="Submitting locks the draft for supervisor review. Add at least one action plan and save your monitoring notes first."
                    placement="bottom"
                    align="end"
                  />
                </span>
              )}

              {isSubmitted && canApprove && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setIsFeedbackDialogOpen(true)}
                    disabled={isRejecting}
                    className="text-xs font-bold"
                  >
                    Request Revision
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleApprovePlan}
                    disabled={isApproving}
                    className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm"
                  >
                    {isApproving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                    Approve &amp; Lock Baseline
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          <div
            data-tour="op-context"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-xl bg-muted/40 border"
          >
            {/* Unit Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-muted-foreground uppercase">Campus / Unit</Label>
              {isAdmin || isSupervisor ? (
                <Select value={selectedUnitId} onValueChange={setSelectedUnitId}>
                  <SelectTrigger className="bg-background text-xs font-semibold">
                    <SelectValue placeholder="Select unit" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {allUnits?.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-xs">
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="text-xs font-bold py-2 px-3 bg-background border rounded-md">
                  {currentUnit?.name || userProfile?.unitName || 'Office'}
                </div>
              )}
              <InlineHint>Scopes the plan and printed forms to this unit.</InlineHint>
            </div>

            {/* Cycle Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Label className="text-xs font-bold text-muted-foreground uppercase">Monitoring Cycle</Label>
                <CoachMark
                  id="op-cycle"
                  title="Baseline vs. accomplishment"
                  description="First Cycle builds and submits the baseline plan. Final Cycle monitors accomplishments and learnings against it."
                  placement="bottom"
                  align="start"
                />
              </div>
              <Select value={selectedCycle} onValueChange={(val: any) => setSelectedCycle(val)}>
                <SelectTrigger className="bg-background text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="first" className="text-xs font-semibold">
                    First Cycle (Baseline Planning)
                  </SelectItem>
                  <SelectItem value="final" className="text-xs font-semibold">
                    Final Cycle (Accomplishment &amp; Learnings)
                  </SelectItem>
                </SelectContent>
              </Select>
              <InlineHint>First sets the baseline; Final records actual results.</InlineHint>
            </div>

            {/* Fiscal Year Display */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-muted-foreground uppercase">Fiscal Year</Label>
              <div className="text-xs font-mono font-bold py-2 px-3 bg-background border rounded-md">
                AY {selectedYear}
              </div>
            </div>

            {/* Document Status */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-muted-foreground uppercase">Document Status</Label>
              <div>
                {isApproved ? (
                  <Badge className="bg-emerald-600 text-white font-bold gap-1 text-[11px] py-1 px-2.5">
                    <Lock className="h-3 w-3" /> Approved &amp; Locked
                  </Badge>
                ) : isSubmitted ? (
                  <Badge className="bg-amber-500 text-white font-bold gap-1 text-[11px] py-1 px-2.5">
                    <Clock className="h-3 w-3" /> Submitted (Under Review)
                  </Badge>
                ) : isNeedsRevision ? (
                  <Badge variant="destructive" className="font-bold gap-1 text-[11px] py-1 px-2.5">
                    <AlertCircle className="h-3 w-3" /> Needs Revision
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="border-blue-600/50 text-blue-600 font-bold gap-1 text-[11px] py-1 px-2.5"
                  >
                    <Unlock className="h-3 w-3" /> Draft (Editable)
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Executive Performance & Quality Objectives Health Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Overall Attainment */}
        <Card className="border shadow-xs bg-linear-to-br from-card to-muted/20">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Overall Attainment</span>
            <div
              className={`p-1.5 rounded-md ${
                totalAccomplishment >= 100
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : totalAccomplishment >= 75
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : totalAccomplishment >= 50
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1 space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-black tracking-tight">{totalAccomplishment}%</div>
              <Badge
                className={`text-[10px] font-bold ${
                  totalAccomplishment >= 100
                    ? 'bg-emerald-600 text-white'
                    : totalAccomplishment >= 75
                      ? 'bg-blue-600 text-white'
                      : totalAccomplishment >= 50
                        ? 'bg-amber-500 text-white'
                        : 'bg-rose-600 text-white'
                }`}
              >
                {totalAccomplishment >= 100
                  ? 'Exceeding Target'
                  : totalAccomplishment >= 75
                    ? 'On Track'
                    : totalAccomplishment >= 50
                      ? 'Moderate'
                      : 'Action Needed'}
              </Badge>
            </div>
            <Progress value={Math.min(totalAccomplishment, 100)} className="h-1.5" />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
              <span>
                {totalActual} of {totalPlan} month activities
              </span>
              <span className="font-semibold">{metaBaselineData || 'Target: 100%'}</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Action Plans Pipeline */}
        <Card className="border shadow-xs bg-linear-to-br from-card to-muted/20">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Action Plans Pipeline
            </span>
            <div className="p-1.5 rounded-md bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Layers className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1 space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-black tracking-tight">{executiveMetrics.totalItems}</div>
              <span className="text-xs text-muted-foreground font-medium">Deliverables</span>
            </div>
            <div className="grid grid-cols-3 gap-1 pt-1 text-center">
              <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 rounded-md py-1 px-1">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {executiveMetrics.achievedCount}
                </div>
                <div className="text-[9px] font-medium text-emerald-600/80">Done</div>
              </div>
              <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 rounded-md py-1 px-1">
                <div className="text-xs font-bold text-blue-700 dark:text-blue-400">
                  {executiveMetrics.ongoingCount}
                </div>
                <div className="text-[9px] font-medium text-blue-600/80">On-Going</div>
              </div>
              <div
                className={`border rounded-md py-1 px-1 ${
                  executiveMetrics.overdueCount > 0
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/40'
                    : 'bg-muted/40 border-muted'
                }`}
              >
                <div
                  className={`text-xs font-bold ${executiveMetrics.overdueCount > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-muted-foreground'}`}
                >
                  {executiveMetrics.overdueCount}
                </div>
                <div
                  className={`text-[9px] font-medium ${executiveMetrics.overdueCount > 0 ? 'text-rose-600/80 font-bold' : 'text-muted-foreground'}`}
                >
                  Overdue
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Current Month Milestone */}
        <Card className="border shadow-xs bg-linear-to-br from-card to-muted/20">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              {MONTH_NAMES[currentMonthNum - 1]} Milestones
            </span>
            <div className="p-1.5 rounded-md bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              <CalendarDays className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1 space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-black tracking-tight">
                {executiveMetrics.thisMonthConductedCount} / {executiveMetrics.thisMonthPlannedCount}
              </div>
              <Badge
                variant="outline"
                className={`text-[10px] font-bold ${
                  executiveMetrics.thisMonthPlannedCount === 0
                    ? 'text-muted-foreground'
                    : executiveMetrics.thisMonthConductedCount >= executiveMetrics.thisMonthPlannedCount
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-blue-50 text-blue-700 border-blue-300'
                }`}
              >
                {executiveMetrics.thisMonthPlannedCount === 0
                  ? 'No Tasks Sched.'
                  : executiveMetrics.thisMonthConductedCount >= executiveMetrics.thisMonthPlannedCount
                    ? 'Month Complete'
                    : 'In Progress'}
              </Badge>
            </div>
            <Progress
              value={
                executiveMetrics.thisMonthPlannedCount > 0
                  ? Math.round(
                      (executiveMetrics.thisMonthConductedCount / executiveMetrics.thisMonthPlannedCount) * 100,
                    )
                  : 100
              }
              className="h-1.5"
            />
            <div className="text-[11px] text-muted-foreground pt-0.5 truncate">
              {executiveMetrics.thisMonthPlannedCount > executiveMetrics.thisMonthConductedCount
                ? `${executiveMetrics.thisMonthPlannedCount - executiveMetrics.thisMonthConductedCount} scheduled tasks pending accomplishment`
                : 'All scheduled activities for this month logged'}
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Audit & Evidence Health */}
        <Card className="border shadow-xs bg-linear-to-br from-card to-muted/20">
          <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Audit &amp; MOV Health
            </span>
            <div className="p-1.5 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <FileCheck className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1 space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-black tracking-tight">{executiveMetrics.movCount}</div>
              <span className="text-xs text-muted-foreground font-medium">Verified MOVs</span>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-muted-foreground">Needs Update:</span>
              <Badge
                variant="outline"
                className={`text-[10px] font-bold ${
                  executiveMetrics.needsUpdateCount > 0
                    ? 'bg-amber-50 text-amber-700 border-amber-300'
                    : 'text-muted-foreground'
                }`}
              >
                {executiveMetrics.needsUpdateCount} {executiveMetrics.needsUpdateCount === 1 ? 'item' : 'items'}
              </Badge>
            </div>
            <div className="text-[11px] text-muted-foreground truncate">ISO 9001:2015 Clause 9.1 Readiness</div>
          </CardContent>
        </Card>
      </div>

      {/* 2b. Feedback Notification if Revision Requested */}
      {isNeedsRevision && planDoc?.feedbackNotes && (
        <Alert variant="destructive" className="border-rose-400 bg-rose-50 dark:bg-rose-950/20">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle className="font-bold">Revision Requested by Supervising Office</AlertTitle>
          <AlertDescription className="text-xs mt-1">{planDoc.feedbackNotes}</AlertDescription>
        </Alert>
      )}

      {/* 3. Official Form Header Table (Collapsible) */}
      <Card className="border shadow-xs overflow-hidden">
        <div
          onClick={() => setIsHeaderExpanded(!isHeaderExpanded)}
          className="border-b bg-amber-500/10 hover:bg-amber-500/15 transition-colors px-4 py-2.5 flex items-center justify-between cursor-pointer"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            <span className="text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider">
              University Quality Objectives Header &amp; Signatories
            </span>
            <Badge
              variant="outline"
              className="border-amber-500/40 text-amber-800 dark:text-amber-300 text-[10px] font-semibold py-0 px-2"
            >
              {currentUnit?.name || userProfile?.unitName || 'Quality Assurance Office'} • AY {selectedYear}
            </Badge>
            {!isHeaderExpanded && metaUnitQualityObjective && (
              <span className="text-[11px] text-muted-foreground hidden xl:inline truncate max-w-md">
                — {metaUnitQualityObjective}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => {
                e.stopPropagation();
                setIsMetadataDialogOpen(true);
              }}
              className="h-6 text-[11px] font-bold text-amber-800 dark:text-amber-300 gap-1 hover:bg-amber-500/20"
            >
              <Edit className="h-3 w-3" /> Edit Fields
            </Button>
            <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-amber-800 dark:text-amber-300">
              {isHeaderExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {isHeaderExpanded && (
          <div className="overflow-x-auto border-t animate-in fade-in duration-150">
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="border-b">
                  <td className="w-1/6 bg-amber-100 dark:bg-amber-950/40 p-2.5 font-bold border-r">Campus / Unit</td>
                  <td className="w-1/4 bg-amber-100 dark:bg-amber-950/40 p-2.5 font-bold text-primary border-r">
                    {currentUnit?.name || userProfile?.unitName || 'Quality Assurance Office'}
                  </td>
                  <td className="w-1/4 p-2.5 border-r text-center">
                    <div className="font-bold text-muted-foreground text-[10px] uppercase">Baseline Data</div>
                    <div className="font-semibold text-sm mt-0.5">{metaBaselineData || '2021: 100%'}</div>
                  </td>
                  <td className="w-1/3 p-2.5" rowSpan={3}>
                    <div className="grid grid-cols-2 gap-2 pb-2 border-b">
                      <div>
                        <div className="text-[10px] text-muted-foreground font-bold">Prepared by:</div>
                        <div className="font-bold text-xs mt-1 truncate border-b border-foreground/30 pb-0.5">
                          {metaPreparedByName || 'Accreditation Head'}
                        </div>
                        <div className="text-[9.5px] text-muted-foreground">{metaPreparedByTitle || 'Unit Head'}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground font-bold">Reviewed by:</div>
                        <div className="font-bold text-xs mt-1 truncate border-b border-foreground/30 pb-0.5">
                          {metaReviewedByName || '—'}
                        </div>
                        <div className="text-[9.5px] text-muted-foreground">
                          {metaReviewedByTitle || 'Supervising Official'}
                        </div>
                      </div>
                    </div>
                    <div className="pt-2">
                      <div className="text-[10px] text-muted-foreground font-bold">Approved by:</div>
                      <div className="font-bold text-xs mt-1 truncate border-b border-foreground/30 pb-0.5">
                        {metaApprovedByName || 'DR. MERIAN P. CATAJAY-MANI'}
                      </div>
                      <div className="text-[9.5px] text-muted-foreground">
                        {metaApprovedByTitle || 'University President'}
                      </div>
                    </div>
                  </td>
                </tr>
                <tr className="border-b">
                  <td className="bg-muted/40 p-2.5 font-bold border-r">
                    Policy Indicator
                    <div className="text-[9.5px] text-muted-foreground font-normal">
                      (University Quality Objectives)
                    </div>
                  </td>
                  <td colSpan={2} className="p-2.5 border-r text-muted-foreground">
                    {metaPolicyIndicator ||
                      'Relevant and quality tertiary education is ensured and inclusive growth and access of deserving but poor students to quality tertiary education are increased'}
                  </td>
                </tr>
                <tr>
                  <td className="bg-muted/40 p-2.5 font-bold border-r">Unit Quality Objective</td>
                  <td colSpan={2} className="p-2.5 border-r font-medium">
                    {metaUnitQualityObjective ||
                      'To ensure that institutional systems are fully certified by National and International Assessment Bodies'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 4. Main Quality Objectives Monitoring Table */}
      <Card className="shadow-xs overflow-hidden">
        <CardHeader
          data-tour="op-matrix"
          className="py-3 bg-muted/20 border-b flex flex-row flex-wrap items-center justify-between gap-2"
        >
          <div>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              Action Plans / Programs Monitoring Matrix ({filteredMonitoringItems.length} of{' '}
              {unifiedMonitoringItems.length} Deliverables)
            </CardTitle>
            <CardDescription className="text-xs">
              Directly monitor planned (Red) and actual conducted (Blue) activities month-by-month. Every update
              automatically synchronizes with the Operational Plan.
            </CardDescription>
            <InlineHint className="mt-1">
              Click any month cell in a row to log that month&apos;s accomplishment, evidence, and attainment.
            </InlineHint>
          </div>
          {(canEditBaseline || canEditAccomplishment) && (
            <span className="inline-flex items-center gap-1.5">
              <Button
                data-tour="op-add-plan"
                size="sm"
                onClick={() => handleOpenActionPlanDialog()}
                className="text-xs font-bold gap-1 shadow-xs bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Action Plan / Program
              </Button>
              <CoachMark
                id="op-add-action-plan"
                title="Start with one deliverable"
                description="Each action plan becomes a matrix row. Pick its scheduled months now, then log accomplishments in those cells throughout the year."
                placement="bottom"
                align="end"
              />
            </span>
          )}
        </CardHeader>

        {/* Triage & Filter Toolbar */}
        <div className="p-3 bg-muted/15 border-b flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Left: Quick Status Filters */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              size="sm"
              variant={statusFilter === 'all' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('all')}
              className={`h-7 text-xs font-bold ${statusFilter === 'all' ? 'bg-primary text-primary-foreground' : ''}`}
            >
              All ({unifiedMonitoringItems.length})
            </Button>
            <Button
              size="sm"
              variant={statusFilter === 'needs-update' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('needs-update')}
              className={`h-7 text-xs font-bold gap-1 ${
                statusFilter === 'needs-update'
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800/60'
              }`}
            >
              <Clock className="h-3 w-3" /> Needs Update ({executiveMetrics.needsUpdateCount})
            </Button>
            {executiveMetrics.overdueCount > 0 && (
              <Button
                size="sm"
                variant={statusFilter === 'overdue' ? 'default' : 'outline'}
                onClick={() => setStatusFilter('overdue')}
                className={`h-7 text-xs font-bold gap-1 ${
                  statusFilter === 'overdue'
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-800/60'
                }`}
              >
                <AlertCircle className="h-3 w-3" /> Overdue ({executiveMetrics.overdueCount})
              </Button>
            )}
            <Button
              size="sm"
              variant={statusFilter === 'this-month' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('this-month')}
              className={`h-7 text-xs font-bold gap-1 ${
                statusFilter === 'this-month'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-800/60'
              }`}
            >
              <Calendar className="h-3 w-3" /> {MONTH_NAMES[currentMonthNum - 1]} (
              {executiveMetrics.thisMonthPlannedCount})
            </Button>
            <Button
              size="sm"
              variant={statusFilter === 'achieved' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('achieved')}
              className={`h-7 text-xs font-bold gap-1 ${
                statusFilter === 'achieved'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800/60'
              }`}
            >
              <CheckCircle2 className="h-3 w-3" /> Done ({executiveMetrics.achievedCount})
            </Button>
            <Button
              size="sm"
              variant={statusFilter === 'gad-component' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('gad-component')}
              className={`h-7 text-xs font-bold gap-1 ${
                statusFilter === 'gad-component'
                  ? 'bg-violet-600 text-white hover:bg-violet-700'
                  : 'text-violet-700 dark:text-violet-300 border-violet-300 dark:border-violet-800/60 bg-violet-50/40 dark:bg-violet-950/20'
              }`}
            >
              <Sparkles className="h-3 w-3" /> GAD Component ({executiveMetrics.gadComponentCount})
            </Button>
          </div>

          {/* Right: In-Charge Filter & Search Input */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {distinctInChargeList.length > 1 && (
              <Select value={inChargeFilter} onValueChange={setInChargeFilter}>
                <SelectTrigger className="h-7 w-[150px] text-xs">
                  <SelectValue placeholder="All In-charge" />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectItem value="all" className="text-xs font-bold">
                    All Personnel
                  </SelectItem>
                  {distinctInChargeList.map((name) => (
                    <SelectItem key={name} value={name} className="text-xs">
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <div className="relative w-full sm:w-56">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search plan, indicator..."
                className="h-7 pl-8 text-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1.5 text-muted-foreground hover:text-foreground text-xs"
                >
                  &times;
                </button>
              )}
            </div>

            {(statusFilter !== 'all' || inChargeFilter !== 'all' || searchQuery) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setStatusFilter('all');
                  setInChargeFilter('all');
                  setSearchQuery('');
                }}
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                title="Reset filters"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </Button>
            )}
          </div>
        </div>

        <CardContent className="p-0">
          {isLoadingQom || isLoadingOp ? (
            <div className="py-12 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading Quality Objectives Monitoring matrix...
            </div>
          ) : unifiedMonitoringItems.length === 0 ? (
            <GuidedEmptyState
              icon={<FileSpreadsheet className="h-6 w-6" />}
              eyebrow="Start here"
              title="No action plans created yet"
              description="This matrix turns your unit quality objectives into a month-by-month operational plan. Add your first action plan, choose the months it will be implemented, then log actual accomplishments as the year progresses."
              preview={
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground">
                    <span>How your matrix will look</span>
                    <Badge variant="outline" className="text-[9px] uppercase">
                      Illustrative row
                    </Badge>
                  </div>
                  <div className="overflow-hidden rounded-lg border bg-muted/15 text-[10px]">
                    <div className="grid grid-cols-[1fr_auto_auto] gap-2 border-b bg-muted/40 px-3 py-1.5 font-bold text-muted-foreground">
                      <span>Action Plan / Program</span>
                      <span>Planned months</span>
                      <span>Status</span>
                    </div>
                    <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-3 py-2">
                      <div>
                        <div className="font-semibold text-foreground">Conduct Internal Quality Audit</div>
                        <div className="text-muted-foreground">QA Unit · 100% target</div>
                      </div>
                      <div className="flex gap-1">
                        {['Jan', 'Feb', 'Mar'].map((month) => (
                          <span
                            key={month}
                            className="rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                          >
                            {month}
                          </span>
                        ))}
                      </div>
                      <Badge variant="outline" className="text-[9px]">
                        Ongoing
                      </Badge>
                    </div>
                  </div>
                </div>
              }
              primaryAction={
                canEditBaseline || canEditAccomplishment
                  ? {
                      label: 'Add First Action Plan',
                      onClick: () => handleOpenActionPlanDialog(),
                      icon: <Plus className="mr-1 h-3.5 w-3.5" />,
                    }
                  : undefined
              }
              secondaryAction={
                onNavigateToWizard
                  ? { label: 'Open Guided Compliance Wizard', onClick: () => onNavigateToWizard(3) }
                  : undefined
              }
              hints={[
                'Use the same unit and cycle you will submit to the VP so entries stay synchronized.',
                'After adding a plan, click any scheduled month cell to log its accomplishment and evidence.',
              ]}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table className="text-xs border-collapse">
                <TableHeader className="bg-muted/60 border-b">
                  <TableRow>
                    <TableHead rowSpan={2} className="w-10 text-center font-bold border-r">
                      #
                    </TableHead>
                    <TableHead rowSpan={2} className="min-w-[220px] font-bold border-r">
                      Action Plans / Programs
                      <div className="text-[10px] font-normal text-muted-foreground">(from Operational Plan)</div>
                    </TableHead>
                    <TableHead colSpan={12} className="text-center font-bold border-r py-1">
                      {selectedYear} Monthly Implementation Schedule
                    </TableHead>
                    <TableHead rowSpan={2} className="min-w-[110px] font-bold text-center border-r">
                      In-charge
                    </TableHead>
                    <TableHead rowSpan={2} className="min-w-[140px] font-bold border-r">
                      Resources Needed
                    </TableHead>
                    <TableHead rowSpan={2} className="min-w-[130px] font-bold text-center border-r">
                      Status / Remarks
                      <div className="text-[9px] font-normal text-muted-foreground flex items-center justify-center gap-0.5">
                        (Click to Update)
                      </div>
                    </TableHead>
                    <TableHead rowSpan={2} className="w-20 text-center font-bold">
                      Actions
                    </TableHead>
                  </TableRow>
                  <TableRow className="border-b">
                    {MONTH_NAMES.map((m, idx) => (
                      <TableHead
                        key={idx}
                        className="w-9 min-w-[34px] max-w-[42px] p-1 text-center font-mono text-[10px] font-semibold border-r"
                      >
                        {m}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMonitoringItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={18} className="py-12 text-center">
                        <div className="space-y-2 max-w-sm mx-auto">
                          <Filter className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                          <p className="text-xs font-bold text-muted-foreground">
                            No action plans match the selected filter criteria.
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setStatusFilter('all');
                              setInChargeFilter('all');
                              setSearchQuery('');
                            }}
                            className="text-xs font-bold gap-1"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMonitoringItems.map((item, idx) => {
                      const activeMonths = item.activeMonths || [];
                      const actualMonths =
                        item.actualMonths ||
                        Object.keys(item.monthlyAccomplishments || {})
                          .filter((m) => item.monthlyAccomplishments?.[Number(m)]?.implemented)
                          .map(Number);

                      const plannedCount = activeMonths.length;
                      const conductedPlannedCount = activeMonths.filter((m) => actualMonths.includes(m)).length;
                      const progressPercent =
                        plannedCount > 0 ? Math.round((conductedPlannedCount / plannedCount) * 100) : 0;
                      const isOverdue =
                        activeMonths.some((m) => m < currentMonthNum && !actualMonths.includes(m)) &&
                        item.status !== 'Achieved';
                      const isThisMonth = activeMonths.includes(currentMonthNum);

                      const accomplishmentEntries = Object.entries(item.monthlyAccomplishments || {}).filter(
                        ([_, val]) =>
                          val && (val.implemented || val.notes || val.output || val.attainment !== undefined),
                      );
                      const hasUpdate =
                        accomplishmentEntries.length > 0 ||
                        Boolean(item.actualOutput && item.actualOutput.trim()) ||
                        (item.attainmentPercentage !== undefined && item.attainmentPercentage > 0) ||
                        Boolean(item.remarks && item.remarks.trim());

                      const handleOpenUpdateInWizard = () => {
                        const mNum = new Date().getMonth() + 1;
                        if (onNavigateToWizard) {
                          onNavigateToWizard(4, item.id, mNum);
                        } else {
                          handleOpenMonthlyLogDialog(item, mNum);
                        }
                      };

                      return (
                        <TableRow key={item.id} className="border-t hover:bg-muted/10 transition-colors">
                          {/* Index */}
                          <TableCell className="text-center font-mono font-bold text-muted-foreground border-r align-middle py-2">
                            {idx + 1}
                          </TableCell>

                          {/* Action Plans / Programs */}
                          <TableCell className="align-middle border-r py-2">
                            <div className="font-bold text-xs">{item.taskText || item.objectiveText}</div>
                            {item.objectiveText && item.taskText && item.objectiveText !== item.taskText && (
                              <div className="text-[10.5px] text-muted-foreground mt-0.5">
                                Obj: {item.objectiveText}
                              </div>
                            )}
                            {item.targetIndicator && (
                              <div className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">
                                Indicator: {item.targetIndicator}
                              </div>
                            )}

                            {/* Informative Progress & Context Badges */}
                            <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                              <div className="inline-flex items-center gap-1.5 bg-muted/60 dark:bg-muted/30 px-2 py-0.5 rounded-sm border text-[10px]">
                                <span className="font-semibold text-muted-foreground">Milestones:</span>
                                <span className="font-bold font-mono">
                                  {conductedPlannedCount} / {plannedCount} Mos
                                </span>
                                <span className="text-muted-foreground">({progressPercent}%)</span>
                              </div>
                              {isOverdue && (
                                <Badge
                                  variant="outline"
                                  className="text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30 text-[9px] font-bold gap-1 px-1.5 py-0.5"
                                >
                                  <AlertCircle className="h-2.5 w-2.5" /> Past Month Pending
                                </Badge>
                              )}
                              {isThisMonth && (
                                <Badge
                                  variant="outline"
                                  className="text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 text-[9px] font-bold gap-1 px-1.5 py-0.5"
                                >
                                  <Calendar className="h-2.5 w-2.5" /> Due This Month
                                </Badge>
                              )}
                              {(() => {
                                const monthlyGadList = Object.values(item.monthlyAccomplishments || {});
                                const totalMale = monthlyGadList.reduce(
                                  (acc, m) => acc + (Number(m?.gadParticipants?.male) || 0),
                                  0,
                                );
                                const totalFemale = monthlyGadList.reduce(
                                  (acc, m) => acc + (Number(m?.gadParticipants?.female) || 0),
                                  0,
                                );
                                const hasRowGad =
                                  Boolean(item.hasGadComponent) ||
                                  monthlyGadList.some((m) => Boolean(m?.hasGadComponent)) ||
                                  totalMale + totalFemale > 0;
                                if (!hasRowGad) return null;
                                return (
                                  <>
                                    <Badge className="bg-violet-600 hover:bg-violet-700 text-white text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 gap-1">
                                      <Sparkles className="h-2.5 w-2.5 text-amber-200" />
                                      GAD •{' '}
                                      {item.gadCategory === 'ORGANIZATION-FOCUSED ACTIVITIES'
                                        ? 'Org-Focused'
                                        : item.gadCategory === 'ATTRIBUTED PROGRAM'
                                          ? `Attributed (${Math.round((item.hgdgAttributionRate ?? 0.5) * 100)}%)`
                                          : 'Client-Focused'}
                                    </Badge>
                                    {item.cmoIndicatorId && (
                                      <Badge
                                        variant="outline"
                                        className="border-violet-400 text-violet-700 dark:text-violet-300 text-[9px] font-bold px-1.5 py-0.5"
                                      >
                                        CMO 1 s. 2015 #{item.cmoIndicatorId}
                                      </Badge>
                                    )}
                                    {(totalMale > 0 || totalFemale > 0) && (
                                      <Badge
                                        variant="outline"
                                        className="border-rose-300 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[9px] font-bold px-1.5 py-0.5"
                                      >
                                        SDD: {totalMale}M / {totalFemale}F
                                      </Badge>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </TableCell>

                          {/* 12 Month Implementation Cells - Strictly 50/50 Distributed (Plan / Actual) */}
                          {MONTH_NAMES.map((_, mIdx) => {
                            const monthNum = mIdx + 1;
                            const isPlanned = activeMonths.includes(monthNum);
                            const isActual = actualMonths.includes(monthNum);
                            const accEntry = item.monthlyAccomplishments?.[monthNum];

                            return (
                              <TableCell
                                key={`month-${monthNum}`}
                                className="p-0 border-r text-center align-middle h-px w-9 min-w-[34px] max-w-[42px]"
                              >
                                <div className="flex flex-col h-full w-full min-h-[58px]">
                                  {/* Upper Half: Planned Schedule (P - Red) */}
                                  <div
                                    onClick={() => handleTogglePlanMonth(item, monthNum)}
                                    title={
                                      isPlanned
                                        ? `Planned for ${MONTH_NAMES[mIdx]} (Click to toggle)`
                                        : `Not planned in ${MONTH_NAMES[mIdx]} (Click to add)`
                                    }
                                    className={`flex-1 min-h-[28px] flex items-center justify-center cursor-pointer border-b border-slate-200 dark:border-slate-800 transition-colors ${
                                      isPlanned
                                        ? 'bg-rose-600 hover:bg-rose-700 text-white font-bold'
                                        : 'hover:bg-muted/60'
                                    }`}
                                  >
                                    {isPlanned ? <span className="text-[9px] select-none font-bold">P</span> : null}
                                  </div>

                                  {/* Lower Half: Actual Accomplished Schedule (A - Blue) */}
                                  <div
                                    onClick={() => handleOpenMonthlyLogDialog(item, monthNum)}
                                    title={
                                      isActual
                                        ? `Actual Conducted in ${MONTH_NAMES[mIdx]}: ${accEntry?.output || 'Implemented'} (Click to view/edit)`
                                        : `Click to log actual accomplishment for ${MONTH_NAMES[mIdx]}`
                                    }
                                    className={`flex-1 min-h-[28px] flex items-center justify-center cursor-pointer transition-colors ${
                                      isActual
                                        ? 'bg-blue-600 hover:bg-blue-700 text-white font-bold'
                                        : 'hover:bg-blue-50 dark:hover:bg-blue-950/30'
                                    }`}
                                  >
                                    {isActual ? <span className="text-[9px] select-none font-bold">A</span> : null}
                                  </div>
                                </div>
                              </TableCell>
                            );
                          })}

                          {/* In-charge */}
                          <TableCell className="align-middle text-center border-r font-medium text-[11px] py-2">
                            {item.inCharge || item.responsiblePerson || 'QA UNIT'}
                          </TableCell>

                          {/* Resources Needed */}
                          <TableCell className="align-middle border-r text-muted-foreground text-[11px] py-2">
                            {item.resourcesNeeded || 'Human Resource / Budget / Supplies & Materials'}
                          </TableCell>

                          {/* Clickable Status / Remarks TableCell with Tag for Update */}
                          <TableCell
                            onClick={handleOpenUpdateInWizard}
                            className="align-middle text-center border-r cursor-pointer hover:bg-blue-50/80 dark:hover:bg-blue-950/40 transition-all group p-2 relative"
                            title="Click to update monthly progress and implementation in Compliance Wizard Step 4"
                          >
                            <div className="flex flex-col items-center gap-1">
                              <Badge
                                className={`text-[10px] font-bold ${
                                  item.status === 'Achieved'
                                    ? 'bg-emerald-600 text-white'
                                    : item.status === 'Ongoing'
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-amber-500 text-white'
                                }`}
                              >
                                {item.status === 'Achieved'
                                  ? 'Done'
                                  : item.status === 'Ongoing'
                                    ? 'On-Going'
                                    : item.status || 'On-Going'}
                              </Badge>

                              {/* TAG FOR UPDATE: prominently added when an update has been added */}
                              {hasUpdate && (
                                <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 gap-1 shadow-2xs animate-in fade-in">
                                  <Sparkles className="h-2.5 w-2.5 text-amber-200" />
                                  Updated
                                  {accomplishmentEntries.length > 0
                                    ? ` (${accomplishmentEntries.length} Mo)`
                                    : item.attainmentPercentage
                                      ? ` (${item.attainmentPercentage}%)`
                                      : ''}
                                </Badge>
                              )}

                              {/* Action Affordance */}
                              <div className="pt-1 mt-0.5 border-t border-dashed border-slate-200 dark:border-slate-800 w-full">
                                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-blue-600 dark:text-blue-400 group-hover:underline">
                                  <CalendarCheck2 className="h-3 w-3" />
                                  Update in Wizard 4 &rarr;
                                </span>
                              </div>

                              {item.actualOutput && (
                                <div className="text-[10px] text-slate-700 dark:text-slate-300 font-medium mt-1 line-clamp-2 italic">
                                  &ldquo;{item.actualOutput}&rdquo;
                                </div>
                              )}
                              {item.remarks && (
                                <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">
                                  {item.remarks}
                                </div>
                              )}
                              {item.movLink && (
                                <a
                                  href={item.movLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 mt-1"
                                >
                                  <ExternalLink className="h-2.5 w-2.5" /> MOV
                                </a>
                              )}
                            </div>
                          </TableCell>

                          {/* Actions */}
                          <TableCell className="align-middle text-center py-2">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-primary hover:bg-primary/10"
                                onClick={() => handleOpenActionPlanDialog(item)}
                                title="Edit Action Plan"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              {!item.id.startsWith('syn_') && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                  onClick={() => handleDeleteActionPlan(item)}
                                  title="Delete Action Plan"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
        <CardFooter className="py-2.5 px-4 bg-muted/20 border-t flex items-center justify-between text-xs">
          {/* Legend Matching Official Form */}
          <div className="flex items-center gap-4 text-xs font-bold">
            <span className="text-muted-foreground uppercase text-[11px]">Legend:</span>
            <div className="flex items-center gap-1.5">
              <span>Plan</span>
              <span className="inline-block w-8 h-3.5 bg-rose-600 border rounded-xs" />
            </div>
            <div className="flex items-center gap-1.5">
              <span>Actual</span>
              <span className="inline-block w-8 h-3.5 bg-blue-600 border rounded-xs" />
            </div>
          </div>
          <div className="text-muted-foreground text-[11px]">
            Tip: Click <span className="font-semibold text-rose-600">upper row (Plan)</span> to toggle scheduled months.
            Click <span className="font-semibold text-blue-600">lower row (Actual)</span> to log evidence &amp; monthly
            accomplishment.
          </div>
        </CardFooter>
      </Card>

      {/* 5. Bottom Section: Data Information Table & Illustration Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Data Information [current year] Table */}
        <div className="lg:col-span-5 space-y-2">
          <Card className="shadow-xs overflow-hidden h-full flex flex-col justify-between">
            <CardHeader className="py-3 bg-muted/30 border-b">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-center">
                Data Information [{selectedYear}]
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="text-xs">
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="font-bold text-center border-r">Month</TableHead>
                    <TableHead className="font-bold text-center border-r text-[10.5px]">
                      Plan and activities to be conducted
                    </TableHead>
                    <TableHead className="font-bold text-center border-r text-[10.5px]">
                      Actual Activity Conducted
                    </TableHead>
                    <TableHead className="font-bold text-center text-[10.5px]">% Accomplishment</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyStats.map((s) => (
                    <TableRow key={s.monthNum} className="hover:bg-muted/30">
                      <TableCell className="text-center font-bold font-mono border-r py-1.5">{s.name}</TableCell>
                      <TableCell className="text-center border-r py-1.5">{s.plan}</TableCell>
                      <TableCell className="text-center border-r py-1.5 font-semibold text-blue-600">
                        {s.actual}
                      </TableCell>
                      <TableCell className="text-center font-bold py-1.5">
                        <span
                          className={
                            s.accomplishment >= 100
                              ? 'text-emerald-600'
                              : s.accomplishment > 0
                                ? 'text-blue-600'
                                : 'text-muted-foreground'
                          }
                        >
                          {s.accomplishment}%
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="font-bold bg-muted/60 border-t-2">
                    <TableCell className="text-center font-mono border-r">TOTAL</TableCell>
                    <TableCell className="text-center border-r">{totalPlan}</TableCell>
                    <TableCell className="text-center border-r text-blue-600">{totalActual}</TableCell>
                    <TableCell className="text-center text-emerald-600 font-extrabold">
                      {totalAccomplishment}%
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right: Illustration Chart */}
        <div className="lg:col-span-7 space-y-2">
          <Card className="shadow-xs overflow-hidden h-full flex flex-col justify-between">
            <CardHeader className="py-3 bg-muted/30 border-b text-center">
              <CardTitle className="text-xs font-bold uppercase tracking-wider">Illustration</CardTitle>
              <CardDescription className="text-xs font-bold text-foreground">
                [{currentUnit?.name || 'Unit'}] Performance Rating
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 pb-2">
              <div className="w-full h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 10, right: 10, bottom: 10, left: -10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 'bold' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 10 }} allowDecimals={false} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 120]}
                      tickFormatter={(val) => `${val}%`}
                      tick={{ fontSize: 10 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--background)',
                        borderRadius: '8px',
                        fontSize: '11px',
                        border: '1px solid var(--border)',
                      }}
                      formatter={(val: any, name: any) => [name === '% Accomplishment' ? `${val}%` : val, name]}
                    />
                    <Legend wrapperStyle={{ fontSize: '10.5px', paddingTop: '8px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="plan"
                      name="Plan and activities to be conducted"
                      fill="#fb7185"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="actual"
                      name="Actual Activity Conducted"
                      fill="#38bdf8"
                      radius={[3, 3, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="accomplishment"
                      name="% Accomplishment"
                      stroke="#22c55e"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#22c55e' }}
                      activeDot={{ r: 6 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
            <CardFooter className="bg-muted/5 border-t py-3 px-6 flex items-start gap-2.5">
              <TrendingUp className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <p className="text-[11px] text-muted-foreground leading-relaxed font-medium">
                This dual-axis illustration benchmarks planned operational activities against actual conducted outputs
                per quarter alongside the resulting accomplishment percentage. Sustained accomplishment curves at or
                above 100% validate departmental operational efficiency and verify that quality objectives established
                under ISO 9001:2015 Clause 6.2 are being systematically realized.
              </p>
            </CardFooter>
          </Card>
        </div>
      </div>

      {/* 6. Narrative Analysis of Performance & Problems Encountered */}
      {executiveMetrics.overdueCount > 0 && (
        <Alert className="border-amber-400 bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle className="font-bold text-xs uppercase tracking-wider">
            ISO 9001:2015 Clause 9.1 Compliance Notice
          </AlertTitle>
          <AlertDescription className="text-xs mt-0.5">
            {executiveMetrics.overdueCount}{' '}
            {executiveMetrics.overdueCount === 1 ? 'action plan has' : 'action plans have'} planned months in the past
            without logged accomplishments. Please ensure root causes and corrective actions are documented in the
            narrative analysis below before supervisor review.
          </AlertDescription>
        </Alert>
      )}

      <Card data-tour="op-analysis" className="shadow-xs border">
        <CardHeader className="py-3 bg-muted/20 border-b flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-xs font-bold uppercase tracking-wider">
              Quality Review &amp; Continuous Improvement Analysis
            </CardTitle>
            <CardDescription className="text-xs">
              Document root causes, mitigation, and problems encountered as required by ISO 9001:2015 Clause 9.1.
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              onClick={handleSaveAnalysis}
              disabled={isSavingAnalysis}
              className="text-xs font-bold gap-1 shadow-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isSavingAnalysis ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Monitoring Notes
            </Button>
            <CoachMark
              id="op-analysis-submit"
              title="Narrative completes the audit trail"
              description="Reviewers read this section alongside the matrix. Save notes before submitting so root causes and corrective actions are captured for ISO 9001:2015 Clause 9.1."
              placement="left"
            />
          </div>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Analysis of why performance is below the target</Label>
            <Textarea
              rows={4}
              value={analysisBelowTarget}
              onChange={(e) => setAnalysisBelowTarget(e.target.value)}
              placeholder="Detail reasons if actual activities conducted fell below the planned targets (e.g. procurement delays, typhoon interruptions, calendar rescheduling)..."
              className="text-xs"
            />
            <InlineHint>
              Required when any planned month falls below 100%. Document root causes and corrective actions for ISO
              9001:2015 Clause 9.1.
            </InlineHint>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Problems encountered</Label>
            <Textarea
              rows={4}
              value={problemsEncountered}
              onChange={(e) => setProblemsEncountered(e.target.value)}
              placeholder="Record operational roadblocks, resource limitations, or risk issues encountered during implementation..."
              className="text-xs"
            />
            <InlineHint>List operational roadblocks and planned catch-up actions for reviewers.</InlineHint>
          </div>
        </CardContent>
      </Card>

      {/* 7. Dialog: Add / Edit Action Plan Modal */}
      <Dialog open={isActionPlanDialogOpen} onOpenChange={setIsActionPlanDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {editingItem ? 'Edit Action Plan / Program' : 'Add Action Plan / Program'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              This action plan will be added to the Quality Objectives Monitoring matrix and synchronized into the
              unit&apos;s Operational Plan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold">Align with Institutional Goal (Optional)</Label>
                {canManageVpGoals && (
                  <button
                    type="button"
                    onClick={() => setIsVpGoalsDialogOpen(true)}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 font-semibold"
                  >
                    <Plus className="h-3 w-3" /> Manage Goals
                  </button>
                )}
              </div>
              <Select value={formVpGoalId} onValueChange={setFormVpGoalId}>
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Select Institutional Goal" />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectItem value="none" className="text-xs">
                    -- Standalone Unit Action Plan --
                  </SelectItem>
                  {vpGoals?.map((g) => (
                    <SelectItem key={g.id} value={g.id} className="text-xs">
                      {g.vpCluster ? `[${g.vpCluster}] ` : ''}
                      {g.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <InlineHint>
                Optional. Link this deliverable to a VP strategic goal to show institutional alignment.
              </InlineHint>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">
                Unit Quality Objective <span className="text-destructive">*</span>
              </Label>
              <Input
                value={formObjectiveText}
                onChange={(e) => setFormObjectiveText(e.target.value)}
                placeholder="e.g. To ensure institutional systems are certified by assessment bodies"
                className="text-xs"
              />
              <InlineHint>
                Write the intended outcome, e.g. &quot;To ensure that...&quot; rather than a task.
              </InlineHint>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">
                Action Plan / Program Title <span className="text-destructive">*</span>
              </Label>
              <Textarea
                rows={2}
                value={formTaskText}
                onChange={(e) => setFormTaskText(e.target.value)}
                placeholder="e.g. ROR & Quality Objective Monitoring, Surveillance Audit, IQA Training"
                className="text-xs font-semibold"
              />
              <InlineHint>
                Appears as the matrix row label and syncs to Form QAO-01-025. Keep it concise and action-oriented.
              </InlineHint>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">In-charge (Office / Person)</Label>
                <Input
                  value={formInCharge}
                  onChange={(e) => setFormInCharge(e.target.value)}
                  placeholder="e.g. QA UNIT, Dean, Registrar"
                  className="text-xs"
                />
                <InlineHint>Accountable office or personnel for this deliverable.</InlineHint>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Target Success Indicator</Label>
                <Input
                  value={formTargetIndicator}
                  onChange={(e) => setFormTargetIndicator(e.target.value)}
                  placeholder="e.g. 100% completed with audit report"
                  className="text-xs"
                />
                <InlineHint>Use a measurable target: % or count plus the expected output.</InlineHint>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Resources Needed</Label>
                <Input
                  value={formResourcesNeeded}
                  onChange={(e) => setFormResourcesNeeded(e.target.value)}
                  placeholder="e.g. Human Resource / Budget / Supplies & Materials"
                  className="text-xs"
                />
                <InlineHint>List personnel, funds, or materials required to implement the plan.</InlineHint>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Budget Allocation (₱)</Label>
                <Input
                  type="number"
                  value={formBudget || ''}
                  onChange={(e) => setFormBudget(Number(e.target.value))}
                  placeholder="0"
                  className="text-xs font-mono"
                />
                <InlineHint>Enter 0 if no budget is needed. Used for GAD costing when applicable.</InlineHint>
              </div>
            </div>

            {/* Planned Months Checkbox Selection */}
            <div className="space-y-2 pt-1 border-t">
              <Label className="text-xs font-bold">Scheduled Implementation Months (Red Bar)</Label>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {MONTH_NAMES.map((m, idx) => {
                  const mNum = idx + 1;
                  const isChecked = formActiveMonths.includes(mNum);
                  return (
                    <Button
                      key={mNum}
                      type="button"
                      variant={isChecked ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => {
                        if (isChecked) {
                          setFormActiveMonths(formActiveMonths.filter((x) => x !== mNum));
                        } else {
                          setFormActiveMonths([...formActiveMonths, mNum].sort((a, b) => a - b));
                        }
                      }}
                      className={`text-xs h-7 ${isChecked ? 'bg-rose-600 hover:bg-rose-700 text-white font-bold' : ''}`}
                    >
                      {m}
                    </Button>
                  );
                })}
              </div>
              <InlineHint>
                Selected months appear as planned cells in the matrix. Click a planned month later to log its actual
                accomplishment.
              </InlineHint>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Status</Label>
                <Select value={formStatus} onValueChange={(val: any) => setFormStatus(val)}>
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Ongoing" className="text-xs">
                      On-Going
                    </SelectItem>
                    <SelectItem value="Achieved" className="text-xs">
                      Done / Achieved
                    </SelectItem>
                    <SelectItem value="Pending" className="text-xs">
                      Pending
                    </SelectItem>
                    <SelectItem value="Delayed" className="text-xs">
                      Delayed
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Remarks / Notes</Label>
                <Input
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  placeholder="e.g. Conducted as planned"
                  className="text-xs"
                />
                <InlineHint>Short status note shown on the matrix row for quick review.</InlineHint>
              </div>
            </div>

            {/* GAD Component Declaration & CMO No. 1, s. 2015 Integration Card */}
            <div className="p-3.5 rounded-xl border border-violet-300 dark:border-violet-800/70 bg-violet-50/40 dark:bg-violet-950/20 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="action-plan-gad-checkbox"
                    checked={formHasGadComponent}
                    onCheckedChange={(checked) => setFormHasGadComponent(Boolean(checked))}
                    className="mt-0.5"
                  />
                  <div>
                    <label
                      htmlFor="action-plan-gad-checkbox"
                      className="text-xs font-black uppercase tracking-tight text-violet-900 dark:text-violet-200 cursor-pointer flex items-center gap-1.5"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                      This Deliverable / PPA has a Gender (GAD) Component
                    </label>
                    <p className="text-[10.5px] text-muted-foreground">
                      Check to automatically include and monitor this program in the GAD Corner (GPB, GAD AR, &amp; CMO
                      No. 1, s. 2015).
                    </p>
                  </div>
                </div>
                {formHasGadComponent && (
                  <Badge className="bg-violet-600 text-white text-[9px] font-black uppercase shrink-0">
                    Synced to GAD Corner
                  </Badge>
                )}
              </div>

              {formHasGadComponent && (
                <div className="space-y-3 pt-2 border-t border-violet-200 dark:border-violet-800/60">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-violet-800 dark:text-violet-300">
                      Quick-Fill from CMO No. 1, s. 2015 Mandate Presets (Optional)
                    </Label>
                    <Select
                      onValueChange={(idxStr) => {
                        const preset = CMO_2015_MANDATE_PRESETS[Number(idxStr)];
                        if (preset) {
                          setFormGenderIssue(preset.genderIssue);
                          setFormCauseOfIssue(preset.causeOfIssue);
                          setFormGadObjective(preset.gadObjective);
                          setFormGadPillar(preset.pillar);
                          if (preset.cmoIndicatorId) setFormCmoIndicatorId(preset.cmoIndicatorId);
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs bg-background">
                        <SelectValue placeholder="Select a CHED CMO No. 1, s. 2015 Mandate template..." />
                      </SelectTrigger>
                      <SelectContent>
                        {CMO_2015_MANDATE_PRESETS.map((p, i) => (
                          <SelectItem key={i} value={String(i)} className="text-xs">
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <InlineHint>
                      Optional shortcut: choose a CHED CMO No. 1, s. 2015 mandate preset to pre-fill the issue, cause,
                      objective, pillar, and descriptor, then adjust as needed.
                    </InlineHint>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase">PCW GAD Category</Label>
                      <Select value={formGadCategory} onValueChange={(v) => setFormGadCategory(v as GADCategory)}>
                        <SelectTrigger className="h-8 text-xs bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="CLIENT-FOCUSED ACTIVITIES" className="text-xs">
                            Client-Focused GAD Activity (Students / Community)
                          </SelectItem>
                          <SelectItem value="ORGANIZATION-FOCUSED ACTIVITIES" className="text-xs">
                            Organization-Focused GAD Activity (Internal / Policy / Staff)
                          </SelectItem>
                          <SelectItem value="ATTRIBUTED PROGRAM" className="text-xs">
                            Attributed Regular Program (HGDG Scored)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase">CMO No. 1, s. 2015 Pillar</Label>
                      <Select
                        value={formGadPillar}
                        onValueChange={(v) => setFormGadPillar(v as GADMainstreamingPillar)}
                      >
                        <SelectTrigger className="h-8 text-xs bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {GAD_PILLAR_OPTIONS.map((p) => (
                            <SelectItem key={p.value} value={p.value} className="text-xs">
                              {p.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-bold uppercase">
                      Link to CMO No. 1, s. 2015 Tripartite Descriptor (#1–20) (Optional)
                    </Label>
                    <Select
                      value={formCmoIndicatorId ? String(formCmoIndicatorId) : 'none'}
                      onValueChange={(v) => setFormCmoIndicatorId(v === 'none' ? undefined : Number(v))}
                    >
                      <SelectTrigger className="h-8 text-xs bg-background">
                        <SelectValue placeholder="Select CMO 1 s. 2015 Descriptor..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-56">
                        <SelectItem value="none" className="text-xs">
                          -- General GAD Plan / Not tied to specific descriptor --
                        </SelectItem>
                        {CMO_2015_INDICATORS.map((ind) => (
                          <SelectItem key={ind.id} value={String(ind.id)} className="text-xs">
                            [{ind.category}] #{ind.itemCode}: {ind.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-bold uppercase">Gender Issue / CMO 1 s. 2015 GAD Mandate</Label>
                    <Textarea
                      rows={2}
                      value={formGenderIssue}
                      onChange={(e) => setFormGenderIssue(e.target.value)}
                      placeholder="State the gender issue or CHED CMO No. 1, s. 2015 mandate addressed by this deliverable..."
                      className="text-xs bg-background"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase">Cause of Gender Issue</Label>
                      <Input
                        value={formCauseOfIssue}
                        onChange={(e) => setFormCauseOfIssue(e.target.value)}
                        placeholder="Root cause of the gender gap..."
                        className="h-8 text-xs bg-background"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-bold uppercase">GAD Result Statement / Objective</Label>
                      <Input
                        value={formGadObjective}
                        onChange={(e) => setFormGadObjective(e.target.value)}
                        placeholder="Expected gender-responsive outcome..."
                        className="h-8 text-xs bg-background"
                      />
                    </div>
                  </div>

                  {formGadCategory === 'ATTRIBUTED PROGRAM' ? (
                    <div className="p-2.5 rounded-lg bg-background border space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <Label className="text-[10px] font-bold">Total Program Budget (₱)</Label>
                          <Input
                            type="number"
                            value={formGadOriginalProgramBudget || ''}
                            onChange={(e) => setFormGadOriginalProgramBudget(Number(e.target.value))}
                            className="h-8 text-xs font-mono mt-1"
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] font-bold">HGDG Score (0–20)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={20}
                            step={0.5}
                            value={formHgdgScore}
                            onChange={(e) => setFormHgdgScore(Number(e.target.value))}
                            className="h-8 text-xs font-mono mt-1"
                          />
                        </div>
                        <div>
                          <Label className="text-[10px] font-bold">Attributable GAD Budget</Label>
                          <div className="h-8 px-2.5 rounded border bg-muted/40 flex items-center text-xs font-black text-violet-700 dark:text-violet-300 mt-1">
                            ₱
                            {(
                              (Number(formGadOriginalProgramBudget) || 0) * calculateHgdgAttributionRate(formHgdgScore)
                            ).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <p className="text-[10px] text-violet-700 dark:text-violet-300 font-semibold">
                        HGDG Tier: {getHgdgTierDescription(formHgdgScore)}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <Label className="text-[10px] font-bold">GAD Budget (₱)</Label>
                        <Input
                          type="number"
                          value={formGadBudget || formBudget || ''}
                          onChange={(e) => setFormGadBudget(Number(e.target.value))}
                          placeholder="0"
                          className="h-8 text-xs font-mono bg-background mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold">Fund Source</Label>
                        <Select value={formSourceOfBudget} onValueChange={setFormSourceOfBudget}>
                          <SelectTrigger className="h-8 text-xs bg-background mt-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="GAA" className="text-xs">
                              GAA (5% GAD)
                            </SelectItem>
                            <SelectItem value="STF" className="text-xs">
                              STF / Fiduciary
                            </SelectItem>
                            <SelectItem value="IGP" className="text-xs">
                              IGP
                            </SelectItem>
                            <SelectItem value="External Grant" className="text-xs">
                              External Grant
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          Target Male
                        </Label>
                        <Input
                          type="number"
                          min={0}
                          value={formTargetMale || ''}
                          onChange={(e) => setFormTargetMale(Number(e.target.value))}
                          placeholder="0"
                          className="h-8 text-xs bg-background mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold text-rose-700 dark:text-rose-300">Target Female</Label>
                        <Input
                          type="number"
                          min={0}
                          value={formTargetFemale || ''}
                          onChange={(e) => setFormTargetFemale(Number(e.target.value))}
                          placeholder="0"
                          className="h-8 text-xs bg-background mt-1"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setIsActionPlanDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveActionPlan} className="bg-blue-600 hover:bg-blue-700 text-white">
              Save Action Plan &amp; Sync Operational Plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 8. Dialog: Monthly Accomplishment Modal (Actual Month - Blue Bar) */}
      <Dialog open={isMonthlyLogDialogOpen} onOpenChange={setIsMonthlyLogDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-600" />
              Log Actual Accomplishment — {MONTH_NAMES[selectedLogMonth - 1]} {selectedYear}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Record the actual output, attainment %, Gender (GAD) Component SDD participants, and evidence for{' '}
              {MONTH_NAMES[selectedLogMonth - 1]}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="p-3 bg-muted/40 rounded-lg border space-y-1">
              <div className="text-[11px] text-muted-foreground font-bold">Action Plan / Deliverable:</div>
              <div className="text-xs font-bold text-foreground">
                {loggingItem?.taskText || loggingItem?.objectiveText}
              </div>
              <div className="text-[10px] text-muted-foreground">
                In-charge: {loggingItem?.inCharge || loggingItem?.responsiblePerson || 'QA UNIT'}
              </div>
            </div>

            {/* Implemented Toggle */}
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5">
                <Label className="text-xs font-bold">Activity Conducted in {MONTH_NAMES[selectedLogMonth - 1]}</Label>
                <div className="text-[11px] text-muted-foreground">
                  Mark whether this deliverable was actually implemented this month.
                </div>
              </div>
              <Switch checked={logImplemented} onCheckedChange={setLogImplemented} />
            </div>

            {logImplemented && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Actual Output / Milestone Produced</Label>
                  <Textarea
                    rows={2}
                    value={logOutput}
                    onChange={(e) => setLogOutput(e.target.value)}
                    placeholder="e.g. Conducted internal quality audit for 14 academic programs..."
                    className="text-xs"
                  />
                  <InlineHint>Describe what was actually produced or completed this month.</InlineHint>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold">% Accomplishment for this Month</Label>
                    <span className="font-mono font-bold text-xs text-blue-600">{logAttainment}%</span>
                  </div>
                  <Slider
                    min={0}
                    max={100}
                    step={5}
                    value={[logAttainment]}
                    onValueChange={(val) => setLogAttainment(val[0])}
                  />
                  <InlineHint>0% = not started, 100% = fully accomplished. This updates overall progress.</InlineHint>
                </div>

                {/* Gender (GAD) Component Checkbox & Male/Female SDD Participant Inputs */}
                <div className="p-3.5 rounded-xl border border-violet-300 dark:border-violet-800 bg-violet-50/50 dark:bg-violet-950/25 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <Checkbox
                        id="monthly-log-gad-checkbox"
                        checked={logHasGadComponent}
                        onCheckedChange={(checked) => setLogHasGadComponent(Boolean(checked))}
                        className="mt-0.5"
                      />
                      <div>
                        <label
                          htmlFor="monthly-log-gad-checkbox"
                          className="text-xs font-black uppercase tracking-tight text-violet-900 dark:text-violet-200 cursor-pointer flex items-center gap-1.5"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                          This Program / Activity has a Gender (GAD) Component
                        </label>
                        <p className="text-[10.5px] text-muted-foreground">
                          Check to record Male &amp; Female participants (SDD) and automatically sync with GAD Corner
                          monitoring.
                        </p>
                      </div>
                    </div>
                  </div>

                  {logHasGadComponent && (
                    <div className="space-y-3 pt-2 border-t border-violet-200 dark:border-violet-800/60">
                      {/* Male & Female Who Joined (Sex-Disaggregated Data) */}
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="p-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-center">
                          <Label className="text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-300 block mb-1">
                            Male Joined
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            value={logMaleJoined}
                            onChange={(e) => setLogMaleJoined(Math.max(0, Number(e.target.value) || 0))}
                            className="h-9 text-center font-black text-sm bg-background"
                          />
                        </div>

                        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-center">
                          <Label className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-300 block mb-1">
                            Female Joined
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            value={logFemaleJoined}
                            onChange={(e) => setLogFemaleJoined(Math.max(0, Number(e.target.value) || 0))}
                            className="h-9 text-center font-black text-sm bg-background"
                          />
                        </div>

                        <div className="p-2.5 rounded-lg bg-slate-900 text-white flex flex-col items-center justify-center">
                          <span className="text-[9px] font-black uppercase text-slate-300">Total SDD Reach</span>
                          <span className="text-xl font-black tabular-nums mt-0.5">
                            {(Number(logMaleJoined) || 0) + (Number(logFemaleJoined) || 0)}
                          </span>
                          <span className="text-[9px] text-violet-300">Participants</span>
                        </div>
                      </div>
                      <InlineHint>
                        Enter participants who actually joined this month; counts feed the GAD Corner sex-disaggregated
                        data report.
                      </InlineHint>

                      {/* Optional 7 Marginalized Sectors Breakdown Toggle */}
                      <div>
                        <button
                          type="button"
                          onClick={() => setLogShowSectors(!logShowSectors)}
                          className="text-[10.5px] font-bold text-violet-700 dark:text-violet-300 hover:underline flex items-center gap-1"
                        >
                          {logShowSectors ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          {logShowSectors ? 'Hide' : 'Add'} Marginalized / Vulnerable Sectors Breakdown (Solo Parent,
                          PWD, IP, Youth, LGBTQA++)
                        </button>

                        {logShowSectors && (
                          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-lg bg-background border">
                            {GAD_SECTORS_LIST.map((sec) => {
                              const secData = logSectors[sec] || { male: 0, female: 0 };
                              return (
                                <div key={sec} className="p-2 rounded border bg-muted/20 space-y-1">
                                  <span className="text-[10px] font-black uppercase block">{sec}</span>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                      <span className="text-[9px] text-indigo-600 font-bold">Male</span>
                                      <Input
                                        type="number"
                                        min={0}
                                        value={secData.male || ''}
                                        onChange={(e) =>
                                          setLogSectors((prev) => ({
                                            ...prev,
                                            [sec]: { ...secData, male: Math.max(0, Number(e.target.value) || 0) },
                                          }))
                                        }
                                        placeholder="0"
                                        className="h-7 text-xs"
                                      />
                                    </div>
                                    <div>
                                      <span className="text-[9px] text-rose-600 font-bold">Female</span>
                                      <Input
                                        type="number"
                                        min={0}
                                        value={secData.female || ''}
                                        onChange={(e) =>
                                          setLogSectors((prev) => ({
                                            ...prev,
                                            [sec]: { ...secData, female: Math.max(0, Number(e.target.value) || 0) },
                                          }))
                                        }
                                        placeholder="0"
                                        className="h-7 text-xs"
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* GAD Category, CMO 1 s. 2015 Descriptor & Actual GAD Expenditure */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase">GAD Classification</Label>
                          <Select value={logGadCategory} onValueChange={(v) => setLogGadCategory(v as GADCategory)}>
                            <SelectTrigger className="h-8 text-xs bg-background">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="CLIENT-FOCUSED ACTIVITIES" className="text-xs">
                                Client-Focused GAD
                              </SelectItem>
                              <SelectItem value="ORGANIZATION-FOCUSED ACTIVITIES" className="text-xs">
                                Organization-Focused GAD
                              </SelectItem>
                              <SelectItem value="ATTRIBUTED PROGRAM" className="text-xs">
                                Attributed Program (HGDG)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[10px] font-bold uppercase">Actual GAD Cost Expended (₱)</Label>
                          <Input
                            type="number"
                            min={0}
                            value={logGadActualCost || ''}
                            onChange={(e) => setLogGadActualCost(Number(e.target.value) || 0)}
                            placeholder="0.00"
                            className="h-8 text-xs font-mono bg-background"
                          />
                          <InlineHint>
                            Actual GAD cost spent this month; enter 0 for in-kind or no-cost activities.
                          </InlineHint>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase">
                          CMO No. 1, s. 2015 Descriptor Link (Auto-links MOV to GAD Assessment)
                        </Label>
                        <Select
                          value={logCmoIndicatorId ? String(logCmoIndicatorId) : 'none'}
                          onValueChange={(v) => setLogCmoIndicatorId(v === 'none' ? undefined : Number(v))}
                        >
                          <SelectTrigger className="h-8 text-xs bg-background">
                            <SelectValue placeholder="Optional: Link to CMO 1 s. 2015 Descriptor #1–20" />
                          </SelectTrigger>
                          <SelectContent className="max-h-52">
                            <SelectItem value="none" className="text-xs">
                              -- General GAD Activity (GPB / GAD AR / SDD Hub) --
                            </SelectItem>
                            {CMO_2015_INDICATORS.map((ind) => (
                              <SelectItem key={ind.id} value={String(ind.id)} className="text-xs">
                                [{ind.category}] #{ind.itemCode}: {ind.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">MOV / Evidence Drive Link</Label>
                  <Input
                    value={logEvidenceLink}
                    onChange={(e) => setLogEvidenceLink(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="text-xs"
                  />
                  <InlineHint>
                    Paste a shared Google Drive or evidence link so auditors can verify this accomplishment.
                  </InlineHint>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Monthly Remarks / Notes</Label>
                  <Input
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder="e.g. On schedule, complete attendance sheets attached"
                    className="text-xs"
                  />
                  <InlineHint>Optional context on delays, adjustments, or follow-up actions.</InlineHint>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setIsMonthlyLogDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSaveMonthlyAccomplishment}
              disabled={isSavingLog}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isSavingLog ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              {logHasGadComponent ? 'Save Accomplishment & Sync to GAD Corner' : 'Save Accomplishment & Sync Plan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 9. Dialog: Form Metadata & Signatories */}
      <Dialog open={isMetadataDialogOpen} onOpenChange={setIsMetadataDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Quality Objectives Monitoring Header &amp; Signatories
            </DialogTitle>
            <DialogDescription className="text-xs">
              Configure baseline metrics, policy indicators, and formal signatories for official printouts and audits.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Baseline Data</Label>
              <Input
                value={metaBaselineData}
                onChange={(e) => setMetaBaselineData(e.target.value)}
                placeholder="2021: 100%"
                className="text-xs"
              />
              <InlineHint>Use the format YYYY: XX% (e.g. 2021: 100%). Appears on printed form headers.</InlineHint>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Policy Indicator (University Quality Objectives)</Label>
              <Textarea
                rows={2}
                value={metaPolicyIndicator}
                onChange={(e) => setMetaPolicyIndicator(e.target.value)}
                className="text-xs"
              />
              <InlineHint>
                Quote the university quality objective exactly as it should appear on official forms.
              </InlineHint>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Unit Quality Objective</Label>
              <Textarea
                rows={2}
                value={metaUnitQualityObjective}
                onChange={(e) => setMetaUnitQualityObjective(e.target.value)}
                className="text-xs"
              />
              <InlineHint>State your unit&apos;s commitment; this pre-fills new action plans.</InlineHint>
            </div>

            <div className="pt-2 border-t grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Prepared by (Name)</Label>
                <Input
                  value={metaPreparedByName}
                  onChange={(e) => setMetaPreparedByName(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Prepared by (Title / Position)</Label>
                <Input
                  value={metaPreparedByTitle}
                  onChange={(e) => setMetaPreparedByTitle(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Reviewed by (Name)</Label>
                <Input
                  value={metaReviewedByName}
                  onChange={(e) => setMetaReviewedByName(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Reviewed by (Title / Position)</Label>
                <Input
                  value={metaReviewedByTitle}
                  onChange={(e) => setMetaReviewedByTitle(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Approved by (Name)</Label>
                <Input
                  value={metaApprovedByName}
                  onChange={(e) => setMetaApprovedByName(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Approved by (Title / Position)</Label>
                <Input
                  value={metaApprovedByTitle}
                  onChange={(e) => setMetaApprovedByTitle(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setIsMetadataDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveMetadata} className="bg-blue-600 hover:bg-blue-700 text-white">
              Save Header Metadata
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 10. Dialog: Request Revision Feedback */}
      <Dialog open={isFeedbackDialogOpen} onOpenChange={setIsFeedbackDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Request Document Revision</DialogTitle>
            <DialogDescription className="text-xs">
              Provide feedback and instructions for the unit head explaining what needs adjustment.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-xs font-bold">Revision Instructions / Feedback</Label>
            <Textarea
              rows={4}
              value={feedbackNote}
              onChange={(e) => setFeedbackNote(e.target.value)}
              placeholder="e.g. Please adjust the timeline for the IQA training and align the indicator with ISO 21001 requirements..."
              className="text-xs"
            />
            <InlineHint tone="warning">
              Be specific about the action plan, indicator, or timeline to change. The note is returned to the unit and
              the document status becomes Needs Revision.
            </InlineHint>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" size="sm" onClick={() => setIsFeedbackDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleRejectPlan}
              disabled={isRejecting || !feedbackNote.trim()}
            >
              Submit Revision Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* VP Strategic Goals Self-Service Management Dialog */}
      <VpStrategicGoalsDialog
        open={isVpGoalsDialogOpen}
        onOpenChange={setIsVpGoalsDialogOpen}
        forcedVpCode={userVpContext.isVpOffice && !isAdmin ? userVpContext.vpCode : undefined}
      />

      <SetupChecklist
        steps={setupSteps}
        dataTour="op-checklist"
        onReplayTour={() => window.dispatchEvent(new CustomEvent(OPERATIONAL_PLAN_TOUR_EVENT))}
      />
      <OperationalPlanTour
        steps={GRID_TOUR_STEPS}
        eventName={OPERATIONAL_PLAN_TOUR_EVENT}
        storageKey="rsu_operational_plan_tour_v1"
        autoStart
      />
    </div>
  );
}
