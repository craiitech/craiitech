'use client';

import { useState, useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from '@/firebase/firestore-wrapper';
import type { ActivityLog } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, Search } from 'lucide-react';
import { format } from 'date-fns';

export default function AuditLogPage() {
  const { user, isAdmin, isUserLoading } = useUser();
  const firestore = useFirestore();
  const [searchTerm, setSearchTerm] = useState('');

  // This query is now strictly conditional. It will only be constructed when firestore is ready
  // AND the user is a confirmed admin. Otherwise, it's null.
  const logsQuery = useMemoFirebase(
    () =>
      firestore && user && isAdmin ? query(collection(firestore, 'activityLogs'), orderBy('timestamp', 'desc')) : null,
    [firestore, user, isAdmin],
  );

  // useCollection will receive null for non-admins or during initial load, preventing it from running.
  const { data: logs, isLoading: isLoadingLogs } = useCollection<ActivityLog>(logsQuery);

  const filteredLogs = useMemo(() => {
    if (!logs) return [];
    const lowercasedFilter = searchTerm.toLowerCase();
    return logs.filter((log) => {
      return (
        log.userName?.toLowerCase().includes(lowercasedFilter) ||
        log.userRole?.toLowerCase().includes(lowercasedFilter) ||
        log.action?.toLowerCase().includes(lowercasedFilter) ||
        (log.details && JSON.stringify(log.details).toLowerCase().includes(lowercasedFilter))
      );
    });
  }, [logs, searchTerm]);

  // If the main user object is still loading, show a loader. This is the first gate.
  if (isUserLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  // After loading is complete, if the user is NOT an admin, deny access. This is the second gate.
  if (!isAdmin) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Access Denied</h2>
          <p className="text-muted-foreground">You do not have permission to view this page.</p>
        </div>
      </div>
    );
  }

  // If we reach here, the user is an admin. Now we can check if the logs are loading.
  if (isLoadingLogs) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  // Final render for the admin with the loaded logs.
  return (
    <div className="font-data space-y-4">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Audit Log</h2>
        <p className="text-muted-foreground">A record of all user activities within the system.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Activity Stream</CardTitle>
          <CardDescription>Search and review logs to monitor user actions for security and compliance.</CardDescription>
          <div className="relative pt-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search logs by user, action, or details..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 w-full md:w-1/3"
            />
            <Button
              onClick={() => window.print()}
              className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shadow-sm"
              title="Print Audit Log Report"
            >
              Print
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLogs.length > 0 ? (
                filteredLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-mono text-xs tabular-nums">
                      {log.timestamp ? format(log.timestamp.toDate(), 'PPpp') : 'No date'}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{log.userName}</div>
                      <div className="text-xs text-muted-foreground">{log.userRole}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{log.action}</TableCell>
                    <TableCell>
                      <pre className="text-xs bg-muted p-2 rounded-md overflow-x-auto">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    No log entries found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
