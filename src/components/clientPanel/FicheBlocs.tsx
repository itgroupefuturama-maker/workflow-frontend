// Petits blocs de présentation partagés par les fiches du panneau (client facturé et bénéficiaire).
import type { ReactNode } from 'react';
import { FiClock } from 'react-icons/fi';

export function Carte({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <h3 className="flex items-center gap-2 border-b border-slate-100 bg-linear-to-r from-ciel-clair/70 to-white px-3 py-2 text-sm font-semibold text-marine">
        <span className="h-3.5 w-0.5 rounded-full bg-ciel" aria-hidden="true" />
        {titre}
      </h3>
      <div className="flex flex-col gap-2 px-3 py-2.5">{children}</div>
    </section>
  );
}

export function Ligne({ icon, label, valeur, vide = 'Non renseigné' }: { icon: ReactNode; label: string; valeur?: string | null; vide?: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ciel-clair text-marine">{icon}</span>
      <div className="min-w-0">
        <p className="text-2xs text-slate-500">{label}</p>
        {valeur ? (
          <p className="break-all text-sm text-slate-800">{valeur}</p>
        ) : (
          <p className="text-xs italic text-slate-400">{vide}</p>
        )}
      </div>
    </div>
  );
}

export interface OngletFiche<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
  pastille?: string | number;
  alerte?: boolean;
}

/** Barre d'onglets de la fiche (icône + libellé + pastille éventuelle). */
export function OngletsFiche<T extends string>({ onglets, actif, onChange }: { onglets: OngletFiche<T>[]; actif: T; onChange: (id: T) => void }) {
  return (
    <nav className="flex shrink-0 border-b border-slate-200 bg-white" role="tablist" aria-label="Sections de la fiche client">
      {onglets.map((o) => {
        const estActif = actif === o.id;
        return (
          <button
            key={o.id}
            role="tab"
            aria-selected={estActif}
            onClick={() => onChange(o.id)}
            className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 pb-2 pt-2.5 text-xs font-medium transition-colors ${
              estActif ? 'text-marine' : 'text-slate-400 hover:text-slate-700'
            }`}
          >
            <span className="relative">
              {o.icon}
              {o.alerte && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />}
            </span>
            <span className="flex max-w-full items-center gap-1 truncate">
              {o.label}
              {o.pastille !== undefined && (
                <span className={`rounded-full px-1 text-2xs font-semibold ${estActif ? 'bg-marine text-white' : 'bg-slate-100 text-slate-500'}`}>{o.pastille}</span>
              )}
            </span>
            {estActif && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-linear-to-r from-marine to-ciel" />}
          </button>
        );
      })}
    </nav>
  );
}

/** Bouton « Historique » sur la ligne du nom du client (libère une place dans la barre d'onglets). */
export function BoutonHistorique({ actif, onClick }: { actif: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={actif}
      title={actif ? 'Revenir aux onglets de la fiche' : 'Dernières transactions du client'}
      className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-2xs font-semibold ring-1 transition-colors ${
        actif ? 'bg-marine text-white ring-marine' : 'bg-white text-marine ring-ciel/50 hover:bg-ciel-clair'
      }`}>
      <FiClock size={12} /> Historique
    </button>
  );
}

/** Fond de l'en-tête de fiche : léger dégradé bleu ciel */
export const FOND_ENTETE_FICHE = 'bg-linear-to-br from-ciel-clair via-white to-white';
