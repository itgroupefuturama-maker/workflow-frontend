import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { fetchPrivileges } from '../app/back_office/privilegesSlice';
import { fetchProfiles } from '../app/back_office/profilesSlice';
import { fetchAutorisations } from '../app/back_office/autorisationsSlice';
import { fetchUsers } from '../app/back_office/usersSlice';
import { fetchTransactionTypes } from '../app/back_office/transactionTypesSlice';
import { fetchTransactions } from '../app/back_office/transactionsSlice';
import { fetchModules } from '../app/back_office/modulesSlice';
import { fetchModeles } from '../app/back_office/modelesSlice';
import { fetchCommissions } from '../app/back_office/commissionsSlice';
import { fetchDossiers } from '../app/back_office/numerotationSlice';
import { fetchMiles } from '../app/back_office/milesSlice';
import { fetchPieces } from '../app/back_office/piecesSlice';
import { fetchClientBeneficiaires } from '../app/back_office/clientBeneficiairesSlice';
import { fetchDevisTransactions } from '../app/back_office/devisTransactionsSlice';
import { fetchClientFactures } from '../app/back_office/clientFacturesSlice';
import { fetchArticles } from '../app/back_office/articlesSlice';
import { fetchFournisseurs } from '../app/back_office/fournisseursSlice';
import { PARAMETRES_CATEGORIES, type ParametreCategory } from '../constants/parametres';
import type { RootState, AppDispatch } from '../app/store';
import { FiRefreshCw, FiChevronRight, FiSearch, FiX } from 'react-icons/fi';

const useAppDispatch = () => useDispatch<AppDispatch>();

// Teintes douces par catégorie, dans l'esprit des couleurs de la société (marine / ciel)
const ACCENTS: Record<ParametreCategory['accent'], { pastille: string; icone: string; survol: string; trait: string }> = {
  marine:   { pastille: 'bg-marine',     icone: 'bg-blue-50 text-marine ring-blue-100',          survol: 'hover:border-blue-200',    trait: 'from-marine to-marine-clair' },
  ciel:     { pastille: 'bg-ciel',       icone: 'bg-ciel-clair text-cyan-700 ring-cyan-100',     survol: 'hover:border-cyan-200',    trait: 'from-ciel to-cyan-300' },
  ambre:    { pastille: 'bg-amber-500',  icone: 'bg-amber-50 text-amber-700 ring-amber-100',     survol: 'hover:border-amber-200',   trait: 'from-amber-500 to-amber-300' },
  orange:   { pastille: 'bg-orange-500', icone: 'bg-orange-50 text-orange-700 ring-orange-100', survol: 'hover:border-orange-200', trait: 'from-orange-500 to-amber-300' },
  emeraude: { pastille: 'bg-emerald-500', icone: 'bg-emerald-50 text-emerald-700 ring-emerald-100', survol: 'hover:border-emerald-200', trait: 'from-emerald-500 to-emerald-300' },
};

