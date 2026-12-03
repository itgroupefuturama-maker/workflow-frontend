import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import {
  chargerEtatVente,
  fetchEvolutionCurrentYear,
  fetchEvolutionPreviousYear,
  messageErreurEtatVente,
  type EtatVenteLigne,
  type MoisEvolution,
} from '../../../../app/front_office/parametre_dashboard/dashboardSlice';
import type { AppDispatch, RootState } from '../../../../app/store';
import { FiAlertCircle, FiArrowDownRight, FiArrowUpRight, FiRefreshCw, FiSearch, FiX } from 'react-icons/fi';
import TabContainer from '../../../../layouts/TabContainer';
import { fetchModules } from '../../../../app/back_office/modulesSlice';
import TableauEtatVente from '../module.etat.vente/TableauEtatVente';
import ListeDemandesHotel from '../module.demande.hotel/ListeDemandesHotel';

// ── Constantes ────────────────────────────────────────────────

const MOIS_COURTS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const MOIS_LONGS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const MODULE_COLORS: Record<string, string> = {
  ticketing: '#3B82F6',
  hotel: '#10B981',
  visa: '#F59E0B',
  assurance: '#8B5CF6',
  attestation: '#EF4444',
};
const COULEUR_N1 = '#cbd5e1';      // année précédente (slate-300)
const COULEUR_ENGAGEMENT = '#F97316';
const COULEUR_COMMISSION = '#10B981';

const getModuleColor = (moduleName: string) => MODULE_COLORS[moduleName.toLowerCase()] ?? '#64748b';

