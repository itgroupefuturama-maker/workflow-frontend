import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from '../../service/Axios';
import type { ChampsPackageLigne, LigneArticle, PackageGroupeResume } from './packageTypes';

export interface AnnulationPayload {
  raisonAnnul: string;
  // Optionnel : la saisie de pénalités par ligne n'est pas (encore) exposée dans
  // AnnulationDevisModal (UI commentée) — seule raisonAnnul est envoyée aujourd'hui.
  lignes?: {
    id: string;
    puPenaliteCompagnieDevise: number;
    montantPenaliteCompagnieDevise: number;
    conditionAnnul: string;
  }[];
}

export interface ServiceSpecifique {
  id: string;
  code: string;                    // ex: "SP-1", "SP-2"
  libelle: string;                 // ex: "Choix Siège", "Pet"
  type: 'SERVICE' | 'SPECIFIQUE';
  createdAt: string;
  updatedAt: string;
}

export interface Devis {
  id: string;
  statut: string;
  reference: string;
  createdAt: string;
  updatedAt: string;
  /** Ancien modèle (un devis = un en-tête) : absent depuis la refonte */
  prospectionEnteteId?: string;
  totalGeneral: number;
  url: string | null;
  // ─── Refonte (2026-12-09_REFONTE_PROCESSUS_TICKETING_REPONSE.md §2) : devis du dossier, multi-compagnies ───
  prestationId?: string;
  prestation?: { id: string; numeroDos: string; status: string } | null;
  /** Preuve d'accord du client, rangée sur le devis */
  preuveClient?: string | null;
  /** Réservation créée depuis ce devis (une seule par devis) */
  reservationId?: string | null;
  /** Lignes groupées par compagnie, avec sous-total */
  compagnies?: DevisCompagnie[];
  urlPdfCom: string | null;
  billetEnteteId?: string | null;
  transformeEnBilletAt?: string | null;
  // Sur GET /devis (liste globale paginée), ce champ est parfois null — les infos fiables
  // sont alors sur prospectionEntete/prospectionLigne (voir
  // FRONTEND_API_PAGINATION_DEVIS_BILLET_LIGNE.http).
  data: {
    entete: Entete;
    lignes: Ligne[];
    dateCreation: string;
    totalGeneral: number;
    /** Instantané des packages du devis (FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md §5) */
    groupesPackage?: PackageGroupeResume[];
    lignesArticle?: LigneArticle[];
  } | null;
  // Présent sur GET /devis (liste globale paginée) — les lignes de prospection liées à ce devis.
  prospectionLigne?: Ligne[];
  /** Ancien modèle : absent depuis la refonte */
  prospectionEntete?: {
    id: string;
    preuveClient: string | null;
    numeroEntete: string;
    credit: string;
    typeVol: string;
    commissionPropose: number;
    commissionAppliquer: number;
    fournisseur: {
      id: string;
      code: string;
      libelle: string;
    };
    prestation: {
      id: string;
      numeroDos: string;
      status: string;
    };
  };
}

export interface DevisCompagnie {
  fournisseur: { id: string; code: string; libelle: string };
  lignes: Ligne[];
  sousTotal: number;
}

export interface Entete {
    id : string;
    credit: string;
    typeVol: string;
    numeroEntete: string;
    commissionPropose: string;
    commissionAppliquer: string;
    preuveClient: string;
    prestation: {
        id: string;
        numeroDos: string;
        status: string;
    }
    fournisseur: {
        id: string;
        code: string;
        libelle: string;
    }
}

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

export interface Ligne extends ChampsPackageLigne {
    id: string;
    /** Aller-retour : SIMPLE, ALLER_RETOUR (aller qui a un retour) ou RETOUR (prix compris dans l'aller) */
    typeTrajet?: 'SIMPLE' | 'ALLER_RETOUR' | 'RETOUR';
    /** Sur un retour : id de la ligne de prospection aller */
    ligneAllerId?: string | null;
    numeroDosRef: string;                    // ex: "DOSTICK_11_1_2"
    numeroVol: string;
    prospectionEnteteId?: string;
    // Refonte : compagnie et commission sur la ligne
    fournisseurId?: string;
    fournisseur?: { id: string; code: string; libelle: string } | null;
    typeVol?: string;
    credit?: string;
    commissionPropose?: number | null;
    commissionAppliquer?: number | null;
    /** Passeports de la ligne de prospection (refonte §1.5) */
    passeports?: (Partial<import('./prospectionsLignesSlice').PiecePasseport> & { id: string; chemin: string; nomOriginal: string; createdAt?: string })[];
    /** N° de réservation (PNR) de la compagnie saisi dès le devis, repris à la confirmation */
    numeroReservation?: string | null;
    status: string;                          // ex: "CREER"
    avion: string | null;
    itineraire: string | null;
    classe: string;                          // ex: "ECONOMIE"
    typePassager: string;                    // ex: "ENFANT", "ADULTE"
    nombre: number;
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

    createdAt: string;
    updatedAt: string;

    tauxTaxe: number;
    montantTaxeDevise: number;
    montantTaxeAriary: number;
    aeroportDepart: string | null;
    aeroportArrivee: string | null;
    
    // Relation devis (souvent null dans l'exemple)
    devis: any | null;  // à typer plus précisément si besoin

