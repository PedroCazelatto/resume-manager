"use client";

import { useEffect, useState } from "react";

/**
 * The time now, in milliseconds since the epoch, ticking each second while `ticking` is true:
 * the clock the step timers and the totals count against (F59). The times themselves come from
 * the server, so a reload or a second tab shows the same ones (F39).
 */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    // At once, so a clock that stood still doesn't show an old time for a second.
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [ticking]);
  return now;
}
