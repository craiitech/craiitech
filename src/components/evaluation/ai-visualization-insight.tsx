'use client';

import { useCallback, useEffect, useState } from 'react';
import { useWebLlm } from '@/context/web-llm-provider';
import { RotateCcw, Loader2, Copy, Check, MessageSquareQuote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { copyToClipboard } from '@/lib/evaluation-export';
import { useToast } from '@/hooks/use-toast';

interface AiVisualizationInsightProps {
  title?: string;
  prompt: string;
  contextData?: Record<string, unknown>;
  className?: string;
  autoGenerate?: boolean;
}

export function AiVisualizationInsight({
  title = 'Result Summary',
  prompt,
  contextData,
  className = '',
  autoGenerate = true,
}: AiVisualizationInsightProps) {
  const { isAiEnabled, status, generateResearchDiscussion } = useWebLlm();
  const { toast } = useToast();
  const [discussion, setDiscussion] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleGenerate = useCallback(async () => {
    setIsGenerating(true);
    try {
      const result = await generateResearchDiscussion(prompt, contextData);
      setDiscussion(result);
    } catch (e) {
      console.warn('AI visualization insight generation failed:', e);
    } finally {
      setIsGenerating(false);
    }
  }, [prompt, contextData, generateResearchDiscussion]);

  useEffect(() => {
    if (autoGenerate) {
      handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, JSON.stringify(contextData)]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(discussion);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const isReady = isAiEnabled && status === 'ready';

  return (
    <div className={cn('rounded-lg border border-border bg-muted/30 p-3.5 shadow-xs', className)}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-6 w-6 rounded-md bg-background border border-border text-primary flex items-center justify-center shrink-0">
            <MessageSquareQuote className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-semibold text-foreground truncate">{title}</span>
          {isReady ? (
            <Badge
              variant="outline"
              className="text-xs font-medium px-2 py-0 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            >
              On-Device
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-medium px-2 py-0 bg-background text-muted-foreground">
              Standard
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {discussion && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md"
              title="Copy summary"
              onClick={handleCopy}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md"
            title="Regenerate summary"
            onClick={handleGenerate}
            disabled={isGenerating}
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
        {isGenerating ? (
          <span className="inline-flex items-center gap-2 text-primary font-medium">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Analyzing results...
          </span>
        ) : discussion ? (
          discussion
        ) : (
          'Click the refresh icon to prepare a summary of this result.'
        )}
      </p>
    </div>
  );
}
