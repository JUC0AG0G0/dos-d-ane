import { create } from 'zustand';

export type EasterEggGame = 'hihan' | 'redresse' | 'etirement' | 'quiz';

interface EasterEggState {
  game: EasterEggGame | null;
  setGame: (game: EasterEggGame | null) => void;
}

export const useEasterEggStore = create<EasterEggState>()((set) => ({
  game: null,
  setGame: (game) => set({ game }),
}));
