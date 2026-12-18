import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import axios from '../../service/Axios';
import { toast } from '../../components/Toast/toast';
import type { BilletLigne } from './billetSlice';
import { commeErreurApi, messageErreurApi, type ChampsPackageLigne, type LigneArticle, type PackageGroupeResume } from './packageTypes';
import type { AeroportResume } from './parametre_ticketing/aeroportApi';
export interface ServiceSpecifique {
  id: string;
  code: string;                    // ex: "SP-1", "SP-2"
  libelle: string;                 // ex: "Choix Siège", "Pet"
  type: 'SERVICE' | 'SPECIFIQUE';
  createdAt: string;
  updatedAt: string;
}

// Conditions tarifaires d'une ligne (2026-12-15_CONDITIONS_TARIFAIRES_LIGNE_REPONSE)
export type ConditionRemboursement = 'NON_REMBOURSABLE' | 'REMBOURSABLE_AVEC_PENALITE';
export type ConditionModification = 'MODIFIABLE' | 'MODIFIABLE_AVEC_PENALITE' | 'NON_MODIFIABLE';
export type FranchiseBagageType = 'PIECE' | 'KILO';
export interface ConditionsTarifairesPayload {
  conditionRemboursement?: ConditionRemboursement | null;
  conditionModification?: ConditionModification | null;
  franchiseBagageType?: FranchiseBagageType | null;
  /** Pièces (1 à 10) ou kilos (1 à 100), toujours avec franchiseBagageType */
  franchiseBagageValeur?: number | null;
  /** Poids par pièce en kg (1 à 50), seulement avec PIECE : « 2 PC de 20 kg » — 2026-12-17_FRANCHISE_BAGAGE_PIECES_ET_POIDS */
  franchiseBagagePoids?: number | null;
  billetPerduNoShow?: boolean | null;
}

// Escale avec changement d'avion (2026-12-16_ESCALE_CHANGEMENT_AVION_REPONSE) : 2e tronçon (escale → arrivée)
export interface ChangementAvionPayload {
  /** Seulement avec une escale ; un retour suit celui de son aller */
  changementAvion?: boolean | null;
  /** Appareil du 2e tronçon (≤ 60) ; `avion` reste celui du 1er */
  avionCorrespondance?: string | null;
  /** N° de vol du 2e tronçon s'il change (≤ 20) */
  numeroVolCorrespondance?: string | null;
}

export type ModePaiement = 'COMPTANT' | 'CREDIT' | 'CHEQUE' | 'VIREMENT';

export interface ServiceProspectionLigne {
  id: string;
  prospectionLigneId: string;
  serviceSpecifiqueId: string;
  valeur: string;                  // "true", "false", "23Kg", "rien", etc.
  createdAt: string;
  updatedAt: string;

  // Relation incluse (très utile pour l'affichage)
  serviceSpecifique?: ServiceSpecifique;  // ← souvent présent dans la réponse
}

export type TypeVol = 'NATIONAL' | 'REGIONAL' | 'LONG_COURRIER';

export interface FournisseurResume { id: string; code: string; libelle: string }

/** Pièce (passeport) rangée sur la ligne de prospection (refonte §1.5) */
export interface PiecePasseport {
  id: string;
  type: string;
  chemin: string;
  nomOriginal: string;
  tailleOctets: number;
  createdAt: string;
  creePar?: { id: string; nom?: string | null; prenom?: string | null } | null;
  // Fiche passager saisie au devis (2026-12-11_PASSAGERS_DEVIS_ET_PRIX_ACHAT_REPONSE §1) : toute facultative
  nom?: string | null;
  prenom?: string | null;
  numeroPasseport?: string | null;
  dateNaissance?: string | null;
  dateExpiration?: string | null;
  nationalite?: string | null;
  typePassager?: string | null;
  /** 'M' | 'F' | 'X' (2026-12-14) */
  sexe?: string | null;
  dateDelivrance?: string | null;
  /** Type de document joint (2026-12-18_DOCUMENTS_CIN_ET_LAISSEZ_PASSER) ; absent = passeport */
  typeDocument?: 'PASSEPORT' | 'CIN' | 'LAISSE_PASSER' | string | null;
  /** Identité du passager actif qui désigne la pièce (calculé par le serveur) */
  clientbeneficiaireInfoId?: string | null;
  utilisee?: boolean;
}

