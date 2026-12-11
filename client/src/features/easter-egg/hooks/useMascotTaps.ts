import { useCallback, useRef } from 'react';
import { useEasterEggStore } from './useEasterEggStore';

const TAPS = 5;
const MAX_GAP_MS = 600;

/** Clic sur la mascotte : cinq clics rapprochés ouvrent le mini-jeu. */
export function useMascotTaps() {
  const setOpen = useEasterEggStore((s) => s.setOpen);
  const taps = useRef({ count: 0, last: 0 });

  return useCallback(
    (event: React.MouseEvent) => {
      const now = Date.now();
      const t = taps.current;
      t.count = now - t.last < MAX_GAP_MS ? t.count + 1 : 1;
      t.last = now;
      if (t.count >= 2) event.preventDefault();
      if (t.count >= TAPS) {
        t.count = 0;
        setOpen(true);
      }
    },
    [setOpen],
  );
}
