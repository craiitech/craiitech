'use client';

import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ClipboardCheck, Loader2, Send } from 'lucide-react';

interface DigitalSubmitterChecklistDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unitName: string;
  year: number;
  cycleId: string;
  scopeLabel?: string;
  isSubmitting?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function DigitalSubmitterChecklistDialog({
  open,
  onOpenChange,
  unitName,
  year,
  cycleId,
  scopeLabel = 'Digital EOMS Submission',
  isSubmitting = false,
  onConfirm,
}: DigitalSubmitterChecklistDialogProps) {
  const cycleLabel = cycleId === 'final' ? 'Final Cycle' : 'First Cycle';

  const checklistItems = [
    {
      id: 'unit-match',
      label: `I confirm these digital entries are the official documents of ${unitName || 'our unit/office'}.`,
    },
    {
      id: 'period-match',
      label: `I confirm the year (${year}) and cycle (${cycleLabel}) are accurate.`,
    },
    {
      id: 'complete-final',
      label: 'I confirm all required sections and entries are complete, accurate, and free of placeholder/test data.',
    },
    {
      id: 'aligned-objectives',
      label: "I confirm the contents are aligned with our unit's quality objectives and institutional standards.",
    },
    {
      id: 'authorized',
      label:
        'I confirm that Unit Head review/endorsement has been obtained and this submission is authorized for review.',
    },
  ];

  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open) {
      setChecked({});
    }
  }, [open]);

  const allChecked = checklistItems.every((item) => checked[item.id] === true);
  const checkedCount = checklistItems.filter((item) => checked[item.id] === true).length;

  const toggleItem = (id: string) => {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-primary">
              <ClipboardCheck className="h-5 w-5" />
              <DialogTitle className="text-base font-black uppercase tracking-tight">
                Submitter&apos;s Compliance Checklist
              </DialogTitle>
            </div>
            <Badge variant="outline" className="text-[10px] font-bold">
              {checkedCount} / {checklistItems.length} Confirmed
            </Badge>
          </div>
          <DialogDescription className="text-xs leading-relaxed">
            Before submitting <strong>{scopeLabel}</strong> for <strong>{unitName || 'your unit'}</strong> ({year}{' '}
            &bull; {cycleLabel}), please verify and confirm every item below.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 py-2">
          {checklistItems.map((item) => (
            <div
              key={item.id}
              className="flex items-start space-x-3 rounded-lg border p-3 hover:bg-muted/40 transition-colors"
            >
              <Checkbox
                id={`submitter-checklist-${item.id}`}
                checked={checked[item.id] || false}
                onCheckedChange={() => toggleItem(item.id)}
                disabled={isSubmitting}
                className="mt-0.5"
              />
              <Label
                htmlFor={`submitter-checklist-${item.id}`}
                className="text-xs leading-relaxed font-medium cursor-pointer"
              >
                {item.label}
              </Label>
            </div>
          ))}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="text-xs font-bold"
          >
            Review Again
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={!allChecked || isSubmitting}
            className="text-xs font-bold gap-1.5"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Confirm &amp; Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
