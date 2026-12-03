// Liste des demandes d'hôtel (reçues par l'agent hôtel ou envoyées par l'agent billetterie),
// avec le détail de la demande choisie dans une colonne à droite (DispositionAvecPanneau).
import { useEffect, useState } from 'react';
import { FiChevronLeft, FiChevronRight, FiHome, FiInbox, FiLoader, FiRefreshCw } from 'react-icons/fi';
import DispositionAvecPanneau from '../../../../components/ui/DispositionAvecPanneau';
import DemandeHotelDetail from './DemandeHotelDetail';
import {
  formatDateHeure, listerDemandesHotel, nomPersonne, STATUT_DEMANDE_HOTEL,
  type DemandeHotel, type ErreurDemandeHotel, type PageDemandesHotel, type StatutDemandeHotel,
} from '../../../../app/front_office/demandeHotel';

export type VueDemandes = 'recues' | 'envoyees';

const dateCourte = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '?');

export default function ListeDemandesHotel({ vueInitiale = 'recues', idSelectionne, onSelection }: {
  vueInitiale?: VueDemandes;
  /** Demande affichée à droite (contrôlée par la page, ex. ?id= dans l'URL) ; sinon état local */
  idSelectionne?: string | null;
  onSelection?: (id: string | null) => void;
}) {
  const [vue, setVue] = useState<VueDemandes>(vueInitiale);
  const [statut, setStatut] = useState<StatutDemandeHotel | ''>('');
  const [page, setPage] = useState(1);
  const [recharge, setRecharge] = useState(0);
  const [selectionLocale, setSelectionLocale] = useState<string | null>(null);
  const selection = idSelectionne !== undefined ? idSelectionne : selectionLocale;
  const choisir = (id: string | null) => (onSelection ? onSelection(id) : setSelectionLocale(id));

  const cle = JSON.stringify({ vue, statut, page, recharge });
  const [resultat, setResultat] = useState<{ cle: string; page: PageDemandesHotel | null; erreur: string | null } | null>(null);
  useEffect(() => {
    const { vue: v, statut: s, page: p } = JSON.parse(cle) as { vue: VueDemandes; statut: StatutDemandeHotel | ''; page: number };
    let annule = false;
    listerDemandesHotel({ ...(v === 'recues' ? { assigneA: 'moi' } : { demandePar: 'moi' }), ...(s ? { statut: s } : {}), page: p, limit: 20 })
      .then((r) => { if (!annule) setResultat({ cle, page: r, erreur: null }); })
      .catch((e: ErreurDemandeHotel) => { if (!annule) setResultat({ cle, page: null, erreur: e.message }); });
    return () => { annule = true; };
  }, [cle]);

  const chargement = resultat?.cle !== cle;
  const donnees = resultat?.page;
  // Mise à jour d'une demande depuis le détail : on la remplace dans la liste sans recharger
  const [majs, setMajs] = useState<Record<string, DemandeHotel>>({});
  const demandes = (donnees?.data ?? []).map((d) => majs[d.id] ?? d);
  const meta = donnees?.meta ?? { total: 0, page: 1, limit: 20, totalPages: 1 };

  const changerVue = (v: VueDemandes) => { setVue(v); setPage(1); choisir(null); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {([['recues', 'Reçues (à traiter)'], ['envoyees', 'Envoyées']] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => changerVue(v)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${vue === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{l}</button>
          ))}
        </div>
        <select value={statut} onChange={(e) => { setStatut(e.target.value as StatutDemandeHotel | ''); setPage(1); }}
          className="h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200">
          <option value="">Tous les statuts</option>
          {(Object.keys(STATUT_DEMANDE_HOTEL) as StatutDemandeHotel[]).map((s) => <option key={s} value={s}>{STATUT_DEMANDE_HOTEL[s].label}</option>)}
        </select>
        <button type="button" onClick={() => setRecharge((n) => n + 1)} title="Actualiser"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900">
          <FiRefreshCw size={13} className={chargement ? 'animate-spin' : ''} />
        </button>
        <span className="ml-auto text-xs text-slate-500">{meta.total} demande{meta.total > 1 ? 's' : ''}</span>
      </div>

      <DispositionAvecPanneau position="droite" largeur={560}
        panneau={selection ? (
          <DemandeHotelDetail key={selection} id={selection} onFermer={() => choisir(null)}
            onMaj={(d) => setMajs((m) => ({ ...m, [d.id]: d }))} />
        ) : null}>
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          {resultat?.erreur && !chargement ? (
            <p className="px-4 py-6 text-center text-sm text-red-600">{resultat.erreur}</p>
          ) : chargement && !donnees ? (
            <p className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400"><FiLoader className="animate-spin" /> Chargement…</p>
          ) : demandes.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <FiInbox size={26} className="mx-auto mb-2 opacity-50" />
              <p className="text-tableau">{vue === 'recues' ? 'Aucune demande d\'hôtel à traiter' : 'Vous n\'avez envoyé aucune demande d\'hôtel'}</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {demandes.map((d) => {
                const st = STATUT_DEMANDE_HOTEL[d.statut];
                const actif = d.id === selection;
                const faites = d.taches.filter((t) => t.fait).length;
                return (
                  <li key={d.id}>
                    <button type="button" onClick={() => choisir(actif ? null : d.id)}
                      className={`flex w-full items-start gap-3 border-l-2 px-4 py-2.5 text-left transition-colors ${actif ? 'border-l-slate-900 bg-slate-100' : 'border-l-transparent hover:bg-slate-50'}`}>
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-600"><FiHome size={13} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-tableau font-semibold text-slate-900">{d.ville ?? '—'}</span>
                          <span className="text-xs text-slate-500">{dateCourte(d.dateArrivee)} → {dateCourte(d.dateDepart)}{d.nuits != null && ` · ${d.nuits} nuit${d.nuits > 1 ? 's' : ''}`}</span>
                          {d.priorite === 'URGENTE' && <span className="rounded-full bg-red-600 px-1.5 text-2xs font-semibold text-white">Urgente</span>}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          Dossier N° {d.numeroDossierCommun}{d.ligne && <> · {d.ligne.referenceLigne}</>}
                          {' · '}{vue === 'recues' ? `de ${nomPersonne(d.demandePar) || '—'}` : `à ${nomPersonne(d.assigneA) || '—'}`}
                          {' · '}{formatDateHeure(d.createdAt)}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${st.badge}`}>{st.label}</span>
                        {d.taches.length > 0 && <span className="text-2xs tabular-nums text-slate-400">{faites}/{d.taches.length} tâches</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-end gap-1 border-t border-slate-200 px-3 py-2 text-xs text-slate-500">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 disabled:opacity-40"><FiChevronLeft size={13} /></button>
              <span className="px-1 tabular-nums">{meta.page} / {meta.totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))} disabled={page >= meta.totalPages}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 disabled:opacity-40"><FiChevronRight size={13} /></button>
            </div>
          )}
        </div>
      </DispositionAvecPanneau>
    </div>
  );
}
