// Services et spécifiques d'une ligne de billet, en deux lignes séparées :
// - Services = services annexes (bagage, siège, repas, lounge…) ;
// - Spécifiques = demandes spéciales du passager (SSR : fauteuil roulant, oxygène, animal…).
// Seuls les éléments choisis sont affichés ; « + Ajouter » ouvre la liste (avec recherche) et permet d'en créer un.
// Chaque élément choisi a une précision facultative (23 kg, 12A, chat 6 kg).
// Valeurs envoyées (inchangées) : non choisi = 'false', choisi = 'true', choisi avec précision = la précision.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Search, X } from 'lucide-react';
import ServiceSpecifiqueModal from './modals/ServiceSpecifiqueModal';

export interface ServiceDisponible {
  id: string; libelle: string; type?: string | null;
  /** Compris dans tout billet : coché d'office, toujours affiché au client (2026-12-16_SERVICES_INCLUS_PAR_DEFAUT) */
  inclusParDefaut?: boolean; valeurParDefaut?: string | null;
}

/** Valeur d'un service sur une nouvelle ligne : inclus = coché d'office (avec sa valeur par défaut), sinon vide */
export const valeurInitialeService = (s: ServiceDisponible) =>
  (s.inclusParDefaut ? s.valeurParDefaut?.trim() || 'true' : '');
export interface ValeurService { serviceSpecifiqueId: string; valeur: string }

type Famille = 'SERVICE' | 'SPECIFIQUE';
const FAMILLES: { type: Famille; titre: string; aide: string; creer: string }[] = [
  { type: 'SERVICE', titre: 'Services', aide: 'Bagage, siège, repas, salon…', creer: 'service' },
  { type: 'SPECIFIQUE', titre: 'Spécifiques', aide: 'Fauteuil roulant, oxygène, animal…', creer: 'spécifique' },
];

export const serviceChoisi = (valeur?: string | null) => !!valeur && valeur !== 'false';
const precisionDe = (valeur?: string | null) => (valeur && valeur !== 'true' && valeur !== 'false' ? valeur : '');
const exemple = (libelle: string) => {
  const l = libelle.toLowerCase();
  if (l.includes('bag')) return 'ex. 23 kg';
  if (l.includes('si') && (l.includes('ège') || l.includes('eat'))) return 'ex. 12A';
  if (l.includes('pet') || l.includes('animal')) return 'ex. chat 6 kg';
  if (l.includes('meal') || l.includes('repas')) return 'ex. végétarien';
  return 'précision';
};
const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

interface Props {
  services: ServiceDisponible[];
  valeurs: ValeurService[];
  onChange: (valeurs: ValeurService[]) => void;
  disabled?: boolean;
  /** Affichage serré (ligne en tableau) */
  compact?: boolean;
}

export default function ChampsServicesLigne({ services, valeurs, onChange, disabled, compact }: Props) {
  const valeurDe = (id: string) => valeurs.find((v) => v.serviceSpecifiqueId === id)?.valeur ?? '';
  const majValeur = (id: string, valeur: string) => {
    const existe = valeurs.some((v) => v.serviceSpecifiqueId === id);
    onChange(existe
      ? valeurs.map((v) => (v.serviceSpecifiqueId === id ? { ...v, valeur } : v))
      : [...valeurs, { serviceSpecifiqueId: id, valeur }]);
  };

  return (
    <div className={`flex flex-col ${compact ? 'gap-1.5 min-w-[320px]' : 'gap-3'}`}>
      {FAMILLES.map((f) => {
        const liste = services.filter((s) => (s.type === 'SPECIFIQUE' ? 'SPECIFIQUE' : 'SERVICE') === f.type);
        const choisis = liste.filter((s) => serviceChoisi(valeurDe(s.id)));
        return (
          <div key={f.type} className="flex flex-wrap items-center gap-1.5">
            <span className={`shrink-0 text-2xs font-semibold uppercase tracking-wide text-slate-500 ${compact ? 'w-20' : 'w-24'}`} title={f.aide}>
              {f.titre}
            </span>
            {choisis.map((s) => {
              const precision = precisionDe(valeurDe(s.id));
              return (
                <span key={s.id} className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-indigo-800"
                  title={s.inclusParDefaut ? 'Inclus dans tous les billets : toujours affiché au client, même retiré ici' : undefined}>
                  {s.libelle}
                  {s.inclusParDefaut && <span className="rounded bg-emerald-100 px-1 text-2xs font-semibold text-emerald-700">inclus</span>}
                  <input type="text" value={precision} disabled={disabled} placeholder={exemple(s.libelle)} maxLength={40}
                    aria-label={`Précision pour ${s.libelle}`}
                    onChange={(e) => majValeur(s.id, e.target.value.trim() ? e.target.value : 'true')}
                    className="h-6 w-24 rounded-md border border-indigo-200 bg-white px-1.5 text-xs font-normal text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none" />
                  <button type="button" disabled={disabled} onClick={() => majValeur(s.id, 'false')} aria-label={`Retirer ${s.libelle}`}
                    className="rounded p-0.5 text-indigo-400 hover:bg-indigo-100 hover:text-indigo-700">
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              );
            })}
            {!choisis.length && <span className="text-xs text-slate-400">Aucun</span>}
            <AjoutService famille={f} disponibles={liste.filter((s) => !serviceChoisi(valeurDe(s.id)))} disabled={disabled}
              onChoisir={(id) => majValeur(id, 'true')} />
          </div>
        );
      })}
    </div>
  );
}