/** Où en est la ligne dans le processus (refonte §1.2) */
export interface AvancementLigne {
  devis: { id: string; reference: string; statut: string; billetEnteteId: string | null }[];
  reservations: { billetEnteteId: string; numeroBillet: string; billetLigneId: string; etape: string }[];
  reservee: boolean;
  emise: boolean;
}

export interface ProspectionLigne extends ChampsPackageLigne, ConditionsTarifairesPayload, ChangementAvionPayload {
  id: string;
  numeroDosRef: string;                    // ex: "DOSTIC_45_1"
  numeroVol: string;
  // ─── Refonte (2026-12-09_REFONTE_PROCESSUS_TICKETING_REPONSE.md) : plus d'en-tête, tout est sur la ligne ───
  prestationId?: string;
  fournisseurId?: string;
  fournisseur?: FournisseurResume | null;
  typeVol?: TypeVol | string;
  credit?: string;
  /** % proposé (peut être null) */
  commissionPropose?: number | null;
  /** % appliqué : utilisé pour tous les prix de la ligne */
  commissionAppliquer?: number | null;
  /** La commission a été changée au moins une fois après la création */
  commissionModifiee?: boolean;
  /** Ligne dupliquée : id de la ligne d'origine */
  ligneOrigineId?: string | null;
  passeports?: PiecePasseport[];
  /** N° de réservation (PNR) de la compagnie saisi dès le devis, repris à la confirmation */
  numeroReservation?: string | null;
  avancement?: AvancementLigne;
  status: string;     
  origineLine: string | null;                     // ex: "CREER"
  avion: string | null;
  departId: string | null;
  destinationId: string | null;
  itineraire: string | null;
  classe: string;                          // ex: "ECONOMIE"
  typePassager: string;                    // ex: "ENFANT", "ADULTE"
  nombre: number;
  modePaiement: ModePaiement;
  dateHeureDepart: string;                 // ISO string
  dateHeureArrive: string | null;
  dureeVol: string | null;                 // ex: "11h30"
  dureeEscale: string | null;              // ex: "2h00"
  
  // Conditions (souvent null)
  conditionModif: string | null;
  conditionAnnul: string | null;

  // Prix unitaires compagnie (devise originale)
  puBilletCompagnieDevise: number;
  puServiceCompagnieDevise: number;
  puPenaliteCompagnieDevise: number;

  devise: string;                          // ex: "EUR"
  tauxEchange: number;                     // ex: 4800

  // Prix unitaires en Ariary (calculés)
  puBilletCompagnieAriary: number;
  puServiceCompagnieAriary: number;
  puPenaliteCompagnieAriary: number;

  // Montants totaux compagnie
  montantBilletCompagnieDevise: number;
  montantServiceCompagnieDevise: number;
  montantPenaliteCompagnieDevise: number;

  montantBilletCompagnieAriary: number;
  montantServiceCompagnieAriary: number;
  montantPenaliteCompagnieAriary: number;

  // Montants totaux client (incluant marges)
  montantBilletClientDevise: number;
  montantServiceClientDevise: number;
  montantPenaliteClientDevise: number;

  montantBilletClientAriary: number;
  montantServiceClientAriary: number;
  montantPenaliteClientAriary: number;

  // Commissions calculées
  commissionEnDevise: number;
  commissionEnAriary: number;

  dateDevis: string | null;
  devisId: string | null;

  tauxTaxe: number;
  montantTaxeDevise: number;
  montantTaxeAriary: number;
  aeroportDepart: string | null;
  aeroportArrivee: string | null;
  /** Paramètre Aéroports (2026-12-10_ITINERAIRE_AEROPORTS_ESCALE_REPONSE §3) : le texte = code quand l'id est présent */
  aeroportDepartId?: string | null;
  aeroportArriveeId?: string | null;
  terminalDepart?: string | null;
  terminalArrivee?: string | null;
  aeroportEscaleId?: string | null;
  aeroportEscale?: string | null;
  /** Grille de commission (2026-12-10_GRILLE_COMMISSION_PROPOSEE_REPONSE) : pourquoi la proposée est vide */
  commissionProposeMotif?: string | null;
  aeroportDepartRef?: AeroportResume | null;
  aeroportArriveeRef?: AeroportResume | null;
  aeroportEscaleRef?: AeroportResume | null;

