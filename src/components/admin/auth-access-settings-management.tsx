'use client';

import { useEffect, useState } from 'react';
import { useFirestore, useDoc, useMemoFirebase, useUser } from '@/firebase';
import { doc, serverTimestamp, setDoc } from '@/firebase/firestore-wrapper';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { BadgeCheck, Globe, KeyRound, Loader2, Lock, Mail, Save, ShieldCheck } from 'lucide-react';
import type { SystemSettings } from '@/lib/types';
import { DPO_CONTACT_EMAIL, getAuthMethodModeLabel, normalizeAuthAccessPolicy } from '@/lib/login-security';

export function AuthAccessSettingsManagement() {
  const firestore = useFirestore();
  const { userProfile } = useUser();
  const { toast } = useToast();

  const settingsRef = useMemoFirebase(() => (firestore ? doc(firestore, 'system', 'settings') : null), [firestore]);
  const { data: settings, isLoading } = useDoc<SystemSettings>(settingsRef);

  const [enableEmailPasswordLogin, setEnableEmailPasswordLogin] = useState(true);
  const [enableGoogleLogin, setEnableGoogleLogin] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      const policy = normalizeAuthAccessPolicy(settings);
      setEnableEmailPasswordLogin(policy.enableEmailPasswordLogin);
      setEnableGoogleLogin(policy.enableGoogleLogin);
    }
  }, [settings]);

  const handleToggleEmailLogin = (checked: boolean) => {
    if (!checked && !enableGoogleLogin) {
      toast({
        title: 'Cannot Disable Both Methods',
        description: 'At least one sign-in method must stay enabled.',
        variant: 'destructive',
      });
      return;
    }
    setEnableEmailPasswordLogin(checked);
  };

  const handleToggleGoogleLogin = (checked: boolean) => {
    if (!checked && !enableEmailPasswordLogin) {
      toast({
        title: 'Cannot Disable Both Methods',
        description: 'At least one sign-in method must stay enabled.',
        variant: 'destructive',
      });
      return;
    }
    setEnableGoogleLogin(checked);
  };

  const handleSave = async () => {
    if (!firestore) return;
    if (!enableEmailPasswordLogin && !enableGoogleLogin) {
      toast({
        title: 'Invalid Sign-In Configuration',
        description: 'At least one sign-in method must stay enabled.',
        variant: 'destructive',
      });
      return;
    }
    setIsSaving(true);
    try {
      await setDoc(
        doc(firestore, 'system', 'settings'),
        {
          enableEmailPasswordLogin,
          enableGoogleLogin,
          allowExternalGoogleAccounts: false,
          allowRegisteredExternalEmails: false,
          updatedAt: serverTimestamp(),
          updatedBy: userProfile?.id || 'admin',
        },
        { merge: true },
      );
      const methodLabel = getAuthMethodModeLabel({ enableEmailPasswordLogin, enableGoogleLogin });
      toast({
        title: 'Sign-in Access Policy Saved',
        description: `Methods: ${methodLabel}. Strictly restricted to official @rsu.edu.ph accounts.`,
      });
    } catch (error) {
      console.error('Failed to save sign-in access policy:', error);
      toast({
        title: 'Save Failed',
        description: 'Could not update the sign-in access policy. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const methodModeLabel = getAuthMethodModeLabel({ enableEmailPasswordLogin, enableGoogleLogin });
  const policyLabel = 'Institutional @rsu.edu.ph only';

  return (
    <Card className="border-primary/20 shadow-xs">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base font-black uppercase tracking-tight">Sign-in Access Policy</CardTitle>
              <CardDescription className="text-xs">
                Control which sign-in methods and email domains can enter the system.
              </CardDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Badge variant="secondary" className="text-[10px] font-black uppercase tracking-wider">
              Methods: {methodModeLabel}
            </Badge>
            <Badge variant="outline" className="text-[10px] font-black uppercase tracking-wider">
              Domain: {policyLabel}
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Sign-in Methods</p>

          <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
            <div className="flex gap-3">
              <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Lock className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold">Enable Email &amp; Password Login</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  When OFF, the email and password form is hidden and users can sign in using Google Sign-In only.
                </p>
              </div>
            </div>
            <Switch
              checked={enableEmailPasswordLogin}
              onCheckedChange={handleToggleEmailLogin}
              disabled={isLoading || isSaving}
              aria-label="Enable Email and Password login"
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
            <div className="flex gap-3">
              <div className="h-9 w-9 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Globe className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold">Enable Google Sign-In</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Allows users to sign in and enroll using their Google account. Turn OFF to restrict login to Email
                  &amp; Password only.
                </p>
              </div>
            </div>
            <Switch
              checked={enableGoogleLogin}
              onCheckedChange={handleToggleGoogleLogin}
              disabled={isLoading || isSaving}
              aria-label="Enable Google Sign-In"
            />
          </div>
        </div>

        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground pt-1">Domain Restrictions</p>
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Mail className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold">Strict Institutional Domain Lock (@rsu.edu.ph)</p>
              <Badge variant="secondary" className="text-[10px] font-bold uppercase">
                Enforced
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Only official <strong>@rsu.edu.ph</strong> email addresses (plus the bootstrap system administrator) are
              permitted to register, sign in, or maintain active sessions — including previously registered accounts.
              Personnel without an official RSU email must visit or contact the <strong>Data Privacy Office</strong> (
              <span className="font-semibold text-foreground">{DPO_CONTACT_EMAIL}</span>) to request an institutional
              email account.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg bg-muted/50 p-3 text-[11px] text-muted-foreground">
          <KeyRound className="h-4 w-4 shrink-0 text-primary" />
          <p className="leading-relaxed">
            Saving this policy also clears any legacy external-domain exceptions in <code>system/settings</code>.
          </p>
        </div>
      </CardContent>

      <CardFooter className="border-t bg-muted/20 px-6 py-4 flex items-center justify-between gap-3">
        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
          <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
          Enforced at sign-in for Google and email/password authentication.
        </p>
        <Button onClick={handleSave} disabled={isSaving || isLoading} size="sm" className="gap-2">
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Policy
        </Button>
      </CardFooter>
    </Card>
  );
}
