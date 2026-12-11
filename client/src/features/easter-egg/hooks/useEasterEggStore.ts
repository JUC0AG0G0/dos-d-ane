import { create } from 'zustand';

interface EasterEggState {
  open: boolean;
  setOpen: (open: boolean) => void;
}

export const useEasterEggStore = create<EasterEggState>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));
