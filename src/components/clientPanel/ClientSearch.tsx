// Recherche d'un client (facturé par défaut, ou bénéficiaire) par code ou libellé, côté serveur.
// Sans saisie : les clients récemment consultés par l'agent (recentsClients.ts, instantané), puis la liste
// complète paginée — chargée d'office s'il n'y a pas d'historique, sinon à la demande.
// Bénéficiaires : FRONTEND_PROMPT_NOTES_BENEFICIAIRE_DIRECT.md (`search` sur code + libellé,
// `statut=ACTIF` accepté, `factures[].clientFacture` inclus : on n'en lit que l'essentiel).
import { useEffect, useState, type ReactNode } from 'react';
import { FiSearch, FiX, FiLoader, FiClock, FiChevronDown, FiList } from 'react-icons/fi';
import axiosInstance from '../../service/Axios';
import type { ClientType } from './notes/clientNotes';
import TypeClientBadge from '../ui/TypeClientBadge';
import { depuis, useClientsRecents } from './recentsClients';

const MIN_CHARS = 2;
const DEBOUNCE_MS = 300;
const LIMITE_LISTE = 20;

/** Champs lus dans un résultat de recherche (facturé ou bénéficiaire). */
export interface ClientTrouve {
  id: string;
  code: string;
  libelle: string;
  statut: string;
  typeClient?: string | null;
  /** Bénéficiaire uniquement : ses clients facturés. */
  factures?: { clientFacture: { id: string; code: string; libelle: string; statut: string; typeClient?: string | null } }[];
}

const LIBELLES: Record<ClientType, { route: string; placeholder: string; aria: string; tous: string }> = {
  FACTURE: { route: '/client-factures', placeholder: 'Rechercher un client facturé (nom ou code)…', aria: 'Rechercher un client facturé', tous: 'Tous les clients facturés' },
  BENEFICIAIRE: { route: '/client-beneficiaires', placeholder: 'Rechercher un bénéficiaire (nom ou code)…', aria: 'Rechercher un bénéficiaire', tous: 'Tous les bénéficiaires' },
};

interface PageListe { page: number; items: ClientTrouve[]; total: number; totalPages: number; erreur: string | null }

/** Une ligne cliquable : libellé, code, statut, badge de type (+ contenu à droite facultatif) */
function LigneClient({ c, onClick, aDroite, icone }: { c: Pick<ClientTrouve, 'libelle' | 'code' | 'statut' | 'typeClient'>; onClick: () => void; aDroite?: ReactNode; icone?: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none">
      {icone}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-800">{c.libelle}</p>
        <p className="font-mono text-2xs text-slate-400">
          {c.code}
          {c.statut === 'INACTIF' && <span className="ml-2 font-sans text-red-400">inactif</span>}
        </p>
      </div>
      {aDroite}
      <TypeClientBadge type={c.typeClient} />
    </button>
  );
}

const titreBloc = 'text-sm font-semibold text-slate-800';

