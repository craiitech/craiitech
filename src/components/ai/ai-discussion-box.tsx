'use client';

import { useState, useEffect } from 'react';
import { useWebLlm } from '@/context/web-llm-provider';
import { FileText, RotateCcw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface AiDiscussionBoxProps {
  topicPrompt: string;
  contextData?: Record<string, unknown>;
  title?: string;
  className?: string;
  autoGenerate?: boolean;
}

export function AiDiscussionBox({
  topicPrompt,
  contextData,
  title = 'Executive Summary',
  className = '',
  autoGenerate = true,
}: AiDiscussionBoxProps) {
  const { isAiEnabled, status, generateDiscussion } = useWebLlm();
  const [discussion, setDiscussion] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const result = await generateDiscussion(topicPrompt, contextData);
      setDiscussion(result);
    } catch (e) {
      console.warn('AI Discussion generation failed:', e);
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    if (autoGenerate) {
      handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicPrompt, JSON.stringify(contextData)]);

  return (
    <div className={cn('rounded-lg border border-border bg-muted/30 p-4 shadow-xs', className)}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-md bg-background border border-border text-primary flex items-center justify-center shrink-0">
            <FileText className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-semibold text-foreground">{title}</span>
          {isAiEnabled && status === 'ready' && (
            <Badge
              variant="outline"
              className="text-xs font-medium border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            >
              On-Device
            </Badge>
          )}
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md"
          title="Regenerate summary"
        >
          <RotateCcw className={cn('h-3.5 w-3.5', isGenerating && 'animate-spin')} />
        </Button>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed font-normal">
        {isGenerating ? (
          <span className="inline-flex items-center gap-2 text-primary font-medium">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Preparing summary...
          </span>
        ) : (
          discussion || 'No summary generated.'
        )}
      </p>
    </div>
  );
}
