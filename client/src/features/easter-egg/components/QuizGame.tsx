import { Check, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/utils/cn';
import { useEasterEggStore } from '../hooks/useEasterEggStore';

const BEST_KEY = 'dos-d-ane:quiz-best';
const QUESTIONS_PER_GAME = 10;

interface Question {
  question: string;
  /** La première réponse est la bonne ; l'ordre est mélangé à l'affichage. */
  answers: [string, ...string[]];
  explanation: string;
  source: string;
}

/** Questions tirées du contenu initial des Conseils (INRS, ameli.fr, HAS). */
const QUESTIONS: Question[] = [
  {
    question: 'À quelle hauteur placer le haut de l’écran ?',
    answers: [
      'Au niveau des yeux ou un peu en dessous',
      'Nettement au-dessus des yeux',
      'Au niveau du menton',
      'Peu importe, tant qu’on le voit',
    ],
    explanation:
      'Le haut de l’écran au niveau des yeux évite de pencher ou de lever la tête.',
    source: 'INRS · Le travail sur écran',
  },
  {
    question: 'À quelle distance de soi placer l’écran ?',
    answers: [
      'Environ une longueur de bras (50 à 70 cm)',
      '20 à 30 cm',
      'Plus d’1,5 m',
      'Le plus près possible',
    ],
    explanation:
      'Bras tendu, les doigts touchent presque l’écran : c’est la bonne distance.',
    source: 'INRS · Le travail sur écran',
  },
  {
    question:
      'Combien d’espace laisser entre le bord du siège et l’arrière des genoux ?',
    answers: [
      'Deux à trois doigts',
      'Aucun, ça doit toucher',
      'Une main entière',
      'Une vingtaine de centimètres',
    ],
    explanation:
      'Si l’assise appuie derrière les genoux, réglez sa profondeur pour garder deux à trois doigts.',
    source: 'INRS · Le travail sur écran',
  },
  {
    question:
      'Vos pieds ne touchent pas le sol une fois le siège réglé. Que faire ?',
    answers: [
      'Utiliser un repose-pieds',
      'Les croiser sous la chaise',
      'Les poser sur le piètement de la chaise',
      'Baisser le siège sous le niveau du bureau',
    ],
    explanation:
      'Pieds à plat, cuisses à peu près horizontales : un repose-pieds compense.',
    source: 'INRS · Le travail sur écran',
  },
  {
    question: 'Quel angle viser pour les coudes pendant la frappe ?',
    answers: ['Environ 90°', 'Environ 45°', 'Bras tendus', 'Environ 150°'],
    explanation:
      'Coudes près du corps, pliés vers 90°, avant-bras posés sur le bureau ou les accoudoirs.',
    source: 'INRS · Le travail sur écran',
  },
  {
    question: 'À quelle distance du bord du bureau placer le clavier ?',
    answers: ['10 à 15 cm', 'Collé au bord', 'Au fond du bureau', '40 cm'],
    explanation:
      'Ces 10 à 15 cm permettent de poser les avant-bras ; la souris reste juste à côté.',
    source: 'INRS · Le travail sur écran',
  },
  {
    question: 'Comment orienter l’écran par rapport aux fenêtres ?',
    answers: [
      'Perpendiculaire aux fenêtres',
      'Face à la fenêtre, dos à la pièce',
      'Fenêtre juste derrière vous',
      'Fenêtre juste derrière l’écran',
    ],
    explanation:
      'Ni lumière vive derrière l’écran, ni fenêtre dans le dos qui se reflète dessus.',
    source: 'INRS · Le travail sur écran',
  },
  {
    question: 'À quelle fréquence se lever et bouger au minimum ?',
    answers: [
      'Toutes les heures',
      'Une fois le matin, une fois le soir',
      'Seulement quand on a mal',
      'Toutes les 3 heures',
    ],
    explanation:
      'Aucune posture n’est bonne si on la garde trop longtemps : bougez quelques minutes chaque heure.',
    source: 'Assurance Maladie · ameli.fr',
  },
  {
    question: 'Que dit la règle 20-20-20 ?',
    answers: [
      'Toutes les 20 min, regarder à plus de 6 m pendant 20 s',
      '20 pompes toutes les 20 min pendant 20 jours',
      'Écran à 20 cm, luminosité à 20 %, pause de 20 min',
      '20 s de pause toutes les 20 heures',
    ],
    explanation:
      'Regarder au loin repose les yeux, qui sèchent devant un écran car on cligne moins.',
    source: 'Exercice « Règle 20-20-20 »',
  },
  {
    question: 'Pour l’exercice « Rentrer le menton », on…',
    answers: [
      'Recule le menton sans baisser la tête',
      'Baisse la tête vers la poitrine',
      'Lève le menton vers le plafond',
      'Tourne la tête à gauche puis à droite',
    ],
    explanation:
      'Comme pour faire un double menton : 5 secondes, 10 fois, plusieurs fois par jour.',
    source: 'Exercice « Rentrer le menton »',
  },
  {
    question: 'Dans les rotations des épaules, on fait rouler les épaules…',
    answers: [
      'Vers l’arrière puis vers l’avant',
      'Uniquement vers l’avant, très vite',
      'Une seule fois, le plus fort possible',
      'On ne les bouge pas, on les contracte',
    ],
    explanation: '10 cercles lents vers l’arrière, puis 10 vers l’avant.',
    source: 'Exercice « Rotations des épaules »',
  },
  {
    question: 'Pendant la rotation du buste assis, que fait le bassin ?',
    answers: [
      'Il reste face au bureau',
      'Il tourne avec le buste',
      'Il se soulève de la chaise',
      'Il bascule vers l’avant',
    ],
    explanation:
      'Seul le buste tourne, lentement et sans à-coup, 10 secondes de chaque côté.',
    source: 'Exercice « Rotation du buste assis »',
  },
  {
    question: 'Mal au bas du dos : qu’est-ce qui aide le plus en général ?',
    answers: [
      'Rester actif et continuer à marcher',
      'Rester allongé plusieurs jours',
      'Ne plus bouger du tout le dos',
      'Rester assis sans se lever',
    ],
    explanation:
      'La lombalgie commune est le plus souvent bénigne ; l’activité aide plus que le repos au lit.',
    source: 'HAS · Lombalgie commune, 2019',
  },
  {
    question: 'Lequel de ces gestes est à éviter pour la nuque ?',
    answers: [
      'Coincer le téléphone entre l’oreille et l’épaule',
      'Remonter l’écran à hauteur des yeux',
      'Faire de petits mouvements lents du cou',
      'Mettre un peu de chaleur sur la nuque',
    ],
    explanation: 'Coincer le téléphone tord la nuque pendant tout l’appel.',
    source: 'Conseils « Nuque »',
  },
  {
    question: 'Pour soulager les poignets, on garde le poignet…',
    answers: [
      'Dans l’axe de l’avant-bras',
      'Plié vers le haut',
      'Appuyé sur le bord dur du bureau',
      'Plié vers le bas',
    ],
    explanation:
      'Un poignet plié vers le haut sur le clavier ou la souris est souvent en cause.',
    source: 'Conseils « Poignets »',
  },
  {
    question: 'Quand faut-il consulter un professionnel de santé ?',
    answers: [
      'Douleur qui dure ou s’aggrave, fourmillements, perte de force…',
      'Jamais, les exercices suffisent toujours',
      'Seulement si l’appli le demande',
      'Uniquement après un an de douleur',
    ],
    explanation:
      'Aussi en cas de douleur qui descend dans un bras ou une jambe, de fièvre ou après une chute.',
    source: 'Message « Quand consulter »',
  },
];

interface Round {
  question: Question;
  choices: string[];
}

function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const newGame = (): Round[] =>
  shuffle(QUESTIONS)
    .slice(0, QUESTIONS_PER_GAME)
    .map((question) => ({ question, choices: shuffle(question.answers) }));

function verdict(score: number) {
  if (score === QUESTIONS_PER_GAME)
    return 'Sans faute : l’âne s’incline (le dos bien droit).';
  if (score >= 8)
    return 'Très bien : tu connais tes conseils sur le bout des doigts.';
  if (score >= 5)
    return 'Pas mal ! Un tour dans les Conseils et ce sera parfait.';
  return 'Ton dos mérite une petite révision des Conseils.';
}

function readBest() {
  return Number(localStorage.getItem(BEST_KEY)) || 0;
}

export function QuizGame() {
  const [rounds, setRounds] = useState<Round[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [best, setBest] = useState(readBest);
  const [record, setRecord] = useState(false);
  const close = useEasterEggStore((s) => s.setGame);

  const start = useCallback(() => {
    setRounds(newGame());
    setIndex(0);
    setPicked(null);
    setScore(0);
    setDone(false);
    setRecord(false);
  }, []);

  const round = rounds?.[index];

  const pick = useCallback(
    (choice: string) => {
      if (!round || picked) return;
      setPicked(choice);
      if (choice === round.question.answers[0]) setScore((s) => s + 1);
    },
    [round, picked],
  );

  const next = useCallback(() => {
    if (!rounds || !picked) return;
    if (index + 1 < rounds.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    const previous = readBest();
    if (score > previous) {
      localStorage.setItem(BEST_KEY, String(score));
      setRecord(true);
    }
    setBest(Math.max(previous, score));
    setDone(true);
  }, [rounds, picked, index, score]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!round || done) return;
      const n = Number(e.key);
      if (!picked && n >= 1 && n <= round.choices.length) {
        pick(round.choices[n - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [round, done, picked, pick]);

  if (!rounds || !round) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <p className="max-w-md text-sm">
          {QUESTIONS_PER_GAME} questions sur les réglages du poste, les
          exercices et les douleurs, tirées des Conseils de l’appli. Réponds
          avec la souris ou les touches 1 à 4.
        </p>
        <Button onClick={start} autoFocus>
          Lancer le quiz
        </Button>
        <p className="text-xs text-muted-foreground">
          Record {best} / {QUESTIONS_PER_GAME}
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <p className="text-5xl font-bold text-primary">
          {score} / {rounds.length}
        </p>
        <p className="font-semibold">
          {verdict(score)}
          {record && ' Nouveau record 🎉'}
        </p>
        <p className="text-sm text-muted-foreground">
          Record {best} / {QUESTIONS_PER_GAME}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={start} autoFocus>
            Rejouer
          </Button>
          <Button variant="outline" asChild>
            <Link to="/conseils/installation" onClick={() => close(null)}>
              Voir les Conseils
            </Link>
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Quiz pour se détendre, il ne remplace pas l’avis d’un professionnel de
          santé.
        </p>
      </div>
    );
  }

  const correct = round.question.answers[0];

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>
            Question {index + 1} / {rounds.length}
          </span>
          <span className="font-semibold text-foreground">Score {score}</span>
        </div>
        <Progress value={((index + (picked ? 1 : 0)) / rounds.length) * 100} />
      </div>
      <p className="text-lg font-semibold">{round.question.question}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {round.choices.map((choice, i) => {
          const isCorrect = choice === correct;
          return (
            <button
              key={choice}
              type="button"
              disabled={!!picked}
              onClick={() => pick(choice)}
              className={cn(
                'flex items-start gap-2 rounded-lg border bg-card p-3 text-left text-sm transition-colors hover:bg-accent disabled:hover:bg-card',
                picked &&
                  isCorrect &&
                  'border-primary bg-success disabled:hover:bg-success',
                picked === choice &&
                  !isCorrect &&
                  'border-destructive bg-destructive/10 disabled:hover:bg-destructive/10',
              )}
            >
              <kbd className="rounded border px-1.5 text-xs text-muted-foreground">
                {i + 1}
              </kbd>
              <span className="flex-1">{choice}</span>
              {picked && isCorrect && <Check className="size-4 text-primary" />}
              {picked === choice && !isCorrect && (
                <X className="size-4 text-destructive" />
              )}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg bg-muted p-3">
          <div className="grid gap-1 text-sm">
            <p className="font-semibold">
              {picked === correct ? 'Bonne réponse !' : 'Raté.'}
            </p>
            <p>{round.question.explanation}</p>
            <p className="text-xs text-muted-foreground">
              Source : {round.question.source}
            </p>
          </div>
          <Button onClick={next} autoFocus>
            {index + 1 < rounds.length ? 'Question suivante' : 'Voir le score'}
          </Button>
        </div>
      )}
    </div>
  );
}
