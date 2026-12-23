'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import {
  LayoutDashboard,
  FileText,
  CheckSquare,
  Settings,
  HelpCircle,
  LogOut,
  BarChart,
  History as HistoryIcon,
  ShieldCheck,
  BookOpen,
  BookMarked,
  ClipboardList,
  FolderKanban,
  ListChecks,
  HandHeart,
  UserCheck,
  WifiOff,
  Mail,
  Loader2,
  Calendar,
  Sun,
  Moon,
  QrCode,
  ExternalLink,
  Download,
  Wrench,
  Building2,
  Copy,
  FolderArchive,
  FileSpreadsheet,
  Layers,
  Target,
  Landmark,
  Briefcase,
  ChevronDown,
} from 'lucide-react';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuBadge,
} from '../ui/sidebar';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { INDEX_DETENT } from '@/components/motion/motion-primitives';
import type { CampusSetting } from '@/lib/types';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';
import { collection, query, where, orderBy, getDocs, getDoc, doc } from '@/firebase/firestore-wrapper';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/context/theme-provider';

const SIDEBAR_NAV_GROUPS: { id: string; label: string; hrefs: string[] }[] = [
  {
    id: 'overview',
    label: 'Overview',
    hrefs: ['/dashboard?scope=university', '/dashboard?view=workspace', '/kpi-dashboard', '/reports'],
  },
  {
    id: 'operations',
    label: 'Daily Operations',
    hrefs: ['/activity-log', '/unit-activity', '/visitor-logbook', '/unit-forms'],
  },
  {
    id: 'quality',
    label: 'Quality & Compliance',
    hrefs: [
      '/submissions',
      '/approvals',
      '/audit',
      '/risk-register',
      '/qa-reports',
      '/operational-plan',
      '/manuals',
      '/eoms-policy-manual',
      '/university-documents',
    ],
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    hrefs: ['/monitoring', '/fiamo', '/academic-programs'],
  },
  {
    id: 'programs',
    label: 'Institutional Programs',
    hrefs: ['/gad-corner', '/pbb-submissions', '/gaa-bur'],
  },
  {
    id: 'administration',
    label: 'Administration',
    hrefs: ['/settings', '/audit-log', '/software-quality'],
  },
];

interface SidebarNavProps extends React.HTMLAttributes<HTMLElement> {
  notificationCount: number;
  commNotificationCount?: number;
  formRequestNotificationsCount?: number;
  manualsNotificationCount?: number;
  riskNotificationsCount?: number;
  qaReportsNotificationCount?: number;
  accreditationNotificationsCount?: number;
  pendingUserApprovalsCount?: number;
}

