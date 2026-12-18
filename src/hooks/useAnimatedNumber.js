import { useEffect, useRef, useState } from 'react';

// Counts from the previous value to the new one, so changes in the result are noticed.
// Without animation (reduced motion, tests) it returns the value right away.
export function useAnimatedNumber(value, duration = 450) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const reduce = typeof window === 'undefined' || !window.requestAnimationFrame || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const start = from.current;
    from.current = value;
    if (reduce || start === value) {
      setShown(value);
      return undefined;
    }
    let frame;
    const t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - k) ** 3;
      setShown(start + (value - start) * eased);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return shown;
}
