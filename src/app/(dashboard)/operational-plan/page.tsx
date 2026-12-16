'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { OperationalPlanWorkspace } from '@/components/operational-plan/operational-plan-workspace';
import { EomsComplianceWizard } from '@/components/wizard/eoms-compliance-wizard';
import { UnitKpiTracker } from '@/components/operational-plan/unit-kpi-tracker';
import { UniversitySubmissionChecking } from '@/components/operational-plan/university-submission-checking';
import { EomsYearlyOverview } from '@/components/operational-plan/eoms-yearly-overview';
import { useUser } from '@/firebase';
import { useYear } from '@/lib/year-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Link from 'next/link';
import { Info, ArrowRight, ClipboardList, FileSpreadsheet, Target, School, Loader2, Gauge } from 'lucide-react';

const ALLOWED_TABS = ['overview', 'grid', 'kpis', 'wizard', 'university-submissions'];

export default function OperationalPlanPage() {
  const { systemSettings, activeAssignment, isAdmin, isVp, isUserLoading } = useUser();
  const { selectedYear, setSelectedYear } = useYear();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const requestedYear = searchParams.get('year');
  const requestedYearNumber = requestedYear ? Number(requestedYear) : null;
  const hasValidRequestedYear =
    requestedYearNumber !== null &&
    Number.isInteger(requestedYearNumber) &&
    requestedYearNumber >= 2000 &&
    requestedYearNumber <= 2100;
  const [activeTab, setActiveTab] = useState(
    requestedTab && ALLOWED_TABS.includes(requestedTab) ? requestedTab : 'overview',
  );
  const lastRequestedYearRef = useRef<string | null>(null);
  const lastSelectedYearRef = useRef(selectedYear);

  useEffect(() => {
    if (requestedTab && ALLOWED_TABS.includes(requestedTab)) {
      setActiveTab(requestedTab);
    } else if (!requestedTab) {
      setActiveTab('overview');
    }
  }, [requestedTab]);

  useEffect(() => {
    if (!hasValidRequestedYear || requestedYearNumber === null || !requestedYear) return;
    if (lastRequestedYearRef.current === requestedYear) return;
    lastRequestedYearRef.current = requestedYear;
    if (requestedYearNumber !== selectedYear) {
      setSelectedYear(requestedYearNumber);
    }
  }, [requestedYear, hasValidRequestedYear, requestedYearNumber, selectedYear, setSelectedYear]);

  useEffect(() => {
    if (hasValidRequestedYear && requestedYearNumber === selectedYear) {
      lastSelectedYearRef.current = selectedYear;
      lastRequestedYearRef.current = requestedYear;
      return;
    }
    const selectedChanged = lastSelectedYearRef.current !== selectedYear;
    if (selectedChanged || !hasValidRequestedYear) {
      lastSelectedYearRef.current = selectedYear;
      lastRequestedYearRef.current = String(selectedYear);
      const params = new URLSearchParams(searchParams.toString());
      if (params.get('year') !== String(selectedYear)) {
        params.set('year', String(selectedYear));
        router.replace(`/operational-plan?${params.toString()}`, { scroll: false });
      }
    }
  }, [selectedYear, hasValidRequestedYear, requestedYearNumber, requestedYear, searchParams, router]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    const params = new URLSearchParams(searchParams.toString());
    params.set('year', String(selectedYear));
    if (value === 'overview') params.delete('tab');
    else params.set('tab', value);
    const query = params.toString();
    router.replace(query ? `/operational-plan?${query}` : '/operational-plan', { scroll: false });
  };

  const [wizardTarget, setWizardTarget] = useState<{
    step: 1 | 2 | 3 | 4 | 5 | 6;
    itemId?: string;
    month?: number;
  } | null>(null);

  const handleNavigateToWizard = (step: 1 | 2 | 3 | 4 | 5 | 6, itemId?: string, month?: number) => {
    setWizardTarget({ step, itemId, month });
    handleTabChange('wizard');
  };

  const isLegacyMode = systemSettings?.operationalPlanMode === 'legacy_link';
  const hasActiveUnitDesignation = Boolean(activeAssignment?.unitId);
  const canAccessOperationalPlan = isAdmin || isVp || hasActiveUnitDesignation;

  if (isUserLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!canAccessOperationalPlan) {
    return (
      <div className="space-y-6">
        <Alert className="border-amber-300 bg-amber-50/70 text-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
          <Info className="h-4 w-4 text-amber-600" />
          <AlertTitle className="font-bold">Active University Designation Required</AlertTitle>
          <AlertDescription className="text-xs mt-1 space-y-3">
            <p>
              Select an active unit or campus designation from your account menu before opening the Unit EOMS Digital
              Document.
            </p>
            <Button asChild size="sm" variant="outline" className="h-8 text-xs">
              <Link href="/profile">
                Manage Designations <ArrowRight className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="font-data space-y-6">
      {isLegacyMode && (
        <Alert className="border-amber-300 bg-amber-50/70 text-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
          <Info className="h-4 w-4 text-amber-600" />
          <AlertTitle className="font-bold">Legacy Submission Mode is Active in Settings</AlertTitle>
          <AlertDescription className="text-xs mt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              The system administrator has currently set the operational plan mode to Legacy Link. You can still prepare
              and print Form QAO-01-025 here, or submit via the standard Google Drive link repository.
            </span>
            <Button asChild size="sm" variant="outline" className="text-xs h-7 whitespace-nowrap">
              <Link href="/submissions/new?type=Operational%20Plan">
                Go to Link Submissions <ArrowRight className="h-3 w-3 ml-1" />
              </Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Mode Switcher Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <div className="flex items-center justify-between border-b pb-2">
          <TabsList data-tour="op-tabs" className="bg-muted p-1 rounded-xl overflow-x-auto max-w-full justify-start">
            <TabsTrigger value="overview" className="text-xs font-bold gap-1.5 px-4 whitespace-nowrap">
              <Gauge className="h-3.5 w-3.5 text-amber-600" /> Yearly EOMS Visualization
            </TabsTrigger>
            <TabsTrigger value="grid" className="text-xs font-bold gap-1.5 px-4 whitespace-nowrap">
              <FileSpreadsheet className="h-3.5 w-3.5 text-blue-600" /> Quality Objectives Monitoring
            </TabsTrigger>
            <TabsTrigger value="kpis" className="text-xs font-bold gap-1.5 px-4 whitespace-nowrap">
              <Target className="h-3.5 w-3.5 text-emerald-600" /> Unit Deliverables &amp; Implementation Tracker
            </TabsTrigger>
            <TabsTrigger
              value="wizard"
              data-tour="op-wizard-tab"
              className="text-xs font-bold gap-1.5 px-4 whitespace-nowrap"
            >
              <ClipboardList className="h-3.5 w-3.5 text-primary" /> Guided Compliance Wizard (All-in-One)
            </TabsTrigger>
            <TabsTrigger value="university-submissions" className="text-xs font-bold gap-1.5 px-4 whitespace-nowrap">
              <School className="h-3.5 w-3.5 text-indigo-600" /> University Submission Checking
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="space-y-4">
          <EomsYearlyOverview />
        </TabsContent>

        <TabsContent value="grid" className="space-y-4">
          <OperationalPlanWorkspace onNavigateToWizard={handleNavigateToWizard} />
        </TabsContent>

        <TabsContent value="kpis" className="space-y-4">
          <UnitKpiTracker />
        </TabsContent>

        <TabsContent value="wizard" className="space-y-4">
          <EomsComplianceWizard
            initialStep={wizardTarget?.step || 1}
            targetItemId={wizardTarget?.itemId}
            targetMonth={wizardTarget?.month}
            onClearTarget={() => setWizardTarget(null)}
            onNavigateBackToMonitoring={() => handleTabChange('grid')}
          />
        </TabsContent>

        <TabsContent value="university-submissions" className="space-y-4">
          <UniversitySubmissionChecking />
        </TabsContent>
      </Tabs>
    </div>
  );
}
