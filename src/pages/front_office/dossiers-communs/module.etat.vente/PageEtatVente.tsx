import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiArrowLeft, FiRefreshCw, FiSearch, FiX, FiDownload, FiInfo, FiAlertCircle, FiFileText } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../app/store';
import { fetchEtatVente, type EtatVenteLigne } from '../../../../app/front_office/parametre_dashboard/dashboardSlice';
import { fetchModules } from '../../../../app/back_office/modulesSlice';
import { fetchFournisseurs } from '../../../../app/back_office/fournisseursSlice';
import { useNavigate } from 'react-router-dom';
import EtatVenteParPlateformeTab from './EtatVenteParPlateformeTab';
import { modeleExportFournisseur, periodeDe } from './exportsCompagnies';
import ApercuExportCompagnie from './ApercuExportCompagnie';
import TableauEtatVente from './TableauEtatVente';

const useAppDispatch = () => useDispatch<AppDispatch>();

// ─── Helpers (même style que la page Contrôle) ────────────────

const MOIS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
].map((label, i) => ({ value: i + 1, label }));

const TABS = [
  { key: 'global', label: 'Par module' },
  { key: 'plateforme', label: 'Par plateforme' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const champCls = 'h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200';

// ─── Composant ────────────────────────────────────────────────

const PageEtatVente: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<TabKey>('global');

  const { etatVenteResultat, loadingEtatVente, errorEtatVente } = useSelector((state: RootState) => state.dashboard);
  const { data: modules } = useSelector((state: RootState) => state.modules);
  const { data: fournisseurs } = useSelector((state: RootState) => state.fournisseurs);

  // ── Filtres ──
  // Valeurs par défaut : année et mois en cours, module Ticketing (le plus utilisé ici)
  const anneeCourante = String(new Date().getFullYear());
  const moisCourant = String(new Date().getMonth() + 1);
  const [year, setYear] = useState(anneeCourante);
  const [month, setMonth] = useState(moisCourant);
  const [quinzaine, setQuinzaine] = useState('');
  // null = pas encore choisi : module Ticketing par défaut ; '' = tous les modules
  const [moduleChoisi, setModuleId] = useState<string | null>(null);
  const [fournisseurId, setFournisseurId] = useState('');
  const [clientFacture, setClientFacture] = useState('');

  useEffect(() => {
    dispatch(fetchModules());
    dispatch(fetchFournisseurs());
  }, [dispatch]);

  // Id du module Ticketing, une fois les modules chargés
  const moduleTicketingId = modules.find((m) => m.status === 'ACTIF' && m.nom?.toLowerCase() === 'ticketing')?.id ?? '';
  const moduleId = moduleChoisi ?? moduleTicketingId;

  // Filtres de la DERNIÈRE recherche : l'en-tête et l'export s'appuient dessus,
  // pas sur les champs en cours de saisie (sinon le fichier pourrait annoncer une autre période).
  const [recherche, setRecherche] = useState<{
    year: string; month: string; quinzaine: string; moduleId: string; fournisseurId: string; clientFacture: string;
  } | null>(null);

  const handleSearch = () => {
    setRecherche({ year, month, quinzaine, moduleId, fournisseurId, clientFacture });
    dispatch(fetchEtatVente({
      year: year ? Number(year) : undefined,
      month: month ? Number(month) : undefined,
      quinzaine: quinzaine ? (Number(quinzaine) as 1 | 2) : undefined,
      moduleId,
      fournisseurId,
      clientFacture,
      toutes: true, // toutes les pages : totaux et exports complets
    }));
  };

  const handleReset = () => {
    // Retour aux valeurs par défaut
    setYear(anneeCourante); setMonth(moisCourant); setQuinzaine('');
    setModuleId(null); setFournisseurId(''); setClientFacture('');
  };

  const filtresModifies = !!recherche && (
    recherche.year !== year || recherche.month !== month || recherche.quinzaine !== quinzaine
    || recherche.moduleId !== moduleId || recherche.fournisseurId !== fournisseurId || recherche.clientFacture !== clientFacture);

  const lignes: EtatVenteLigne[] = useMemo(() => etatVenteResultat?.data ?? [], [etatVenteResultat]);

  // ── Libellés de la dernière recherche ──
  const moduleSelectionne = modules.find((m) => m.id === recherche?.moduleId);
  const fournisseurSelectionne = fournisseurs.find((f) => f.id === recherche?.fournisseurId);
  const moisSelectionne = MOIS.find((m) => m.value === Number(recherche?.month));
  const libellePeriode = recherche
    ? [
        recherche.quinzaine === '1' ? 'Du 1 au 15' : recherche.quinzaine === '2' ? 'Du 16 à la fin' : null,
        moisSelectionne?.label,
        recherche.year || null,
      ].filter(Boolean).join(' ') || 'Toutes les dates'
    : '';

  // ── Export Excel compagnie : modèle dédié, sinon modèle de base ──
  // Ticketing + un fournisseur + une année et un mois (la période figure dans le fichier).
  const modeleExport = moduleSelectionne?.nom?.toLowerCase() === 'ticketing'
    ? modeleExportFournisseur(fournisseurSelectionne)
    : undefined;
  const periodeExport = useMemo(
    () => (recherche?.year && recherche?.month
      ? periodeDe(Number(recherche.year), Number(recherche.month), recherche.quinzaine ? (Number(recherche.quinzaine) as 1 | 2) : undefined)
      : null),
    [recherche],
  );
  const [apercuOuvert, setApercuOuvert] = useState(false);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête : retour, titre, description et onglets sur une seule ligne ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-4">
        <div className="flex h-12 items-center gap-3">
          <button type="button" onClick={() => navigate(-1)} title="Retour"
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
            <FiArrowLeft size={16} />
          </button>
          <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-slate-900">État de vente</h1>
          <p className="hidden truncate text-xs text-slate-400 xl:block">Billets émis, à leur date d'émission</p>
          <div className="h-5 w-px shrink-0 bg-slate-200" />
          <nav className="flex h-full items-stretch gap-5">
            {TABS.map((tab) => (
              <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
                className={`relative whitespace-nowrap text-tableau font-medium transition-colors ${activeTab === tab.key ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}>
                {tab.label}
                <span className={`absolute inset-x-0 -bottom-px h-0.5 rounded-full ${activeTab === tab.key ? 'bg-slate-900' : 'bg-transparent'}`} />
              </button>
            ))}
          </nav>

          {/* Résumé de la dernière recherche, à droite */}
          {activeTab === 'global' && !loadingEtatVente && !errorEtatVente && etatVenteResultat && (
            <p className="ml-auto hidden min-w-0 truncate text-xs text-slate-500 lg:block">
              <span className="font-semibold text-slate-900">{lignes.length}</span> ligne{lignes.length > 1 ? 's' : ''}
              <span className="mx-1.5 text-slate-300">·</span>{libellePeriode}
              <span className="mx-1.5 text-slate-300">·</span>{moduleSelectionne?.nom ?? 'Tous les modules'}
              <span className="mx-1.5 text-slate-300">·</span>{fournisseurSelectionne?.libelle ?? 'Tous les fournisseurs'}
              {recherche?.clientFacture && <><span className="mx-1.5 text-slate-300">·</span>Client « {recherche.clientFacture} »</>}
            </p>
          )}
        </div>
      </header>

      {activeTab === 'plateforme' && (
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-3"><EtatVenteParPlateformeTab /></main>
      )}

      {activeTab === 'global' && (
        <>
          {/* ── Filtres ── */}
          <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-2">
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); handleSearch(); }}>
              <label className="flex" title="Année">
                <input type="number" value={year} onChange={(e) => setYear(e.target.value)} placeholder={String(new Date().getFullYear())}
                  className={`${champCls} w-24 placeholder:text-slate-300`} />
              </label>
              <label className="flex" title="Mois">
                <select value={month} onChange={(e) => setMonth(e.target.value)} className={`${champCls} w-32 cursor-pointer`}>
                  <option value="">Mois : tous</option>
                  {MOIS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </label>
              <label className="flex" title="Quinzaine">
                <select value={quinzaine} onChange={(e) => setQuinzaine(e.target.value)} className={`${champCls} w-44 cursor-pointer`}>
                  <option value="">Quinzaine : tout le mois</option>
                  <option value="1">Du 1 au 15</option>
                  <option value="2">Du 16 à la fin</option>
                </select>
              </label>
              <label className="flex" title="Module">
                <select value={moduleId} onChange={(e) => setModuleId(e.target.value)} className={`${champCls} w-36 cursor-pointer`}>
                  <option value="">Module : tous</option>
                  {modules.filter((m) => m.status === 'ACTIF').map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                </select>
              </label>
              <label className="flex" title="Fournisseur">
                <select value={fournisseurId} onChange={(e) => setFournisseurId(e.target.value)} className={`${champCls} w-48 cursor-pointer`}>
                  <option value="">Fournisseur : tous</option>
                  {fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.libelle}</option>)}
                </select>
              </label>
              <label className="flex min-w-[160px] flex-1" title="Client facturé">
                <div className="relative">
                  <FiSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="text" value={clientFacture} onChange={(e) => setClientFacture(e.target.value)} placeholder="Client facturé"
                    className={`${champCls} w-full pl-8 placeholder:text-slate-300`} />
                </div>
              </label>

              <div className="ml-auto flex items-center gap-2">
                <button type="submit" disabled={loadingEtatVente}
                  className="flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50">
                  {loadingEtatVente ? <FiRefreshCw size={13} className="animate-spin" /> : <FiSearch size={13} />}
                  Rechercher
                </button>
                <button type="button" onClick={handleReset} title="Revenir aux filtres par défaut (mois en cours, Ticketing)"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900">
                  <FiX size={14} />
                </button>
                {modeleExport && (
                  <button type="button" onClick={() => setApercuOuvert(true)} disabled={loadingEtatVente || !periodeExport}
                    title={periodeExport
                      ? `Fichier ${modeleExport.label}${modeleExport.generique ? ' (modèle de base)' : ''} : prix d'achat uniquement`
                      : 'Recherchez avec une année et un mois pour exporter'}
                    className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50">
                    <FiDownload size={13} />
                    Excel {modeleExport.generique ? '' : modeleExport.label}
                    {modeleExport.generique && <span className="font-normal text-slate-400">(modèle de base)</span>}
                  </button>
                )}
              </div>
            </form>

            {(filtresModifies || (modeleExport && !periodeExport)) && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-2xs">
                {filtresModifies && (
                  <p className="flex items-center gap-1 text-amber-600"><FiInfo size={11} /> Filtres modifiés : cliquez sur Rechercher pour mettre à jour le tableau et l'export.</p>
                )}
                {modeleExport && !periodeExport && (
                  <p className="flex items-center gap-1 text-slate-400"><FiInfo size={11} /> Pour exporter le fichier Excel, recherchez avec une année et un mois.</p>
                )}
              </div>
            )}
          </div>

          {/* ── Contenu ── */}
          <main className="flex min-h-0 flex-1 flex-col gap-2 px-4 py-3">
            {loadingEtatVente && (
              <div className="flex flex-1 items-center justify-center text-slate-400">
                <FiRefreshCw size={18} className="mr-3 animate-spin text-slate-500" /> Chargement de l'état de vente…
              </div>
            )}

            {!loadingEtatVente && errorEtatVente && (
              <div className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">
                <FiAlertCircle size={18} /> <span>{errorEtatVente}</span>
              </div>
            )}

            {!loadingEtatVente && !errorEtatVente && !etatVenteResultat && (
              <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white text-slate-400">
                <FiFileText size={28} className="mb-3 opacity-40" />
                <p className="text-tableau">Choisissez une période et lancez la recherche.</p>
              </div>
            )}

            {!loadingEtatVente && !errorEtatVente && etatVenteResultat && (
              <>
                <TableauEtatVente lignes={lignes} />
              </>
            )}
          </main>
        </>
      )}

      {apercuOuvert && modeleExport && periodeExport && (
        <ApercuExportCompagnie
          modele={modeleExport}
          periode={periodeExport}
          fournisseurId={recherche?.fournisseurId ?? ''}
          onClose={() => setApercuOuvert(false)}
        />
      )}
    </div>
  );
};

export default PageEtatVente;
