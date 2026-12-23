'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useCallback, useRef, useState, useEffect, Suspense } from 'react';
import { useFirebase, useCollection, useMemoFirebase, useUser, useAuth, type WithId } from '@/firebase';
import { useYear } from '@/lib/year-provider';
import { Skeleton } from '@/components/ui/skeleton';
import { Sidebar, SidebarContent, SidebarHeader, SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { SidebarNav } from '@/components/dashboard/sidebar-nav';
import type {
  Campus,
  Unit,
  Submission,
  SoftwareEvaluation,
  CorrectiveActionRequest,
  Risk,
  ProgramComplianceRecord,
  ManagementReviewOutput,
  Cycle,
  UnitFormRequest,
  ProcedureRevisionRequest,
  User as AppUser,
} from '@/lib/types';
import { collection, query, where, Query, doc, updateDoc, serverTimestamp } from '@/firebase/firestore-wrapper';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Building2, School, Info, WifiOff, ShieldAlert, Database, CloudDownload, RotateCw } from 'lucide-react';
import { ActivityLogProvider } from '@/lib/activity-log-provider';
import { YearProvider } from '@/lib/year-provider';
import { WebLlmProvider } from '@/context/web-llm-provider';
import { Header } from '@/components/dashboard/header';
import { Chatbot } from '@/components/dashboard/chatbot';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { NotificationDigestDialog } from '@/components/notifications/notification-digest-dialog';
import { ModalAlertDialog } from '@/components/notifications/modal-alert-dialog';
import { useNotifications, getAcknowledgedDigestIds, saveAcknowledgedDigestIds } from '@/hooks/use-notifications';
import { Logo } from '@/components/logo';
import { PageGuidance } from '@/components/dashboard/page-guidance';
import { WorkspaceScrollRail } from '@/components/dashboard/workspace-scroll-rail';
import { GuidedTour } from '@/components/dashboard/guided-tour';
import { InstallPwaDialog } from '@/components/dashboard/install-pwa-dialog';
import { EomsSubmissionGuideDialog } from '@/components/dashboard/eoms-submission-guide-dialog';
import { SoftwareEvaluationGate } from '@/components/evaluation/software-evaluation-gate';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { VoiceProvider } from '@/components/voice/voice-provider';
import { AppMotionProvider } from '@/components/motion/motion-provider';
import { getNextCarActionInfo } from '@/lib/car-utils';
import {
  NON_RSU_SIGNOUT_STORAGE_KEY,
  RSU_EMAIL_REQUIRED_QUERY_PARAM,
  isAllowedPortalEmail,
} from '@/lib/login-security';

const CURRENT_SYSTEM_VERSION = '2.7.0';

const FullScreenLoader = () => (
  <div className="flex h-dvh w-full items-center justify-center p-4 bg-background/60 backdrop-blur-xl">
    <div className="flex flex-col items-center gap-4 text-center animate-in fade-in duration-700">
      <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-primary/10 bg-white shadow-2xl">
        <div className="absolute inset-2 rounded-full border-2 border-primary/15 border-t-primary animate-spin" />
        <Logo className="relative z-10 h-12 w-12" />
      </div>
      <div className="space-y-1">
        <h2 className="text-xl font-black uppercase tracking-[0.3em] text-primary">Synchronizing Institutional Data</h2>
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
          Accessing RSU Unified Archipelagic Quality Assurance Cloud Registry...
        </p>
      </div>
    </div>
  </div>
);

const useIdleTimer = (onIdle: () => void, idleTime: number, enabled: boolean) => {
  const timeoutId = useRef<NodeJS.Timeout | null>(null);

  const resetTimer = useCallback(() => {
    if (timeoutId.current) {
      clearTimeout(timeoutId.current);
    }
    timeoutId.current = setTimeout(onIdle, idleTime);
  }, [onIdle, idleTime]);

  useEffect(() => {
    if (!enabled) {
      if (timeoutId.current) clearTimeout(timeoutId.current);
      return;
    }

    const events = ['mousemove', 'keydown', 'mousedown', 'scroll'];
    const handleActivity = () => {
      resetTimer();
    };
    events.forEach((event) => window.addEventListener(event, handleActivity));
    resetTimer();
    return () => {
      if (timeoutId.current) clearTimeout(timeoutId.current);
      events.forEach((event) => window.removeEventListener(event, handleActivity));
    };
  }, [resetTimer, enabled]);
};

