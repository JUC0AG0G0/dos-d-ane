import { create } from 'zustand';

export type EasterEggGame = 'hihan' | 'redresse';

interface EasterEggState {
  game: EasterEggGame | null;
  setGame: (game: EasterEggGame | null) => void;
}

export const useEasterEggStore = create<EasterEggState>()((set) => ({
  game: null,
  setGame: (game) => set({ game }),
}));
