'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { useUser, useFirestore } from '@/firebase';
import { collection, addDoc, serverTimestamp, doc, updateDoc, arrayUnion } from '@/firebase/firestore-wrapper';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2,
  PlusCircle,
  Trash2,
  Download,
  ShieldCheck,
  Link as LinkIcon,
  FileText,
  Send,
  ChevronRight,
  CheckCircle2,
  Info,
  FilePlus,
  LayoutList,
  AlertCircle,
  Gavel,
  ClipboardCheck,
  MessageSquare,
  Printer,
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { DrfDetails, UnitFormRequest, UnitFormRequestStatus } from '@/lib/types';
import { printDrfForm } from './drf-print-template';
import { StepSlide } from '@/components/motion/motion-primitives';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Label } from '../ui/label';
import { getOfficialServerTime } from '@/lib/actions';
import { format } from 'date-fns';
import { createTrackingHistoryEntry } from '@/lib/tracking-history';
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

interface FormRegistrationDialogProps {
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  unit: { id: string; name: string; category: string; isShared?: boolean };
  request?: UnitFormRequest | null;
  isInline?: boolean;
  onSuccess?: () => void;
}

const drfDetailsSchema = z.object({
  documentNo: z.string().trim().min(1, 'Document No. is required.'),
  documentTitle: z.string().trim().min(1, 'Document Title is required.'),
  documentType: z.enum(['new', 'revision']).default('new'),
  revisionNo: z.string().optional(),
  revisionScope: z.enum(['complete', 'partial']).optional(),
  numberOfPages: z.string().trim().min(1, 'Number of pages is required.'),
  unitOffice: z.string().trim().min(1, 'Unit / Office is required.'),
  preparedBy: z.string().trim().min(1, 'Prepared by is required.'),
  approvedByUnitHead: z.string().optional(),
  purpose: z.string().trim().min(1, 'Purpose is required.'),
});

const formRequestSchema = z
  .object({
    scannedRegistrationFormLink: z.string().optional().default(''),
    isDraft: z.boolean().default(false),
    drfDetails: drfDetailsSchema,
    requestedForms: z
      .array(
        z.object({
          name: z.string().min(1, 'Title is required'),
          code: z.string().min(1, 'Code is required'),
          link: z.string().url('Invalid Google Drive link for this form'),
          revision: z.string().min(1, 'Revision is required'),
        }),
      )
      .min(1, 'Please register at least one form in this request.'),
  })
  .superRefine((data, ctx) => {
    if (!data.isDraft) {
      const link = (data.scannedRegistrationFormLink || '').trim();
      if (!/^https?:\/\//i.test(link)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scannedRegistrationFormLink'],
          message: 'Please provide a valid Google Drive link for the signed DRF.',
        });
      }
    }
    if (data.drfDetails.documentType === 'revision' && !data.drfDetails.revisionNo?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['drfDetails', 'revisionNo'],
        message: 'Rev. No. is required for revisions.',
      });
    }
  });

