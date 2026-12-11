import { useEffect } from 'react';

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/**
 * Appelle onFound quand la suite de touches est tapée (lettres en minuscules,
 * flèches par leur nom : ArrowUp…), hors des champs de saisie.
 */
export function useKeySequence(keys: readonly string[], onFound: () => void) {
  const signature = keys.join(' ');
  useEffect(() => {
    const expected = signature.split(' ');
    let typed: string[] = [];
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      typed = [...typed, key].slice(-expected.length);
      if (typed.join(' ') === signature) {
        typed = [];
        onFound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [signature, onFound]);
}
