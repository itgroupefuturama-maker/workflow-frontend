// Paramétrage des packages billet (liste + détail des articles) — FRONTEND_PROMPT_PACKAGE_BILLET_LOT1.md
// Pas de suppression de package : activation / désactivation seulement.
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiArrowDown, FiArrowUp, FiInbox, FiPackage, FiSearch, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../../app/store';
import {
  deletePackageArticle,
  fetchPackages,
  reorderPackageArticles,
  setPackageActif,
  type Package,
  type PackageArticle,
} from '../../../../../app/front_office/parametre_ticketing/packageSlice';
import type { TypeArticlePackage } from '../../../../../app/front_office/packageTypes';
import { toast } from '../../../../../components/Toast/toast';
import PackageModal from './PackageModal';
import PackageArticleModal from './PackageArticleModal';
import { CLASSE_LABEL, LIBELLE_TYPE_ARTICLE, PASSAGER_LABEL } from './packageLibelles';

const BADGE_TYPE: Record<TypeArticlePackage, string> = {
  BILLET: 'bg-sky-50 text-sky-700 ring-sky-200',
  SERVICE: 'bg-violet-50 text-violet-700 ring-violet-200',
  TOTAL: 'bg-amber-50 text-amber-800 ring-amber-200',
};


/** Détail lisible d'un article selon son type */
function detailArticle(a: PackageArticle): string {
  if (a.type === 'BILLET') {
    return [
      a.qualiteAttendue ? `Qualité : ${a.qualiteAttendue.libelle}` : null,
      a.typePassagerParDefaut ? PASSAGER_LABEL[a.typePassagerParDefaut] ?? a.typePassagerParDefaut : null,
      a.classeParDefaut ? CLASSE_LABEL[a.classeParDefaut] ?? a.classeParDefaut : null,
    ].filter(Boolean).join(' · ') || '—';
  }
  if (a.type === 'SERVICE') return a.serviceSpecifique ? `Service : ${a.serviceSpecifique.libelle}` : '—';
  return 'Rend les autres prix facultatifs';
}

