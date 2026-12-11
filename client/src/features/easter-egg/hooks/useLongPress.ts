import { useEffect, useRef } from 'react';
import { type EasterEggGame, useEasterEggStore } from './useEasterEggStore';

/** Appui long (souris ou doigt) : ouvre le jeu après `ms` millisecondes. */
export function useLongPress(game: EasterEggGame, ms = 1500) {
  const setGame = useEasterEggStore((s) => s.setGame);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const cancel = () => clearTimeout(timer.current);
  return {
    onPointerDown: () => {
      cancel();
      timer.current = window.setTimeout(() => setGame(game), ms);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}
