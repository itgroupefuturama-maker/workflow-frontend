// En-tête compact des pages de prestation (tous les modules) : une seule bande blanche au lieu du
// bloc gris (fil d'étapes + carte d'infos + pilules) recodé dans chaque page.
//
//   [Fil d'étapes] │ [Sous-onglets]                       [actions] [infos]
//
// Passe à la ligne tout seul sur un écran étroit.
import type { ReactNode } from 'react';
import FilEtapes, { type BreadcrumbItem } from './FilEtapes';
import SousOnglets, { type SousOnglet } from './SousOnglets';

interface EnTeteDossierProps<T extends string> {
  etapes: BreadcrumbItem[];
  /** Sous-onglets de la page (facultatif) */
  onglets?: SousOnglet<T>[];
  ongletActif?: T;
  onOngletChange?: (id: T) => void;
  /** Boutons d'action (ajouter, trier, actualiser…) */
  actions?: ReactNode;
  /** Carte d'infos à droite (dossier actif, billet, en-tête…) */
  infos?: ReactNode;
  /** Couleur du module (trait sous l'onglet actif) */
  accent?: string;
}

export default function EnTeteDossier<T extends string>({
  etapes, onglets, ongletActif, onOngletChange, actions, infos, accent,
}: EnTeteDossierProps<T>) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 pb-2">
      {etapes.length > 0 && <FilEtapes items={etapes} />}
      {onglets && ongletActif != null && onOngletChange && (
        <>
          {etapes.length > 0 && <span className="hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />}
          <div className="-mb-2 flex self-stretch">
            <SousOnglets onglets={onglets} actif={ongletActif} onChange={onOngletChange} accent={accent} />
          </div>
        </>
      )}
      {(actions || infos) && (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {actions}
          {infos}
        </div>
      )}
    </div>
  );
}