export default function PackageListe() {
  const dispatch = useDispatch<AppDispatch>();
  const { items, loading, error } = useSelector((s: RootState) => s.package);

  const [search, setSearch] = useState('');
  const [filtre, setFiltre] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [packageModal, setPackageModal] = useState<{ editing: Package | null } | null>(null);
  const [articleModal, setArticleModal] = useState<{ type: TypeArticlePackage; editing: PackageArticle | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    dispatch(fetchPackages());
  }, [dispatch]);

  const filtres = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((p) =>
      (filtre === '' || (filtre === 'ACTIF') === p.actif)
      && (!q || p.code.toLowerCase().includes(q) || p.libelle.toLowerCase().includes(q)));
  }, [items, search, filtre]);

  // Sélection par défaut : le premier package visible
  const selected = items.find((p) => p.id === selectedId) ?? filtres[0] ?? null;

  const toggleActif = async (p: Package) => {
    setBusy(`pkg-${p.id}`);
    const res = await dispatch(setPackageActif({ id: p.id, actif: !p.actif }));
    setBusy(null);
    if (setPackageActif.fulfilled.match(res)) toast.success(p.actif ? 'Package désactivé : il ne sera plus proposé' : 'Package activé');
    else toast.error((res.payload as string) || 'Erreur lors du changement de statut');
  };

  const deplacer = async (p: Package, index: number, sens: -1 | 1) => {
    const cible = index + sens;
    if (cible < 0 || cible >= p.articles.length) return;
    const ids = p.articles.map((a) => a.id);
    [ids[index], ids[cible]] = [ids[cible], ids[index]];
    setBusy('ordre');
    const res = await dispatch(reorderPackageArticles({ packageId: p.id, articleIds: ids }));
    setBusy(null);
    if (!reorderPackageArticles.fulfilled.match(res)) toast.error((res.payload as string) || 'Erreur lors du réordonnancement');
  };

  const supprimerArticle = async (p: Package, a: PackageArticle) => {
    if (!window.confirm(`Retirer l'article « ${a.libelle} » du package ${p.code} ?\nLes dossiers déjà créés ne changent pas.`)) return;
    setBusy(`art-${a.id}`);
    const res = await dispatch(deletePackageArticle({ packageId: p.id, articleId: a.id }));
    setBusy(null);
    if (deletePackageArticle.fulfilled.match(res)) toast.success('Article retiré');
    else toast.error((res.payload as string) || "Erreur lors de la suppression de l'article");
  };

  const puce = (actif: boolean) =>
    `h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
      actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`;
  const thCls = 'border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap';
  const badge = 'inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset';

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Packages</h2>
          <p className="text-xs text-slate-500">Ensembles de billets et de services créés en une fois dans un dossier (ex. EVASAN). Seuls les actifs sont proposés.</p>
        </div>
        <button type="button" onClick={() => setPackageModal({ editing: null })}
          className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">
          + Nouveau package
        </button>
      </div>

      {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">{error}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
        {/* ── Liste des packages ── */}
        <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="space-y-2 border-b border-slate-100 p-3">
            <div className="relative">
              <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher (code, libellé)…"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-tableau outline-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
              {search && (
                <button type="button" onClick={() => setSearch('')} title="Effacer"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
                <button key={v} type="button" onClick={() => setFiltre(v)} className={puce(filtre === v)}>{l}</button>
              ))}
            </div>
          </div>
          <div className="max-h-[560px] overflow-y-auto py-1">
            {loading && items.length === 0 ? (
              <p className="py-10 text-center text-tableau text-slate-400">Chargement des packages…</p>
            ) : filtres.length === 0 ? (
              <div className="py-10 text-center text-slate-400">
                <FiInbox size={22} className="mx-auto mb-2 opacity-40" />
                <p className="text-tableau">{items.length === 0 ? 'Aucun package.' : 'Aucun package ne correspond.'}</p>
              </div>
            ) : filtres.map((p) => {
              const actif = selected?.id === p.id;
              return (
                <button key={p.id} type="button" onClick={() => setSelectedId(p.id)}
                  className={`mx-1 flex w-[calc(100%-0.5rem)] items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition-colors ${
                    actif ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'}`}>
                  <span className="min-w-0">
                    <span className={`block truncate text-tableau font-medium ${actif ? 'text-white' : p.actif ? 'text-slate-800' : 'text-slate-400'}`}>{p.libelle}</span>
                    <span className={`font-mono text-2xs ${actif ? 'text-white/60' : 'text-slate-400'}`}>{p.code}{p.actif ? '' : ' · inactif'}</span>
                  </span>
                  <span className={`shrink-0 text-2xs ${actif ? 'text-white/70' : 'text-slate-400'}`} title="Nombre d'articles">{p.articles.length}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ── Détail du package ── */}
        <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          {!selected ? (
            <div className="flex flex-col items-center gap-2 py-20 text-slate-400">
              <FiPackage size={22} aria-hidden="true" className="opacity-50" />
              <p className="text-tableau">Sélectionnez ou créez un package pour gérer ses articles.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-semibold text-slate-900">{selected.libelle}</h3>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs font-medium text-slate-600">{selected.code}</span>
                    <span className={`${badge} ${selected.actif ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
                      {selected.actif ? 'Actif' : 'Inactif'}
                    </span>
                  </div>
                  {selected.description && <p className="mt-1 text-xs text-slate-500">{selected.description}</p>}
                </div>
                <div className="flex items-center gap-1">
                  {busy === `pkg-${selected.id}` && <span className="mr-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />}
                  <button type="button" onClick={() => setPackageModal({ editing: selected })}
                    className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                    Modifier
                  </button>
                  <button type="button" onClick={() => toggleActif(selected)} disabled={busy === `pkg-${selected.id}`}
                    className={`h-8 rounded-md px-2.5 text-xs font-medium disabled:opacity-50 ${
                      selected.actif ? 'text-slate-600 hover:bg-slate-100' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
                    {selected.actif ? 'Désactiver' : 'Activer'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 px-5 py-3">
                <p className="text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">{selected.articles.length}</span> article{selected.articles.length > 1 ? 's' : ''}
                  {' · '}créés dans cet ordre dans le dossier
                </p>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => setArticleModal({ type: 'BILLET', editing: null })}
                    title="Une personne qui voyage (patient, médecin, accompagnateur…)"
                    className="h-8 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">
                    + Billet
                  </button>
                  <button type="button" onClick={() => setArticleModal({ type: 'SERVICE', editing: null })}
                    title="Un élément facturé sans vol (civière, oxygène…)"
                    className="h-8 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    + Service
                  </button>
                  {!selected.articles.some((a) => a.type === 'TOTAL') && (
                    <button type="button" onClick={() => setArticleModal({ type: 'TOTAL', editing: null })}
                      title="Vendre le package à un prix global"
                      className="h-8 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      + Prix total
                    </button>
                  )}
                </div>
              </div>

              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className={`${thCls} w-16`}>Ordre</th>
                    <th className={thCls}>Article</th>
                    <th className={thCls}>Type</th>
                    <th className={thCls}>Détail</th>
                    <th className={`${thCls} text-right`} title="Proposé par défaut dans le dossier : personnes pour un billet, unités pour un service">Nombre</th>
                    <th className={`${thCls} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.articles.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <FiInbox size={22} className="mx-auto mb-2 opacity-40" />
                        <p className="text-tableau">Aucun article : ajoutez au moins un billet.</p>
                      </td>
                    </tr>
                  ) : selected.articles.map((a, i) => {
                    const enCours = busy === `art-${a.id}`;
                    return (
                      <tr key={a.id} className="transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button type="button" onClick={() => deplacer(selected, i, -1)} disabled={i === 0 || !!busy}
                              aria-label={`Monter ${a.libelle}`} title="Monter"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:hover:bg-transparent">
                              <FiArrowUp size={13} />
                            </button>
                            <button type="button" onClick={() => deplacer(selected, i, 1)} disabled={i === selected.articles.length - 1 || !!busy}
                              aria-label={`Descendre ${a.libelle}`} title="Descendre"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:hover:bg-transparent">
                              <FiArrowDown size={13} />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-tableau font-semibold text-slate-900">{a.libelle}</p>
                          {a.role && <p className="text-2xs text-slate-500">Rôle : {a.role}</p>}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`${badge} ${BADGE_TYPE[a.type]}`}>{LIBELLE_TYPE_ARTICLE[a.type]}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{detailArticle(a)}</td>
                        <td className="px-4 py-3 text-right text-tableau tabular-nums text-slate-700">
                          {a.type === 'TOTAL' ? '—' : `${a.quantiteParDefaut} ${a.type === 'BILLET' ? 'pers.' : (a.quantiteParDefaut > 1 ? 'unités' : 'unité')}`}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {enCours && <span className="mr-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />}
                            <button type="button" onClick={() => setArticleModal({ type: a.type, editing: a })} disabled={enCours}
                              className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                              Modifier
                            </button>
                            <button type="button" onClick={() => supprimerArticle(selected, a)} disabled={enCours}
                              className="h-8 rounded-md px-2.5 text-xs font-medium text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
                              Retirer
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
        </section>
      </div>

      {packageModal && (
        <PackageModal
          editing={packageModal.editing}
          onClose={() => setPackageModal(null)}
          onSaved={(p) => { setSelectedId(p.id); if (!p.actif && filtre === 'ACTIF') setFiltre(''); }}
        />
      )}
      {articleModal && selected && (
        <PackageArticleModal pkg={selected} type={articleModal.type} editing={articleModal.editing} onClose={() => setArticleModal(null)} />
      )}
    </div>
  );
}