  createdAt: string;
  updatedAt: string;

  // Relation devis (souvent null dans l'exemple)
  devis: any | null;  // à typer plus précisément si besoin

  // Le plus important : les services spécifiques attachés
  serviceProspectionLigne: ServiceProspectionLigne[];

  /** Ville de départ / d'arrivée (incluses par GET /prospections/entetes/:id) */
  departVoyage?: { ville: string; pays?: { pays: string } } | null;
  destinationVoyage?: { ville: string; pays?: { pays: string } } | null;

  /**
   * Lignes billet issues de cette ligne (GET /prospections/entetes/:id → billetEntete[].billetLigne[]).
   * Rempli par fetchProspectionLignes ; undefined si le backend ne renvoie pas encore les lignes billet.
   */
  billetLignes?: BilletLigne[];

  // ─── Aller-retour (2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md) ───
  /** SIMPLE (ligne normale), ALLER_RETOUR (aller qui a un retour), RETOUR */
  typeTrajet?: TypeTrajet;
  /** Sur un retour : id de son aller */
  ligneAllerId?: string | null;
  /** Sur un retour : résumé de l'aller (son prix est celui de l'aller-retour) */
  ligneAller?: LigneAllerResume | null;
  /** Sur un aller : résumé de son retour */
  ligneRetour?: LigneRetourResume | null;
}

export type TypeTrajet = 'SIMPLE' | 'ALLER_RETOUR' | 'RETOUR';

export interface LigneRetourResume {
  id: string;
  numeroDosRef: string;
  numeroVol: string;
  dateHeureDepart: string;
}

export interface LigneAllerResume extends LigneRetourResume {
  montantBilletClientAriary: number;
  montantServiceClientAriary: number;
  montantPenaliteClientAriary: number;
  montantTaxeAriary: number;
}

/** Saisie d'un retour : tout le reste (trajet inversé, passagers, services…) vient de l'aller */
export interface RetourPayload {
  dateHeureDepart: string;
  dateHeureArrive: string;
  numeroVol: string;
  avion: string;
  dureeVol: string;
  dureeEscale: string;
  /** Aéroports du retour (même ville que l'aller inversé) ; absents = ceux de l'aller inversés */
  aeroportDepartId?: string | null;
  aeroportDepart?: string | null;
  terminalDepart?: string | null;
  aeroportArriveeId?: string | null;
  aeroportArrivee?: string | null;
  terminalArrivee?: string | null;
  /** 2e tronçon propre au retour (le changement d'avion, lui, est celui de l'aller) */
  avionCorrespondance?: string | null;
  numeroVolCorrespondance?: string | null;
  /** Propres au retour (2026-12-17_CLASSE_ET_PASSAGER_DU_RETOUR_REPONSE) ; absents = ceux de l'aller */
  classe?: string;
  typePassager?: string;
  /** Services propres au retour, liste complète (2026-12-17_SERVICES_CONDITIONS_DU_RETOUR_REPONSE) ; absente = ceux de l'aller */
  services?: { serviceSpecifiqueId: string; valeur: string }[];
  /** Conditions tarifaires propres au retour ; champ absent = celui de l'aller */
  conditionRemboursement?: string | null;
  conditionModification?: string | null;
  franchiseBagageType?: string | null;
  franchiseBagageValeur?: number | null;
  franchiseBagagePoids?: number | null;
  billetPerduNoShow?: boolean | null;
}

// Pour le state Redux (inchangé, mais typé plus strictement)
export interface ProspectionLignesState {
  items: ProspectionLigne[];
  /** Prestation ticketing chargée */
  prestationId: string | null;
  /** Packages appliqués à la prestation chargée, retirés compris (statut ANNULE) */
  packageGroupes: PackageGroupeResume[];
  /** Articles SERVICE / TOTAL des packages de l'entête chargée */
  lignesArticle: LigneArticle[];
  loading: boolean;
  error: string | null;
}

