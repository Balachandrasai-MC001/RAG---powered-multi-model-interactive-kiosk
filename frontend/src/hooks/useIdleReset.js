import { useEffect, useRef } from "react";

export const IDLE_MS = 45_000;

/**
 * Calls onIdle after `ms` without any pointer/keyboard activity.
 * While `paused` (avatar listening/thinking/speaking) the timer does not run;
 * it restarts fresh when work finishes, so students never get reset mid-answer.
 */
export function useIdleReset({ active, paused, onIdle, ms = IDLE_MS }) {
  const timer = useRef(0);
  const cb = useRef(onIdle);
  cb.current = onIdle;

  useEffect(() => {
    clearTimeout(timer.current);
    if (!active || paused) return;

    const arm = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => cb.current(), ms);
    };
    const events = ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"];
    events.forEach((e) => window.addEventListener(e, arm, { passive: true }));
    arm();
    return () => {
      clearTimeout(timer.current);
      events.forEach((e) => window.removeEventListener(e, arm));
    };
  }, [active, paused, ms]);
}
