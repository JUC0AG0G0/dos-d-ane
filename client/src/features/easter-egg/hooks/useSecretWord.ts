import { useEffect } from 'react';

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** Appelle onFound quand le mot est tapé au clavier, hors des champs de saisie. */
export function useSecretWord(word: string, onFound: () => void) {
  useEffect(() => {
    let typed = '';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.length !== 1 || isTyping(event.target)) return;
      typed = (typed + event.key.toLowerCase()).slice(-word.length);
      if (typed === word) {
        typed = '';
        onFound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [word, onFound]);
}