function ListeParametre() {
  const dispatch = useAppDispatch();

  const { loading: privilegesLoading } = useSelector((s: RootState) => s.privileges);
  const { loading: profilesLoading } = useSelector((s: RootState) => s.profiles);
  const { loading: autorisationsLoading } = useSelector((s: RootState) => s.autorisations);
  const { loading: usersLoading } = useSelector((s: RootState) => s.users);
  const { loading: transactionTypesLoading } = useSelector((s: RootState) => s.transactionTypes);
  const { loading: transactionsLoading } = useSelector((s: RootState) => s.transactions);
  const { loading: modulesLoading } = useSelector((s: RootState) => s.modules);
  const { loading: modelesLoading } = useSelector((s: RootState) => s.modeles);
  const { loading: commissionLoading } = useSelector((s: RootState) => s.commissions);
  const { loading: numerotationLoading } = useSelector((s: RootState) => s.numerotation);
  const { loading: milesLoading } = useSelector((s: RootState) => s.miles);
  const { loading: piecesLoading } = useSelector((s: RootState) => s.pieces);
  const { loading: clientBeneficiairesLoading } = useSelector((s: RootState) => s.clientBeneficiaires);
  const { loading: devisTransactionsLoading } = useSelector((s: RootState) => s.devisTransactions);
  const { loading: clientFacturesLoading } = useSelector((s: RootState) => s.clientFactures);
  const { loading: articlesLoading } = useSelector((s: RootState) => s.articles);
  const { loading: fournisseursLoading } = useSelector((s: RootState) => s.fournisseurs);

  const anyLoading =
    privilegesLoading || profilesLoading || autorisationsLoading || usersLoading ||
    transactionTypesLoading || transactionsLoading || modulesLoading || modelesLoading ||
    commissionLoading || numerotationLoading || milesLoading || piecesLoading ||
    clientBeneficiairesLoading || devisTransactionsLoading || clientFacturesLoading ||
    articlesLoading || fournisseursLoading;

  const handleRefreshAll = () => {
    dispatch(fetchPrivileges());
    dispatch(fetchProfiles());
    dispatch(fetchAutorisations());
    dispatch(fetchUsers());
    dispatch(fetchTransactionTypes());
    dispatch(fetchTransactions());
    dispatch(fetchModules());
    dispatch(fetchModeles());
    dispatch(fetchCommissions());
    dispatch(fetchDossiers());
    dispatch(fetchMiles());
    dispatch(fetchPieces());
    dispatch(fetchClientBeneficiaires());
    dispatch(fetchDevisTransactions());
    dispatch(fetchClientFactures());
    dispatch(fetchArticles());
    dispatch(fetchFournisseurs());
  };

  const [recherche, setRecherche] = useState('');
  const totalItems = PARAMETRES_CATEGORIES.reduce((total, category) => total + category.items.length, 0);

  // Filtre sur le libellé, la description de l'élément et le nom de la catégorie (sans tenir compte des accents)
  const categories = useMemo(() => {
    const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const q = norm(recherche.trim());
    if (!q) return PARAMETRES_CATEGORIES;
    return PARAMETRES_CATEGORIES
      .map((c) => ({
        ...c,
        items: norm(c.label).includes(q) ? c.items : c.items.filter((i) => norm(`${i.label} ${i.desc ?? ''}`).includes(q)),
      }))
      .filter((c) => c.items.length > 0);
  }, [recherche]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

        {/* ── En-tête : bandeau aux couleurs de la société ── */}
        <header className="relative mb-6 overflow-hidden rounded-xl bg-linear-to-r from-marine-fonce via-marine to-marine-clair px-6 py-5 shadow-sm">
          <span className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full bg-ciel/25 blur-3xl" aria-hidden="true" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-linear-to-r from-ciel via-ciel/60 to-transparent" aria-hidden="true" />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-2xs font-semibold uppercase tracking-wider text-ciel">Back office</p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight text-white">Administration</h1>
              <p className="mt-1 text-sm text-ciel-clair/80">
                {totalItems} paramètres pour gérer les accès, les transactions et la configuration de l'application.
              </p>
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-72 sm:flex-none">
                <FiSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher un paramètre…"
                  aria-label="Rechercher un paramètre"
                  className="h-9 w-full rounded-lg border border-white/30 bg-white pl-9 pr-8 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-ciel/60 [&::-webkit-search-cancel-button]:hidden"
                />
                {recherche && (
                  <button type="button" onClick={() => setRecherche('')} aria-label="Effacer la recherche"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700">
                    <FiX size={14} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={Boolean(anyLoading)}
                title="Recharger toutes les données du back office"
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-3 text-sm font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FiRefreshCw size={14} className={anyLoading ? 'animate-spin' : ''} aria-hidden="true" />
                <span className="hidden sm:inline">{anyLoading ? 'Actualisation…' : 'Actualiser'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* ── Catégories ── */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {categories.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-700">Aucun paramètre ne correspond à « {recherche} »</p>
              <button type="button" onClick={() => setRecherche('')} className="mt-2 text-sm text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline">
                Effacer la recherche
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {categories.map((category) => { const acc = ACCENTS[category.accent]; return (
                <section key={category.key} aria-labelledby={`cat-${category.key}`}
                  className="grid gap-x-10 gap-y-4 px-6 py-6 lg:grid-cols-[240px_1fr]">
                  <div className="relative lg:pl-4">
                    <span className={`absolute left-0 top-0.5 hidden h-10 w-1 rounded-full bg-linear-to-b ${acc.trait} lg:block`} aria-hidden="true" />
                    <h2 id={`cat-${category.key}`} className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <span className={`h-2 w-2 rounded-full ${acc.pastille} lg:hidden`} aria-hidden="true" />
                      {category.label}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{category.desc}</p>
                    <p className="mt-2 text-2xs font-medium text-slate-400">
                      {category.items.length} paramètre{category.items.length > 1 ? 's' : ''}
                    </p>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {category.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.path}
                          to={`/parametre/${item.path}`}
                          className={`group flex min-w-0 items-center gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-3 transition ${acc.survol} hover:bg-slate-50/70 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marine/40 focus-visible:ring-offset-1`}
                        >
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ring-1 transition-transform group-hover:scale-105 ${acc.icone}`}>
                            <Icon size={16} aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-900">{item.label}</span>
                            {item.desc && <span className="mt-0.5 block truncate text-xs text-slate-500" title={item.desc}>{item.desc}</span>}
                          </span>
                          <FiChevronRight size={15} aria-hidden="true"
                            className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ); })}
            </div>
          )}
        </div>

        {/* ── Pied de page ── */}
        <footer className="mt-8 text-center">
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} ABT IT Développement</p>
        </footer>
      </div>
    </main>
  );
}

export default ListeParametre;
