import { createSlice, createAsyncThunk, createAction, type PayloadAction } from '@reduxjs/toolkit';
import axiosInstance from '../../service/Axios';

// Interfaces restantes (nettoyées)
export interface User {
  id: string;
  email: string;
  nom: string;
  prenom: string;
  pseudo: string;
  departement: string;
  status: string;
}

export interface ClientFacture {
  id: string;
  code: string;
  libelle: string;
  profilRisque: string;
  creditdefault: string;
  statut: string;
  /** « Client à définir » : dossier créé sans client facturé (voir clientTemporaire.ts) */
  temporaire?: boolean;
}

export interface Prestation {
  id: string;
  numeroDos: string;
  status: string;
  dossierCommunColabId: string;
  dossierId: string;
  createdAt: string;
}

export interface DossierCommunColab {
  id: string;
  status: string;
  userId: string;
  moduleId: string;
  user: User;
  module: {
    id: string;
    code: string;
    nom: string;
    description: string;
    status: string;
  };
  prestation: Prestation[];
  // Ajouté par le backend (voir FRONTEND_PROMPT_DOSSIER_VISIBILITE_NON_RESPONSABLE.md) :
  // l'utilisateur connecté est-il responsable de CE module précis sur ce dossier (ou admin) ?
  // À utiliser de préférence à `DossierCommun.isResponsable` dès qu'on est dans le contexte
  // d'un module précis (le champ au niveau dossier n'est fiable que si la requête a été faite
  // avec `?module=`, sinon il répond "responsable d'au moins un module du dossier").
  isResponsable?: boolean;
}

// Interface principale (sans dossierCommunClient)
export interface DossierCommun {
  id: string;
  numero: number;
  status: string;
  description: string;
  contactPrincipal: string;
  whatsapp: string;
  referenceTravelPlaner: string | null;
  dateAnnulation: string | null;
  raisonAnnulation: string | null;
  createdAt: string;
  updatedAt: string;
  user: User;
  clientfacture: ClientFacture;
  dossierCommunColab: DossierCommunColab[];
  // Ajoutés par le backend — voir le commentaire sur DossierCommunColab.isResponsable pour la
  // nuance "avec vs sans ?module=". `responsable` est l'affecté du module demandé, `null` si la
  // requête n'a pas précisé `module`, si c'est /:id, ou si personne n'est affecté.
  isResponsable?: boolean;
  responsable?: { id: string; nom: string; prenom: string } | null;
}

// Payload de création (sans clients)
interface CreateDossierCommunPayload {
  referenceTravelPlaner?: string;
  description?: string;
  contactPrincipal?: string;
  whatsapp?: string;
  /** Absent : dossier rattaché au client temporaire « Client à définir » */
  clientFactureId?: string;
  colabs: Array<{
    userId: string;
    moduleId: string;
  }>;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FetchDossiersCommunsPaginatedParams {
  page: number;
  limit: number;
  search?: string;
  statut?: string;
  module?: string;
}

interface DossierCommunState {
  data: DossierCommun[];
  currentClientFactureId: DossierCommun | null;
  /** Dossiers d'un module pour le sélecteur de la barre (Sidebar.tsx) : visibilité élargie
   *  (GET /dossier-commun?module=…), y compris ceux en lecture seule. */
  dossiersModule: { module: string | null; data: DossierCommun[]; loading: boolean };
  loading: boolean;
  error: string | null;
  creating: boolean;
  createSuccess: boolean;
  createError: string | null;
  // Liste paginée (écran ListeDossierByModule.tsx uniquement) — distincte de `data` ci-dessus,
  // qui reste la liste complète non paginée lue par DossierCommunManage.tsx et
  // PageResultatStatDossierCommun.tsx.
  listData: DossierCommun[];
  listMeta: PaginationMeta;
  listLoading: boolean;
  listError: string | null;
}

const initialState: DossierCommunState = {
  data: [],
  currentClientFactureId: null,
  dossiersModule: { module: null, data: [], loading: false },
  loading: false,
  error: null,
  creating: false,
  createSuccess: false,
  createError: null,
  listData: [],
  listMeta: { total: 0, page: 1, limit: 10, totalPages: 1 },
  listLoading: false,
  listError: null,
};

export const setCurrentClientFactureId = createAction<DossierCommun | null>(
  'dossierCommun/setCurrentClientFactureId', 
);

// Thunks (inchangés)
export const fetchDossiersCommuns = createAsyncThunk(
  'dossierCommun/fetchDossiersCommuns',
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get('/dossier-commun');
      if (response.data.success) {
        return response.data.data as DossierCommun[];
      }
      return rejectWithValue(response.data.message);
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
    }
  }
);

