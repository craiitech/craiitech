'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

interface WorkspaceScrollRailProps {
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  controlsId?: string;
}

const MIN_THUMB_HEIGHT_PX = 36;

/**
 * Renders a persistent right-edge vertical scrollbar when the host OS uses
 * auto-hiding overlay scrollbars (e.g., macOS default) so users can always see
 * when content extends below the viewport and drag/click to scroll.
 * Automatically stays hidden when a classic non-overlay native scrollbar is
 * already taking layout width or when the page fits without overflow.
 */
export function WorkspaceScrollRail({
  scrollContainerRef,
  contentRef,
  controlsId = 'dashboard-main-scroll-region',
}: WorkspaceScrollRailProps) {
  const pathname = usePathname();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{ startY: number; startScrollTop: number } | null>(null);

  const [metrics, setMetrics] = useState({
    visible: false,
    thumbHeightPx: MIN_THUMB_HEIGHT_PX,
    thumbTopPx: 0,
    scrollPct: 0,
  });

  const measure = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const nativeScrollbarWidth = el.offsetWidth - el.clientWidth;
    const maxScroll = el.scrollHeight - el.clientHeight;

    // Avoid duplicating a classic always-visible native scrollbar.
    if (nativeScrollbarWidth > 0 || maxScroll <= 2) {
      setMetrics((prev) =>
        prev.visible ? { visible: false, thumbHeightPx: MIN_THUMB_HEIGHT_PX, thumbTopPx: 0, scrollPct: 0 } : prev,
      );
      return;
    }

    const trackHeight = trackRef.current?.clientHeight || el.clientHeight;
    if (trackHeight <= 0 || el.scrollHeight <= 0) return;

    const proportionalThumb = Math.round((el.clientHeight / el.scrollHeight) * trackHeight);
    const thumbHeightPx = Math.max(MIN_THUMB_HEIGHT_PX, Math.min(trackHeight, proportionalThumb));
    const maxThumbTravel = Math.max(0, trackHeight - thumbHeightPx);
    const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0;
    const thumbTopPx = Math.round(ratio * maxThumbTravel);

    setMetrics({
      visible: true,
      thumbHeightPx,
      thumbTopPx,
      scrollPct: Math.round(ratio * 100),
    });
  }, [scrollContainerRef]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    let rafId = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    scheduleMeasure();
    el.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(el);
    if (contentRef.current) {
      resizeObserver.observe(contentRef.current);
    }

    const mutationObserver = new MutationObserver(scheduleMeasure);
    if (contentRef.current) {
      mutationObserver.observe(contentRef.current, { childList: true, subtree: true });
    }

    return () => {
      cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [scrollContainerRef, contentRef, measure, pathname]);

  const handleTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    const track = trackRef.current;
    if (!el || !track || e.target !== track) return;

    const rect = track.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const trackHeight = track.clientHeight;
    const maxThumbTravel = Math.max(1, trackHeight - metrics.thumbHeightPx);
    const targetThumbTop = Math.min(maxThumbTravel, Math.max(0, clickY - metrics.thumbHeightPx / 2));
    const ratio = targetThumbTop / maxThumbTravel;
    const targetScrollTop = ratio * (el.scrollHeight - el.clientHeight);
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    el.scrollTo({
      top: targetScrollTop,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  const handleThumbPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startY: e.clientY,
      startScrollTop: el.scrollTop,
    };
  };

  const handleThumbPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    const track = trackRef.current;
    const drag = dragStateRef.current;
    if (!el || !track || !drag) return;

    const maxThumbTravel = Math.max(1, track.clientHeight - metrics.thumbHeightPx);
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const deltaY = e.clientY - drag.startY;
    const deltaScroll = (deltaY / maxThumbTravel) * maxScroll;

    el.scrollTop = Math.min(maxScroll, Math.max(0, drag.startScrollTop + deltaScroll));
  };

  const handleThumbPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  return (
    <div
      ref={trackRef}
      role="scrollbar"
      aria-controls={controlsId}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={metrics.scrollPct}
      aria-label="Main content scrollbar"
      aria-hidden={!metrics.visible}
      onPointerDown={handleTrackPointerDown}
      className={cn(
        'no-print absolute top-2 bottom-2 right-1 z-30 w-3 rounded-full border border-border/70 bg-slate-200/90 dark:bg-slate-800/90 p-[1px] select-none touch-none transition-opacity duration-150',
        metrics.visible ? 'opacity-100' : 'opacity-0 pointer-events-none',
      )}
    >
      <div
        onPointerDown={handleThumbPointerDown}
        onPointerMove={handleThumbPointerMove}
        onPointerUp={handleThumbPointerEnd}
        onPointerCancel={handleThumbPointerEnd}
        className="w-full rounded-full bg-slate-500 hover:bg-slate-600 active:bg-slate-700 dark:bg-slate-400 dark:hover:bg-slate-300 cursor-grab active:cursor-grabbing"
        style={{
          height: `${metrics.thumbHeightPx}px`,
          transform: `translateY(${metrics.thumbTopPx}px)`,
        }}
      />
    </div>
  );
}
