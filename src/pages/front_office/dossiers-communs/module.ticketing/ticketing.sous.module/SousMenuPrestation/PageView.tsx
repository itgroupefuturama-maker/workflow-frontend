// Ticketing d'un dossier — refonte (2026-12-09_REFONTE_PROCESSUS_TICKETING_REPONSE.md) :
// 4 étapes, chacune son onglet : Prospection → Devis → Réservation → Émission (+ Fiche client).
// Plus d'en-têtes de prospection : les lignes portent leur compagnie, leur crédit et leur commission.
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import TabContainer from '../../../../../../layouts/TabContainer';
import type { RootState } from '../../../../../../app/store';
import DossierActifCard from '../../../../../../components/CarteDossierActif/DossierActifCard';
import EnTeteDossier from '../../../../../../components/ui/EnTeteDossier';
import SuiviTabSection from '../../../module.suivi/SuiviTabSection';
import BeneficiaireListPage from '../../../module.client.beneficiaire/BeneficiaireListPageForClientFacture';
import ProspectionDossier from '../../prospection/Prospection';
import DevisDossier from '../Devis';
import ReservationsListe from './ReservationsListe';
import LignesEmises from './LignesEmises';
import { ongletTicketingItems } from '../components.billet/utils/ticketingHeaderItems';

const ONGLETS = ['prospection', 'devis', 'reservation', 'emission', 'beneficiaire'];
/** Anciens liens : « billet » = liste des billets, devenue l'onglet Réservation */
const normaliser = (t?: string | null) => (t === 'billet' ? 'reservation' : t && ONGLETS.includes(t) ? t : null);

export default function PageView() {
  const location = useLocation();
  const navigate = useNavigate();

  const dossierActif = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);
  const dossierId = dossierActif?.id ?? '';
  const clientFactureId = dossierActif?.clientfacture?.id;
  const prestationId = dossierActif?.dossierCommunColab
    ?.find((colab) => colab.module?.nom?.toLowerCase() === 'ticketing')
    ?.prestation?.[0]?.id || '';

  // L'onglet actif est reflété dans l'URL (?onglet=devis) : un rechargement ou un lien partagé rouvre le bon onglet.
  // `location.state.targetTab` (menu, fil d'Ariane) reste pris en charge.
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() =>
    normaliser(location.state?.targetTab as string | undefined) ?? normaliser(searchParams.get('onglet')) ?? 'prospection');

  useEffect(() => {
    if (searchParams.get('onglet') === activeTab) return;
    const next = new URLSearchParams(searchParams);
    next.set('onglet', activeTab);
    // replace : pas d'entrée d'historique en plus. targetTab suit l'onglet affiché, sinon le menu
    // garderait l'ancien onglet actif (ex. Devis après « Voir la réservation »).
    setSearchParams(next, { replace: true, state: { ...(location.state ?? {}), targetTab: activeTab } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Navigation par le menu (Sidebar) : state.targetTab
  useEffect(() => {
    const cible = normaliser(location.state?.targetTab as string | undefined);
    if (cible) {
      const timer = setTimeout(() => setActiveTab(cible), 0);
      return () => clearTimeout(timer);
    }
  }, [location.state?.targetTab]);

  /** Change d'onglet et met à jour le menu (state.targetTab) */
  const allerA = (onglet: string) => {
    setActiveTab(onglet);
    navigate(`${location.pathname}?onglet=${onglet}`, { replace: true, state: { targetTab: onglet } });
  };
  // Devis transformé ou « Voir la réservation » : onglet Réservation, la réservation ouverte (« Gérer ») dans la liste
  const ouvrirReservation = (billetEnteteId: string) => {
    setActiveTab('reservation');
    navigate(`${location.pathname}?onglet=reservation&reservation=${encodeURIComponent(billetEnteteId)}`,
      { replace: true, state: { targetTab: 'reservation' } });
  };

  const [sousOnglet, setSousOnglet] = useState<'liste' | 'suivi'>('liste');

  // Réservation / Émission : liste + sous-onglet Suivi
  const pageListe = (titre: string, contenu: React.ReactNode) => (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <EnTeteDossier
          etapes={ongletTicketingItems(titre)}
          onglets={[{ id: 'liste', label: titre }, { id: 'suivi', label: 'Suivi' }]}
          ongletActif={sousOnglet}
          onOngletChange={(id) => setSousOnglet(id as 'liste' | 'suivi')}
          infos={<DossierActifCard />}
        />
        <div className="flex-1 min-h-0 overflow-y-auto pt-3">
          {sousOnglet === 'liste' ? contenu : <SuiviTabSection prestationId={prestationId} moduleName="ticketing" />}
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-full flex flex-col min-h-0">
      <TabContainer tabs={[]} activeTab={activeTab} setActiveTab={allerA}>
        {activeTab === 'prospection' ? (
          <ProspectionDossier onDevisCree={() => allerA('devis')} />
        ) : activeTab === 'devis' ? (
          <DevisDossier onVoirReservation={ouvrirReservation} />
        ) : activeTab === 'reservation' ? (
          pageListe('Réservations', <ReservationsListe key={searchParams.get('reservation') ?? ''} dossierCommunId={dossierId}
            reservationAOuvrir={searchParams.get('reservation')} onVoirEmission={() => allerA('emission')} />)
        ) : activeTab === 'emission' ? (
          pageListe('Émission', <LignesEmises dossierCommunId={dossierId} />)
        ) : (
          <div>
            {clientFactureId ? (
              <BeneficiaireListPage clientFactureId={clientFactureId} />
            ) : (
              <div className="py-8 text-center text-sm text-slate-400">Aucun client facturé sélectionné.</div>
            )}
          </div>
        )}
      </TabContainer>
    </div>
  );
}
