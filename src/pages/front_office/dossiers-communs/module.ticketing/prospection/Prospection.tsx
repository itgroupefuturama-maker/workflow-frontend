import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { FiPlus, FiCheckSquare, FiX, FiFileText, FiSave } from 'react-icons/fi';
import { ArrowLeftRight, Ban, Building2, Coins, PackageOpen, Plane, PlaneLanding, PlaneTakeoff, Repeat, User } from 'lucide-react';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { fetchProspectionLignes, createProspectionLigne, creerLigneRetour, retirerPackageGroupe, type CreateProspectionLignePayload, type ServiceProspectionLigne, type ModePaiement, type ErreurPackage, type ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import { fmtPctCommission } from '../../../../../app/front_office/packageTypes';
import { TITRE_COMMISSION_INCLUSE } from './CommissionPackage';
import type { PackageGroupeResume } from '../../../../../app/front_office/packageTypes';
import AppliquerPackageModal from './AppliquerPackageModal';
import BilletRetourModal from './BilletRetourModal';
import ChampsRetour from './ChampsRetour';
import { saisieRetourVide, validerSaisieRetour, versPayloadRetour } from './retour';
import { EnTeteGroupePackage, LigneArticleRow } from './GroupePackageRows';
import ConfirmDialog from '../../../../../components/ConfirmDialog';
import { fetchDestinations } from '../../../../../app/front_office/parametre_ticketing/destinationSlice';
import { fetchPays } from '../../../../../app/front_office/parametre_ticketing/paysSlice';
import EnTeteDossier from '../../../../../components/ui/EnTeteDossier';
import TabContainer from '../../../../../layouts/TabContainer';
import NewLineRow from './NewLigneProspection';
import AddProspectionLigneModal from './AddProspectionLigneModal';
import ProspectionModals from '../../../../../components/modals/ProspectionModals';
import { createProspectionEntete, fetchProspectionEnteteById, updateProspectionEntete, type ProspectionEntete } from '../../../../../app/front_office/prospectionsEntetesSlice';
import EnteteProspectionCard from './EnteteProspectionCard';
import { ligneBloqueeParCredit, montantClientLigne, useCreditClient } from '../../../../../components/clientPanel/credit/credit';
import { BadgeCreditLigne, PastilleCredit } from '../../../../../components/clientPanel/credit/IndicateursCredit';
import { calculerCommissionObtenue } from './commissionObtenue';
import { validerDatesVol } from './datesVol';
import { messageErreurApi, venteEnVigueur } from '../../../../../components/modals/commissionEntete';
import { prospectionDetailItems } from '../ticketing.sous.module/components.billet/utils/ticketingHeaderItems';
import axios from '../../../../../service/Axios';
import { createPortal } from 'react-dom';
import SuiviTabSection from '../../module.suivi/SuiviTabSection';
import { selectServicesByType } from '../../../../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import { toast } from '../../../../../components/Toast/toast';
import Skeleton from '../../../../../components/ui/Skeleton';
import { useItineraireCascade } from '../../../../../hooks/useItineraireCascade';
import { formatStatut } from '../../../../../utils/statut';
import { fmtAriary, fmtDevise, fmtNombre } from '../../../../../utils/format';
import { calculerPrixLigne } from './calculPrixLigne';
import SelecteurVuesPrix from './SelecteurVuesPrix';
import BarreGroupes from './BarreGroupes';
import { useGroupesMasques } from './groupesMasques';
import { CellulesBillet, EnTeteGroupeBillet, SousEnTetesBillet } from './ColonnesPrixBillet';
import { aEmission, aResa, useBilletLignesParProspection, useVuesPrix } from './vuesPrix';

export default function ProspectionDetail() {
  const { enteteId } = useParams<{ enteteId: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const dossierActif = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);
  // Limite de crédit Odoo du client facturé : rappel en en-tête et contrôle de chaque ligne
  const credit = useCreditClient(dossierActif?.clientfacture?.id ?? null);

  const prestationId = useMemo(() => 
    dossierActif?.dossierCommunColab
      ?.find((colab) => colab.module?.nom?.toLowerCase() === 'ticketing')
      ?.prestation?.[0]?.id || '',
    [dossierActif]
  );

  const entete = useSelector((state: RootState) =>
      state.prospectionsEntetes.items.find(e => e.id === enteteId)
  );

  // Page ouverte directement (F5, lien partagé) : l'en-tête n'est pas forcément dans la liste chargée
  useEffect(() => {
    if (enteteId && !entete) dispatch(fetchProspectionEnteteById(enteteId) as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enteteId, !!entete]);

  const [isModalOpen, setIsModalOpen] = useState(false);

  const tabs: { id: string; label: string }[] = [
    // { id: 'prospection', label: 'Listes des entête prospection' },
    // { id: 'billet', label: 'Listes des billets' }
  ];

  const [activeTab, setActiveTab] = useState('prospection');

  const [activeTabSousSection, setActiveTabSousSection] = useState('lignes');

  const [showPenalite, setShowPenalite] = useState(false);

  const { items: destinations } = useSelector((state: RootState) => state.destination);
  const { items: pays } = useSelector((state: RootState) => state.pays);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedLigneIds, setSelectedLigneIds] = useState<string[]>([]);

  const {
      items: lignes,
      loading: loadingLignes,
      packageGroupes,
      lignesArticle,
  } = useSelector((state: RootState) => state.prospectionsLignes);

  // ── Packages (FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md) ──
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  // ── Billet retour (2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md) ──
  const [isRetourModalOpen, setIsRetourModalOpen] = useState(false);
  const handleCreerRetour = async (ligneAllerId: string, retour: Parameters<typeof creerLigneRetour>[0]['retour']) => {
    await dispatch(creerLigneRetour({ ligneAllerId, retour })).unwrap();
  };
  const [groupeARetirer, setGroupeARetirer] = useState<PackageGroupeResume | null>(null);
  const [retraitEnCours, setRetraitEnCours] = useState(false);
  const groupeParId = useMemo(() => new Map(packageGroupes.map((g) => [g.id, g])), [packageGroupes]);
  /** Groupe d'une ligne : celui de l'entête, sinon le résumé inclus dans la ligne */
  const groupeDeLigne = (l: ProspectionLigne): PackageGroupeResume | null =>
    l.packageGroupeId ? (groupeParId.get(l.packageGroupeId) ?? l.packageGroupe ?? null) : null;
  /** Ordre d'affichage : chaque groupe (en-tête, ses lignes billet, ses articles) à la place de sa 1re ligne */
  /** Chaque retour est affiché juste sous son aller (le backend ne trie pas les lignes) */
  const lignesOrdonnees = useMemo(() => {
    const ids = new Set(lignes.map((l) => l.id));
    const retoursParAller = new Map<string, ProspectionLigne[]>();
    lignes.forEach((l) => {
      if (l.ligneAllerId && ids.has(l.ligneAllerId)) {
        retoursParAller.set(l.ligneAllerId, [...(retoursParAller.get(l.ligneAllerId) ?? []), l]);
      }
    });
    const res: ProspectionLigne[] = [];
    lignes.forEach((l) => {
      if (l.ligneAllerId && ids.has(l.ligneAllerId)) return;
      res.push(l, ...(retoursParAller.get(l.id) ?? []));
    });
    return res;
  }, [lignes]);
  const lignesAffichees = useMemo(() => {
    type Item =
      | { kind: 'ligne'; ligne: ProspectionLigne }
      | { kind: 'groupe'; groupe: PackageGroupeResume; lignes: ProspectionLigne[] };
    const items: Item[] = [];
    const vus = new Set<string>();
    for (const l of lignesOrdonnees) {
      const gid = l.packageGroupeId;
      if (!gid) { items.push({ kind: 'ligne', ligne: l }); continue; }
      if (vus.has(gid)) continue;
      vus.add(gid);
      const groupe = groupeParId.get(gid) ?? l.packageGroupe;
      if (!groupe) { items.push({ kind: 'ligne', ligne: l }); continue; }
      items.push({ kind: 'groupe', groupe, lignes: lignes.filter((x) => x.packageGroupeId === gid) });
    }
    return items;
  }, [lignes, lignesOrdonnees, groupeParId]);

  const handleRetirerPackage = async () => {
    if (!groupeARetirer) return;
    setRetraitEnCours(true);
    try {
      await dispatch(retirerPackageGroupe(groupeARetirer.id)).unwrap();
      toast.success(`Package « ${groupeARetirer.libelle} » retiré`);
      setSelectedLigneIds((prev) => prev.filter((id) => !lignes.some((l) => l.id === id && l.packageGroupeId === groupeARetirer.id)));
      setGroupeARetirer(null);
    } catch (err) {
      // 409 GROUPE_DEJA_VENDU (en devis en cours ou en billet) / 400 GROUPE_PACKAGE_ANNULE
      const e = err as ErreurPackage;
      toast.error(e?.message || 'Erreur inconnue', e?.code === 'GROUPE_DEJA_VENDU' ? 'Package déjà vendu' : 'Retrait impossible');
      setGroupeARetirer(null);
      if (enteteId) dispatch(fetchProspectionLignes(enteteId));
    } finally {
      setRetraitEnCours(false);
    }
  };

  const servicesDisponibles = useSelector(selectServicesByType("TICKET"));

  const { data: fournisseurs, loading: fournisseursLoading } = useSelector(
    (state: RootState) => state.fournisseurs
  );

  const [newLine, setNewLine] = useState<any>(null);
  const cascade = useItineraireCascade();

  // Synchronise departId/destinationId de la nouvelle ligne depuis la cascade d'itinéraire
  // (source de vérité du trajet) — tant qu'aucune ligne n'est en cours de création, no-op.
  useEffect(() => {
    setNewLine((prev: any) => {
      if (!prev) return prev;
      return {
        ...prev,
        departId: cascade.villeDepartId,
        destinationId: cascade.selectedItineraire?.villeArriveeId ?? '',
      };
    });
  }, [cascade.villeDepartId, cascade.selectedItineraire]);


  // Groupes de colonnes MASQUÉS (0 colonne), mémorisés — voir BarreGroupes.tsx
  const [collapsedGroups, setCollapsedGroups] = useGroupesMasques('prospection.groupesMasques', {
    infosVol: false,
    tarifsCieDevise: false,
    tarifsCieAriary: false,
    tarifsClientDevise: false,
    tarifsClientAriary: false,
    commissions: false,
    services: false,
  });

  const toggleGroup = (group: keyof typeof collapsedGroups) => {
    setCollapsedGroups(prev => ({ ...prev, [group]: !prev[group] }));
  };

  // ── Prix affichés : Prospection / Résa / Émission (choix libre, mémorisé) ──
  const { vues, setVues, afficher } = useVuesPrix();
  // Lignes billet incluses dans GET /prospections/entetes/:id (sinon : appels de secours par devis)
  const lignesBilletIncluses = useMemo(
    () => (lignes.length > 0 && lignes.every((l) => Array.isArray(l.billetLignes))
      ? lignes.flatMap((l) => l.billetLignes ?? [])
      : null),
    [lignes]
  );
  const { parLigne: billetParLigne, loading: loadingBillets } = useBilletLignesParProspection(lignes, {
    actif: afficher.RESA || afficher.EMISSION, // aucun appel tant qu'on n'affiche que la prospection
    lignesDejaChargees: lignesBilletIncluses,
  });
  // Commission obtenue (étape la plus avancée de chaque ligne + frais) : affichée dans la carte de l'en-tête
  const commissionObtenue = useMemo(() => calculerCommissionObtenue(lignes), [lignes]);
  const compteursVues = useMemo(() => {
    let resa = 0;
    let emission = 0;
    lignes.forEach((l) => {
      const b = billetParLigne.get(l.id)?.principale;
      if (aResa(b)) resa++;
      if (aEmission(b)) emission++;
    });
    return { RESA: resa, EMISSION: emission };
  }, [lignes, billetParLigne]);

  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [suggestionAnchor, setSuggestionAnchor] = useState<DOMRect | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (enteteId) {
      dispatch(fetchProspectionLignes(enteteId));
      // dispatch(fetchServicesByType("TICKET"));
    }
    if (destinations.length === 0) {
      dispatch(fetchDestinations());
    }
    if (pays.length === 0) {
      dispatch(fetchPays());
    }
  }, [enteteId, dispatch]);

  // FONCTION DE NAVIGATION INTERCEPTÉE
  const handleTabChange = (id: string) => {
    if (id === 'billet') {
      // On remonte au parent (PageView) en passant le state pour l'onglet
      navigate(`/dossiers-communs/ticketing/pages`, { 
        state: { targetTab: 'billet' }
      });
    } else {
      setActiveTab(id);
    }
  };

  const [showCreateModal, setShowCreateModal] = useState(false);
    const [newEntete, setNewEntete] = useState({
    fournisseurId: '',
    credit: 'CREDIT_15',     // valeur par défaut
    typeVol: 'LONG_COURRIER', // valeur par défaut
  });

  const [isCreating, setIsCreating] = useState(false);
  const [modalCommission, setModalCommission] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedEntete, setSelectedEntete] = useState<ProspectionEntete | null>(null);

  const openEditModal = (entete: ProspectionEntete) => {
    setSelectedEntete(entete);
    setModalCommission(entete.commissionAppliquer);
  };

  const closeModal = () => {
    setSelectedEntete(null);
    setModalCommission(0);
    setIsSaving(false);
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setIsCreating(false);
  };

  const buildPayload = (formData: any): Omit<CreateProspectionLignePayload, 'prospectionEnteteId'> => {
    const taux   = Number(formData.tauxEchange) || 4900;
    const nombre = Number(formData.nombre) || 1;
    const commissionPct = Number(entete?.commissionAppliquer) || 0;

    // Taux de taxe en % : un montant saisi pour 1 billet est converti en taux (calculPrixLigne.ts).
    // Tous les montants sont calculés par le backend (FRONTEND_PROMPT_CALCUL_PRIX_BACKEND.md).
    const {
      puBilletCieDevise, puServiceCieDevise, puPenaliteCieDevise, tauxTaxe,
    } = calculerPrixLigne({
      nombre, tauxEchange: taux, commissionPct,
      puBilletCieDevise:   Number(formData.puBilletCompagnieDevise)   || 0,
      puServiceCieDevise:  Number(formData.puServiceCompagnieDevise)  || 0,
      puPenaliteCieDevise: Number(formData.puPenaliteCompagnieDevise) || 0,
      modeSaisieTaxe: formData.modeSaisieTaxe,
      tauxTaxe: Number(formData.tauxTaxe) || 0,
      montantTaxeBilletUnitaireDevise: Number(formData.montantTaxeDevise) || 0,
    });

    return {
      departId:      formData.departId,
      destinationId: formData.destinationId,
      numeroVol:     formData.numeroVol,
      avion:         formData.avion   || null,
      itineraire:    formData.itineraire || null,
      classe:        formData.classe,
      typePassager:  formData.typePassager,
      dateHeureDepart: formData.dateHeureDepart,
      dateHeureArrive: formData.dateHeureArrive || null,
      // Le backend exige du texte (400 « dureeVol must be a string » avec null) : '' si non renseigné.
      dureeVol:    formData.dureeVol    || '',
      dureeEscale: formData.dureeEscale || '',
      devise:      formData.devise,
      tauxEchange: taux,
      nombre,

      puBilletCompagnieDevise:   puBilletCieDevise,
      puServiceCompagnieDevise:  puServiceCieDevise,
      puPenaliteCompagnieDevise: puPenaliteCieDevise,

      tauxTaxe,
      aeroportDepart:     formData.aeroportDepart || null,
      aeroportArrivee:    formData.aeroportArrivee || null,

      modePaiement: (formData.modePaiement || 'COMPTANT') as ModePaiement,

      services: (formData.services || []).map((s: any) => ({
        serviceSpecifiqueId: s.serviceSpecifiqueId,
        valeur: s.valeur?.trim() || 'false',
      })),
      // Case « avec retour » : l'aller et son retour créés ensemble (même transaction côté serveur)
      ...(formData.avecRetour && formData.retour ? { avecRetour: true, retour: formData.retour } : {}),
    };
  };

  const handleSearchTrigger = ({
    numeroVol, dateHeureDepart, classe, typePassager, anchorRef,
  }: {
    numeroVol: string;
    dateHeureDepart: string;
    classe: string;
    typePassager: string;
    anchorRef: React.RefObject<HTMLTableCellElement | null>;
  }) => {
    // Debounce
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);

    searchDebounceRef.current = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const params = new URLSearchParams({
          numeroVol,
          dateHeureDepart: dateHeureDepart.includes('Z') 
            ? dateHeureDepart 
            : dateHeureDepart.length === 16 
              ? `${dateHeureDepart}:00.000Z` 
              : new Date(dateHeureDepart).toISOString(),
          classe,
          typePassager,
        });

        const response = await axios.get(`/prospections/search?${params}`);

        if (response.data?.success && Array.isArray(response.data.data) && response.data.data.length > 0) {
          setSuggestions(response.data.data);
          // Calculer la position de l'ancre
          const rect = anchorRef.current?.getBoundingClientRect();
          if (rect) setSuggestionAnchor(rect);
          setShowSuggestions(true);
        } else {
          setSuggestions([]);
          setShowSuggestions(false);
        }
      } catch {
        setSuggestions([]);
        setShowSuggestions(false);
      } finally {
        setSearchLoading(false);
      }
    }, 500);
  };

  const applySuggestion = (s: any) => {
    updateNewLineField('numeroVol',      s.numeroVol      || '');
    updateNewLineField('avion',          s.avion          || '');
    // Résout l'itinéraire complet (pays inclus) depuis la combinaison départ/destination
    // suggérée, pour que la cascade affiche le même trajet que celui qui sera envoyé.
    if (s.departId && s.destinationId) {
      cascade.presetFromIds(s.departId, s.destinationId);
    }
    updateNewLineField('classe',         s.classe         || 'ECONOMIE');
    updateNewLineField('typePassager',   s.typePassager   || 'ADULTE');
    updateNewLineField('dureeVol',       s.dureeVol       || '');
    updateNewLineField('dureeEscale',    s.dureeEscale    || '');
    updateNewLineField('modePaiement',   s.modePaiement   || 'COMPTANT');
    updateNewLineField('devise',                    s.devise      || 'EUR');
    updateNewLineField('tauxEchange',               s.tauxEchange || 4900);
    updateNewLineField('puBilletCompagnieDevise',   s.puBilletCompagnieDevise   || 0);
    updateNewLineField('puServiceCompagnieDevise',  s.puServiceCompagnieDevise  || 0);
    updateNewLineField('puPenaliteCompagnieDevise', s.puPenaliteCompagnieDevise || 0);

    // Stocker l'ISO complète pour l'envoi, pas le format datetime-local
    if (s.dateHeureDepart) {
      // Format pour l'input datetime-local (affichage)
      updateNewLineField('dateHeureDepart', s.dateHeureDepart.slice(0, 16));
      // Stocker aussi la valeur originale pour l'envoi
      updateNewLineField('dateHeureDepartISO', s.dateHeureDepart);
    }
    if (s.dateHeureArrive) {
      updateNewLineField('dateHeureArrive', s.dateHeureArrive.slice(0, 16));
      updateNewLineField('dateHeureArriveISO', s.dateHeureArrive);
    }

    setShowSuggestions(false);
    setSuggestions([]);
  };

  // Remplacer handleSaveFromModal
  const handleSaveFromModal = async (formData: any) => {
    if (!enteteId) return;
    const payload = {
      prospectionEnteteId: enteteId,
      ...buildPayload(formData),
    };
    await dispatch(createProspectionLigne(payload)).unwrap();
    dispatch(fetchProspectionLignes(enteteId));
  };

  // Remplacer handleSaveNewLine
  const handleSaveNewLine = async () => {
    if (!newLine || !enteteId) return;

    if (!newLine.departId || !newLine.destinationId) {
      toast.error('Veuillez sélectionner un itinéraire complet (départ → arrivée)');
      return;
    }
    if (!newLine.numeroVol.trim() || !newLine.dateHeureDepart) {
      toast.error('Veuillez remplir : numéro vol et date de départ');
      return;
    }
    if (!validerDatesVol(newLine.dateHeureDepart, newLine.dateHeureArrive, (m) => toast.error(m))) return;
    if (!newLine.avion?.trim()) {
      toast.error('Veuillez renseigner l\'avion');
      return;
    }
    if (!newLine.aeroportDepart?.trim() || !newLine.aeroportArrivee?.trim()) {
      toast.error('Veuillez renseigner les aéroports de départ et d\'arrivée');
      return;
    }
    if (!newLine.classe || !newLine.typePassager) {
      toast.error('Veuillez sélectionner une classe et un type de passager');
      return;
    }
    if (!Number(newLine.puBilletCompagnieDevise) || Number(newLine.puBilletCompagnieDevise) <= 0) {
      toast.error('Veuillez renseigner le PU Billet Compagnie');
      return;
    }
    if (!Number(newLine.tauxEchange) || Number(newLine.tauxEchange) <= 0) {
      toast.error('Veuillez renseigner le taux de change');
      return;
    }
    if (newLine.avecRetour && !validerSaisieRetour(newLine.saisieRetour, newLine.dateHeureArrive || newLine.dateHeureDepart, (m) => toast.error(m))) return;
    {
      // Limite de crédit : même calcul que l'aperçu de la ligne (NewLigneProspection).
      const prix = calculerPrixLigne({
        nombre: newLine.nombre || 1,
        tauxEchange: newLine.tauxEchange || 0,
        commissionPct: entete?.commissionAppliquer || 0,
        puBilletCieDevise: newLine.puBilletCompagnieDevise,
        puServiceCieDevise: newLine.puServiceCompagnieDevise,
        puPenaliteCieDevise: newLine.puPenaliteCompagnieDevise,
        modeSaisieTaxe: newLine.modeSaisieTaxe,
        tauxTaxe: newLine.tauxTaxe,
        montantTaxeBilletUnitaireDevise: newLine.montantTaxeDevise,
      });
      // Pas de blocage ici : la limite est contrôlée à la transformation du devis (Devis.tsx).
      // On prévient seulement l'agent.
      if (ligneBloqueeParCredit(credit.credit, prix.mtBilletClientAriary + prix.mtServiceClientAriary + prix.mtPenaliteClientAriary)) {
        toast.error('Avec cette ligne, le client dépasserait sa limite de crédit.', 'Limite de crédit dépassée');
      }
    }

    setNewLine((prev: any) => ({ ...prev, isSaving: true }));

    try {
      const payload = {
        prospectionEnteteId: enteteId,
        ...buildPayload({
          ...newLine,
          dateHeureDepart: newLine.dateHeureDepartISO || new Date(newLine.dateHeureDepart).toISOString(),
          dateHeureArrive: newLine.dateHeureArrive
            ? (newLine.dateHeureArriveISO || new Date(newLine.dateHeureArrive).toISOString())
            : null,
          services: newLine.serviceValues,
          ...(newLine.avecRetour ? { avecRetour: true, retour: versPayloadRetour(newLine.saisieRetour) } : {}),
        }),
      };

      await dispatch(createProspectionLigne(payload)).unwrap();
      dispatch(fetchProspectionLignes(enteteId));
      setNewLine(null);
      cascade.reset();
    } catch (err: any) {
      // Ex. 404 « Aucun itinéraire n'existe pour cette ville de départ et cette ville d'arrivée… »
      toast.error(messageErreurApi(err, 'Erreur inconnue'), 'Erreur création');
      setNewLine((prev: any) => ({ ...prev, isSaving: false }));
    }
  };

  const handleSaveModal = async (motif?: string) => {
    if (!selectedEntete) return;

    if (modalCommission === selectedEntete.commissionAppliquer) {
      closeModal();
      return;
    }

    setIsSaving(true);

    try {
      await dispatch(
        updateProspectionEntete({
          id: selectedEntete.id,
          prestationId: selectedEntete.prestationId,
          fournisseurId: selectedEntete.fournisseurId,
          credit: selectedEntete.credit,
          typeVol: selectedEntete.typeVol,
          commissionPropose: selectedEntete.commissionPropose,
          commissionAppliquer: modalCommission,
          motifModificationCommission: motif,
        })
      ).unwrap();

      toast.success('Commission appliquée mise à jour');
      closeModal();
      // Le backend recalcule les lignes libres et met à jour « commissionModifiee » : on recharge
      if (enteteId) {
        dispatch(fetchProspectionEnteteById(enteteId) as any);
        dispatch(fetchProspectionLignes(enteteId));
      }
    } catch (err: any) {
      console.error(err);
      toast.error(messageErreurApi(err, 'Erreur inconnue'), "Erreur lors de la sauvegarde");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateEntete = async () => {
    
    if (!entete?.prestationId) return;
    if (!newEntete.fournisseurId) {
      toast.error("Veuillez sélectionner une compagnie");
      return;
    }

    setIsCreating(true);

    try {
      await dispatch(
        createProspectionEntete({
          prestationId: entete.prestationId,
          fournisseurId: newEntete.fournisseurId,
          credit: newEntete.credit,
          typeVol: newEntete.typeVol,
        })
      ).unwrap();

      toast.success("En-tête créé avec succès !");
      closeCreateModal();
      // La liste est déjà mise à jour via le slice (push optimiste)
    } catch (err: any) {
      console.error(err);
      toast.error(messageErreurApi(err, 'Erreur inconnue'), "Erreur lors de la création");
    } finally {
      setIsCreating(false);
    }
  };

  const updateNewLineField = (field: string, value: any) => {
    setNewLine((prev: any) => ({ ...prev, [field]: value }));
  };

  const updateServiceValue = (index: number, newValeur: string) => {
    setNewLine((prev: any) => {
      const newValues = [...prev.serviceValues];
      newValues[index] = { ...newValues[index], valeur: newValeur.trim() };
      return { ...prev, serviceValues: newValues };
    });
  };

  const handleAddNewLine = () => {
    if (newLine) return;

    cascade.reset();
    // NewLineRow ne contient que les colonnes de prospection
    setVues(['PROSPECTION']);

    // Tout déplier quand NewLineRow s'affiche
    setCollapsedGroups({
      infosVol: false,
      tarifsCieDevise: false,
      tarifsCieAriary: false,
      tarifsClientDevise: false,
      tarifsClientAriary: false,
      commissions: false,
      services: false,
    });
    setShowPenalite(true);

    const initialServiceValues = servicesDisponibles.map((s) => ({
      serviceSpecifiqueId: s.id,
      valeur: '',
    }));

    setNewLine({
      tempId: Date.now(),
      departId: '',
      destinationId: '',
      numeroVol: '',
      avion: '',
      classe: 'ECONOMIE',
      typePassager: 'ADULTE',
      dateHeureDepart: '',
      dateHeureArrive: '',
      dureeVol: '',
      dureeEscale: '',
      puBilletCompagnieDevise: 0,
      puServiceCompagnieDevise: 0,
      puPenaliteCompagnieDevise: 0,
      devise: 'EUR',
      tauxEchange: 4900,
      montantBilletCompagnieDevise: 0,
      montantServiceCompagnieDevise: 0,
      montantPenaliteCompagnieDevise: 0,
      montantBilletClientDevise: 0,
      montantServiceClientDevise: 0,
      montantPenaliteClientDevise: 0,
      modeSaisieTaxe: 'POURCENTAGE',
      tauxTaxe: 0,
      montantTaxeDevise: 0,
      montantTaxeAriary: 0,
      aeroportDepart: '',
      aeroportArrivee: '',
      serviceValues: initialServiceValues,
      modePaiement: 'COMPTANT' as ModePaiement,
      avecRetour: false,
      saisieRetour: saisieRetourVide(),
      isSaving: false,
    });
  };

  const toggleSelectionMode = () => {
    setSelectionMode(!selectionMode);
    if (selectionMode) {
      setSelectedLigneIds([]);
    }
  };

  const toggleLigneSelection = (ligneId: string) => {
    // Une ligne déjà vendue (ligne billet en vigueur) ne peut pas entrer dans un nouveau devis
    const l = lignes.find((x) => x.id === ligneId);
    if (l && venteEnVigueur(l.billetLignes) && !selectedLigneIds.includes(ligneId)) return;
    // Un aller et son retour se vendent ensemble : cocher l'un coche l'autre
    const partenaireId = l?.ligneAllerId ?? l?.ligneRetour?.id ?? null;
    if (l && partenaireId && lignes.some((x) => x.id === partenaireId)) {
      const ids = [l.id, partenaireId];
      const tousCoches = ids.every((id) => selectedLigneIds.includes(id));
      setSelectedLigneIds((prev) => (tousCoches
        ? prev.filter((id) => !ids.includes(id))
        : [...prev, ...ids.filter((id) => !prev.includes(id))]));
      return;
    }
    // Un package se met en devis en entier : la ligne entraîne tout son groupe
    if (l?.packageGroupeId) {
      if (groupeDeLigne(l)?.statut === 'ANNULE') return;
      const ids = lignes.filter((x) => x.packageGroupeId === l.packageGroupeId).map((x) => x.id);
      const tousCoches = ids.every((id) => selectedLigneIds.includes(id));
      setSelectedLigneIds((prev) => (tousCoches
        ? prev.filter((id) => !ids.includes(id))
        : [...prev, ...ids.filter((id) => !prev.includes(id))]));
      return;
    }
    setSelectedLigneIds(prev =>
      prev.includes(ligneId)
        ? prev.filter(id => id !== ligneId)
        : [...prev, ligneId]
    );
  };

  const handleCreateDevis = async () => {
    if (selectedLigneIds.length === 0) return;

    try {
      const payload = {
        prospectionEnteteId: enteteId,
        prospectionLigneIds: selectedLigneIds,
      };

      const response = await axios.post('/devis', payload);

      if (response.data?.success) {
        setSelectedLigneIds([]);
        setSelectionMode(false);
        navigate(`/dossiers-communs/ticketing/pages/devis/${enteteId}`, {
          state: { targetTab: 'prospection' }
        })
      } else {
        toast.error('Réponse invalide du serveur');
      }
    } catch (err: any) {
      console.error(err);
      // 409 LIGNE_DEJA_EN_BILLET : le message liste les lignes et les billets concernés
      // 400 GROUPE_PACKAGE_INCOMPLET : on coche les lignes manquantes du package ; 400 GROUPE_PACKAGE_ANNULE
      const corps = err?.response?.data;
      // 400 RETOUR_INCOMPLET : même forme, un aller sans son retour (ou l'inverse)
      if ((corps?.code === 'GROUPE_PACKAGE_INCOMPLET' || corps?.code === 'RETOUR_INCOMPLET') && Array.isArray(corps?.data?.lignesManquantes)) {
        const manquantes: string[] = corps.data.lignesManquantes.map((m: { id: string }) => m.id);
        setSelectedLigneIds((prev) => [...prev, ...manquantes.filter((id) => !prev.includes(id))]);
        const titre = corps.code === 'RETOUR_INCOMPLET' ? 'Aller-retour incomplet' : 'Package incomplet';
        toast.error(`${messageErreurApi(err, titre)} Les lignes manquantes ont été cochées.`, titre);
        return;
      }
      toast.error(messageErreurApi(err, 'Erreur inconnue'), corps?.code === 'GROUPE_PACKAGE_ANNULE' ? 'Package retiré' : 'Erreur lors de la création du devis');
    }
  };

  const handleCancelNewLine = () => {
    cascade.reset();
    setNewLine(null);
  };

  const formatDateISO = (iso: string): string => {
    if (!iso) return '—';
    // Prendre directement les parties de la chaîne ISO
    const [datePart, timePart] = iso.slice(0, 16).split('T');
    const [year, month, day] = datePart.split('-');
    return `${day}/${month}/${year} ${timePart}`;
  };

  // Une ligne de prospection (normale ou billet d'un package)
  const INCLUS = <span className="italic font-normal text-slate-400" title="Compris dans le prix total du package">Inclus</span>;
  const renderLigne = (ligne: ProspectionLigne) => {
    const groupe = groupeDeLigne(ligne);
    // Package avec un TOTAL : seul le TOTAL porte la vente et la commission
    // Retour d'un aller-retour : son prix est celui de l'aller (montants à 0 côté serveur)
    const retour = ligne.typeTrajet === 'RETOUR' || !!ligne.ligneAllerId;
    const inclus = !!groupe?.avecTotal || retour;
    const marque = retour
      ? <span className="italic font-normal text-slate-400" title={`Compris dans le prix de l'aller ${ligne.ligneAller?.numeroDosRef ?? ''}`}>Inclus</span>
      : INCLUS;
    const v = (texte: string) => (retour ? marque : texte);
    return (
                              <tr key={ligne.id} className={`hover:bg-blue-50/30 transition-colors ${groupe ? 'bg-indigo-50/20' : retour ? 'bg-sky-50/40' : ''} ${groupe?.statut === 'ANNULE' ? 'opacity-60' : ''}`}>
                                {selectionMode && (() => {
                                  const vendue = venteEnVigueur(ligne.billetLignes);
                                  const retire = groupe?.statut === 'ANNULE';
                                  return (
                                    <td className="px-4 py-4 text-center"
                                      title={vendue ? `Déjà vendue (ligne billet ${vendue.referenceLine ?? ''}) : annulez la ligne billet ou passez par la reprogrammation`
                                        : retire ? 'Package retiré' : groupe ? 'Un package se met en devis en entier'
                                        : (retour || ligne.ligneRetour) ? 'Un aller et son retour se mettent en devis ensemble' : undefined}>
                                      <input type="checkbox" checked={selectedLigneIds.includes(ligne.id)}
                                        disabled={!!vendue || retire}
                                        onChange={() => toggleLigneSelection(ligne.id)}
                                        className="h-4 w-4 text-blue-600 border-slate-300 rounded disabled:cursor-not-allowed disabled:opacity-40" />
                                      {vendue && <span className="mt-1 block text-2xs font-medium text-slate-400">Vendue</span>}
                                    </td>
                                  );
                                })()}

                                {/* Colonnes fixes */}
                                <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-slate-900">
                                  {ligne.numeroDosRef || '—'}
                                  {ligne.ligneRetour && (
                                    <div className="mt-1">
                                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-2xs font-semibold text-sky-800"
                                        title={`Aller-retour : retour ${ligne.ligneRetour.numeroDosRef} (${ligne.ligneRetour.numeroVol})`}>
                                        <Repeat size={10} aria-hidden="true" /> A/R · {ligne.ligneRetour.numeroDosRef}
                                      </span>
                                    </div>
                                  )}
                                  {retour && (
                                    <div className="mt-1">
                                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-2xs font-semibold text-sky-800"
                                        title="Prix compris dans celui de l'aller">
                                        <Repeat size={10} aria-hidden="true" /> Retour de {ligne.ligneAller?.numeroDosRef ?? '—'}
                                      </span>
                                    </div>
                                  )}
                                  {ligne.role && (
                                    <div className="mt-1">
                                      <span className="inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-2xs font-semibold text-indigo-800"
                                        title={ligne.qualiteAttendue ? `Qualité attendue : ${ligne.qualiteAttendue.libelle}` : 'Rôle dans le package'}>
                                        {ligne.role}
                                      </span>
                                    </div>
                                  )}
                                  {/* Une ligne déjà vendue est déjà dans l'encours Odoo : pas de double comptage */}
                                  {!venteEnVigueur(ligne.billetLignes) && (
                                    <div><BadgeCreditLigne credit={credit.credit} montant={montantClientLigne(ligne)} /></div>
                                  )}
                                </td>
                                <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-700 uppercase">
                                  {formatStatut(ligne.status)}
                                </td>
                                <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-700">{ligne.nombre || '—'}</td>

                                {/* Infos Vol */}
                                {!collapsedGroups.infosVol && (
                                  <>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-slate-700">{ligne.numeroVol || '—'}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">
                                      {ligne.dateHeureDepart ? formatDateISO(ligne.dateHeureDepart) : '—'}
                                    </td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">
                                      {ligne.dateHeureArrive ? formatDateISO(ligne.dateHeureArrive) : '—'}
                                    </td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">
                                      <span className="px-2 py-1 bg-slate-100 rounded text-xs font-medium">{ligne.classe || '—'}</span>
                                    </td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">
                                      {ligne.role
                                        ? <><span className="font-medium text-indigo-800">{ligne.role}</span> <span className="text-xs text-slate-400">({ligne.typePassager || '—'})</span></>
                                        : (ligne.typePassager || '—')}
                                    </td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.avion || '—'}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.departVoyage?.ville || '—'}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.destinationVoyage?.ville || '—'}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.itineraire || '—'}</td>
                                    
                                  <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.dureeVol || '—'}</td>
                                  <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.dureeEscale || '—'}</td>
                                  <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.aeroportDepart || '—'}</td>
                                  <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-600">{ligne.aeroportArrivee || '—'}</td>
                                </>
                                )}

                                {afficher.PROSPECTION && (<>
                                {/* Devise + Taux */}
                                <td className="px-4 py-4 whitespace-nowrap text-sm font-mono font-semibold text-slate-600">{ligne.devise || '—'}</td>
                                <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium">{fmtNombre(ligne.tauxEchange)}</td>

                                {/* Tarifs Cie Devise */}
                                {!collapsedGroups.tarifsCieDevise && (
                                  <>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtDevise(ligne.puBilletCompagnieDevise))}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtDevise(ligne.puServiceCompagnieDevise))}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtNombre(ligne.tauxTaxe))}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtDevise(ligne.montantTaxeDevise))}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtAriary(ligne.montantTaxeAriary))}</td>
                                    {showPenalite && <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtDevise(ligne.puPenaliteCompagnieDevise))}</td>}
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtDevise(ligne.montantBilletCompagnieDevise))}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtDevise(ligne.montantServiceCompagnieDevise))}</td>
                                    {showPenalite && <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtDevise(ligne.montantPenaliteCompagnieDevise))}</td>}
                                  </>
                                )}

                                {/* Tarifs Cie Ariary */}
                                {!collapsedGroups.tarifsCieAriary && (
                                  <>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtAriary(ligne.puBilletCompagnieAriary))}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtAriary(ligne.puServiceCompagnieAriary))}</td>
                                    {showPenalite && <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtAriary(ligne.puPenaliteCompagnieAriary))}</td>}
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtAriary(ligne.montantBilletCompagnieAriary))}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtAriary(ligne.montantServiceCompagnieAriary))}</td>
                                    {showPenalite && <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{v(fmtAriary(ligne.montantPenaliteCompagnieAriary))}</td>}
                                  </>
                                )}

                                {/* Tarifs Client Devise */}
                                {!collapsedGroups.tarifsClientDevise && (
                                  <>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{inclus ? marque : fmtDevise(ligne.montantBilletClientDevise)}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{inclus ? marque : fmtDevise(ligne.montantServiceClientDevise)}</td>
                                    {showPenalite && <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{inclus ? marque : fmtDevise(ligne.montantPenaliteClientDevise)}</td>}
                                  </>
                                )}

                                {/* Tarifs Client Ariary */}
                                {!collapsedGroups.tarifsClientAriary && (
                                  <>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{inclus ? marque : fmtAriary(ligne.montantBilletClientAriary)}</td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{inclus ? marque : fmtAriary(ligne.montantServiceClientAriary)}</td>
                                    {showPenalite && <td className="px-4 py-4 whitespace-nowrap text-sm text-right font-medium text-emerald-800">{inclus ? marque : fmtAriary(ligne.montantPenaliteClientAriary)}</td>}
                                  </>
                                )}

                                {/* Commissions */}
                                {!collapsedGroups.commissions && (
                                  <>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm font-bold text-emerald-800 text-right">
                                      {inclus ? marque : fmtDevise(ligne.commissionEnDevise)}
                                      {inclus && ligne.commissionDetaillee && (
                                        <span className="block cursor-help text-2xs font-normal text-emerald-700/80" title={TITRE_COMMISSION_INCLUSE}>
                                          Commission {fmtDevise(ligne.commissionDetaillee.devise, groupe?.devise)}
                                        </span>
                                      )}
                                      {groupe && fmtPctCommission(ligne.commissionPct) && (
                                        <span className="block text-2xs font-medium text-violet-700" title="% de commission propre à cette ligne du package">{fmtPctCommission(ligne.commissionPct)}</span>
                                      )}
                                    </td>
                                    <td className="px-4 py-4 whitespace-nowrap text-sm font-bold text-emerald-800 text-right">
                                      {inclus ? marque : fmtAriary(ligne.commissionEnAriary)}
                                      {inclus && ligne.commissionDetaillee && (
                                        <span className="block cursor-help text-2xs font-normal text-emerald-700/80" title={TITRE_COMMISSION_INCLUSE}>
                                          Commission {fmtAriary(ligne.commissionDetaillee.ariary, true)}
                                        </span>
                                      )}
                                    </td>
                                  </>
                                )}

                                {/* <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-700">
                                  <span className="px-2 py-1 bg-slate-100 rounded text-xs font-medium">
                                    {ligne.modePaiement || '—'}
                                  </span>
                                </td> */}

                                </>)}

                                {/* Prix Résa / Émission */}
                                {afficher.RESA && (
                                  <CellulesBillet vue="RESA" liee={billetParLigne.get(ligne.id)} tauxTaxe={ligne.tauxTaxe}
                                    collapsed={false} showPenalite={showPenalite} loading={loadingBillets} />
                                )}
                                {afficher.EMISSION && (
                                  <CellulesBillet vue="EMISSION" liee={billetParLigne.get(ligne.id)} tauxTaxe={ligne.tauxTaxe}
                                    collapsed={false} showPenalite={showPenalite} loading={loadingBillets} />
                                )}

                                {/* Services */}
                                <td className="px-4 py-4 text-sm">
                                  <div className="flex flex-row gap-1 flex-wrap">
                                    {ligne.serviceProspectionLigne?.length > 0 ? (
                                      ligne.serviceProspectionLigne.map((service) => (
                                        <span key={service.id}
                                          className="inline-flex items-center px-2 py-0.5 bg-blue-100 text-blue-800 text-xs font-medium rounded"
                                          title={`${service.serviceSpecifique?.libelle} = ${service.valeur}`}
                                        >
                                          {service.serviceSpecifique?.libelle?.slice(0, 6) || '?'}: {service.valeur == 'true' ? 'Oui' : service.valeur == 'false' ? 'Non' : service.valeur}
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-slate-400 italic text-xs">Aucun</span>
                                    )}
                                  </div>
                                </td>

                                {/* Actions */}
                                <td className="px-4 py-4 whitespace-nowrap text-center text-sm text-slate-400">—</td>
                              </tr>
    );
  };

  const PANEL_HEIGHT = 320; // hauteur estimée du panneau (max-h-72 = 288px + header + footer)
  const spaceBelow = window.innerHeight - ((suggestionAnchor?.bottom ?? 0) + 4);
  const spaceAbove = (suggestionAnchor?.top ?? 0) - 4;
  const showAbove = spaceBelow < PANEL_HEIGHT && spaceAbove > spaceBelow;

  const suggestionPortal = showSuggestions && suggestionAnchor && suggestions.length > 0
    ? createPortal(
        <div
          style={{
            position: 'fixed',
            top: showAbove
              ? suggestionAnchor.top - PANEL_HEIGHT
              : suggestionAnchor.bottom + 4,
            left: suggestionAnchor.left,
            width: 700, // Plus large pour la lisibilité
            zIndex: 9999,
            maxHeight: showAbove
              ? suggestionAnchor.top - 8
              : window.innerHeight - suggestionAnchor.bottom - 8,
          }}
          className="bg-white border border-blue-200 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.2)] overflow-hidden flex flex-col animate-in fade-in zoom-in duration-200"
        >
          {/* Header - Plus moderne */}
          <div className="px-5 py-3 bg-gradient-to-r from-blue-600 to-blue-700 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-blue-200 rounded-full animate-pulse" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                {searchLoading ? 'Recherche en cours...' : `${suggestions.length} Suggestions trouvées`}
              </span>
            </div>
            <button
              type="button"
              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onClick={() => setShowSuggestions(false)}
              className="text-blue-100 hover:text-white text-2xs font-bold bg-white/10 px-3 py-1 rounded-lg transition-colors border border-white/10"
            >
              ✕ ESC
            </button>
          </div>

          {/* Liste */}
          <div className="max-h-[450px] overflow-y-auto divide-y divide-slate-100 bg-slate-50/30">
            {suggestions.map((s) => (
              <button
                key={s.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applySuggestion(s)}
                className="w-full px-5 py-4 text-left hover:bg-blue-50/50 hover:shadow-inner transition-all group relative"
              >
                {/* Ligne 1 : Vol & Itinéraire */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xs font-bold font-mono text-blue-700 bg-blue-100 border border-blue-200 px-2 py-1 rounded-md shadow-sm">
                      {s.numeroVol}
                    </span>
                    <span className="text-sm font-bold text-slate-800 truncate">
                      {s.itineraire || 'Itinéraire non défini'}
                    </span>
                  </div>
                  <span className="text-2xs font-bold bg-slate-200 text-slate-600 px-2 py-1 rounded uppercase tracking-tighter">
                    Classe {s.classe}
                  </span>
                </div>

                {/* Grille de données - C'est ici que la lisibilité s'améliore */}
                <div className="grid grid-cols-12 gap-4 items-center">
                  
                  {/* Dates (Col 1-5) */}
                  <div className="col-span-5 space-y-1 border-r border-slate-200/60 pr-4">
                    <div className="flex items-center gap-2 text-2xs text-slate-600">
                      <PlaneTakeoff size={13} aria-hidden="true" className="text-blue-500 opacity-70" />
                      <span className="font-medium">{s.dateHeureDepart ? formatDateISO(s.dateHeureDepart) : '—'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-2xs text-slate-600">
                      <PlaneLanding size={13} aria-hidden="true" className="text-red-400 opacity-70" />
                      <span className="font-medium">{s.dateHeureArrive ? formatDateISO(s.dateHeureArrive) : '—'}</span>
                    </div>
                  </div>

                  {/* Prix (Col 6-12) */}
                  <div className="col-span-7 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="flex flex-col">
                      <span className="text-2xs uppercase font-bold text-slate-400 tracking-tight">Billet</span>
                      <span className="text-sm font-bold text-emerald-600">
                        {fmtDevise(s.puBilletCompagnieDevise)} <small className="text-2xs">{s.devise}</small>
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-2xs uppercase font-bold text-slate-400 tracking-tight">Service</span>
                      <span className="text-sm font-bold text-blue-600">
                        {fmtDevise(s.puServiceCompagnieDevise)} <small className="text-2xs">{s.devise}</small>
                      </span>
                    </div>
                    <div className="flex flex-col ml-auto text-right">
                      <span className="text-2xs uppercase font-bold text-slate-400 tracking-tight text-right">Taux</span>
                      <span className="text-2xs font-mono font-bold text-slate-500">
                        {fmtNombre(s.tauxEchange)} Ar
                      </span>
                    </div>
                  </div>
                </div>

                {/* Services Optionnels - Version Badges Épurés */}
                {s.serviceProspectionLigne?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-slate-100">
                    {s.serviceProspectionLigne.map((svc: ServiceProspectionLigne) => (
                      <span
                        key={svc.id}
                        className={`inline-flex items-center px-2 py-0.5 rounded text-2xs font-bold border ${
                          svc.valeur === 'true' 
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-100' 
                            : 'bg-slate-50 text-slate-400 border-slate-100 opacity-60'
                        }`}
                      >
                        {svc.serviceSpecifique?.libelle} : {svc.valeur === 'true' ? 'OUI' : svc.valeur === 'false' ? 'NON' : svc.valeur}
                      </span>
                    ))}
                  </div>
                )}

                {/* Infos Bas de carte */}
                <div className="flex items-center justify-between mt-3 opacity-60 group-hover:opacity-100 transition-opacity">
                  <div className="text-2xs font-mono text-slate-400">
                      #{s.numeroDosRef} • {s.prospectionEntete?.numeroEntete}
                  </div>
                  <div className="text-2xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                      Passager : <span className="text-blue-700 uppercase">{s.typePassager}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Footer */}
          <div className="px-5 py-2.5 bg-slate-100 border-t border-slate-200 shrink-0 flex items-center justify-between">
            <p className="text-2xs font-bold text-slate-400 uppercase tracking-wider">
              Sélection rapide • Pré-remplissage actif
            </p>
            {suggestions.length > 5 && (
              <span className="text-2xs text-blue-600 font-bold">Scrollez pour voir plus ↓</span>
            )}
          </div>
        </div>,
        document.body
      )
    : null;

  if (!enteteId) {
    return <div className="p-8 text-center text-red-600">ID en-tête manquant</div>;
  }

  return (
    <div className="h-full flex flex-col min-h-0">
      <TabContainer tabs={tabs} activeTab={activeTab} setActiveTab={handleTabChange}>
        <div className="flex h-full min-h-0 overflow-hidden">
          {/* ── Colonne principale ── */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            <EnTeteDossier
              etapes={prospectionDetailItems(enteteId)}
              onglets={[
                { id: 'lignes', label: 'Lignes de prospection', compteur: lignes.length },
                { id: 'suivi', label: 'Suivi' },
              ]}
              ongletActif={activeTabSousSection}
              onOngletChange={setActiveTabSousSection}
              actions={<PastilleCredit etat={credit} />}
              infos={
                <EnteteProspectionCard entete={entete} onEdit={entete ? () => openEditModal(entete) : undefined}
                  commission={lignes.length ? commissionObtenue : null} />
              }
            />

            <div className="flex-1 min-h-0 overflow-y-auto pt-3">
              {activeTabSousSection === 'lignes' && (
                <section className="bg-white shadow-sm border border-slate-300 overflow-hidden">
                  <div className="bg-white border-b border-gray-300">
                    {/* Main action bar */}
                    <div className="px-6 py-2">
                      <div className="flex flex-wrap justify-between items-center gap-4">
                        {/* Titre */}
                        <div>
                          <div className="flex items-center gap-3">
                            <h2 className="text-sm font-semibold text-slate-700">
                              Lignes de prospection
                            </h2>
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-gray-100 text-gray-700">
                              {lignes.length} {lignes.length !== 1 ? 'lignes' : 'ligne'}
                            </span>
                            <SelecteurVuesPrix
                              value={vues}
                              onChange={setVues}
                              disabled={!!newLine}
                              compteurs={compteursVues}
                              total={lignes.length}
                              loading={loadingBillets}
                            />
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            {selectionMode 
                              ? `${selectedLigneIds.length} ligne${selectedLigneIds.length !== 1 ? 's' : ''} sélectionnée${selectedLigneIds.length !== 1 ? 's' : ''}`
                              : 'Gérez vos lignes de prospection et créez des devis'
                            }
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-3 flex-wrap">
                            {selectionMode ? (
                              <>
                                <button
                                  onClick={handleCreateDevis}
                                  disabled={selectedLigneIds.length === 0}
                                  className={`flex items-center gap-2 px-5 py-2 text-sm font-bold rounded-lg transition-all active:scale-95 shadow-sm ${
                                    selectedLigneIds.length === 0
                                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                      : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-100'
                                  }`}
                                >
                                  <FiCheckSquare size={15} />
                                  Créer le devis
                                  {selectedLigneIds.length > 0 && (
                                    <span className="ml-2 inline-flex items-center justify-center w-5 h-5 bg-white/20 backdrop-blur-md rounded-full text-2xs font-bold">
                                      {selectedLigneIds.length}
                                    </span>
                                  )}
                                </button>
                                {/* Mode Sélection - On se concentre sur l'action finale */}
                                <button
                                  onClick={toggleSelectionMode}
                                  className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                                >
                                  <FiX size={15} className="text-red-600" />
                                  Annuler
                                </button>
                              </>
                            ) : (
                              <>
                                {/* Actions d'Ajout - Groupées par style */}
                                <div className="flex items-center gap-2 ml-auto">
                                  {/* Consultation des devis de l'en-tête */}
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/dossiers-communs/ticketing/pages/devis/${enteteId}`, { state: { targetTab: 'prospection' } })}
                                    className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 transition-all hover:bg-slate-50 hover:text-slate-900 active:scale-95"
                                  >
                                    <FiFileText size={15} />
                                    Voir les devis
                                  </button>
                                  <div className="w-px h-6 bg-slate-200 mx-1 hidden md:block" />
                                  {/* Actions de Sélection */}
                                  <button
                                    onClick={toggleSelectionMode}
                                    disabled={lignes.length === 0 || !!newLine || loadingLignes}
                                    className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all active:scale-95 ${
                                      lignes.length === 0 || !!newLine || loadingLignes
                                        ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                        : 'text-emerald-700 bg-emerald-50/50 border border-emerald-300 hover:bg-emerald-100 hover:text-emerald-800'
                                    }`}
                                  >
                                    <FiCheckSquare size={15} />
                                    Sélectionner
                                  </button>
                                  <div className="w-px h-6 bg-slate-200 mx-1 hidden md:block" />
                                  <button
                                    onClick={handleAddNewLine}
                                    disabled={!!newLine || loadingLignes || selectionMode || isModalOpen}
                                    className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all active:scale-95 border ${
                                      !!newLine || loadingLignes || selectionMode || isModalOpen
                                        ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-sm'
                                    }`}
                                  >
                                    <FiPlus size={15} />
                                    Ligne
                                  </button>
                                  <button
                                    onClick={() => setIsPackageModalOpen(true)}
                                    disabled={!!newLine || loadingLignes || selectionMode || !enteteId}
                                    title="Créer d'un coup les billets et les articles d'un package (ex. EVASAN)"
                                    className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all active:scale-95 border ${
                                      !!newLine || loadingLignes || selectionMode || !enteteId
                                        ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed'
                                        : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300 shadow-sm'
                                    }`}
                                  >
                                    <PackageOpen size={15} aria-hidden="true" />
                                    Appliquer un package
                                  </button>
                                  <button
                                    onClick={() => setIsRetourModalOpen(true)}
                                    disabled={!!newLine || loadingLignes || selectionMode || lignes.length === 0}
                                    title="Créer le retour d'une ligne : trajet inversé, prix compris dans l'aller"
                                    className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all active:scale-95 border ${
                                      !!newLine || loadingLignes || selectionMode || lignes.length === 0
                                        ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed'
                                        : 'bg-white border-sky-200 text-sky-700 hover:bg-sky-50 hover:border-sky-300 shadow-sm'
                                    }`}
                                  >
                                    <Repeat size={15} aria-hidden="true" />
                                    Billet retour
                                  </button>
                                  <button
                                    onClick={() => setIsModalOpen(true)}
                                    disabled={!!newLine || loadingLignes || selectionMode}
                                    className={`flex items-center gap-2 px-5 py-2 text-sm font-bold rounded-lg transition-all active:scale-95 shadow-lg ${
                                      !!newLine || loadingLignes || selectionMode
                                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                        : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-100'
                                    }`}
                                  >
                                    <FiPlus size={15} />
                                    Ligne détaillée
                                  </button>
                                </div>
                                {/* Actions rapides pour la nouvelle ligne — visibles sans scroll horizontal */}
                                {newLine && (
                                  <div className="flex items-center gap-2">
                                    <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/60 px-3 py-2 text-sm font-medium text-sky-800"
                                      title="Créer aussi le retour (trajet inversé) ; le prix de la ligne couvre l'aller-retour">
                                      <input type="checkbox" checked={!!newLine.avecRetour} disabled={newLine.isSaving}
                                        onChange={(e) => updateNewLineField('avecRetour', e.target.checked)}
                                        className="h-4 w-4 rounded border-sky-300 text-sky-600" />
                                      <Repeat size={14} aria-hidden="true" /> Avec retour
                                    </label>
                                    <button
                                      onClick={handleSaveNewLine}
                                      disabled={newLine.isSaving}
                                      className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium shadow-sm"
                                    >
                                      {newLine.isSaving ? (
                                        <>
                                          <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-white"></div>
                                          Enregistrement...
                                        </>
                                      ) : (
                                        <>
                                          <FiSave size={15} />
                                          Enregistrer la ligne
                                        </>
                                      )}
                                    </button>
                                    <button
                                      onClick={handleCancelNewLine}
                                      disabled={newLine.isSaving}
                                      className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg hover:bg-red-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                                    >
                                      <FiX size={15} />
                                      Annuler
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mode indicator bar */}
                  {selectionMode && (
                    <div className="bg-green-50 border-b border-green-200 px-6 py-2">
                      <div className="flex items-center gap-2 text-sm">
                        <div className="flex items-center justify-center w-5 h-5 bg-green-600 rounded-full">
                          <FiCheckSquare className="text-white" size={12} />
                        </div>
                        <span className="font-medium text-green-900">
                          Mode sélection activé
                        </span>
                        <span className="text-green-700">
                          • Sélectionnez les lignes à inclure dans le devis
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Barre de contrôle des groupes : vues rapides + masquer / afficher */}
                  <BarreGroupes
                    groupes={[
                      { key: 'infosVol', label: 'Infos vol', icon: Plane },
                      { key: 'tarifsCieDevise', label: 'Cie devise', icon: Building2 },
                      { key: 'tarifsCieAriary', label: 'Cie ariary', icon: Building2 },
                      { key: 'tarifsClientDevise', label: 'Client devise', icon: User },
                      { key: 'tarifsClientAriary', label: 'Client ariary', icon: User },
                      { key: 'commissions', label: 'Commissions', icon: Coins },
                    ].filter(({ key }) => key === 'infosVol' || afficher.PROSPECTION)}
                    masques={collapsedGroups}
                    onChange={(m) => setCollapsedGroups(m as typeof collapsedGroups)}
                    vues={[
                      { id: 'essentiel', label: 'Essentiel', masques: ['tarifsCieDevise', 'tarifsCieAriary', 'tarifsClientDevise'], title: 'Infos vol, prix client en ariary, commissions' },
                      { id: 'compagnie', label: 'Compagnie', masques: ['tarifsClientDevise', 'tarifsClientAriary'], title: 'Prix compagnie uniquement' },
                      { id: 'client', label: 'Client', masques: ['tarifsCieDevise', 'tarifsCieAriary'], title: 'Prix client uniquement' },
                      { id: 'tout', label: 'Tout', masques: [], title: 'Tous les groupes' },
                    ]}
                    disabled={!!newLine}
                  >
                    {/* Bouton pénalités — s'applique à tous les groupes */}
                    <span className="mx-1 h-4 w-px bg-slate-300" />
                    <button
                      onClick={() => setShowPenalite(p => !p)}
                      disabled={!!newLine}
                      className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border font-medium transition-all ${
                        newLine
                          ? 'opacity-40 cursor-not-allowed'
                          : showPenalite
                            ? 'bg-orange-100 text-orange-700 border-orange-300'
                            : 'bg-white text-slate-400 border-slate-200 line-through'
                      }`}
                    >
                      <Ban size={13} aria-hidden="true" className="inline shrink-0" /> Pénalités
                    </button>
                  </BarreGroupes>

                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200">
                        <thead className="bg-slate-50">
                          {/* Ligne 1 : en-têtes de groupes */}
                          <tr className="border-b-2 border-slate-300">
                            {selectionMode && <th rowSpan={2} className="px-4 py-2 w-12 bg-slate-100" />}

                            {/* Colonnes fixes */}
                            <th rowSpan={2} className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase bg-slate-100 min-w-[120px]">N° Dos Ref</th>
                            <th rowSpan={2} className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase bg-slate-100 min-w-[100px]">Statut</th>
                            <th rowSpan={2} className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase bg-slate-100 min-w-[80px]">Nb pax</th>

                            {/* Groupe : Infos Vol */}
                            {!collapsedGroups.infosVol && (
                            <th
                              title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                              colSpan={13}
                              className="px-4 py-2 text-center text-xs font-bold text-white uppercase bg-slate-700 border-x border-slate-500 cursor-pointer hover:bg-slate-600 transition-colors select-none"
                              onClick={() => toggleGroup('infosVol')}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <Plane size={13} aria-hidden="true" className="inline shrink-0" /> Infos Vol
                                <span className="text-slate-300 text-xs">✕</span>
                              </div>
                            </th>
                            )}

                            {afficher.PROSPECTION && (<>
                            {/* Groupe : Devise + Taux */}
                            <th colSpan={2} className="px-4 py-2 text-center text-xs font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500">
                              <ArrowLeftRight size={13} aria-hidden="true" className="inline shrink-0" /> Devise
                            </th>

                            {/* Groupe : Tarifs Cie Devise */}
                            {!collapsedGroups.tarifsCieDevise && (
                            <th
                              title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                              colSpan={(showPenalite ? 9 : 7)}
                              className="px-4 py-2 text-center text-xs font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                              onClick={() => toggleGroup('tarifsCieDevise')}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <Building2 size={13} aria-hidden="true" className="inline shrink-0" /> Tarifs Cie Devise
                                <span className="text-emerald-300 text-xs">✕</span>
                              </div>
                            </th>
                            )}

                            {/* Groupe : Tarifs Cie Ariary */}
                            {!collapsedGroups.tarifsCieAriary && (
                            <th
                              title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                              colSpan={(showPenalite ? 6 : 4)}
                              className="px-4 py-2 text-center text-xs font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                              onClick={() => toggleGroup('tarifsCieAriary')}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <Building2 size={13} aria-hidden="true" className="inline shrink-0" /> Tarifs Cie Ariary
                                <span className="text-emerald-300 text-xs">✕</span>
                              </div>
                            </th>
                            )}

                            {/* Groupe : Tarifs Client Devise */}
                            {!collapsedGroups.tarifsClientDevise && (
                            <th
                              title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                              colSpan={(showPenalite ? 3 : 2)}
                              className="px-4 py-2 text-center text-xs font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                              onClick={() => toggleGroup('tarifsClientDevise')}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <User size={13} aria-hidden="true" className="inline shrink-0" /> Tarifs Client Devise
                                <span className="text-emerald-300 text-xs">✕</span>
                              </div>
                            </th>
                            )}

                            {/* Groupe : Tarifs Client Ariary */}
                            {!collapsedGroups.tarifsClientAriary && (
                            <th
                              title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                              colSpan={(showPenalite ? 3 : 2)}
                              className="px-4 py-2 text-center text-xs font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                              onClick={() => toggleGroup('tarifsClientAriary')}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <User size={13} aria-hidden="true" className="inline shrink-0" /> Tarifs Client Ariary
                                <span className="text-emerald-300 text-xs">✕</span>
                              </div>
                            </th>
                            )}

                            {/* Groupe : Commissions */}
                            {!collapsedGroups.commissions && (
                            <th
                              title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                              colSpan={2}
                              className="px-4 py-2 text-center text-xs font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                              onClick={() => toggleGroup('commissions')}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <Coins size={13} aria-hidden="true" className="inline shrink-0" /> Commissions
                                <span className="text-emerald-300 text-xs">✕</span>
                              </div>
                            </th>
                            )}

                            </>)}

                            {/* Groupes Résa / Émission */}
                            {afficher.RESA && (
                              <EnTeteGroupeBillet vue="RESA" showPenalite={showPenalite} collapsed={false} />
                            )}
                            {afficher.EMISSION && (
                              <EnTeteGroupeBillet vue="EMISSION" showPenalite={showPenalite} collapsed={false} />
                            )}

                            {/* Services + Actions */}
                            {/* <th rowSpan={2} className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase bg-slate-100 min-w-[140px]">
                              Mode Paiement
                            </th> */}
                            <th rowSpan={2} className="px-4 py-3 text-left text-xs font-semibold text-slate-600 uppercase bg-slate-100 min-w-[600px]">Services</th>
                            <th rowSpan={2} className="px-4 py-3 text-center text-xs font-semibold text-slate-600 uppercase bg-slate-100 min-w-[100px]">Actions</th>
                          </tr>

                          {/* Ligne 2 : sous-en-têtes */}
                          <tr>
                            {/* Infos Vol */}
                            {!collapsedGroups.infosVol && (
                              <>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[120px]">N° Vol</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[150px]">Date Départ Pays</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[150px]">Date Arrivée Pays</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[100px]">Classe</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[120px]">Type pax</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[120px]">Avion</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[140px]">Départ</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[140px]">Destination</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[180px]">Itinéraire</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[100px]">Durée vol</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[110px]">Durée escale</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[130px]">Aéroport Départ</th>
                                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10 min-w-[130px]">Aéroport Arrivée</th>
                              </>
                            )}

                            {afficher.PROSPECTION && (<>
                            {/* Devise + Taux */}
                            <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-emerald-50 min-w-[80px]">Devise</th>
                            <th className="px-4 py-2 text-right text-xs font-semibold text-slate-500 bg-emerald-50 min-w-[120px]">Taux</th>

                            {/* Tarifs Cie Devise */}
                            {!collapsedGroups.tarifsCieDevise && (
                              <>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">PU Billet</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">PU Service</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[110px]">Taux Taxe</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">Mt Taxe Devise</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">Mt Taxe Ariary</th>
                                {showPenalite && <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">PU Pénalité</th>}
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Billet</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Service</th>
                                {showPenalite && <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Pénalité</th>}
                              </>
                            )}

                            {/* Tarifs Cie Ariary */}
                            {!collapsedGroups.tarifsCieAriary && (
                              <>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">PU Billet Ar</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">PU Service Ar</th>
                                {showPenalite && <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[130px]">PU Pénalité Ar</th>}
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Billet Ar</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Service Ar</th>
                                {showPenalite && <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Pénalité Ar</th>}
                              </>
                            )}

                            {/* Tarifs Client Devise */}
                            {!collapsedGroups.tarifsClientDevise && (
                              <>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Billet</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Service</th>
                                {showPenalite && <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Pénalité</th>}
                              </>
                            )}

                            {/* Tarifs Client Ariary */}
                            {!collapsedGroups.tarifsClientAriary && (
                              <>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Billet Ar</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Service Ar</th>
                                {showPenalite && <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[140px]">Mt Pénalité Ar</th>}
                              </>
                            )}

                            {/* Commissions */}
                            {!collapsedGroups.commissions && (
                              <>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[150px]">Devise</th>
                                <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50 min-w-[150px]">Ariary</th>
                              </>
                            )}
                            </>)}

                            {afficher.RESA && <SousEnTetesBillet vue="RESA" collapsed={false} showPenalite={showPenalite} />}
                            {afficher.EMISSION && <SousEnTetesBillet vue="EMISSION" collapsed={false} showPenalite={showPenalite} />}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {loadingLignes ? (
                            <tr>
                              <td colSpan={99} className="px-6 py-10">
                                <div className="space-y-2.5">
                                  <Skeleton className="h-4 w-full" />
                                  <Skeleton className="h-4 w-full" />
                                  <Skeleton className="h-4 w-full" />
                                </div>
                              </td>
                            </tr>
                          ) : Array.isArray(lignes) && lignes.length > 0 ? (
                            lignesAffichees.map((item) => (item.kind === 'ligne' ? renderLigne(item.ligne) : (
                              <Fragment key={item.groupe.id}>
                                <EnTeteGroupePackage
                                  groupe={item.groupe}
                                  lignes={item.lignes}
                                  articles={lignesArticle.filter((a) => a.packageGroupeId === item.groupe.id)}
                                  selectionMode={selectionMode}
                                  selectionne={item.lignes.every((l) => selectedLigneIds.includes(l.id))}
                                  onToggleSelection={() => item.lignes[0] && toggleLigneSelection(item.lignes[0].id)}
                                  onRetirer={() => setGroupeARetirer(item.groupe)}
                                />
                                {item.lignes.map((l) => renderLigne(l))}
                                {lignesArticle
                                  .filter((a) => a.packageGroupeId === item.groupe.id)
                                  .sort((a, b) => a.ordre - b.ordre)
                                  .map((a) => (
                                    <LigneArticleRow key={a.id} article={a} avecTotal={item.groupe.avecTotal}
                                      annule={item.groupe.statut === 'ANNULE'} selectionMode={selectionMode} />
                                  ))}
                              </Fragment>
                            )))
                          ) : (
                            <tr>
                              <td colSpan={99} className="px-6 py-10 text-center text-slate-500">
                                Aucune ligne trouvée
                              </td>
                            </tr>
                          )}

                          {/* Portal suggestion — en dehors du tableau */}
                          {suggestionPortal}

                          {newLine && (
                            <NewLineRow
                              newLine={newLine}
                              commissionPct={entete?.commissionAppliquer || 0}
                              credit={credit}
                              cascade={cascade}
                              servicesDisponibles={servicesDisponibles}
                              updateNewLineField={updateNewLineField}
                              updateServiceValue={updateServiceValue}
                              handleSaveNewLine={handleSaveNewLine}
                              handleCancelNewLine={handleCancelNewLine}
                              onSearchTrigger={handleSearchTrigger}  // ← nouveau
                            />
                          )}

                          {/* Retour de la nouvelle ligne : juste sous l'aller en cours de saisie.
                              Contenu « sticky » à gauche pour rester visible quand le tableau défile horizontalement. */}
                          {newLine?.avecRetour && (
                            <tr className="bg-sky-50/40">
                              <td colSpan={99} className="border-t border-dashed border-sky-300 p-0">
                                <div className="sticky left-0 w-full max-w-[calc(100vw-5rem)] px-6 py-4">
                                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-900">
                                    <Repeat size={13} aria-hidden="true" /> Retour de cette ligne
                                  </h3>
                                  <ChampsRetour value={newLine.saisieRetour} disabled={newLine.isSaving}
                                    onChange={(v) => updateNewLineField('saisieRetour', v)}
                                    finAller={newLine.dateHeureArrive || newLine.dateHeureDepart || null}
                                    trajet={{
                                      villeDepart: cascade.selectedItineraire?.villeArrivee.ville,
                                      villeArrivee: cascade.villeDepartOptions.find((x) => x.id === cascade.villeDepartId)?.ville,
                                      aeroportDepart: newLine.aeroportArrivee,
                                      aeroportArrivee: newLine.aeroportDepart,
                                    }} />
                                </div>
                              </td>
                            </tr>
                          )}

                          
                        </tbody>
                      </table>
                    </div>
                </section>
              )}
              {/* ── Onglet Suivi ── */}
              {activeTabSousSection === 'suivi' && (
                <SuiviTabSection
                  prestationId={prestationId}
                  moduleName="ticketing"
                />
              )}
            </div>
          </div>
        </div>
        <BilletRetourModal
          ouvert={isRetourModalOpen}
          onFermer={() => setIsRetourModalOpen(false)}
          lignes={lignes}
          onCreer={handleCreerRetour}
        />
        <AddProspectionLigneModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          servicesDisponibles={servicesDisponibles}
          onSave={handleSaveFromModal}
          commissionAppliquer={entete?.commissionAppliquer || 0}
          credit={credit}
        />
        {enteteId && (
          <AppliquerPackageModal
            isOpen={isPackageModalOpen}
            onClose={() => setIsPackageModalOpen(false)}
            prospectionEnteteId={enteteId}
            servicesDisponibles={servicesDisponibles}
            commissionPct={Number(entete?.commissionAppliquer) || 0}
          />
        )}
        <ConfirmDialog
          isOpen={!!groupeARetirer}
          title="Retirer le package"
          message={groupeARetirer
            ? `Retirer « ${groupeARetirer.libelle} » ? Ses lignes passent « supprimées » et ses articles « annulés » (ils restent visibles pour l'historique). Possible seulement tant que le package n'est ni dans un devis en cours ni vendu.`
            : ''}
          confirmLabel="Retirer"
          isLoading={retraitEnCours}
          onConfirm={handleRetirerPackage}
          onClose={() => !retraitEnCours && setGroupeARetirer(null)}
        />
        <ProspectionModals
          terme="compagnie"
          selectedEntete={selectedEntete}
          modalCommission={modalCommission}
          setModalCommission={setModalCommission}
          isSaving={isSaving}
          onCloseEdit={closeModal}
          onSaveEdit={handleSaveModal}
          showCreateModal={showCreateModal}
          newEntete={newEntete}
          setNewEntete={setNewEntete}
          isCreating={isCreating}
          fournisseurs={fournisseurs}
          fournisseursLoading={fournisseursLoading}
          onCloseCreate={closeCreateModal}
          onConfirmCreate={handleCreateEntete}
        />
      </TabContainer>
    </div>
  );
}

