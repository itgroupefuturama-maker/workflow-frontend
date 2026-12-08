import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../../../../../app/store';
import {
  fetchBilletById,
  addReservationToLigne,
  type BilletLigne,
  emitBilletLigne,
  soumettreVenteOdoo,
  soumettreAchatOdoo,
  definirEmissionDirecte,
  annulerBillet,
  type AnnulationBilletPayload,
  reprogrammerLigne,
  type ServiceSpecifique,
  reporterLigne,
} from '../../../../../app/front_office/billetSlice';
import AnnulationBilletModal from '../../../../../components/modals/AnnulationBilletModal';
import ReservationModal from '../../../../../components/modals/ReservationModal';
import ReservationRetourModal from '../../../../../components/modals/ReservationRetourModal';
import EmissionModal from '../../../../../components/modals/EmissionModal';
import { fetchClientFactureById } from '../../../../../app/back_office/clientFacturesSlice';
import BeneficiaireInfosModal from '../../../../../components/modals/BeneficiaireInfosModal';
import EnTeteDossier from '../../../../../components/ui/EnTeteDossier';
import TabContainer from '../../../../../layouts/TabContainer';
import { fetchSuivisPaginated } from '../../../../../app/front_office/suiviSlice';
import EmissionBilletModal from '../../../../../components/modals/EmissionBilletModal';
import { fetchCommentairesByPrestation,  } from '../../../../../app/front_office/commentaireSlice';
import BilletInfoCards from './components.billet/BilletInfoCards';
import BilletTable from './components.billet/BilletTable';
import ServiceTable from './components.billet/ServiceTable';
import ArticlesPackage from './components.billet/ArticlesPackage';
import { articlesActifsDuGroupe, estLigneBilletPackage, groupeDeLigne, lignesEnVigueurDuGroupe } from './components.billet/utils/packageLigne';
import AnnulationPackageModal from '../../../../../components/modals/AnnulationPackageModal';
import ReprogrammationPackageModal from '../../../../../components/modals/ReprogrammationPackageModal';
// import SuiviTab from './components.billet/SuiviTable';
import ReprogrammationModal from '../../../../../components/modals/ReprogrammationModal';
import { billetDetailItems } from './components.billet/utils/ticketingHeaderItems';
import PageSkeleton from '../../../../../components/ui/PageSkeleton';
import SuiviTabSection from '../../module.suivi/SuiviTabSection';
import { toast } from '../../../../../components/Toast/toast';
import { onBilletStatut } from '../../../../../service/notifications';
import Button from '../../../../../components/ui/Button';
import { selectServicesByType } from '../../../../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import ConfirmDialog from '../../../../../components/ConfirmDialog';
import ModifierLigneModal from './components.billet/ModifierLigneModal';
import { estLigneFrais, estTerminee, messageRenvoiOdoo, peutMettreAJourResa } from './components.billet/utils/billetStatuts';
import CorrectionLigneModal, { type ModeFenetreCorrection } from './components.billet/CorrectionLigneModal';
import { demandeEnAttente, etatCorrection, type EtatCorrection, type TypeCorrection } from './components.billet/utils/correctionLigne';
import { useEstAdmin } from '../../../../../hooks/useEstAdmin';
import { useCreditClient } from '../../../../../components/clientPanel/credit/credit';
import { fmtAriary } from '../../../../../utils/format';
import { PastilleCredit } from '../../../../../components/clientPanel/credit/IndicateursCredit';
import { controlerCreditBillet, texteBlocage } from './components.billet/utils/creditBillet';
import DemandeHotelForm from '../../module.demande.hotel/DemandeHotelForm';
import { lienDemandeHotel } from '../../../../../app/front_office/demandeHotel';
import { FiHome, FiZap } from 'react-icons/fi';

// Les thunks rejettent avec le message du back (string) : on l'affiche tel quel
const messageErreur = (err: unknown, fallback: string): string =>
  typeof err === 'string' ? err : err instanceof Error && err.message ? err.message : fallback;

// Reprogrammation, annulation ou modification de réservation après un envoi à Odoo : le billet repasse en CREER
const MSG_A_RESOUMETTRE = 'Dossier modifié : à soumettre de nouveau à Odoo (bouton Approuver)';

