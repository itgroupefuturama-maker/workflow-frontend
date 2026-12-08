import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import axios from '../../service/Axios';
import { toast } from '../../components/Toast/toast';
import type { BilletLigne } from './billetSlice';
import { commeErreurApi, messageErreurApi, type ChampsPackageLigne, type LigneArticle, type PackageGroupeResume } from './packageTypes';
export interface ServiceSpecifique {
  id: string;
  code: string;                    // ex: "SP-1", "SP-2"
  libelle: string;                 // ex: "Choix Siège", "Pet"
  type: 'SERVICE' | 'SPECIFIQUE';
  createdAt: string;
  updatedAt: string;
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

export interface ProspectionLigne extends ChampsPackageLigne {
  id: string;
  numeroDosRef: string;                    // ex: "DOSTICK_11_1_2"
  numeroVol: string;
  prospectionEnteteId: string;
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

/** Saisie d'un retour : tout le reste (trajet inversé, classe, passagers, services…) vient de l'aller */
export interface RetourPayload {
  dateHeureDepart: string;
  dateHeureArrive: string;
  numeroVol: string;
  avion: string;
  dureeVol: string;
  dureeEscale: string;
}

// Pour le state Redux (inchangé, mais typé plus strictement)
export interface ProspectionLignesState {
  items: ProspectionLigne[];
  /** Packages appliqués à l'entête chargée (lot 3 §4), retirés compris (statut ANNULE) */
  packageGroupes: PackageGroupeResume[];
  /** Articles SERVICE / TOTAL des packages de l'entête chargée */
  lignesArticle: LigneArticle[];
  loading: boolean;
  error: string | null;
}

export const initialState: ProspectionLignesState = {
  items: [],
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

/** Réponse GET /prospections/entetes/:id (ou appliquer/retirer un package) → lignes + packages */
const extraireEntete = (enteteData: any): EntetePackageCharge => {
  // Protection : on s'assure d'avoir un tableau (même vide)
  const lignes: ProspectionLigne[] = Array.isArray(enteteData?.prospectionLigne)
    ? enteteData.prospectionLigne
    : [];
  const packageGroupes: PackageGroupeResume[] = Array.isArray(enteteData?.packageGroupes) ? enteteData.packageGroupes : [];
  const lignesArticle: LigneArticle[] = Array.isArray(enteteData?.lignesArticle) ? enteteData.lignesArticle : [];

  // Lignes billet incluses par le backend (billetEntete[].billetLigne[]) : rattachées à leur ligne de prospection
  const entetesBillet: any[] = Array.isArray(enteteData?.billetEntete) ? enteteData.billetEntete : [];
  const avecLignesBillet = entetesBillet.length > 0 && entetesBillet.every((b) => Array.isArray(b?.billetLigne));
  if (avecLignesBillet || entetesBillet.length === 0) {
    const toutes: BilletLigne[] = entetesBillet.flatMap((b) => b.billetLigne);
    return {
      lignes: lignes.map((l) => ({ ...l, billetLignes: toutes.filter((bl) => bl.prospectionLigneId === l.id) })),
      packageGroupes,
      lignesArticle,
    };
  }
  return { lignes, packageGroupes, lignesArticle };
};

export interface CreateProspectionLignePayload {
  // Seules les saisies sont utilisées : les montants calculés (…?) sont recalculés par le backend
  // (FRONTEND_PROMPT_CALCUL_PRIX_BACKEND.md) et ignorés s'ils sont envoyés.
  prospectionEnteteId: string;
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

// Thunk pour charger les lignes d'un entête
export const fetchProspectionLignes = createAsyncThunk(
  'prospectionsLignes/fetchByEntete',
  async (enteteId: string, { rejectWithValue }) => {
    try {
      const response = await axios.get(`/prospections/entetes/${enteteId}`);

      if (!response.data?.success) {
        throw new Error('Réponse serveur invalide');
      }

      return extraireEntete(response.data.data);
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
      return response.data.data as ProspectionLigne; // on attend l'objet créé en retour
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

export interface AppliquerPackagePayload {
  prospectionEnteteId: string;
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
  async ({ prospectionEnteteId, ...body }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`/prospections/entetes/${prospectionEnteteId}/appliquer-package`, body);
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec de l’application du package');
      return extraireEntete(res.data.data);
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
      return extraireEntete(res.data.data);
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
      return extraireEntete(res.data.data);
    } catch (err) {
      return rejectWithValue(erreurPackage(err, 'Erreur lors de la création du retour'));
    }
  }
);

const appliquerEntete = (state: ProspectionLignesState, p: EntetePackageCharge) => {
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
        .addCase(fetchProspectionLignes.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(fetchProspectionLignes.fulfilled, (state, action: PayloadAction<EntetePackageCharge>) => {
            state.loading = false;
            appliquerEntete(state, action.payload);
        })
        .addCase(appliquerPackage.fulfilled, (state, action) => appliquerEntete(state, action.payload))
        .addCase(retirerPackageGroupe.fulfilled, (state, action) => appliquerEntete(state, action.payload))
        .addCase(creerLigneRetour.fulfilled, (state, action) => appliquerEntete(state, action.payload))
        .addCase(fetchProspectionLignes.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload as string;
        })
        .addCase(createProspectionLigne.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(createProspectionLigne.fulfilled, (state, action: PayloadAction<ProspectionLigne>) => {
            state.loading = false;
            // Le backend renvoie l'entête complète (avec l'aller et son retour si « avec retour »)
            const data: unknown = action.payload;
            if (Array.isArray((data as { prospectionLigne?: unknown })?.prospectionLigne)) appliquerEntete(state, extraireEntete(data));
            else state.items.push(action.payload);
        })
        .addCase(createProspectionLigne.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload as string;
        });
  },
});

export default prospectionsLignesSlice.reducer;