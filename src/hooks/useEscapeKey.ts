import { useEffect, useRef } from 'react';

/**
 * Appelle `onEscape` quand l'utilisateur appuie sur Échap, tant que `active` est vrai.
 * À utiliser dans toutes les modales et tiroirs pour un comportement homogène.
 * `prioritaire` : modale ouverte par-dessus une autre (ex. création d'un paramètre depuis la saisie d'une ligne) :
 * elle seule se ferme, la touche n'atteint pas la modale du dessous (écoute en capture, propagation arrêtée).
 */
export function useEscapeKey(active: boolean, onEscape: () => void, prioritaire = false) {
  const cb = useRef(onEscape);

  // Garde toujours la dernière version du callback sans réabonner l'écouteur
  useEffect(() => {
    cb.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Petit formulaire intégré (création rapide) : il gère Échap lui-même, la modale reste ouverte
      if ((e.target as Element | null)?.closest?.('[data-echap-local]')) return;
      if (prioritaire) e.stopPropagation();
      cb.current();
    };
    const cible: Window | Document = prioritaire ? window : document;
    cible.addEventListener('keydown', handler as EventListener, prioritaire);
    return () => cible.removeEventListener('keydown', handler as EventListener, prioritaire);
  }, [active, prioritaire]);
}
