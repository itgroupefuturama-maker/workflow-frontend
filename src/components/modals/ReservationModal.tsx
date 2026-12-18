import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  FiX,
  FiTrash2,
  FiCheck,
  FiChevronDown,
  FiAlertTriangle,
  FiUserPlus,
  FiPaperclip,
  FiExternalLink,
  FiUser,
  FiCheckCircle,
} from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { fetchClientBeneficiaireInfos } from '../../app/portail_client/clientBeneficiaireInfosSlice';
import {
  selectServicesByType,
  type ServicePreference,
} from '../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import { fetchClientFactureById, fetchPreferencesBeneficiaire } from '../../app/back_office/clientFacturesSlice';
import PreferencesInlinePanel from './Hotel/PreferencesInlinePanel';
import { toast } from '../Toast/toast';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { urlFichier } from '../../service/env';
import { ChampPreuve } from '../ui/Preuve';
import ChampPasseports from '../ui/ChampPasseports';
import type { PiecePasseport } from '../../app/front_office/prospectionsLignesSlice';
import type { PackageGroupeResume } from '../../app/front_office/packageTypes';
import PassagersPackagePicker from './PassagersPackagePicker';
import NouvelleIdentiteModal, { type IdentiteCreee } from './NouvelleIdentiteModal';
import NouveauBeneficiaireModal, { type BeneficiaireCree } from './NouveauBeneficiaireModal';
import { relancerSyncOdoo } from '../../app/front_office/parametre_ticketing/beneficiairesPackageApi';
import ChampsServicesLigne, { serviceChoisi, type ValeurService } from '../ChampsServicesLigne';
import ChampsConditionsTarifaires from '../../pages/front_office/dossiers-communs/module.ticketing/prospection/ChampsConditionsTarifaires';
import {
  conditionsTarifairesDeLigne, validerConditionsTarifaires, versPayloadConditionsTarifaires, type ConditionsTarifaires,
} from '../../pages/front_office/dossiers-communs/module.ticketing/prospection/conditionsTarifaires';
import { modifierConditionsTarifairesLigne, modifierServicesLigne } from '../../app/front_office/prospectionLigneApi';
import ChampsVolReservation, {
  changementsVol, erreurVol, saisieVolDeLigne, type SaisieVolResa,
} from '../../pages/front_office/dossiers-communs/module.ticketing/prospection/ChampsVolReservation';
import { estClientTemporaire } from '../../app/front_office/clientTemporaire';
import { CATEGORIE_LABEL } from '../clientPanel/ficheUtils';
import ChoisirClientFactureModal from './ChoisirClientFactureModal';
import { ecartsFiche, identiteCorrespondante, nomFiche, pieceAFiche } from '../../app/front_office/fichePasseport';
import axiosInstance from '../../service/Axios';
import { ApercuCreditLigne } from '../clientPanel/credit/IndicateursCredit';
import { aLaisserPasser, projeterCredit, type CreditEtat } from '../clientPanel/credit/credit';
import ChampsRappel from '../rappel/ChampsRappel';
import { momentAvantEcheance, rappelValide, versDatetimeLocal, type SaisieRappel } from '../rappel/rappel';
import { useTauxParDefaut } from '../../app/front_office/tauxChange/useTauxParDefaut';
import { calculerPrixLigne } from '../../pages/front_office/dossiers-communs/module.ticketing/prospection/calculPrixLigne';

interface ReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => void;
  ligne: any;
  /** Retour de la ligne (aller-retour) : ses services et conditions se modifient ici aussi */
  ligneRetour?: any;
  // Requête en cours : boutons d'envoi bloqués (évite le double envoi)
  loading?: boolean;
  /** Ligne de package : groupe (taux et devise figés), repli si la ligne ne l'inclut pas */
  packageGroupe?: PackageGroupeResume | null;
  /**
   * Limite de crédit, ligne par ligne : crédit Odoo du client, lignes précédentes de la réservation pas encore
   * vendues, prix client de la ligne avant saisie. La ligne ne peut pas être confirmée si la limite est dépassée.
   */
  credit?: {
    etat: CreditEtat;
    precedentes: number;
    montantInitial: number;
    /** Vente déjà dans l'encours Odoo (modification après validation) : seule une hausse de prix compte */
    dejaDansEncours: boolean;
  };
}

type PuKey =
  | 'puResaBilletCompagnieDevise'
  | 'puResaServiceCompagnieDevise'
  | 'puResaPenaliteCompagnieDevise';

// ─── Helpers d'affichage ─────────────────────────────────────
const formatMontant = (val: number) =>
  Number(val).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmt = (val?: number | null, suffix = '') =>
  val != null ? `${formatMontant(val)}${suffix}` : '—';

// Le back renvoie un chemin relatif (ex. "uploads/…") ; on garde une URL déjà absolue telle quelle.
const fichierUrl = (chemin: string) =>
  urlFichier(chemin);

