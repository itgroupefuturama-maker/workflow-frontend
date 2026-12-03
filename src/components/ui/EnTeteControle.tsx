// src/components/ui/EnTeteControle.tsx
// En-tête lisible d'une colonne du tableau de contrôle, avec l'explication au survol (Vente / Achat).

import { Info } from 'lucide-react';
import { COLONNES_CONTROLE, aideColonneControle } from '../../utils/controleAffichage';

export default function EnTeteControle({ col }: { col: string }) {
  const def = COLONNES_CONTROLE[col];
  const label = def?.label ?? col;
  const aExplication = !!(def?.aide || def?.vente || def?.achat);
  return (
    <span className="inline-flex max-w-[150px] items-start gap-1 whitespace-normal leading-snug" title={aideColonneControle(col)}>
      <span className="line-clamp-2">{label}</span>
      {aExplication && <Info size={11} className="mt-[1px] shrink-0 opacity-50" aria-hidden="true" />}
    </span>
  );
}
