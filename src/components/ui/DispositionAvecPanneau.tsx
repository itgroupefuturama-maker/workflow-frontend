// Liste + panneau de détail intégré (pas de fenêtre superposée).
//   position="bas"    : le panneau s'affiche sous la liste (vue tableau, toute la largeur).
//   position="droite" : le panneau prend une colonne à droite et la liste se resserre (vue cartes).
// Réutilisable pour toute liste qui ouvre un détail (préférences, infos d'un passager…).
import type { ReactNode } from 'react';

export default function DispositionAvecPanneau({ panneau, position, largeur = 360, children }: {
  /** Contenu du panneau ; null = panneau fermé */
  panneau: ReactNode | null;
  position: 'bas' | 'droite';
  /** Largeur du panneau en position « droite » (px) */
  largeur?: number;
  children: ReactNode;
}) {
  if (position === 'droite') {
    return (
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">{children}</div>
        {panneau && (
          <aside className="sticky top-0 shrink-0" style={{ width: largeur }}>
            {panneau}
          </aside>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {children}
      {panneau}
    </div>
  );
}