const formatAriary = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' Ar';
const formatCompact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)} Md`;
  if (a >= 1_000_000) return `${(v / 1_000_000).toFixed(1)} M`;
  if (a >= 1_000) return `${(v / 1_000).toFixed(0)} k`;
  return String(v);
};

/** Variation en %, null si pas de base de comparaison */
const variation = (actuel: number, precedent: number) =>
  precedent > 0 ? ((actuel - precedent) / precedent) * 100 : null;

const DASH_TABS = [
  { id: 'dossiers', label: 'Dossiers' },
  { id: 'financier', label: 'CA · Engagement · Commission' },
] as const;
type DashTab = (typeof DASH_TABS)[number]['id'];

type Module = 'ticketing' | 'attestation' | 'hotel' | 'visa' | 'assurance';

// Axes et grilles des graphiques : discrets, comme le tableau de bord général
const axe = { tick: { fontSize: 11, fill: '#94a3b8' }, axisLine: false, tickLine: false } as const;
const grille = <CartesianGrid vertical={false} stroke="#f1f5f9" />;
const legende = <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: '#475569' }} />;

// ── Sous-composants ───────────────────────────────────────────

const Kpi: React.FC<{
  label: string; valeur: string; sub?: string; delta?: number | null; couleur?: string; loading?: boolean;
}> = ({ label, valeur, sub, delta, couleur = '#64748b', loading }) => (
  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
    <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-slate-400">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: couleur }} />
      <span className="truncate">{label}</span>
    </p>
    <div className="mt-1 flex items-baseline gap-2">
      {loading
        ? <span className="inline-block h-6 w-20 animate-pulse rounded bg-slate-100" />
        : <span className="truncate text-xl font-semibold tabular-nums text-slate-900">{valeur}</span>}
      {!loading && delta != null && (
        <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-2xs font-semibold ${delta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
          {delta >= 0 ? <FiArrowUpRight size={11} /> : <FiArrowDownRight size={11} />}
          {Math.abs(delta).toFixed(1)} %
        </span>
      )}
    </div>
    {sub && <p className="mt-0.5 truncate text-2xs text-slate-400">{sub}</p>}
  </div>
);

const CarteGraphique: React.FC<{ titre: string; sousTitre?: string; children: React.ReactElement }> = ({ titre, sousTitre, children }) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
    <p className="text-tableau font-semibold text-slate-800">{titre}</p>
    {sousTitre && <p className="mt-0.5 text-xs text-slate-400">{sousTitre}</p>}
    <div className="mt-3">
      <ResponsiveContainer width="100%" height={250}>{children}</ResponsiveContainer>
    </div>
  </div>
);

const Segments = <T extends string>({ options, valeur, onChange }: {
  options: readonly { id: T; label: string }[]; valeur: T; onChange: (v: T) => void;
}) => (
  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
    {options.map((o) => (
      <button key={o.id} type="button" onClick={() => onChange(o.id)}
        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${valeur === o.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
        {o.label}
      </button>
    ))}
  </div>
);

// ── État des ventes : filtres ─────────────────────────────────

interface FiltresEtat { year: string; month: string; quinzaine: string; clientFacture: string }
// Toutes les ventes du module, sur le mois en cours par défaut
const FILTRES_DEFAUT: FiltresEtat = {
  year: String(new Date().getFullYear()),
  month: String(new Date().getMonth() + 1),
  quinzaine: '',
  clientFacture: '',
};
const champCls = 'h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200';

const libellePeriode = (f: FiltresEtat) =>
  [
    f.quinzaine === '1' ? 'Du 1 au 15' : f.quinzaine === '2' ? 'Du 16 à la fin' : null,
    f.month ? MOIS_LONGS[Number(f.month) - 1] : null,
    f.year || null,
  ].filter(Boolean).join(' ') || 'Toutes les dates';

// ── Composant principal ───────────────────────────────────────

const AccueilView = ({ module }: { module?: Module }) => {
  const location = useLocation();
  const dispatch = useDispatch<AppDispatch>();

  const [activeTab, setActiveTab] = useState(location.state?.targetTab || 'dashboard');
  const [activeDashTab, setActiveDashTab] = useState<DashTab>('dossiers');
  const [prevTargetTab, setPrevTargetTab] = useState(location.state?.targetTab);
  if (prevTargetTab !== location.state?.targetTab) {
    setPrevTargetTab(location.state?.targetTab);
    if (location.state?.targetTab) setActiveTab(location.state.targetTab);
  }

  const {
    evolutionCurrentYear, evolutionPreviousYear,
    loadingEvolutionCurrent, loadingEvolutionPrevious,
    errorEvolutionCurrent, errorEvolutionPrevious,
  } = useSelector((state: RootState) => state.dashboard);
  const { data: modules } = useSelector((state: RootState) => state.modules);

  const anneeN = new Date().getFullYear();
  const anneeN1 = anneeN - 1;
  const moisCourant = new Date().getMonth() + 1; // 1..12

  useEffect(() => {
    dispatch(fetchEvolutionCurrentYear(anneeN));
    dispatch(fetchEvolutionPreviousYear(anneeN1));
    dispatch(fetchModules());
  }, [dispatch, anneeN, anneeN1]);

  const isLoading = loadingEvolutionCurrent || loadingEvolutionPrevious;
  const erreurDashboard = errorEvolutionCurrent || errorEvolutionPrevious;

  const moduleResolu = modules.find((m) => m.nom.toLowerCase() === module?.toLowerCase());
  const moduleIdResolu = moduleResolu?.id ?? '';
  const moduleColor = module ? getModuleColor(module) : '#3B82F6';
  const nomModule = moduleResolu?.nom ?? module ?? 'Général';

  // ── Tableau de bord : valeurs du module, mois par mois (1..12) ──
  const parMois = (data: MoisEvolution[]) =>
    Array.from({ length: 12 }, (_, i) => {
      const m = data.find((d) => d.mois === i + 1);
      if (!m) return { dossiers: 0, ca: 0, fc: 0, commission: 0 };
      if (!module) return { dossiers: m.dossiers, ca: m.ca, fc: m.fc, commission: m.commission };
      const mod = m.modules.find((md) => md.moduleName.toLowerCase() === module.toLowerCase());
      return {
        dossiers: mod?.nombreDossiers ?? 0,
        ca: mod?.chiffreAffaire ?? 0,
        fc: mod?.engagementFournisseur ?? 0,
        commission: mod?.commission ?? 0,
      };
    });
  const n = parMois(evolutionCurrentYear ?? []);
  const n1 = parMois(evolutionPreviousYear ?? []);

  type Champ = 'dossiers' | 'ca' | 'fc' | 'commission';
  // Cumul de janvier au mois en cours : on compare des périodes de même durée
  const aDate = (d: typeof n, champ: Champ) => d.slice(0, moisCourant).reduce((s, m) => s + m[champ], 0);
  const annee = (d: typeof n, champ: Champ) => d.reduce((s, m) => s + m[champ], 0);
  const duMois = (d: typeof n, champ: Champ) => d[moisCourant - 1]?.[champ] ?? 0;

  const periodeADate = `1 janv. – ${MOIS_COURTS[moisCourant - 1].toLowerCase()} ${anneeN}`;
  const moisLibelle = `${MOIS_LONGS[moisCourant - 1]} ${anneeN}`;

  const donneesDossiers = MOIS_COURTS.map((mois, i) => ({ mois, [anneeN]: n[i].dossiers, [anneeN1]: n1[i].dossiers }));
  const donneesFinancier = MOIS_COURTS.map((mois, i) => ({ mois, CA: n[i].ca, Engagement: n[i].fc, Commission: n[i].commission }));
  const donneesCA = MOIS_COURTS.map((mois, i) => ({ mois, [`CA ${anneeN}`]: n[i].ca, [`CA ${anneeN1}`]: n1[i].ca }));

  // ── État des ventes : résultat local (pas le state partagé avec la page « État de vente ») ──
  const [saisie, setSaisie] = useState<FiltresEtat>(FILTRES_DEFAUT);
  const [demande, setDemande] = useState<{ filtres: FiltresEtat; n: number } | null>(null);
  // Première ouverture de l'onglet : recherche automatique sur le mois en cours
  const demandeEffective = demande ?? (activeTab === 'etat' ? { filtres: FILTRES_DEFAUT, n: 0 } : null);
  const cle = demandeEffective && moduleIdResolu ? JSON.stringify({ moduleIdResolu, ...demandeEffective }) : null;
  const [resultat, setResultat] = useState<{ cle: string; lignes: EtatVenteLigne[]; erreur: string | null } | null>(null);

  useEffect(() => {
    if (!cle) return;
    const { moduleIdResolu: moduleId, filtres } = JSON.parse(cle) as { moduleIdResolu: string; filtres: FiltresEtat };
    let annule = false;
    chargerEtatVente({
      year: filtres.year ? Number(filtres.year) : undefined,
      month: filtres.month ? Number(filtres.month) : undefined,
      quinzaine: filtres.quinzaine ? (Number(filtres.quinzaine) as 1 | 2) : undefined,
      moduleId,
      clientFacture: filtres.clientFacture,
      toutes: true,
    })
      .then((r) => { if (!annule) setResultat({ cle, lignes: r.data, erreur: null }); })
      .catch((err) => { if (!annule) setResultat({ cle, lignes: [], erreur: messageErreurEtatVente(err) }); });
    return () => { annule = true; };
  }, [cle]);

  const chargementEtat = !!cle && resultat?.cle !== cle;
  const etatAffiche = resultat && resultat.cle === cle ? resultat : null;
  const lancerRecherche = () => setDemande((d) => ({ filtres: saisie, n: (d?.n ?? 0) + 1 }));
  const filtresModifies = !!demandeEffective && JSON.stringify(demandeEffective.filtres) !== JSON.stringify(saisie);

  const tabs = [
    { id: 'dashboard', label: 'Tableau de bord' },
    { id: 'etat', label: 'État des ventes' },
    // Module hôtel : demandes reçues depuis les lignes de billet (FRONTEND_PROMPT_DEMANDE_HOTEL.md)
    ...(module === 'hotel' ? [{ id: 'demandes', label: "Demandes d'hôtel" }] : []),
  ];

  return (
    <TabContainer tabs={tabs} activeTab={activeTab} setActiveTab={setActiveTab}>

      {/* ══ TABLEAU DE BORD ══ */}
      {activeTab === 'dashboard' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <span className="h-2 w-2 rounded-full" style={{ background: moduleColor }} />
                Tableau de bord <span className="capitalize text-slate-400">· {nomModule}</span>
              </h2>
              <p className="text-xs text-slate-400">{anneeN} comparé à {anneeN1}, sur la même période ({periodeADate})</p>
            </div>
            <Segments options={DASH_TABS} valeur={activeDashTab} onChange={setActiveDashTab} />
          </div>

          {erreurDashboard && !isLoading && (
            <div className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">
              <FiAlertCircle size={18} /> <span>{erreurDashboard}</span>
            </div>
          )}

          {!erreurDashboard && activeDashTab === 'dossiers' && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi label={`Dossiers ${anneeN}`} valeur={String(aDate(n, 'dossiers'))} couleur={moduleColor} loading={isLoading}
                  delta={variation(aDate(n, 'dossiers'), aDate(n1, 'dossiers'))} sub={`à date · ${aDate(n1, 'dossiers')} en ${anneeN1}`} />
                <Kpi label={moisLibelle} valeur={String(duMois(n, 'dossiers'))} couleur={moduleColor} loading={isLoading}
                  delta={variation(duMois(n, 'dossiers'), duMois(n1, 'dossiers'))} sub={`${duMois(n1, 'dossiers')} en ${MOIS_COURTS[moisCourant - 1].toLowerCase()} ${anneeN1}`} />
                <Kpi label="Moyenne mensuelle" valeur={(aDate(n, 'dossiers') / moisCourant).toFixed(1)} couleur={moduleColor} loading={isLoading}
                  sub={`${anneeN}, de janvier à ${MOIS_LONGS[moisCourant - 1].toLowerCase()}`} />
                <Kpi label={`Total ${anneeN1}`} valeur={String(annee(n1, 'dossiers'))} couleur={COULEUR_N1} loading={isLoading} sub="année complète" />
              </div>

              {!isLoading && (
                <CarteGraphique titre="Dossiers par mois" sousTitre={`${anneeN} et ${anneeN1}`}>
                  <BarChart data={donneesDossiers} barGap={2}>
                    {grille}
                    <XAxis dataKey="mois" {...axe} />
                    <YAxis {...axe} allowDecimals={false} width={32} />
                    <Tooltip cursor={{ fill: '#f8fafc' }} />
                    {legende}
                    <Bar dataKey={String(anneeN1)} fill={COULEUR_N1} radius={[3, 3, 0, 0]} />
                    <Bar dataKey={String(anneeN)} fill={moduleColor} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </CarteGraphique>
              )}
            </>
          )}

          {!erreurDashboard && activeDashTab === 'financier' && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi label={`CA ${anneeN}`} valeur={formatAriary(aDate(n, 'ca'))} couleur={moduleColor} loading={isLoading}
                  delta={variation(aDate(n, 'ca'), aDate(n1, 'ca'))} sub={`à date · ${formatCompact(aDate(n1, 'ca'))} Ar en ${anneeN1}`} />
                <Kpi label={`Engagement ${anneeN}`} valeur={formatAriary(aDate(n, 'fc'))} couleur={COULEUR_ENGAGEMENT} loading={isLoading}
                  delta={variation(aDate(n, 'fc'), aDate(n1, 'fc'))} sub={`à date · ${formatCompact(aDate(n1, 'fc'))} Ar en ${anneeN1}`} />
                <Kpi label={`Commission ${anneeN}`} valeur={formatAriary(aDate(n, 'commission'))} couleur={COULEUR_COMMISSION} loading={isLoading}
                  delta={variation(aDate(n, 'commission'), aDate(n1, 'commission'))} sub={`à date · ${formatCompact(aDate(n1, 'commission'))} Ar en ${anneeN1}`} />
                <Kpi label={moisLibelle} valeur={formatAriary(duMois(n, 'ca'))} couleur={moduleColor} loading={isLoading}
                  sub={`CA du mois · commission ${formatCompact(duMois(n, 'commission'))} Ar`} />
              </div>

              {!isLoading && (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <CarteGraphique titre={`CA, engagement et commission — ${anneeN}`}>
                    <BarChart data={donneesFinancier} barGap={1}>
                      {grille}
                      <XAxis dataKey="mois" {...axe} />
                      <YAxis {...axe} tickFormatter={formatCompact} width={48} />
                      <Tooltip cursor={{ fill: '#f8fafc' }} formatter={(v) => formatAriary(Number(v ?? 0))} />
                      {legende}
                      <Bar dataKey="CA" fill={moduleColor} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Engagement" fill={COULEUR_ENGAGEMENT} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Commission" fill={COULEUR_COMMISSION} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </CarteGraphique>
                  <CarteGraphique titre="Évolution du CA" sousTitre={`${anneeN} et ${anneeN1}`}>
                    <LineChart data={donneesCA}>
                      {grille}
                      <XAxis dataKey="mois" {...axe} />
                      <YAxis {...axe} tickFormatter={formatCompact} width={48} />
                      <Tooltip formatter={(v) => formatAriary(Number(v ?? 0))} />
                      {legende}
                      <Line type="monotone" dataKey={`CA ${anneeN1}`} stroke={COULEUR_N1} strokeWidth={2} strokeDasharray="5 4" dot={false} />
                      <Line type="monotone" dataKey={`CA ${anneeN}`} stroke={moduleColor} strokeWidth={2} dot={{ r: 2.5 }} />
                    </LineChart>
                  </CarteGraphique>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ══ ÉTAT DES VENTES ══ */}
      {activeTab === 'etat' && (
        <div className="flex h-full min-h-0 flex-col gap-3">
          {/* Filtres sur une ligne ; le module est fixé par la page */}
          <form className="flex shrink-0 flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); lancerRecherche(); }}>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-medium capitalize text-slate-700" title="Module de cette page">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: moduleColor }} />
              {nomModule}
            </span>
            <input type="number" title="Année" value={saisie.year} onChange={(e) => setSaisie({ ...saisie, year: e.target.value })}
              placeholder="Année" className={`${champCls} w-20 placeholder:text-slate-300`} />
            <select title="Mois" value={saisie.month} onChange={(e) => setSaisie({ ...saisie, month: e.target.value })} className={`${champCls} w-32 cursor-pointer`}>
              <option value="">Mois : tous</option>
              {MOIS_LONGS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select title="Quinzaine" value={saisie.quinzaine} onChange={(e) => setSaisie({ ...saisie, quinzaine: e.target.value })} className={`${champCls} w-40 cursor-pointer`}>
              <option value="">Tout le mois</option>
              <option value="1">Du 1 au 15</option>
              <option value="2">Du 16 à la fin</option>
            </select>
            <div className="relative min-w-[160px] flex-1">
              <FiSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" title="Client facturé" value={saisie.clientFacture} onChange={(e) => setSaisie({ ...saisie, clientFacture: e.target.value })}
                placeholder="Client facturé" className={`${champCls} w-full pl-8 placeholder:text-slate-300`} />
            </div>
            <button type="submit" disabled={chargementEtat || !moduleIdResolu}
              className="flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50">
              {chargementEtat ? <FiRefreshCw size={13} className="animate-spin" /> : <FiSearch size={13} />}
              Rechercher
            </button>
            <button type="button" onClick={() => setSaisie(FILTRES_DEFAUT)} title="Revenir au mois en cours"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900">
              <FiX size={14} />
            </button>
          </form>

          <p className="shrink-0 text-xs text-slate-500">
            {!moduleIdResolu
              ? 'Chargement des modules…'
              : <>
                  {etatAffiche && <><span className="font-semibold text-slate-900">{etatAffiche.lignes.length}</span> ligne{etatAffiche.lignes.length > 1 ? 's' : ''}<span className="mx-1.5 text-slate-300">·</span></>}
                  {demandeEffective && libellePeriode(demandeEffective.filtres)}
                  {demandeEffective?.filtres.clientFacture && <><span className="mx-1.5 text-slate-300">·</span>Client « {demandeEffective.filtres.clientFacture} »</>}
                  {filtresModifies && <span className="ml-2 text-amber-600">Filtres modifiés : cliquez sur Rechercher.</span>}
                </>}
          </p>

          {chargementEtat && (
            <div className="flex flex-1 items-center justify-center py-16 text-slate-400">
              <FiRefreshCw size={18} className="mr-3 animate-spin text-slate-500" /> Chargement de l'état des ventes…
            </div>
          )}
          {!chargementEtat && etatAffiche?.erreur && (
            <div className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">
              <FiAlertCircle size={18} /> <span>{etatAffiche.erreur}</span>
            </div>
          )}
          {!chargementEtat && etatAffiche && !etatAffiche.erreur && <TableauEtatVente lignes={etatAffiche.lignes} />}
        </div>
      )}
      {/* ══ DEMANDES D'HÔTEL (module hôtel) ══ */}
      {activeTab === 'demandes' && module === 'hotel' && <ListeDemandesHotel vueInitiale="recues" />}
    </TabContainer>
  );
};

export default AccueilView;
