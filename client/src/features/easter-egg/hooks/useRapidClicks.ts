import { useCallback, useRef } from 'react';
import { type EasterEggGame, useEasterEggStore } from './useEasterEggStore';

const MAX_GAP_MS = 600;

/** Clics rapprochés sur un élément : au bout de `taps` clics, ouvre le jeu. */
export function useRapidClicks(game: EasterEggGame, taps: number) {
  const setGame = useEasterEggStore((s) => s.setGame);
  const state = useRef({ count: 0, last: 0 });

  return useCallback(
    (event: React.MouseEvent) => {
      const now = Date.now();
      const t = state.current;
      t.count = now - t.last < MAX_GAP_MS ? t.count + 1 : 1;
      t.last = now;
      if (t.count >= 2) event.preventDefault();
      if (t.count >= taps) {
        t.count = 0;
        setGame(game);
      }
    },
    [game, taps, setGame],
  );
}
