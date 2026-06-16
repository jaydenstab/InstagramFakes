import { useRef, useEffect, useState } from 'react';

/**
 * Animate a number toward target when it changes.
 * @param {number} target
 * @param {number} durationMs
 */
export function useAnimatedCount(target, durationMs = 400) {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  useEffect(() => {
    if (reducedMotion || prevRef.current === target) {
      setDisplay(target);
      prevRef.current = target;
      return;
    }
    const from = prevRef.current;
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / durationMs);
      setDisplay(Math.round(from + (target - from) * t));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs, reducedMotion]);

  return display;
}
