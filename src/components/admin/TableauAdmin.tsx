// Kit back office — tableau standard : barre d'outils (recherche + compteur + filtres), en-têtes,
// lignes squelettes au chargement, état vide. Les colonnes se décrivent une fois ; le rendu est commun.
import { useMemo, useState, type ReactNode } from 'react';
import { FiSearch, FiX, FiInbox } from 'react-icons/fi';

export interface ColonneAdmin<T> {
  cle: string;
  titre: ReactNode;
  rendu: (ligne: T) => ReactNode;
  align?: 'gauche' | 'droite' | 'centre';
  /** Classes de la cellule (ex. largeur) */
  className?: string;
}

const normaliser = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function TableauAdmin<T>({
  colonnes, lignes, cleLigne, chargement = false, texteRecherche, placeholderRecherche = 'Rechercher…',
  filtres, vide = 'Aucun élément pour le moment.', libelleCompte = 'élément', onClicLigne, totalServeur,
}: {
  colonnes: ColonneAdmin<T>[];
  lignes: T[];
  cleLigne: (ligne: T) => string;
  chargement?: boolean;
  /** Texte cherché dans une ligne ; absent = pas de recherche */
  texteRecherche?: (ligne: T) => string;
  placeholderRecherche?: string;
  /** Filtres supplémentaires affichés dans la barre d'outils */
  filtres?: ReactNode;
  vide?: ReactNode;
  /** « module » → « 3 modules » */
  libelleCompte?: string;
  /** Ligne cliquable (ex. ouvrir le détail) ; les boutons d'action arrêtent la propagation eux-mêmes */
  onClicLigne?: (ligne: T) => void;
  /** Liste paginée côté serveur : total réel affiché dans le compteur (au lieu des lignes de la page) */
  totalServeur?: number;
}) {
  const [recherche, setRecherche] = useState('');
  const visibles = useMemo(() => {
    const q = normaliser(recherche.trim());
    if (!q || !texteRecherche) return lignes;
    return lignes.filter((l) => normaliser(texteRecherche(l)).includes(q));
  }, [lignes, recherche, texteRecherche]);

  const alignCls = (a?: ColonneAdmin<T>['align']) => (a === 'droite' ? 'text-right' : a === 'centre' ? 'text-center' : 'text-left');
  const enChargement = chargement && lignes.length === 0;

  return (
    <div className="flex flex-col gap-3">
      {(texteRecherche || filtres) && (
        <div className="flex flex-wrap items-center gap-2">
          {texteRecherche && (
            <div className="relative w-full sm:w-72">
              <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={placeholderRecherche}
                aria-label={placeholderRecherche}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm placeholder:text-slate-400 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15 [&::-webkit-search-cancel-button]:hidden" />
              {recherche && (
                <button type="button" onClick={() => setRecherche('')} aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
              )}
            </div>
          )}
          {filtres}
          <span className="ml-auto text-xs text-slate-400">
            {totalServeur !== undefined
              ? <>{totalServeur.toLocaleString('fr-FR')} {libelleCompte}{totalServeur > 1 ? 's' : ''}</>
              : <>{visibles.length}{visibles.length !== lignes.length && ` sur ${lignes.length}`} {libelleCompte}{lignes.length > 1 ? 's' : ''}</>}
          </span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80">
            <tr>
              {colonnes.map((c) => (
                <th key={c.cle} scope="col"
                  className={`whitespace-nowrap px-4 py-2.5 text-2xs font-semibold uppercase tracking-wider text-slate-500 ${alignCls(c.align)} ${c.className ?? ''}`}>
                  {c.titre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {enChargement
              ? [0, 1, 2, 3].map((i) => (
                <tr key={i}>
                  {colonnes.map((c) => (
                    <td key={c.cle} className="px-4 py-3"><div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" /></td>
                  ))}
                </tr>
              ))
              : visibles.map((l) => (
                <tr key={cleLigne(l)} onClick={onClicLigne ? () => onClicLigne(l) : undefined}
                  className={`transition-colors hover:bg-ciel-clair/30 ${onClicLigne ? 'cursor-pointer' : ''}`}>
                  {colonnes.map((c) => (
                    <td key={c.cle} className={`px-4 py-2.5 align-middle ${alignCls(c.align)} ${c.className ?? ''}`}>{c.rendu(l)}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
        {!enChargement && visibles.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <FiInbox size={22} className="text-slate-300" aria-hidden="true" />
            <p className="text-sm text-slate-500">{lignes.length > 0 ? `Aucun résultat pour « ${recherche} ».` : vide}</p>
          </div>
        )}
      </div>
    </div>
  );
}