// Charge un dossier complet par son id (clientfacture, colabs + prestations…).
// Utile pour un dossier qui n'apparaît pas dans la liste (agent non collaborateur)
// ou dont la version en mémoire est incomplète (réponse du POST de création).
export const fetchDossierCommunById = createAsyncThunk(
  'dossierCommun/fetchById',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/dossier-commun/${id}`);
      return (response.data?.data ?? response.data) as DossierCommun;
    } catch (error: unknown) {
      return rejectWithValue(
        (error as { response?: { data?: { message?: string } } }).response?.data?.message || 'Erreur chargement dossier',
      );
    }
  }
);

/**
 * Même liste que fetchDossiersCommuns, mais sans passer `loading` à true : la barre des dossiers
 * se met à jour en arrière-plan (ouverture de la liste, retour sur l'onglet, notification…)
 * sans clignoter « Chargement… ». Voir Sidebar.tsx.
 */
export const rafraichirDossiersCommuns = createAsyncThunk(
  'dossierCommun/rafraichirDossiersCommuns',
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get('/dossier-commun');
      if (response.data.success) return response.data.data as DossierCommun[];
      return rejectWithValue(response.data.message);
    } catch (error: unknown) {
      return rejectWithValue((error as { response?: { data?: { message?: string } } }).response?.data?.message || 'Erreur réseau');
    }
  }
);

/**
 * Tous les dossiers d'un module pour le sélecteur de la barre (Sidebar.tsx).
 * Sans `module`, GET /dossier-commun ne renvoie que les dossiers où l'utilisateur est affecté ;
 * avec `module`, le backend renvoie tous les dossiers du module (lecture seule pour les autres,
 * voir `isResponsable`). La route étant paginée, on lit toutes les pages.
 */
export const fetchDossiersDuModule = createAsyncThunk(
  'dossierCommun/fetchDossiersDuModule',
  async (module: string, { rejectWithValue }) => {
    try {
      const limit = 100;
      const MAX_PAGES = 20; // garde-fou
      const tous: DossierCommun[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const response = await axiosInstance.get('/dossier-commun', { params: { module, page, limit } });
        if (!response.data.success) return rejectWithValue(response.data.message);
        const payload = response.data.data as { data: DossierCommun[]; meta: PaginationMeta };
        tous.push(...payload.data);
        if (page >= (payload.meta?.totalPages ?? 1)) break;
      }
      return { module, data: tous };
    } catch (error: unknown) {
      return rejectWithValue((error as { response?: { data?: { message?: string } } }).response?.data?.message || 'Erreur réseau');
    }
  }
);

// Fetch paginé + recherche/filtres côté serveur (écran ListeDossierByModule.tsx uniquement)
export const fetchDossiersCommunsPaginated = createAsyncThunk(
  'dossierCommun/fetchDossiersCommunsPaginated',
  async (params: FetchDossiersCommunsPaginatedParams, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get('/dossier-commun', { params });
      if (!response.data.success) {
        return rejectWithValue(response.data.message);
      }
      // response.data.data = { data: DossierCommun[], meta: PaginationMeta }
      const payload = response.data.data;
      return { data: payload.data as DossierCommun[], meta: payload.meta as PaginationMeta };
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
    }
  }
);

export const createDossierCommun = createAsyncThunk(
  'dossierCommun/create',
  async (payload: CreateDossierCommunPayload, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post('/dossier-commun', payload);
      if (response.data.success) {
        return response.data.data;
      }
      return rejectWithValue(response.data.message);
    } catch (error: any) {
      // 400 : paramètre de numérotation manquant (message explicite du backend, à afficher tel quel).
      // Le backend annule toute la création en cas d'erreur : l'agent peut corriger et recommencer.
      const message = error.response?.data?.message;
      return rejectWithValue(Array.isArray(message) ? message.join(' ') : message || 'Erreur création');
    }
  }
);

// Slice
const dossierCommunSlice = createSlice({
  name: 'dossierCommun',
  initialState,
  reducers: {
    setCurrentClientFactureId: (state, action: PayloadAction<DossierCommun | null>) => {
      state.currentClientFactureId = action.payload;
    },
    resetCreateStatus: (state) => {
      state.creating = false;
      state.createSuccess = false;
      state.createError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch
      .addCase(fetchDossiersCommuns.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDossiersCommuns.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(rafraichirDossiersCommuns.fulfilled, (state, action) => {
        state.data = action.payload;
        // Dossier actif : reprendre sa version à jour (modules activés, responsables changés…)
        const actif = state.currentClientFactureId;
        const frais = actif ? action.payload.find((d) => d.id === actif.id) : undefined;
        if (frais) state.currentClientFactureId = frais;
      })
      .addCase(fetchDossiersCommuns.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchDossiersCommunsPaginated.pending, (state) => {
        state.listLoading = true;
        state.listError = null;
      })
      .addCase(fetchDossiersCommunsPaginated.fulfilled, (state, action) => {
        state.listLoading = false;
        state.listData = action.payload.data;
        state.listMeta = action.payload.meta;
      })
      .addCase(fetchDossiersCommunsPaginated.rejected, (state, action) => {
        state.listLoading = false;
        state.listError = action.payload as string;
      })
      // Dossiers d'un module (sélecteur de la barre)
      .addCase(fetchDossiersDuModule.pending, (state, action) => {
        // Spinner seulement au changement de module : sinon mise à jour en arrière-plan.
        if (state.dossiersModule?.module !== action.meta.arg) {
          state.dossiersModule = { module: action.meta.arg, data: [], loading: true };
        }
      })
      .addCase(fetchDossiersDuModule.fulfilled, (state, action) => {
        if (state.dossiersModule?.module !== action.payload.module) return; // réponse d'un ancien module
        state.dossiersModule.data = action.payload.data;
        state.dossiersModule.loading = false;
        // Dossier actif : reprendre sa version à jour
        const actif = state.currentClientFactureId;
        const frais = actif ? action.payload.data.find((d) => d.id === actif.id) : undefined;
        if (frais) state.currentClientFactureId = frais;
      })
      .addCase(fetchDossiersDuModule.rejected, (state, action) => {
        if (state.dossiersModule?.module === action.meta.arg) state.dossiersModule.loading = false;
      })
      // Create
      .addCase(createDossierCommun.pending, (state) => {
        state.creating = true;
        state.createSuccess = false;
        state.createError = null;
      })
      .addCase(createDossierCommun.fulfilled, (state, action) => {
        state.creating = false;
        state.createSuccess = true;
        state.data.unshift(action.payload);
      })
      .addCase(createDossierCommun.rejected, (state, action) => {
        state.creating = false;
        state.createError = action.payload as string;
      });
  },
});

export const { resetCreateStatus } = dossierCommunSlice.actions;
export default dossierCommunSlice.reducer;