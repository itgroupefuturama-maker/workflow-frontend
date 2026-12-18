import { useEffect, useState } from 'react';
import { FiUsers, FiLoader, FiSearch, FiX, FiChevronDown, FiList, FiGrid, FiHash, FiArrowRight, FiRefreshCw } from 'react-icons/fi';
import DossierActifCard from '../../../../components/CarteDossierActif/DossierActifCard';
import EnTeteDossier from '../../../../components/ui/EnTeteDossier';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../app/store';
import { clearPreferences, fetchClientFactureById, fetchPreferencesBeneficiaire } from '../../../../app/back_office/clientFacturesSlice';
import PreferencesBeneficiairePanneau from './PreferencesBeneficiairePanneau';
import DispositionAvecPanneau from '../../../../components/ui/DispositionAvecPanneau';
import { formatStatut } from '../../../../utils/statut';
import InfosClientFacture from '../../../../components/clientPanel/fiche/InfosClientFacture';
import NotesClientFiche from '../../../../components/clientPanel/fiche/NotesClientFiche';
import HistoriqueClientVue from '../../../../components/clientPanel/historique/HistoriqueClientVue';
import CreditClientFiche from '../../../../components/clientPanel/credit/CreditClientFiche';

interface Props {
  clientFactureId: string;
}

type SousOnglet = 'beneficiaires' | 'infos' | 'notes' | 'historique' | 'credit';
const SOUS_ONGLETS: { id: SousOnglet; label: string }[] = [
  { id: 'beneficiaires', label: 'Bénéficiaires' },
  { id: 'infos', label: 'Infos & conditions' },
  { id: 'notes', label: 'Notes' },
  { id: 'historique', label: 'Historique' },
  { id: 'credit', label: 'Crédit' },
];

const profilBadge = (profil: string) => ({
  FAIBLE: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  MOYEN:  'bg-amber-50  text-amber-700  border border-amber-200',
  ELEVE:  'bg-red-50    text-red-700    border border-red-200',
}[profil] ?? 'bg-slate-100 text-slate-600');

const statutBadge = (statut: string) => ({
  ACTIF:   'bg-emerald-100 text-emerald-700 border border-emerald-200',
  INACTIF: 'bg-red-100    text-red-600    border border-red-200',
  CREER:   'bg-blue-50    text-blue-700   border border-blue-200',
}[statut] ?? 'bg-slate-100 text-slate-600');

const typeBadgeClass = (type: string) => ({
  SIMPLE:    'bg-blue-50   text-blue-700   border-blue-200',
  BRONZE:    'bg-orange-50 text-orange-700 border-orange-200',
  SILVER:    'bg-slate-100 text-slate-600  border-slate-300',
  GOLD:      'bg-amber-50  text-amber-700  border-amber-200',
  VIP:       'bg-purple-50 text-purple-700 border-purple-200',
  PLATINIUM: 'bg-slate-700 text-slate-100  border-slate-600',
}[type] ?? 'bg-slate-100 text-slate-600 border-slate-200');

const typeBadgeAvatar = (type: string) => ({
  SIMPLE:    'bg-blue-100   text-blue-700',
  BRONZE:    'bg-orange-100 text-orange-700',
  SILVER:    'bg-slate-200  text-slate-600',
  GOLD:      'bg-amber-100  text-amber-700',
  VIP:       'bg-purple-100 text-purple-700',
  PLATINIUM: 'bg-slate-700  text-slate-100',
}[type] ?? 'bg-slate-100 text-slate-500');

// Liseré de couleur en haut des cartes, selon la catégorie du bénéficiaire
const couleurType = (type: string) => ({
  SIMPLE: '#3b82f6', BRONZE: '#c2410c', SILVER: '#94a3b8', GOLD: '#f59e0b', VIP: '#7e22ce', PLATINIUM: '#334155',
}[type] ?? '#94a3b8');

