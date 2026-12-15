"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A client-side wait after 429 RATE_LIMITED, from the server's Retry-After. It only spares the
 * owner pointless attempts: the Worker enforces the limit regardless of what the page does.
 * `onEnd` runs once when the wait is over.
 */
export function useCooldown(onEnd: () => void): { active: boolean; remaining: number; start: (seconds: number) => void } {
  const [until, setUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const onEndRef = useRef(onEnd);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    if (until === null) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) {
        setUntil(null);
        onEndRef.current();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  const start = useCallback((seconds: number) => {
    const current = Date.now();
    setNow(current);
    setUntil(current + seconds * 1000);
  }, []);

  const remaining = until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
  return { active: until !== null, remaining, start };
}
