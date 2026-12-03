// Résultats et statistiques par dossier commun, sur une seule page :
//   à gauche, la liste des dossiers sert de filtre ; à droite, les ventes du dossier choisi.
// Les montants viennent de l'état de vente (table Contrôle, colonnes facture) filtré par dossier :
// GET /dashboard/liste-par-periode-module-client?numDosCommun=… (FRONTEND_PROMPT_ETAT_VENTE_FILTRE_DOSSIER.md).
import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FiAlertCircle, FiArrowLeft, FiChevronLeft, FiChevronRight, FiFileText, FiFolder, FiRefreshCw, FiSearch, FiX,
} from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../app/store';
import { fetchDossiersCommunsPaginated, type DossierCommun } from '../../../../app/front_office/dossierCommunSlice';
import {
  chargerEtatVente, messageErreurEtatVente, type EtatVenteLigne,
} from '../../../../app/front_office/parametre_dashboard/dashboardSlice';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import { beneficiairesEtatVente, dateEtatVente, totauxEtatVente, type TotauxEtatVente } from '../../../../utils/etatVenteAffichage';

const useAppDispatch = () => useDispatch<AppDispatch>();

// ─── Helpers ──────────────────────────────────────────────────

const MODULE_COULEURS: Record<string, string> = {
  ticketing: '#3B82F6', hotel: '#10B981', visa: '#F59E0B', assurance: '#8B5CF6', attestation: '#EF4444',
};
const couleurModule = (nom: string) => MODULE_COULEURS[nom.toLowerCase()] ?? '#64748b';

const formatAriary = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' Ar';
const formatDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');

