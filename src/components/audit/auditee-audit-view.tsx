'use client';

import { useEffect, useMemo, useState } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, getDocs, query, where } from '@/firebase/firestore-wrapper';
import type { AuditFinding, AuditSchedule, CorrectiveActionPlan } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';
import { FindingsList } from './findings-list';

const FIRESTORE_IN_LIMIT = 30;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function AuditeeAuditView() {
  const { userProfile, isUserLoading } = useUser();
  const firestore = useFirestore();

  const schedulesQuery = useMemoFirebase(() => {
    if (!firestore || !userProfile?.unitId) return null;
    return query(collection(firestore, 'auditSchedules'), where('targetId', '==', userProfile.unitId));
  }, [firestore, userProfile?.unitId]);

  const { data: schedules, isLoading: isLoadingSchedules } = useCollection<AuditSchedule>(schedulesQuery);

  const scheduleIds = useMemo(
    () => Array.from(new Set((schedules || []).map((s) => s.id).filter(Boolean))),
    [schedules],
  );
  const scheduleIdsKey = scheduleIds.join(',');

  const [findings, setFindings] = useState<AuditFinding[]>([]);
  const [isLoadingFindings, setIsLoadingFindings] = useState(false);

  useEffect(() => {
    if (!firestore || scheduleIds.length === 0) {
      setFindings([]);
      setIsLoadingFindings(false);
      return;
    }

    let cancelled = false;
    setIsLoadingFindings(true);

    const batches = chunkArray(scheduleIds, FIRESTORE_IN_LIMIT);
    Promise.all(
      batches.map((batch) =>
        getDocs(query(collection(firestore, 'auditFindings'), where('auditScheduleId', 'in', batch))),
      ),
    )
      .then((snapshots) => {
        if (cancelled) return;
        const map = new Map<string, AuditFinding>();
        snapshots.forEach((snap) => {
          snap.docs.forEach((docSnap) => {
            map.set(docSnap.id, { id: docSnap.id, ...docSnap.data() } as AuditFinding);
          });
        });
        setFindings(Array.from(map.values()));
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Failed to fetch audit findings:', error);
        setFindings([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingFindings(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firestore, scheduleIdsKey]);

  const findingIds = useMemo(() => Array.from(new Set(findings.map((f) => f.id).filter(Boolean))), [findings]);
  const findingIdsKey = findingIds.join(',');

  const [caps, setCaps] = useState<CorrectiveActionPlan[]>([]);
  const [isLoadingCaps, setIsLoadingCaps] = useState(false);

  useEffect(() => {
    if (!firestore || findingIds.length === 0) {
      setCaps([]);
      setIsLoadingCaps(false);
      return;
    }

    let cancelled = false;
    setIsLoadingCaps(true);

    const batches = chunkArray(findingIds, FIRESTORE_IN_LIMIT);
    Promise.all(
      batches.map((batch) =>
        getDocs(query(collection(firestore, 'correctiveActionPlans'), where('findingId', 'in', batch))),
      ),
    )
      .then((snapshots) => {
        if (cancelled) return;
        const map = new Map<string, CorrectiveActionPlan>();
        snapshots.forEach((snap) => {
          snap.docs.forEach((docSnap) => {
            map.set(docSnap.id, { id: docSnap.id, ...docSnap.data() } as CorrectiveActionPlan);
          });
        });
        setCaps(Array.from(map.values()));
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Failed to fetch corrective action plans:', error);
        setCaps([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCaps(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firestore, findingIdsKey]);

  const isLoading =
    isUserLoading || isLoadingSchedules || (scheduleIds.length > 0 && (isLoadingFindings || isLoadingCaps));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Audit Findings</h2>
        <p className="text-muted-foreground">A record of all findings from internal quality audits for your unit.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Your Unit's Audit Results</CardTitle>
          <CardDescription>
            Review findings and submit corrective action plans for any non-conformances.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center h-48">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : schedules && schedules.length > 0 ? (
            <FindingsList
              findings={findings || []}
              schedules={schedules}
              correctiveActionPlans={caps || []}
              isAuditor={false}
            />
          ) : (
            <div className="text-center text-muted-foreground py-10">
              No audit schedules have been assigned to your unit yet.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