const formatDate = (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

// ── Styles : même design que les pages (ClientFactureForm.tsx, ProfilForm.tsx) ──
const inputCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 ' +
  'outline-none focus:ring-2 focus:ring-slate-200 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 read-only:bg-slate-50';
const carteCls = 'rounded-lg border border-slate-200 bg-white shadow-sm';
const titreCarteCls = 'text-sm font-semibold text-slate-900';
const btnPrimaireCls =
  'flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40';
const btnSecondaireCls =
  'h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50';
const thCls = 'bg-slate-50 px-3 py-2.5 text-2xs font-semibold text-slate-500 whitespace-nowrap';
// Titre de sous-bloc coloré (comme « Commission par type de vol » de la fiche client)
const SousTitre: React.FC<{ couleur: string; point: string; children: React.ReactNode }> = ({ couleur, point, children }) => (
  <p className="mb-2 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide" style={{ color: couleur }}>
    <span className={`h-1.5 w-1.5 rounded-full ${point}`} /> {children}
  </p>
);

const TYPE_CLIENT_STYLES: Record<string, string> = {
  SIMPLE: 'bg-slate-100 text-slate-600 ring-slate-200',
  BRONZE: 'bg-orange-50 text-orange-700 ring-orange-200',
  SILVER: 'bg-sky-50 text-sky-700 ring-sky-200',
  GOLD: 'bg-amber-50 text-amber-700 ring-amber-200',
  VIP: 'bg-violet-50 text-violet-700 ring-violet-200',
};

const TypeClientBadge: React.FC<{ type: string }> = ({ type }) => (
  <span
    className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-2xs font-semibold ring-1 ring-inset ${
      TYPE_CLIENT_STYLES[type] ?? TYPE_CLIENT_STYLES.SIMPLE
    }`}
  >
    {type}
  </span>
);

const Label: React.FC<{ children: React.ReactNode; required?: boolean; hint?: string }> = ({
  children,
  required,
  hint,
}) => (
  <label className="mb-1 block text-xs text-slate-500">
    {children}
    {required && <span className="ml-0.5 text-red-500">*</span>}
    {hint && <span className="ml-1 font-normal text-slate-400">({hint})</span>}
  </label>
);

const Section: React.FC<{
  title: string;
  description?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, description, aside, children }) => (
  <section className={carteCls}>
    <header className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-3.5">
      <div className="min-w-0">
        <h3 className={titreCarteCls}>{title}</h3>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      {aside}
    </header>
    <div className="px-5 py-4">{children}</div>
  </section>
);

const Detail: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="mt-0.5 truncate font-medium text-slate-900">{children}</dd>
  </div>
);

// ─── Composant ───────────────────────────────────────────────
const ReservationModal: React.FC<ReservationModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  ligne,
  loading = false,
  packageGroupe,
  credit,
  ligneRetour = null,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const [prefBeneficiaire, setPrefBeneficiaire] = useState<any>(null);

  const beneficiairesClient = useSelector(
    (state: RootState) => state.clientFactures.current?.beneficiaires || []
  );
  // Dossier « Client à définir » : pas de bénéficiaires liés ; recherche parmi tous les bénéficiaires.
  // Le serveur accepte ces passagers et les lie au vrai client quand il est choisi (CLIENT_FACTURE_TEMPORAIRE §4).
  const clientTemporaire = useSelector((state: RootState) =>
    estClientTemporaire(state.dossierCommun.currentClientFactureId?.clientfacture));
  const [rechercheBenef, setRechercheBenef] = useState('');
  const [resultatsBenef, setResultatsBenef] = useState<typeof beneficiairesClient>([]);
  const [rechercheEnCours, setRechercheEnCours] = useState(false);
  useEffect(() => {
    if (!clientTemporaire) return;
    const q = rechercheBenef.trim();
    if (q.length < 2) { setResultatsBenef([]); return; }
    let annule = false;
    setRechercheEnCours(true);
    const t = setTimeout(() => {
      axiosInstance.get('/client-beneficiaires', { params: { page: 1, limit: 20, search: q, statut: 'ACTIF' } })
        .then((res) => {
          if (annule) return;
          const corps = res.data?.data;
          const liste: any[] = Array.isArray(corps) ? corps : corps?.data ?? [];
          setResultatsBenef(liste.map((b) => ({ clientBeneficiaireId: b.id, clientBeneficiaire: b })) as typeof beneficiairesClient);
        })
        .catch(() => { if (!annule) setResultatsBenef([]); })
        .finally(() => { if (!annule) setRechercheEnCours(false); });
    }, 300);
    return () => { annule = true; clearTimeout(t); };
  }, [rechercheBenef, clientTemporaire]);
  const beneficiaires = clientTemporaire ? resultatsBenef : beneficiairesClient;
  const { list: infosList, loadingList: infosLoading } = useSelector(
    (state: RootState) => state.clientBeneficiaireInfos
  );
  const servicesStore = useSelector(selectServicesByType('TICKET'));

  const prospection = ligne?.prospectionLigne;
  // Ligne de package (FRONTEND_PROMPT_PACKAGE_BILLET_LOT4.md §1) : prix, taux, devise et nombre figés,
  // le backend ignore ceux envoyés. Passagers choisis parmi les personnes du client facturé.
  const estPackage = !!prospection?.packageGroupeId;
  const groupe: PackageGroupeResume | null = estPackage ? (prospection?.packageGroupe ?? packageGroupe ?? null) : null;
  const clientFactureIdDossier = useSelector(
    (state: RootState) => state.clientFactures.current?.id ?? state.dossierCommun.currentClientFactureId?.clientfacture?.id
  );
  const [formulairePersonneOuvert, setFormulairePersonneOuvert] = useState(false);
  // Nouvelle identité d'un bénéficiaire existant (le bénéficiaire lui-même ne se crée pas ici)
  const [identiteOuverte, setIdentiteOuverte] = useState(false);
  // Nouveau bénéficiaire créé chez nous (depuis une fiche du devis ou à la main)
  const [nouveauBenef, setNouveauBenef] = useState<{ fiche: PiecePasseport | null } | null>(null);
  // Client facturé du dossier dans l'en-tête ; « Client à définir » : bouton pour le choisir sans quitter la fenêtre
  const dossierActif = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);
  const [choixClientOuvert, setChoixClientOuvert] = useState(false);
  const defaultDevise = groupe?.devise || prospection?.devise || 'EUR';
  // Confirmation : taux du devis (vente au client) ; le paramètre « Devises et taux » ne sert qu'en secours
  const tauxParDefaut = useTauxParDefaut();
  const defaultTaux = Number(groupe?.tauxEchange) || prospection?.tauxEchange || tauxParDefaut.propose(defaultDevise);

  // Ligne déjà réservée (FAIT) : on modifie sa réservation, la modal part des valeurs enregistrées.
  // Après un envoi à Odoo, le back remet alors le billet en CREER (à soumettre de nouveau).
  // La modal est remontée à chaque ouverture (key dans Billet.tsx) : initialisation directe.
  const estModification = ligne?.statut === 'FAIT';

  // ── Modification : services et conditions tarifaires de l'aller et du retour (PATCH de la ligne de prospection,
  //    possible jusqu'à l'émission). Enregistrés avec la modification, avant elle. ──
  const servicesDeLigne = (pl: any): ValeurService[] =>
    (pl?.serviceProspectionLigne ?? []).map((x: any) => ({ serviceSpecifiqueId: x.serviceSpecifiqueId, valeur: x.valeur }));
  const cleServices = (v: ValeurService[]) => v.filter((x) => serviceChoisi(x.valeur)).map((x) => `${x.serviceSpecifiqueId}=${x.valeur}`).sort().join('|');
  const cleConditions = (c: ConditionsTarifaires) => JSON.stringify(versPayloadConditionsTarifaires(c));
  const plAller = ligne?.prospectionLigne;
  const plRetour = ligneRetour?.prospectionLigne;
  const [ongletVol, setOngletVol] = useState<'aller' | 'retour'>('aller');
  // Vol (dates, vol, aéroports, classe…) : modifiable tant que la vente n'est pas chez Odoo
  const ETAPES_VOL_MODIFIABLE = ['A_CONFIRMER', 'PRETE', 'ENVOYEE_CLIENT', 'ACCEPTEE_CLIENT', 'CONFIRMATION_A_MODIFIER'];
  const volModifiable = estModification && (!ligne?.etape || ETAPES_VOL_MODIFIABLE.includes(ligne.etape))
    && (!ligneRetour?.etape || ETAPES_VOL_MODIFIABLE.includes(ligneRetour.etape));
  const volInitial = useMemo(() => ({ aller: saisieVolDeLigne(plAller), retour: saisieVolDeLigne(plRetour) }), [plAller, plRetour]);
  const [saisieVol, setSaisieVol] = useState<{ aller: SaisieVolResa; retour: SaisieVolResa }>(() => ({
    aller: saisieVolDeLigne(plAller), retour: saisieVolDeLigne(plRetour),
  }));
  const volChanges = {
    aller: volModifiable ? changementsVol(saisieVol.aller, volInitial.aller) : {},
    retour: volModifiable && plRetour ? changementsVol(saisieVol.retour, volInitial.retour, true) : {},
  };
  const [servicesVol, setServicesVol] = useState<{ aller: ValeurService[]; retour: ValeurService[] }>(() => ({
    aller: servicesDeLigne(plAller), retour: servicesDeLigne(plRetour),
  }));
  const [conditionsVol, setConditionsVol] = useState<{ aller: ConditionsTarifaires; retour: ConditionsTarifaires }>(() => ({
    aller: conditionsTarifairesDeLigne(plAller ?? {}), retour: conditionsTarifairesDeLigne(plRetour ?? {}),
  }));
  const volChange = (cote: 'aller' | 'retour') => {
    const pl = cote === 'aller' ? plAller : plRetour;
    if (!pl) return { services: false, conditions: false };
    return {
      services: cleServices(servicesVol[cote]) !== cleServices(servicesDeLigne(pl)),
      conditions: cleConditions(conditionsVol[cote]) !== cleConditions(conditionsTarifairesDeLigne(pl)),
    };
  };
  /** Enregistre services / conditions modifiés (aller puis retour) ; false = erreur affichée */
  const enregistrerServicesConditions = async (): Promise<boolean> => {
    for (const cote of ['aller', 'retour'] as const) {
      const pl = cote === 'aller' ? plAller : plRetour;
      if (!pl?.id) continue;
      const ch = volChange(cote);
      try {
        if (ch.services) await modifierServicesLigne(pl.id, servicesVol[cote].filter((x) => x.valeur !== ''));
        if (ch.conditions) await modifierConditionsTarifairesLigne(pl.id, versPayloadConditionsTarifaires(conditionsVol[cote]));
      } catch (err) {
        toast.error(`${cote === 'aller' ? 'Aller' : 'Retour'} : ${(err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? (err as Error)?.message ?? 'services / conditions non enregistrés'}`, 'Services et conditions');
        return false;
      }
    }
    return true;
  };

  // ─── États ───────────────────────────────────────────────
  const [formData, setFormData] = useState(() => ({
    // N° de réservation saisi au devis (ligne de prospection) repris à la 1re confirmation
    reservation: estModification ? ligne?.reservation || '' : ligne?.prospectionLigne?.numeroReservation || '',
    devise: (!groupe && estModification && ligne?.devise) || defaultDevise,
    resaTauxEchange: (!groupe && estModification && Number(ligne?.resaTauxEchange)) || defaultTaux,
    puResaBilletCompagnieDevise: estModification ? Number(ligne?.puResaBilletCompagnieDevise) || 0 : 0,
    puResaServiceCompagnieDevise: estModification ? Number(ligne?.puResaServiceCompagnieDevise) || 0 : 0,
    puResaPenaliteCompagnieDevise: estModification ? Number(ligne?.puResaPenaliteCompagnieDevise) || 0 : 0,
    puResaMontantBilletCompagnieDevise: 0,
    puResaMontantServiceCompagnieDevise: 0,
    puResaMontantPenaliteCompagnieDevise: 0,
    // Date limite d'émission fixée par la compagnie (facultative, 2026-12-12) ; valeur datetime-local
    dateEcheanceReservation: ligne?.dateEcheanceReservation ? versDatetimeLocal(new Date(ligne.dateEcheanceReservation)) : '',
  }));
  // Rappel facultatif, créé après une confirmation réussie (« Rappels et Tâches »)
  const [rappelActif, setRappelActif] = useState(false);
  const [rappel, setRappel] = useState<SaisieRappel>({ objet: '', moment: '', type: 'NORMAL' });

  const [selectedPassagers, setSelectedPassagers] = useState<
    Array<{
      beneficiaireId: string; // clientBeneficiaireId
      infoId: string; // clientbeneficiaireInfoId
      nomComplet: string;
      servicePreferenceIds: string[];
      /** Flux 10/12 §3 : vérification facultative du passeport, par passager */
      passeportVerifie?: boolean;
      passeportPieceId?: string | null;
      /** Identité choisie (comparée à la fiche du devis) */
      identite?: { referenceDoc?: string | null; nom?: string | null; prenom?: string | null; dateValiditeDoc?: string | null; dateNaissance?: string | null };
      /** Bénéficiaire créé chez nous : état de son envoi vers Odoo */
      syncOdoo?: 'EN_ATTENTE' | 'OK' | 'ECHEC' | null;
      syncOdooMessage?: string | null;
    }>
  >(() =>
    estModification
      ? (ligne?.billet || []).map((b: any) => {
          const info = b.clientbeneficiaireInfo;
          return {
            beneficiaireId: info?.clientbeneficiaireId ?? b.clientBeneficiaireId,
            infoId: info?.id ?? b.clientbeneficiaireInfoId,
            nomComplet: `${info?.prenom || ''} ${info?.nom || ''}`.trim() || 'Passager inconnu',
            servicePreferenceIds: [],
            passeportVerifie: !!b.passeportVerifie,
            passeportPieceId: b.passeportPieceId ?? null,
            identite: info ?? undefined,
          };
        })
      : []
  );

  const [currentBeneficiaireId, setCurrentBeneficiaireId] = useState('');
  // Ligne de package : repli sur la sélection classique (liste habituelle des bénéficiaires du client)
  const [selectionClassique, setSelectionClassique] = useState(false);
  const [currentInfoId, setCurrentInfoId] = useState('');
  const [showConfirmation, setShowConfirmation] = useState(false);
  // Capture du n° de réservation : facultative (la preuve d'acceptation du client n'est plus demandée, flux 10/12)
  const [preuveResa, setPreuveResa] = useState<File | null>(null);
  // Passeports (refonte §4.1) : facultatifs, rangés sur la ligne de prospection
  const [passeports, setPasseports] = useState<File[]>([]);
  const [passeportsExistants, setPasseportsExistants] = useState<PiecePasseport[]>(
    () => (ligne?.passeports ?? ligne?.prospectionLigne?.passeports ?? []) as PiecePasseport[]);
  const [prefParPassager, setPrefParPassager] = useState<Record<string, string[]>>({});
  // Fiches passager saisies au devis (2026-12-11_PASSAGERS_DEVIS_ET_PRIX_ACHAT_REPONSE §1) ; fiche en cours de
  // rattachement : le passager ajouté ensuite (identité existante ou créée) est lié à ce passeport
  const fichesDevis = passeportsExistants.filter(pieceAFiche);
  const [ficheActiveId, setFicheActiveId] = useState<string | null>(null);
  const ficheActive = fichesDevis.find((f) => f.id === ficheActiveId) ?? null;

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);

  // ─── Calculs dérivés ─────────────────────────────────────
  const nombrePassagers = prospection?.nombre || 0;
  const totalBillet = formData.puResaBilletCompagnieDevise * nombrePassagers;
  const totalService = formData.puResaServiceCompagnieDevise * nombrePassagers;
  const totalPenalite = formData.puResaPenaliteCompagnieDevise * nombrePassagers;

  // Limite de crédit (ligne par ligne) : prix client estimé = prix avant saisie + écart du prix compagnie en Ariary
  const prixRef = (b: unknown, sv: unknown, pe: unknown) => (Number(b) || 0) + (Number(sv) || 0) + (Number(pe) || 0);
  const cieRefAr = estModification
    ? prixRef(ligne?.puResaBilletCompagnieDevise, ligne?.puResaServiceCompagnieDevise, ligne?.puResaPenaliteCompagnieDevise)
      * nombrePassagers * (Number(ligne?.resaTauxEchange) || Number(prospection?.tauxEchange) || 0)
    : prixRef(prospection?.puBilletCompagnieDevise, prospection?.puServiceCompagnieDevise, prospection?.puPenaliteCompagnieDevise)
      * nombrePassagers * (Number(prospection?.tauxEchange) || 0);
  const cieSaisieAr = (totalBillet + totalService + totalPenalite) * (Number(formData.resaTauxEchange) || 0);
  const ecartAr = cieRefAr > 0 && cieSaisieAr > 0 ? cieSaisieAr - cieRefAr : 0;

  // Tarifs client recalculés à chaque saisie (même formule que le serveur, calculPrixLigne.ts) :
  // prix compagnie saisis × (1 + commission de la ligne) + taxe de la prospection. Package : prix figés, pas de calcul.
  const commissionPct = Number(ligne?.commissionAppliquer ?? prospection?.commissionAppliquer ?? prospection?.commissionPropose) || 0;
  const prixClient = estPackage ? null : calculerPrixLigne({
    nombre: nombrePassagers || 1,
    tauxEchange: Number(formData.resaTauxEchange) || 0,
    commissionPct,
    puBilletCieDevise: formData.puResaBilletCompagnieDevise,
    puServiceCieDevise: formData.puResaServiceCompagnieDevise,
    puPenaliteCieDevise: formData.puResaPenaliteCompagnieDevise,
    modeSaisieTaxe: 'POURCENTAGE',
    tauxTaxe: Number(prospection?.tauxTaxe) || 0,
  });
  const totalClientAr = prixClient
    ? prixClient.mtBilletClientAriary + prixClient.mtServiceClientAriary + prixClient.mtPenaliteClientAriary
    : 0;

  // Limite de crédit : prix client recalculé (vente déjà dans l'encours : seule la hausse compte)
  const montantCredit = !credit ? 0
    : prixClient && totalClientAr > 0
      ? Math.max(0, credit.dejaDansEncours ? totalClientAr - credit.montantInitial : totalClientAr)
      : Math.max(0, credit.dejaDansEncours ? ecartAr : credit.montantInitial + ecartAr);
  const creditBloque = !!credit?.etat.credit && !aLaisserPasser(credit.etat.credit)
    && projeterCredit({ ...credit.etat.credit, encours: credit.etat.credit.encours + credit.precedentes }, montantCredit).niveau === 'depasse';
  const totalCompagnie = totalBillet + totalService + totalPenalite;

  const isFormValid =
    formData.reservation.trim() !== '' &&
    selectedPassagers.length === nombrePassagers &&
    // Ligne de package : prix et taux figés par le package (peuvent valoir 0)
    (estPackage || (formData.puResaBilletCompagnieDevise > 0 && formData.resaTauxEchange > 0));

  // Prix du package (unitaires, devise du package) en lecture seule
  const prixPackage = (() => {
    const taux = Number(groupe?.tauxEchange) || 0;
    const achat = prospection?.prixAchat;
    const vente = prospection?.prixVente;
    const total = (v: number | null | undefined) => (v === null || v === undefined ? null : Number(v) * nombrePassagers);
    return { taux, achat, vente, totalAchat: total(achat), totalVente: total(vente), inclus: !!groupe?.avecTotal };
  })();
  const blocPrixPackage = (
    <dl className="divide-y divide-slate-100 rounded-md border border-violet-200">
      {[
        { label: 'Achat unitaire', unitaire: prixPackage.achat, total: prixPackage.totalAchat, inclus: false },
        { label: 'Vente unitaire', unitaire: prixPackage.vente, total: prixPackage.totalVente, inclus: prixPackage.inclus },
      ].map((row) => (
        <div key={row.label} className="px-3 py-2">
          <div className="flex items-center justify-between">
            <dt className="text-tableau text-slate-600">{row.label}</dt>
            <dd className="tabular-nums text-tableau text-slate-800">
              {row.inclus ? <span className="font-medium text-violet-700">Inclus</span>
                : row.unitaire === null || row.unitaire === undefined ? <span className="text-slate-400">Non renseigné</span>
                : `${formatMontant(row.unitaire)} ${formData.devise}`}
            </dd>
          </div>
          {!row.inclus && row.total !== null && (
            <p className="text-right text-2xs tabular-nums text-slate-400">
              Total ({nombrePassagers} pax) : {formatMontant(row.total)} {formData.devise} · {formatMontant(row.total * prixPackage.taux)} Ar
            </p>
          )}
        </div>
      ))}
      <div className="flex items-center justify-between bg-violet-50/60 px-3 py-2">
        <dt className="text-tableau text-slate-600">Taux figé</dt>
        <dd className="tabular-nums text-tableau font-semibold text-slate-900">{formatMontant(prixPackage.taux)} Ar / {formData.devise}</dd>
      </div>
    </dl>
  );

  // Type de passager de la ligne (Adulte, Enfant, Bébé, Jeune) : un document d'un autre type ne peut pas être ajouté.
  // Les rôles de package (Conjoint…) ne sont pas des types de document : pas de contrôle.
  const typeLigne = prospection?.typePassager && prospection.typePassager in CATEGORIE_LABEL ? prospection.typePassager : null;
  const libelleType = (type?: string | null) => (type ? CATEGORIE_LABEL[type] ?? type : '—');
  const typeIncompatible = (type?: string | null) => !!typeLigne && !!type && type in CATEGORIE_LABEL && type !== typeLigne;
  const messageTypeIncompatible = (nom: string, type?: string | null) =>
    `${nom} est « ${libelleType(type)} » : cette ligne est pour des passagers « ${libelleType(typeLigne)} ». `
    + `Choisissez une identité « ${libelleType(typeLigne)} » ou corrigez le type de passager de la ligne.`;

  const currentBeneficiaire = beneficiaires.find((b) => b.clientBeneficiaireId === currentBeneficiaireId);
  const selectedInfoDetails = infosList.find((info) => info.id === currentInfoId);
  const documentExpire =
    !!selectedInfoDetails && new Date(selectedInfoDetails.dateValiditeDoc) < new Date();

  const infosDuType = infosList.filter((info) => !typeIncompatible(info.clientType));
  // Un OCI n'est pas un document de voyage : le backend refuse la réservation (DOCUMENT_NON_VOYAGE).
  const infosFiltrees = infosDuType.filter((info) => info.typeDoc !== 'OCI');
  const nbOciMasques = infosDuType.length - infosFiltrees.length;
  // Documents d'un autre type de passager que la ligne : masqués, mais signalés (sinon « aucun document » trompe)
  const infosAutreType = infosList.filter((info) => info.typeDoc !== 'OCI' && typeIncompatible(info.clientType));
  const typesMasques = [...new Set(infosAutreType.map((i) => libelleType(i.clientType)))].join(', ');

  // Passager du devis : le document est déjà le passeport du devis. Identité du bénéficiaire qui lui correspond
  // (même n° de passeport, sinon même nom) ; absente → à créer depuis la fiche.
  const infosDuBeneficiaire = infosList.filter((i) => i.clientbeneficiaireId === currentBeneficiaireId && i.typeDoc !== 'OCI');
  const identiteFiche = ficheActive && currentBeneficiaireId && !infosLoading
    ? identiteCorrespondante(ficheActive, infosDuBeneficiaire) ?? null
    : null;

  // Services actifs sur cette ligne (valeur !== "false" et !== "")
  const servicesActifs = (prospection?.serviceProspectionLigne || []).filter(
    (s: any) => s.valeur && s.valeur !== 'false' && s.valeur !== ''
  );

  // En modification, un passager absent de prefParPassager garde les préférences de son billet.
  // Le billet les stocke en libellés ("Chien") alors que l'API attend des ids : on les retrouve
  // parmi les préférences des services actifs (calculé à l'affichage, les services pouvant arriver après).
  const prefsInitiales = (infoId: string): string[] => {
    if (!estModification) return [];
    const libelles: string[] =
      ligne?.billet?.find((b: any) => b.clientbeneficiaireInfoId === infoId)?.servicePreference || [];
    if (libelles.length === 0) return [];
    return servicesActifs
      .flatMap((sa: any) => servicesStore.find((s) => s.id === sa.serviceSpecifiqueId)?.servicePreference || [])
      .filter((pref: ServicePreference) => libelles.includes(pref.preference))
      .map((pref: ServicePreference) => pref.id);
  };
  const getPrefs = (infoId: string) => prefParPassager[infoId] ?? prefsInitiales(infoId);

  const lignesTarifs: Array<{
    key: PuKey;
    label: string;
    required?: boolean;
    editable: boolean;
    total: number;
    original?: number | null;
  }> = [
    {
      key: 'puResaBilletCompagnieDevise',
      label: 'Billet',
      required: true,
      editable: true,
      total: totalBillet,
      original: prospection?.puBilletCompagnieDevise,
    },
    {
      key: 'puResaServiceCompagnieDevise',
      label: 'Service',
      editable: true,
      total: totalService,
      original: prospection?.puServiceCompagnieDevise,
    },
    // Pas de pénalité à la réservation (valeur pas encore connue ici) : ligne masquée, le total la garde (0 en principe)
  ];

  const lignesClient = prixClient ? [
    { label: 'Billet', devise: prixClient.mtBilletClientDevise, ariary: prixClient.mtBilletClientAriary },
    { label: 'Service', devise: prixClient.mtServiceClientDevise, ariary: prixClient.mtServiceClientAriary },
  ] : [
    { label: 'Billet', devise: prospection?.montantBilletClientDevise, ariary: prospection?.montantBilletClientAriary },
    { label: 'Service', devise: prospection?.montantServiceClientDevise, ariary: prospection?.montantServiceClientAriary },
  ];
  const commissionClient = prixClient
    ? { devise: prixClient.commissionEnDevise, ariary: prixClient.commissionEnAriary }
    : { devise: prospection?.commissionEnDevise, ariary: prospection?.commissionEnAriary };

  // ─── Effets ──────────────────────────────────────────────
  useEffect(() => {
    if (currentBeneficiaireId) {
      dispatch(fetchClientBeneficiaireInfos(currentBeneficiaireId));
    }
  }, [currentBeneficiaireId, dispatch]);

  // Mise à jour automatique des montants totaux
  useEffect(() => {
    if (nombrePassagers > 0) {
      setFormData((prev) => ({
        ...prev,
        puResaMontantBilletCompagnieDevise: totalBillet,
        puResaMontantServiceCompagnieDevise: totalService,
        puResaMontantPenaliteCompagnieDevise: totalPenalite,
      }));
    }
  }, [nombrePassagers, totalBillet, totalService, totalPenalite]);

  // Initialisation des tarifs compagnie depuis prospectionLigne (nouvelle réservation seulement)
  useEffect(() => {
    if (isOpen && ligne?.prospectionLigne && !estModification) {
      setFormData((prev) => ({
        ...prev,
        puResaBilletCompagnieDevise: ligne.prospectionLigne.puBilletCompagnieDevise || 0,
        puResaServiceCompagnieDevise: ligne.prospectionLigne.puServiceCompagnieDevise || 0,
        puResaPenaliteCompagnieDevise: ligne.prospectionLigne.puPenaliteCompagnieDevise || 0,
      }));
    }
  }, [isOpen, ligne, estModification]);


  useEffect(() => {
    if (!dropdownOpen) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-dropdown="beneficiaire"]') && !triggerRef.current?.contains(target)) {
        setDropdownOpen(false);
      }
    };

    // Recalculer la position si scroll dans le modal
    const handleScroll = () => {
      if (triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        setDropdownPos({
          top: rect.bottom + window.scrollY + 4,
          left: rect.left + window.scrollX,
          width: rect.width,
        });
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('scroll', handleScroll, true);
    };
  }, [dropdownOpen]);

  // ─── Handlers ────────────────────────────────────────────
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: [
        'puResaBilletCompagnieDevise',
        'puResaServiceCompagnieDevise',
        'puResaPenaliteCompagnieDevise',
        'resaTauxEchange',
        'puResaMontantBilletCompagnieDevise',
        'puResaMontantServiceCompagnieDevise',
        'puResaMontantPenaliteCompagnieDevise',
      ].includes(name)
        ? Number(value) || 0
        : value,
    }));
  };

  // Première réservation : preuve d'acceptation obligatoire ; capture du n° de réservation facultative (refonte)

  const toggleDropdown = () => {
    if (!dropdownOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setDropdownPos({
        top: rect.bottom + window.scrollY + 4,
        left: rect.left + window.scrollX,
        width: rect.width,
      });
    }
    setDropdownOpen((v) => !v);
  };

  const choisirBeneficiaire = (b: any | null) => {
    setCurrentInfoId('');
    setDropdownOpen(false);
    if (!b) {
      setCurrentBeneficiaireId('');
      return;
    }
    setCurrentBeneficiaireId(b.clientBeneficiaireId);
    dispatch(fetchPreferencesBeneficiaire(b.clientBeneficiaireId));
    setPrefBeneficiaire(b);
  };

  const addPassager = (infoIdChoisi?: string) => {
    const infoId = infoIdChoisi ?? currentInfoId;
    if (!currentBeneficiaireId || !infoId) {
      toast.warning('Veuillez sélectionner un bénéficiaire ET son document');
      return;
    }
    if (selectedPassagers.length >= nombrePassagers) {
      toast.warning(`Nombre maximum de passagers atteint (${nombrePassagers})`);
      return;
    }
    if (selectedPassagers.some((p) => p.infoId === infoId)) {
      toast.warning('Ce passager est déjà dans la liste');
      return;
    }

    const beneficiaire = beneficiaires.find((b) => b.clientBeneficiaireId === currentBeneficiaireId);
    const info = infosList.find((i) => i.id === infoId);
    if (!beneficiaire || !info) return;

    const nomComplet = `${info.prenom || ''} ${info.nom || ''}`.trim() || beneficiaire.clientBeneficiaire.libelle;
    if (typeIncompatible(info.clientType)) {
      toast.error(messageTypeIncompatible(nomComplet, info.clientType), 'Type de passager');
      return;
    }
    // Passeport du devis : la fiche en cours, sinon une fiche libre qui correspond à l'identité
    const piecesPrises = new Set(selectedPassagers.map((p) => p.passeportPieceId).filter(Boolean));
    const piece = ficheActive
      ?? fichesDevis.find((f) => !piecesPrises.has(f.id) && identiteCorrespondante(f, [info]));

    setSelectedPassagers((prev) => [
      ...prev,
      {
        beneficiaireId: currentBeneficiaireId, infoId: infoId, nomComplet, servicePreferenceIds: [], identite: info,
        ...(piece ? { passeportPieceId: piece.id } : {}),
      },
    ]);
    setFicheActiveId(null);
    setPrefParPassager((prev) => ({ ...prev, [infoId]: [] }));
    setCurrentBeneficiaireId('');
    setCurrentInfoId('');
  };

  // Passager du devis : dès que son identité est trouvée chez le bénéficiaire choisi, il est ajouté (lié au passeport)
  useEffect(() => {
    if (!identiteFiche || !ficheActive) return;
    const deja = selectedPassagers.find((p) => p.infoId === identiteFiche.id);
    if (!deja) { addPassager(identiteFiche.id); return; }
    // Déjà dans la liste : on lui rattache seulement le passeport du devis
    majPasseportPassager(deja.infoId, { passeportPieceId: ficheActive.id });
    setFicheActiveId(null);
    setCurrentBeneficiaireId('');
    setCurrentInfoId('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identiteFiche?.id]);

  // Identité créée depuis la confirmation : ajoutée tout de suite comme passager, avec le passeport du devis
  const ajouterIdentiteCreee = (id: IdentiteCreee) => {
    setIdentiteOuverte(false);
    if (typeIncompatible(id.clientType)) {
      setFicheActiveId(null);
      toast.error(`Identité créée mais pas ajoutée. ${messageTypeIncompatible(id.nomComplet, id.clientType)}`, 'Type de passager');
      return;
    }
    if (selectedPassagers.length >= nombrePassagers) {
      setCurrentInfoId(id.infoId);
      toast.warning(`Nombre maximum de passagers atteint (${nombrePassagers}) : identité créée mais pas ajoutée`);
      return;
    }
    // Mise à jour fonctionnelle : la création pousse l'identité dans le store avant onCreee, ce qui déclenche
    // déjà l'ajout automatique du passager du devis (effet sur identiteFiche). Sans ce contrôle, il était ajouté deux fois.
    setSelectedPassagers((prev) => {
      if (prev.some((p) => p.infoId === id.infoId)) {
        return prev.map((p) => (p.infoId === id.infoId
          ? { ...p, ...(id.passeportPieceId ? { passeportPieceId: id.passeportPieceId } : {}), identite: p.identite ?? id.identite }
          : p));
      }
      if (prev.length >= nombrePassagers) return prev;
      return [...prev, {
        beneficiaireId: currentBeneficiaireId, infoId: id.infoId, nomComplet: id.nomComplet, servicePreferenceIds: [],
        ...(id.passeportPieceId ? { passeportPieceId: id.passeportPieceId } : {}),
        ...(id.identite ? { identite: id.identite } : {}),
      }];
    });
    setFicheActiveId(null);
    setPrefParPassager((prev) => ({ ...prev, [id.infoId]: [] }));
    setCurrentBeneficiaireId('');
    setCurrentInfoId('');
  };

  // Bénéficiaire créé (ou existant repris) depuis « Nouveau bénéficiaire » : ajouté tout de suite comme passager
  const ajouterBeneficiaireCree = (b: BeneficiaireCree, fiche: PiecePasseport | null) => {
    setNouveauBenef(null);
    // Liste des bénéficiaires du client rechargée : le nouveau y apparaît (sélecteur, fiche client)
    if (clientFactureIdDossier) dispatch(fetchClientFactureById(clientFactureIdDossier));
    if (typeIncompatible(b.clientType)) {
      toast.error(`Bénéficiaire enregistré mais pas ajouté. ${messageTypeIncompatible(b.nomComplet, b.clientType)}`, 'Type de passager');
      return;
    }
    if (selectedPassagers.some((p) => p.infoId === b.infoId)) { toast.warning('Ce passager est déjà dans la liste'); return; }
    if (selectedPassagers.length >= nombrePassagers) {
      toast.warning(`Nombre maximum de passagers atteint (${nombrePassagers}) : bénéficiaire enregistré mais pas ajouté`);
      return;
    }
    setSelectedPassagers((prev) => [...prev, {
      beneficiaireId: b.beneficiaireId, infoId: b.infoId, nomComplet: b.nomComplet, servicePreferenceIds: [],
      ...(fiche ? { passeportPieceId: fiche.id } : {}),
      ...(b.identite ? { identite: b.identite } : {}),
      ...(b.syncOdoo ? { syncOdoo: b.syncOdoo, syncOdooMessage: b.syncOdooMessage ?? null } : {}),
    }]);
    setPrefParPassager((prev) => ({ ...prev, [b.infoId]: [] }));
    setFicheActiveId(null);
    setCurrentBeneficiaireId('');
    setCurrentInfoId('');
  };

  const majPasseportPassager = (infoId: string, champs: { passeportVerifie?: boolean; passeportPieceId?: string | null }) =>
    setSelectedPassagers((prev) => prev.map((p) => (p.infoId === infoId ? { ...p, ...champs } : p)));

  const removePassager = (infoId: string) => {
    setSelectedPassagers((prev) => prev.filter((p) => p.infoId !== infoId));
    setPrefParPassager((prev) => {
      const next = { ...prev };
      delete next[infoId];
      return next;
    });
  };

  const togglePreference = (infoId: string, prefId: string) => {
    setPrefParPassager((prev) => {
      const current = prev[infoId] ?? getPrefs(infoId);
      return {
        ...prev,
        [infoId]: current.includes(prefId) ? current.filter((id) => id !== prefId) : [...current, prefId],
      };
    });
  };

  const handleShowConfirmation = () => {
    // Le serveur refuse la confirmation tant que le client est « à définir » (409 CLIENT_FACTURE_TEMPORAIRE)
    if (clientTemporaire) {
      toast.warning('Choisissez d’abord le vrai client facturé du dossier.', 'Client à définir');
      setChoixClientOuvert(true);
      return;
    }
    const doublon = selectedPassagers.find((p, i) =>
      p.passeportPieceId && selectedPassagers.findIndex((q) => q.passeportPieceId === p.passeportPieceId) !== i);
    if (doublon) {
      toast.warning(`Le même passeport est choisi pour plusieurs passagers (${doublon.nomComplet}).`);
      return;
    }
    if (creditBloque) {
      toast.error('Limite de crédit dépassée : la ligne ne peut pas être confirmée (voir le détail à droite).', 'Limite de crédit');
      return;
    }
    if (!isFormValid) {
      toast.warning('Veuillez compléter tous les champs obligatoires.');
      return;
    }
    const echeance = formData.dateEcheanceReservation;
    const p = ligne?.prospectionLigne;
    const vol = [formData.reservation.trim() && `PNR ${formData.reservation.trim()}`, p?.numeroVol, p?.itineraire].filter(Boolean).join(' · ');
    const demain = new Date();
    demain.setDate(demain.getDate() + 1);
    demain.setHours(9, 0, 0, 0);
    setRappel({
      objet: echeance ? `Émettre le billet avant l'échéance (${vol})` : `Suivi de la réservation (${vol})`,
      moment: echeance ? momentAvantEcheance(echeance) : versDatetimeLocal(demain),
      type: 'NORMAL',
    });
    setRappelActif(!!echeance);
    setShowConfirmation(true);
  };

  const handleConfirmAndSubmit = async () => {
    if (loading) return;
    if (estModification) {
      // Vol : contrôles avant tout enregistrement
      const eAller = Object.keys(volChanges.aller).length ? erreurVol(saisieVol.aller, 'Aller') : null;
      const eRetour = Object.keys(volChanges.retour).length ? erreurVol(saisieVol.retour, 'Retour') : null;
      if (eAller || eRetour) { toast.error((eAller ?? eRetour)!); return; }
      if (plRetour && (Object.keys(volChanges.aller).length || Object.keys(volChanges.retour).length)
        && saisieVol.retour.dateHeureDepart < saisieVol.aller.dateHeureArrive) {
        toast.error("Le retour ne peut pas partir avant l'arrivée de l'aller");
        return;
      }
      for (const cote of ['aller', 'retour'] as const) {
        if (!(cote === 'aller' ? plAller : plRetour)) continue;
        if (!validerConditionsTarifaires(conditionsVol[cote], (m) => toast.error(`${cote === 'aller' ? 'Aller' : 'Retour'} — ${m}`))) return;
      }
      if (!(await enregistrerServicesConditions())) return;
    }
    if (rappelActif && !rappelValide(rappel)) {
      toast.warning("Renseignez l'objet et la date du rappel, ou décochez « Programmer un rappel ».");
      return;
    }
    const payload = {
      passagers: selectedPassagers.map((p) => ({
        clientbeneficiaireInfoId: p.infoId,
        clientBeneficiaireId: p.beneficiaireId,
        servicePreferenceIds: getPrefs(p.infoId),
        // Absents = inchangés côté serveur ; envoyés seulement si l'agent les a renseignés
        ...(p.passeportVerifie !== undefined ? { passeportVerifie: p.passeportVerifie } : {}),
        ...(p.passeportPieceId !== undefined ? { passeportPieceId: p.passeportPieceId } : {}),
      })),
      nombre: nombrePassagers,
      reservation: formData.reservation,
      puResaBilletCompagnieDevise: formData.puResaBilletCompagnieDevise,
      puResaServiceCompagnieDevise: formData.puResaServiceCompagnieDevise,
      puResaPenaliteCompagnieDevise: formData.puResaPenaliteCompagnieDevise,
      // Ligne de package : taux et devise du package (le backend les ignore et garde ceux du package)
      devise: groupe?.devise || formData.devise,
      resaTauxEchange: Number(groupe?.tauxEchange) || formData.resaTauxEchange,
      // puResaMontant… : calculés par le backend (FRONTEND_PROMPT_CALCUL_PRIX_BACKEND.md)
      preuveResa,
      passeports,
      // ISO, ou '' pour effacer ; absent si jamais saisi
      ...(formData.dateEcheanceReservation || ligne?.dateEcheanceReservation
        ? { dateEcheanceReservation: formData.dateEcheanceReservation ? new Date(formData.dateEcheanceReservation).toISOString() : '' }
        : {}),
      // Vol modifié (seulement les champs changés) ; retour en JSON
      ...(Object.keys(volChanges.aller).length ? { vol: volChanges.aller } : {}),
      ...(Object.keys(volChanges.retour).length ? { volRetour: volChanges.retour } : {}),
      // Créé par l'appelant une fois la confirmation réussie
      rappel: rappelActif ? { saisie: rappel, prospectionLigneId: ligne?.prospectionLigne?.id ?? ligne?.prospectionLigneId } : null,
    };

    onSubmit(payload);
    setShowConfirmation(false);
  };

  // Formulaire « Nouvelle personne » ouvert : Échap ne ferme que lui
  useEscapeKey(isOpen && !formulairePersonneOuvert && !identiteOuverte && !choixClientOuvert && !nouveauBenef, onClose);

  if (!isOpen) return null;

  const placesRestantes = Math.max(0, nombrePassagers - selectedPassagers.length);
  const quotaAtteint = selectedPassagers.length === nombrePassagers && nombrePassagers > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="flex max-h-[95vh] w-full max-w-[1400px] items-stretch justify-center gap-3">
        {/* ═══ Modal principale ═══ */}
        <div className="flex w-full min-w-0 max-w-6xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white font-sans text-sm text-slate-900 shadow-xl">
          {/* En-tête */}
          <header className="relative flex shrink-0 items-center gap-3 overflow-hidden bg-linear-to-r from-marine-fonce via-marine to-marine-clair px-6 py-3.5">
            <span className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-ciel/25 blur-2xl" aria-hidden="true" />
            <span className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-linear-to-r from-ciel via-ciel/60 to-transparent" aria-hidden="true" />
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-ciel ring-1 ring-white/20">
              <FiCheckCircle size={16} aria-hidden="true" />
            </span>
            <div className="relative min-w-0 flex-1 leading-tight">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-white">
                  {estModification ? 'Modifier la ligne' : 'Confirmer la ligne'}
                </h2>
                {estModification && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-2xs font-medium text-ciel-clair ring-1 ring-inset ring-white/20">
                    Déjà confirmée
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-2xs text-ciel-clair/80">
                {prospection?.numeroVol && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-2xs font-medium text-white">
                    Vol {prospection.numeroVol}
                  </span>
                )}
                {prospection?.itineraire ? <span>{prospection.itineraire}</span> : <span>Passagers, n° de réservation et tarifs compagnie.</span>}
              </p>
            </div>
            {dossierActif?.clientfacture && (
              <div className={`relative hidden items-center gap-2 rounded-lg px-3 py-1.5 ring-1 sm:flex ${
                clientTemporaire ? 'bg-amber-400/15 ring-amber-300/40' : 'bg-white/10 ring-white/20'}`}>
                <span className="leading-tight">
                  <span className="block text-2xs font-semibold uppercase tracking-wider text-ciel-clair/70">Client facturé</span>
                  <span className={`block max-w-[220px] truncate text-sm font-semibold ${clientTemporaire ? 'text-amber-200' : 'text-white'}`}
                    title={dossierActif.clientfacture.libelle}>
                    {dossierActif.clientfacture.libelle}
                  </span>
                </span>
                {clientTemporaire ? (
                  <button type="button" onClick={() => setChoixClientOuvert(true)}
                    title="Choisir le vrai client facturé (obligatoire avant l'envoi à Odoo)"
                    className="rounded-md bg-amber-500 px-2 py-0.5 text-2xs font-semibold text-white hover:bg-amber-600">
                    Choisir
                  </button>
                ) : dossierActif.clientfacture.code && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-2xs font-semibold text-white">{dossierActif.clientfacture.code}</span>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="relative rounded-lg p-1.5 text-white/60 transition-all hover:bg-white/10 hover:text-white"
            >
              <FiX size={18} />
            </button>
          </header>

          {/* Body */}
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-6 py-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              {/* 1. Passagers */}
              <Section
                title="Passagers"
                description={`${nombrePassagers} passager${nombrePassagers > 1 ? 's' : ''} à renseigner`}
                aside={
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                      quotaAtteint
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {selectedPassagers.length} / {nombrePassagers}
                  </span>
                }
              >
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  {/* Passagers saisis au devis (fiche sur le passeport) : à lier chacun à une identité */}
                  {fichesDevis.length > 0 && (
                    <div className="xl:col-span-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3">
                      <p className="mb-2 flex items-center justify-between gap-2 text-2xs font-semibold uppercase tracking-wide text-indigo-800">
                        <span>Passagers du devis</span>
                        <span className="font-medium normal-case tracking-normal text-indigo-700/80">
                          {fichesDevis.filter((f) => selectedPassagers.some((p) => p.passeportPieceId === f.id)).length} / {fichesDevis.length} lié{fichesDevis.length > 1 ? 's' : ''}
                        </span>
                      </p>
                      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {fichesDevis.map((f) => {
                          const lie = selectedPassagers.find((p) => p.passeportPieceId === f.id);
                          const ecarts = lie?.identite ? ecartsFiche(f, lie.identite) : [];
                          const actif = ficheActiveId === f.id;
                          const details = [
                            f.numeroPasseport && `N° ${f.numeroPasseport}`, f.typePassager, f.sexe, f.nationalite,
                            f.dateNaissance && `né(e) le ${formatDate(f.dateNaissance)}`,
                            f.dateDelivrance && `délivré le ${formatDate(f.dateDelivrance)}`,
                            f.dateExpiration && `exp. ${formatDate(f.dateExpiration)}`,
                          ].filter(Boolean);
                          return (
                            <li key={f.id} className={`rounded-md border bg-white px-3 py-2 ${actif ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-slate-200'}`}>
                              <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-semibold text-slate-900">{nomFiche(f)}</p>
                                  <p className="text-2xs text-slate-500">{details.join(' · ') || '—'}</p>
                                </div>
                                <a href={fichierUrl(f.chemin)} target="_blank" rel="noopener noreferrer"
                                  className="shrink-0 text-2xs font-medium text-blue-700 hover:underline">Passeport</a>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                {lie ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-2xs font-medium text-emerald-700">
                                    <FiCheck size={11} aria-hidden="true" /> {lie.nomComplet}
                                  </span>
                                ) : actif ? (
                                  <>
                                    <span className="text-2xs font-medium text-indigo-700">Choisissez son bénéficiaire ci-dessous</span>
                                    <button type="button" onClick={() => setFicheActiveId(null)} className="text-2xs text-slate-500 hover:underline">Annuler</button>
                                  </>
                                ) : typeIncompatible(f.typePassager) ? (
                                  <span className="rounded bg-red-50 px-1.5 py-0.5 text-2xs font-medium text-red-700"
                                    title={messageTypeIncompatible(nomFiche(f), f.typePassager)}>
                                    Passeport « {libelleType(f.typePassager)} » : ligne « {libelleType(typeLigne)} »
                                  </span>
                                ) : (
                                  <>
                                  <button type="button" disabled={quotaAtteint}
                                    onClick={() => { setFicheActiveId(f.id); setCurrentInfoId(''); }}
                                    className="rounded-md bg-indigo-600 px-2 py-0.5 text-2xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
                                    Choisir le passager
                                  </button>
                                  <button type="button" disabled={quotaAtteint}
                                    onClick={() => setNouveauBenef({ fiche: f })}
                                    title="Le passager n'existe pas encore : le créer avec les informations de cette fiche"
                                    className="rounded-md border border-indigo-200 bg-white px-2 py-0.5 text-2xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40">
                                    Créer le bénéficiaire
                                  </button>
                                  </>
                                )}
                                {ecarts.length > 0 && (
                                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-2xs font-medium text-amber-800"
                                    title="La fiche du devis et l'identité choisie ne concordent pas">
                                    Différent : {ecarts.join(', ')}
                                  </span>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  {/* Ligne de package : rôle attendu bien visible (Patient, Accompagnant…) */}
                  {estPackage && (prospection?.role || prospection?.qualiteAttendue) && (
                    <div className="xl:col-span-2 flex items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white">
                        <FiUser size={18} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-2xs font-semibold uppercase tracking-wide text-violet-700">Passager attendu sur cette ligne</p>
                        <p className="text-xl font-semibold uppercase leading-tight text-violet-900">
                          {prospection?.role || prospection?.qualiteAttendue?.libelle}
                        </p>
                        {prospection?.role && prospection?.qualiteAttendue && (
                          <p className="text-xs text-violet-800/80">Qualité : {prospection.qualiteAttendue.libelle}</p>
                        )}
                      </div>
                      <p className="ml-auto hidden max-w-[220px] text-right text-xs text-violet-800/80 sm:block">
                        Choisissez la personne qui voyage en tant que <strong>{(prospection?.role || prospection?.qualiteAttendue?.libelle || '').toLowerCase()}</strong>.
                      </p>
                    </div>
                  )}
                  {/* Ligne de package : choix entre les personnes proposées (qualité d'abord) et la sélection classique */}
                  {estPackage && (
                    <div className="xl:col-span-2 inline-flex w-fit rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label="Mode de sélection des passagers">
                      {([[false, 'Personnes proposées'], [true, 'Tous les bénéficiaires du client']] as const).map(([v, l]) => (
                        <button key={l} type="button" role="radio" aria-checked={selectionClassique === v}
                          onClick={() => setSelectionClassique(v)}
                          className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${
                            selectionClassique === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                          {l}
                        </button>
                      ))}
                    </div>
                  )}
                  {/* Sélection : ligne de package → personnes du client facturé (qualité attendue d'abord) */}
                  {estPackage && !selectionClassique ? (
                    <PassagersPackagePicker
                      clientFactureId={clientFactureIdDossier}
                      role={prospection?.role}
                      qualiteAttendue={prospection?.qualiteAttendue}
                      dejaChoisis={selectedPassagers.map((p) => p.infoId)}
                      complet={selectedPassagers.length >= nombrePassagers}
                      onFormulaireOuvert={setFormulairePersonneOuvert}
                      onAjouter={(p) => {
                        if (selectedPassagers.length >= nombrePassagers) {
                          toast.warning(`Nombre maximum de passagers atteint (${nombrePassagers})`);
                          return;
                        }
                        if (selectedPassagers.some((x) => x.infoId === p.infoId)) {
                          toast.warning('Ce passager est déjà dans la liste');
                          return;
                        }
                        setSelectedPassagers((prev) => [...prev, { ...p, servicePreferenceIds: [] }]);
                        setPrefParPassager((prev) => ({ ...prev, [p.infoId]: [] }));
                      }}
                    />
                  ) : (
                  <div className="space-y-4">
                    {ficheActive && (
                      <p className="rounded-md bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
                        Passager du devis : <strong>{nomFiche(ficheActive)}</strong>
                        {ficheActive.numeroPasseport && <> · N° {ficheActive.numeroPasseport}</>}.
                        Choisissez seulement son bénéficiaire : le document est le passeport du devis.
                      </p>
                    )}
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Label required>Bénéficiaire</Label>
                        <button type="button" onClick={() => setNouveauBenef({ fiche: ficheActive })} disabled={quotaAtteint}
                          title="Créer un bénéficiaire qui n'existe pas encore (lié au client facturé du dossier)"
                          className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline">
                          <FiUserPlus size={13} /> Nouveau bénéficiaire
                        </button>
                      </div>
                      <button
                        ref={triggerRef}
                        type="button"
                        onClick={toggleDropdown}
                        className={`${inputCls} flex items-center justify-between gap-2 text-left`}
                      >
                        {currentBeneficiaire ? (
                          <span className="flex min-w-0 items-center gap-2">
                            <TypeClientBadge type={currentBeneficiaire.clientBeneficiaire.typeClient} />
                            <span className="truncate font-medium">{currentBeneficiaire.clientBeneficiaire.libelle}</span>
                            <span className="shrink-0 text-xs text-slate-400">
                              {currentBeneficiaire.clientBeneficiaire.code}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Sélectionner un bénéficiaire</span>
                        )}
                        <FiChevronDown
                          className={`shrink-0 text-slate-400 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {dropdownOpen &&
                        ReactDOM.createPortal(
                          <div
                            data-dropdown="beneficiaire"
                            style={{
                              position: 'absolute',
                              top: dropdownPos.top,
                              left: dropdownPos.left,
                              width: dropdownPos.width,
                              zIndex: 9999,
                            }}
                            className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg"
                          >
                            {clientTemporaire && (
                              <div className="border-b border-slate-100 p-2">
                                <input autoFocus value={rechercheBenef} onChange={(e) => setRechercheBenef(e.target.value)}
                                  placeholder="Rechercher un bénéficiaire (nom ou code)…"
                                  className="h-8 w-full rounded-md border border-slate-200 px-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-200" />
                                <p className="mt-1 text-2xs text-amber-700">Client à définir : recherche parmi tous les bénéficiaires.</p>
                              </div>
                            )}
                            <div className="max-h-60 overflow-y-auto py-1">
                              {beneficiaires.length === 0 && (
                                <p className="px-3 py-2 text-sm text-slate-400">
                                  {!clientTemporaire ? 'Aucun bénéficiaire sur ce dossier'
                                    : rechercheEnCours ? 'Recherche…'
                                    : rechercheBenef.trim().length < 2 ? 'Tapez au moins 2 lettres' : 'Aucun bénéficiaire trouvé'}
                                </p>
                              )}
                              {beneficiaires.map((b) => {
                                const isSelected = currentBeneficiaireId === b.clientBeneficiaireId;
                                return (
                                  <button
                                    key={b.clientBeneficiaireId}
                                    type="button"
                                    onClick={() => choisirBeneficiaire(b)}
                                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors hover:bg-slate-50 ${
                                      isSelected ? 'bg-slate-50' : ''
                                    }`}
                                  >
                                    <TypeClientBadge type={b.clientBeneficiaire.typeClient} />
                                    <span className="flex-1 truncate font-medium text-slate-900">
                                      {b.clientBeneficiaire.libelle}
                                    </span>
                                    <span className="shrink-0 text-xs text-slate-400">{b.clientBeneficiaire.code}</span>
                                    {isSelected && <FiCheck className="shrink-0 text-slate-900" size={14} />}
                                  </button>
                                );
                              })}
                            </div>
                            {currentBeneficiaireId && (
                              <button
                                type="button"
                                onClick={() => choisirBeneficiaire(null)}
                                className="w-full border-t border-slate-100 px-3 py-2 text-left text-xs text-slate-500 hover:bg-slate-50"
                              >
                                Effacer la sélection
                              </button>
                            )}
                          </div>,
                          document.body
                        )}
                    </div>

                    {/* Passager du devis : le document est le passeport du devis, on ne choisit que le bénéficiaire */}
                    {currentBeneficiaireId && ficheActive && (
                      infosLoading ? (
                        <p className="flex items-center gap-2 py-2 text-sm text-slate-500">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
                          Recherche de son identité…
                        </p>
                      ) : !identiteFiche && (
                        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                          <p>
                            Ce bénéficiaire n'a pas encore d'identité avec le passeport du devis
                            {ficheActive.numeroPasseport && <> (N° <strong>{ficheActive.numeroPasseport}</strong>)</>}.
                          </p>
                          <button type="button" onClick={() => setIdentiteOuverte(true)} disabled={quotaAtteint}
                            className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-40">
                            <FiUserPlus size={13} /> Créer son identité depuis le devis
                          </button>
                          <p className="mt-1 text-2xs text-amber-800/80">Formulaire prérempli avec la fiche et le passeport du devis.</p>
                        </div>
                      )
                    )}

                    {currentBeneficiaireId && !ficheActive && (
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Label required>Document du passager</Label>
                          <button type="button" onClick={() => setIdentiteOuverte(true)}
                            disabled={selectedPassagers.length >= nombrePassagers}
                            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline">
                            <FiUserPlus size={13} /> Nouvelle identité
                          </button>
                        </div>
                        {infosLoading ? (
                          <div className="flex items-center gap-2 py-2 text-sm text-slate-500">
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
                            Chargement des documents…
                          </div>
                        ) : infosFiltrees.length === 0 ? (
                          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                            {infosAutreType.length > 0
                              ? <>Aucun document « {libelleType(typeLigne)} » (type de passager de la ligne) pour ce bénéficiaire :
                                  {' '}{infosAutreType.length === 1 ? '1 document' : `${infosAutreType.length} documents`} « {typesMasques} » masqué{infosAutreType.length > 1 ? 's' : ''}.
                                  {' '}Ajoutez une identité « {libelleType(typeLigne)} » (Nouvelle identité) ou corrigez le type de passager de la ligne.</>
                              : nbOciMasques > 0
                              ? 'Ce bénéficiaire n’a qu’un document OCI, qui n’est pas valable pour voyager. Ajoutez son passeport.'
                              : 'Aucun document trouvé pour ce bénéficiaire.'}
                          </p>
                        ) : (
                          <select
                            value={currentInfoId}
                            onChange={(e) => setCurrentInfoId(e.target.value)}
                            className={inputCls}
                          >
                            <option value="">Sélectionner un document</option>
                            {infosFiltrees.map((info) => (
                              <option key={info.id} value={info.id}>
                                {info.prenom} {info.nom} – {info.typeDoc} {info.referenceDoc}
                                {info.clientType ? ` (${info.clientType})` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                        {!infosLoading && infosAutreType.length > 0 && infosFiltrees.length > 0 && (
                          <p className="mt-1 text-xs text-slate-500">
                            {infosAutreType.length === 1 ? '1 document' : `${infosAutreType.length} documents`} « {typesMasques} » masqué{infosAutreType.length > 1 ? 's' : ''} : la ligne est pour des passagers « {libelleType(typeLigne)} ».
                          </p>
                        )}
                        {!infosLoading && nbOciMasques > 0 && infosFiltrees.length > 0 && (
                          <p className="mt-1 text-xs text-slate-500">
                            {nbOciMasques === 1 ? '1 document OCI masqué' : `${nbOciMasques} documents OCI masqués`} : non valable pour voyager.
                          </p>
                        )}
                      </div>
                    )}

                    {!ficheActive && selectedInfoDetails && (
                      <div className="rounded-md border border-slate-200 bg-slate-50/60 p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {selectedInfoDetails.prenom} {selectedInfoDetails.nom}
                          </p>
                          {documentExpire && (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-2xs font-medium text-red-700 ring-1 ring-inset ring-red-200">
                              Document expiré
                            </span>
                          )}
                        </div>
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                          <Detail label="Type passager">{selectedInfoDetails.clientType ?? '—'}</Detail>
                          <Detail label="Nationalité">{selectedInfoDetails.nationalite || '—'}</Detail>
                          <Detail label={selectedInfoDetails.typeDoc || 'Document'}>
                            {selectedInfoDetails.referenceDoc}
                          </Detail>
                          <Detail label="Délivré le">{formatDate(selectedInfoDetails.dateDelivranceDoc)}</Detail>
                          <Detail label="Valide jusqu’au">
                            <span className={documentExpire ? 'font-medium text-red-600' : ''}>
                              {formatDate(selectedInfoDetails.dateValiditeDoc)}
                            </span>
                          </Detail>
                          {selectedInfoDetails.referenceCin && (
                            <Detail label="CIN">{selectedInfoDetails.referenceCin}</Detail>
                          )}
                          {selectedInfoDetails.tel && <Detail label="Téléphone">{selectedInfoDetails.tel}</Detail>}
                          {selectedInfoDetails.whatsapp && (
                            <Detail label="WhatsApp">{selectedInfoDetails.whatsapp}</Detail>
                          )}
                        </dl>
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
                          <span className="flex items-center gap-1.5 text-xs text-slate-500">
                            <FiPaperclip size={13} />
                            Pièce jointe
                          </span>
                          {selectedInfoDetails.document ? (
                            <a
                              href={fichierUrl(selectedInfoDetails.document)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                            >
                              <FiExternalLink size={13} />
                              Voir le fichier
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">Aucun fichier joint</span>
                          )}
                        </div>
                      </div>
                    )}

                    {!ficheActive && <button
                      type="button"
                      onClick={() => addPassager()}
                      disabled={!currentBeneficiaireId || !currentInfoId || selectedPassagers.length >= nombrePassagers}
                      className={`${btnPrimaireCls} w-full`}
                    >
                      <FiUserPlus size={15} />
                      Ajouter le passager
                    </button>}
                  </div>
                  )}

                  {/* Liste */}
                  <div>
                    <Label>Passagers ajoutés</Label>
                    <ul className="max-h-[400px] divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 bg-white">
                      {selectedPassagers.map((p, idx) => (
                        <li
                          key={p.infoId}
                          className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 truncate text-tableau font-medium text-slate-900">
                              {p.nomComplet}
                              {p.syncOdoo === 'OK' && (
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-2xs font-medium text-emerald-700" title={p.syncOdooMessage ?? 'Créé chez nous et envoyé à Odoo'}>
                                  Nouveau · Odoo{p.syncOdooMessage ? ' ⚠' : ''}
                                </span>
                              )}
                              {(p.syncOdoo === 'EN_ATTENTE' || p.syncOdoo === 'ECHEC') && (
                                <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs font-medium ${p.syncOdoo === 'ECHEC' ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}
                                  title={p.syncOdooMessage ?? 'Pas encore envoyé à Odoo'}>
                                  {p.syncOdoo === 'ECHEC' ? 'Odoo : échec' : 'Odoo : en attente'}
                                  <button type="button" className="font-semibold underline hover:no-underline"
                                    onClick={async () => {
                                      try {
                                        const r = await relancerSyncOdoo(p.beneficiaireId);
                                        setSelectedPassagers((prev) => prev.map((q) => (q.infoId === p.infoId ? { ...q, syncOdoo: r.syncOdoo, syncOdooMessage: r.syncOdooMessage } : q)));
                                        if (r.syncOdoo === 'OK') toast.success(`${p.nomComplet} envoyé à Odoo`);
                                        else toast.warning(r.syncOdooMessage ?? 'Odoo a refusé l\'envoi', 'Odoo');
                                      } catch (err) {
                                        toast.error(err instanceof Error ? err.message : 'Envoi impossible');
                                      }
                                    }}>
                                    Relancer
                                  </button>
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-2xs text-slate-400">Réf. {(p.infoId ?? "").slice(0, 8)}</p>
                            {/* Vérification du passeport (facultative, jamais bloquante) */}
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {(() => {
                                // Lié à un passager du devis : le passeport est déjà choisi, pas de liste
                                const fiche = fichesDevis.find((f) => f.id === p.passeportPieceId);
                                return fiche ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-2xs font-medium text-indigo-800">
                                    Passeport du devis : {nomFiche(fiche)}{fiche.numeroPasseport ? ` · ${fiche.numeroPasseport}` : ''}
                                  </span>
                                ) : null;
                              })()}
                              {passeportsExistants.length > 0 && !fichesDevis.some((f) => f.id === p.passeportPieceId) && (
                                <select
                                  value={p.passeportPieceId ?? ''}
                                  onChange={(e) => majPasseportPassager(p.infoId, { passeportPieceId: e.target.value || null })}
                                  aria-label={`Passeport de ${p.nomComplet}`}
                                  className="h-7 max-w-[180px] rounded-md border border-slate-200 bg-white px-1.5 text-2xs text-slate-700"
                                >
                                  <option value="">Passeport : aucun</option>
                                  {passeportsExistants.map((pc) => (
                                    <option key={pc.id} value={pc.id}
                                      disabled={selectedPassagers.some((q) => q.infoId !== p.infoId && q.passeportPieceId === pc.id)}>
                                      {pieceAFiche(pc) ? nomFiche(pc) : pc.nomOriginal}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {(() => {
                                const piece = passeportsExistants.find((pc) => pc.id === p.passeportPieceId);
                                return piece ? (
                                  <a href={urlFichier(piece.chemin)} target="_blank" rel="noreferrer"
                                    className="text-2xs font-medium text-blue-700 hover:underline">Ouvrir</a>
                                ) : null;
                              })()}
                              <label className="inline-flex cursor-pointer items-center gap-1 text-2xs text-slate-600">
                                <input type="checkbox" checked={!!p.passeportVerifie}
                                  onChange={(e) => majPasseportPassager(p.infoId, { passeportVerifie: e.target.checked })}
                                  className="h-3.5 w-3.5 accent-emerald-600" />
                                Passeport vérifié
                              </label>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removePassager(p.infoId)}
                            aria-label={`Retirer ${p.nomComplet}`}
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <FiTrash2 size={15} />
                          </button>
                        </li>
                      ))}
                      {Array.from({ length: placesRestantes }).map((_, i) => (
                        <li
                          key={`vide-${i}`}
                          className="flex items-center gap-3 px-3 py-2 text-tableau text-slate-400"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-xs">
                            {selectedPassagers.length + i + 1}
                          </span>
                          Passager à ajouter
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Section>

              {/* Modification : le vol (aller / retour) tant que la vente n'est pas chez Odoo */}
              {estModification && !groupe && plAller && (() => {
                const cote = ligneRetour && ongletVol === 'retour' ? 'retour' : 'aller';
                const nb = Object.keys(volChanges.aller).length + Object.keys(volChanges.retour).length;
                return (
                  <Section title="Vol"
                    description={volModifiable
                      ? "Dates, vol, aéroports, escale, classe et type de passager. Modifier le vol ramène la ligne à « Confirmée »."
                      : 'La vente est chez Odoo : le vol se change par la modification de l\'onglet Émission.'}
                    aside={
                      <div className="flex items-center gap-2">
                        {nb > 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-2xs font-semibold text-indigo-700">{nb} champ{nb > 1 ? 's' : ''} modifié{nb > 1 ? 's' : ''}</span>}
                        {ligneRetour && (
                          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
                            {(['aller', 'retour'] as const).map((c) => (
                              <button key={c} type="button" onClick={() => setOngletVol(c)}
                                className={`rounded-md px-3 py-1 font-medium ${cote === c ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                                {c === 'aller' ? `Aller ${ligne?.referenceLine ?? ''}` : `Retour ${ligneRetour?.referenceLine ?? ''}`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    }>
                    {volModifiable ? (
                      <ChampsVolReservation key={cote} ligne={(cote === 'retour' ? plRetour : plAller) ?? {}}
                        value={saisieVol[cote]} initiale={volInitial[cote]} disabled={loading}
                        retour={cote === 'retour'} changementAvionAller={saisieVol.aller.changementAvion === 'true'}
                        finAller={saisieVol.aller.dateHeureArrive}
                        onChange={(v) => setSaisieVol((prev) => ({ ...prev, [cote]: v }))} />
                    ) : (
                      <p className="text-sm text-slate-500">Vol en lecture seule à cette étape.</p>
                    )}
                  </Section>
                );
              })()}

              {/* Modification : services et conditions de l'aller et du retour, comme en prospection */}
              {estModification && !groupe && plAller && (() => {
                const cote = ligneRetour && ongletVol === 'retour' ? 'retour' : 'aller';
                const ch = volChange(cote);
                const nbChanges = (['aller', 'retour'] as const).reduce((n, c) => { const x = volChange(c); return n + (x.services ? 1 : 0) + (x.conditions ? 1 : 0); }, 0);
                return (
                  <Section title="Services & conditions tarifaires"
                    description="Modifiables tant que le billet n'est pas émis ; enregistrés avec la modification."
                    aside={
                      <div className="flex items-center gap-2">
                        {nbChanges > 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-2xs font-semibold text-indigo-700">Modifié</span>}
                        {ligneRetour && (
                          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
                            {(['aller', 'retour'] as const).map((c) => (
                              <button key={c} type="button" onClick={() => setOngletVol(c)}
                                className={`rounded-md px-3 py-1 font-medium ${cote === c ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                                {c === 'aller' ? `Aller ${ligne?.referenceLine ?? ''}` : `Retour ${ligneRetour?.referenceLine ?? ''}`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    }>
                    <div className="space-y-4">
                      <div>
                        <p className="mb-1.5 flex items-center gap-2 text-2xs font-medium uppercase tracking-wide text-slate-500">
                          Services {ch.services && <span className="normal-case tracking-normal text-indigo-600">· modifiés</span>}
                        </p>
                        <ChampsServicesLigne services={servicesStore} valeurs={servicesVol[cote]} disabled={loading}
                          onChange={(v) => setServicesVol((prev) => ({ ...prev, [cote]: v }))} />
                      </div>
                      <div>
                        <p className="mb-1.5 flex items-center gap-2 text-2xs font-medium uppercase tracking-wide text-slate-500">
                          Conditions tarifaires {ch.conditions && <span className="normal-case tracking-normal text-indigo-600">· modifiées</span>}
                        </p>
                        <ChampsConditionsTarifaires value={conditionsVol[cote]} disabled={loading}
                          onChange={(c) => setConditionsVol((prev) => ({ ...prev, [cote]: c }))} />
                      </div>
                      {cote === 'aller' && ligneRetour && (
                        <p className="text-2xs text-slate-500">Le retour suit l'aller là où il avait les mêmes valeurs ; ses valeurs propres sont gardées.</p>
                      )}
                    </div>
                  </Section>
                );
              })()}

              {/* 2. Réservation */}
              <Section title="Réservation">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <Label required>N° de réservation</Label>
                    <input
                      type="text"
                      name="reservation"
                      value={formData.reservation}
                      onChange={handleChange}
                      placeholder="RES-2026-002"
                      className={inputCls}
                    />
                    {ligne?.billetLigneRetourId && (
                      <p className="mt-1 text-2xs text-sky-700">Aller-retour : le retour est confirmé avec ce même n° de réservation.</p>
                    )}
                  </div>
                  <div>
                    <Label>Échéance de la réservation</Label>
                    <input
                      type="datetime-local"
                      value={formData.dateEcheanceReservation}
                      onChange={(e) => setFormData((prev) => ({ ...prev, dateEcheanceReservation: e.target.value }))}
                      className={inputCls}
                    />
                    <p className="mt-1 text-2xs text-slate-500">Date limite d'émission fixée par la compagnie (facultative).</p>
                  </div>
                  {groupe ? (
                    <div className="sm:col-span-2">
                      <Label>Devise et taux</Label>
                      <p className="flex h-10 items-center rounded-lg border border-violet-200 bg-violet-50/50 px-3 text-sm text-slate-800">
                        Taux figé du package : <span className="ml-1 font-semibold tabular-nums">{formatMontant(prixPackage.taux)} Ar</span>
                        <span className="ml-1 text-slate-500">/ {formData.devise}</span>
                      </p>
                    </div>
                  ) : (<>
                  <div>
                    <Label>Devise</Label>
                    <input type="text" value={formData.devise} readOnly className={`${inputCls} font-medium`} />
                  </div>
                  <div>
                    <Label required>Taux de change</Label>
                    <div className="relative">
                      <input
                        type="number"
                        name="resaTauxEchange"
                        value={formData.resaTauxEchange}
                        onChange={handleChange}
                        step="0.01"
                        placeholder="4500"
                        className={`${inputCls} pr-10 tabular-nums`}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                        Ar
                      </span>
                    </div>
                  </div>
                  </>)}
                </div>

                <div className="mt-5 grid gap-5 border-t border-slate-100 pt-5 md:grid-cols-2">
                  <div>
                    <Label hint="facultatif">
                      Capture du n° de réservation
                    </Label>
                    <p className="mb-2 text-xs text-slate-500">Écran de la plateforme de la compagnie</p>
                    <ChampPreuve
                      libelleErreur="La capture du n° de réservation"
                      placeholder="Choisir la capture"
                      file={preuveResa}
                      onChange={setPreuveResa}
                      existant={estModification ? ligne?.preuveResa : null}
                      onErreur={(m) => toast.error(m)}
                      enErreur={false}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Label hint="optionnel">Passeports</Label>
                    <p className="mb-2 text-xs text-slate-500">
                      PNG, JPG, WEBP ou PDF, 5 Mo. Les mêmes que dans l’onglet Devis.
                      {fichesDevis.length > 0 && ` Les passeports avec une fiche passager (${fichesDevis.length}) sont dans « Passagers du devis » ci-dessus.`}
                    </p>
                    {/* Sans les passeports déjà affichés avec leur fiche (« Passagers du devis ») : pas de doublon */}
                    <ChampPasseports prospectionLigneId={ligne?.prospectionLigne?.id ?? ligne?.prospectionLigneId}
                      existants={passeportsExistants.filter((pc) => !pieceAFiche(pc))} onExistantsChange={setPasseportsExistants}
                      fichiers={passeports} onChange={setPasseports} />
                  </div>
                </div>
              </Section>

              {/* 3. Tarifs : ligne de package → prix du package en lecture seule */}
              {groupe ? (
                <Section
                  title={`Prix du package (${formData.devise})`}
                  description={`${groupe.libelle} : saisis à l'application du package, non modifiables ici.`}
                >
                  {blocPrixPackage}
                </Section>
              ) : (
              <Section
                title={`Tarifs compagnie (${formData.devise})`}
                description="Pré-remplis depuis la prospection, modifiables si nécessaire."
              >
                <div className="overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="border-b border-slate-200">
                      <tr>
                        <th className={`${thCls} text-left`}>Élément</th>
                        <th className={`${thCls} text-left`}>Prix unitaire</th>
                        <th className={`${thCls} text-right`}>Prospection</th>
                        <th className={`${thCls} text-right`}>
                          Total ({nombrePassagers} pax)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lignesTarifs.map((row) => (
                        <tr key={row.key}>
                          <td className="px-3 py-2.5 text-tableau font-medium text-slate-700">
                            {row.label}
                            {row.required && <span className="ml-0.5 text-red-500">*</span>}
                          </td>
                          <td className="px-3 py-2">
                            <div className="relative w-40">
                              <input
                                type="number"
                                name={row.key}
                                value={formData[row.key]}
                                onChange={handleChange}
                                disabled={!row.editable}
                                step="0.01"
                                className={`${inputCls} pr-12 text-right tabular-nums`}
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                                {formData.devise}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right text-tableau tabular-nums text-slate-500">{fmt(row.original)}</td>
                          <td className="px-3 py-2.5 text-right text-tableau font-medium tabular-nums text-slate-900">
                            {formatMontant(row.total)} {formData.devise}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-slate-200 bg-slate-50">
                      <tr>
                        <td colSpan={3} className="px-3 py-2.5 text-tableau font-medium text-slate-700">
                          Total compagnie
                        </td>
                        <td className="px-3 py-2.5 text-right text-tableau font-semibold tabular-nums text-slate-900">
                          {formatMontant(totalCompagnie)} {formData.devise}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Section>
              )}

              {/* 5. Préférences de services */}
              {servicesActifs.length > 0 && selectedPassagers.length > 0 && (
                <Section
                  title="Préférences de services"
                  description="Choisissez, pour chaque passager, les préférences liées aux services de la ligne."
                >
                  <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                    {selectedPassagers.map((passager, idx) => {
                      const prefsPassager = getPrefs(passager.infoId);
                      return (
                        <div key={passager.infoId} className="p-4">
                          <div className="mb-3 flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-2xs font-semibold text-white">
                              {idx + 1}
                            </span>
                            <span className="text-sm font-medium text-slate-900">{passager.nomComplet}</span>
                            {prefsPassager.length > 0 && (
                              <span className="ml-auto text-xs text-slate-500">
                                {prefsPassager.length} préférence{prefsPassager.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {servicesActifs.map((serviceActif: any) => {
                              const serviceStore = servicesStore.find((s) => s.id === serviceActif.serviceSpecifiqueId);
                              const prefsDisponibles: ServicePreference[] = serviceStore?.servicePreference || [];
                              const nbChoisies = prefsDisponibles.filter((p) => prefsPassager.includes(p.id)).length;

                              return (
                                <div key={serviceActif.id} className="rounded-md border border-slate-200 p-3">
                                  <div className="mb-2 flex items-center justify-between gap-2">
                                    <span className="truncate text-xs font-semibold text-slate-700">
                                      {serviceStore?.libelle || serviceActif.serviceSpecifique?.libelle || '—'}
                                    </span>
                                    {prefsDisponibles.length > 0 && (
                                      <span className="shrink-0 text-2xs tabular-nums text-slate-400">
                                        {nbChoisies}/{prefsDisponibles.length}
                                      </span>
                                    )}
                                  </div>

                                  {prefsDisponibles.length === 0 ? (
                                    <p className="text-xs text-slate-400">Aucune préférence disponible</p>
                                  ) : (
                                    <div className="flex flex-wrap gap-1.5">
                                      {prefsDisponibles.map((pref) => {
                                        const isSelected = prefsPassager.includes(pref.id);
                                        return (
                                          <button
                                            key={pref.id}
                                            type="button"
                                            aria-pressed={isSelected}
                                            onClick={() => togglePreference(passager.infoId, pref.id)}
                                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                                              isSelected
                                                ? 'border-slate-900 bg-slate-900 text-white'
                                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                                            }`}
                                          >
                                            {isSelected && <FiCheck size={11} />}
                                            {pref.preference}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Section>
              )}
            </div>

            {/* ── Récapitulatif (colonne de droite) ── */}
            <aside className={`${carteCls} self-start lg:sticky lg:top-0`}>
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h3 className={titreCarteCls}>Récapitulatif</h3>
                <p className="text-xs text-slate-500">
                  {nombrePassagers} passager{nombrePassagers > 1 ? 's' : ''} · {formData.devise} à {formData.resaTauxEchange.toLocaleString('fr-FR')} Ar
                </p>
              </div>
              <div className="space-y-5 px-5 py-4">
                {credit && (
                  <ApercuCreditLigne etat={credit.etat} montant={montantCredit} precedentes={credit.precedentes} contexte="confirmation" />
                )}
                {groupe ? (
                  <div>
                    <SousTitre couleur="#7c3aed" point="bg-violet-600">Package {groupe.libelle}</SousTitre>
                    {blocPrixPackage}
                  </div>
                ) : (<>
                <div>
                  <SousTitre couleur="#4f46e5" point="bg-indigo-600">Tarifs compagnie</SousTitre>
                  <dl className="divide-y divide-slate-100 rounded-md border border-slate-200">
                    {lignesTarifs.map((row) => (
                      <div key={row.key} className="flex items-center justify-between px-3 py-2">
                        <dt className="text-tableau text-slate-600">{row.label}</dt>
                        <dd className="tabular-nums text-tableau text-slate-800">{formatMontant(row.total)} {formData.devise}</dd>
                      </div>
                    ))}
                    <div className="flex items-center justify-between bg-slate-50 px-3 py-2">
                      <dt className="text-tableau font-medium text-slate-700">Total</dt>
                      <dd className="tabular-nums text-tableau font-semibold text-slate-900">{formatMontant(totalCompagnie)} {formData.devise}</dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <SousTitre couleur="#d97706" point="bg-amber-600">Tarifs client</SousTitre>
                  <p className="mb-2 text-xs text-slate-500">
                    {prixClient
                      ? <>Calculés sur les prix compagnie saisis : commission {commissionPct.toLocaleString('fr-FR')} %{Number(prospection?.tauxTaxe) ? <>, taxe {Number(prospection.tauxTaxe).toLocaleString('fr-FR')} %</> : null}. Montants définitifs calculés à la confirmation.</>
                      : 'Prix figés par le package, en lecture seule.'}
                  </p>
                  <dl className="divide-y divide-slate-100 rounded-md border border-slate-200">
                    {lignesClient.map((row) => (
                      <div key={row.label} className="px-3 py-2">
                        <div className="flex items-center justify-between">
                          <dt className="text-tableau text-slate-600">{row.label}</dt>
                          <dd className="tabular-nums text-tableau text-slate-800">{fmt(row.devise)}</dd>
                        </div>
                        <p className="text-right text-2xs tabular-nums text-slate-400">{fmt(row.ariary, ' Ar')}</p>
                      </div>
                    ))}
                    <div className="bg-amber-50/60 px-3 py-2">
                      <div className="flex items-center justify-between">
                        <dt className="text-tableau font-medium text-slate-700">Commission</dt>
                        <dd className="tabular-nums text-tableau font-semibold text-slate-900">{fmt(commissionClient.devise)}</dd>
                      </div>
                      <p className="text-right text-2xs tabular-nums text-slate-500">{fmt(commissionClient.ariary, ' Ar')}</p>
                    </div>
                  </dl>
                </div>
                </>)}
              </div>
            </aside>
            </div>
          </div>

          {/* Pied */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-3.5">
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span>
                <span className="text-red-500">*</span> Champs obligatoires
              </span>
              {!groupe && <span className="hidden sm:inline">
                Total compagnie :{' '}
                <strong className="font-semibold tabular-nums text-slate-900">
                  {formatMontant(totalCompagnie)} {formData.devise}
                </strong>
              </span>}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className={btnSecondaireCls}>
                Annuler
              </button>
              <button
                type="button"
                onClick={handleShowConfirmation}
                disabled={!isFormValid || loading || creditBloque}
                title={creditBloque ? 'Limite de crédit dépassée' : undefined}
                className={btnPrimaireCls}
              >
                <FiCheck size={15} />
                {loading ? 'Envoi en cours…' : 'Vérifier et confirmer'}
              </button>
            </div>
          </footer>
        </div>

        {/* ═══ Panneau préférences du bénéficiaire, à droite de la modal ═══ */}
        {prefBeneficiaire && (
          <aside className="flex shrink-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
            <PreferencesInlinePanel beneficiaire={prefBeneficiaire} onClose={() => setPrefBeneficiaire(null)} />
          </aside>
        )}
      </div>

      {/* ═══ Confirmation ═══ */}
      {showConfirmation && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-sm shadow-xl">
            <header className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-semibold tracking-tight text-slate-900">Confirmer la réservation</h3>
              <p className="text-xs text-slate-500">Vérifiez les informations avant l’envoi.</p>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Detail label="N° de réservation">
                  <span className="font-semibold">{formData.reservation || '—'}</span>
                </Detail>
                <Detail label="Devise">{formData.devise}</Detail>
                <Detail label={groupe ? 'Taux figé du package' : 'Taux de change'}>{formData.resaTauxEchange.toLocaleString('fr-FR')} Ar</Detail>
                <Detail label="Passagers">{nombrePassagers}</Detail>
                {formData.dateEcheanceReservation && (
                  <Detail label="Échéance">
                    {new Date(formData.dateEcheanceReservation).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
                  </Detail>
                )}
              </dl>

              <div>
                <SousTitre couleur="#475569" point="bg-slate-500">Passagers</SousTitre>
                <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
                  {selectedPassagers.map((p, idx) => {
                    const nbPrefs = getPrefs(p.infoId).length;
                    return (
                      <li key={p.infoId} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <span className="w-5 text-right tabular-nums text-slate-400">{idx + 1}.</span>
                        <span className="flex-1 truncate font-medium text-slate-900">{p.nomComplet}</span>
                        {nbPrefs > 0 && (
                          <span className="text-xs text-slate-500">
                            {nbPrefs} préférence{nbPrefs > 1 ? 's' : ''}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>

              {groupe ? (
                <div>
                  <SousTitre couleur="#7c3aed" point="bg-violet-600">Prix du package (figés)</SousTitre>
                  {blocPrixPackage}
                </div>
              ) : (
              <div>
                <SousTitre couleur="#4f46e5" point="bg-indigo-600">Montants compagnie</SousTitre>
                <table className="w-full overflow-hidden rounded-md border border-slate-200 text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {lignesTarifs.map((row) => (
                      <tr key={row.key}>
                        <td className="px-3 py-2 text-slate-600">{row.label}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-900">
                          {formatMontant(row.total)} {formData.devise}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50">
                      <td className="px-3 py-2 font-medium text-slate-700">Total</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                        {formatMontant(totalCompagnie)} {formData.devise}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              )}

              {preuveResa && (
                <p className="text-sm text-slate-600">Capture n° résa : <span className="font-medium text-slate-900">{preuveResa.name}</span></p>
              )}

              <div className="rounded-md border border-slate-200 p-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
                  <input type="checkbox" checked={rappelActif} onChange={(e) => setRappelActif(e.target.checked)} className="h-4 w-4 accent-amber-600" />
                  Programmer un rappel
                  <span className="text-xs font-normal text-slate-500">· dans « Rappels et Tâches », pour cette ligne</span>
                </label>
                {rappelActif && (
                  <div className="mt-3">
                    <ChampsRappel valeur={rappel} onChange={setRappel}
                      aideMoment={formData.dateEcheanceReservation
                        ? `Échéance le ${new Date(formData.dateEcheanceReservation).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}`
                        : undefined} />
                    <p className="mt-2 text-2xs text-slate-500">Créé seulement si la réservation est bien confirmée.</p>
                  </div>
                )}
              </div>

              <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <FiAlertTriangle className="mt-0.5 shrink-0" size={16} />
                <p>Une fois confirmée, cette action est irréversible.</p>
              </div>
            </div>

            <footer className="flex justify-end gap-2 border-t border-slate-200 bg-white px-6 py-3.5">
              <button type="button" onClick={() => setShowConfirmation(false)} className={btnSecondaireCls}>
                Retour
              </button>
              <button type="button" onClick={handleConfirmAndSubmit} disabled={loading} className={btnPrimaireCls}>
                <FiCheck size={15} />
                {loading ? 'Envoi en cours…' : 'Confirmer et envoyer'}
              </button>
            </footer>
          </div>
        </div>
      )}

      {choixClientOuvert && dossierActif && (
        <ChoisirClientFactureModal
          dossier={dossierActif}
          raison="Le dossier n’a pas encore de client facturé. Une fois choisi, les passagers se prennent parmi ses bénéficiaires."
          onFermer={() => setChoixClientOuvert(false)}
          onChoisi={() => { setChoixClientOuvert(false); setCurrentBeneficiaireId(''); setCurrentInfoId(''); }}
        />
      )}

      {nouveauBenef && (
        <NouveauBeneficiaireModal
          fiche={nouveauBenef.fiche}
          clientFactureId={clientFactureIdDossier ?? null}
          typePassagerLigne={typeLigne}
          jourDuVol={prospection?.dateHeureDepart ?? null}
          onFermer={() => setNouveauBenef(null)}
          onPret={(b) => ajouterBeneficiaireCree(b, nouveauBenef.fiche)}
        />
      )}

      {identiteOuverte && currentBeneficiaire && (
        <NouvelleIdentiteModal
          beneficiaireId={currentBeneficiaireId}
          beneficiaireLibelle={currentBeneficiaire.clientBeneficiaire.libelle}
          passeportsDevis={passeportsExistants}
          pieceInitialeId={ficheActiveId}
          typePassagerLigne={typeLigne}
          onFermer={() => setIdentiteOuverte(false)}
          onCreee={ajouterIdentiteCreee}
        />
      )}
    </div>
  );
};

export default ReservationModal;