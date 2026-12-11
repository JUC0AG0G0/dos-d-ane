import { useCallback } from 'react';
import { type EasterEggGame, useEasterEggStore } from './useEasterEggStore';

export function useOpenGame(game: EasterEggGame) {
  const setGame = useEasterEggStore((s) => s.setGame);
  return useCallback(() => setGame(game), [game, setGame]);
}