export const initialState: ProspectionLignesState = {
  items: [],
  prestationId: null,
  packageGroupes: [],
  lignesArticle: [],
  loading: false,
  error: null,
};

export interface EntetePackageCharge {
  lignes: ProspectionLigne[];
  packageGroupes: PackageGroupeResume[];
  lignesArticle: LigneArticle[];
}

/**
 * Réponse GET /prospections/lignes?prestationId= (et création, duplication, package, retour) :
 * { prestation, lignes, packageGroupes, lignesArticle }. Les lignes billet (`billetLigne`) sont recopiées dans
 * `billetLignes`, utilisé par l'affichage des prix Résa / Émission.
 */
export const extraireLignes = (data: any): EntetePackageCharge => {
  const brutes: any[] = Array.isArray(data?.lignes) ? data.lignes : Array.isArray(data?.prospectionLigne) ? data.prospectionLigne : [];
  const lignes: ProspectionLigne[] = brutes.map((l) => ({
    ...l,
    billetLignes: Array.isArray(l.billetLignes) ? l.billetLignes : Array.isArray(l.billetLigne) ? l.billetLigne : undefined,
  }));
  return {
    lignes,
    packageGroupes: Array.isArray(data?.packageGroupes) ? data.packageGroupes : [],
    lignesArticle: Array.isArray(data?.lignesArticle) ? data.lignesArticle : [],
  };
};

/** Une réponse « lignes de la prestation » (et pas une ligne seule) */
const estListeLignes = (data: any) => Array.isArray(data?.lignes) || Array.isArray(data?.prospectionLigne);

export interface CreateProspectionLignePayload extends ConditionsTarifairesPayload, ChangementAvionPayload {
  // Seules les saisies sont utilisées : les montants calculés (…?) sont recalculés par le backend
  // (FRONTEND_PROMPT_CALCUL_PRIX_BACKEND.md) et ignorés s'ils sont envoyés.
  prestationId: string;
  fournisseurId: string;
  typeVol: string;
  credit: string;
  commissionPropose?: number | null;
  commissionAppliquer?: number | null;
  departId: string;
  destinationId: string;
  numeroVol: string;
  avion?: string | null;
  itineraire?: string | null;
  classe: string;
  typePassager: string;
  dateHeureDepart: string;
  dateHeureArrive?: string | null;
  dureeVol?: string | null;
  dureeEscale?: string | null;
  devise: string;
  tauxEchange: number;
  // PU Devise
  puBilletCompagnieDevise: number;
  puServiceCompagnieDevise: number;
  puPenaliteCompagnieDevise: number;
  // Montants Devise Compagnie
  montantBilletCompagnieDevise?: number;
  montantServiceCompagnieDevise?: number;
  montantPenaliteCompagnieDevise?: number;
  // Montants Devise Client
  montantBilletClientDevise?: number;
  montantServiceClientDevise?: number;
  montantPenaliteClientDevise?: number;
  // PU Ariary
  puBilletCompagnieAriary?: number;
  puServiceCompagnieAriary?: number;
  puPenaliteCompagnieAriary?: number;
  // Montants Ariary Compagnie
  montantBilletCompagnieAriary?: number;
  montantServiceCompagnieAriary?: number;
  montantPenaliteCompagnieAriary?: number;
  // Montants Ariary Client
  montantBilletClientAriary?: number;
  montantServiceClientAriary?: number;
  montantPenaliteClientAriary?: number;
  // Commission
  commissionEnDevise?: number;
  commissionEnAriary?: number;
  // Taxe
  tauxTaxe: number;
  montantTaxeDevise?: number;
  montantTaxeAriary?: number;
  aeroportDepart: string | null;
  aeroportArrivee: string | null;
  
  nombre: number;
  modePaiement: ModePaiement;
  services: { serviceSpecifiqueId: string; valeur: string }[];
  /** Case « avec retour » : l'aller et son retour sont créés ensemble (même transaction) */
  avecRetour?: boolean;
  retour?: RetourPayload;
}