const Billet = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const { enteteId, prestationId } = useParams<{ enteteId: string , prestationId : string}>();
  // const [searchParams] = useSearchParams();

  const [showAnnulModal, setShowAnnulModal] = useState(false);
  const [annulType, setAnnulType] = useState<'reservation' | 'emission' | null>(null);
  const [annulLoading, setAnnulLoading] = useState(false);

  // const prospectionEnteteId = searchParams.get('prospectionEnteteId');
  // const prestationId = searchParams.get('prestationId');

  const [activeTab, setActiveTab] = useState('billet');

  // Envoi à Odoo en cours depuis cette page : le back attend l'accusé de réception d'Odoo (≈ 10 s max)
  const [envoiOdooEnCours, setEnvoiOdooEnCours] = useState<'VENTE' | 'ACHAT' | null>(null);

  const [showEmissionModal, setShowEmissionModal] = useState(false);

  const [showReprogModal, setShowReprogModal] = useState(false);
  const [selectedLigneForReprog, setSelectedLigneForReprog] = useState<BilletLigne | null>(null);
  const [reprogSubmitting, setReprogSubmitting] = useState(false);
  // Réservation / émission de ligne en cours : bloque le double clic (2e requête refusée par le back)
  const [ligneSubmitting, setLigneSubmitting] = useState<'RESA' | 'EMISSION' | null>(null);

  // Dans le composant Billet
  const services = useSelector(selectServicesByType('TICKET'));

  const tabs: { id: string; label: string }[] = [
    // { id: 'prospection', label: 'Listes des entête prospection' },
    // { id: 'billet', label: 'Listes des billets' }
  ];

  const [innerTab, setInnerTab] = useState('billet');
  // « Demander un hôtel » : choix d'une ligne (radio) puis formulaire
  const [choixHotel, setChoixHotel] = useState(false);
  const [ligneHotel, setLigneHotel] = useState<string | null>(null);
  const [formHotel, setFormHotel] = useState<string | null>(null);
  const quitterChoixHotel = () => { setChoixHotel(false); setLigneHotel(null); };
  // « Émission directe » (REFERENCE_BILLET_DETAIL.md modification 1) : cases à cocher sur les lignes,
  // « Enregistrer » change seulement le booléen emissionDirecte (aucun envoi à Odoo).
  const [choixDirecte, setChoixDirecte] = useState(false);
  const [lignesDirectes, setLignesDirectes] = useState<Set<string>>(new Set());
  const [enregistrementDirecte, setEnregistrementDirecte] = useState(false);
  const quitterChoixDirecte = () => { setChoixDirecte(false); setLignesDirectes(new Set()); };

  const innerTabs = [
    { id: 'billet', label: 'Billet' },
    { id: 'services', label: 'Services' },
    { id: 'specifique', label: 'Spécifique' },
    { id: 'suivi', label: 'Suivi' },
  ];

  const { current: billet, loading } = useSelector((state: RootState) => state.billet);
  const estAdmin = useEstAdmin();

  // ── Corrections restreintes (BACKEND_RESTRICTION_CORRECTIONS.md) ──
  // Motif saisi avant d'ouvrir la fenêtre de saisie ; envoyé avec la correction puis effacé
  const [motifCorrection, setMotifCorrection] = useState<string | null>(null);
  const [fenetreCorrection, setFenetreCorrection] = useState<{
    mode: ModeFenetreCorrection; ligne: BilletLigne; type: TypeCorrection; etat?: EtatCorrection; ouvrir?: () => void;
  } | null>(null);

  /** Contrôle avant toute correction : motif (si autorisée), demande à un admin, ou refus. */
  const controlerCorrection = (ligne: BilletLigne, type: TypeCorrection, ouvrir: () => void) => {
    const etat = etatCorrection(ligne, type, estAdmin);
    if (etat.mode === 'INTERDIT') {
      toast.warning(etat.raison);
      return;
    }
    if (etat.mode === 'DEMANDE') {
      if (demandeEnAttente(ligne)) {
        toast.info('Une demande de correction est déjà en attente de validation pour cette ligne');
        return;
      }
      setFenetreCorrection({ mode: 'demande', ligne, type, etat });
      return;
    }
    setFenetreCorrection({ mode: 'motif', ligne, type, etat, ouvrir });
  };
  const { current: clientFacture, loading: cfLoading, error: cfError } = useSelector(
    (state: RootState) => state.clientFactures
  );
  const clientFactureId = useSelector(
    (state: RootState) => state.dossierCommun.currentClientFactureId?.clientfacture?.id
  );

  const dossier = useSelector(
    (state: RootState) => state.dossierCommun.currentClientFactureId
  );

  const serviceById = useMemo(() => {
    const map = new Map<string, ServiceSpecifique>();
      services.forEach((svc) => {
        map.set(svc.id, svc);
      });
      return map;
  }, [services]);

  // Charger les suivis (une seule fois ou quand l'entête change)
  // NB : `state.suivi` n'est lu par aucun composant de cet écran (l'onglet "Suivi" ci-dessous
  // affiche en réalité <SuiviTabSection> qui se base sur `todos`/commentaires/évolution par
  // prestation, pas sur ce fetch global). On garde l'appel (comportement historique) mais on
  // le bascule en pagination pour éviter de rapatrier toute la table `/suivi` à chaque fois.
  useEffect(() => {
    if (enteteId && billet) {
      dispatch(fetchSuivisPaginated({ page: 1, limit: 20 }));
    }
  }, [dispatch, enteteId, billet]);

  useEffect(() => {
    if (prestationId) {
      dispatch(fetchCommentairesByPrestation(prestationId));
    }
  }, [dispatch, prestationId]);

  // FONCTION DE NAVIGATION INTERCEPTÉE
  const handleTabChange = (id: string) => {
    if (id === 'prospection') {
      // On remonte au parent (PageView) en passant le state pour l'onglet
      navigate(`/dossiers-communs/ticketing/pages`, {
        state: { targetTab: 'prospection' }
      });
    } else {
      setActiveTab(id);
    }
  };

  const ouvrirReprogrammation = (ligne: BilletLigne) => {
    setSelectedLigneForReprog(ligne);
    setShowReprogModal(true);
  };

  // Modification ou annulation sur un dossier déjà parti chez Odoo : on prévient que la ligne devra être renvoyée
  const [confirmRenvoiOdoo, setConfirmRenvoiOdoo] = useState<{ message: string; action: () => void } | null>(null);
  const confirmerSiRenvoiOdoo = (action: () => void) => {
    const message = messageRenvoiOdoo(billet);
    if (message) setConfirmRenvoiOdoo({ message: `${message} Continuer ?`, action });
    else action();
  };

  // « Modifier » : ligne FAIT → choix réservation / reprogrammation (avertissement dans la modal de choix) ;
  // ligne CREER ou CLOTURER → reprogrammation seule, ouverte directement après confirmation
  const [ligneAModifier, setLigneAModifier] = useState<BilletLigne | null>(null);
  // Annulation / modification en bloc d'un package (FRONTEND_PROMPT_PACKAGE_BILLET_LOT5.md)
  const [packageAction, setPackageAction] = useState<{ type: 'ANNULER' | 'MODIFIER'; groupeId: string } | null>(null);
  const handleModifier = (ligne: BilletLigne) => {
    // Ligne de package : la modification porte sur tout le package (lot 5)
    if (estLigneBilletPackage(ligne)) {
      const groupeId = ligne.prospectionLigne.packageGroupeId!;
      confirmerSiRenvoiOdoo(() => setPackageAction({ type: 'MODIFIER', groupeId }));
      return;
    }
    if (peutMettreAJourResa(billet, ligne)) setLigneAModifier(ligne);
    else confirmerSiRenvoiOdoo(() => ouvrirReprogrammation(ligne));
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedLigne, setSelectedLigne] = useState<BilletLigne | null>(null);
  const [emissionModalOpen, setEmissionModalOpen] = useState(false);
  const [selectedLigneForEmission, setSelectedLigneForEmission] = useState<BilletLigne | null>(null);

  const [infosModalOpen, setInfosModalOpen] = useState(false);
  const [selectedBenefName] = useState<string>('');
  const [selectedBenefId] = useState<string | null>(null);

  // Premier chargement de CE billet : seul cas où toute la page passe en squelette. Les re-fetch
  // déclenchés par les actions (réservation, émission, report…) n'affichent qu'un voile sur le tableau.
  const [initialLoad, setInitialLoad] = useState<{ enteteId: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (!enteteId) return;
    let active = true;
    dispatch(fetchBilletById(enteteId)).then((res) => {
      if (active) setInitialLoad({ enteteId, ok: fetchBilletById.fulfilled.match(res) });
    });
    return () => { active = false; };
  }, [enteteId, dispatch]);

  // Odoo a changé le statut de CE billet (socket 'billet:statut', envoyé à tous) : on recharge pour
  // mettre à jour statut, boutons et odooEnvois sans action de l'agent.
  const billetEnteteId = billet?.id;
  useEffect(() => {
    if (!enteteId || !billetEnteteId) return;
    return onBilletStatut((e) => {
      if (e.billetEnteteId === billetEnteteId) dispatch(fetchBilletById(enteteId));
    });
  }, [enteteId, billetEnteteId, dispatch]);

  useEffect(() => {
    if (clientFactureId) dispatch(fetchClientFactureById(clientFactureId));
  }, [clientFactureId, dispatch]);

  const { list: beneficiaireInfosList, loadingList: infosLoading, error: infosError } = useSelector(
    (state: RootState) => state.clientBeneficiaireInfos
  );


  /** Réservation d'un retour : la ligne aller, source des passagers */
  const ligneAllerSelectionnee = selectedLigne?.billetLigneAllerId
    ? billet?.billetLigne?.find((l) => l.id === selectedLigne.billetLigneAllerId) ?? null
    : null;

  const handleOpenReservation = (ligne: BilletLigne) => {
    const p = creditBillet.parLigne.get(ligne.id);
    if (p && creditBillet.bloquees.has(ligne.id)) {
      toast.error(texteBlocage(p, `Réservation de la ligne ${ligne.referenceLine}`), 'Limite de crédit');
      return;
    }
    // Retour d'un aller-retour : tout vient de l'aller, qui doit donc être réservé d'abord
    if (ligne.billetLigneAllerId) {
      const aller = billet?.billetLigne?.find((l) => l.id === ligne.billetLigneAllerId);
      if (!aller?.billet?.length) {
        toast.warning(`Réservez d'abord l'aller ${aller?.referenceLine ?? ''} : le retour reprend ses passagers.`, 'Aller non réservé');
        return;
      }
    }
    setSelectedLigne(ligne);
    setModalOpen(true);
  };

  const handleSubmitReservation = async (data: any) => {
    if (!selectedLigne || ligneSubmitting) return;
    // Modifier la réservation d'une ligne FAIT après un envoi à Odoo remet le billet en CREER
    const modifApresEnvoi = selectedLigne.statut === 'FAIT' && (billet?.odooEnvois?.length ?? 0) > 0;

    setLigneSubmitting('RESA');
    try {
      await dispatch(
        addReservationToLigne({
          ligneId: selectedLigne.id,
          payload: selectedLigne.statut === 'FAIT' && motifCorrection ? { ...data, motifCorrection } : data,
        })
      ).unwrap();

      if (enteteId) dispatch(fetchBilletById(enteteId));
      setModalOpen(false);
      setSelectedLigne(null);
      setMotifCorrection(null);
      if (modifApresEnvoi) toast.info(MSG_A_RESOUMETTRE);
    } catch (err) {
      toast.error(messageErreur(err, 'Erreur lors de la réservation'));
    } finally {
      setLigneSubmitting(null);
    }
  };

  const handleReporter = async (ligne: BilletLigne) => {
    if (!enteteId) return;
    try {
      await dispatch(reporterLigne(ligne.id)).unwrap();
      dispatch(fetchBilletById(enteteId));
    } catch (err) {
      toast.error(messageErreur(err, 'Erreur lors du report'));
    }
  };

  const ouvrirEmission = (ligne: BilletLigne) => {
    setSelectedLigneForEmission(ligne);
    setEmissionModalOpen(true);
  };
  const handleOpenEmission = (ligne: BilletLigne) => {
    // Achat bloqué si la limite de crédit est dépassée (sauf correction des numéros d'une ligne déjà émise)
    const p = creditBillet.parLigne.get(ligne.id);
    if (p && creditBillet.bloquees.has(ligne.id)) {
      toast.error(texteBlocage(p, `Achat de la ligne ${ligne.referenceLine}`), 'Limite de crédit');
      return;
    }
    // Retour d'un aller-retour : taux et preuve d'achat viennent de l'aller, qui doit donc être émis d'abord
    if (ligne.billetLigneAllerId && ligne.statut !== 'CLOTURER') {
      const aller = billet?.billetLigne?.find((l) => l.id === ligne.billetLigneAllerId);
      if (!aller?.preuveAchat) {
        toast.warning(`Émettez d'abord l'aller ${aller?.referenceLine ?? ''} : le retour reprend son taux et sa preuve d'achat.`, 'Aller non émis');
        return;
      }
    }
    // 1re saisie des numéros : libre ; correction (ligne déjà CLOTURER) : contrôlée
    if (ligne.statut === 'CLOTURER') controlerCorrection(ligne, 'NUMEROS_BILLET', () => ouvrirEmission(ligne));
    else ouvrirEmission(ligne);
  };

  const handleSubmitEmission = async (data: any) => {
    if (!selectedLigneForEmission || ligneSubmitting) return;

    setLigneSubmitting('EMISSION');
    try {
      await dispatch(
        emitBilletLigne({
          ligneId: selectedLigneForEmission.id,
          payload: selectedLigneForEmission.statut === 'CLOTURER' && motifCorrection ? { ...data, motifCorrection } : data,
        })
      ).unwrap();

      if (enteteId) dispatch(fetchBilletById(enteteId));
      setEmissionModalOpen(false);
      setSelectedLigneForEmission(null);
      setMotifCorrection(null);
    } catch (err) {
      const message = messageErreur(err, "Erreur lors de l'émission");
      // « doit être 'FAIT' avant d'ajouter l'émission (statut actuel : CLOTURER) » : une requête précédente
      // a déjà émis la ligne → on recharge au lieu d'afficher un échec
      if (message.includes("avant d'ajouter l'émission") && message.includes('CLOTURER')) {
        if (enteteId) dispatch(fetchBilletById(enteteId));
        setEmissionModalOpen(false);
        setSelectedLigneForEmission(null);
        toast.info('La ligne est déjà émise');
      } else {
        toast.error(message);
      }
    } finally {
      setLigneSubmitting(null);
    }
  };

  // Le statut n'avance plus ici : il change plus tard, quand Odoo valide. On recharge quand même
  // le billet après l'envoi (succès ou échec) pour afficher le nouvel état dans odooEnvois.
  const handleSoumettreVente = async (billetId: string) => {
    if (!enteteId || envoiOdooEnCours) return;
    if (creditBillet.blocageVente) {
      toast.error(creditBillet.blocageVente, 'Limite de crédit');
      return;
    }
    setEnvoiOdooEnCours('VENTE');
    try {
      await dispatch(soumettreVenteOdoo({ enteteId: billetId })).unwrap();
      toast.success('Dossier envoyé à Odoo, en attente de validation');
    } catch (err) {
      toast.error(typeof err === 'string' ? err : "Erreur lors de l'envoi de la vente à Odoo");
    } finally {
      setEnvoiOdooEnCours(null);
      dispatch(fetchBilletById(enteteId));
    }
  };

  // Rejette avec le message du back : EmissionBilletModal l'affiche et reste ouverte (« Confirmer » = renvoyer)
  const handleSoumettreAchat = async (referenceBcClient: string) => {
    if (!billet?.id || !enteteId) return;
    setEnvoiOdooEnCours('ACHAT');
    try {
      await dispatch(soumettreAchatOdoo({ billetId: billet.id, referenceBcClient })).unwrap();
      toast.success('Dossier envoyé à Odoo, en attente de validation');
    } catch (err) {
      throw new Error(typeof err === 'string' ? err : "Erreur lors de l'envoi de l'achat à Odoo");
    } finally {
      setEnvoiOdooEnCours(null);
      dispatch(fetchBilletById(enteteId));
    }
  };

  // Ouvre le mode « Émission directe » avec les lignes déjà marquées cochées (ferme la demande d'hôtel)
  const ouvrirChoixDirecte = () => {
    quitterChoixHotel();
    setInnerTab('billet');
    setLignesDirectes(new Set((billet?.billetLigne ?? []).filter((l) => l.emissionDirecte).map((l) => l.id)));
    setChoixDirecte(true);
  };

  const basculerLigneDirecte = (ligneId: string) => {
    setLignesDirectes((prev) => {
      const next = new Set(prev);
      if (next.has(ligneId)) next.delete(ligneId); else next.add(ligneId);
      return next;
    });
  };

  // Lignes dont le choix a changé (seules celles-ci sont envoyées)
  const changementsDirecte = (billet?.billetLigne ?? [])
    .filter((l) => !!l.emissionDirecte !== lignesDirectes.has(l.id))
    .map((l) => ({ ligneId: l.id, emissionDirecte: lignesDirectes.has(l.id) }));

  const enregistrerEmissionDirecte = async () => {
    if (!billet?.id || !enteteId || enregistrementDirecte || changementsDirecte.length === 0) return;
    setEnregistrementDirecte(true);
    try {
      await dispatch(definirEmissionDirecte({ billetId: billet.id, lignes: changementsDirecte })).unwrap();
      toast.success('Émission directe enregistrée. Les lignes partiront à Odoo avec « Émettre Billet ».');
      quitterChoixDirecte();
    } catch (err) {
      toast.error(typeof err === 'string' ? err : "Erreur lors de l'enregistrement de l'émission directe");
    } finally {
      setEnregistrementDirecte(false);
      dispatch(fetchBilletById(enteteId));
    }
  };

  // Référence BC client pré-remplie :
  // 1. renvoi d'un achat → la référence déjà envoyée ;
  // 2. sinon → la référence renvoyée par Odoo à la validation de la vente (odooReference du dernier envoi de vente validé).
  const referenceBcEnvoyee =
    billet?.odooEnvois?.find((e) => e.eventType === 'TICKET_PURCHASE_ORDER_SUBMITTED')?.referenceBcClient ?? '';
  const referenceVenteOdoo =
    billet?.odooEnvois?.find((e) => e.eventType === 'TICKET_SALE_ORDER_SUBMITTED' && e.valideAt && e.odooReference)?.odooReference ?? '';
  const derniereReferenceBcClient = referenceBcEnvoyee || referenceVenteOdoo;
  const origineReferenceBc: 'ENVOYEE' | 'ODOO' | null = referenceBcEnvoyee ? 'ENVOYEE' : referenceVenteOdoo ? 'ODOO' : null;

  // ─── Regroupement ───
  const lignes = (billet?.billetLigne || []).filter((l) => l?.prospectionLigne);

  // Limite de crédit Odoo du client : réservation, vente et émission bloquées si elle est dépassée
  const credit = useCreditClient(clientFactureId ?? null);
  const creditBillet = useMemo(
    () => controlerCreditBillet(billet?.billetLigne || [], credit.credit),
    [billet?.billetLigne, credit.credit],
  );
  const ouvrirEmissionGlobale = () => {
    if (creditBillet.blocageEmission) {
      toast.error(creditBillet.blocageEmission, 'Limite de crédit');
      return;
    }
    setShowEmissionModal(true);
  };

  const groups = useMemo(() => {
    const map = new Map<string, {
      key: string;
      first: BilletLigne;
      lignes: BilletLigne[];
      count: number;
      allReserved: boolean;
      allEmitted: boolean;
      remainingToReserve: number;
      remainingToEmit: number;
    }>();

    lignes.forEach((ligne) => {
      const p = ligne.prospectionLigne;
      const key = [
        p?.numeroVol || '',
        p?.itineraire || '',
        p?.classe || '',
        p?.typePassager || '',
      ].join('|||');

      if (!map.has(key)) {
        map.set(key, {
          key,
          first: ligne,
          lignes: [],
          count: 0,
          allReserved: true,
          allEmitted: true,
          remainingToReserve: 0,
          remainingToEmit: 0,
        });
      }

      const g = map.get(key)!;
      g.lignes.push(ligne);
      g.count++;

      if (!ligne.reservation?.trim()) {
        g.allReserved = false;
        g.remainingToReserve++;
      }
      if (ligne.statut !== 'CLOTURER') {
        g.allEmitted = false;
        g.remainingToEmit++;
      }
    });

    return Array.from(map.values());
  }, [lignes]);

  const [ligneToAnnul, setLigneToAnnul] = useState<BilletLigne | null>(null);

  const handleAnnulerLigne = (ligne: BilletLigne) => {
    // Ligne de package : l'annulation porte sur tout le package (lot 5)
    if (estLigneBilletPackage(ligne)) {
      const groupeId = ligne.prospectionLigne.packageGroupeId!;
      confirmerSiRenvoiOdoo(() => setPackageAction({ type: 'ANNULER', groupeId }));
      return;
    }
    confirmerSiRenvoiOdoo(() => {
      setLigneToAnnul(ligne);
      setShowAnnulModal(true);
    });
  };

  // if (!enteteId) return <div className="p-8 text-red-600">ID du billet manquant</div>;

  // if (loading || cfLoading || cfError) {
  //   return (
  //     <div className="min-h-screen bg-gray-50 flex items-center justify-center">
  //       <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-indigo-600" />
  //       <span className="ml-4 text-slate-600 font-medium">Chargement...</span>
  //     </div>
  //   );
  // }

  const isFirstLoad = initialLoad?.enteteId !== enteteId;

  if (isFirstLoad || (cfLoading && !clientFacture) || cfError) return <PageSkeleton />;

  if (!initialLoad?.ok || !billet) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 p-8 text-center">
          {/* Icône d'avertissement ou de document */}
          <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>

          <h2 className="text-2xl font-bold text-slate-800 mb-2">
            Billet introuvable
          </h2>
          
          <p className="text-slate-600 mb-8">
            Aucun billet n'est encore associé à cette prospection.
            Veuillez en créer un pour continuer.
          </p>

          {/* Debug info - discret */}
          <div className="text-2xs text-slate-400 font-mono mb-8 bg-slate-50 py-2 rounded">
            REF: {enteteId}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Retour
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0">
      <TabContainer tabs={tabs} activeTab={activeTab} setActiveTab={handleTabChange}>
        <div className="flex h-full min-h-0 overflow-hidden">
          {/* ── Colonne principale ── */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            <EnTeteDossier
              etapes={billetDetailItems(billet?.numeroBillet)}
              onglets={innerTabs}
              ongletActif={innerTab}
              onOngletChange={setInnerTab}
              actions={
                <>
                  <PastilleCredit etat={credit} />
                  <button type="button" onClick={() => { if (choixHotel) quitterChoixHotel(); else { quitterChoixDirecte(); setInnerTab('billet'); setChoixHotel(true); } }}
                    title="Demander à l'agent hôtel du dossier de proposer un hôtel pour un vol"
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${choixHotel ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`}>
                    <FiHome size={13} /> Demander un hôtel
                  </button>
                  <button type="button" onClick={() => (choixDirecte ? quitterChoixDirecte() : ouvrirChoixDirecte())}
                    disabled={!billet || billet.statut === 'ANNULER'}
                    title="Choisir les lignes à émettre directement (Odoo les traitera comme telles à l'émission)"
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors disabled:opacity-40 ${choixDirecte ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'}`}>
                    <FiZap size={13} /> Émission directe
                  </button>
                </>
              }
              infos={<BilletInfoCards billet={billet} clientFacture={clientFacture} dossier={dossier} />}
            />

            {/* Demande d'hôtel : choix de la ligne du vol */}
            {choixHotel && (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
                <FiHome size={15} className="shrink-0" />
                <p className="flex-1">
                  <strong>Demande d'hôtel :</strong> cochez dans la colonne « Hôtel » la ligne du vol pour laquelle l'agent hôtel doit proposer un hôtel à la destination.
                </p>
                <button type="button" onClick={quitterChoixHotel} className="h-8 rounded-md px-3 font-medium text-emerald-800 hover:bg-emerald-100">Annuler</button>
                <button type="button" disabled={!ligneHotel} onClick={() => setFormHotel(ligneHotel)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 font-medium text-white hover:bg-emerald-700 disabled:opacity-40">
                  Continuer
                </button>
              </div>
            )}

            {/* Émission directe : choix des lignes */}
            {choixDirecte && (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                <FiZap size={15} className="shrink-0" />
                <p className="flex-1">
                  <strong>Émission directe :</strong> cochez dans la colonne « Directe » les lignes à émettre directement
                  (numéros de billet saisis, pas encore émises). Rien n'est envoyé à Odoo maintenant : les lignes partiront avec « Émettre Billet ».
                  <span className="ml-1 font-semibold">{lignesDirectes.size} ligne{lignesDirectes.size > 1 ? 's' : ''} cochée{lignesDirectes.size > 1 ? 's' : ''}.</span>
                </p>
                <button type="button" onClick={quitterChoixDirecte} disabled={enregistrementDirecte} className="h-8 rounded-md px-3 font-medium text-amber-800 hover:bg-amber-100">Annuler</button>
                <button type="button" disabled={changementsDirecte.length === 0 || enregistrementDirecte} onClick={enregistrerEmissionDirecte}
                  title={changementsDirecte.length === 0 ? 'Aucun changement à enregistrer' : undefined}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-600 px-3 font-medium text-white hover:bg-amber-700 disabled:opacity-40">
                  {enregistrementDirecte ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            )}

            {/* Limite de crédit : l'agent voit tout de suite ce qui est bloqué et pourquoi */}
            {/* Laisser-passer accordé par Odoo : simple information, aucun blocage */}
            {creditBillet.laisserPasser && creditBillet.depassees.size > 0 && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-800">
                🎫 Limite de crédit dépassée, mais Odoo a accordé un laisser-passer à ce client : rien n'est bloqué.
              </p>
            )}
            {creditBillet.bloquees.size > 0 && (
              <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
                <span className="mt-0.5 text-base leading-none">⛔</span>
                <div>
                  <p className="font-semibold">
                    Limite de crédit dépassée : {creditBillet.bloquees.size} ligne{creditBillet.bloquees.size > 1 ? 's' : ''} ne
                    {creditBillet.bloquees.size > 1 ? ' peuvent' : ' peut'} pas être réservée{creditBillet.bloquees.size > 1 ? 's' : ''}, vendue{creditBillet.bloquees.size > 1 ? 's' : ''} ni émise{creditBillet.bloquees.size > 1 ? 's' : ''}.
                  </p>
                  <p className="mt-0.5 opacity-80">
                    Le client doit déjà {fmtAriary(creditBillet.global.encoursActuel)} Ar
                    {creditBillet.global.montant > 0 && <> ; les lignes pas encore vendues de ce billet ajoutent {fmtAriary(creditBillet.global.montant)} Ar</>}
                    {creditBillet.global.limite !== null && <> ; limite autorisée : {fmtAriary(creditBillet.global.limite)} Ar</>}.
                    {' '}Le client doit régler ses factures, ou sa limite doit être relevée dans Odoo.
                  </p>
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto pt-3">
              {/* CONTENU : BILLET */}
              {innerTab === 'billet' && (
                <BilletTable
                  loading={loading}
                  lignes={lignes}
                  groups={groups}
                  billet={billet}
                  billetLignes={billet?.billetLigne || []}
                  handleOpenReservation={handleOpenReservation}
                  creditBillet={creditBillet}
                  selectionHotel={choixHotel ? { ligneId: ligneHotel, onChoisir: setLigneHotel } : undefined}
                  selectionDirecte={choixDirecte ? { coches: lignesDirectes, onBasculer: basculerLigneDirecte } : undefined}
                  handleOpenEmission={handleOpenEmission}
                  handleModifier={handleModifier}
                  handleRemove={handleAnnulerLigne}
                  handleReporter={handleReporter}
                  estAdmin={estAdmin}
                  onTraiterDemande={(ligne) => setFenetreCorrection({
                    mode: 'traiter', ligne, type: ligne.demandeCorrection?.type ?? 'RESERVATION',
                  })}
                  serviceById={serviceById}
                  envoiOdooEnCours={envoiOdooEnCours}
                  onApprouver={() => handleSoumettreVente(billet.id)}
                  onShowEmission={ouvrirEmissionGlobale}
                  onRenvoyerAchat={ouvrirEmissionGlobale}
                  onActualiser={() => enteteId && dispatch(fetchBilletById(enteteId))}
                  onAnnulerReservation={() => {
                    setAnnulType('reservation');
                    setShowAnnulModal(true);
                  }}
                  onAnnulerEmission={() => {
                    setAnnulType('emission');
                    setShowAnnulModal(true);
                  }}
                />
              )}
              {/* Articles SERVICE / TOTAL des packages du billet (ni réservation ni émission) */}
              {innerTab === 'billet' && (
                <ArticlesPackage packageGroupes={billet?.packageGroupes} lignesArticle={billet?.lignesArticle}
                  lignesPackage={(billet?.billetLigne ?? []).filter((l) => !estTerminee(l) && !estLigneFrais(l)).map((l) => l.prospectionLigne ?? {})} />
              )}

              {/* Onglet SERVICES */}
              {innerTab === 'services' && (
                <ServiceTable
                  lignes={lignes}
                  groups={groups}
                  serviceById={serviceById}
                  typeFilter="SERVICE"
                />
              )}

              {/* Onglet SPÉCIFIQUE */}
              {innerTab === 'specifique' && (
                <ServiceTable
                  lignes={lignes}
                  groups={groups}
                  serviceById={serviceById}
                  typeFilter="SPECIFIQUE"
                />
              )}

              {/* CONTENU : SUIVI (Déplacé ici pour correspondre à l'image) */}
              {innerTab === 'suivi' && (
                <SuiviTabSection
                    prestationId={enteteId || ''}
                    moduleName="ticketing"
                  />
              )}
            </div>

            {ligneAModifier && (
              <ModifierLigneModal
                ligne={ligneAModifier}
                billet={billet}
                onClose={() => setLigneAModifier(null)}
                onContinuer={(choix) => {
                  setLigneAModifier(null);
                  if (choix === 'RESA') controlerCorrection(ligneAModifier, 'RESERVATION', () => handleOpenReservation(ligneAModifier));
                  else ouvrirReprogrammation(ligneAModifier);
                }}
              />
            )}

            {fenetreCorrection && (
              <CorrectionLigneModal
                mode={fenetreCorrection.mode}
                ligne={fenetreCorrection.ligne}
                type={fenetreCorrection.type}
                etat={fenetreCorrection.etat}
                onMotif={(motif) => {
                  setMotifCorrection(motif);
                  fenetreCorrection.ouvrir?.();
                }}
                onFait={() => enteteId && dispatch(fetchBilletById(enteteId))}
                onClose={() => setFenetreCorrection(null)}
              />
            )}

            <ConfirmDialog
              isOpen={!!confirmRenvoiOdoo}
              title="Ligne à renvoyer à Odoo"
              message={confirmRenvoiOdoo?.message ?? ''}
              confirmLabel="Continuer"
              tone="warning"
              onClose={() => setConfirmRenvoiOdoo(null)}
              onConfirm={() => {
                confirmRenvoiOdoo?.action();
                setConfirmRenvoiOdoo(null);
              }}
            />

            {/* Monté seulement à l'ouverture pour repartir de la dernière référence envoyée */}
            {showEmissionModal && (
              <EmissionBilletModal
                isOpen={showEmissionModal}
                initialReference={derniereReferenceBcClient}
                origineReference={origineReferenceBc}
                nbLignesDirectes={billet?.resumeLignes?.aEmettreDirect ?? 0}
                onClose={() => setShowEmissionModal(false)}
                onConfirm={handleSoumettreAchat}
              />
            )}

            {showReprogModal && (
            <>
              { selectedLigneForReprog && (
                <ReprogrammationModal
                  isOpen={showReprogModal}
                  onClose={() => {
                    setShowReprogModal(false);
                    setSelectedLigneForReprog(null);
                  }}
                  onSubmit={async (payload) => {
                  if (!billet?.id || !selectedLigneForReprog) return;

                  setReprogSubmitting(true);
                  try {
                    await dispatch(
                      reprogrammerLigne({
                        billetId: billet.id,                    // ← ID ENTÊTE ici (dans l'URL)
                        payload,
                      })
                    ).unwrap();

                    toast.success('Ligne reprogrammée');
                    if (billet.odooEnvois?.length) toast.info(MSG_A_RESOUMETTRE);
                    setShowReprogModal(false);
                    setSelectedLigneForReprog(null);
                    dispatch(fetchBilletById(enteteId!));
                  } catch (err) {
                    // La modal reste ouverte : la saisie n'est pas perdue, l'utilisateur peut corriger
                    // (le backend garantit que rien n'est enregistré en cas d'échec).
                    toast.error(messageErreur(err, 'Erreur lors de la reprogrammation'));
                  } finally {
                    setReprogSubmitting(false);
                  }
                }}
                  ligne={selectedLigneForReprog}
                  loading={reprogSubmitting}
                  serviceById={serviceById}
                  commissionPct={Number(billet?.commissionAppliquer ?? billet?.prospectionEntete?.commissionAppliquer) || 0}
                />
              )}
              </>
            )}

            {/* Modals */}
            {/* Monté à chaque ouverture (key) : la modal s'initialise avec la ligne choisie (modif d'une ligne FAIT) */}
            {selectedLigne && modalOpen && (
              selectedLigne.billetLigneAllerId && ligneAllerSelectionnee ? (
              <ReservationRetourModal
                key={selectedLigne.id}
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                onSubmit={handleSubmitReservation}
                ligne={selectedLigne}
                ligneAller={ligneAllerSelectionnee}
                loading={ligneSubmitting === 'RESA'}
              />
              ) :
              <ReservationModal
                key={selectedLigne.id}
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                onSubmit={handleSubmitReservation}
                ligne={selectedLigne}
                packageGroupe={groupeDeLigne(selectedLigne, billet)}
                loading={ligneSubmitting === 'RESA'}
              />
            )}

            {selectedLigneForEmission && (
              <EmissionModal
                isOpen={emissionModalOpen}
                onClose={() => setEmissionModalOpen(false)}
                onSubmit={handleSubmitEmission}
                ligne={selectedLigneForEmission}
                ligneAller={selectedLigneForEmission.billetLigneAllerId
                  ? billet?.billetLigne?.find((l) => l.id === selectedLigneForEmission.billetLigneAllerId) ?? null
                  : null}
                numeroBillet={billet?.numeroBillet || ''}
                billetEntete={billet}
                loading={ligneSubmitting === 'EMISSION'}
              />
            )}

            {selectedBenefId && (
              <BeneficiaireInfosModal
                isOpen={infosModalOpen}
                onClose={() => setInfosModalOpen(false)}
                infos={beneficiaireInfosList}
                beneficiaireName={selectedBenefName}
                loading={infosLoading}
                error={infosError}
              />
            )}

            {packageAction && billet && (() => {
              const groupe = billet.packageGroupes?.find((g) => g.id === packageAction.groupeId)
                ?? billet.billetLigne?.find((l) => l.prospectionLigne?.packageGroupeId === packageAction.groupeId)?.prospectionLigne?.packageGroupe;
              if (!groupe) return null;
              const lignesGroupe = lignesEnVigueurDuGroupe(billet.billetLigne, groupe.id);
              const commissionPct = Number(billet?.commissionAppliquer ?? billet?.prospectionEntete?.commissionAppliquer) || 0;
              const fermer = () => setPackageAction(null);
              const termine = () => {
                setPackageAction(null);
                if (billet.odooEnvois?.length) toast.info(MSG_A_RESOUMETTRE);
                dispatch(fetchBilletById(enteteId!));
              };
              return packageAction.type === 'ANNULER' ? (
                <AnnulationPackageModal
                  billetId={billet.id}
                  groupe={groupe}
                  lignes={lignesGroupe}
                  articles={articlesActifsDuGroupe(billet.lignesArticle, groupe.id)}
                  commissionPct={commissionPct}
                  onClose={fermer}
                  onDone={termine}
                />
              ) : (
                <ReprogrammationPackageModal
                  billetId={billet.id}
                  groupe={groupe}
                  lignes={lignesGroupe}
                  commissionPct={commissionPct}
                  clientFactureId={clientFactureId}
                  onClose={fermer}
                  onDone={termine}
                />
              );
            })()}

            {showAnnulModal && billet && (
              <AnnulationBilletModal
                isOpen={showAnnulModal}
                onClose={() => {
                  setShowAnnulModal(false);
                  setLigneToAnnul(null);
                  setAnnulType(null);
                }}
                onSubmit={async (payload: AnnulationBilletPayload) => {
                  if (!billet?.id || annulLoading) return;
                  setAnnulLoading(true);
                  try {
                    // Même route avant et après émission ; la ligne à annuler est dans payload.id
                    await dispatch(annulerBillet({ billetId: billet.id, payload })).unwrap();
                    toast.success('Ligne annulée');
                    if (billet.odooEnvois?.length) toast.info(MSG_A_RESOUMETTRE);
                    dispatch(fetchBilletById(enteteId!));
                  } catch (err) {
                    toast.error(messageErreur(err, "Erreur lors de l'annulation"));
                  } finally {
                    setAnnulLoading(false);
                    setShowAnnulModal(false);
                    setLigneToAnnul(null);
                    setAnnulType(null);
                  }
                }}
                lignes={ligneToAnnul ? [ligneToAnnul] : billet?.billetLigne ?? []}
                type={annulType ?? 'reservation'}
                loading={annulLoading}
                enteteId={billet?.id ?? ''}
                commissionPct={Number(billet?.commissionAppliquer ?? billet?.prospectionEntete?.commissionAppliquer) || 0}
              />
            )}
          </div>
        </div>
      {formHotel && (
        <DemandeHotelForm
          billetLigneId={formHotel}
          clientFactureId={clientFactureId ?? null}
          onClose={() => setFormHotel(null)}
          onOuvrirDemande={(id) => navigate(lienDemandeHotel(id))}
          onCree={(d) => {
            setFormHotel(null);
            quitterChoixHotel();
            toast.success(d.assigneA ? `Demande envoyée à ${d.assigneA.prenom} ${d.assigneA.nom}` : "Demande d'hôtel envoyée");
            if (enteteId) dispatch(fetchBilletById(enteteId));
          }}
        />
      )}
      </TabContainer>
    </div>
  );
};

export default Billet;