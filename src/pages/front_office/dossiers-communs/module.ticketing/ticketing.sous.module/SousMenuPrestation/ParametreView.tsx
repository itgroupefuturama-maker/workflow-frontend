import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../../../app/store';
import { fetchPays, fetchPaysDetails, clearSelectedPays } from '../../../../../../app/front_office/parametre_ticketing/paysSlice';
import ServiceSpecifiqueModal from '../../../../../../components/modals/ServiceSpecifiqueModal';
import ExigenceModal from '../../../../../../components/modals/ExigenceModal';
import PaysModal from '../../../../../../components/modals/PaysModal';
import DestinationModal from '../../../../../../components/modals/DestinationModal';
import AssociationModal from '../../../../../../components/modals/AssociationModal';
import TabContainer from '../../../../../../layouts/TabContainer';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import RaisonAnnulationListe from '../../../module.parametre/RaisonAnnulation/RaisonAnnulationListe';
import GestionPrixListe from '../../../module.attestation.voyage/SousMenuPrestation/GestionPrixListe';
import ServiceSpecifiqueListe from '../../../module.parametre/ServiceSpecifique/ServiceSpecifiqueListe';
import ItineraireListe from './ItineraireListe';
import AeroportListe from './AeroportListe';
import GrilleCommissionListe from './GrilleCommissionListe';
import DeviseListe from '../../../module.parametre/devise/DeviseListe';
import PackageListe from '../../../module.parametre/Package/PackageListe';
import QualiteListe from '../../../module.parametre/Package/QualiteListe';
import { urlFichier } from '../../../../../../service/env';
import { Globe } from 'lucide-react';

const useAppDispatch = () => useDispatch<AppDispatch>();