// Thunk pour charger les lignes de la prestation ticketing du dossier
export const fetchProspectionLignes = createAsyncThunk(
  'prospectionsLignes/fetchByPrestation',
  async (prestationId: string, { rejectWithValue }) => {
    try {
      const response = await axios.get('/prospections/lignes', { params: { prestationId } });

      if (!response.data?.success) {
        throw new Error('Réponse serveur invalide');
      }

      return { ...extraireLignes(response.data.data), prestationId };
    } catch (err: any) {
      console.error('Erreur fetch lignes:', err);
      toast.error('Erreur lors du chargement des lignes de prospection');
      return rejectWithValue(
        err.response?.data?.message ||
        err.message ||
        'Erreur lors du chargement des lignes de prospection'
      );
    }
  }
);

// Thunk CREATE
export const createProspectionLigne = createAsyncThunk(
  'prospectionsLignes/createLigne',
  async (data: CreateProspectionLignePayload, { rejectWithValue }) => {
    try {
      const response = await axios.post('/prospections/lignes', data);
      // 201 : toutes les lignes de la prestation (même forme que la liste)
      return response.data.data as unknown;
    } catch (err: any) {
      // Erreurs de validation du backend : tableau de messages → une seule chaîne.
      const message = err.response?.data?.message;
      return rejectWithValue(
        (Array.isArray(message) ? message.join(' · ') : message) || 'Erreur lors de la création de la ligne'
      );
    }
  }
);

// ─── Packages (FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md) ───

export interface ArticleAppliquePayload {
  packageArticleId: string;
  quantite?: number;
  /** Prix d'achat unitaire dans la devise du package (BILLET / SERVICE : obligatoire, 0 accepté) */
  prixAchat?: number | null;
  /** % de commission de la ligne (−100 minimum) : le serveur calcule la vente = achat × (1 + % / 100) */
  commissionPct?: number | null;
  /** Ancien format (ignoré si commissionPct est envoyé) */
  prixVente?: number | null;
  /** BILLET seulement */
  classe?: string;
  typePassager?: string;
  services?: { serviceSpecifiqueId: string; valeur: string }[];
}

/** Conditions tarifaires : appliquées à toutes les lignes billet du package */
export interface AppliquerPackagePayload extends ConditionsTarifairesPayload, ChangementAvionPayload {
  prestationId: string;
  fournisseurId: string;
  typeVol: string;
  credit: string;
  /** % par défaut des articles sans commission saisie */
  commissionAppliquer?: number | null;
  packageId: string;
  departId: string;
  destinationId: string;
  numeroVol: string;
  avion?: string | null;
  itineraire?: string | null;
  dateHeureDepart: string;
  dateHeureArrive?: string | null;
  dureeVol?: string | null;
  dureeEscale?: string | null;
  aeroportDepart?: string | null;
  aeroportArrivee?: string | null;
  conditionModif?: string | null;
  conditionAnnul?: string | null;
  devise: string;
  /** Taux figé du package (> 0) */
  tauxEchange: number;
  articles: ArticleAppliquePayload[];
}

/** Erreur métier d'un appel package : message + code (+ libellés des articles pour PRIX_ACHAT_REQUIS / COMMISSION_INVALIDE) */
export interface ErreurPackage {
  message: string;
  code?: string;
  articles?: string[];
}

const erreurPackage = (err: unknown, fallback: string): ErreurPackage => {
  const data = commeErreurApi(err).response?.data;
  return {
    message: messageErreurApi(err, fallback),
    code: data?.code,
    articles: (data?.data as { articles?: string[] } | undefined)?.articles,
  };
};

export const appliquerPackage = createAsyncThunk<EntetePackageCharge, AppliquerPackagePayload, { rejectValue: ErreurPackage }>(
  'prospectionsLignes/appliquerPackage',
  async ({ prestationId, ...body }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`/prospections/prestations/${prestationId}/appliquer-package`, body);
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec de l’application du package');
      return extraireLignes(res.data.data);
    } catch (err) {
      return rejectWithValue(erreurPackage(err, 'Erreur lors de l’application du package'));
    }
  }
);

/** Retire un package saisi par erreur (tant qu'il n'est ni en devis en cours ni vendu) */
export const retirerPackageGroupe = createAsyncThunk<EntetePackageCharge, string, { rejectValue: ErreurPackage }>(
  'prospectionsLignes/retirerPackageGroupe',
  async (packageGroupeId, { rejectWithValue }) => {
    try {
      const res = await axios.patch(`/package-groupes/${packageGroupeId}/retirer`);
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec du retrait du package');
      return extraireLignes(res.data.data);
    } catch (err) {
      return rejectWithValue(erreurPackage(err, 'Erreur lors du retrait du package'));
    }
  }
);