export function FormRegistrationDialog({
  isOpen = false,
  onOpenChange,
  unit,
  request,
  isInline = false,
  onSuccess,
}: FormRegistrationDialogProps) {
  const { userProfile, userRole } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [step, setStep] = useState(1);
  const [stepDirection, setStepDirection] = useState(1);
  const [lockedStep, setLockedStep] = useState(1);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const defaultPreparedBy = useMemo(() => {
    if (!userProfile) return '';
    return `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || userProfile.email || '';
  }, [userProfile]);

  const buildDefaultDrf = (overrides?: Partial<DrfDetails>): DrfDetails => ({
    documentNo: overrides?.documentNo ?? '',
    documentTitle: overrides?.documentTitle ?? '',
    documentType: overrides?.documentType ?? 'new',
    revisionNo: overrides?.revisionNo ?? '',
    revisionScope: overrides?.revisionScope ?? 'partial',
    numberOfPages: overrides?.numberOfPages ?? '',
    unitOffice: overrides?.unitOffice ?? (unit?.name || ''),
    preparedBy: overrides?.preparedBy ?? defaultPreparedBy,
    approvedByUnitHead: overrides?.approvedByUnitHead ?? '',
    purpose: overrides?.purpose ?? '',
  });

  const form = useForm<z.infer<typeof formRequestSchema>>({
    resolver: zodResolver(formRequestSchema),
    defaultValues: {
      scannedRegistrationFormLink: '',
      isDraft: false,
      drfDetails: buildDefaultDrf(),
      requestedForms: [{ name: '', code: '', link: '', revision: '00' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'requestedForms',
  });

  // Reactive field watching for step-based validation
  const isDraftValue = useWatch({ control: form.control, name: 'isDraft' });
  const drfLink = useWatch({ control: form.control, name: 'scannedRegistrationFormLink' });
  const drfDetailsValue = useWatch({ control: form.control, name: 'drfDetails' });
  const formsList = useWatch({ control: form.control, name: 'requestedForms' });

  // Helper for checking if link is valid Google Drive or Docs link
  const isValidGoogleUrl = (url?: string) => {
    if (!url) return false;
    const trimmed = url.trim();
    if (!trimmed) return false;
    return /^https?:\/\/(drive|docs)\.google\.com\//i.test(trimmed) || /^https?:\/\//i.test(trimmed);
  };

  const isDrfFormComplete = useMemo(() => {
    const d = drfDetailsValue;
    if (!d) return false;
    const hasCore =
      Boolean(d.documentNo?.trim()) &&
      Boolean(d.documentTitle?.trim()) &&
      Boolean(d.numberOfPages?.trim()) &&
      Boolean(d.unitOffice?.trim()) &&
      Boolean(d.preparedBy?.trim()) &&
      Boolean(d.purpose?.trim());
    if (!hasCore) return false;
    if (d.documentType === 'revision' && !d.revisionNo?.trim()) return false;
    return true;
  }, [drfDetailsValue]);

  // Step Validation Logic - Highly Reactive to change
  const canProceed = useMemo(() => {
    if (step === 1) return isDrfFormComplete;
    if (step === 2) {
      // Scanned DRF link is optional for Drafts, required for Final signed submissions
      const isDrfValid = isDraftValue ? !drfLink?.trim() || isValidGoogleUrl(drfLink) : isValidGoogleUrl(drfLink);

      // Check individual forms
      const isFormsComplete =
        formsList &&
        formsList.length > 0 &&
        formsList.every(
          (f) =>
            f.name?.trim().length > 0 &&
            f.code?.trim().length > 0 &&
            isValidGoogleUrl(f.link) &&
            f.revision?.trim().length > 0,
        );

      return !!isDrfValid && !!isFormsComplete;
    }
    return true; // Step 3 is just review summary
  }, [step, drfLink, formsList, isDraftValue, isDrfFormComplete]);

  useEffect(() => {
    const active = isInline || isOpen;
    if (active && request) {
      const firstForm = request.requestedForms[0];
      form.reset({
        scannedRegistrationFormLink: request.scannedRegistrationFormLink || '',
        isDraft: request.isDraft ?? false,
        drfDetails: buildDefaultDrf(
          request.drfDetails || {
            documentNo: firstForm?.code || '',
            documentTitle: firstForm?.name || '',
            unitOffice: request.unitName || unit?.name || '',
            preparedBy: request.submitterName || defaultPreparedBy,
          },
        ),
        requestedForms: request.requestedForms.map((f) => ({
          name: f.name,
          code: f.code,
          link: f.link,
          revision: f.revision,
        })),
      });
      setStep(2);
      setLockedStep(2);
    } else if (active && !request) {
      form.reset({
        scannedRegistrationFormLink: '',
        isDraft: false,
        drfDetails: buildDefaultDrf(),
        requestedForms: [{ name: '', code: '', link: '', revision: '00' }],
      });
      setStep(1);
      setLockedStep(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, request, isInline, unit?.id, defaultPreparedBy]);

  const goToStep = (target: number) => {
    if (target <= lockedStep && target >= 1) {
      setStepDirection(target >= step ? 1 : -1);
      setStep(target);
    }
  };

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const hasData =
        form.getValues('scannedRegistrationFormLink') ||
        form.getValues('requestedForms')?.some((f) => f.name || f.code);
      if (hasData && step > 1) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [step, form]);

  const handleFinalSubmit = async () => {
    const values = form.getValues();
    if (!firestore || !userProfile || !unit) return;

    setIsSubmitting(true);
    setIsConfirmOpen(false);

    try {
      let phDate: Date;
      try {
        const serverTime = await getOfficialServerTime();
        phDate = new Date(serverTime.iso);
      } catch (e) {
        phDate = new Date();
      }

      const unitCode = unit.isShared ? 'ACAD' : unit.id ? unit.id.substring(0, 8).toUpperCase() : 'UNIT';
      const controlNumber = `RSU-DRF-${unitCode}-${format(phDate, 'yyyyMMdd-HHmm')}`;

      const sanitizedForms = values.requestedForms.map((f) => ({
        name: f.name.trim(),
        code: f.code.trim(),
        link: f.link.trim(),
        revision: f.revision.trim(),
      }));

      const sanitizedDrfDetails: DrfDetails = {
        documentNo: values.drfDetails.documentNo.trim(),
        documentTitle: values.drfDetails.documentTitle.trim(),
        documentType: values.drfDetails.documentType,
        revisionNo: values.drfDetails.documentType === 'revision' ? (values.drfDetails.revisionNo || '').trim() : '',
        revisionScope:
          values.drfDetails.documentType === 'revision' ? values.drfDetails.revisionScope || 'partial' : undefined,
        numberOfPages: values.drfDetails.numberOfPages.trim(),
        unitOffice: values.drfDetails.unitOffice.trim(),
        preparedBy: values.drfDetails.preparedBy.trim(),
        approvedByUnitHead: (values.drfDetails.approvedByUnitHead || '').trim(),
        purpose: values.drfDetails.purpose.trim(),
      };
      // Remove undefined keys so Firestore accepts the object cleanly
      if (sanitizedDrfDetails.revisionScope === undefined) {
        delete sanitizedDrfDetails.revisionScope;
      }

      const trimmedDrfLink = (values.scannedRegistrationFormLink || '').trim();

      if (request) {
        const requestRef = doc(firestore, 'unitFormRequests', request.id);
        await updateDoc(requestRef, {
          scannedRegistrationFormLink: trimmedDrfLink,
          isDraft: values.isDraft,
          drfDetails: sanitizedDrfDetails,
          requestedForms: sanitizedForms,
          status: 'QA Review' as UnitFormRequestStatus,
          updatedAt: serverTimestamp(),
          trackingHistory: arrayUnion(
            createTrackingHistoryEntry({
              action: 'Unit form application resubmitted',
              fromStatus: request.status,
              toStatus: 'QA Review',
              remarks: 'Corrected application resubmitted for QA review.',
              actorId: userProfile.id,
              actorName: `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || userProfile.email,
              actorRole: userRole || 'Unit User',
              unitId: unit.isShared ? 'academic-shared' : unit.id,
            }),
          ),
        });
        toast({ title: 'Request Resubmitted', description: 'Your corrections have been logged.' });
      } else {
        const requestData = {
          scannedRegistrationFormLink: trimmedDrfLink,
          isDraft: values.isDraft,
          drfDetails: sanitizedDrfDetails,
          requestedForms: sanitizedForms,
          unitId: unit.isShared ? 'academic-shared' : unit.id,
          unitName: unit.name,
          campusId: userProfile.campusId || '',
          submitterId: userProfile.id,
          submitterName: `${userProfile.firstName} ${userProfile.lastName}`,
          status: 'QA Review' as UnitFormRequestStatus,
          controlNumber,
          comments: [],
          trackingHistory: [
            createTrackingHistoryEntry({
              action: 'Unit form application submitted',
              toStatus: 'QA Review',
              remarks: 'Application submitted for registration and review.',
              actorId: userProfile.id,
              actorName: `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || userProfile.email,
              actorRole: userRole || 'Unit User',
              unitId: unit.isShared ? 'academic-shared' : unit.id,
            }),
          ],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await addDoc(collection(firestore, 'unitFormRequests'), requestData);
        toast({ title: 'Request Logged', description: `DRF request ${controlNumber} has been sent for review.` });
      }

      if (onSuccess) {
        onSuccess();
      } else if (onOpenChange) {
        onOpenChange(false);
      }
      form.reset();
      setStep(1);
      setLockedStep(1);
    } catch (error) {
      console.error('Form Registration Error:', error);
      toast({
        title: 'Submission Failed',
        description: 'Could not process the registration request.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    form.reset({
      scannedRegistrationFormLink: '',
      isDraft: false,
      drfDetails: buildDefaultDrf(),
      requestedForms: [{ name: '', code: '', link: '', revision: '00' }],
    });
    setStep(1);
    setLockedStep(1);
    if (!isInline && onOpenChange) {
      onOpenChange(false);
    }
  };

  const handlePrintDrf = () => {
    const currentDrf = form.getValues('drfDetails');
    const opened = printDrfForm({
      ...currentDrf,
      unitOffice: currentDrf.unitOffice || unit?.name || '',
      preparedBy: currentDrf.preparedBy || defaultPreparedBy,
      approvedByUnitHead: currentDrf.approvedByUnitHead || '',
    });
    if (!opened) {
      toast({
        title: 'Popup Blocked',
        description: 'Please allow popups for this site so the printable QAO-00-008 form can open.',
        variant: 'destructive',
      });
    }
  };

  const nextStep = () => {
    if (canProceed) {
      if (step === 1) {
        const currentDrf = form.getValues('drfDetails');
        const firstForm = form.getValues('requestedForms.0');
        if (firstForm && !firstForm.code?.trim() && currentDrf.documentNo?.trim()) {
          form.setValue('requestedForms.0.code', currentDrf.documentNo.trim());
        }
        if (firstForm && !firstForm.name?.trim() && currentDrf.documentTitle?.trim()) {
          form.setValue('requestedForms.0.name', currentDrf.documentTitle.trim());
        }
        if (
          firstForm &&
          currentDrf.documentType === 'revision' &&
          currentDrf.revisionNo?.trim() &&
          (firstForm.revision === '00' || !firstForm.revision?.trim())
        ) {
          form.setValue('requestedForms.0.revision', currentDrf.revisionNo.trim());
        }
      }
      const next = Math.min(step + 1, 3);
      setStepDirection(1);
      setLockedStep((prev) => Math.max(prev, next));
      setStep(next);
    } else if (step === 1) {
      const d = form.getValues('drfDetails');
      const missing: string[] = [];
      if (!d.documentNo?.trim()) missing.push('Document No.');
      if (!d.documentTitle?.trim()) missing.push('Document Title');
      if (d.documentType === 'revision' && !d.revisionNo?.trim()) missing.push('Rev. No.');
      if (!d.numberOfPages?.trim()) missing.push('Number of Pages');
      if (!d.unitOffice?.trim()) missing.push('Unit / Office');
      if (!d.preparedBy?.trim()) missing.push('Prepared by');
      if (!d.purpose?.trim()) missing.push('Purpose');
      toast({
        title: 'DRF Details Incomplete',
        description: `Please complete: ${missing.join(', ')}.`,
        variant: 'destructive',
      });
    } else {
      const requiresDrfLink = !isDraftValue;
      const hasInvalidDrfLink = drfLink?.trim() && !isValidGoogleUrl(drfLink);
      if ((requiresDrfLink && (!drfLink || !isValidGoogleUrl(drfLink))) || hasInvalidDrfLink) {
        toast({
          title: 'DRF Link Required',
          description: requiresDrfLink
            ? 'For Final registrations, please provide a valid Google Drive or Docs link for the signed DRF copy.'
            : 'Please provide a valid Google Drive or Docs link, or leave the DRF link blank for a Draft.',
          variant: 'destructive',
        });
      } else if (!formsList || formsList.length === 0) {
        toast({
          title: 'Forms Roster Empty',
          description: 'Please register at least one form in this request.',
          variant: 'destructive',
        });
      } else {
        const incompleteIndex = formsList.findIndex(
          (f) => !f.name?.trim() || !f.code?.trim() || !f.revision?.trim() || !isValidGoogleUrl(f.link),
        );
        if (incompleteIndex !== -1) {
          const itemNum = incompleteIndex + 1;
          const formItem = formsList[incompleteIndex];
          if (!formItem.code?.trim()) {
            toast({
              title: 'Form Details Incomplete',
              description: `Form #${itemNum} is missing a Form Code.`,
              variant: 'destructive',
            });
          } else if (!formItem.name?.trim()) {
            toast({
              title: 'Form Details Incomplete',
              description: `Form #${itemNum} is missing an Official Title.`,
              variant: 'destructive',
            });
          } else if (!formItem.revision?.trim()) {
            toast({
              title: 'Form Details Incomplete',
              description: `Form #${itemNum} is missing a Revision Number.`,
              variant: 'destructive',
            });
          } else if (!isValidGoogleUrl(formItem.link)) {
            toast({
              title: 'Form Link Invalid',
              description: `Form #${itemNum} requires a valid Google Drive or Docs link.`,
              variant: 'destructive',
            });
          } else {
            toast({
              title: 'Step Incomplete',
              description: 'Please fill out all required fields and provide valid Google Drive links.',
              variant: 'destructive',
            });
          }
        } else {
          toast({
            title: 'Step Incomplete',
            description: 'Please fill out all required fields and provide valid Google Drive links.',
            variant: 'destructive',
          });
        }
      }
    }
  };

  const StepGuidance = ({ step, isDraft }: { step: number; isDraft: boolean }) => {
    let content = null;

    if (step === 1) {
      content = isDraft ? (
        <div className="space-y-1">
          <p className="font-black text-blue-800 uppercase text-[10px] tracking-widest">Draft Protocol: Preparation</p>
          <p className="text-[11px] text-blue-700 leading-relaxed">
            Fill out the digital <strong>QAO-00-008</strong> form above. You may print a copy anytime;{' '}
            <strong>signatures and scanned PDF uploads are optional</strong> for preliminary drafts.
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="font-black text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-widest">
            Final Protocol: Preparation
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Fill out the digital <strong>QAO-00-008</strong> form above, click <strong>Print QAO-00-008</strong>, and
            secure official signatures from the Unit Head. <strong>All signatures must be visible</strong> on the
            scanned copy uploaded in Step 2 for Final registration.
          </p>
        </div>
      );
    } else if (step === 2) {
      content = isDraft ? (
        <div className="space-y-1">
          <p className="font-black text-blue-800 uppercase text-[10px] tracking-widest">Draft Protocol: Uploading</p>
          <p className="text-[11px] text-blue-700 leading-relaxed">
            The scanned DRF Google Drive link is <strong>optional for Preliminary Drafts</strong> because your digital
            QAO-00-008 entries are already saved. Paste the links to your working form documents below with
            &ldquo;Viewer&rdquo; or &ldquo;Editor&rdquo; access for the Quality Assurance Office.
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="font-black text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-widest">
            Final Protocol: Uploading
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Upload the signed printed QAO-00-008 (PDF) and the final versions of your forms. Ensure links are set to{' '}
            <strong>&ldquo;Anyone with the link can view&rdquo;</strong> for institutional verification.
          </p>
        </div>
      );
    } else if (step === 3) {
      content = isDraft ? (
        <div className="space-y-1">
          <p className="font-black text-blue-800 uppercase text-[10px] tracking-widest">Draft Protocol: Final Review</p>
          <p className="text-[11px] text-blue-700 leading-relaxed">
            Confirm that you are submitting a <strong>Preliminary Draft</strong>. This will trigger a content check.
            Forms will NOT be enrolled in the roster until a Final submission is made.
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          <p className="font-black text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-widest">
            Final Protocol: Final Review
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Confirm that all signatures are present and all links are accessible. Approval of this request will{' '}
            <strong>officially enroll these forms</strong> into your unit's controlled roster.
          </p>
        </div>
      );
    }

    return (
      <div
        className={cn(
          'mt-10 p-4 rounded-xl border flex items-start gap-4 animate-in fade-in slide-in-from-bottom-2 duration-500',
          isDraft
            ? 'bg-blue-50 border-blue-100'
            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700',
        )}
      >
        {isDraft ? (
          <LayoutList className="h-5 w-5 text-blue-600 mt-0.5 shrink-0" />
        ) : (
          <ShieldCheck className="h-5 w-5 text-primary mt-0.5 shrink-0" />
        )}
        {content}
      </div>
    );
  };

  const renderStep1 = () => (
    <div className="space-y-6 animate-in slide-in-from-left-4 duration-500">
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 uppercase tracking-tight flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
              <FileText className="h-4 w-4" />
            </div>
            1. Prepare Document Registration Form (DRF)
          </h3>
          <div className="flex flex-wrap items-center gap-2 pl-11 sm:pl-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="font-black uppercase text-[10px] tracking-widest h-9"
              onClick={handlePrintDrf}
            >
              <Printer className="mr-2 h-4 w-4" /> Print QAO-00-008
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="font-bold uppercase text-[9px] tracking-wider h-9 text-muted-foreground"
              asChild
            >
              <a
                href="https://drive.google.com/file/d/1yPdJGXQT1yhyXkENhtDHLaIMlxTnHYx3/view?usp=sharing"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" /> Blank Template
              </a>
            </Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed pl-11 font-medium">
          Fill out the official <strong>QAO-00-008</strong> details directly below. You can click{' '}
          <strong>Print QAO-00-008</strong> to generate a ready-to-sign copy. For <strong>Final</strong> submissions,
          secure the Unit Head signature on the printed copy; for <strong>Draft</strong> submissions, signatures and
          scanned uploads are optional.
        </p>

        <Card className="border-primary/20 bg-card shadow-xs ml-0 sm:ml-11">
          <CardContent className="p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b">
              <div>
                <p className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
                  Document Review Request and Registration Form
                </p>
                <p className="text-[10px] text-muted-foreground font-medium">
                  Romblon State University &bull; QAO-00-008 (Rev. 2022-06-15)
                </p>
              </div>
              <Badge variant="outline" className="font-mono text-[10px] font-bold">
                Digital DRF
              </Badge>
            </div>

            {/* Row 1: Document No, Title, Pages */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4">
                <FormField
                  control={form.control}
                  name="drfDetails.documentNo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Document No. *
                      </FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g. QAO-01-001" className="h-10 font-mono text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="md:col-span-6">
                <FormField
                  control={form.control}
                  name="drfDetails.documentTitle"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Document Title *
                      </FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g. Client Satisfaction Survey Form" className="h-10 text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="md:col-span-2">
                <FormField
                  control={form.control}
                  name="drfDetails.numberOfPages"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                        No. of Pages *
                      </FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g. 2" className="h-10 text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Row 2: Type of Document */}
            <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
              <FormField
                control={form.control}
                name="drfDetails.documentType"
                render={({ field }) => (
                  <FormItem className="space-y-2">
                    <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                      Type of Document *
                    </FormLabel>
                    <FormControl>
                      <RadioGroup onValueChange={field.onChange} value={field.value} className="flex flex-wrap gap-6">
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="new" id="drf-type-new" />
                          <Label htmlFor="drf-type-new" className="text-xs font-bold cursor-pointer">
                            New
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="revision" id="drf-type-revision" />
                          <Label htmlFor="drf-type-revision" className="text-xs font-bold cursor-pointer">
                            Revision
                          </Label>
                        </div>
                      </RadioGroup>
                    </FormControl>
                  </FormItem>
                )}
              />

              {drfDetailsValue?.documentType === 'revision' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t">
                  <div className="md:col-span-4">
                    <FormField
                      control={form.control}
                      name="drfDetails.revisionNo"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                            Revision No. *
                          </FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="e.g. 01" className="h-9 font-mono text-xs bg-white" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="md:col-span-8">
                    <FormField
                      control={form.control}
                      name="drfDetails.revisionScope"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                            Revision Scope
                          </FormLabel>
                          <FormControl>
                            <RadioGroup
                              onValueChange={field.onChange}
                              value={field.value || 'partial'}
                              className="flex flex-wrap gap-6 pt-1"
                            >
                              <div className="flex items-center space-x-2">
                                <RadioGroupItem value="complete" id="drf-rev-complete" />
                                <Label htmlFor="drf-rev-complete" className="text-xs font-medium cursor-pointer">
                                  Complete
                                </Label>
                              </div>
                              <div className="flex items-center space-x-2">
                                <RadioGroupItem value="partial" id="drf-rev-partial" />
                                <Label htmlFor="drf-rev-partial" className="text-xs font-medium cursor-pointer">
                                  Partial
                                </Label>
                              </div>
                            </RadioGroup>
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Row 3: Originating Department */}
            <div className="space-y-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-primary">Originating Department</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="drfDetails.unitOffice"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Unit / Office *
                      </FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Originating unit" className="h-10 text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="drfDetails.preparedBy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Prepared by *
                      </FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Full name" className="h-10 text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="drfDetails.approvedByUnitHead"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Approved by (Unit Head)
                      </FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Unit Head name (optional)" className="h-10 text-xs" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Row 4: Purpose */}
            <FormField
              control={form.control}
              name="drfDetails.purpose"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                    Purpose *
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={3}
                      placeholder="State the purpose of this new form or revision request..."
                      className="text-xs resize-y"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="rounded-lg border border-dashed bg-muted/15 px-3.5 py-2.5 text-[11px] text-muted-foreground leading-relaxed">
              Routing sections (<strong>Date Received</strong>, <strong>Execution Date</strong>,{' '}
              <strong>Initial Review</strong>, <strong>Reviewing Unit / Office</strong>,{' '}
              <strong>UDIMO Checking Status</strong>, <strong>OTP Approval</strong>, and <strong>DRRR No.</strong>) are
              left blank on the printed QAO-00-008 copy for physical review, signatures, and control numbering.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-10 animate-in fade-in duration-500">
      <section className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
            <Send className="h-4 w-4" />
          </div>
          <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 uppercase tracking-tight">
            2. Submission Type & Evidence
          </h3>
        </div>

        <div className="pl-11 space-y-6">
          <FormField
            control={form.control}
            name="isDraft"
            render={({ field }) => (
              <FormItem className="space-y-3">
                <FormLabel className="text-[10px] font-black uppercase text-primary">Registration Type</FormLabel>
                <FormControl>
                  <RadioGroup
                    onValueChange={(v) => field.onChange(v === 'true')}
                    value={field.value ? 'true' : 'false'}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    <div
                      className={cn(
                        'flex items-center space-x-2 border p-4 rounded-xl cursor-pointer hover:bg-muted/50',
                        field.value && 'bg-blue-50 border-blue-200 shadow-sm',
                      )}
                    >
                      <RadioGroupItem value="true" id="drf-draft" />
                      <Label htmlFor="drf-draft" className="flex-1 cursor-pointer">
                        <p className="text-sm font-bold flex items-center gap-2">
                          <LayoutList className="h-4 w-4 text-blue-600" /> Preliminary Draft
                        </p>
                        <p className="text-[10px] text-muted-foreground">For content checking. No signatures needed.</p>
                      </Label>
                    </div>
                    <div
                      className={cn(
                        'flex items-center space-x-2 border p-4 rounded-xl cursor-pointer hover:bg-muted/50',
                        !field.value && 'bg-green-50 border-green-200 shadow-sm',
                      )}
                    >
                      <RadioGroupItem value="false" id="drf-final" />
                      <Label htmlFor="drf-final" className="flex-1 cursor-pointer">
                        <p className="text-sm font-bold flex items-center gap-2">
                          <FileText className="h-4 w-4 text-green-600" /> Final Registration
                        </p>
                        <p className="text-[10px] text-muted-foreground">Signed PDF for official enrollment.</p>
                      </Label>
                    </div>
                  </RadioGroup>
                </FormControl>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="scannedRegistrationFormLink"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-300">
                  Google Drive Link: Scanned DRF Document{' '}
                  <span className={isDraftValue ? 'text-blue-600' : 'text-rose-600'}>
                    {isDraftValue ? '(Optional for Drafts)' : '(Required for Final Signed Copy)'}
                  </span>
                </FormLabel>
                <FormControl>
                  <div className="relative">
                    <LinkIcon className="absolute left-3 top-3 h-4 w-4 text-muted-foreground opacity-50" />
                    <Input
                      {...field}
                      placeholder={
                        isDraftValue
                          ? 'Optional — digital QAO-00-008 is already attached'
                          : 'https://drive.google.com/...'
                      }
                      className="pl-9 h-11 border-primary/20 bg-slate-50 dark:bg-slate-800/50 shadow-inner"
                    />
                  </div>
                </FormControl>
                <FormDescription className="text-[11px]">
                  {isDraftValue
                    ? 'You may skip this for Preliminary Drafts and upload the signed QAO-00-008 PDF when submitting your Final Registration.'
                    : 'Upload the scanned copy of your signed QAO-00-008 form to Google Drive and paste the viewable link here.'}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </section>

      <Separator className="ml-11" />

      <section className="space-y-6">
        <div className="flex items-center justify-between pl-11">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <FilePlus className="h-4 w-4" />
            </div>
            <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 uppercase tracking-tight">
              3. Individual Forms Roster
            </h3>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => append({ name: '', code: '', link: '', revision: '00' })}
            className="h-8 font-black text-[10px] uppercase gap-1.5 shadow-sm"
          >
            <PlusCircle className="h-3.5 w-3.5" /> Add Form
          </Button>
        </div>

        <div className="space-y-3 ml-11">
          {fields.map((field, index) => (
            <Card
              key={field.id}
              className="relative group border-primary/10 hover:border-primary/30 transition-all bg-muted/5"
            >
              {fields.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-2 right-2 text-destructive h-7 w-7 hover:bg-destructive/10 hover:text-destructive z-30"
                  onClick={() => remove(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              <CardContent className="p-4 pt-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-3">
                  <FormField
                    control={form.control}
                    name={`requestedForms.${index}.code`}
                    render={({ field: inputField }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase text-muted-foreground">
                          Form Code
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...inputField}
                            placeholder="QAO-01-001"
                            className="h-8 text-[10px] bg-white font-mono"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
                <div className="md:col-span-5">
                  <FormField
                    control={form.control}
                    name={`requestedForms.${index}.name`}
                    render={({ field: inputField }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase text-muted-foreground">
                          Official Title
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...inputField}
                            placeholder="e.g. Daily Activity Log"
                            className="h-8 text-[10px] bg-white"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
                <div className="md:col-span-2">
                  <FormField
                    control={form.control}
                    name={`requestedForms.${index}.revision`}
                    render={({ field: inputField }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase text-muted-foreground">Rev No.</FormLabel>
                        <FormControl>
                          <Input {...inputField} placeholder="00" className="h-8 text-[10px] bg-white" />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
                <div className="md:col-span-2">
                  <FormField
                    control={form.control}
                    name={`requestedForms.${index}.link`}
                    render={({ field: inputField }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase text-muted-foreground">
                          File Link
                        </FormLabel>
                        <FormControl>
                          <Input
                            {...inputField}
                            placeholder="https://drive.google.com/..."
                            className="h-8 text-[10px] bg-white"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );

  const renderStep3 = () => (
    <div className="space-y-8 animate-in slide-in-from-right-4 duration-500">
      <div className="text-center space-y-3 pb-8 border-b">
        <div className="mx-auto h-20 w-20 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shadow-inner">
          <Send className="h-10 w-10" />
        </div>
        <h3 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
          Institutional Review Prep
        </h3>
        <p className="text-sm text-muted-foreground max-w-lg mx-auto font-medium">
          Please verify the summary below. All links must be accessible to the Quality Assurance Office.
        </p>
      </div>

      <div className="space-y-6">
        <div className="p-5 rounded-2xl border bg-muted/20 flex flex-wrap items-center justify-between gap-4 shadow-inner">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-white border border-primary/10 flex items-center justify-center">
              {isDraftValue ? (
                <LayoutList className="h-6 w-6 text-blue-600" />
              ) : (
                <FileText className="h-6 w-6 text-green-600" />
              )}
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">DRF Evidence Status</p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isDraftValue ? 'PRELIMINARY DRAFT (DIGITAL QAO-00-008)' : 'FINAL SIGNED DOCUMENT'}
              </p>
              {drfDetailsValue?.documentNo && (
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    {drfDetailsValue.documentNo}
                  </span>{' '}
                  &bull; {drfDetailsValue.documentTitle || 'Untitled'} ({drfDetailsValue.numberOfPages || '—'} page(s))
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 font-black uppercase text-[9px] tracking-wider"
              onClick={handlePrintDrf}
            >
              <Printer className="h-3.5 w-3.5 mr-1.5" /> Print QAO-00-008
            </Button>
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-1">
            Roster Summary ({fields.length} Items)
          </p>
          <div className="border rounded-2xl overflow-hidden shadow-lg">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                <TableRow>
                  <TableHead className="text-[10px] font-black uppercase py-3 pl-6">Code</TableHead>
                  <TableHead className="text-[10px] font-black uppercase py-3">Official Title</TableHead>
                  <TableHead className="text-right text-[10px] font-black uppercase py-3 pr-6">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.map((f, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono text-[11px] font-black py-4 pl-6 text-primary">
                      {f.code || 'TBA'}
                    </TableCell>
                    <TableCell className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {f.name || 'Untitled Form'}
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <Badge
                        variant="secondary"
                        className="h-5 text-[8px] font-black uppercase bg-primary/5 text-primary"
                      >
                        READY
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  );

  const reviewerFeedbackBanner =
    request?.comments && request.comments.length > 0 ? (
      <div className="bg-rose-50 border-2 border-rose-200/80 rounded-2xl p-4 shadow-sm space-y-2.5 mb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-rose-800">
            <MessageSquare className="h-4 w-4 text-rose-600" />
            <span className="text-[11px] font-black uppercase tracking-wider">Reviewer Findings & Action Items</span>
          </div>
          <Badge variant="outline" className="border-rose-200 text-rose-700 bg-white text-[9px] font-bold">
            {request.comments.length} comment{request.comments.length > 1 ? 's' : ''}
          </Badge>
        </div>
        <div className="space-y-2">
          {request.comments.slice(-2).map((c, i) => (
            <div key={i} className="bg-white p-3 rounded-xl border border-rose-100/80 text-xs space-y-1">
              <p className="italic text-slate-800 leading-relaxed font-medium">
                "{c.text || (c as any).comment || (c as any).message || ''}"
              </p>
              <p className="text-[9px] font-bold text-rose-700 text-right uppercase">
                — {c.authorName || 'Reviewer'} ({c.authorRole || 'QA'})
              </p>
            </div>
          ))}
        </div>
      </div>
    ) : null;

  const wizardFormContent = (
    <Form {...form}>
      <form id="reg-form" onSubmit={(e) => e.preventDefault()} className="h-full flex flex-col">
        {isInline ? (
          <div className="p-6 pb-12 space-y-6">
            {reviewerFeedbackBanner}
            <StepSlide stepKey={step} direction={stepDirection}>
              {step === 1 && renderStep1()}
              {step === 2 && renderStep2()}
              {step === 3 && renderStep3()}
            </StepSlide>
            <div className="px-1">
              <StepGuidance step={step} isDraft={isDraftValue} />
            </div>
          </div>
        ) : (
          <ScrollArea className="flex-1">
            <div className="p-8 pb-12 space-y-6">
              {reviewerFeedbackBanner}
              <StepSlide stepKey={step} direction={stepDirection}>
                {step === 1 && renderStep1()}
                {step === 2 && renderStep2()}
                {step === 3 && renderStep3()}
              </StepSlide>
              <div className="px-1">
                <StepGuidance step={step} isDraft={isDraftValue} />
              </div>
            </div>
          </ScrollArea>
        )}

        <div
          className={cn(
            'p-6 border-t bg-slate-50 dark:bg-slate-800/50 shrink-0 flex items-center justify-between',
            isInline ? 'rounded-b-xl' : '',
          )}
        >
          <button
            type="button"
            className="text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-rose-600 transition-colors"
            onClick={handleReset}
            disabled={isSubmitting}
          >
            {isInline ? 'Reset Form' : 'Discard Request'}
          </button>
          <div className="flex gap-2">
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                className="font-black text-[10px] uppercase h-10 px-6"
                onClick={() => goToStep(step - 1)}
                disabled={isSubmitting}
              >
                Back
              </Button>
            )}
            {step < 3 ? (
              <Button
                type="button"
                onClick={nextStep}
                disabled={isSubmitting}
                className={cn('font-black text-[10px] uppercase h-10 px-8 shadow-md', !canProceed && 'opacity-80')}
              >
                Next Stage <ChevronRight className="ml-1.5 h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => setIsConfirmOpen(true)}
                disabled={isSubmitting}
                className="min-w-[200px] font-black uppercase text-[10px] h-10"
              >
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Submit Application
              </Button>
            )}
          </div>
        </div>
      </form>
    </Form>
  );

  const stepsHeader = (
    <div className="bg-muted/30 px-6 py-2.5 border-b flex flex-wrap items-center gap-4 shrink-0">
      {[1, 2, 3].map((s) => (
        <div key={s} className="flex items-center gap-2 cursor-pointer" onClick={() => goToStep(s)}>
          <div
            className={cn(
              'h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-black transition-colors',
              step === s
                ? 'bg-primary text-white'
                : lockedStep > s
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-200 text-slate-500',
            )}
          >
            {lockedStep > s ? <CheckCircle2 className="h-3 w-3" /> : s}
          </div>
          <span
            className={cn(
              'text-[9px] font-black uppercase tracking-widest',
              step === s ? 'text-primary' : lockedStep > s ? 'text-emerald-600' : 'text-muted-foreground',
            )}
          >
            {s === 1 ? 'Step 1: Prep' : s === 2 ? 'Step 2: Upload' : 'Step 3: Review'}
          </span>
          {s < 3 && <ChevronRight className="h-3 w-3 opacity-20" />}
        </div>
      ))}
    </div>
  );

  return (
    <>
      {isInline ? (
        <div className="flex flex-col w-full bg-white rounded-xl border shadow-sm overflow-hidden animate-in fade-in duration-300">
          <div className="p-6 border-b bg-slate-50 dark:bg-slate-800/50 shrink-0">
            <div className="flex items-center gap-2 text-primary mb-1">
              <ShieldCheck className="h-5 w-5" />
              <span className="text-[10px] font-black uppercase tracking-[0.2em]">Institutional Document Control</span>
            </div>
            <h3 className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-slate-100">
              {request ? 'Edit & Resubmit Request' : 'Form Registration Request'}
            </h3>
            <p className="text-xs text-muted-foreground">
              {request
                ? 'Update your application based on review feedback.'
                : 'Register new or revised controlled forms.'}
            </p>
          </div>
          {stepsHeader}
          <div className="flex-1 bg-white">{wizardFormContent}</div>
        </div>
      ) : (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
          <DialogContent className="max-w-4xl h-[90dvh] flex flex-col p-0 overflow-hidden shadow-2xl border-none">
            <DialogHeader className="p-6 border-b bg-slate-50 dark:bg-slate-800/50 shrink-0">
              <div className="flex items-center gap-2 text-primary mb-1">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">
                  Institutional Document Control
                </span>
              </div>
              <DialogTitle className="text-xl">
                {request ? 'Edit & Resubmit Request' : 'Form Registration Request'}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {request
                  ? 'Update your application based on review feedback.'
                  : 'Register new or revised controlled forms.'}
              </DialogDescription>
            </DialogHeader>
            {stepsHeader}
            <div className="flex-1 overflow-hidden bg-white">{wizardFormContent}</div>
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-primary mb-2">
              <ClipboardCheck className="h-6 w-6" />
              <AlertDialogTitle className="font-black uppercase tracking-tight">
                Institutional Verification
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-sm font-medium leading-relaxed">
              By submitting this application, you certify that:
              <br />
              <br />
              1. All Google Drive links provided are set to <strong>&ldquo;Anyone with the link can view&rdquo;</strong>
              .
              <br />
              2. The DRF (QAO-00-008) is{' '}
              {isDraftValue
                ? 'accurately filled out for preliminary draft review'
                : 'accompanied by the signed and scanned official evidence'}
              .
              <br />
              3. All form codes and titles are accurate as per the Procedure Manual.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="font-bold text-[10px] uppercase">Review Again</AlertDialogCancel>
            <AlertDialogAction onClick={handleFinalSubmit} className="bg-primary font-black text-[10px] uppercase px-8">
              Confirm & Submit Application
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