const STATUT_DOSSIER: Record<string, { label: string; cls: string }> = {
  CREER: { label: 'Ouvert', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  ANNULER: { label: 'Annulé', cls: 'bg-red-50 text-red-700 ring-red-200' },
};
const BadgeStatut = ({ statut }: { statut: string }) => {
  const s = STATUT_DOSSIER[statut] ?? { label: statut, cls: 'bg-slate-100 text-slate-600 ring-slate-200' };
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${s.cls}`}>{s.label}</span>;
};

const modulesDuDossier = (d: DossierCommun) =>
  (d.dossierCommunColab ?? []).filter((c) => c.status === 'CREER').map((c) => c.module?.nom).filter(Boolean) as string[];

const Indicateur = ({ label, valeur, accent = false }: { label: string; valeur: string; accent?: boolean }) => (
  <div className={`rounded-lg border px-4 py-2.5 ${accent ? 'border-slate-900 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'}`}>
    <p className={`text-2xs font-medium uppercase tracking-wide ${accent ? 'text-white/60' : 'text-slate-400'}`}>{label}</p>
    <p className={`mt-0.5 text-base font-semibold tabular-nums ${accent ? 'text-white' : 'text-slate-900'}`}>{valeur}</p>
  </div>
);

const CellulesTotaux = ({ t, cls }: { t: TotauxEtatVente; cls: string }) => (
  <>
    <td className={cls}>{formatAriary(t.prixAchat)}</td>
    <td className={cls}>{formatAriary(t.commission)}</td>
    <td className={cls}>{formatAriary(t.taxe)}</td>
    <td className={cls}>{formatAriary(t.prixClient)}</td>
  </>
);

const COLONNES = ['Prestation', 'Ligne', 'Date', 'Fournisseur', 'Passagers', 'Prix achat', 'Commission', 'Taxe', 'Prix client TTC'];
const NB_TEXTE = 5;

// ─── Composant ────────────────────────────────────────────────

const PageResultatStatDossierCommun = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // ── Liste des dossiers (filtre) ──
  const {
    listData: dossiers = [],
    listMeta: meta = { total: 0, page: 1, limit: 20, totalPages: 1 },
    listLoading: chargementDossiers,
  } = useSelector((state: RootState) => state.dossierCommun);

  const [recherche, setRecherche] = useState('');
  const rechercheDiff = useDebouncedValue(recherche, 400);
  const [page, setPage] = useState(1);
  const [rechercheVue, setRechercheVue] = useState(rechercheDiff);
  if (rechercheVue !== rechercheDiff) { setRechercheVue(rechercheDiff); setPage(1); }

  const chargerDossiers = () =>
    dispatch(fetchDossiersCommunsPaginated({ page, limit: 20, search: rechercheDiff || undefined }));
  useEffect(() => {
    dispatch(fetchDossiersCommunsPaginated({ page, limit: 20, search: rechercheDiff || undefined }));
  }, [dispatch, page, rechercheDiff]);

  // Dossier choisi : ?dossier=N dans l'URL (lien partageable), sinon le premier de la liste
  const numeroChoisi = searchParams.get('dossier') ?? (dossiers[0] ? String(dossiers[0].numero) : null);
  const dossierChoisi = dossiers.find((d) => String(d.numero) === numeroChoisi) ?? null;
  const choisir = (numero: number) => setSearchParams({ dossier: String(numero) }, { replace: true });

  // ── Ventes du dossier choisi (résultat local) ──
  const [actualisation, setActualisation] = useState(0);
  const cle = numeroChoisi ? `${numeroChoisi}#${actualisation}` : null;
  const [resultat, setResultat] = useState<{ cle: string; lignes: EtatVenteLigne[]; erreur: string | null } | null>(null);

  useEffect(() => {
    if (!cle) return;
    let annule = false;
    chargerEtatVente({ numDosCommun: cle.split('#')[0], toutes: true })
      .then((r) => { if (!annule) setResultat({ cle, lignes: r.data, erreur: null }); })
      .catch((err) => { if (!annule) setResultat({ cle, lignes: [], erreur: messageErreurEtatVente(err) }); });
    return () => { annule = true; };
  }, [cle]);

  const chargementVentes = !!cle && resultat?.cle !== cle;
  const ventes = useMemo(() => (resultat && resultat.cle === cle ? resultat.lignes : []), [resultat, cle]);
  const erreurVentes = resultat && resultat.cle === cle ? resultat.erreur : null;

  // Regroupement par module
  const parModule = useMemo(() => {
    const m = new Map<string, EtatVenteLigne[]>();
    for (const l of ventes) {
      const nom = l.module?.nom ?? '—';
      if (!m.has(nom)) m.set(nom, []);
      m.get(nom)!.push(l);
    }
    return [...m.entries()];
  }, [ventes]);
  const total = totauxEtatVente(ventes);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête ── */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <button type="button" onClick={() => navigate('/')} title="Retour"
          className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
          <FiArrowLeft size={16} />
        </button>
        <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-slate-900">Résultats et statistiques</h1>
        <p className="hidden truncate text-xs text-slate-400 lg:block">Achat, commission et prix client de chaque dossier commun</p>
      </header>

      <div className="flex min-h-0 flex-1">

        {/* ── Filtre : liste des dossiers ── */}
        <aside className="flex w-80 shrink-0 flex-col border-r border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-100 p-3">
            <div className="relative flex-1">
              <FiSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="N° dossier, client, réf…"
                className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs outline-none focus:bg-white focus:ring-2 focus:ring-slate-200" />
              {recherche && (
                <button type="button" onClick={() => setRecherche('')} title="Effacer"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={12} /></button>
              )}
            </div>
            <button type="button" onClick={chargerDossiers} disabled={chargementDossiers} title="Actualiser la liste"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50">
              <FiRefreshCw size={13} className={chargementDossiers ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {chargementDossiers && dossiers.length === 0 ? (
              <div className="space-y-2 p-3">
                {[...Array(6)].map((_, i) => <div key={i} className="h-14 animate-pulse rounded-md bg-slate-100" />)}
              </div>
            ) : dossiers.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">{recherche ? `Aucun dossier pour « ${recherche} »` : 'Aucun dossier'}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {dossiers.map((d) => {
                  const actif = String(d.numero) === numeroChoisi;
                  return (
                    <li key={d.id}>
                      <button type="button" onClick={() => choisir(d.numero)} aria-current={actif}
                        className={`flex w-full flex-col gap-1 border-l-2 px-3 py-2.5 text-left transition-colors ${actif ? 'border-l-slate-900 bg-slate-100' : 'border-l-transparent hover:bg-slate-50'}`}>
                        <span className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-tableau font-semibold text-slate-900">
                            <FiFolder size={12} className="text-slate-400" /> N° {d.numero}
                          </span>
                          <BadgeStatut statut={d.status} />
                        </span>
                        <span className="truncate text-xs text-slate-600">{d.clientfacture?.libelle ?? 'Client non défini'}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-2xs text-slate-400">
                          {formatDate(d.createdAt)}
                          {d.referenceTravelPlaner && <span className="font-mono">· {d.referenceTravelPlaner}</span>}
                          {modulesDuDossier(d).map((m) => (
                            <span key={m} className="inline-flex items-center gap-1 capitalize text-slate-500">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: couleurModule(m) }} />{m}
                            </span>
                          ))}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-xs text-slate-500">
            <span>{meta.total} dossier{meta.total > 1 ? 's' : ''}</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} title="Page précédente"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40"><FiChevronLeft size={13} /></button>
              <span className="px-1 tabular-nums">{meta.page} / {Math.max(1, meta.totalPages)}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))} disabled={page >= meta.totalPages} title="Page suivante"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 hover:bg-slate-50 disabled:opacity-40"><FiChevronRight size={13} /></button>
            </div>
          </div>
        </aside>

        {/* ── Résultats du dossier ── */}
        <main className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {!numeroChoisi ? (
            <div className="flex flex-1 flex-col items-center justify-center text-slate-400">
              <FiFileText size={28} className="mb-3 opacity-40" />
              <p className="text-tableau">Choisissez un dossier dans la liste.</p>
            </div>
          ) : (
            <>
              {/* Identité du dossier */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <h2 className="text-base font-semibold text-slate-900">Dossier N° {numeroChoisi}</h2>
                {dossierChoisi && (
                  <>
                    <BadgeStatut statut={dossierChoisi.status} />
                    <span className="text-xs text-slate-500">
                      {dossierChoisi.clientfacture?.libelle ?? 'Client non défini'}
                      {dossierChoisi.referenceTravelPlaner && <> · réf. <span className="font-mono">{dossierChoisi.referenceTravelPlaner}</span></>}
                      {' · '}créé le {formatDate(dossierChoisi.createdAt)}
                      {dossierChoisi.user && <> par {dossierChoisi.user.prenom} {dossierChoisi.user.nom}</>}
                    </span>
                  </>
                )}
                <button type="button" onClick={() => setActualisation((n) => n + 1)} disabled={chargementVentes} title="Actualiser les résultats"
                  className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50">
                  <FiRefreshCw size={12} className={chargementVentes ? 'animate-spin' : ''} /> Actualiser
                </button>
              </div>

              {chargementVentes && (
                <div className="flex flex-1 items-center justify-center py-16 text-slate-400">
                  <FiRefreshCw size={18} className="mr-3 animate-spin text-slate-500" /> Chargement des résultats…
                </div>
              )}

              {!chargementVentes && erreurVentes && (
                <div className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">
                  <FiAlertCircle size={18} /> <span>{erreurVentes}</span>
                </div>
              )}

              {!chargementVentes && !erreurVentes && (
                <>
                  <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
                    <Indicateur label="Prix achat" valeur={formatAriary(total.prixAchat)} />
                    <Indicateur label="Commission" valeur={formatAriary(total.commission)} />
                    <Indicateur label="Taxe" valeur={formatAriary(total.taxe)} />
                    <Indicateur label="Prix client TTC" valeur={formatAriary(total.prixClient)} accent />
                  </div>

                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full border-separate border-spacing-0 text-sm">
                        <thead>
                          <tr>
                            {COLONNES.map((c, i) => (
                              <th key={c} className={`whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-2xs font-semibold text-slate-500 ${i >= NB_TEXTE ? 'text-right' : 'text-left'} ${i === NB_TEXTE ? 'border-l border-l-slate-200' : ''}`}>
                                {c}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {ventes.length === 0 ? (
                            <tr>
                              <td colSpan={COLONNES.length} className="py-14 text-center text-slate-400">
                                <FiFileText size={26} className="mx-auto mb-2 opacity-40" />
                                <p className="text-tableau">Aucune vente émise pour ce dossier</p>
                              </td>
                            </tr>
                          ) : parModule.map(([module, lignes]) => (
                            <React.Fragment key={module}>
                              <tr>
                                <td colSpan={COLONNES.length} className="border-b border-slate-200 bg-slate-100/70 px-3 py-2 text-xs font-semibold capitalize text-slate-700">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full" style={{ background: couleurModule(module) }} />{module}
                                    <span className="font-normal normal-case text-slate-400">· {lignes.length} ligne{lignes.length > 1 ? 's' : ''}</span>
                                  </span>
                                </td>
                              </tr>
                              {lignes.map((l) => (
                                <tr key={l.id} className="transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                                  <td className="max-w-[240px] truncate px-3 py-2 text-tableau text-slate-700" title={l.prestation}>{l.prestation || '—'}</td>
                                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-slate-600">
                                    {l.numDosPrestation}{l.origineLigne && <span className="text-slate-400"> · {l.origineLigne}</span>}
                                    {l.fraisSeulement && <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 font-sans text-2xs font-medium text-amber-700 ring-1 ring-amber-200">Frais modif.</span>}
                                  </td>
                                  <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{formatDate(dateEtatVente(l))}</td>
                                  <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">{l.fournisseur?.libelle ?? '—'}</td>
                                  <td className="max-w-[200px] truncate px-3 py-2 text-xs text-slate-600" title={beneficiairesEtatVente(l)}>{beneficiairesEtatVente(l) || '—'}</td>
                                  <td className="whitespace-nowrap border-l border-slate-100 px-3 py-2 text-right text-tableau font-semibold tabular-nums text-slate-900">{formatAriary(l.prixAchat?.ariary)}</td>
                                  <td className="whitespace-nowrap px-3 py-2 text-right text-tableau tabular-nums text-slate-700">
                                    {formatAriary(l.commission?.ariary)} <span className="text-2xs text-slate-400">{l.commissionAppliquer} %</span>
                                  </td>
                                  <td className="whitespace-nowrap px-3 py-2 text-right text-tableau tabular-nums text-slate-700">{formatAriary(l.taxe?.ariary)}</td>
                                  <td className="whitespace-nowrap px-3 py-2 text-right text-tableau font-semibold tabular-nums text-slate-900">{formatAriary(l.prixClient?.ariary)}</td>
                                </tr>
                              ))}
                              {parModule.length > 1 && (
                                <tr className="bg-slate-50 [&>td]:border-b [&>td]:border-slate-200">
                                  <td colSpan={NB_TEXTE} className="px-3 py-2 text-right text-xs font-semibold capitalize text-slate-700">Total {module}</td>
                                  <CellulesTotaux t={totauxEtatVente(lignes)} cls="whitespace-nowrap px-3 py-2 text-right text-xs font-semibold tabular-nums text-slate-900" />
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                        {ventes.length > 0 && (
                          <tfoot>
                            <tr className="bg-slate-900">
                              <td colSpan={NB_TEXTE} className="px-3 py-2.5 text-right text-xs font-semibold text-white">
                                Total du dossier · {ventes.length} ligne{ventes.length > 1 ? 's' : ''}
                              </td>
                              <CellulesTotaux t={total} cls="whitespace-nowrap px-3 py-2.5 text-right text-xs font-semibold tabular-nums text-white" />
                            </tr>
                          </tfoot>
                        )}
                      </table>
                    </div>
                  </div>
                  <p className="text-2xs text-slate-400">Billets émis uniquement (achat validé par Odoo ou émission directe), montants à l'émission.</p>
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default PageResultatStatDossierCommun;
