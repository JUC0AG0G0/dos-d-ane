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
import { QuizGame } from './QuizGame';
import { StraightenGame } from './StraightenGame';
import { StretchGame } from './StretchGame';

const GAMES = {
  hihan: {
    title: '🫏 Hi-han Express',
    description: 'Freine avant chaque dos d’âne pour ménager le dos de l’âne.',
    Game: DonkeyGame,
  },
  redresse: {
    title: '🪑 Redresse-toi !',
    description:
      'Les développeurs s’avachissent : clique sur eux avant qu’ils ne restent voûtés.',
    Game: StraightenGame,
  },
  etirement: {
    title: '🙆 La pause étirement',
    description: 'Retiens l’enchaînement de l’âne coach et refais-le.',
    Game: StretchGame,
  },
  quiz: {
    title: '🧠 Le quiz du dos',
    description: 'Dix questions sur les conseils et les exercices de l’appli.',
    Game: QuizGame,
  },
};

/**
 * Mini-jeux cachés : taper « hihan » ou cliquer 5 fois sur 🫏 ; cliquer
 * 3 fois sur l'avertissement santé de la barre latérale ; double-cliquer
 * sur le « 404 » de la page introuvable ; appui long sur la feuille du
 * « Conseil du jour ».
 */
export function EasterEgg() {
  const game = useEasterEggStore((s) => s.game);
  const setGame = useEasterEggStore((s) => s.setGame);
  useSecretWord(
    'hihan',
    useCallback(() => setGame('hihan'), [setGame]),
  );
  const current = game && GAMES[game];

  return (
    <Dialog open={!!game} onOpenChange={(open) => !open && setGame(null)}>
      <DialogContent className="sm:max-w-3xl">
        {current && (
          <>
            <DialogHeader>
              <DialogTitle>{current.title}</DialogTitle>
              <DialogDescription>{current.description}</DialogDescription>
            </DialogHeader>
            <current.Game />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
