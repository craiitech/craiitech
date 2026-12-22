'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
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
import { Textarea } from '@/components/ui/textarea';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, serverTimestamp, writeBatch, collection, arrayUnion } from '@/firebase/firestore-wrapper';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2,
  ShieldCheck,
  MessageSquare,
  ExternalLink,
  Building2,
  History as HistoryIcon,
  User,
  Gavel,
  Undo2,
  Check,
  FileText,
  Hash,
  ChevronRight,
  CheckCircle2,
  Monitor,
  LayoutList,
  AlertTriangle,
  Link as LinkIcon,
  Eye,
  Clock,
  Edit,
  Send,
  Printer,
} from 'lucide-react';
import { printDrfForm } from './drf-print-template';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { UnitFormRequest, UnitFormRequestStatus } from '@/lib/types';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Checkbox } from '../ui/checkbox';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { createTrackingHistoryEntry } from '@/lib/tracking-history';

interface FormRequestReviewDialogProps {
  requestId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onEditClick?: (request: UnitFormRequest) => void;
}

const commentSchema = z.object({
  comment: z.string().min(5, 'Please provide detailed feedback.'),
});

const adminChecklistItems = [
  { id: 'drf-signed', label: 'Is the DRF evidence log signed and complete?' },
  { id: 'code-match', label: 'Do form codes align with the Procedure Manual?' },
  { id: 'link-access', label: 'Are all individual form links public/viewable?' },
  { id: 'rev-correct', label: 'Is the revision history sequence accurate?' },
];

function GDrivePreview({ url, title }: { url?: string; title: string }) {
  if (!url || !/^https?:\/\/(drive|docs)\.google\.com\//i.test(url.trim())) return null;
  const embedUrl = url.replace('/view', '/preview').replace('?usp=sharing', '');
  return (
    <Card className="col-span-full border-primary/10 shadow-md overflow-hidden bg-muted/5 animate-in fade-in slide-in-from-top-4 duration-500">
      <CardHeader className="py-3 px-4 border-b bg-white flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-primary" />
          <CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary">
            Document Evidence Preview: {title}
          </CardTitle>
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </Button>
      </CardHeader>
      <CardContent className="p-0 relative aspect-video bg-white shadow-inner">
        <iframe
          src={embedUrl}
          className="absolute inset-0 w-full h-full border-none"
          allow="autoplay"
          title={`${title} Preview`}
        />
      </CardContent>
    </Card>
  );
}

const getCommentTime = (createdAt: any): number => {
  if (!createdAt) return 0;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt.toDate === 'function') return createdAt.toDate().getTime();
  if (typeof createdAt.seconds === 'number') return createdAt.seconds * 1000;
  if (typeof createdAt._seconds === 'number') return createdAt._seconds * 1000;
  const d = new Date(createdAt);
  return isNaN(d.getTime()) ? 0 : d.getTime();
};

const getFormattedCommentDate = (createdAt: any): string => {
  if (!createdAt) return 'N/A';
  try {
    if (createdAt instanceof Date) {
      return format(createdAt, 'MMM dd, p');
    }
    if (typeof createdAt.toDate === 'function') {
      return format(createdAt.toDate(), 'MMM dd, p');
    }
    if (typeof createdAt.seconds === 'number') {
      return format(new Date(createdAt.seconds * 1000), 'MMM dd, p');
    }
    if (typeof createdAt._seconds === 'number') {
      return format(new Date(createdAt._seconds * 1000), 'MMM dd, p');
    }
    const d = new Date(createdAt);
    if (!isNaN(d.getTime())) {
      return format(d, 'MMM dd, p');
    }
    return 'N/A';
  } catch (e) {
    console.error('Error formatting comment date:', e);
    return 'N/A';
  }
};

