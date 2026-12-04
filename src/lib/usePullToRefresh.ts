import { useEffect, useRef, useState } from 'react';

/** Distance (px) the page must be pulled down at the top to trigger a refresh. */
export const PULL_TRIGGER = 72;

/**
 * Pull-to-refresh for touch screens: pulling the page down while it is scrolled to the top
 * calls onRefresh. Returns the current pull distance for the indicator. Touches that start
 * in the zoomable radar or an open dialog are ignored.
 */
export function usePullToRefresh(onRefresh: () => void, busy: boolean): number {
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    const down = (e: TouchEvent) => {
      const target = e.target as Element | null;
      if (busy || window.scrollY > 0 || e.touches.length !== 1 || target?.closest('dialog, .zoomable')) {
        start.current = null;
        return;
      }
      start.current = e.touches[0].clientY;
    };
    const move = (e: TouchEvent) => {
      if (start.current == null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        setPull(0);
        return;
      }
      setPull(Math.min(120, dy * 0.6));
    };
    const up = () => {
      if (start.current == null) return;
      start.current = null;
      setPull((p) => {
        if (p >= PULL_TRIGGER) cb.current();
        return 0;
      });
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', up);
    window.addEventListener('touchcancel', up);
    return () => {
      window.removeEventListener('touchstart', down);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
      window.removeEventListener('touchcancel', up);
    };
  }, [busy]);

  return pull;
}
