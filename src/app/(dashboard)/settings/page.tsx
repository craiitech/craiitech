'use client';

import { useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UserManagement } from '@/components/admin/user-management';
import { CampusManagement } from '@/components/admin/campus-management';
import { getUserVpContext } from '@/lib/utils';
import { RoleManagement } from '@/components/admin/role-management';
import { CampusSettingsManagement } from '@/components/admin/campus-settings-management';
import { useUser } from '@/firebase';
import { Skeleton } from '@/components/ui/skeleton';
import { AdminUnitManagement } from '@/components/admin/admin-unit-management';
import { DirectorUnitManagement } from '@/components/admin/director-unit-management';
import { AnnouncementManagement } from '@/components/admin/announcement-management';
import { Separator } from '@/components/ui/separator';
import { CycleManagement } from '@/components/admin/cycle-management';
import { ErrorReportManagement } from '@/components/admin/error-report-management';
import { ProcedureManualManagement } from '@/components/admin/procedure-manual-management';
import { EomsPolicyManualManagement } from '@/components/admin/eoms-policy-manual-management';
import { UnitGroupingExplorer } from '@/components/admin/unit-grouping-explorer';
import { PbbSettingsManagement } from '@/components/admin/pbb-settings-management';
import { CommunicationSettingsManagement } from '@/components/admin/communication-settings-management';
import { NotificationSettingsManagement } from '@/components/notifications/notification-settings';
import { FiamoSettingsManagement } from '@/components/fiamo/settings/fiamo-settings-management';
import { OperationalPlanSettingsManagement } from '@/components/admin/operational-plan-settings-management';
import { TenPointAgendaManagement } from '@/components/admin/ten-point-agenda-management';
import { ArchipelagicStatementsManagement } from '@/components/admin/archipelagic-statements-management';
import { HomeDashboardSettingsManagement } from '@/components/admin/home-dashboard-settings-management';
import { SidebarMenuSettingsManagement } from '@/components/admin/sidebar-menu-settings-management';
import { SucLevellingSettingsManagement } from '@/components/admin/suc-levelling-settings-management';

import { SignatoryManagement } from '@/components/admin/signatory-management';
import { DataBackupManagement } from '@/components/admin/data-backup-management';
import { GadSettingsManagement } from '@/components/admin/gad-settings-management';
import { CsmSettingsManagement } from '@/components/admin/csm-settings-management';
import { LogoManagement } from '@/components/admin/logo-management';
import { KpiDefinitionsManager } from '@/components/admin/kpi-definitions-manager';
import { PermissionMatrix } from '@/components/admin/permission-matrix';
import { SecuritySpecificationsManagement } from '@/components/admin/security-specifications-management';
import { AuthAccessSettingsManagement } from '@/components/admin/auth-access-settings-management';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';