export default function BeneficiaireListPage({ clientFactureId }: Props) {
  const dispatch = useDispatch<AppDispatch>();

  // Grille de commission du client facturé : repliée par défaut pour alléger l'en-tête
  const [tauxOpen, setTauxOpen] = useState(false);

  const [search, setSearch] = useState('');

  const [viewMode, setViewMode] = useState<'cards' | 'table'>('table');

  const [sousOnglet, setSousOnglet] = useState<SousOnglet>('beneficiaires');

  const { currentDetail, loadingDetail, errorDetail, preferencesClientId } = useSelector(
    (state: RootState) => state.clientFactures
  );

  const activeBeneficiaire = preferencesClientId
    ? currentDetail?.beneficiaires.find(
        (b) => b.clientBeneficiaire.id === preferencesClientId
      )
    : null;

  // Les données de ce client facturé sont-elles déjà en mémoire (Redux) ?
  const dejaCharge = currentDetail?.id === clientFactureId;

  // On ne recharge que si le client facturé a changé : revenir sur l'onglet ne relance plus d'appel API.
  useEffect(() => {
    if (clientFactureId && !dejaCharge) dispatch(fetchClientFactureById(clientFactureId));
  }, [clientFactureId, dejaCharge, dispatch]);

  // Le chargement plein écran ne s'affiche que s'il n'y a encore rien à montrer pour ce client.
  if (loadingDetail && !dejaCharge) {
    return (
      <div className="flex flex-col items-center justify-center py-14 bg-white rounded-2xl border border-slate-100">
        <FiLoader className="animate-spin text-indigo-400 mb-3" size={24} />
        <p className="text-sm text-slate-400">Chargement...</p>
      </div>
    );
  }

  if (errorDetail && !dejaCharge) {
    return (
      <div className="text-center py-8 text-red-600 bg-red-50 rounded-xl border border-red-100 text-sm">
        {errorDetail}
      </div>
    );
  }

  if (!currentDetail || !dejaCharge) return null;

  const { code, libelle, statut, profilRisque, tauxBase, volDomestique, volRegional,
    longCourrier, auComptant, credit15jrs, credit30jrs, credit60jrs, credit90jrs,
    user, beneficiaires } = currentDetail;

  // ── Filtrage par libellé ──
  const beneficiairesFiltres = beneficiaires.filter(({ clientBeneficiaire }) =>
    clientBeneficiaire.libelle
      .toLowerCase()
      .includes(search.toLowerCase().trim())
  );

  // Préférences d'un bénéficiaire : panneau intégré (sous le tableau, ou à droite des cartes)
  const basculerPreferences = (id: string) =>
    dispatch(preferencesClientId === id ? clearPreferences() : fetchPreferencesBeneficiaire(id));
  const dispositionPanneau = viewMode === 'table' ? 'bas' : 'droite';
  const panneauPreferences = activeBeneficiaire ? (
    <PreferencesBeneficiairePanneau
      nom={activeBeneficiaire.clientBeneficiaire.libelle}
      code={activeBeneficiaire.clientBeneficiaire.code}
      typeClient={activeBeneficiaire.clientBeneficiaire.typeClient}
      statut={activeBeneficiaire.clientBeneficiaire.statut}
      disposition={dispositionPanneau}
    />
  ) : null;

  return (
    <div className="flex flex-col min-h-0">
      {/* ── En-tête : même structure que les onglets Prospection / Billets ── */}
      <EnTeteDossier
        etapes={[{ label: 'Fiche client', isCurrent: true }]}
        onglets={SOUS_ONGLETS.map((o) => (o.id === 'beneficiaires' ? { ...o, compteur: beneficiaires.length } : o))}
        ongletActif={sousOnglet}
        onOngletChange={setSousOnglet}
        actions={clientFactureId ? (
          <button type="button" onClick={() => dispatch(fetchClientFactureById(clientFactureId))} disabled={loadingDetail}
            title="Recharger la fiche client" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            <FiRefreshCw size={12} className={loadingDetail ? 'animate-spin' : ''} aria-hidden="true" /> Actualiser
          </button>
        ) : undefined}
        infos={<DossierActifCard />}
      />

      {sousOnglet === 'beneficiaires' && (
        <div className="shrink-0 space-y-2 pt-3">
          {/* Barre d'outils : recherche, grille de commission, mode d'affichage */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <FiSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un bénéficiaire…"
                aria-label="Rechercher un bénéficiaire"
                disabled={beneficiaires.length === 0}
                className="h-8 w-64 rounded-md border border-slate-200 bg-white pl-8 pr-8 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50"
              />
              {search && (
                <button onClick={() => setSearch('')} aria-label="Effacer la recherche"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-700">
                  <FiX size={12} />
                </button>
              )}
            </div>

            {/* Répartition par type : donne une vue d'ensemble avant le détail */}
            <div className="hidden flex-wrap items-center gap-1.5 md:flex">
              {Object.entries(
                beneficiaires.reduce<Record<string, number>>((acc, b) => {
                  const t = b.clientBeneficiaire.typeClient;
                  acc[t] = (acc[t] ?? 0) + 1;
                  return acc;
                }, {}),
              ).map(([type, nb]) => (
                <span key={type} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium ${typeBadgeClass(type)}`}>
                  {type === 'SIMPLE' ? 'Ponctuel' : formatStatut(type)}
                  <span className="tabular-nums opacity-70">{nb}</span>
                </span>
              ))}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTauxOpen((o) => !o)}
                aria-expanded={tauxOpen}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                  tauxOpen ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Grille de commission
                <FiChevronDown size={13} className={`transition-transform ${tauxOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                {(['table', 'cards'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setViewMode(mode)}
                    aria-pressed={viewMode === mode}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      viewMode === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {mode === 'table' ? <FiList size={12} /> : <FiGrid size={12} />}
                    {mode === 'table' ? 'Tableau' : 'Cartes'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Grille de commission du client facturé (repliée par défaut) */}
          {tauxOpen && (
            <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 px-4 py-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">{libelle}</span>
                <span className="font-mono">{code}</span>
                <span className={`rounded px-1.5 py-0.5 text-2xs font-semibold ${statutBadge(statut)}`}>{formatStatut(statut)}</span>
                <span>Profil de risque : <span className={`rounded px-1.5 py-0.5 text-2xs font-semibold ${profilBadge(profilRisque)}`}>{formatStatut(profilRisque)}</span></span>
                {user && <span>Responsable : <span className="font-medium text-slate-700">{user.prenom} {user.nom}</span></span>}
              </div>
              <div className="grid grid-cols-3 divide-x divide-slate-100 sm:grid-cols-5 md:grid-cols-9">
                {[
                  { label: 'Taux de base',  val: tauxBase },
                  { label: 'Vol domestique', val: volDomestique },
                  { label: 'Vol régional',  val: volRegional },
                  { label: 'Long courrier', val: longCourrier },
                  { label: 'Comptant',      val: auComptant },
                  { label: 'Crédit 15 j',   val: credit15jrs },
                  { label: 'Crédit 30 j',   val: credit30jrs },
                  { label: 'Crédit 60 j',   val: credit60jrs },
                  { label: 'Crédit 90 j',   val: credit90jrs },
                ].map((item) => (
                  <div key={item.label} className="flex flex-col items-center py-2">
                    <span className="text-2xs font-semibold uppercase tracking-wide text-slate-400">{item.label}</span>
                    <span className="text-sm font-semibold tabular-nums text-slate-800">{item.val} %</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Autres sous-onglets ── */}
      {sousOnglet === 'infos' && <div className="pt-3"><InfosClientFacture client={currentDetail} /></div>}
      {sousOnglet === 'notes' && <div className="pt-3"><NotesClientFiche key={currentDetail.id} client={currentDetail} /></div>}
      {sousOnglet === 'credit' && (
        <div className="pt-3"><CreditClientFiche key={currentDetail.id} clientFactureId={currentDetail.id} /></div>
      )}
      {sousOnglet === 'historique' && (
        <div className="pt-3"><HistoriqueClientVue key={currentDetail.id} clientType="FACTURE" clientId={currentDetail.id} /></div>
      )}

      {/* ── Liste des bénéficiaires ── */}
      {sousOnglet === 'beneficiaires' && (
      <div className="pt-3">
        {beneficiaires.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white py-14">
            <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mb-3">
              <FiUsers className="text-slate-300" size={26} />
            </div>
            <p className="text-base font-semibold text-slate-500 mb-1">Aucun bénéficiaire lié</p>
            <p className="text-sm text-slate-400">Ce client facturé n'a pas encore de bénéficiaires.</p>
          </div>

        ) : beneficiairesFiltres.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white py-12">
            <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mb-3">
              <FiSearch className="text-slate-300" size={20} />
            </div>
            <p className="text-sm font-semibold text-slate-500 mb-1">Aucun résultat</p>
            <p className="text-sm text-slate-400">
              Aucun bénéficiaire ne correspond à &laquo;&nbsp;{search}&nbsp;&raquo;
            </p>
            <button
              onClick={() => setSearch('')}
              className="mt-3 text-sm text-indigo-600 hover:text-indigo-800 font-medium transition-colors"
            >
              Effacer la recherche
            </button>
          </div>
        ) : (
          <DispositionAvecPanneau position={dispositionPanneau} panneau={panneauPreferences}>
          {viewMode === 'table' ? (

          /* ── Vue Tableau (style des pages Contrôle / État de vente) ── */
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    {[
                      { h: 'N°', cls: 'w-12 text-right' },
                      { h: 'Bénéficiaire', cls: 'w-full text-left' },
                      { h: 'Code', cls: 'text-left' },
                      { h: 'Catégorie', cls: 'text-left' },
                      { h: 'Statut', cls: 'text-left' },
                      { h: '', cls: 'w-32' },
                    ].map(({ h, cls }) => (
                      <th key={h || 'actions'} className={`whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-2xs font-semibold text-slate-500 ${cls}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {beneficiairesFiltres.map(({ clientBeneficiaireId, clientBeneficiaire }, idx) => (
                    <tr key={clientBeneficiaireId} className={`group transition-colors [&>td]:border-b [&>td]:border-slate-100 ${preferencesClientId === clientBeneficiaireId ? 'bg-blue-50/60' : 'hover:bg-slate-50'}`}>
                      <td className="px-3 py-2 text-right text-xs tabular-nums text-slate-400">{idx + 1}</td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <div className="flex items-center gap-2.5">
                          <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-2xs font-bold ${typeBadgeAvatar(clientBeneficiaire.typeClient)}`}>
                            {clientBeneficiaire.libelle.slice(0, 2).toUpperCase()}
                          </div>
                          <span className="max-w-[320px] truncate text-tableau font-semibold text-slate-800" title={clientBeneficiaire.libelle}>
                            {clientBeneficiaire.libelle}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                          <FiHash size={11} className="text-slate-300" aria-hidden="true" />
                          {clientBeneficiaire.code}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-medium ${typeBadgeClass(clientBeneficiaire.typeClient)}`}>
                          {clientBeneficiaire.typeClient === 'SIMPLE' ? 'Ponctuel' : formatStatut(clientBeneficiaire.typeClient)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium ${statutBadge(clientBeneficiaire.statut)}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
                          {formatStatut(clientBeneficiaire.statut)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <button
                          onClick={() => basculerPreferences(clientBeneficiaireId)}
                          aria-pressed={preferencesClientId === clientBeneficiaireId}
                          className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                            preferencesClientId === clientBeneficiaireId
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 group-hover:border-slate-300'
                          }`}
                        >
                          Préférences <FiArrowRight size={11} className={preferencesClientId === clientBeneficiaireId ? 'rotate-90' : ''} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
              <span>
                <span className="font-semibold text-slate-900">{beneficiairesFiltres.length}</span>
                {beneficiairesFiltres.length !== beneficiaires.length && <> sur {beneficiaires.length}</>} bénéficiaire{beneficiaires.length > 1 ? 's' : ''}
              </span>
              <span className="text-slate-400">Cliquez sur « Préférences » pour voir les habitudes de voyage</span>
            </div>
          </div>

        ) : (

          /* ── Vue Cartes : sobres, liseré de couleur selon la catégorie ── */
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {beneficiairesFiltres.map(({ clientBeneficiaireId, clientBeneficiaire }) => {
              const actif = preferencesClientId === clientBeneficiaireId;
              const type = clientBeneficiaire.typeClient;
              return (
                <div
                  key={clientBeneficiaireId}
                  className={`flex flex-col overflow-hidden rounded-lg border bg-white shadow-sm transition-all ${
                    actif ? 'border-blue-300 ring-1 ring-blue-200' : 'border-slate-200 hover:border-slate-300 hover:shadow'
                  }`}
                >
                  <span className="h-1 shrink-0" style={{ background: couleurType(type) }} aria-hidden="true" />
                  <div className="flex items-start gap-3 px-3 pt-3">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-2xs font-bold ${typeBadgeAvatar(type)}`}>
                      {clientBeneficiaire.libelle.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-tableau font-semibold text-slate-900" title={clientBeneficiaire.libelle}>
                        {clientBeneficiaire.libelle}
                      </p>
                      <p className="inline-flex items-center gap-0.5 font-mono text-2xs text-slate-500">
                        <FiHash size={10} className="text-slate-300" aria-hidden="true" />
                        {clientBeneficiaire.code}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2.5">
                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-medium ${typeBadgeClass(type)}`}>
                      {type === 'SIMPLE' ? 'Ponctuel' : formatStatut(type)}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium ${statutBadge(clientBeneficiaire.statut)}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
                      {formatStatut(clientBeneficiaire.statut)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => basculerPreferences(clientBeneficiaireId)}
                    aria-pressed={actif}
                    className={`mt-3 flex items-center justify-between border-t px-3 py-2 text-xs font-medium transition-colors ${
                      actif ? 'border-blue-100 bg-blue-50 text-blue-700' : 'border-slate-100 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {actif ? 'Masquer les préférences' : 'Préférences'}
                    <FiArrowRight size={12} className={actif ? 'rotate-90' : ''} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
          </DispositionAvecPanneau>
        )}
      </div>
      )}
    </div>
  );
}