export function SidebarNav({
  className,
  notificationCount,
  commNotificationCount = 0,
  formRequestNotificationsCount = 0,
  manualsNotificationCount = 0,
  riskNotificationsCount = 0,
  qaReportsNotificationCount = 0,
  accreditationNotificationsCount = 0,
  pendingUserApprovalsCount = 0,
  ...props
}: SidebarNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentScope = searchParams.get('scope');
  const isOnline = useNetworkStatus();
  const { toast } = useToast();
  const {
    isAdmin,
    isAuditor,
    isVp,
    activeAssignment,
    userRole,
    isSupervisor,
    userProfile,
    isDoi: isDoiUser,
  } = useUser();
  const [isForcedOffline, setIsForcedOffline] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const isExecOrAdmin =
    isAdmin ||
    isSupervisor ||
    (userRole
      ? ['president', 'vice president', 'campus director', 'qms head', 'director'].some((r) =>
          userRole.toLowerCase().includes(r),
        )
      : false);

  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [isVisitorDialogOpen, setIsVisitorDialogOpen] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [csmQrUrl, setCsmQrUrl] = useState('');
  const firestore = useFirestore();

  const unitDocRef = useMemoFirebase(() => {
    if (!firestore || !userProfile?.unitId) return null;
    return doc(firestore, 'units', userProfile.unitId);
  }, [firestore, userProfile?.unitId]);

  const { data: unitDoc } = useDoc<any>(unitDocRef);

  const globalSettingsRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'campusSettings', 'global') : null),
    [firestore],
  );
  const { data: globalSettings } = useDoc<CampusSetting>(globalSettingsRef);
  const groupSidebarMenus = globalSettings?.groupSidebarMenus !== false;
  const showUnitActivityMenu = globalSettings?.showUnitActivityMenu !== false;
  const showVisitorLogbookMenu = globalSettings?.showVisitorLogbookMenu !== false;
  const showFiamoMonitoringMenu = globalSettings?.showFiamoMonitoringMenu !== false;

  useEffect(() => {
    if (typeof window !== 'undefined' && userProfile) {
      const officeNameStr = unitDoc?.name || userProfile.unitName || 'Office';
      const mobilePath = `/visitor-logbook/mobile?unitId=${userProfile.unitId || 'N/A'}&campusId=${userProfile.campusId || 'N/A'}&unitName=${encodeURIComponent(officeNameStr)}`;
      const fullCsmUrl = `${window.location.origin}/visit?redirect=${encodeURIComponent(mobilePath)}`;
      setCsmQrUrl(`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(fullCsmUrl)}`);
    }
  }, [userProfile, unitDoc]);

  useEffect(() => {
    const checkState = () => {
      setIsForcedOffline(localStorage.getItem('rsu_eoms_net_disabled') === 'true');
    };
    checkState();
    window.addEventListener('storage', checkState);
    return () => window.removeEventListener('storage', checkState);
  }, []);

  const handleLogout = () => {
    router.push('/logout');
  };

  const handlePrintVisitorLogs = async () => {
    if (!firestore || !userProfile) return;
    setIsPrinting(true);
    try {
      const q = query(collection(firestore, 'visitorLogs'), where('unitId', '==', userProfile.unitId || 'N/A'));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        toast({
          title: 'No Logs Found',
          description: 'There are no visitor entries recorded for your unit.',
          variant: 'destructive',
        });
        setIsPrinting(false);
        return;
      }

      const logs: any[] = [];
      querySnapshot.forEach((doc) => {
        logs.push({ id: doc.id, ...doc.data() });
      });

      // Sort logs in memory by createdAt ascending to avoid composite index requirement in Firestore
      logs.sort((a, b) => {
        const timeA = a.createdAt?.seconds || 0;
        const timeB = b.createdAt?.seconds || 0;
        return timeA - timeB;
      });

      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        toast({
          title: 'Pop-up Blocked',
          description: 'Please allow pop-ups to print the logbook.',
          variant: 'destructive',
        });
        setIsPrinting(false);
        return;
      }

      let campusName = '';
      let campusLocation = '';
      try {
        const campusSnap = await getDoc(doc(firestore, 'campuses', userProfile.campusId || 'N/A'));
        if (campusSnap.exists()) {
          const c = campusSnap.data();
          campusName = c.name || '';
          campusLocation = c.location || '';
        }
      } catch {
        /* fallback silently */
      }

      const unitName = unitDoc?.name || userProfile.unitName || 'Office/Unit';
      const formattedDate = format(new Date(), 'MMMM dd, yyyy');

      let tableRows = '';
      logs.forEach((log) => {
        const dateStr = log.createdAt?.toDate ? format(log.createdAt.toDate(), 'MM/dd/yyyy') : 'N/A';
        const timeInStr = log.createdAt?.toDate ? format(log.createdAt.toDate(), 'hh:mm a') : 'N/A';
        const timeOutStr = log.loggedOutAt?.toDate ? format(log.loggedOutAt.toDate(), 'hh:mm a') : '—';

        tableRows += `
          <tr>
            <td style="border: 1px solid black; padding: 8px; text-align: center; font-family: monospace; font-size: 11px;">${dateStr}</td>
            <td style="border: 1px solid black; padding: 8px; font-weight: bold; font-size: 11px; text-transform: uppercase;">${log.name}</td>
            <td style="border: 1px solid black; padding: 8px; text-align: center; font-size: 11px; text-transform: uppercase;">${log.sex || '—'}</td>
            <td style="border: 1px solid black; padding: 8px; font-size: 11px;">
              <div style="font-weight: bold;">${log.purpose}</div>
              <div style="margin-top: 3px; font-size: 10px; color: #555; font-weight: bold;">To Meet: ${log.lookingFor}</div>
            </td>
            <td style="border: 1px solid black; padding: 8px; text-align: center; font-family: monospace; font-size: 11px;">${timeInStr}</td>
            <td style="border: 1px solid black; padding: 8px; text-align: center; font-family: monospace; font-size: 11px;">${timeOutStr}</td>
            <td style="border: 1px solid black; padding: 6px; text-align: center;">
              <div style="font-family: 'Georgia', serif; font-style: italic; font-size: 9.5px; word-break: break-word; line-height: 1; font-weight: normal; color: #111; text-transform: uppercase;">
                ${log.name}
              </div>
            </td>
          </tr>
        `;
      });

      printWindow.document.write(`
        <html>
          <head>
            <title>Visitor Logbook - ${unitName}</title>
            <style>
              @media print {
                body { margin: 0.4in; font-family: 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif; color: black; }
                .no-print { display: none !important; }
              }
              body { font-family: 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif; padding: 20px; color: black; }
              table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 11px; }
              th { background-color: #F9D05A; border: 1px solid black; padding: 8px; text-align: center; text-transform: uppercase; font-size: 10px; font-weight: bold; }
              td { vertical-align: middle; }
              
              .print-btn {
                background-color: #1B6535;
                color: white;
                border: none;
                padding: 12px 30px;
                border-radius: 8px;
                font-weight: bold;
                font-size: 14px;
                cursor: pointer;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                box-shadow: 0 4px 6px rgba(0,0,0,0.1);
                font-family: 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif;
                transition: background-color 0.2s, transform 0.1s;
              }
              .print-btn:hover {
                background-color: #154e29;
              }
              .print-btn:active {
                transform: scale(0.98);
              }
            </style>
          </head>
          <body>
            <!-- Print Action Button -->
            <div class="no-print" style="display: flex; justify-content: center; margin-bottom: 25px;">
              <button onclick="window.print()" class="print-btn">
                Click to Print Visitor Logbook
              </button>
            </div>

            <table style="margin-top: 0;">
              <thead>
                <tr>
                  <td colspan="7" style="border: none; padding: 0 0 12px 0;">
                    <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid black; padding-bottom: 12px;">
                      <div style="width: 70px; text-align: left; padding-left: 0.25in;">
                        <img src="/rsulogo.png" style="height: 60px; object-fit: contain;" />
                      </div>
                      <div style="text-align: center; flex: 1; margin: 0 0.5in;">
                        <p style="margin: 0; font-size: 11px; text-transform: uppercase; font-weight: normal; letter-spacing: 0.5px;">Republic of the Philippines</p>
                        <h2 style="margin: 3px 0; font-size: 15px; font-weight: bold; letter-spacing: 0.5px;">ROMBLON STATE UNIVERSITY</h2>
                        <p style="margin: 0; font-size: 11px; font-weight: normal;">Romblon, Philippines</p>
                      </div>
                      <div style="width: 75px; text-align: right; padding-right: 0.25in;">
                        <img src="/ISOlogo.jpg" style="height: 60px; object-fit: contain;" />
                      </div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td colspan="7" style="border: none; text-align: center; padding: 0 0 12px 0;">
                    <h3 style="margin: 0; font-size: 15px; font-weight: bold; letter-spacing: 1px; text-transform: uppercase;">CLIENT'S AND VISITOR'S LOGBOOK</h3>
                  </td>
                </tr>
                <tr>
                  <td colspan="7" style="border: none; padding: 0 0 12px 0;">
                    <div style="font-size: 11px; font-weight: bold; text-transform: uppercase;">
                      <span>CAMPUS / UNIT: </span>
                      <span style="font-weight: normal; margin-left: 5px;">
                        ${[campusLocation, campusName, unitName]
                          .filter(Boolean)
                          .map((s) => s.toUpperCase())
                          .join(' — ')}
                      </span>
                    </div>
                  </td>
                </tr>
                <tr>
                  <th style="width: 9%;">Date</th>
                  <th style="width: 24%;">Visitor / Client name</th>
                  <th style="width: 7%;">Sex</th>
                  <th style="width: 24%;">Reason for Visit</th>
                  <th style="width: 10%;">Time-in</th>
                  <th style="width: 10%;">Time-out</th>
                  <th style="width: 16%;">Signature</th>
                </tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>
            <div style="margin-top: 35px; text-align: right; font-size: 9px; font-weight: bold; text-transform: uppercase; color: #555;">
              Generated via RSU EOMS Portal
            </div>
          </body>
        </html>
      `);
      printWindow.document.close();
      setIsVisitorDialogOpen(false);
    } catch (e) {
      console.error('Error fetching logs for print:', e);
      toast({
        title: 'Error Printing',
        description: 'Failed to retrieve visitor logs.',
        variant: 'destructive',
      });
    } finally {
      setIsPrinting(false);
    }
  };

  /**
   * OFFLINE CONDUCT PROTOCOL
   * When offline (actual or forced), we allow navigation to the core conduct routes.
   */
  const ALLOWED_OFFLINE_ROUTES = ['/dashboard', '/audit', '/activity-log', '/visitor-logbook', '/kpi-dashboard'];

  const handleNavClick = (e: React.MouseEvent, href: string) => {
    if (!isOnline || isForcedOffline) {
      const isAllowed = ALLOWED_OFFLINE_ROUTES.some((r) => href.startsWith(r));
      if (!isAllowed) {
        e.preventDefault();
        toast({
          title: 'Focused Conduct Mode Active',
          description:
            'While offline or locked, only the Home, IQA Conduct, Activity Log, and KPI modules are enabled.',
          variant: 'destructive',
        });
      }
    }
  };

  const allRoutes = [
    {
      href: '/dashboard?scope=university',
      label: isExecOrAdmin ? 'Institutional Dashboard' : 'Institutional (University-Wide)',
      active: pathname === '/dashboard' && currentScope !== 'unit' && searchParams?.get('view') !== 'workspace',
      icon: <Landmark />,
    },
    {
      href: '/dashboard?view=workspace',
      label: 'My Unit Workspace',
      active: pathname === '/dashboard' && (currentScope === 'unit' || searchParams?.get('view') === 'workspace'),
      icon: <Briefcase />,
    },
    {
      href: '/kpi-dashboard',
      label: isExecOrAdmin ? 'Key Performance Indicators (KPIs)' : 'Unit & University KPIs',
      active: pathname.startsWith('/kpi-dashboard'),
      icon: <Target />,
      showBadge: true,
    },
    {
      href: '/activity-log',
      label: 'Activity Log (Daily)',
      active: pathname.startsWith('/activity-log'),
      roles: ['Admin', 'Campus Director', 'Campus ODIMO', 'Vice President', 'Unit Coordinator', 'Unit ODIMO'],
      icon: <UserCheck />,
    },

    {
      href: '/audit',
      label: isAuditor ? 'IQA Conduct' : 'Internal Quality Audit',
      active: pathname.startsWith('/audit'),
      roles: ['Admin', 'Auditor'],
      icon: <ClipboardList />,
    },
    {
      href: '/monitoring',
      label: 'Unit Monitoring',
      active: pathname.startsWith('/monitoring'),
      roles: ['Admin', 'Campus Director', 'Campus ODIMO', 'Vice President', 'Unit Coordinator', 'Unit ODIMO'],
      icon: <ClipboardList />,
    },
    {
      href: '/fiamo',
      label: 'FIAMO Monitoring',
      active: pathname.startsWith('/fiamo'),
      roles: [
        'Admin',
        'Campus Director',
        'Campus ODIMO',
        'Vice President',
        'Unit Coordinator',
        'Unit ODIMO',
        'Unit Head',
        'FIAMO Staff',
        'Driver/Operator/Mechanic',
        'VPAF',
      ],
      icon: <Building2 />,
    },
    {
      href: '/academic-programs',
      label: 'CHED Programs Monitoring',
      active: pathname.startsWith('/academic-programs'),
      roles: [
        'Admin',
        'Campus Director',
        'Campus ODIMO',
        'Auditor',
        'Unit Coordinator',
        'Unit ODIMO',
        'Dean of Instruction',
        'DOI',
      ],
      icon: <BookOpen />,
      showBadge: true,
    },
    {
      href: '/gad-corner',
      label: 'GAD Corner',
      active: pathname.startsWith('/gad-corner'),
      roles: ['Admin', 'Campus Director', 'Campus ODIMO', 'Vice President', 'Unit Coordinator', 'Unit ODIMO'],
      icon: <HandHeart />,
    },
    {
      href: '/submissions',
      label: 'EOMS SUBMISSION HUB',
      active: pathname.startsWith('/submissions'),
      roles: [
        'Admin',
        'Campus Director',
        'Campus ODIMO',
        'Vice President',
        'Unit Coordinator',
        'Unit ODIMO',
        'Auditor',
      ],
      icon: <FileText />,
      showBadge: true,
    },
    {
      href: '/operational-plan',
      label: 'Unit EOMS Digital Document',
      active: pathname.startsWith('/operational-plan'),
      icon: <Layers />,
    },
    {
      href: '/approvals',
      label: 'Submission Approval',
      active: pathname.startsWith('/approvals'),
      roles: ['Campus Director', 'Campus ODIMO', 'Admin', 'Vice President'],
      icon: <CheckSquare />,
      showBadge: true,
    },
    {
      href: '/manuals',
      label: 'Unit Procedure Manuals',
      active: pathname.startsWith('/manuals'),
      icon: <BookOpen />,
      showBadge: true,
    },
    {
      href: '/eoms-policy-manual',
      label: 'RSU EOMS Manual',
      active: pathname.startsWith('/eoms-policy-manual'),
      icon: <BookMarked />,
    },
    {
      href: '/university-documents',
      label: 'University Documents',
      active: pathname.startsWith('/university-documents'),
      icon: <FolderArchive />,
    },
    {
      href: '/unit-forms',
      label: 'Unit Forms & Records',
      active: pathname.startsWith('/unit-forms'),
      icon: <ListChecks />,
      showBadge: true,
    },
    {
      href: '/risk-register',
      label: 'Risk & Opportunity Registry',
      active: pathname.startsWith('/risk-register'),
      icon: <ShieldCheck />,
      showBadge: true,
    },
    {
      href: '/qa-reports',
      label: 'QA Reports & CARs',
      active: pathname.startsWith('/qa-reports'),
      icon: <FolderKanban />,
      showBadge: true,
    },
    {
      href: '/visitor-logbook',
      label: 'Visitor Logbook',
      active: pathname === '/visitor-logbook',
      roles: ['Admin', 'Campus Director', 'Campus ODIMO', 'Unit Coordinator', 'Unit ODIMO'],
      icon: <BookOpen />,
    },
    {
      href: '/pbb-submissions',
      label: 'PBB Submissions',
      active: pathname.startsWith('/pbb-submissions'),
      icon: <ClipboardList />,
    },
    {
      href: '/gaa-bur',
      label: 'GAA & BUR Monitoring',
      active: pathname.startsWith('/gaa-bur'),
      roles: ['Admin', 'Vice President', 'President', 'Campus Director', 'IPDO'],
      icon: <Target />,
    },
    {
      href: '/reports',
      label: 'Reports',
      active: pathname.startsWith('/reports'),
      roles: ['Admin', 'Campus Director', 'Campus ODIMO', 'Unit Coordinator', 'Unit ODIMO'],
      icon: <BarChart />,
    },
    {
      href: '/unit-activity',
      label: 'Unit Activity',
      active: pathname.startsWith('/unit-activity'),
      roles: ['Admin', 'Campus Director', 'Campus ODIMO', 'Unit Coordinator', 'Unit ODIMO'],
      icon: <Calendar />,
    },
    {
      href: '/settings',
      label: 'Settings',
      active: pathname.startsWith('/settings'),
      roles: ['Admin', 'Campus Director'],
      icon: <Settings />,
      showBadge: true,
    },
    {
      href: '/audit-log',
      label: 'System Audit Log',
      active: pathname.startsWith('/audit-log'),
      roles: ['Admin'],
      icon: <HistoryIcon />,
    },
    {
      href: '/software-quality',
      label: 'Software Quality',
      active: pathname.startsWith('/software-quality'),
      roles: ['Admin'],
      icon: <HistoryIcon />,
    },
  ];

  const hasActiveUnitDesignation = Boolean(activeAssignment?.unitId);
  const canAccessOperationalPlan = isAdmin || isVp || hasActiveUnitDesignation;

  const visibleRoutes = allRoutes.filter((route) => {
    if (route.href === '/operational-plan' && !canAccessOperationalPlan) return false;
    if (route.href === '/unit-activity' && !showUnitActivityMenu) return false;
    if (route.href === '/visitor-logbook' && !showVisitorLogbookMenu) return false;
    if (route.href === '/fiamo' && !showFiamoMonitoringMenu) return false;
    if (!route.roles) return true;
    if (isAdmin && route.roles.includes('Admin')) return true;
    if (userRole) {
      const roleLower = userRole.toLowerCase();
      const isVp = roleLower.includes('vice president');
      const isPresident = roleLower.includes('president');
      const isQmsHead = roleLower.includes('quality management system head') || roleLower.includes('qms head');
      const unitNameLower = (unitDoc?.name || userProfile?.unitName || '').toLowerCase();
      const isIpdoUser =
        roleLower.includes('ipdo') ||
        unitNameLower.includes('ipdo') ||
        unitNameLower.includes('institutional planning and development');

      if (route.roles.some((r) => r.toLowerCase() === roleLower)) return true;
      if (isAuditor && route.roles.includes('Auditor')) return true;
      if (isIpdoUser && route.roles.includes('IPDO')) return true;
      if (isVp && route.roles.some((r) => r.toLowerCase() === 'vice president')) return true;
      if (
        isPresident &&
        route.roles.some((r) => {
          const rLower = r.toLowerCase();
          return rLower === 'vice president' || rLower === 'campus director' || rLower === 'admin';
        })
      )
        return true;
      if (
        isQmsHead &&
        route.roles.some((r) => {
          const rLower = r.toLowerCase();
          return rLower === 'campus director' || rLower === 'admin';
        })
      )
        return true;
      const isUnitCoordinator = roleLower.includes('coordinator') || roleLower.includes('head');
      if (
        (isUnitCoordinator || roleLower === 'faculty') &&
        route.roles.some((r) => {
          const rLower = r.toLowerCase();
          return rLower === 'unit coordinator' || rLower === 'unit odimo';
        })
      )
        return true;
      const isDoi = isDoiUser || roleLower.includes('dean of instruction') || roleLower === 'doi';
      if (
        isDoi &&
        route.roles.some((r) => {
          const rLower = r.toLowerCase();
          return (
            rLower === 'dean of instruction' ||
            rLower === 'doi' ||
            rLower === 'campus director' ||
            rLower === 'campus odimo'
          );
        })
      )
        return true;
    }
    return false;
  });

  const navGroups = groupSidebarMenus
    ? SIDEBAR_NAV_GROUPS.map((group) => ({
        key: group.id,
        label: group.label,
        routes: group.hrefs.flatMap((href) => {
          const route = visibleRoutes.find((item) => item.href === href);
          return route ? [route] : [];
        }),
      })).filter((group) => group.routes.length > 0)
    : [{ key: 'all', label: null, routes: visibleRoutes }];

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  return (
    <div className={cn('flex flex-col h-full', className)} {...props}>
      <div className="flex flex-1 flex-col gap-1">
        {navGroups.map((group) => {
          const isCollapsed = group.label ? collapsedGroups.has(group.key) : false;

          return (
            <SidebarGroup key={group.key} className="p-0">
              {group.label && (
                <SidebarGroupLabel asChild className="h-7 px-2 text-sidebar-foreground/60">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={!isCollapsed}
                    aria-controls={`sidebar-group-${group.key}`}
                    className="flex w-full items-center justify-between rounded-md text-[10px] font-black uppercase tracking-widest transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
                        isCollapsed && '-rotate-90',
                      )}
                    />
                  </button>
                </SidebarGroupLabel>
              )}
              {!isCollapsed && (
                <SidebarGroupContent id={`sidebar-group-${group.key}`}>
                  <SidebarMenu>
                    {group.routes.map((route) => {
                      const isAllowedOffline = ALLOWED_OFFLINE_ROUTES.some((r) => route.href.startsWith(r));
                      const isDisabled = (!isOnline || isForcedOffline) && !isAllowedOffline;

                      return (
                        <SidebarMenuItem key={route.href} className="relative">
                          {route.active && (
                            <motion.span
                              layoutId="rsuActiveNavRail"
                              transition={INDEX_DETENT}
                              aria-hidden="true"
                              className="pointer-events-none absolute -left-1.5 top-1.5 bottom-1.5 z-10 w-[3px] rounded-r bg-amber-400"
                            />
                          )}
                          {route.href === '/visitor-logbook' ? (
                            <SidebarMenuButton
                              isActive={route.active}
                              tooltip={route.label}
                              onClick={() => setIsVisitorDialogOpen(true)}
                              className="border border-sidebar-border/70 hover:border-slate-500/70 [&[data-active=true]]:border-sidebar-primary [&[data-active=true]]:bg-sidebar-primary [&[data-active=true]]:text-sidebar-primary-foreground rounded-md hover:bg-sidebar-accent"
                            >
                              {route.icon}
                              <span>{route.label}</span>
                            </SidebarMenuButton>
                          ) : (
                            <SidebarMenuButton
                              asChild
                              isActive={route.active}
                              tooltip={route.label}
                              onClick={(e) => handleNavClick(e, route.href)}
                              className={cn(
                                'border border-sidebar-border/70 hover:border-slate-500/70 [&[data-active=true]]:border-sidebar-primary [&[data-active=true]]:bg-sidebar-primary [&[data-active=true]]:text-sidebar-primary-foreground rounded-md hover:bg-sidebar-accent',
                                isDisabled && 'opacity-20 cursor-not-allowed grayscale pointer-events-auto',
                              )}
                            >
                              <Link href={route.href}>
                                {isDisabled ? <WifiOff className="h-4 w-4" /> : route.icon}
                                <span>{route.label}</span>
                                {route.showBadge &&
                                  !isDisabled &&
                                  (route.href === '/settings'
                                    ? isAdmin &&
                                      pendingUserApprovalsCount > 0 && (
                                        <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                          {pendingUserApprovalsCount}
                                        </SidebarMenuBadge>
                                      )
                                    : route.href === '/communications'
                                      ? commNotificationCount > 0 && (
                                          <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                            {commNotificationCount}
                                          </SidebarMenuBadge>
                                        )
                                      : route.href === '/unit-forms'
                                        ? formRequestNotificationsCount > 0 && (
                                            <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                              {formRequestNotificationsCount}
                                            </SidebarMenuBadge>
                                          )
                                        : route.href === '/manuals'
                                          ? manualsNotificationCount > 0 && (
                                              <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                                {manualsNotificationCount}
                                              </SidebarMenuBadge>
                                            )
                                          : route.href === '/risk-register'
                                            ? riskNotificationsCount > 0 && (
                                                <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                                  {riskNotificationsCount}
                                                </SidebarMenuBadge>
                                              )
                                            : route.href === '/qa-reports'
                                              ? qaReportsNotificationCount > 0 && (
                                                  <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                                    {qaReportsNotificationCount}
                                                  </SidebarMenuBadge>
                                                )
                                              : route.href === '/academic-programs'
                                                ? accreditationNotificationsCount > 0 && (
                                                    <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                                      {accreditationNotificationsCount}
                                                    </SidebarMenuBadge>
                                                  )
                                                : notificationCount > 0 && (
                                                    <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                                                      {notificationCount}
                                                    </SidebarMenuBadge>
                                                  ))}
                              </Link>
                            </SidebarMenuButton>
                          )}
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              )}
            </SidebarGroup>
          );
        })}
      </div>
      <div className="mt-auto">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              isActive={pathname.startsWith('/communications')}
              tooltip="Communication"
              onClick={(e) => handleNavClick(e, '/communications')}
              className={cn(
                'border border-sidebar-border/70 hover:border-slate-500/70 [&[data-active=true]]:border-sidebar-primary [&[data-active=true]]:bg-sidebar-primary [&[data-active=true]]:text-sidebar-primary-foreground rounded-md hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                (!isOnline || isForcedOffline) && 'opacity-20 cursor-not-allowed',
              )}
            >
              <Link href="/communications">
                <Mail />
                <span>Communication</span>
                {commNotificationCount > 0 && !(!isOnline || isForcedOffline) && (
                  <SidebarMenuBadge className="bg-destructive text-destructive-foreground font-black text-[10px] animate-in zoom-in duration-300">
                    {commNotificationCount}
                  </SidebarMenuBadge>
                )}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              isActive={pathname.startsWith('/help')}
              tooltip="Help"
              onClick={(e) => handleNavClick(e, '/help')}
              className={cn(
                'border border-sidebar-border/70 hover:border-slate-500/70 [&[data-active=true]]:border-sidebar-primary [&[data-active=true]]:bg-sidebar-primary [&[data-active=true]]:text-sidebar-primary-foreground rounded-md hover:bg-sidebar-accent',
                (!isOnline || isForcedOffline) && 'opacity-20 cursor-not-allowed',
              )}
            >
              <Link href="/help">
                <HelpCircle />
                <span>Help</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={toggleTheme}
              tooltip={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              data-tour="dark-mode-toggle"
              className="border border-sidebar-border/70 hover:border-slate-500/70 hover:bg-sidebar-accent"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={handleLogout}
              tooltip="Logout"
              className="border border-sidebar-border/70 hover:border-slate-500/70 hover:bg-sidebar-accent"
            >
              <LogOut />
              <span>Logout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </div>

      <AlertDialog open={isVisitorDialogOpen} onOpenChange={setIsVisitorDialogOpen}>
        <AlertDialogContent className="max-w-lg max-h-[85vh] sm:max-h-[90vh] flex flex-col bg-white border border-[#D4AF37]/30 rounded-2xl p-0 shadow-2xl overflow-hidden">
          <AlertDialogHeader className="shrink-0 p-5 pb-3 border-b bg-slate-50/80">
            <AlertDialogTitle className="text-lg font-black uppercase text-[#1B6535] tracking-tight flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[#D4AF37]" /> Visitor Logbook Hub
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-500 font-medium text-xs mt-1">
              <span className="font-extrabold text-[#1B6535]">{userProfile?.unitName || 'Your Unit'}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 min-h-0">
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Actions</p>
              <div className="flex flex-col gap-2">
                <Button
                  onClick={() => {
                    window.open('/visitor-logbook?fullscreen=true', '_blank');
                    setIsVisitorDialogOpen(false);
                  }}
                  className="w-full h-10 bg-[#1B6535] hover:bg-[#1a5d31] text-white font-black uppercase tracking-wider rounded-xl text-[11px] shadow-xs"
                >
                  Open Kiosk Sign-In Page
                </Button>
                <Button
                  onClick={handlePrintVisitorLogs}
                  disabled={isPrinting}
                  className="w-full h-10 bg-white hover:bg-slate-50 text-[#1B6535] border border-[#1B6535]/30 font-black uppercase tracking-wider rounded-xl text-[11px]"
                >
                  {isPrinting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Fetching...
                    </>
                  ) : (
                    <>Print Logbook Records</>
                  )}
                </Button>
                <Button
                  onClick={() => {
                    router.push('/visitor-logbook/settings');
                    setIsVisitorDialogOpen(false);
                  }}
                  className="w-full h-10 bg-white hover:bg-slate-50 text-[#1B6535] border border-[#1B6535]/30 font-black uppercase tracking-wider rounded-xl text-[11px]"
                >
                  CSM Settings Page
                </Button>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3.5 space-y-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Online CSM Link</p>

              <p className="text-[10px] text-slate-500 font-medium leading-relaxed">
                Download the QR code or copy the link below to send to your online clients so they can evaluate your
                unit&apos;s service.
              </p>

              <div className="flex items-center gap-3 bg-slate-50/70 p-3 rounded-2xl border border-slate-200/80">
                <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-inner shrink-0">
                  {csmQrUrl ? (
                    <img src={csmQrUrl} alt="CSM QR Code" className="w-20 h-20 object-contain" />
                  ) : (
                    <div className="w-20 h-20 flex items-center justify-center">
                      <Loader2 className="h-5 w-5 animate-spin text-[#1B6535]" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">CSM Link</p>
                  <div className="bg-white border border-slate-200 rounded-xl p-2 font-mono text-[9px] text-slate-700 truncate shadow-xs">
                    {typeof window !== 'undefined' && userProfile
                      ? `${window.location.origin}/visit?redirect=${encodeURIComponent(`/visitor-logbook/mobile?unitId=${userProfile.unitId || 'N/A'}...`)}`
                      : 'Loading...'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 w-full">
                <Button
                  onClick={async () => {
                    try {
                      const response = await fetch(csmQrUrl);
                      const blob = await response.blob();
                      const blobUrl = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      link.href = blobUrl;
                      link.download = 'csm-qr-code.png';
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      URL.revokeObjectURL(blobUrl);
                      toast({ title: 'Download Started', description: 'CSM QR code is being downloaded.' });
                    } catch (err) {
                      toast({
                        title: 'Download Failed',
                        description: 'Unable to download QR code.',
                        variant: 'destructive',
                      });
                    }
                  }}
                  className="w-full h-9 bg-[#1B6535] hover:bg-[#15522b] border-[#144d28] text-white font-black uppercase tracking-wider text-[9px] rounded-xl shadow-sm"
                >
                  <Download className="h-3.5 w-3.5 mr-1 shrink-0" /> Download QR
                </Button>

                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      const officeNameStr = unitDoc?.name || userProfile?.unitName || 'Office';
                      const mobilePath = `/visitor-logbook/mobile?unitId=${userProfile?.unitId || 'N/A'}&campusId=${userProfile?.campusId || 'N/A'}&unitName=${encodeURIComponent(officeNameStr)}`;
                      const fullCsmUrl = `${window.location.origin}/visit?redirect=${encodeURIComponent(mobilePath)}`;
                      const message = `VISITOR LOGBOOK & CSM - ONLINE ACCESS\n\nOffice: ${officeNameStr}\nLink: ${fullCsmUrl}\n\nDear Client,\n\nPlease scan the QR code or click the link above to sign in to our Visitor Logbook. After checking in/out, you will be invited to complete our Client Satisfaction Measurement (CSM) survey to help us improve our services.\n\nThank you for your continued support!\n\n${officeNameStr}\nRomblon State University`;
                      await navigator.clipboard.writeText(message);
                      toast({
                        title: 'Message Copied!',
                        description: 'Complete message with CSM link copied to clipboard.',
                      });
                    } catch (err) {
                      toast({
                        title: 'Copy Failed',
                        description: 'Unable to copy message.',
                        variant: 'destructive',
                      });
                    }
                  }}
                  className="w-full h-9 font-black uppercase tracking-wider text-[9px] rounded-xl border-slate-200 text-slate-700 bg-white hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5 mr-1 shrink-0" /> Copy Message
                </Button>

                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      const officeNameStr = unitDoc?.name || userProfile?.unitName || 'Office';
                      const mobilePath = `/visitor-logbook/mobile?unitId=${userProfile?.unitId || 'N/A'}&campusId=${userProfile?.campusId || 'N/A'}&unitName=${encodeURIComponent(officeNameStr)}`;
                      const fullCsmUrl = `${window.location.origin}/visit?redirect=${encodeURIComponent(mobilePath)}`;
                      await navigator.clipboard.writeText(fullCsmUrl);
                      toast({ title: 'Link Copied!', description: 'CSM link copied to clipboard.' });
                    } catch (err) {
                      toast({ title: 'Copy Failed', description: 'Unable to copy link.', variant: 'destructive' });
                    }
                  }}
                  className="w-full h-9 font-black uppercase tracking-wider text-[9px] rounded-xl border-slate-200 text-slate-600 bg-white hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5 mr-1 shrink-0" /> Copy Link
                </Button>
              </div>
            </div>
          </div>

          <AlertDialogFooter className="shrink-0 p-4 border-t bg-slate-50/80">
            <AlertDialogCancel className="w-full h-10 rounded-xl font-bold text-xs uppercase border-slate-200 hover:bg-white bg-white">
              Close
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
