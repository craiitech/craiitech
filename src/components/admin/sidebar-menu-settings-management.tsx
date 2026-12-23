'use client';

import { useEffect, useState } from 'react';
import { useFirestore, useUser, useDoc, useMemoFirebase } from '@/firebase';
import { doc, setDoc, serverTimestamp } from '@/firebase/firestore-wrapper';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Check, CheckCircle2, Eye, Layers, Link as LinkIcon, Loader2, Lock, RotateCcw, Sparkles } from 'lucide-react';
import type { CampusSetting, SystemSettings } from '@/lib/types';
import { SIDEBAR_MENU_GROUPS, SIDEBAR_MENU_ITEMS, type SidebarMenuItemConfig } from '@/lib/sidebar-menu-config';

export function SidebarMenuSettingsManagement() {
  const firestore = useFirestore();
  const { userProfile, isAdmin } = useUser();
  const { toast } = useToast();

  const [isSaving, setIsSaving] = useState(false);
  const [groupSidebarMenus, setGroupSidebarMenus] = useState(true);
  const [showUnitActivityMenu, setShowUnitActivityMenu] = useState(true);
  const [showVisitorLogbookMenu, setShowVisitorLogbookMenu] = useState(true);
  const [showFiamoMonitoringMenu, setShowFiamoMonitoringMenu] = useState(true);
  const [hiddenRoutes, setHiddenRoutes] = useState<string[]>([]);
  const [hideNewSubmissionButton, setHideNewSubmissionButton] = useState(false);

  const globalSettingsRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'campusSettings', 'global') : null),
    [firestore],
  );
  const systemSettingsRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system', 'settings') : null),
    [firestore],
  );

  const { data: globalSetting, isLoading: isLoadingGlobal } = useDoc<CampusSetting>(globalSettingsRef);
  const { data: systemSetting, isLoading: isLoadingSystem } = useDoc<SystemSettings>(systemSettingsRef);

  useEffect(() => {
    if (globalSetting) {
      setGroupSidebarMenus(globalSetting.groupSidebarMenus !== false);
      setShowUnitActivityMenu(globalSetting.showUnitActivityMenu !== false);
      setShowVisitorLogbookMenu(globalSetting.showVisitorLogbookMenu !== false);
      setShowFiamoMonitoringMenu(globalSetting.showFiamoMonitoringMenu !== false);
      setHiddenRoutes(
        Array.isArray(globalSetting.hiddenSidebarRoutes)
          ? globalSetting.hiddenSidebarRoutes.filter((r) => r !== '/settings')
          : [],
      );
    }
  }, [globalSetting]);

  useEffect(() => {
    if (systemSetting) {
      setHideNewSubmissionButton(Boolean(systemSetting.hideNewSubmissionButton));
    }
  }, [systemSetting]);

  const isMenuVisible = (item: SidebarMenuItemConfig): boolean => {
    if (item.locked) return true;
    if (item.legacyToggleKey === 'showUnitActivityMenu') return showUnitActivityMenu;
    if (item.legacyToggleKey === 'showVisitorLogbookMenu') return showVisitorLogbookMenu;
    if (item.legacyToggleKey === 'showFiamoMonitoringMenu') return showFiamoMonitoringMenu;
    return !hiddenRoutes.includes(item.href);
  };

  const setMenuVisible = (item: SidebarMenuItemConfig, visible: boolean) => {
    if (item.locked) return;
    if (item.legacyToggleKey === 'showUnitActivityMenu') {
      setShowUnitActivityMenu(visible);
      return;
    }
    if (item.legacyToggleKey === 'showVisitorLogbookMenu') {
      setShowVisitorLogbookMenu(visible);
      return;
    }
    if (item.legacyToggleKey === 'showFiamoMonitoringMenu') {
      setShowFiamoMonitoringMenu(visible);
      return;
    }
    setHiddenRoutes((prev) => {
      if (visible) return prev.filter((r) => r !== item.href);
      return prev.includes(item.href) ? prev : [...prev, item.href];
    });
  };

  const handleShowAllMenus = () => {
    setShowUnitActivityMenu(true);
    setShowVisitorLogbookMenu(true);
    setShowFiamoMonitoringMenu(true);
    setHiddenRoutes([]);
  };

  const handleSave = async () => {
    if (!firestore || !globalSettingsRef || !systemSettingsRef || !isAdmin) return;
    setIsSaving(true);
    try {
      const cleanedHidden = hiddenRoutes.filter((r) => r !== '/settings');
      await Promise.all([
        setDoc(
          globalSettingsRef,
          {
            groupSidebarMenus,
            showUnitActivityMenu,
            showVisitorLogbookMenu,
            showFiamoMonitoringMenu,
            hiddenSidebarRoutes: cleanedHidden,
            sidebarMenusUpdatedAt: serverTimestamp(),
            sidebarMenusUpdatedBy: userProfile?.id || 'admin',
          },
          { merge: true },
        ),
        setDoc(
          systemSettingsRef,
          {
            hideNewSubmissionButton,
            updatedAt: serverTimestamp(),
            updatedBy: userProfile?.id || 'admin',
          },
          { merge: true },
        ),
      ]);

      toast({
        title: 'Sidebar & Menu Settings Saved',
        description: 'All sidebar layout, menu visibility, and action button toggles have been updated in real time.',
      });
    } catch (error: any) {
      console.error('Failed to save sidebar menu settings:', error);
      toast({
        title: 'Save Failed',
        description: error?.message || 'Could not update sidebar menu settings.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const isLoading = isLoadingGlobal || isLoadingSystem;
  const visibleCount = SIDEBAR_MENU_ITEMS.filter((item) => isMenuVisible(item)).length;
  const hiddenCount = SIDEBAR_MENU_ITEMS.length - visibleCount;

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading sidebar menu settings...
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-sm border border-border">
      <CardHeader className="border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            Sidebar &amp; Menu Controls
          </CardTitle>
          <CardDescription className="text-xs">
            Single centralized area for every sidebar layout toggle, menu visibility switch, and navigation button
            override across the entire portal.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="text-[10px] font-bold">
            <Eye className="h-3 w-3 mr-1" /> {visibleCount} Visible
          </Badge>
          {hiddenCount > 0 && (
            <Badge variant="secondary" className="text-[10px] font-bold">
              {hiddenCount} Hidden
            </Badge>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[10px] font-bold uppercase tracking-wider gap-1.5"
            onClick={handleShowAllMenus}
            disabled={hiddenCount === 0 || !isAdmin}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Show All
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-6 space-y-6">
        {/* 1. Layout & Navigation Button Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="central-group-sidebar-toggle" className="text-xs font-black uppercase tracking-tight">
                Group Sidebar Menus
              </Label>
              <Switch
                id="central-group-sidebar-toggle"
                checked={groupSidebarMenus}
                onCheckedChange={setGroupSidebarMenus}
                disabled={!isAdmin}
              />
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Organizes sidebar links under collapsible headings (Overview, Daily Operations, Quality &amp; Compliance,
              Monitoring, Institutional Programs, Administration). Turn off for a flat list.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <Label
                htmlFor="central-hide-new-sub-toggle"
                className="text-xs font-black uppercase tracking-tight flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Redirect &ldquo;New Submission&rdquo; to Guided Wizard
              </Label>
              <Switch
                id="central-hide-new-sub-toggle"
                checked={hideNewSubmissionButton}
                onCheckedChange={setHideNewSubmissionButton}
                disabled={!isAdmin}
              />
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed flex items-start gap-1.5">
              {hideNewSubmissionButton ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <LinkIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
              )}
              <span>
                {hideNewSubmissionButton
                  ? 'Active: EOMS Submission Hub button redirects directly to the Guided Compliance Wizard (/operational-plan?tab=wizard).'
                  : 'Off: Standard New Submission button is shown in the EOMS Submission Hub.'}
              </span>
            </p>
          </div>
        </div>

        {/* 2. Individual Menu Visibility Toggles by Sidebar Section */}
        <div className="space-y-5">
          {SIDEBAR_MENU_GROUPS.map((group) => {
            const items = SIDEBAR_MENU_ITEMS.filter((i) => i.groupId === group.id);
            return (
              <div key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-border pb-1.5">
                  <h4 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                    {group.label}
                  </h4>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {items.filter((i) => isMenuVisible(i)).length} / {items.length} visible
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {items.map((item) => {
                    const visible = isMenuVisible(item);
                    const switchId = `sidebar-toggle-${item.href.replace(/[^a-z0-9]/gi, '-')}`;
                    return (
                      <div
                        key={item.href}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <Label
                            htmlFor={switchId}
                            className="text-xs font-bold text-foreground cursor-pointer flex items-center gap-1.5 truncate"
                          >
                            {item.locked && <Lock className="h-3 w-3 text-muted-foreground shrink-0" />}
                            <span className="truncate">{item.label}</span>
                          </Label>
                          <span className="block font-mono text-[10px] text-muted-foreground truncate">
                            {item.href}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge
                            variant={item.locked ? 'secondary' : visible ? 'default' : 'outline'}
                            className="text-[9px] uppercase"
                          >
                            {item.locked ? 'Locked' : visible ? 'On' : 'Off'}
                          </Badge>
                          <Switch
                            id={switchId}
                            checked={visible}
                            onCheckedChange={(checked) => setMenuVisible(item, checked)}
                            disabled={item.locked || !isAdmin}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>

      <CardFooter className="border-t border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
        <p className="text-[11px] text-muted-foreground">
          Changes apply immediately across the sidebar for all users once saved. <strong>Settings</strong> is locked on
          to prevent admin lockout.
        </p>
        <Button onClick={handleSave} disabled={isSaving || !isAdmin} className="gap-2 font-bold">
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Save Menu Settings
        </Button>
      </CardFooter>
    </Card>
  );
}
