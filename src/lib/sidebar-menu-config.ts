import type { CampusSetting } from '@/lib/types';

export type SidebarMenuItemConfig = {
  href: string;
  label: string;
  groupId: SidebarMenuGroupId;
  /** Cannot be turned off so admins never lock themselves out. */
  locked?: boolean;
  /** Legacy dedicated boolean field on `campusSettings/global` for backwards compatibility. */
  legacyToggleKey?: 'showUnitActivityMenu' | 'showVisitorLogbookMenu' | 'showFiamoMonitoringMenu';
};

export type SidebarMenuGroupId = 'overview' | 'operations' | 'quality' | 'monitoring' | 'programs' | 'administration';

export type SidebarMenuGroupConfig = {
  id: SidebarMenuGroupId;
  label: string;
  hrefs: string[];
};

export const SIDEBAR_MENU_GROUPS: SidebarMenuGroupConfig[] = [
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

export const SIDEBAR_MENU_ITEMS: SidebarMenuItemConfig[] = [
  // Overview
  { href: '/dashboard?scope=university', label: 'Institutional Dashboard', groupId: 'overview' },
  { href: '/dashboard?view=workspace', label: 'My Unit Workspace', groupId: 'overview' },
  { href: '/kpi-dashboard', label: 'Key Performance Indicators (KPIs)', groupId: 'overview' },
  { href: '/reports', label: 'Reports', groupId: 'overview' },

  // Daily Operations
  { href: '/activity-log', label: 'Activity Log (Daily)', groupId: 'operations' },
  {
    href: '/unit-activity',
    label: 'Unit Activity',
    groupId: 'operations',
    legacyToggleKey: 'showUnitActivityMenu',
  },
  {
    href: '/visitor-logbook',
    label: 'Visitor Logbook',
    groupId: 'operations',
    legacyToggleKey: 'showVisitorLogbookMenu',
  },
  { href: '/unit-forms', label: 'Unit Forms & Records', groupId: 'operations' },

  // Quality & Compliance
  { href: '/submissions', label: 'EOMS Submission Hub', groupId: 'quality' },
  { href: '/approvals', label: 'Submission Approval', groupId: 'quality' },
  { href: '/audit', label: 'Internal Quality Audit', groupId: 'quality' },
  { href: '/risk-register', label: 'Risk & Opportunity Registry', groupId: 'quality' },
  { href: '/qa-reports', label: 'QA Reports & CARs', groupId: 'quality' },
  { href: '/operational-plan', label: 'Unit EOMS Digital Document', groupId: 'quality' },
  { href: '/manuals', label: 'Unit Procedure Manuals', groupId: 'quality' },
  { href: '/eoms-policy-manual', label: 'RSU EOMS Manual', groupId: 'quality' },
  { href: '/university-documents', label: 'University Documents', groupId: 'quality' },

  // Monitoring
  { href: '/monitoring', label: 'Unit Monitoring', groupId: 'monitoring' },
  {
    href: '/fiamo',
    label: 'FIAMO Monitoring',
    groupId: 'monitoring',
    legacyToggleKey: 'showFiamoMonitoringMenu',
  },
  { href: '/academic-programs', label: 'CHED Programs Monitoring', groupId: 'monitoring' },

  // Institutional Programs
  { href: '/gad-corner', label: 'GAD Corner', groupId: 'programs' },
  { href: '/pbb-submissions', label: 'PBB Submissions', groupId: 'programs' },
  { href: '/gaa-bur', label: 'GAA & BUR Monitoring', groupId: 'programs' },

  // Administration
  { href: '/settings', label: 'Settings', groupId: 'administration', locked: true },
  { href: '/audit-log', label: 'System Audit Log', groupId: 'administration' },
  { href: '/software-quality', label: 'Software Quality', groupId: 'administration' },
];

export function isSidebarRouteVisible(href: string, globalSettings?: Partial<CampusSetting> | null): boolean {
  if (href === '/settings') return true;
  if (!globalSettings) return true;

  if (href === '/unit-activity' && globalSettings.showUnitActivityMenu === false) return false;
  if (href === '/visitor-logbook' && globalSettings.showVisitorLogbookMenu === false) return false;
  if (href === '/fiamo' && globalSettings.showFiamoMonitoringMenu === false) return false;

  if (Array.isArray(globalSettings.hiddenSidebarRoutes) && globalSettings.hiddenSidebarRoutes.includes(href)) {
    return false;
  }

  return true;
}
