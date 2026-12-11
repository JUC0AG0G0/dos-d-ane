import { useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useEasterEggStore } from '../hooks/useEasterEggStore';
import { useSecretWord } from '../hooks/useSecretWord';
import { DonkeyGame } from './DonkeyGame';

/** Mini-jeu caché : taper « hihan » n'importe où, ou cliquer 5 fois sur 🫏. */
export function EasterEgg() {
  const open = useEasterEggStore((s) => s.open);
  const setOpen = useEasterEggStore((s) => s.setOpen);
  useSecretWord(
    'hihan',
    useCallback(() => setOpen(true), [setOpen]),
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>🫏 Hi-han Express</DialogTitle>
          <DialogDescription>
            Freine avant chaque dos d’âne pour ménager le dos de l’âne.
          </DialogDescription>
        </DialogHeader>
        {open && <DonkeyGame />}
      </DialogContent>
    </Dialog>
  );
}
