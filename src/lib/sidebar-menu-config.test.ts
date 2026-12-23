import { describe, expect, it } from 'vitest';
import { isSidebarRouteVisible, SIDEBAR_MENU_GROUPS, SIDEBAR_MENU_ITEMS } from './sidebar-menu-config';

describe('sidebar-menu-config', () => {
  it('always keeps /settings visible even if listed in hiddenSidebarRoutes', () => {
    expect(isSidebarRouteVisible('/settings', { hiddenSidebarRoutes: ['/settings'] })).toBe(true);
  });

  it('respects legacy boolean flags for Unit Activity, Visitor Logbook, and FIAMO', () => {
    expect(isSidebarRouteVisible('/unit-activity', { showUnitActivityMenu: false })).toBe(false);
    expect(isSidebarRouteVisible('/visitor-logbook', { showVisitorLogbookMenu: false })).toBe(false);
    expect(isSidebarRouteVisible('/fiamo', { showFiamoMonitoringMenu: false })).toBe(false);
    expect(isSidebarRouteVisible('/unit-activity', { showUnitActivityMenu: true })).toBe(true);
  });

  it('hides routes listed in hiddenSidebarRoutes and keeps unlisted routes visible', () => {
    const settings = { hiddenSidebarRoutes: ['/gad-corner', '/pbb-submissions'] };
    expect(isSidebarRouteVisible('/gad-corner', settings)).toBe(false);
    expect(isSidebarRouteVisible('/pbb-submissions', settings)).toBe(false);
    expect(isSidebarRouteVisible('/reports', settings)).toBe(true);
  });

  it('keeps every configured item assigned to a group href', () => {
    const allGroupHrefs = new Set(SIDEBAR_MENU_GROUPS.flatMap((g) => g.hrefs));
    for (const item of SIDEBAR_MENU_ITEMS) {
      expect(allGroupHrefs.has(item.href)).toBe(true);
    }
  });
});