export function FormRequestReviewDialog({
  requestId,
  isOpen,
  onOpenChange,
  onEditClick,
}: FormRequestReviewDialogProps) {
  const { userProfile, isAdmin, userRole } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'actions' | 'history'>('actions');
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeFormPreview, setActiveFormPreview] = useState<{ name: string; link: string } | null>(null);
  const [adminChecklist, setAdminChecklist] = useState<Record<string, boolean>>({});
  const [presidentialLink, setPresidentialLink] = useState('');
  const [discussionComment, setDiscussionComment] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  const requestRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'unitFormRequests', requestId) : null),
    [firestore, requestId],
  );
  const { data: request, isLoading } = useDoc<UnitFormRequest>(requestRef);

  const latestComment = useMemo(() => {
    if (!request?.comments?.length) return null;
    return [...request.comments].sort((a, b) => getCommentTime(b.createdAt) - getCommentTime(a.createdAt))[0];
  }, [request?.comments]);

  const handlePostDiscussionComment = async () => {
    if (!firestore || !request || !userProfile || !discussionComment.trim()) return;
    setIsPostingComment(true);
    try {
      const reqDocRef = doc(firestore, 'unitFormRequests', request.id);
      const authorFullName =
        `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || userProfile.email || 'User';
      const authorRoleLabel = isAdmin ? userRole || 'Quality Assurance' : userRole || 'Requesting Unit';

      await updateDoc(reqDocRef, {
        comments: arrayUnion({
          text: discussionComment.trim(),
          authorId: userProfile.id,
          authorName: authorFullName,
          authorRole: authorRoleLabel,
          createdAt: new Date(),
        }),
        trackingHistory: arrayUnion(
          createTrackingHistoryEntry({
            action: 'Discussion comment added',
            status: request.status,
            remarks: discussionComment.trim(),
            actorId: userProfile.id,
            actorName: authorFullName,
            actorRole: authorRoleLabel,
            unitId: request.unitId,
          }),
        ),
        updatedAt: serverTimestamp(),
      });
      setDiscussionComment('');
      toast({ title: 'Comment Posted', description: 'Your message has been added to the discussion.' });
    } catch (e) {
      toast({ title: 'Failed to Post', description: 'Could not submit comment.', variant: 'destructive' });
    } finally {
      setIsPostingComment(false);
    }
  };

  const form = useForm<z.infer<typeof commentSchema>>({
    resolver: zodResolver(commentSchema),
    defaultValues: { comment: '' },
  });

  useEffect(() => {
    if (isOpen) {
      form.reset({ comment: '' });
      setAdminChecklist({});
      setDiscussionComment('');
      setActiveTab('actions');
    }
  }, [isOpen, requestId, form]);

  useEffect(() => {
    if (request?.presidentialApprovalLink) {
      setPresidentialLink(request.presidentialApprovalLink);
    } else {
      setPresidentialLink('');
    }
  }, [request]);

  const isChecklistComplete = useMemo(() => {
    if (!request) return false;
    if (request.isDraft) return true;
    return adminChecklistItems.every((item) => adminChecklist[item.id] === true);
  }, [adminChecklist, request]);

  const handleToggleChecklist = (id: string) => {
    setAdminChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleUpdateStatus = async (newStatus: UnitFormRequestStatus, commentText?: string) => {
    if (!firestore || !request || !userProfile || !isAdmin) return;
    setIsProcessing(true);
    try {
      const batch = writeBatch(firestore);
      const reqDocRef = doc(firestore, 'unitFormRequests', request.id);

      const updateData: any = {
        status: newStatus,
        updatedAt: serverTimestamp(),
        trackingHistory: arrayUnion(
          createTrackingHistoryEntry({
            action: 'Unit form application status updated',
            fromStatus: request.status,
            toStatus: newStatus,
            remarks: commentText?.trim() || `Application status changed to ${newStatus}.`,
            actorId: userProfile.id,
            actorName: `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || userProfile.email,
            actorRole: userRole || 'Administrator',
            unitId: request.unitId,
          }),
        ),
      };

      if (commentText) {
        updateData.comments = arrayUnion({
          text: commentText.trim(),
          authorId: userProfile.id,
          authorName: `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() || 'QA Officer',
          authorRole: userRole || 'Admin',
          createdAt: new Date(),
        });
      }

      if (newStatus === 'Approved & Registered' && presidentialLink) {
        updateData.presidentialApprovalLink = presidentialLink;
      }

      batch.update(reqDocRef, updateData);

      if (newStatus === 'Approved & Registered' && !request.isDraft) {
        request.requestedForms.forEach((f) => {
          const formDocRef = doc(collection(firestore, 'unitForms'));
          batch.set(formDocRef, {
            unitId: request.unitId,
            campusId: request.campusId,
            formCode: f.code,
            formName: f.name,
            googleDriveLink: f.link,
            revision: f.revision,
            requestId: request.id,
            createdAt: serverTimestamp(),
          });
        });
      }

      await batch.commit();
      form.reset({ comment: '' });
      setAdminChecklist({});
      toast({ title: 'Decision Logged', description: `Request status transitioned to ${newStatus}.` });
      onOpenChange(false);
    } catch (error) {
      toast({ title: 'Operation Failed', description: 'Failed to update request state.', variant: 'destructive' });
    } finally {
      setIsProcessing(false);
    }
  };

  const getEmbedUrl = (url: string) => url.replace('/view', '/preview').replace('?usp=sharing', '');

  const isAwaitingPresident = request?.status === 'Endorsement for Approval';

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-7xl h-[92dvh] flex flex-col p-0 overflow-hidden shadow-2xl border-none">
        <DialogHeader className="p-6 border-b bg-slate-50 dark:bg-slate-800/50 shrink-0">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-primary mb-1">
                <Gavel className="h-5 w-5" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">Institutional Oversight panel</span>
              </div>
              <div className="flex items-center gap-3">
                <DialogTitle className="text-xl font-bold uppercase tracking-tight">
                  {request?.isDraft ? 'Preliminary Draft Content Audit' : 'Final Form Registration Verification'}
                </DialogTitle>
                {request?.isDraft && (
                  <Badge className="bg-blue-600 text-white border-none h-5 px-2 text-[9px] font-black uppercase shadow-sm">
                    DRAFT REVIEW MODE
                  </Badge>
                )}
              </div>
              <p className="text-[10px] font-black font-mono text-muted-foreground tracking-tighter uppercase">
                {request?.controlNumber || (isLoading ? '...' : `REQ-${requestId.substring(0, 8)}`)}
              </p>
            </div>
            {request && (
              <Badge className="h-8 px-5 font-black uppercase text-[10px] tracking-widest bg-primary text-white border-none shadow-md">
                {request.status}
              </Badge>
            )}
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="flex-1 flex items-center justify-center bg-white">
            <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
          </div>
        ) : request ? (
          <div className="flex-1 flex overflow-hidden bg-white">
            <div className="flex-1 border-r flex flex-col min-w-0">
              <ScrollArea className="flex-1">
                <div className="p-8 space-y-10">
                  <section className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-muted/20 p-5 rounded-2xl border border-primary/5">
                    <div>
                      <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">
                        Requesting Unit
                      </p>
                      <p className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-primary opacity-40" />
                        {request.unitName}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">
                        Institutional Submitter
                      </p>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <User className="h-3.5 w-3.5 text-primary opacity-40" />
                        {request.submitterName}
                      </p>
                    </div>
                  </section>

                  <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4" /> 1. Registration Evidence (DRF QAO-00-008)
                      </h4>
                      {request.drfDetails && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 font-black uppercase text-[9px] tracking-wider"
                          onClick={() => {
                            const opened = printDrfForm(request.drfDetails!);
                            if (!opened) {
                              toast({
                                title: 'Popup Blocked',
                                description: 'Please allow popups for this site to print QAO-00-008.',
                                variant: 'destructive',
                              });
                            }
                          }}
                        >
                          <Printer className="h-3.5 w-3.5 mr-1.5" /> Print QAO-00-008
                        </Button>
                      )}
                    </div>

                    {request.drfDetails && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 rounded-xl border bg-slate-50/70 dark:bg-slate-800/40 p-4 text-xs">
                        <div>
                          <p className="text-[9px] font-black uppercase text-muted-foreground">Document No.</p>
                          <p className="font-mono font-bold">{request.drfDetails.documentNo || 'N/A'}</p>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-2">
                          <p className="text-[9px] font-black uppercase text-muted-foreground">Document Title</p>
                          <p className="font-bold">{request.drfDetails.documentTitle || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-black uppercase text-muted-foreground">Type of Document</p>
                          <p className="font-semibold">
                            {request.drfDetails.documentType === 'revision'
                              ? `Revision (Rev. ${request.drfDetails.revisionNo || 'N/A'}${request.drfDetails.revisionScope ? ` · ${request.drfDetails.revisionScope}` : ''})`
                              : 'New'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9px] font-black uppercase text-muted-foreground">Number of Pages</p>
                          <p className="font-semibold">{request.drfDetails.numberOfPages || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-[9px] font-black uppercase text-muted-foreground">Unit Head Approval</p>
                          <p className="font-semibold">{request.drfDetails.approvedByUnitHead || 'To be signed'}</p>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                          <p className="text-[9px] font-black uppercase text-muted-foreground">Purpose</p>
                          <p className="whitespace-pre-wrap">{request.drfDetails.purpose || 'N/A'}</p>
                        </div>
                      </div>
                    )}

                    {request.scannedRegistrationFormLink ? (
                      <div className="aspect-video w-full rounded-2xl border-2 border-slate-100 dark:border-slate-700 bg-muted overflow-hidden shadow-inner relative group">
                        <iframe
                          src={getEmbedUrl(request.scannedRegistrationFormLink)}
                          className="absolute inset-0 w-full h-full border-none bg-white"
                          allow="autoplay"
                          title="DRF Evidence Preview"
                        />
                        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button size="sm" className="h-8 font-black uppercase text-[9px] shadow-lg" asChild>
                            <a href={request.scannedRegistrationFormLink} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Full Source
                            </a>
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-800">
                        No scanned DRF PDF was attached for this preliminary draft. Use the digital QAO-00-008 summary
                        above or click <strong>Print QAO-00-008</strong> to generate the official form copy.
                      </div>
                    )}
                  </section>

                  <Separator />

                  <section className="space-y-4">
                    <div className="flex items-center justify-between border-b pb-2">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                        <FileText className="h-4 w-4" /> 2. Individual Form Analysis
                      </h4>
                      <p className="text-[9px] font-bold text-muted-foreground italic">
                        Click code to inspect specific form content
                      </p>
                    </div>
                    <div className="border rounded-2xl overflow-hidden shadow-md">
                      <Table>
                        <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                          <TableRow>
                            <TableHead className="text-[10px] font-black uppercase w-[150px] pl-6">Code</TableHead>
                            <TableHead className="text-[10px] font-black uppercase">Official Title</TableHead>
                            <TableHead className="text-[10px] font-black uppercase text-center w-[80px]">
                              Rev.
                            </TableHead>
                            <TableHead className="text-right text-[10px] font-black uppercase pr-6 w-[80px]">
                              Action
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {request.requestedForms.map((f, i) => (
                            <TableRow
                              key={i}
                              className={cn(
                                'transition-colors cursor-pointer group',
                                activeFormPreview?.link === f.link ? 'bg-primary/5' : 'hover:bg-muted/20',
                              )}
                              onClick={() => setActiveFormPreview({ name: f.name, link: f.link })}
                            >
                              <TableCell className="pl-6">
                                <span className="font-mono text-[10px] font-black text-primary uppercase group-hover:underline underline-offset-4 decoration-primary/30">
                                  {f.code}
                                </span>
                              </TableCell>
                              <TableCell className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                {f.name}
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge
                                  variant="outline"
                                  className="h-4 text-[8px] font-black border-primary/20 bg-white"
                                >
                                  Rev {f.revision}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right pr-6">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  asChild
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <a href={f.link} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </section>

                  {activeFormPreview && (
                    <section className="space-y-4 animate-in slide-in-from-top-4 duration-500">
                      <div className="flex items-center justify-between border-b pb-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                          <h4 className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                            Detailed Visual Inspection: {activeFormPreview.name}
                          </h4>
                        </div>
                        <button
                          onClick={() => setActiveFormPreview(null)}
                          className="text-[9px] font-black uppercase text-muted-foreground hover:text-rose-600 transition-colors"
                        >
                          Dismiss Viewer
                        </button>
                      </div>
                      <div className="aspect-[16/10] w-full rounded-2xl border-4 border-emerald-50 bg-muted overflow-hidden shadow-2xl relative group">
                        <iframe
                          src={getEmbedUrl(activeFormPreview.link)}
                          className="absolute inset-0 w-full h-full border-none bg-white"
                          allow="autoplay"
                          title="Form Preview"
                        />
                        <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button size="sm" className="h-8 bg-emerald-600 font-black uppercase text-[9px]" asChild>
                            <a href={activeFormPreview.link} target="_blank" rel="noopener noreferrer">
                              Inspect in GDrive
                            </a>
                          </Button>
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              </ScrollArea>
            </div>

            <div className="w-[400px] flex flex-col bg-slate-50/50 dark:bg-slate-800/50 shrink-0">
              <Tabs
                value={activeTab}
                onValueChange={(val) => setActiveTab(val as 'actions' | 'history')}
                className="flex-1 flex flex-col min-h-0"
              >
                <TabsList className="grid grid-cols-2 bg-white rounded-none border-b shrink-0 h-12">
                  <TabsTrigger value="actions" className="text-[10px] font-black uppercase tracking-widest gap-2">
                    <CheckCircle2 className="h-4 w-4" /> Review Actions
                  </TabsTrigger>
                  <TabsTrigger value="history" className="text-[10px] font-black uppercase tracking-widest gap-2">
                    <HistoryIcon className="h-4 w-4" /> Discussion
                    {request.comments && request.comments.length > 0 && (
                      <Badge
                        variant="secondary"
                        className="ml-1 h-4 px-1.5 text-[8px] font-mono font-bold bg-primary/10 text-primary border border-primary/20"
                      >
                        {request.comments.length}
                      </Badge>
                    )}
                  </TabsTrigger>
                </TabsList>

                <div className="flex-1 overflow-hidden">
                  <TabsContent
                    value="actions"
                    className="h-full m-0 data-[state=active]:flex data-[state=inactive]:hidden flex-col"
                  >
                    <ScrollArea className="flex-1">
                      <div className="p-6 space-y-8">
                        {request.status === 'Approved & Registered' ? (
                          <div className="space-y-6 animate-in slide-in-from-right-4 duration-500">
                            <Alert className="bg-emerald-50 border-emerald-200 shadow-sm">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              <AlertTitle className="text-xs font-black uppercase tracking-tight text-emerald-800">
                                Finalized & Registered
                              </AlertTitle>
                              <AlertDescription className="text-[11px] leading-relaxed font-medium text-emerald-700">
                                This application has been successfully verified, approved, and officially enrolled in
                                the unit's active forms roster.
                              </AlertDescription>
                            </Alert>
                            {request.presidentialApprovalLink && (
                              <div className="space-y-4">
                                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                  Approved DRF Form Evidence
                                </p>
                                <GDrivePreview url={request.presidentialApprovalLink} title="Approved DRF Form" />
                              </div>
                            )}
                            {request.comments && request.comments.length > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-full h-9 text-[10px] font-black uppercase tracking-wider"
                                onClick={() => setActiveTab('history')}
                              >
                                <HistoryIcon className="h-3.5 w-3.5 mr-1.5" />
                                View Discussion History ({request.comments.length})
                              </Button>
                            )}
                          </div>
                        ) : request.status === 'Returned for Correction' ? (
                          <div className="space-y-6 animate-in slide-in-from-right-4 duration-500">
                            <Alert className="bg-rose-50 border-rose-200 shadow-sm">
                              <AlertTriangle className="h-4 w-4 text-rose-600" />
                              <AlertTitle className="text-xs font-black uppercase tracking-tight text-rose-800">
                                Returned for Correction
                              </AlertTitle>
                              <AlertDescription className="text-[11px] leading-relaxed font-medium text-rose-700">
                                {isAdmin
                                  ? 'This request has been returned to the submitting unit for correction. It is currently awaiting their update and resubmission.'
                                  : 'This application has been returned for correction. Please review the official comments and findings below or in the discussion tab, then use the resubmission wizard.'}
                              </AlertDescription>
                            </Alert>

                            {latestComment && (
                              <div className="bg-white border-2 border-rose-100 rounded-2xl p-4 shadow-sm space-y-3">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5 text-rose-800">
                                    <MessageSquare className="h-3.5 w-3.5 text-rose-600" />
                                    <span className="text-[10px] font-black uppercase tracking-wider">
                                      Reviewer Findings & Remarks
                                    </span>
                                  </div>
                                  <span className="text-[8px] font-mono text-muted-foreground">
                                    {getFormattedCommentDate(latestComment.createdAt)}
                                  </span>
                                </div>
                                <div className="p-3 bg-rose-50/50 rounded-xl border border-rose-100">
                                  <p className="text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed whitespace-pre-wrap font-medium">
                                    "
                                    {latestComment.text ||
                                      (latestComment as any).comment ||
                                      (latestComment as any).message ||
                                      ''}
                                    "
                                  </p>
                                  <p className="text-[8px] font-bold text-rose-700 uppercase mt-2 text-right">
                                    — {latestComment.authorName || 'Reviewer'} ({latestComment.authorRole || 'QA'})
                                  </p>
                                </div>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="w-full h-8 text-[9px] font-black uppercase border-rose-200 text-rose-700 hover:bg-rose-50 gap-1.5"
                                  onClick={() => setActiveTab('history')}
                                >
                                  <HistoryIcon className="h-3.5 w-3.5" />
                                  Open Full Discussion ({request.comments.length})
                                </Button>
                              </div>
                            )}

                            {!isAdmin && onEditClick && (
                              <Button
                                type="button"
                                className="w-full h-11 font-black text-[10px] uppercase bg-rose-600 hover:bg-rose-700 text-white gap-2 shadow-xl shadow-rose-200"
                                onClick={() => {
                                  onEditClick(request);
                                  onOpenChange(false);
                                }}
                              >
                                <Edit className="h-4 w-4" /> Edit & Resubmit Wizard
                              </Button>
                            )}
                          </div>
                        ) : request.status === 'Endorsement for Approval' ? (
                          <div className="space-y-6 animate-in slide-in-from-right-4 duration-500">
                            <Alert className="bg-amber-50 border-amber-200 shadow-sm">
                              <Gavel className="h-4 w-4 text-amber-600" />
                              <AlertTitle className="text-xs font-black uppercase tracking-tight text-amber-800">
                                Final Endorsement Action Required
                              </AlertTitle>
                              <AlertDescription className="text-[11px] leading-relaxed font-medium text-amber-700">
                                {isAdmin
                                  ? 'This application has passed QA review and is endorsed for approval. To complete the **Official Registration**, please provide the Google Drive link of the scanned copy of the approved DRF form.'
                                  : 'Your application has passed QA review and is currently awaiting final approval. No further action is required from your unit at this time.'}
                              </AlertDescription>
                            </Alert>

                            {isAdmin && (
                              <div className="space-y-4">
                                <div className="space-y-2">
                                  <Label className="text-[10px] font-black uppercase text-primary flex items-center gap-2">
                                    <LinkIcon className="h-3 w-3" /> Scanned Approved DRF Form Link
                                  </Label>
                                  <Input
                                    value={presidentialLink}
                                    onChange={(e) => setPresidentialLink(e.target.value)}
                                    placeholder="https://drive.google.com/..."
                                    className="bg-white border-primary/20 h-11 font-bold shadow-inner"
                                  />
                                  <p className="text-[9px] text-muted-foreground italic">
                                    Provide the link to the signed and approved DRF document to finalize enrollment.
                                  </p>
                                </div>

                                <GDrivePreview url={presidentialLink} title="Approved DRF Form Proof" />

                                <div className="pt-4 space-y-2">
                                  <Button
                                    type="button"
                                    className="w-full h-12 font-black text-xs uppercase bg-emerald-600 text-white hover:bg-emerald-700 gap-2 shadow-xl shadow-emerald-200"
                                    onClick={() =>
                                      handleUpdateStatus(
                                        'Approved & Registered',
                                        'Approved DRF form verified. Forms officially enrolled in unit roster.',
                                      )
                                    }
                                    disabled={
                                      isProcessing ||
                                      !/^https?:\/\/(drive|docs)\.google\.com\//i.test(presidentialLink.trim())
                                    }
                                  >
                                    <ShieldCheck className="h-5 w-5" /> Finalize
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    className="w-full h-10 font-bold text-[10px] uppercase border-destructive/20 text-destructive hover:bg-destructive/5"
                                    onClick={() =>
                                      handleUpdateStatus(
                                        'Returned for Correction',
                                        'Reverted from endorsement stage for corrective action.',
                                      )
                                    }
                                    disabled={isProcessing}
                                  >
                                    <Undo2 className="h-3.5 w-3.5 mr-2" /> Revert to Unit
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-6">
                            {isAdmin ? (
                              <div className="space-y-6">
                                {request.isDraft ? (
                                  <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl space-y-2">
                                    <div className="flex items-center gap-2 text-blue-800">
                                      <LayoutList className="h-4 w-4" />
                                      <p className="text-[11px] font-black uppercase">Draft Content Audit Mode</p>
                                    </div>
                                    <p className="text-[10px] text-blue-700 leading-relaxed font-medium">
                                      Verify form content, layout, and coding accuracy. Strict compliance checklists and
                                      presidential approvals are bypassed for preliminary draft review.
                                    </p>
                                  </div>
                                ) : (
                                  <div className="space-y-4">
                                    <div className="flex items-center gap-2">
                                      <ShieldCheck className="h-4 w-4 text-primary" />
                                      <h4 className="text-[10px] font-black uppercase tracking-widest text-primary">
                                        Compliance Checklist
                                      </h4>
                                    </div>
                                    <div className="space-y-2">
                                      {adminChecklistItems.map((item) => (
                                        <div
                                          key={item.id}
                                          className="flex items-center gap-3 p-3 rounded-xl border bg-white shadow-sm transition-all hover:border-primary/30 cursor-pointer"
                                          onClick={() => handleToggleChecklist(item.id)}
                                        >
                                          <Checkbox
                                            id={`check-${item.id}`}
                                            checked={adminChecklist[item.id] || false}
                                            onCheckedChange={() => handleToggleChecklist(item.id)}
                                          />
                                          <Label
                                            htmlFor={`check-${item.id}`}
                                            className="text-xs font-medium leading-relaxed cursor-pointer"
                                          >
                                            {item.label}
                                          </Label>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="space-y-4 pt-4 border-t">
                                  <div className="flex items-center gap-2">
                                    <MessageSquare className="h-4 w-4 text-primary" />
                                    <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-300">
                                      Official Findings / Comments
                                    </h4>
                                  </div>
                                  <Form {...form}>
                                    <form className="space-y-4">
                                      <FormField
                                        control={form.control}
                                        name="comment"
                                        render={({ field }) => (
                                          <FormItem>
                                            <FormControl>
                                              <Textarea
                                                {...field}
                                                placeholder="Enter review notes or required changes..."
                                                rows={4}
                                                className="text-xs italic bg-white shadow-inner"
                                              />
                                            </FormControl>
                                            <FormMessage />
                                          </FormItem>
                                        )}
                                      />
                                      {request.isDraft ? (
                                        <div className="grid grid-cols-2 gap-3">
                                          <Button
                                            type="button"
                                            variant="outline"
                                            className="text-destructive font-black h-10 text-[10px] uppercase border-destructive/20 hover:bg-destructive/5 gap-1.5"
                                            onClick={() => {
                                              const c = form.getValues('comment');
                                              if (!c) {
                                                form.setError('comment', {
                                                  type: 'manual',
                                                  message: 'Feedback required for rejection.',
                                                });
                                                return;
                                              }
                                              handleUpdateStatus('Returned for Correction', c);
                                            }}
                                            disabled={isProcessing}
                                          >
                                            <Undo2 className="h-3.5 w-3.5" /> REJECT
                                          </Button>
                                          <Button
                                            type="button"
                                            className="h-10 font-black text-[10px] uppercase bg-emerald-600 text-white hover:bg-emerald-700 gap-1.5 shadow-lg shadow-emerald-200"
                                            onClick={() => {
                                              handleUpdateStatus(
                                                'Approved & Registered',
                                                form.getValues('comment') || 'Draft cleared as satisfactory.',
                                              );
                                            }}
                                            disabled={isProcessing}
                                          >
                                            <Check className="h-3.5 w-3.5" /> CLEAR DRAFT
                                          </Button>
                                        </div>
                                      ) : (
                                        <div className="space-y-3">
                                          <div className="grid grid-cols-1">
                                            <Button
                                              type="button"
                                              variant="outline"
                                              className="text-destructive font-black h-10 text-[10px] uppercase border-destructive/20 hover:bg-destructive/5 gap-1.5"
                                              onClick={() => {
                                                const c = form.getValues('comment');
                                                if (!c) {
                                                  form.setError('comment', {
                                                    type: 'manual',
                                                    message: 'Feedback required for rejection.',
                                                  });
                                                  return;
                                                }
                                                handleUpdateStatus('Returned for Correction', c);
                                              }}
                                              disabled={isProcessing}
                                            >
                                              <Undo2 className="h-3.5 w-3.5" /> REJECT
                                            </Button>
                                          </div>
                                          <Button
                                            type="button"
                                            className="w-full h-11 font-black text-[10px] uppercase bg-amber-500 text-amber-950 hover:bg-amber-600 gap-2 shadow-lg shadow-amber-200"
                                            onClick={() =>
                                              handleUpdateStatus(
                                                'Endorsement for Approval',
                                                form.getValues('comment') ||
                                                  'Review complete. Endorsed for final approval.',
                                              )
                                            }
                                            disabled={isProcessing || !isChecklistComplete}
                                          >
                                            <Monitor className="h-4 w-4" /> Endorse for Final Approval
                                          </Button>
                                        </div>
                                      )}
                                    </form>
                                  </Form>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-6">
                                <div className="py-14 text-center opacity-70">
                                  <Clock className="h-10 w-10 mx-auto mb-3 text-primary opacity-40" />
                                  <p className="text-xs font-bold uppercase tracking-widest text-slate-800 dark:text-slate-200">
                                    Oversight Pending
                                  </p>
                                  <p className="text-[10px] mt-2 italic px-6 text-muted-foreground">
                                    The Quality Assurance Office is currently evaluating this application.
                                  </p>
                                </div>

                                {request.comments && request.comments.length > 0 && (
                                  <div className="bg-white border rounded-2xl p-4 shadow-sm space-y-2.5">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-1.5 text-primary">
                                        <MessageSquare className="h-3.5 w-3.5" />
                                        <span className="text-[10px] font-black uppercase tracking-wider">
                                          Reviewer Notes & Discussion ({request.comments.length})
                                        </span>
                                      </div>
                                    </div>
                                    {latestComment && (
                                      <p className="text-[11px] text-slate-700 dark:text-slate-300 italic line-clamp-3 bg-muted/20 p-2.5 rounded-xl border border-primary/5">
                                        "
                                        {latestComment.text ||
                                          (latestComment as any).comment ||
                                          (latestComment as any).message ||
                                          ''}
                                        "
                                      </p>
                                    )}
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="w-full h-8 text-[9px] font-black uppercase tracking-wider"
                                      onClick={() => setActiveTab('history')}
                                    >
                                      <HistoryIcon className="h-3.5 w-3.5 mr-1.5" />
                                      Open Discussion ({request.comments.length})
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent
                    value="history"
                    className="h-full m-0 data-[state=active]:flex data-[state=inactive]:hidden flex-col overflow-hidden"
                  >
                    <ScrollArea className="flex-1">
                      <div className="p-6 space-y-4">
                        {!isAdmin && request.status === 'Returned for Correction' && onEditClick && (
                          <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-xl flex items-center justify-between gap-3 shadow-sm">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-rose-800">
                                <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                                <span className="text-[10px] font-black uppercase tracking-wider">Action Required</span>
                              </div>
                              <p className="text-[10px] text-rose-700 font-medium">
                                Review the findings below and update your registration.
                              </p>
                            </div>
                            <Button
                              size="sm"
                              className="h-8 font-black text-[9px] uppercase bg-rose-600 hover:bg-rose-700 text-white shrink-0 gap-1.5 shadow-md shadow-rose-200"
                              onClick={() => {
                                onEditClick(request);
                                onOpenChange(false);
                              }}
                            >
                              <Edit className="h-3.5 w-3.5" /> Edit & Resubmit
                            </Button>
                          </div>
                        )}

                        {request.comments?.length ? (
                          <div className="space-y-4">
                            {request.comments
                              .slice()
                              .sort((a, b) => {
                                return getCommentTime(b.createdAt) - getCommentTime(a.createdAt);
                              })
                              .map((c, i) => {
                                const isReviewerRole = /qa|admin|auditor|quality|reviewer/i.test(c.authorRole || '');
                                const commentText = c.text || (c as any).comment || (c as any).message || '';
                                return (
                                  <div
                                    key={i}
                                    className={cn(
                                      'bg-white p-4 rounded-xl border shadow-sm space-y-2 transition-all',
                                      isReviewerRole
                                        ? 'border-amber-200/80 bg-amber-50/20 shadow-amber-50'
                                        : 'border-primary/5 hover:border-primary/20',
                                    )}
                                  >
                                    <div className="flex items-center justify-between gap-2 border-b pb-1.5 mb-1">
                                      <div className="flex items-center gap-2 truncate max-w-[200px]">
                                        <span className="text-[10px] font-black uppercase text-primary truncate">
                                          {c.authorName || 'Reviewer'}
                                        </span>
                                        <Badge
                                          variant="outline"
                                          className={cn(
                                            'text-[7px] font-black uppercase h-3.5 px-1 tracking-tight',
                                            isReviewerRole
                                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                                              : 'bg-slate-100 text-slate-700 border-slate-200',
                                          )}
                                        >
                                          {c.authorRole || (isReviewerRole ? 'QA Reviewer' : 'Unit Member')}
                                        </Badge>
                                      </div>
                                      <span className="text-[8px] font-mono text-muted-foreground shrink-0">
                                        {getFormattedCommentDate(c.createdAt)}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-700 dark:text-slate-300 italic leading-relaxed whitespace-pre-wrap">
                                      "{commentText}"
                                    </p>
                                  </div>
                                );
                              })}
                          </div>
                        ) : (
                          <div className="py-20 text-center opacity-40 flex flex-col items-center gap-3">
                            <MessageSquare className="h-10 w-10 text-muted-foreground" />
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
                              No discussion messages yet
                            </p>
                            <p className="text-[10px] text-muted-foreground italic max-w-[240px]">
                              Review comments and responses will appear here for monitoring and action.
                            </p>
                          </div>
                        )}
                      </div>
                    </ScrollArea>
                    <div className="p-4 border-t bg-white shrink-0">
                      <div className="space-y-2">
                        <Textarea
                          value={discussionComment}
                          onChange={(e) => setDiscussionComment(e.target.value)}
                          placeholder="Write a message to the discussion..."
                          rows={3}
                          className="text-xs italic bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700"
                        />
                        <Button
                          size="sm"
                          onClick={handlePostDiscussionComment}
                          disabled={isPostingComment || !discussionComment.trim()}
                          className="w-full h-8 text-[10px] font-black uppercase tracking-wider"
                        >
                          {isPostingComment ? (
                            <Loader2 className="h-3 w-3 animate-spin mr-1.5" />
                          ) : (
                            <Send className="h-3 w-3 mr-1.5" />
                          )}
                          Post Message
                        </Button>
                      </div>
                    </div>
                  </TabsContent>
                </div>
              </Tabs>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-muted-foreground font-black uppercase tracking-widest opacity-20">
            Request record not found
          </div>
        )}

        <DialogFooter className="p-4 border-t bg-slate-50 dark:bg-slate-800/50 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="font-bold text-[10px] uppercase tracking-widest text-muted-foreground"
            onClick={() => onOpenChange(false)}
          >
            Close Oversight Workspace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