/** Bouton « Billet retour » : crée le retour d'une ligne existante ; renvoie l'entête complète */
export const creerLigneRetour = createAsyncThunk<EntetePackageCharge, { ligneAllerId: string; retour: RetourPayload }, { rejectValue: ErreurPackage }>(
  'prospectionsLignes/creerLigneRetour',
  async ({ ligneAllerId, retour }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`/prospections/lignes/${ligneAllerId}/retour`, retour);
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec de la création du retour');
      return extraireLignes(res.data.data);
    } catch (err) {
      return rejectWithValue(erreurPackage(err, 'Erreur lors de la création du retour'));
    }
  }
);

// ─── Duplication (refonte §1.4) ───

/** Champs facultatifs : absents = repris de la ligne d'origine. Package : seul `dossierCommunIdCible` compte. */
export type DuplicationPayload = Partial<Omit<CreateProspectionLignePayload, 'prestationId' | 'avecRetour' | 'retour'>> & {
  retour?: Partial<RetourPayload>;
  /** Copie dans un autre dossier (sa prestation ticketing) */
  dossierCommunIdCible?: string;
};

/** Renvoie les lignes de la prestation de DESTINATION ; le store n'est mis à jour que si c'est celle affichée */
export const dupliquerLigne = createAsyncThunk<EntetePackageCharge & { versAutreDossier: boolean }, { id: string; body: DuplicationPayload }, { rejectValue: ErreurPackage }>(
  'prospectionsLignes/dupliquerLigne',
  async ({ id, body }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`/prospections/lignes/${id}/dupliquer`, body);
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec de la duplication');
      return { ...extraireLignes(res.data.data), versAutreDossier: !!body.dossierCommunIdCible };
    } catch (err) {
      return rejectWithValue(erreurPackage(err, 'Erreur lors de la duplication'));
    }
  }
);

const appliquerEntete = (state: ProspectionLignesState, p: EntetePackageCharge & { prestationId?: string }) => {
  if (p.prestationId) state.prestationId = p.prestationId;
  state.items = p.lignes;
  state.packageGroupes = p.packageGroupes;
  state.lignesArticle = p.lignesArticle;
};

const prospectionsLignesSlice = createSlice({
  name: 'prospectionsLignes',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
        .addCase(fetchProspectionLignes.pending, (state, action) => {
            state.loading = true;
            state.error = null;
            // Autre dossier : on n'affiche pas les lignes du précédent pendant le chargement
            if (state.prestationId !== action.meta.arg) {
              state.items = [];
              state.packageGroupes = [];
              state.lignesArticle = [];
            }
        })
        .addCase(fetchProspectionLignes.fulfilled, (state, action: PayloadAction<EntetePackageCharge & { prestationId: string }>) => {
            state.loading = false;
            appliquerEntete(state, action.payload);
        })
        .addCase(appliquerPackage.fulfilled, (state, action) => appliquerEntete(state, action.payload))
        .addCase(retirerPackageGroupe.fulfilled, (state, action) => appliquerEntete(state, action.payload))
        .addCase(creerLigneRetour.fulfilled, (state, action) => appliquerEntete(state, action.payload))
        .addCase(dupliquerLigne.fulfilled, (state, action) => {
          if (!action.payload.versAutreDossier) appliquerEntete(state, action.payload);
        })
        .addCase(fetchProspectionLignes.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload as string;
        })
        .addCase(createProspectionLigne.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(createProspectionLigne.fulfilled, (state, action) => {
            state.loading = false;
            // Le backend renvoie toutes les lignes de la prestation (avec l'aller et son retour si « avec retour »)
            const data = action.payload as any;
            if (estListeLignes(data)) appliquerEntete(state, extraireLignes(data));
            else if (data?.id) state.items.push(data as ProspectionLigne);
        })
        .addCase(createProspectionLigne.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload as string;
        });
  },
});

export default prospectionsLignesSlice.reducer;