export default function ClientSearch({
  onSelect, type = 'FACTURE', actifsSeulement = false,
}: {
  onSelect: (id: string, client: ClientTrouve) => void;
  type?: ClientType;
  /** Bénéficiaires : n'interroge que les clients actifs (`statut=ACTIF`). */
  actifsSeulement?: boolean;
}) {
  const textes = LIBELLES[type];
  const { recents, ajouter, retirer, vider } = useClientsRecents(type);
  const [maintenant] = useState(() => Date.now());

  // ── Recherche (≥ 2 caractères) — résultat rangé sous sa requête : pas de setState synchrone dans l'effet
  const [query, setQuery] = useState('');
  const [recherche, setRecherche] = useState<{ q: string; results: ClientTrouve[]; erreur: string | null } | null>(null);
  const q = query.trim();
  const enRecherche = q.length >= MIN_CHARS;

  useEffect(() => {
    if (q.length < MIN_CHARS) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const params: Record<string, string | number> = { page: 1, limit: 10, search: q };
        if (actifsSeulement && type === 'BENEFICIAIRE') params.statut = 'ACTIF';
        const res = await axiosInstance.get(textes.route, { params });
        if (cancelled) return;
        if (!res.data.success) throw new Error();
        setRecherche({ q, results: (res.data.data?.data ?? []) as ClientTrouve[], erreur: null });
      } catch {
        if (!cancelled) setRecherche({ q, results: [], erreur: 'Recherche impossible pour le moment' });
      }
    }, DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [q, type, actifsSeulement, textes.route]);

  const resultat = recherche?.q === q ? recherche : null;
  const loading = enRecherche && !resultat;

  // ── Liste complète : d'office sans historique, sinon à la demande ; 20 par page
  const [listeOuverte, setListeOuverte] = useState(() => recents.length === 0);
  const [pageVoulue, setPageVoulue] = useState(1);
  const [essai, setEssai] = useState(0);
  const [liste, setListe] = useState<PageListe | null>(null);

  useEffect(() => {
    if (!listeOuverte) return;
    let annule = false;
    const params: Record<string, string | number> = { page: pageVoulue, limit: LIMITE_LISTE };
    if (actifsSeulement && type === 'BENEFICIAIRE') params.statut = 'ACTIF';
    axiosInstance.get(textes.route, { params })
      .then((res) => {
        if (annule) return;
        if (!res.data.success) throw new Error();
        const d = res.data.data ?? {};
        const items = (d.data ?? []) as ClientTrouve[];
        setListe((prev) => ({
          page: pageVoulue,
          items: pageVoulue === 1 ? items : [...(prev?.items ?? []), ...items.filter((x) => !prev?.items.some((p) => p.id === x.id))],
          total: Number(d.meta?.total) || items.length,
          totalPages: Number(d.meta?.totalPages) || 1,
          erreur: null,
        }));
      })
      .catch(() => {
        if (!annule) setListe((prev) => ({ page: prev?.page ?? 0, items: prev?.items ?? [], total: prev?.total ?? 0, totalPages: prev?.totalPages ?? 1, erreur: 'Liste indisponible pour le moment' }));
      });
    return () => { annule = true; };
  }, [listeOuverte, pageVoulue, essai, type, actifsSeulement, textes.route]);

  const chargementListe = listeOuverte && !liste?.erreur && (liste?.page ?? 0) < pageVoulue;

  const choisir = (c: ClientTrouve) => {
    ajouter(c);
    onSelect(c.id, c);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={textes.placeholder}
          aria-label={textes.aria}
          className="w-full pl-9 pr-9 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400"
        />
        {loading ? (
          <FiLoader className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 animate-spin" size={15} />
        ) : query && (
          <button
            onClick={() => setQuery('')}
            aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
          >
            <FiX size={14} />
          </button>
        )}
      </div>

      {enRecherche ? (
        <>
          {resultat?.erreur && <p className="text-xs text-red-500 text-center py-4">{resultat.erreur}</p>}
          {resultat && !resultat.erreur && resultat.results.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-6">Aucun client trouvé pour « {q} ».</p>
          )}
          {resultat && resultat.results.length > 0 && (
            <ul className="flex flex-col divide-y divide-slate-100 bg-white border border-slate-200 rounded-lg overflow-hidden">
              {resultat.results.map((c) => <li key={c.id}><LigneClient c={c} onClick={() => choisir(c)} /></li>)}
            </ul>
          )}
        </>
      ) : (
        <>
          {q.length > 0 && (
            <p className="text-2xs text-slate-400">Encore {MIN_CHARS - q.length} caractère pour lancer la recherche.</p>
          )}

          {/* ── Récemment consultés ── */}
          {recents.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <h4 className={`${titreBloc} flex items-center gap-1.5`}><FiClock size={11} /> Récemment consultés</h4>
                <button type="button" onClick={vider} className="text-2xs font-medium text-slate-400 hover:text-slate-700">Effacer</button>
              </div>
              <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {recents.map((r) => (
                  <li key={r.id} className="group flex items-center hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <LigneClient c={r} onClick={() => choisir({ id: r.id, code: r.code, libelle: r.libelle, statut: r.statut, typeClient: r.typeClient })}
                        aDroite={<span className="shrink-0 text-2xs text-slate-400">{depuis(r.consulteLe, maintenant)}</span>} />
                    </div>
                    <button type="button" onClick={() => retirer(r.id)} aria-label={`Retirer ${r.libelle} de l'historique`} title="Retirer de l'historique"
                      className="mr-1.5 shrink-0 rounded p-1 text-slate-300 opacity-0 hover:bg-slate-200 hover:text-slate-700 group-hover:opacity-100 focus-visible:opacity-100">
                      <FiX size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* ── Liste complète ── */}
          {!listeOuverte ? (
            <button type="button" onClick={() => setListeOuverte(true)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 py-2 text-xs font-medium text-slate-500 hover:border-slate-400 hover:bg-white hover:text-slate-800">
              <FiList size={13} /> Parcourir {textes.tous.toLowerCase()}
            </button>
          ) : (
            <div className="flex flex-col gap-1.5">
              <h4 className={titreBloc}>
                {textes.tous}{liste && liste.total > 0 && <span className="ml-1 font-semibold normal-case tracking-normal text-slate-400">· {liste.total.toLocaleString('fr-FR')}</span>}
              </h4>
              {liste && liste.items.length > 0 && (
                <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {liste.items.map((c) => <li key={c.id}><LigneClient c={c} onClick={() => choisir(c)} /></li>)}
                </ul>
              )}
              {chargementListe && (
                <div className="flex flex-col gap-1.5" aria-busy="true">
                  {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}
                </div>
              )}
              {liste?.erreur && (
                <p className="py-2 text-center text-xs text-red-500">
                  {liste.erreur} · <button type="button" onClick={() => { setListe((p) => p && { ...p, erreur: null }); setEssai((n) => n + 1); }} className="font-semibold underline">Réessayer</button>
                </p>
              )}
              {liste && !liste.erreur && !chargementListe && liste.items.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-400">Aucun client.</p>
              )}
              {liste && !liste.erreur && !chargementListe && liste.page < liste.totalPages && (
                <button type="button" onClick={() => setPageVoulue(liste.page + 1)}
                  className="flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium text-slate-500 hover:bg-white hover:text-slate-800">
                  <FiChevronDown size={13} /> Afficher plus ({(liste.total - liste.items.length).toLocaleString('fr-FR')} restants)
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const TYPES_RECHERCHE: { value: ClientType; label: string }[] = [
  { value: 'FACTURE', label: 'Client facturé' },
  { value: 'BENEFICIAIRE', label: 'Bénéficiaire' },
];

/** Choix du type de client à rechercher (au-dessus de ClientSearch). */
export function ChoixTypeRecherche({ valeur, onChange }: { valeur: ClientType; onChange: (t: ClientType) => void }) {
  return (
    <div role="radiogroup" aria-label="Type de client" className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-50 p-0.5">
      {TYPES_RECHERCHE.map((d) => (
        <button
          key={d.value}
          type="button"
          role="radio"
          aria-checked={valeur === d.value}
          onClick={() => onChange(d.value)}
          className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
            valeur === d.value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {d.label}
        </button>
      ))}
    </div>
  );
}