    // Le plus important : les services spécifiques attachés
    serviceProspectionLigne: ServiceProspectionLigne[];
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FetchDevisPaginatedParams {
  page?: number;
  limit?: number;
  search?: string;
  statut?: string;
}

interface DevisState {
  items: Devis[];
  loading: boolean;
  error: string | null;
  // Liste globale paginée (tous dossiers confondus, écran ListeDossierByModule.tsx) —
  // distincte de `items` ci-dessus qui reste scopée à une seule entête (Devis.tsx).
  listData: Devis[];
  listMeta: PaginationMeta;
  listLoading: boolean;
  listError: string | null;
}

const initialState: DevisState = {
  items: [],
  loading: false,
  error: null,
  listData: [],
  listMeta: { total: 0, page: 1, limit: 10, totalPages: 1 },
  listLoading: false,
  listError: null,
};

// Liste globale paginée — GET /devis (tous dossiers confondus, tri createdAt desc).
// Vérifié via Swagger : même enveloppe double que le reste de l'app, malgré ce que
// documente FRONTEND_API_PAGINATION_DEVIS_BILLET_LIGNE.http —
// response.data = { success, data: { data: Devis[], meta: PaginationMeta } }.
export const fetchDevisPaginated = createAsyncThunk(
  'devis/fetchDevisPaginated',
  async (params: FetchDevisPaginatedParams, { rejectWithValue }) => {
    try {
      const response = await axios.get('/devis', { params });
      if (!response.data?.success) {
        return rejectWithValue(response.data?.message || 'Erreur lors du chargement des devis');
      }
      const payload = response.data.data;
      return { data: (payload.data ?? []) as Devis[], meta: payload.meta as PaginationMeta };
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.message || 'Erreur lors du chargement des devis');
    }
  }
);

/** Devis du dossier, le plus récent d'abord (refonte : GET /devis?dossierCommunId=) */
export const fetchDevisByDossier = createAsyncThunk(
  'devis/fetchByDossier',
  async (dossierCommunId: string, { rejectWithValue }) => {
    try {
      const response = await axios.get('/devis', { params: { dossierCommunId } });
      if (!response.data.success) {
        throw new Error('Réponse invalide');
      }
      const d = response.data.data;
      return (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : []) as Devis[];
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors du chargement des devis'
      );
    }
  }
);

// Thunk : Changer le statut de l'entête (ex: vers "A Approuver")
export const updateApprouverDevisStatut = createAsyncThunk(
  'billet/updateEnteteStatut',
  async (
    { enteteId }: { enteteId: string},
    { rejectWithValue }
  ) => {
    try {
      const response = await axios.put(`/devis/${enteteId}/envoyer`);
      if (!response.data?.success) {
        throw new Error('Échec du changement de statut');
      }
      return response.data;
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors du changement de statut'
      );
    }
  }
);
// Thunk : Changer le statut de l'entête (ex: vers "A Approuver")
export const updateValidateDevisStatut = createAsyncThunk(
  'devis/updateValidateStatut',
  async (
    { enteteId, preuveClient }: { enteteId: string; preuveClient?: File | null },
    { rejectWithValue }
  ) => {
    try {
      let response;

      if (preuveClient) {
        const formData = new FormData();
        formData.append('preuveClient', preuveClient);
        response = await axios.put(`/devis/${enteteId}/approuver`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        response = await axios.put(`/devis/${enteteId}/approuver`);
      }

      if (!response.data?.success) {
        throw new Error('Échec du changement de statut');
      }
      return response.data;
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors du changement de statut'
      );
    }
  }
);

// Thunk pour annuler un devis
export const annulerDevis = createAsyncThunk(
  'devis/annuler',
  async (
    { devisId, payload }: { devisId: string; payload: AnnulationPayload },
    { rejectWithValue }
  ) => {
    try {
      const response = await axios.patch(`/devis/${devisId}/annuler`, payload);
      
      if (!response.data?.success) {
        throw new Error('Échec de l\'annulation du devis');
      }
      
      return { devisId, ...response.data };
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors de l\'annulation du devis'
      );
    }
  }
);

// Thunk : Envoyer à la direction → génère et sauvegarde le PDF commission
export const approuverDirectionDevis = createAsyncThunk(
  'devis/approuverDirection',
  async (
    { devisId, client, facture }: { devisId: string; client: string; facture: string },
    { rejectWithValue }
  ) => {
    try {
      const response = await axios.post(`/devis/${devisId}/commission/pdf/save`, {
        client,
        facture,
      });

      if (!response.data?.success) {
        throw new Error('Échec de la génération du PDF commission');
      }

      return response.data; // on renvoie toute la réponse pour accéder à data.filepath
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors de l\'envoi à la direction'
      );
    }
  }
);

const devisSlice = createSlice({
  name: 'devis',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchDevisPaginated.pending, (state) => {
        state.listLoading = true;
        state.listError = null;
      })
      .addCase(fetchDevisPaginated.fulfilled, (state, action) => {
        state.listLoading = false;
        state.listData = Array.isArray(action.payload.data) ? action.payload.data : [];
        state.listMeta = action.payload.meta ?? initialState.listMeta;
      })
      .addCase(fetchDevisPaginated.rejected, (state, action) => {
        state.listLoading = false;
        state.listError = action.payload as string;
      })
      .addCase(fetchDevisByDossier.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDevisByDossier.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchDevisByDossier.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(annulerDevis.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(annulerDevis.fulfilled, (state, action) => {
        state.loading = false;
        // Option 1 : retirer le devis annulé de la liste
        state.items = state.items.filter(d => d.id !== action.payload.devisId);
        
        // Option 2 (alternative) : mettre à jour le statut si l'API le renvoie
        // const updatedDevis = action.payload.data; // si l'API renvoie le devis mis à jour
        // const index = state.items.findIndex(d => d.id === updatedDevis.id);
        // if (index !== -1) state.items[index] = updatedDevis;
      })
      .addCase(annulerDevis.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export default devisSlice.reducer;