/** `module` : imposé quand la vue est affichée hors de la route `parametres/:module` (ex. back office › Ticketing) */
export default function ParametreView({ module: moduleImpose }: { module?: string } = {}) {
  const location = useLocation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { module: moduleRoute } = useParams<{ module: string }>();
  const module = moduleImpose ?? moduleRoute;

  const [activeTab, setActiveTab] = useState(location.state?.targetTab || 'listeRaisonAnnulation');

  const tabsTicketing = [
    { id: 'listeRaisonAnnulation', label: 'Raison Annulation' },
    { id: 'listeService', label: 'Services & Spécifiques' },
    { id: 'listeExigence', label: 'Exigences de Voyage' },
    // Les itinéraires alimentent la cascade Pays départ → Ville départ → Pays/Ville arrivée des lignes
    { id: 'listeItineraire', label: 'Itinéraires' },
    // Aéroports et terminaux, par ville : proposés sur les lignes (2026-12-10_ITINERAIRE_AEROPORTS_ESCALE)
    { id: 'listeAeroport', label: 'Aéroports' },
    // Grille de la commission proposée (2026-12-10_GRILLE_COMMISSION_PROPOSEE)
    { id: 'grilleCommission', label: 'Grille de commission' },
    // Taux de change par défaut, par devise : proposé dans les saisies, modifiable (2026-12-14_TAUX_CHANGE_PAR_DEFAUT)
    { id: 'listeDevise', label: 'Devises et taux' },
    // Packages billet (EVASAN…) et qualités des bénéficiaires (FRONTEND_PROMPT_PACKAGE_BILLET_LOT1.md)
    { id: 'listePackage', label: 'Packages' },
    { id: 'listeQualite', label: 'Qualités' },
  ];

  const tabsAttestation = [
    { id: 'listeRaisonAnnulation', label: 'Raison Annulation' },
    { id: 'listeExigence', label: 'Exigences de Voyage' },
    { id: 'gestionPrix', label: 'Gestion de prix' },
  ];

  useEffect(() => {
    if (location.state?.targetTab) {
      const timer = setTimeout(() => {
        setActiveTab(location.state.targetTab);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [location.state?.targetTab]);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    navigate(location.pathname, {
      replace: true,
      state: { ...location.state, targetTab: tab },
    });
  };

  // ── Nouvel état pour la section "Exigences de voyage" ──
  const [viewMode, setViewMode] = useState<'parPays' | 'catalogue'>('parPays');
  const [paysSearch, setPaysSearch] = useState('');
  const [selectedPaysId, setSelectedPaysId] = useState<string | null>(null);
  const [activePaysTab, setActivePaysTab] = useState<'destinations' | 'exigences'>('destinations');

  // Modals
  const [modalServiceOpen, setModalServiceOpen] = useState(false);
  const [modalExigenceOpen, setModalExigenceOpen] = useState(false);
  const [modalPaysOpen, setModalPaysOpen] = useState(false);
  const [modalDestinationOpen, setModalDestinationOpen] = useState(false);
  const [modalAssociationOpen, setModalAssociationOpen] = useState(false);

  // Selectors
  const exigenceState = useSelector((state: RootState) => state.exigence);
  const destinationState = useSelector((state: RootState) => state.destination);
  const paysState = useSelector((state: RootState) => state.pays);

  const paysDetails = useSelector((state: RootState) => state.pays.selectedPaysDetails);
  const detailsLoading = useSelector((state: RootState) => state.pays.detailsLoading);
  const detailsError = useSelector((state: RootState) => state.pays.error);

  // Sélectionne automatiquement le 1er pays de la liste au premier chargement
  useEffect(() => {
    if (viewMode === 'parPays' && !selectedPaysId && paysState.items.length > 0) {
      setSelectedPaysId(paysState.items[0].id);
    }
  }, [viewMode, paysState.items, selectedPaysId]);

  useEffect(() => {
    if (viewMode === 'parPays' && selectedPaysId) {
      dispatch(fetchPaysDetails(selectedPaysId));
    } else {
      dispatch(clearSelectedPays());
    }
  }, [selectedPaysId, viewMode, dispatch]);

  const filteredPays = paysState.items.filter((p: any) =>
    p.pays?.toLowerCase().includes(paysSearch.toLowerCase())
  );

  return (
    <div className="h-full flex flex-col min-h-0">
      <TabContainer
        tabs={module === 'ticketing' ? tabsTicketing : tabsAttestation}
        activeTab={activeTab}
        setActiveTab={handleTabChange}
      >
        <div className="py-2 px-4">
          <div className="mt-2">
            {/* ══════════════════════════════════════
                TAB : SERVICES
            ══════════════════════════════════════ */}
            {activeTab === 'listeService' && (
              <ServiceSpecifiqueListe typeService="TICKET" />
            )}

            {/* ══════════════════════════════════════
                TAB : RAISON ANNULATION
            ══════════════════════════════════════ */}
            {activeTab === 'listeRaisonAnnulation' && (
              <RaisonAnnulationListe />
            )}

            {/* ══════════════════════════════════════
                TAB : ITINÉRAIRES
            ══════════════════════════════════════ */}
            {activeTab === 'listeItineraire' && (
              <ItineraireListe />
            )}

            {/* ══════════════════════════════════════
                TAB : PACKAGES / QUALITÉS
            ══════════════════════════════════════ */}
            {activeTab === 'listePackage' && <PackageListe />}
            {activeTab === 'listeQualite' && <QualiteListe />}
            {activeTab === 'listeAeroport' && <AeroportListe />}
            {activeTab === 'grilleCommission' && <GrilleCommissionListe />}
            {activeTab === 'listeDevise' && <DeviseListe />}

            {/* ══════════════════════════════════════
                TAB : GESTION PRIX
            ══════════════════════════════════════ */}
            {activeTab === 'gestionPrix' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-slate-800">Gestion de prix</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Configurez les grilles tarifaires</p>
                </div>
                <GestionPrixListe />
              </div>
            )}

            {/* ══════════════════════════════════════
                TAB : EXIGENCES DE VOYAGE
            ══════════════════════════════════════ */}
            {activeTab === 'listeExigence' && (
              <div className="space-y-4">

                {/* En-tête + choix de vue */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Exigences de voyage</h2>
                    <p className="text-xs text-slate-500">Pays, villes de destination et documents exigés pour y voyager.</p>
                  </div>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                    {([['parPays', 'Vue par pays'], ['catalogue', 'Catalogue']] as const).map(([v, l]) => (
                      <button key={v} type="button" onClick={() => setViewMode(v)}
                        className={`h-7 rounded-md px-3 text-xs font-medium transition-colors ${
                          viewMode === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                {viewMode === 'parPays' ? (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr]">

                    {/* ── Liste des pays ── */}
                    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                      <div className="space-y-2 border-b border-slate-100 p-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-slate-900">
                            Pays <span className="ml-1 font-normal text-slate-400">{paysState.items.length}</span>
                          </h3>
                          <button type="button" onClick={() => setModalPaysOpen(true)}
                            className="h-7 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white hover:bg-slate-800">
                            + Pays
                          </button>
                        </div>
                        <input type="text" value={paysSearch} onChange={(e) => setPaysSearch(e.target.value)}
                          placeholder="Rechercher un pays…"
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-tableau outline-none focus:bg-white focus:ring-2 focus:ring-slate-200" />
                      </div>
                      <div className="max-h-[560px] overflow-y-auto py-1">
                        {paysState.loading && paysState.items.length === 0 ? (
                          <p className="py-10 text-center text-tableau text-slate-400">Chargement…</p>
                        ) : filteredPays.length === 0 ? (
                          <p className="py-10 text-center text-tableau text-slate-400">Aucun pays trouvé.</p>
                        ) : (
                          filteredPays.map((p: any) => {
                            const actif = selectedPaysId === p.id;
                            const nbDest = p.DestinationVoyage?.length || 0;
                            const nbExig = p.paysVoyage?.length || 0;
                            return (
                              <button key={p.id} type="button" onClick={() => setSelectedPaysId(p.id)}
                                className={`mx-1 flex w-[calc(100%-0.5rem)] items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition-colors ${
                                  actif ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'}`}>
                                <span className={`truncate text-tableau font-medium ${actif ? 'text-white' : 'text-slate-800'}`}>{p.pays}</span>
                                <span className={`shrink-0 text-2xs ${actif ? 'text-white/70' : 'text-slate-400'}`} title={`${nbDest} destination(s) · ${nbExig} exigence(s)`}>
                                  {nbDest} · {nbExig}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                      <p className="border-t border-slate-100 px-3 py-2 text-2xs text-slate-400">Chiffres : destinations · exigences</p>
                    </section>

                    {/* ── Détail du pays ── */}
                    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                      {!selectedPaysId ? (
                        <div className="flex flex-col items-center gap-2 py-20 text-slate-400">
                          <Globe size={22} aria-hidden="true" className="opacity-50" />
                          <p className="text-tableau">Sélectionnez un pays pour voir ses destinations et exigences.</p>
                        </div>
                      ) : detailsLoading && !paysDetails ? (
                        <p className="py-20 text-center text-tableau text-slate-400">Chargement du pays…</p>
                      ) : detailsError && !paysDetails ? (
                        <div className="m-5 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">{detailsError}</div>
                      ) : paysDetails ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                            <div className="flex min-w-0 items-center gap-3">
                              {paysDetails.photo ? (
                                <img src={urlFichier(paysDetails.photo)} alt={paysDetails.pays}
                                  className="h-11 w-16 shrink-0 rounded-md object-cover ring-1 ring-slate-200" />
                              ) : (
                                <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-300"><Globe size={18} /></span>
                              )}
                              <div className="min-w-0">
                                <h3 className="truncate text-base font-semibold text-slate-900">{paysDetails.pays}</h3>
                                <p className="text-xs text-slate-500">
                                  {paysDetails.DestinationVoyage?.length || 0} destination{(paysDetails.DestinationVoyage?.length || 0) > 1 ? 's' : ''}
                                  {' · '}{paysDetails.paysVoyage?.length || 0} exigence{(paysDetails.paysVoyage?.length || 0) > 1 ? 's' : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                                {(['destinations', 'exigences'] as const).map((tab) => (
                                  <button key={tab} type="button" onClick={() => setActivePaysTab(tab)}
                                    className={`h-7 rounded-md px-3 text-xs font-medium transition-colors ${
                                      activePaysTab === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                                    {tab === 'destinations' ? 'Destinations' : 'Exigences'}
                                  </button>
                                ))}
                              </div>
                              <button type="button"
                                onClick={() => (activePaysTab === 'destinations' ? setModalDestinationOpen(true) : setModalAssociationOpen(true))}
                                className="h-8 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">
                                + {activePaysTab === 'destinations' ? 'Destination' : 'Exigence'}
                              </button>
                            </div>
                          </div>

                          <table className="w-full border-separate border-spacing-0 text-sm">
                            <thead>
                              <tr>
                                {(activePaysTab === 'destinations' ? ['Ville', 'Code'] : ['Exigence', 'Description']).map((h) => (
                                  <th key={h} className="border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-left text-2xs font-semibold text-slate-500">{h}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {activePaysTab === 'destinations'
                                ? paysDetails.DestinationVoyage?.map((dest: { id: string; code: string; ville: string }) => (
                                    <tr key={dest.id} className="hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                                      <td className="px-5 py-3 text-tableau font-medium text-slate-900">{dest.ville}</td>
                                      <td className="px-5 py-3 font-mono text-xs text-slate-500">{dest.code}</td>
                                    </tr>
                                  ))
                                : paysDetails.paysVoyage?.map((assoc: any) => (
                                    <tr key={assoc.id} className="hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                                      <td className="px-5 py-3 whitespace-nowrap">
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-700">{assoc.exigenceVoyage?.type}</span>
                                      </td>
                                      <td className="px-5 py-3 text-tableau text-slate-600">{assoc.exigenceVoyage?.description || '—'}</td>
                                    </tr>
                                  ))}
                              {((activePaysTab === 'destinations' && (paysDetails.DestinationVoyage?.length || 0) === 0) ||
                                (activePaysTab === 'exigences' && (paysDetails.paysVoyage?.length || 0) === 0)) && (
                                <tr>
                                  <td colSpan={2} className="px-5 py-10 text-center text-tableau text-slate-400">
                                    {activePaysTab === 'destinations' ? 'Aucune destination pour ce pays.' : 'Aucune exigence associée à ce pays.'}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </>
                      ) : null}
                    </section>
                  </div>
                ) : (
                  /* ── Vue Catalogue ── */
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <span className="h-2 w-2 rounded-full bg-indigo-600" /> Exigences
                          <span className="font-normal text-slate-400">{exigenceState.items.length}</span>
                        </h3>
                        <button type="button" onClick={() => setModalExigenceOpen(true)}
                          className="h-8 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">+ Nouvelle exigence</button>
                      </div>
                      <table className="w-full border-separate border-spacing-0 text-sm">
                        <thead>
                          <tr>
                            {['Exigence', 'Description', 'Périmètre'].map((h) => (
                              <th key={h} className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {exigenceState.items.map((item: any) => (
                            <tr key={item.id} className="hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-700">{item.type}</span>
                              </td>
                              <td className="px-4 py-3 text-tableau text-slate-600">{item.description || '—'}</td>
                              <td className="px-4 py-3 text-tableau text-slate-500">{item.perimetre || '—'}</td>
                            </tr>
                          ))}
                          {exigenceState.items.length === 0 && (
                            <tr><td colSpan={3} className="px-4 py-10 text-center text-tableau text-slate-400">Aucune exigence.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </section>

                    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <span className="h-2 w-2 rounded-full bg-teal-600" /> Destinations
                          <span className="font-normal text-slate-400">{destinationState.items.length}</span>
                        </h3>
                        <button type="button" onClick={() => setModalDestinationOpen(true)}
                          className="h-8 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">+ Nouvelle destination</button>
                      </div>
                      <table className="w-full border-separate border-spacing-0 text-sm">
                        <thead>
                          <tr>
                            {['Ville', 'Pays', 'Code'].map((h) => (
                              <th key={h} className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {destinationState.items.map((item: any) => (
                            <tr key={item.id} className="hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                              <td className="px-4 py-3 text-tableau font-medium text-slate-900">{item.ville}</td>
                              <td className="px-4 py-3 text-tableau text-slate-600">{item.pays?.pays || '—'}</td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-500">{item.code}</td>
                            </tr>
                          ))}
                          {destinationState.items.length === 0 && (
                            <tr><td colSpan={3} className="px-4 py-10 text-center text-tableau text-slate-400">Aucune destination.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </section>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      </TabContainer>

      {/* ══ MODALS ══ */}
      <ServiceSpecifiqueModal isOpen={modalServiceOpen} onClose={() => setModalServiceOpen(false)} typeService="TICKET" />
      <ExigenceModal isOpen={modalExigenceOpen} onClose={() => setModalExigenceOpen(false)} />
      <PaysModal
        isOpen={modalPaysOpen}
        onClose={() => setModalPaysOpen(false)}
        onCreated={(p) => { setViewMode('parPays'); setSelectedPaysId(p.id); }}
      />
      <DestinationModal
        isOpen={modalDestinationOpen}
        onClose={() => setModalDestinationOpen(false)}
        defaultPaysId={viewMode === 'parPays' ? selectedPaysId : null}
        onCreated={(d) => {
          // Rafraîchit le détail du pays concerné (la liste de ses destinations)
          const paysDest = (d as any).paysId ?? (d as any).pays?.id;
          if (selectedPaysId && (!paysDest || paysDest === selectedPaysId)) dispatch(fetchPaysDetails(selectedPaysId));
          dispatch(fetchPays()); // met à jour les compteurs de la liste des pays
        }}
      />
      <AssociationModal
        isOpen={modalAssociationOpen}
        onClose={() => setModalAssociationOpen(false)}
        defaultPaysId={selectedPaysId}
      />
    </div>
  );
}