/** Bouton « + Ajouter » et sa liste déroulante (dans un portail : jamais coupée par un tableau ou une modal) */
function AjoutService({ famille, disponibles, disabled, onChoisir }: {
  famille: (typeof FAMILLES)[number];
  disponibles: ServiceDisponible[];
  disabled?: boolean;
  onChoisir: (id: string) => void;
}) {
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [recherche, setRecherche] = useState('');
  const [creation, setCreation] = useState<string | null>(null);

  const fermer = () => { setPos(null); setRecherche(''); };
  const ouvrir = () => {
    const r = bouton.current?.getBoundingClientRect();
    if (!r) return;
    const hauteur = 300;
    const top = r.bottom + hauteur > window.innerHeight ? Math.max(8, r.top - hauteur - 4) : r.bottom + 4;
    setPos({ top, left: Math.min(r.left, window.innerWidth - 288) });
  };

  // Fermeture : clic à l'extérieur, défilement ou redimensionnement (la position ne suivrait plus le bouton)
  useEffect(() => {
    if (!pos) return;
    const clic = (e: MouseEvent) => {
      if (!panneau.current?.contains(e.target as Node) && !bouton.current?.contains(e.target as Node)) fermer();
    };
    const defile = (e: Event) => { if (!panneau.current?.contains(e.target as Node)) fermer(); };
    document.addEventListener('mousedown', clic);
    window.addEventListener('scroll', defile, true);
    window.addEventListener('resize', fermer);
    return () => {
      document.removeEventListener('mousedown', clic);
      window.removeEventListener('scroll', defile, true);
      window.removeEventListener('resize', fermer);
    };
  }, [pos]);

  const filtres = useMemo(() => {
    const q = sansAccents(recherche.trim());
    return q ? disponibles.filter((s) => sansAccents(s.libelle).includes(q)) : disponibles;
  }, [disponibles, recherche]);

  return (
    <>
      <button ref={bouton} type="button" disabled={disabled} onClick={() => (pos ? fermer() : ouvrir())} aria-expanded={!!pos}
        className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-500 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50">
        <Plus size={12} aria-hidden="true" /> Ajouter
      </button>
      {pos && createPortal(
        <div ref={panneau} role="dialog" aria-label={`Ajouter : ${famille.titre.toLowerCase()}`}
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-[10000] w-72 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.stopPropagation(); fermer(); bouton.current?.focus(); }
            if (e.key === 'Enter' && filtres.length === 1) { e.preventDefault(); onChoisir(filtres[0].id); fermer(); }
          }}>
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
            <Search size={14} className="text-slate-400" aria-hidden="true" />
            <input type="text" value={recherche} autoFocus onChange={(e) => setRecherche(e.target.value)}
              placeholder={`Chercher un ${famille.creer}…`} className="w-full text-sm outline-none placeholder:text-slate-400" />
          </div>
          <ul className="max-h-52 overflow-y-auto py-1">
            {filtres.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => { onChoisir(s.id); fermer(); }}
                  className="w-full px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-indigo-50 hover:text-indigo-800">
                  {s.libelle}
                </button>
              </li>
            ))}
            {!filtres.length && (
              <li className="px-3 py-2 text-xs text-slate-400">
                {disponibles.length ? 'Aucun résultat.' : `Tous les ${famille.titre.toLowerCase()} sont déjà ajoutés.`}
              </li>
            )}
          </ul>
          <button type="button" onClick={() => { setCreation(recherche.trim()); fermer(); }}
            className="flex w-full items-center gap-1 border-t border-slate-100 px-3 py-2 text-left text-xs font-semibold text-indigo-600 hover:bg-indigo-50">
            <Plus size={12} aria-hidden="true" />
            {recherche.trim() ? `Créer le ${famille.creer} « ${recherche.trim()} »` : `Nouveau ${famille.creer}`}
          </button>
        </div>,
        document.body,
      )}
      {creation !== null && createPortal(
        <ServiceSpecifiqueModal isOpen auDessus typeService="TICKET" defaultType={famille.type}
          libelleInitial={creation} onClose={() => setCreation(null)} onCree={(s) => onChoisir(s.id)} />,
        document.body,
      )}
    </>
  );
}