function SidebarEomsPoints({
  eomsSubmissions,
  cycles,
  userProfile,
  allUnits,
}: {
  eomsSubmissions: Submission[] | null;
  cycles: Cycle[] | null;
  userProfile: any;
  allUnits: WithId<Unit>[] | null;
}) {
  const { selectedYear } = useYear();

  const eomsPoints = useMemo(() => {
    if (!eomsSubmissions || !userProfile) return null;
    const yearSubs = eomsSubmissions.filter((s) => s.year === selectedYear && s.isDraft !== true);

    const submissionTypes = [
      'SWOT Analysis',
      'Needs and Expectation of Interested Parties',
      'Operational Plan',
      'Quality Objectives Monitoring',
      'Risk and Opportunity Registry',
      'Risk and Opportunity Action Plan',
    ];

    const calcCycle = (cycleId: 'first' | 'final') => {
      const cycleDeadline = (cycles || []).find((c) => c.name === cycleId && Number(c.year) === selectedYear);
      const rorSub = yearSubs.find((s) => s.cycleId === cycleId && s.reportType === 'Risk and Opportunity Registry');
      const isActionPlanExempt = rorSub?.riskRating === 'low';

      return submissionTypes.reduce((sum, type) => {
        if (type === 'Risk and Opportunity Action Plan' && isActionPlanExempt) return sum + 1.0;
        const sub = yearSubs.find((s) => s.cycleId === cycleId && s.reportType === type);
        if (!sub) return sum;
        if (!cycleDeadline?.endDate) return sum + 1.0;
        const getMs = (v: any) =>
          v?.toDate
            ? v.toDate().getTime()
            : v instanceof Date
              ? v.getTime()
              : v?.seconds
                ? v.seconds * 1000
                : new Date(v).getTime();
        return sum + (getMs(sub.submissionDate) <= getMs(cycleDeadline.endDate) ? 1.0 : 0.5);
      }, 0);
    };

    const total = calcCycle('first') + calcCycle('final');
    let tier: string = 'Unranked';
    if (total >= 11) tier = 'Gold';
    else if (total >= 8) tier = 'Silver';
    else if (total >= 1) tier = 'Bronze';

    return { total, tier };
  }, [eomsSubmissions, cycles, userProfile, selectedYear]);

  if (!eomsPoints) return null;

  return (
    <div className="mt-2 pt-2 border-t border-sidebar-border flex items-center justify-center gap-2">
      <div className="flex items-center gap-1">
        <span className="text-[9px] font-black text-sidebar-foreground/70 uppercase tracking-wider">
          AY {selectedYear}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'text-[9px] font-black uppercase px-1.5 py-0.5 rounded-sm tracking-wider',
            eomsPoints.tier === 'Gold' && 'bg-yellow-400 text-yellow-900',
            eomsPoints.tier === 'Silver' && 'bg-slate-300 text-slate-900',
            eomsPoints.tier === 'Bronze' && 'bg-amber-700 text-amber-100',
            eomsPoints.tier === 'Unranked' && 'bg-sidebar-accent text-sidebar-foreground/70',
          )}
        >
          {eomsPoints.tier}
        </span>
        <span className="text-xs font-black text-sidebar-foreground">{eomsPoints.total.toFixed(1)}</span>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const isOnline = useNetworkStatus();
  const {
    user,
    userProfile,
    assignments,
    isUserLoading,
    isAdmin,
    isAuditor,
    userRole,
    firestore,
    isSupervisor,
    systemSettings,
    isDoi,
  } = useUser();
  const [isNotificationDigestOpen, setIsNotificationDigestOpen] = useState(false);
  const [isVoicePromptOpen, setIsVoicePromptOpen] = useState(false);
  const [isSubmissionGuideOpen, setIsSubmissionGuideOpen] = useState(false);
  const [isEvalSkipped, setIsEvalSkipped] = useState(false);
  const hasTriggeredDigestRef = useRef(false);
  const hasTriggeredSubmissionGuideRef = useRef(false);
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const mainContentRef = useRef<HTMLDivElement>(null);
  const { modalState, closeModalAlert, markAllAsRead } = useNotifications();

  // Defaulting guidance to false (hidden) as requested
  const [isGuidanceVisible, setIsGuidanceVisible] = useState(false);
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    const storedVisibility = localStorage.getItem('rsu_eoms_guidance_visible');
    if (storedVisibility !== null) {
      setIsGuidanceVisible(storedVisibility === 'true');
    }
    setHasHydrated(true);
    setIsEvalSkipped(sessionStorage.getItem('rsu_eval_skipped_session') === 'true');

    // Register Service Worker for offline capability (production only to prevent HMR chunk caching conflicts in dev)
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      if (process.env.NODE_ENV === 'production') {
        navigator.serviceWorker
          .register('/sw.js')
          .catch((err) => console.error('Service Worker registration failed:', err));
      } else {
        // In local development, unregister any active service worker and clear caches to prevent stale HMR chunks
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          for (const reg of registrations) {
            reg.unregister();
          }
        });
        if ('caches' in window) {
          caches.keys().then((keys) => {
            for (const key of keys) {
              caches.delete(key);
            }
          });
        }
      }
    }
  }, []);

  const handleToggleGuidance = useCallback(() => {
    setIsGuidanceVisible((prev) => {
      const next = !prev;
      localStorage.setItem('rsu_eoms_guidance_visible', String(next));
      return next;
    });
  }, []);

  const handleAcknowledgeUpdates = async () => {
    if (!user || !firestore) return;
    try {
      const userRef = doc(firestore, 'users', user.uid);
      await updateDoc(userRef, { lastSeenVersion: CURRENT_SYSTEM_VERSION });
    } catch (e) {
      console.warn('Failed to update lastSeenVersion', e);
    }
  };

  useEffect(() => {
    if (!user || !firestore) return;
    const userStatusRef = doc(firestore, 'users', user.uid);
    updateDoc(userStatusRef, { lastSeen: serverTimestamp() }).catch(() => {});
  }, [user, firestore]);

  const handleIdle = useCallback(() => {
    toast({ title: 'Session Timeout', description: 'You have been logged out due to inactivity.' });
    router.push('/logout');
  }, [router, toast]);

  useIdleTimer(handleIdle, 30 * 60 * 1000, !isAdmin && !isAuditor);

  const campusesQuery = useMemoFirebase(
    () => (firestore && user ? collection(firestore, 'campuses') : null),
    [firestore, user],
  );
  const { data: allCampuses } = useCollection<Campus>(campusesQuery);

  const unitsQuery = useMemoFirebase(
    () => (firestore && user ? collection(firestore, 'units') : null),
    [firestore, user],
  );
  const { data: allUnits } = useCollection<Unit>(unitsQuery);

  const evaluationQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'softwareEvaluations'), where('userId', '==', user.uid));
  }, [firestore, user]);

  const { data: userEvaluations, isLoading: isLoadingEval } = useCollection<SoftwareEvaluation>(evaluationQuery);

  const isEvaluationComplete = useMemo(() => {
    if (isAdmin) return true;
    if (isLoadingEval) return false;
    return !!(userEvaluations && userEvaluations.length > 0);
  }, [userEvaluations, isLoadingEval, isAdmin]);

  const accountAgeDays = useMemo(() => {
    if (!user?.metadata?.creationTime) return 0;
    const created = new Date(user.metadata.creationTime).getTime();
    const now = Date.now();
    return (now - created) / (1000 * 60 * 60 * 24);
  }, [user]);

  const showEvalGate = !isAdmin && !isLoadingEval && !isEvaluationComplete && !isEvalSkipped;
  const isEvalPending = showEvalGate;

  const getSubmissionsNotificationQuery = (): Query | null => {
    if (!firestore || !userProfile || !userRole) return null;
    const col = collection(firestore, 'submissions');
    if (isAdmin) return query(col, where('statusId', '==', 'submitted'));

    const roleLower = userRole.toLowerCase();

    if (isSupervisor) {
      if (
        userRole === 'Campus Director' ||
        userRole === 'Campus ODIMO' ||
        isDoi ||
        roleLower.includes('vice president')
      ) {
        if (!userProfile.campusId) return null;
        return query(col, where('campusId', '==', userProfile.campusId));
      }
    }
    return query(col, where('userId', '==', userProfile.id));
  };

  const getCarNotificationQuery = (): Query | null => {
    if (!firestore || !userProfile || !userRole) return null;
    const col = collection(firestore, 'correctiveActionRequests');
    const isInstitutionalViewer = isAdmin || isAuditor;
    // Unit submissions flip `needsVerification` to true — surface those to the QA office.
    if (isInstitutionalViewer) return query(col, where('needsVerification', '==', true));
    if (isSupervisor) return query(col, where('campusId', '==', userProfile.campusId));
    return query(col, where('unitId', '==', userProfile.unitId));
  };

  const getRisksNotificationQuery = (): Query | null => {
    if (!firestore || !userProfile || !userRole) return null;
    const col = collection(firestore, 'risks');
    if (isAdmin) return col;
    if (isSupervisor && userProfile.campusId) return query(col, where('campusId', '==', userProfile.campusId));
    if (userProfile.unitId) return query(col, where('unitId', '==', userProfile.unitId));
    return null;
  };

  const subNotifQuery = useMemoFirebase(
    () => getSubmissionsNotificationQuery(),
    [firestore, userProfile, userRole, isSupervisor, isAdmin],
  );
  const { data: subNotifications } = useCollection<Submission>(subNotifQuery);

  const carNotifQuery = useMemoFirebase(
    () => getCarNotificationQuery(),
    [firestore, userProfile, userRole, isSupervisor, isAdmin, isAuditor],
  );
  const { data: carNotifications } = useCollection<CorrectiveActionRequest>(carNotifQuery);

  const risksNotifQuery = useMemoFirebase(
    () => getRisksNotificationQuery(),
    [firestore, userProfile, userRole, isSupervisor, isAdmin],
  );
  const { data: riskNotifications } = useCollection<Risk>(risksNotifQuery);

  const compliancesNotifQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    const base = collection(firestore, 'programCompliances');
    if (isAdmin) return base;
    if (userProfile?.campusId) return query(base, where('campusId', '==', userProfile.campusId));
    return base;
  }, [firestore, user, isAdmin, userProfile?.campusId]);
  const { data: complianceNotifications } = useCollection<ProgramComplianceRecord>(compliancesNotifQuery);

  const decisionsNotifQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, 'managementReviewOutputs');
  }, [firestore, user]);
  const { data: decisionNotifications } = useCollection<ManagementReviewOutput>(decisionsNotifQuery);

  const commsNotifQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, 'communications');
  }, [firestore, user]);
  const { data: commsNotifications } = useCollection<any>(commsNotifQuery);

  const getFormRequestsNotificationQuery = (): Query | null => {
    if (!firestore || !userProfile) return null;
    const col = collection(firestore, 'unitFormRequests');
    if (isAdmin) return col;

    if (userProfile.unitId) {
      const unitObj = allUnits?.find((u) => u.id === userProfile.unitId);
      const targetId = unitObj?.category === 'Academic' ? 'academic-shared' : userProfile.unitId;
      return query(col, where('unitId', '==', targetId));
    }
    return null;
  };

  const formRequestsNotifQuery = useMemoFirebase(
    () => getFormRequestsNotificationQuery(),
    [firestore, userProfile, isAdmin, allUnits],
  );
  const { data: formRequestNotifications } = useCollection<UnitFormRequest>(formRequestsNotifQuery);

  const getRevisionRequestsNotificationQuery = (): Query | null => {
    if (!firestore || !userProfile) return null;
    const col = collection(firestore, 'procedureRevisionRequests');
    if (isAdmin) return col;

    if (userProfile.unitId) {
      const unitObj = allUnits?.find((u) => u.id === userProfile.unitId);
      const targetId = unitObj?.category === 'Academic' ? 'academic-shared' : userProfile.unitId;
      return query(col, where('unitId', '==', targetId));
    }
    return null;
  };

  const revisionRequestsNotifQuery = useMemoFirebase(
    () => getRevisionRequestsNotificationQuery(),
    [firestore, userProfile, isAdmin, allUnits],
  );
  const { data: revisionRequestsNotifications } = useCollection<ProcedureRevisionRequest>(revisionRequestsNotifQuery);

  const eomsSubsQuery = useMemoFirebase(() => {
    if (!firestore || !userProfile?.unitId) return null;
    return query(collection(firestore, 'submissions'), where('unitId', '==', userProfile.unitId));
  }, [firestore, userProfile]);
  const { data: eomsSubmissions } = useCollection<Submission>(eomsSubsQuery);

  const cyclesQuery = useMemoFirebase(
    () => (firestore && user ? collection(firestore, 'cycles') : null),
    [firestore, user],
  );
  const { data: cycles } = useCollection<Cycle>(cyclesQuery);

  const pendingUserApprovalsQuery = useMemoFirebase(
    () => (firestore && isAdmin ? query(collection(firestore, 'users'), where('verified', '==', false)) : null),
    [firestore, isAdmin],
  );
  const { data: pendingUserApprovals } = useCollection<AppUser>(pendingUserApprovalsQuery);
  const pendingUserApprovalsCount = isAdmin ? (pendingUserApprovals?.length ?? 0) : 0;

  const availableYears = useMemo(() => {
    if (!cycles) return [new Date().getFullYear()];
    const cycleYears = [...new Set(cycles.map((c) => Number(c.year)))].filter((y) => !isNaN(y));
    const min = Math.min(...cycleYears);
    const max = Math.max(...cycleYears);
    const result: number[] = [];
    for (let y = min; y <= max + 1; y++) result.push(y);
    return result.sort((a, b) => b - a);
  }, [cycles]);

  const subNotificationsCount = useMemo(() => {
    if (!subNotifications) return 0;
    if (isAdmin) return subNotifications.length;
    if (isSupervisor && userProfile) {
      return subNotifications.filter((s) => s.statusId === 'submitted').length;
    }
    return subNotifications.filter((s) => s.statusId === 'rejected').length;
  }, [subNotifications, userProfile, isAdmin, isSupervisor]);

  const carNotificationsCount = useMemo(() => {
    if (!carNotifications) return 0;
    if (isAdmin || isAuditor || isSupervisor) {
      return carNotifications.filter((c) => {
        if (c.status === 'Closed') return false;
        if (c.needsVerification) return true;
        const info = getNextCarActionInfo(c);
        return info.urgency === 'overdue' || info.urgency === 'today' || info.urgency === 'due_soon';
      }).length;
    }
    return carNotifications.filter((c) => c.status === 'Open' || c.status === 'Awaiting Response/Update').length;
  }, [carNotifications, isAdmin, isSupervisor, isAuditor]);

  const qaReportsNotificationCount = carNotificationsCount;

  const riskNotificationsCount = useMemo(() => {
    if (!riskNotifications) return 0;
    return riskNotifications.filter((r) => {
      if (r.status === 'Closed') return false;
      if (isAdmin) return true;
      if (isSupervisor && userProfile) {
        return r.campusId === userProfile.campusId;
      }
      return r.unitId === userProfile?.unitId && r.campusId === userProfile?.campusId;
    }).length;
  }, [riskNotifications, userProfile, isAdmin, isSupervisor]);

  const accreditationNotificationsCount = useMemo(() => {
    if (!complianceNotifications || !userProfile) return 0;
    let count = 0;
    complianceNotifications.forEach((c) => {
      c.accreditationRecords?.forEach((m) => {
        m.recommendations?.forEach((reco) => {
          if (reco.status === 'Closed') return;

          let isRelevant = false;
          if (isAdmin) {
            isRelevant = true;
          } else if (isSupervisor) {
            isRelevant =
              reco.assignedUnitIds?.some((uid) => {
                const unit = allUnits?.find((u) => u.id === uid);
                return unit?.campusIds?.includes(userProfile.campusId);
              }) || false;
          } else {
            isRelevant = reco.assignedUnitIds?.includes(userProfile.unitId) || false;
          }

          if (isRelevant) count++;
        });
      });
    });
    return count;
  }, [complianceNotifications, userProfile, allUnits, isAdmin, isSupervisor]);

  const decisionNotificationsCount = useMemo(() => {
    if (!decisionNotifications || !userProfile) return 0;
    const myUnit = allUnits?.find((u) => u.id === userProfile.unitId);
    const myUnitNameLower = (myUnit?.name || userProfile.unitName || '').trim().toLowerCase();
    const myUnitCategory = myUnit?.category || 'Administrative';

    return decisionNotifications.filter((o) => {
      if (o.status === 'Closed') return false;
      if (isAdmin) return true;
      if (isSupervisor) {
        return (
          o.assignments?.some((a: any) => {
            if (!a.campusId || a.campusId === 'university-wide' || a.campusId === userProfile.campusId) return true;
            const unit = allUnits?.find((u) => u.id === a.unitId);
            return unit?.campusIds?.includes(userProfile.campusId);
          }) || false
        );
      }
      const hasAssignment = o.assignments?.some((a: any) => {
        if (a.unitId === userProfile.unitId) return true;
        const aUnitName = (allUnits?.find((u) => u.id === a.unitId)?.name || a.unitId || '').trim().toLowerCase();
        if (myUnitNameLower && aUnitName === myUnitNameLower) return true;

        const isMyCampus =
          !a.campusId ||
          a.campusId === 'university-wide' ||
          !userProfile.campusId ||
          a.campusId === userProfile.campusId;
        if (!isMyCampus) return false;

        if (a.unitId === 'all-units') return true;
        if (a.unitId === 'all-academic-units' && myUnitCategory === 'Academic') return true;
        if (a.unitId === 'all-admin-units' && (myUnitCategory === 'Administrative' || myUnitCategory === 'Support'))
          return true;
        if (a.unitId === 'all-redi-units' && myUnitCategory === 'Research') return true;
        return false;
      });
      if (hasAssignment) return true;
      if (userProfile.unitId && o.concernedUnitIds?.includes(userProfile.unitId)) return true;
      const initiatorLower = (o.initiator || '').trim().toLowerCase();
      if (
        myUnitNameLower &&
        myUnitNameLower.length >= 3 &&
        initiatorLower &&
        (initiatorLower.includes(myUnitNameLower) ||
          (initiatorLower.length >= 4 && myUnitNameLower.includes(initiatorLower)))
      ) {
        return true;
      }
      return false;
    }).length;
  }, [decisionNotifications, userProfile, allUnits, isAdmin, isSupervisor]);

  const commNotificationsCount = useMemo(() => {
    if (!commsNotifications || !userProfile) return 0;
    const currentYear = new Date().getFullYear();
    const roleLower = userRole?.toLowerCase() || '';
    const isOdimo = isAdmin || roleLower.includes('odimo') || roleLower.includes('coordinator');

    return commsNotifications.filter((c) => {
      if (c.senderUnitId === userProfile.unitId) return false;
      const date = c.createdAt?.toDate ? c.createdAt.toDate() : c.createdAt ? new Date(c.createdAt) : null;
      if (date && date.getFullYear() !== currentYear) return false;

      let isRecipient = false;
      if (c.recipientType === 'all') {
        isRecipient = true;
      } else if (c.recipientType === 'campus' && c.recipientIds?.includes(userProfile.campusId)) {
        isRecipient = true;
      } else if (c.recipientType === 'unit' && c.recipientIds?.includes(userProfile.unitId)) {
        isRecipient = true;
      } else if (c.recipientType === 'individual' && c.recipientIds?.includes(userProfile.id)) {
        isRecipient = true;
      }

      if (!isRecipient) return false;

      // If not ODIMO, only count/notify if the communication has been received/stamped by the unit's ODIMO
      const isReceivedByUnit = !!c.recipientRefNums?.[userProfile.unitId];
      if (!isOdimo && !isReceivedByUnit) return false;

      const hasRead =
        c.readBy?.includes(userProfile.id) || (userProfile.unitId && c.readBy?.includes(userProfile.unitId));
      return !hasRead;
    }).length;
  }, [commsNotifications, userProfile, userRole, isAdmin]);

  const formRequestNotificationsCount = useMemo(() => {
    if (!formRequestNotifications || !userProfile) return 0;
    return formRequestNotifications.filter((r) => {
      if (isAdmin) {
        return r.status === 'Submitted' || r.status === 'QA Review';
      }
      return r.status === 'Returned for Correction';
    }).length;
  }, [formRequestNotifications, userProfile, isAdmin]);

  const revisionRequestsNotificationsCount = useMemo(() => {
    if (!revisionRequestsNotifications || !userProfile) return 0;
    return revisionRequestsNotifications.filter((r) => {
      if (isAdmin) {
        return r.status === 'Submitted';
      }
      return r.status === 'Returned for Revision';
    }).length;
  }, [revisionRequestsNotifications, userProfile, isAdmin]);

  const totalNotificationsCount = useMemo(() => {
    return (
      subNotificationsCount +
      carNotificationsCount +
      riskNotificationsCount +
      accreditationNotificationsCount +
      decisionNotificationsCount +
      commNotificationsCount +
      formRequestNotificationsCount +
      revisionRequestsNotificationsCount +
      pendingUserApprovalsCount
    );
  }, [
    subNotificationsCount,
    carNotificationsCount,
    riskNotificationsCount,
    accreditationNotificationsCount,
    decisionNotificationsCount,
    commNotificationsCount,
    formRequestNotificationsCount,
    revisionRequestsNotificationsCount,
    pendingUserApprovalsCount,
  ]);

  const notificationsList = useMemo(() => {
    const list: any[] = [];
    const MAX_ITEMS = 30;

    if (isAdmin && pendingUserApprovals) {
      pendingUserApprovals.forEach((pendingUser) => {
        list.push({
          id: `user-approval-${pendingUser.id}`,
          module: 'users',
          label: `Registration — ${`${pendingUser.firstName || ''} ${pendingUser.lastName || ''}`.trim() || pendingUser.email}`,
          description: 'New user registration awaiting approval',
          link: '/settings?tab=users',
        });
      });
    }

    // 1. Submissions — individual items
    if (subNotifications && userProfile) {
      subNotifications.forEach((sub) => {
        if (
          !isAdmin &&
          ((isSupervisor && sub.statusId !== 'submitted') || (!isSupervisor && sub.statusId !== 'rejected'))
        )
          return;
        list.push({
          id: `sub-${sub.id}`,
          module: 'submissions',
          label: sub.controlNumber || `${sub.reportType || 'Submission'} — ${sub.unitName || ''}`,
          description: isAdmin || isSupervisor ? 'Pending approval' : 'Rejected — resubmit required',
          link: isAdmin || isSupervisor ? '/approvals' : '/submissions',
        });
      });
    }

    // 2. CARs — individual items
    if (carNotifications) {
      carNotifications.forEach((car) => {
        if (car.status === 'Closed') return;
        const info = getNextCarActionInfo(car);

        if (isAdmin || isSupervisor || isAuditor) {
          let description = '';
          if (car.needsVerification) {
            description = 'Unit update submitted — awaiting verification';
          } else if (info.urgency === 'overdue') {
            description = `🚨 Overdue: ${info.actionLabel} (${info.badgeText})`;
          } else if (info.urgency === 'today' || info.urgency === 'due_soon') {
            description = `⏳ Upcoming: ${info.actionLabel} (${info.badgeText})`;
          } else {
            return;
          }

          list.push({
            id: `car-${car.id}`,
            module: 'car',
            label: `${car.carNumber} — ${car.natureOfFinding}`,
            description,
            link: `/qa-reports?tab=car&id=${car.id}`,
          });
        } else {
          if (car.status !== 'Open' && car.status !== 'Awaiting Response/Update') return;
          list.push({
            id: `car-${car.id}`,
            module: 'car',
            label: `${car.carNumber} — ${car.natureOfFinding}`,
            description: info.isOverdue ? `Overdue: ${info.actionLabel}` : `${car.status} (${info.badgeText})`,
            link: `/qa-reports?tab=car&id=${car.id}`,
          });
        }
      });
    }

    // 3. Risks — individual items
    if (riskNotifications && userProfile) {
      riskNotifications.forEach((r) => {
        if (r.status === 'Closed') return;
        if (isSupervisor && r.campusId !== userProfile.campusId) return;
        if (!isAdmin && !isSupervisor && (r.unitId !== userProfile.unitId || r.campusId !== userProfile.campusId))
          return;
        list.push({
          id: `risk-${r.id}`,
          module: 'risk',
          label: r.objective || r.description?.substring(0, 80) || 'Risk item',
          description: `${r.status} — ${r.type || 'Risk'}`,
          link: '/risk-register',
        });
      });
    }

    // 4. Accreditation recommendations — individual items
    if (complianceNotifications && userProfile) {
      complianceNotifications.forEach((c) => {
        c.accreditationRecords?.forEach((m) => {
          m.recommendations?.forEach((reco) => {
            if (reco.status === 'Closed') return;
            let isRelevant = false;
            if (isAdmin) isRelevant = true;
            else if (isSupervisor) {
              isRelevant =
                reco.assignedUnitIds?.some((uid) => {
                  const unit = allUnits?.find((u) => u.id === uid);
                  return unit?.campusIds?.includes(userProfile.campusId);
                }) || false;
            } else {
              isRelevant = reco.assignedUnitIds?.includes(userProfile.unitId) || false;
            }
            if (!isRelevant) return;
            list.push({
              id: `accred-${c.id}-${m.id}-${reco.id}`,
              module: 'accreditation',
              label: reco.text?.substring(0, 80) || 'Accreditation gap',
              description: `${reco.type === 'Mandatory' ? 'Mandatory — ' : ''}${reco.status}`,
              link: isAdmin || isSupervisor ? '/dashboard#overview' : '/academic-programs',
            });
          });
        });
      });
    }

    // 5. MR Decisions — individual items
    if (decisionNotifications && userProfile) {
      decisionNotifications.forEach((d) => {
        if (d.status === 'Closed') return;
        let isRelevant = false;
        if (isAdmin) isRelevant = true;
        else if (isSupervisor) {
          isRelevant =
            d.assignments?.some((a: any) => {
              const unit = allUnits?.find((u) => u.id === a.unitId);
              return unit?.campusIds?.includes(userProfile.campusId);
            }) || false;
        } else {
          isRelevant = d.assignments?.some((a: any) => a.unitId === userProfile.unitId) || false;
        }
        if (!isRelevant) return;
        list.push({
          id: `decision-${d.id}`,
          module: 'decisions',
          label: d.description?.substring(0, 80) || 'MR decision',
          description: d.status,
          link: '/qa-reports?tab=decisions',
        });
      });
    }

    // 6. Communications — individual items
    if (commsNotifications && userProfile) {
      const roleLower = userRole?.toLowerCase() || '';
      const isOdimo = isAdmin || roleLower.includes('odimo') || roleLower.includes('coordinator');
      const currentYear = new Date().getFullYear();
      commsNotifications.forEach((c) => {
        if (c.senderUnitId === userProfile.unitId) return;
        const date = c.createdAt?.toDate ? c.createdAt.toDate() : c.createdAt ? new Date(c.createdAt) : null;
        if (date && date.getFullYear() !== currentYear) return;
        let isRecipient = false;
        if (c.recipientType === 'all') isRecipient = true;
        else if (c.recipientType === 'campus' && c.recipientIds?.includes(userProfile.campusId)) isRecipient = true;
        else if (c.recipientType === 'unit' && c.recipientIds?.includes(userProfile.unitId)) isRecipient = true;
        else if (c.recipientType === 'individual' && c.recipientIds?.includes(userProfile.id)) isRecipient = true;
        if (!isRecipient) return;
        const isReceivedByUnit = !!c.recipientRefNums?.[userProfile.unitId];
        if (!isOdimo && !isReceivedByUnit) return;
        const hasRead =
          c.readBy?.includes(userProfile.id) || (userProfile.unitId && c.readBy?.includes(userProfile.unitId));
        if (hasRead) return;
        list.push({
          id: `comm-${c.id}`,
          module: 'communications',
          label: c.subject || c.kind || 'Communication',
          description: 'Unread',
          link: '/communications',
        });
      });
    }
    // 7. Form Requests — individual items
    if (formRequestNotifications && userProfile) {
      formRequestNotifications.forEach((r) => {
        if (isAdmin) {
          if (r.status !== 'Submitted' && r.status !== 'QA Review') return;
          list.push({
            id: `form-req-${r.id}`,
            module: 'unit-forms',
            label: `Form App — ${r.unitName || 'Unit'}`,
            description: r.isDraft ? `Draft: ${r.status}` : `Pending: ${r.status}`,
            link: '/unit-forms?tab=roster',
          });
        } else {
          if (r.status !== 'Returned for Correction') return;
          list.push({
            id: `form-req-${r.id}`,
            module: 'unit-forms',
            label: `Form App Returned`,
            description: `Correction required for ${r.requestedForms?.length || 0} forms`,
            link: '/unit-forms?tab=roster',
          });
        }
      });
    }

    // 8. Procedure Revision Requests — individual items
    if (revisionRequestsNotifications && userProfile) {
      revisionRequestsNotifications.forEach((r) => {
        if (isAdmin) {
          if (r.status !== 'Submitted') return;
          list.push({
            id: `rev-req-${r.id}`,
            module: 'manuals',
            label: `Manual Rev — ${r.unitName || 'Unit'}`,
            description: `Pending: ${r.status}`,
            link: '/manuals',
          });
        } else {
          if (r.status !== 'Returned for Revision') return;
          list.push({
            id: `rev-req-${r.id}`,
            module: 'manuals',
            label: `Manual Rev Returned`,
            description: `Returned for revision — review feedback`,
            link: '/manuals',
          });
        }
      });
    }

    return list.slice(0, MAX_ITEMS);
  }, [
    subNotifications,
    carNotifications,
    riskNotifications,
    complianceNotifications,
    decisionNotifications,
    commsNotifications,
    formRequestNotifications,
    revisionRequestsNotifications,
    pendingUserApprovals,
    userProfile,
    userRole,
    isAdmin,
    isSupervisor,
    isAuditor,
    allUnits,
  ]);

  const handleAcknowledgeDigest = useCallback(() => {
    if (notificationsList && notificationsList.length > 0) {
      saveAcknowledgedDigestIds(notificationsList.map((n) => n.id));
    }
    setIsNotificationDigestOpen(false);
  }, [notificationsList]);

  // Listen for manual open requests from notification center or anywhere
  useEffect(() => {
    const handleOpenDigestEvent = () => {
      setIsNotificationDigestOpen(true);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('rsu-open-notification-digest', handleOpenDigestEvent);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('rsu-open-notification-digest', handleOpenDigestEvent);
      }
    };
  }, []);

  // Automatic trigger on dashboard entry to guide the user on what is new, pending deadlines, and notifications
  useEffect(() => {
    if (!isUserLoading && userProfile && userProfile.verified && !isEvalPending && !hasTriggeredDigestRef.current) {
      const pendingLoginDigest = sessionStorage.getItem('rsu_eoms_pending_login_digest') === 'true';
      const sessionSeen = sessionStorage.getItem('rsu_eoms_digest_seen_session') === 'true';
      const ackIds = getAcknowledgedDigestIds();
      const hasUnacknowledged = notificationsList.length > 0 && notificationsList.some((n) => !ackIds.includes(n.id));
      const hasUnreadVersionUpdate = userProfile.lastSeenVersion !== CURRENT_SYSTEM_VERSION;

      if (pendingLoginDigest || !sessionSeen || hasUnacknowledged || hasUnreadVersionUpdate) {
        hasTriggeredDigestRef.current = true;
        const timer = setTimeout(() => {
          setIsNotificationDigestOpen(true);
          sessionStorage.setItem('rsu_eoms_digest_seen_session', 'true');
          sessionStorage.removeItem('rsu_eoms_pending_login_digest');
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
  }, [isUserLoading, userProfile, isEvalPending, notificationsList]);

  // Show fullscreen EOMS digital submission guide once all post-login popups finish
  useEffect(() => {
    if (
      isUserLoading ||
      !userProfile ||
      !userProfile.verified ||
      isEvalPending ||
      isVoicePromptOpen ||
      isNotificationDigestOpen ||
      modalState.isOpen ||
      hasTriggeredSubmissionGuideRef.current
    ) {
      return;
    }

    if (typeof window === 'undefined') return;

    const voiceAnswered = sessionStorage.getItem('rsu_eoms_voice_prompt_answered_session') === 'true';
    const digestSeen = sessionStorage.getItem('rsu_eoms_digest_seen_session') === 'true';
    const guideSeen = sessionStorage.getItem('rsu_eoms_submission_guide_prompt_seen_session') === 'true';

    if (!voiceAnswered || !digestSeen || guideSeen) {
      return;
    }

    hasTriggeredSubmissionGuideRef.current = true;
    const timer = setTimeout(() => {
      sessionStorage.setItem('rsu_eoms_submission_guide_prompt_seen_session', 'true');
      setIsSubmissionGuideOpen(true);
    }, 350);

    return () => clearTimeout(timer);
  }, [isUserLoading, userProfile, isEvalPending, isVoicePromptOpen, isNotificationDigestOpen, modalState.isOpen]);

  const handleCloseSubmissionGuide = () => {
    setIsSubmissionGuideOpen(false);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('rsu_eoms_submission_guide_prompt_seen_session', 'true');
    }
  };

  const notificationCount = subNotificationsCount;

  const displayName = userProfile ? `${userProfile.firstName} ${userProfile.lastName}` : user?.displayName;
  const displayAvatar = userProfile?.avatar || user?.photoURL;
  const fallbackAvatar = displayName
    ? displayName
        .split(' ')
        .map((n) => n[0])
        .join('')
    : '?';
  const displayRole = isAdmin ? 'Admin' : userRole;

  useEffect(() => {
    if (isUserLoading) return;
    if (pathname === '/complete-registration' || pathname === '/awaiting-verification') return;
    if (!user || user.isAnonymous || !isAllowedPortalEmail(user.email)) {
      if (user && !user.isAnonymous && !isAllowedPortalEmail(user.email)) {
        if (typeof window !== 'undefined') {
          try {
            sessionStorage.setItem(NON_RSU_SIGNOUT_STORAGE_KEY, 'true');
          } catch {
            // Ignore sessionStorage errors
          }
        }
        auth?.signOut().catch(() => {});
        router.push(`/login?reason=${RSU_EMAIL_REQUIRED_QUERY_PARAM}`);
        return;
      }
      router.push('/login');
      return;
    }

    const hasBaseAdmin =
      isAdmin ||
      Boolean(userProfile?.role?.toLowerCase().includes('admin')) ||
      Boolean(assignments?.some((a) => a.role?.toLowerCase().includes('admin')));
    if (hasBaseAdmin) return;

    if (userProfile) {
      const roleLower = userRole?.toLowerCase() || '';
      const isUnitOptionalUser =
        roleLower === 'campus director' ||
        roleLower === 'campus odimo' ||
        roleLower === 'auditor' ||
        roleLower.includes('vice president');
      const hasBasicProfile =
        Boolean(userProfile.firstName?.trim()) &&
        Boolean(userProfile.lastName?.trim()) &&
        Boolean(userProfile.campusId) &&
        Boolean(userProfile.roleId) &&
        Boolean(userProfile.sex);
      const isProfileIncomplete = isUnitOptionalUser ? !hasBasicProfile : !hasBasicProfile || !userProfile.unitId;
      if (isProfileIncomplete) {
        router.push('/complete-registration');
        return;
      }
      if (!userProfile.verified) {
        router.push('/awaiting-verification');
        return;
      }
    } else {
      router.push('/complete-registration');
    }
  }, [user, userProfile, isUserLoading, isAdmin, userRole, assignments, pathname, auth, router]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const scale = userProfile?.accessibility?.fontSize || 1.0;
      document.documentElement.style.fontSize = `${scale * 100}%`;
    }
  }, [userProfile?.accessibility?.fontSize]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const a11y = userProfile?.accessibility;
    root.classList.toggle('accessibility-high-contrast', Boolean(a11y?.highContrast));
    root.classList.toggle('accessibility-dyslexic-font', Boolean(a11y?.dyslexicFont));
    root.classList.toggle('accessibility-reduced-motion', Boolean(a11y?.reducedMotion));

    return () => {
      root.classList.remove(
        'accessibility-high-contrast',
        'accessibility-dyslexic-font',
        'accessibility-reduced-motion',
      );
    };
  }, [
    userProfile?.accessibility?.highContrast,
    userProfile?.accessibility?.dyslexicFont,
    userProfile?.accessibility?.reducedMotion,
  ]);

  const accessibilityClasses = useMemo(() => {
    if (!userProfile?.accessibility) return '';
    const { highContrast, dyslexicFont, reducedMotion, themeColor } = userProfile.accessibility;
    return cn(
      highContrast && 'accessibility-high-contrast',
      dyslexicFont && 'accessibility-dyslexic-font',
      reducedMotion && 'accessibility-reduced-motion',
      themeColor && themeColor !== 'default' && `theme-${themeColor}`,
    );
  }, [userProfile?.accessibility]);

  const isAuthorized = useMemo(() => {
    const hasBaseAdmin =
      isAdmin ||
      Boolean(userProfile?.role?.toLowerCase().includes('admin')) ||
      Boolean(assignments?.some((a) => a.role?.toLowerCase().includes('admin')));
    if (hasBaseAdmin) return true;
    if (!user || !userProfile) return false;
    const roleLower = userRole?.toLowerCase() || '';
    const isUnitOptionalUser =
      roleLower === 'campus director' ||
      roleLower === 'campus odimo' ||
      roleLower === 'auditor' ||
      roleLower.includes('vice president');
    const isProfileIncomplete = isUnitOptionalUser
      ? !userProfile.campusId || !userProfile.roleId || !userProfile.sex
      : !userProfile.campusId || !userProfile.roleId || !userProfile.unitId || !userProfile.sex;
    return Boolean(userProfile.verified) && !isProfileIncomplete;
  }, [isAdmin, user, userProfile, userRole]);

  if (isUserLoading || !isAuthorized) return <FullScreenLoader />;

  const isAuditorOfflineLockActive = !isOnline && isAuditor && !localStorage.getItem('rsu_last_mirror_time');

  if (isAuditorOfflineLockActive) {
    return (
      <div className="flex h-dvh w-full items-center justify-center p-8 bg-slate-100 dark:bg-slate-700">
        <Card className="max-w-md w-full border-destructive/20 shadow-2xl">
          <CardHeader className="bg-destructive/5 text-center pb-8 border-b">
            <div className="mx-auto h-20 w-20 rounded-full bg-destructive flex items-center justify-center text-white mb-6 animate-pulse">
              <WifiOff className="h-10 w-10" />
            </div>
            <CardTitle className="text-2xl font-black uppercase text-destructive">Offline Access Restricted</CardTitle>
            <CardDescription className="text-slate-600 dark:text-slate-400 font-bold mt-2">
              No local institutional mirror detected on this device.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-8 space-y-6">
            <div className="flex gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 italic text-sm text-slate-500">
              <Info className="h-5 w-5 shrink-0 mt-0.5" />
              <p>
                To conduct audits without an internet connection, you must first connect to the university network and
                perform a <strong>Deep Mirroring</strong> handshake in the Auditor Workspace.
              </p>
            </div>
          </CardContent>
          <CardFooter className="bg-slate-50 dark:bg-slate-800/50 border-t py-6">
            <Button
              onClick={() => window.location.reload()}
              className="w-full h-12 font-black uppercase tracking-widest gap-2"
            >
              <RotateCw className="h-4 w-4" /> Try Reconnecting
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <AppMotionProvider forceReducedMotion={Boolean(userProfile?.accessibility?.reducedMotion)}>
      <WebLlmProvider>
        <ActivityLogProvider>
          <YearProvider>
            <div className={cn('flex min-h-screen w-full', accessibilityClasses)}>
              <SidebarProvider>
                <Sidebar variant="sidebar" collapsible="icon">
                  <SidebarHeader className="p-4">
                    <div className="relative flex flex-col items-center justify-center text-center p-4 rounded-xl bg-sidebar-accent/70 border border-sidebar-border shadow-sm group-data-[collapsible=icon]:p-2 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:border-none transition-all overflow-hidden">
                      <div className="w-full pb-2.5 mb-3 border-b border-sidebar-border/80 text-center group-data-[collapsible=icon]:hidden relative z-10">
                        <p className="font-display text-xs font-semibold tracking-wide text-sidebar-foreground">
                          RSU-UAQA Portal
                        </p>
                      </div>
                      <div className="relative z-10">
                        {displayAvatar ? (
                          <Avatar className="h-16 w-16 transition-all group-data-[collapsible=icon]:h-10 group-data-[collapsible=icon]:w-10 border-2 border-sidebar-border shadow-sm">
                            <AvatarImage src={displayAvatar} alt={displayName || 'User'} />
                            <AvatarFallback>{fallbackAvatar}</AvatarFallback>
                          </Avatar>
                        ) : (
                          <Logo className="h-12 w-12 transition-all group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8" />
                        )}
                      </div>
                      <div className="mt-3 text-center group-data-[collapsible=icon]:hidden relative z-10">
                        <p className="font-bold text-sm leading-tight text-sidebar-foreground">{displayName}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/70 mt-1">
                          {displayRole}
                        </p>
                        <div className="mt-2 space-y-1">
                          {userProfile?.unitId && (
                            <div className="flex items-center justify-center gap-1.5 text-[10px] text-sidebar-foreground/80 font-semibold uppercase tracking-tight">
                              <Building2 className="h-3 w-3 text-sidebar-foreground/60 shrink-0" />
                              <span className="truncate max-w-[150px]">
                                {allUnits?.find((u) => u.id === userProfile.unitId)?.name || 'Loading Unit...'}
                              </span>
                            </div>
                          )}
                          {userProfile?.campusId && (
                            <div className="flex items-center justify-center gap-1.5 text-[9px] text-sidebar-foreground/70 font-medium">
                              <School className="h-3 w-3 shrink-0 opacity-60" />
                              <span className="truncate max-w-[150px]">
                                {allCampuses?.find((c) => c.id === userProfile.campusId)?.name || 'Loading Site...'}
                              </span>
                            </div>
                          )}
                        </div>
                        <SidebarEomsPoints
                          eomsSubmissions={eomsSubmissions}
                          cycles={cycles}
                          userProfile={userProfile}
                          allUnits={allUnits}
                        />
                      </div>
                    </div>
                  </SidebarHeader>
                  <SidebarContent className="p-4 pt-2">
                    <SidebarNav
                      notificationCount={notificationCount}
                      commNotificationCount={commNotificationsCount}
                      formRequestNotificationsCount={formRequestNotificationsCount}
                      manualsNotificationCount={revisionRequestsNotificationsCount}
                      qaReportsNotificationCount={qaReportsNotificationCount}
                      pendingUserApprovalsCount={pendingUserApprovalsCount}
                    />
                  </SidebarContent>
                </Sidebar>
                <SidebarInset className="overflow-hidden h-dvh max-h-dvh flex flex-col">
                  <VoiceProvider suppressPrompt={isEvalPending} onPromptOpenChange={setIsVoicePromptOpen}>
                    <Header
                      notificationCount={notificationCount}
                      totalNotificationsCount={totalNotificationsCount}
                      notificationsList={notificationsList}
                      isGuidanceVisible={isGuidanceVisible}
                      onToggleGuidance={handleToggleGuidance}
                      availableYears={availableYears}
                    />
                    <main className="dashboard-4d-stage flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
                      <div className="relative flex-1 min-w-0 h-full">
                        <div
                          id="dashboard-main-scroll-region"
                          ref={mainScrollRef}
                          className="dashboard-scroll-pane h-full w-full overflow-y-auto overflow-x-auto"
                        >
                          <div
                            aria-hidden="true"
                            className="dashboard-scroll-progress sticky top-0 z-30 h-[3px] w-full pointer-events-none no-print"
                          />
                          <div ref={mainContentRef} className="p-4 lg:p-8 min-h-full">
                            {children}
                          </div>
                        </div>
                        <WorkspaceScrollRail
                          scrollContainerRef={mainScrollRef}
                          contentRef={mainContentRef}
                          controlsId="dashboard-main-scroll-region"
                        />
                      </div>

                      {hasHydrated && isGuidanceVisible && (
                        <Suspense fallback={<div className="w-80 shrink-0" />}>
                          <PageGuidance className="hidden lg:block h-full lg:py-8 lg:pr-8 lg:pl-2" />
                        </Suspense>
                      )}
                    </main>
                    <Chatbot />
                    <GuidedTour />
                  </VoiceProvider>
                </SidebarInset>
              </SidebarProvider>
            </div>

            {!isEvalPending && !isSubmissionGuideOpen && <InstallPwaDialog />}
            <EomsSubmissionGuideDialog
              isOpen={isSubmissionGuideOpen}
              onClose={handleCloseSubmissionGuide}
              cycles={cycles}
              unitName={allUnits?.find((u) => u.id === userProfile?.unitId)?.name}
              onNavigate={(href) => router.push(href)}
            />
            <NotificationDigestDialog
              isOpen={isNotificationDigestOpen}
              onOpenChange={setIsNotificationDigestOpen}
              notifications={notificationsList}
              userProfile={userProfile}
              userRole={displayRole}
              unitName={allUnits?.find((u) => u.id === userProfile?.unitId)?.name}
              campusName={allCampuses?.find((c) => c.id === userProfile?.campusId)?.name}
              cycles={cycles}
              eomsSubmissions={eomsSubmissions}
              currentSystemVersion={CURRENT_SYSTEM_VERSION}
              hasUnreadUpdates={userProfile?.lastSeenVersion !== CURRENT_SYSTEM_VERSION}
              onAcknowledgeUpdates={handleAcknowledgeUpdates}
              onAcknowledge={handleAcknowledgeDigest}
              onMarkAllAsRead={() => markAllAsRead(notificationsList.map((n) => n.id))}
            />
            <ModalAlertDialog
              isOpen={modalState.isOpen}
              title={modalState.title}
              description={modalState.description}
              confirmLabel={modalState.confirmLabel}
              cancelLabel={modalState.cancelLabel}
              variant={modalState.variant}
              actionUrl={modalState.actionUrl}
              category={modalState.category}
              onConfirm={modalState.onConfirm}
              onCancel={modalState.onCancel}
              onClose={closeModalAlert}
            />
            {showEvalGate && (
              <SoftwareEvaluationGate
                required={!isAdmin && accountAgeDays > 30}
                onDismiss={() => setIsEvalSkipped(true)}
              />
            )}
          </YearProvider>
        </ActivityLogProvider>
      </WebLlmProvider>
    </AppMotionProvider>
  );
}