export default function SettingsPage() {
  const { isAdmin, isUserLoading, userRole, userProfile } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentTab = searchParams.get('tab') || 'users';

  const handleTabChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', value);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  if (isUserLoading) {
    return (
      <div className="space-y-4">
        <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">Loading settings...</p>
        <div className="space-y-4 pt-4">
          <Skeleton className="h-10 w-full md:w-[400px]" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (isAdmin) {
    return (
      <div className="space-y-4">
        <Tabs value={currentTab} onValueChange={handleTabChange} className="space-y-4">
          <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md pt-2 pb-4 -mx-4 px-4 lg:-mx-8 lg:px-8 border-b space-y-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">System Settings</h2>
              <p className="text-muted-foreground">
                Manage users, campuses, units, roles, permissions, and institutional signatories.
              </p>
              <div className="flex gap-2">
                <Button onClick={() => window.print()} className="font-black uppercase tracking-wider text-[10px]">
                  Print
                </Button>
              </div>
            </div>
            <ScrollArea className="w-full">
              <TabsList className="inline-flex w-max h-auto bg-muted p-1 animate-tab-highlight rounded-md whitespace-nowrap">
                <TabsTrigger value="users" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Users
                </TabsTrigger>
                <TabsTrigger value="logo" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  System Logo
                </TabsTrigger>
                <TabsTrigger
                  value="home-dashboard"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
                >
                  🏛️ Home Dashboard
                </TabsTrigger>
                <TabsTrigger
                  value="sidebar-menus"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8 bg-sky-500/10 text-sky-700 dark:text-sky-400 data-[state=active]:bg-sky-600 data-[state=active]:text-white"
                >
                  🧭 Sidebar &amp; Menus
                </TabsTrigger>
                <TabsTrigger
                  value="suc-levelling"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8 bg-amber-500/10 text-amber-700 dark:text-amber-400 data-[state=active]:bg-amber-600 data-[state=active]:text-white"
                >
                  🎓 SUC Levelling
                </TabsTrigger>
                <TabsTrigger
                  value="operational-plan"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8 bg-primary/10 text-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  Archipelagic Intelligence (AQ) Settings
                </TabsTrigger>
                <TabsTrigger value="signatories" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Signatories
                </TabsTrigger>
                <TabsTrigger value="gad" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  GAD Corner
                </TabsTrigger>
                <TabsTrigger value="csm" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  CSM Settings
                </TabsTrigger>
                <TabsTrigger value="campuses" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Campuses
                </TabsTrigger>
                <TabsTrigger value="units" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Units
                </TabsTrigger>
                <TabsTrigger
                  value="unit-grouping"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  Unit Explorer
                </TabsTrigger>
                <TabsTrigger value="roles" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Roles
                </TabsTrigger>
                <TabsTrigger value="permissions" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Permissions
                </TabsTrigger>

                <TabsTrigger
                  value="procedure-manuals"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  Procedure Manuals
                </TabsTrigger>
                <TabsTrigger
                  value="eoms-policy-manual"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  RSU EDUCATIONAL ORGANIZATIONS MANAGEMENT SYSTEM MANUAL (ISO 21001:2018 STANDARD)
                </TabsTrigger>
                <TabsTrigger value="cycles" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Cycles & Deadlines
                </TabsTrigger>
                <TabsTrigger
                  value="campus-settings"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  Campus Settings
                </TabsTrigger>
                <TabsTrigger value="backups" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  Data & Backups
                </TabsTrigger>
                <TabsTrigger
                  value="error-reports"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  Error Reports
                </TabsTrigger>
                <TabsTrigger
                  value="kpi-definitions"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  KPI Definitions
                </TabsTrigger>
                <TabsTrigger value="pbb-settings" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  PBB Settings
                </TabsTrigger>
                <TabsTrigger
                  value="comm-settings"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  Comm Settings
                </TabsTrigger>
                <TabsTrigger
                  value="notifications"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  Notifications & Push
                </TabsTrigger>
                <TabsTrigger value="fiamo" className="text-[10px] font-black uppercase tracking-widest px-6 h-8">
                  FIAMO Office
                </TabsTrigger>
                <TabsTrigger
                  value="security"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 data-[state=active]:bg-emerald-600 data-[state=active]:text-white"
                >
                  Security & Cryptography
                </TabsTrigger>
              </TabsList>
            </ScrollArea>
          </div>

          <TabsContent value="users" className="space-y-4 animate-in fade-in duration-500">
            <UserManagement />
          </TabsContent>
          <TabsContent value="logo" className="space-y-4 animate-in fade-in duration-500">
            <LogoManagement />
          </TabsContent>
          <TabsContent value="home-dashboard" className="space-y-4 animate-in fade-in duration-500">
            <HomeDashboardSettingsManagement />
          </TabsContent>
          <TabsContent value="sidebar-menus" className="space-y-4 animate-in fade-in duration-500">
            <SidebarMenuSettingsManagement />
          </TabsContent>
          <TabsContent value="suc-levelling" className="space-y-4 animate-in fade-in duration-500">
            <SucLevellingSettingsManagement />
          </TabsContent>
          <TabsContent value="operational-plan" className="space-y-6 animate-in fade-in duration-500">
            <ArchipelagicStatementsManagement />
            <Separator />
            <OperationalPlanSettingsManagement />
            <Separator />
            <TenPointAgendaManagement />
          </TabsContent>
          <TabsContent value="signatories" className="space-y-4 animate-in fade-in duration-500">
            <SignatoryManagement />
          </TabsContent>
          <TabsContent value="gad" className="space-y-4 animate-in fade-in duration-500">
            <GadSettingsManagement />
          </TabsContent>
          <TabsContent value="csm" className="space-y-4 animate-in fade-in duration-500">
            <CsmSettingsManagement />
          </TabsContent>
          <TabsContent value="campuses" className="space-y-4 animate-in fade-in duration-500">
            <CampusManagement />
          </TabsContent>
          <TabsContent value="units" className="space-y-4 animate-in fade-in duration-500">
            <AdminUnitManagement />
          </TabsContent>
          <TabsContent value="unit-grouping" className="space-y-4 animate-in fade-in duration-500">
            <UnitGroupingExplorer />
          </TabsContent>
          <TabsContent value="roles" className="space-y-4 animate-in fade-in duration-500">
            <RoleManagement />
          </TabsContent>
          <TabsContent value="permissions" className="space-y-4 animate-in fade-in duration-500">
            <PermissionMatrix />
          </TabsContent>

          <TabsContent value="procedure-manuals" className="space-y-4 animate-in fade-in duration-500">
            <ProcedureManualManagement />
          </TabsContent>
          <TabsContent value="eoms-policy-manual" className="space-y-4 animate-in fade-in duration-500">
            <EomsPolicyManualManagement />
          </TabsContent>
          <TabsContent value="cycles" className="space-y-4 animate-in fade-in duration-500">
            <CycleManagement />
          </TabsContent>
          <TabsContent value="campus-settings" className="space-y-6 animate-in fade-in duration-500">
            <CampusSettingsManagement />
            <Separator />
            <AnnouncementManagement />
          </TabsContent>
          <TabsContent value="backups" className="space-y-4 animate-in fade-in duration-500">
            <DataBackupManagement />
          </TabsContent>
          <TabsContent value="error-reports" className="space-y-4 animate-in fade-in duration-500">
            <ErrorReportManagement />
          </TabsContent>
          <TabsContent value="kpi-definitions" className="space-y-4 animate-in fade-in duration-500">
            <KpiDefinitionsManager />
          </TabsContent>
          <TabsContent value="pbb-settings" className="space-y-4 animate-in fade-in duration-500">
            <PbbSettingsManagement />
          </TabsContent>
          <TabsContent value="comm-settings" className="space-y-4 animate-in fade-in duration-500">
            <CommunicationSettingsManagement />
          </TabsContent>
          <TabsContent value="notifications" className="space-y-4 animate-in fade-in duration-500">
            <NotificationSettingsManagement />
          </TabsContent>
          <TabsContent value="fiamo" className="space-y-4 animate-in fade-in duration-500">
            <FiamoSettingsManagement />
          </TabsContent>
          <TabsContent value="security" className="space-y-6 animate-in fade-in duration-500">
            <AuthAccessSettingsManagement />
            <Separator />
            <SecuritySpecificationsManagement />
          </TabsContent>
        </Tabs>
      </div>
    );
  }

  const userVpContext = getUserVpContext(userProfile);

  if (userVpContext.isVpOffice) {
    const validVpTabs = ['operational-plan', 'notifications'];
    const activeVpTab = validVpTabs.includes(currentTab) ? currentTab : 'operational-plan';

    return (
      <div className="space-y-4">
        <Tabs value={activeVpTab} onValueChange={handleTabChange} className="space-y-4">
          <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md pt-2 pb-4 -mx-4 px-4 lg:-mx-8 lg:px-8 border-b space-y-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Executive Office Settings</h2>
              <p className="text-muted-foreground">
                Manage institutional strategic objectives and review the university 10-point agenda for{' '}
                <strong className="text-foreground">{userVpContext.officeTitle || 'your office'}</strong>.
              </p>
            </div>
            <ScrollArea className="w-full">
              <TabsList className="inline-flex w-max h-auto bg-muted p-1 animate-tab-highlight rounded-md whitespace-nowrap">
                <TabsTrigger
                  value="operational-plan"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8 bg-primary/10 text-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  Archipelagic Intelligence (AQ) Settings
                </TabsTrigger>
                <TabsTrigger
                  value="notifications"
                  className="text-[10px] font-black uppercase tracking-widest px-6 h-8"
                >
                  Notifications
                </TabsTrigger>
              </TabsList>
            </ScrollArea>
          </div>

          <TabsContent value="operational-plan" className="space-y-6 animate-in fade-in duration-500">
            <ArchipelagicStatementsManagement />
            <Separator />
            <OperationalPlanSettingsManagement forcedVpCode={userVpContext.vpCode} hideSystemModeToggle={true} />
            <Separator />
            <TenPointAgendaManagement />
          </TabsContent>
          <TabsContent value="notifications" className="space-y-4 animate-in fade-in duration-500">
            <NotificationSettingsManagement />
          </TabsContent>
        </Tabs>
      </div>
    );
  }

  if (userRole === 'Campus Director') {
    return (
      <div className="space-y-6">
        <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md pt-2 pb-4 -mx-4 px-4 lg:-mx-8 lg:px-8 border-b">
          <h2 className="text-2xl font-bold tracking-tight">Campus Settings</h2>
          <p className="text-muted-foreground">Manage settings and resources specific to your campus.</p>
        </div>
        <div className="space-y-8 pt-4">
          <div>
            <h3 className="text-lg font-black uppercase tracking-tight mb-4 text-primary">Unit Management</h3>
            <DirectorUnitManagement />
          </div>
          <Separator />
          <div>
            <h3 className="text-lg font-black uppercase tracking-tight mb-4 text-primary">Campus Announcement</h3>
            <CampusSettingsManagement />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md pt-2 pb-4 -mx-4 px-4 lg:-mx-8 lg:px-8 border-b">
        <h2 className="text-2xl font-bold tracking-tight">Access Denied</h2>
        <p className="text-muted-foreground">You do not have permission to modify system settings.</p>
      </div>
    </div>
  );
}
