import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../service/Axios';
import type { RootState } from '../store';

// Modifiez l'interface pour correspondre exactement à la réponse JSON de votre serveur
export interface BeneficiaireLink {
  clientFactureId: string;
  clientBeneficiaireId: string;
  clientBeneficiaire: {
    id: string;
    code: string;
    libelle: string;
    statut: string;
    typeClient: string;
  };
}

export interface ClientFacture {
  id: string;
  code: string;
  libelle: string;
  profilRisque: 'FAIBLE' | 'MOYEN' | 'ELEVE';
  tauxBase: number;
  volDomestique: number;
  volRegional: number;
  longCourrier: number;
  auComptant: number;
  credit15jrs: number;
  credit30jrs: number;
  credit60jrs: number;
  credit90jrs: number;
  creditdefault: string;
  statut: 'ACTIF' | 'INACTIF';
  dateApplication: string;
  beneficiaires: BeneficiaireLink[]; // Structure mise à jour
  // Fiche client lot 1 (FRONTEND_PROMPT_FICHE_CLIENT_LOT1.md) : type modifiable dans le paramétrage,
  // coordonnées en lecture seule (Odoo fait foi : le backend répond 400 si le front les envoie).
  typeClient?: TypeClient;
  email?: string | null;
  telephone?: string | null;
  whatsapp?: string | null;
  adresse?: string | null; // toujours null tant qu'Odoo ne l'envoie pas
  // Le backend ne renvoie plus que ces champs de l'agent assigné (lot 1 §4).
  user: {
    id: string;
    prenom: string | null;
    nom: string | null;
    email: string;
    pseudo?: string | null;
    departement?: string;
  } | null;
}

export type TypeClient = 'SIMPLE' | 'BRONZE' | 'SILVER' | 'GOLD' | 'VIP' | 'PLATINIUM';
export const TYPES_CLIENT: TypeClient[] = ['SIMPLE', 'BRONZE', 'SILVER', 'GOLD', 'VIP', 'PLATINIUM'];

// Contact principal + WhatsApp du dossier commun le plus récent du client (null s'il n'en a aucun).
// Sert au préremplissage de la création rapide de dossier.
export interface DernierContact {
  contactPrincipal: string | null;
  whatsapp: string | null;
  dossierCommunId: string;
  numeroDossier: number;
  date: string;
}

export interface ClientFactureDetail extends ClientFacture {
  beneficiaires: BeneficiaireLink[];
  dernierContact?: DernierContact | null;
}

export interface PreferenceItem {
  id: string;
  service: {
    id: string;
    code: string;
    libelle: string;
    type: string;
    typeService: string;
    createdAt: string;
    updatedAt: string;
  };
  preference: string;
  count: number;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FetchClientFacturesPaginatedParams {
  page: number;
  limit: number;
  search?: string;
  statut?: string;
}

export interface ClientFacturesState {
  data: ClientFacture[];
  current: ClientFactureDetail | null;
  currentDetail: ClientFactureDetail | null;
  loading: boolean;
  loadingDetail: boolean;
  error: string | null;
  errorDetail: string | null;
  preferences: PreferenceItem[];
  loadingPreferences: boolean;
  errorPreferences: string | null;
  preferencesClientId: string | null;
  // Liste paginée (écran Client.Facture.tsx uniquement) — distincte de `data` ci-dessus,
  // qui reste la liste complète non paginée utilisée comme source des dropdowns partout
  // ailleurs dans l'app (formulaires de réservation, dossier commun, etc.).
  listData: ClientFacture[];
  listMeta: PaginationMeta;
  listLoading: boolean;
  listError: string | null;
}

const initialState: ClientFacturesState = {
  data: [],
  current: null,
  currentDetail: null,
  loading: false,
  loadingDetail: false,
  error: null,
  errorDetail: null,
  preferences: [],
  loadingPreferences: false,
  errorPreferences: null,
  preferencesClientId: null,
  listData: [],
  listMeta: { total: 0, page: 1, limit: 10, totalPages: 1 },
  listLoading: false,
  listError: null,
};

// Fetch tous les clients factures
export const fetchClientFactures = createAsyncThunk<
  { success: boolean; data: ClientFacture[] },
  void,
  { state: { auth: { token: string } } }
>('clientFactures/fetchClientFactures', async (_, { getState, rejectWithValue }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.get('/client-factures', {
      headers: { Authorization: `Bearer ${auth.token}` },
    });

    if (response.data.success) {
      return { success: true, data: response.data.data };
    }
    return rejectWithValue('Échec récupération des clients factures');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Fetch paginé + recherche/filtre côté serveur (écran Client.Facture.tsx uniquement)
export const fetchClientFacturesPaginated = createAsyncThunk<
  { data: ClientFacture[]; meta: PaginationMeta },
  FetchClientFacturesPaginatedParams,
  { state: { auth: { token: string } } }
>('clientFactures/fetchClientFacturesPaginated', async (params, { getState, rejectWithValue }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.get('/client-factures', {
      headers: { Authorization: `Bearer ${auth.token}` },
      params,
    });

    if (!response.data.success) {
      return rejectWithValue('Échec récupération des clients factures');
    }
    // response.data.data = { data: ClientFacture[], meta: PaginationMeta }
    const payload = response.data.data;
    return { data: payload.data as ClientFacture[], meta: payload.meta as PaginationMeta };
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Créer un client facture
export const createClientFacture = createAsyncThunk<
  { success: boolean; data: ClientFacture },
  {
    code: string;
    libelle: string;
    profilRisque: 'FAIBLE' | 'MOYEN' | 'ELEVE' | 'TRES_ELEVE';
    tauxBase: number;
    volDomestique: number;
    volRegional: number;
    longCourrier: number;
    auComptant: number;
    credit15jrs: number;
    credit30jrs: number;
    credit60jrs: number;
    credit90jrs: number;
    creditdefault: string;
    statut: 'ACTIF' | 'INACTIF';
    dateApplication: string;
  },
  { state: { auth: { token: string } } }
>('clientFactures/createClientFacture', async (payload, { getState, rejectWithValue, dispatch }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.post('/client-factures', payload, {
      headers: {
        Authorization: `Bearer ${auth.token}`,
        'Content-Type': 'application/json',
      },
    });

    if (response.data.success) {
      dispatch(fetchClientFactures());
      return { success: true, data: response.data.data };
    }
    return rejectWithValue('Échec création du client facture');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Update (PATCH)
export const updateClientFacture = createAsyncThunk<
  { success: boolean; data: ClientFacture },
  {
    id: string;
    code: string;
    libelle: string;
    profilRisque: 'FAIBLE' | 'MOYEN' | 'ELEVE' | 'TRES_ELEVE';
    tauxBase: number;
    volDomestique: number;
    volRegional: number;
    longCourrier: number;
    auComptant: number;
    credit15jrs: number;
    credit30jrs: number;
    credit60jrs: number;
    credit90jrs: number;
    creditdefault: string;
    statut: 'ACTIF' | 'INACTIF';
  },
  { state: { auth: { token: string } } }
>('clientFactures/updateClientFacture', async (payload, { getState, rejectWithValue, dispatch }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.patch(`/client-factures/${payload.id}`, payload, {
      headers: {
        Authorization: `Bearer ${auth.token}`,
        'Content-Type': 'application/json',
      },
    });

    if (response.data.success) {
      dispatch(fetchClientFactures());
      return { success: true, data: response.data.data };
    }
    return rejectWithValue('Échec mise à jour');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Activate
export const activateClientFacture = createAsyncThunk<
  { success: boolean; data: ClientFacture },
  { id: string },
  { state: { auth: { token: string } } }
>('clientFactures/activateClientFacture', async (payload, { getState, rejectWithValue, dispatch }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.patch(`/client-factures/${payload.id}/activate`, {}, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });

    if (response.data.success) {
      dispatch(fetchClientFactures());
      return { success: true, data: response.data.data };
    }
    return rejectWithValue('Échec activation');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Deactivate
export const deactivateClientFacture = createAsyncThunk<
  { success: boolean; data: ClientFacture },
  { id: string },
  { state: { auth: { token: string } } }
>('clientFactures/deactivateClientFacture', async (payload, { getState, rejectWithValue, dispatch }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.patch(`/client-factures/${payload.id}/deactivate`, {}, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });

    if (response.data.success) {
      dispatch(fetchClientFactures());
      return { success: true, data: response.data.data };
    }
    return rejectWithValue('Échec désactivation');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Delete
export const deleteClientFacture = createAsyncThunk<
  { success: boolean; data: string },
  { id: string },
  { state: { auth: { token: string } } }
>('clientFactures/deleteClientFacture', async (payload, { getState, rejectWithValue, dispatch }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.delete(`/client-factures/${payload.id}`, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });

    if (response.data.success) {
      dispatch(fetchClientFactures());
      return { success: true, data: payload.id };
    }
    return rejectWithValue('Échec suppression');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Ajouter un bénéficiaire
export const addBeneficiaireToClientFacture = createAsyncThunk<
  { success: boolean; data: ClientFacture },
  { id: string; beneficiaireId: string },
  { state: { auth: { token: string } } }
>('clientFactures/addBeneficiaireToClientFacture', async (payload, { getState, rejectWithValue, dispatch }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.patch(`/client-factures/${payload.id}/beneficiaires/${payload.beneficiaireId}`, {}, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });

    if (response.data.success) {
      dispatch(fetchClientFactures());
      return { success: true, data: response.data.data };
    }
    return rejectWithValue('Échec ajout du bénéficiaire');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Supprimer un bénéficiaire (assume DELETE)
export const removeBeneficiaireFromClientFacture = createAsyncThunk<
  { success: boolean; data: ClientFacture },
  { id: string; beneficiaireId: string },
  { state: { auth: { token: string } } }
>('clientFactures/removeBeneficiaireFromClientFacture', async (payload, { getState, rejectWithValue, dispatch }) => {
  try {
    const { auth } = getState();
    if (!auth.token) return rejectWithValue('Token manquant');

    const response = await axiosInstance.delete(`/client-factures/${payload.id}/beneficiaires/${payload.beneficiaireId}`, {
      headers: { Authorization: `Bearer ${auth.token}` },
    });

    if (response.data.success) {
      dispatch(fetchClientFactures());
      return { success: true, data: response.data.data };
    }
    return rejectWithValue('Échec suppression du bénéficiaire');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Assigner un utilisateur responsable
export const assignUserToClientFacture = createAsyncThunk<
  { success: boolean; data: ClientFacture },
  { id: string; userId: string },
  { state: { auth: { token: string } } }
>(
  'clientFactures/assignUserToClientFacture',
  async ({ id, userId }, { getState, rejectWithValue, dispatch }) => {
    try {
      const { auth } = getState();
      if (!auth.token) return rejectWithValue('Token manquant');

      const response = await axiosInstance.patch(
        `/client-factures/${id}/assign-user`,
        { userId },
        {
          headers: {
            Authorization: `Bearer ${auth.token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data.success) {
        // Recharge la liste complète pour avoir la version à jour
        dispatch(fetchClientFactures());
        return { success: true, data: response.data.data };
      }

      return rejectWithValue('Échec de l\'assignation de l\'utilisateur');
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
    }
  }
);

// Type du client facturé (lot 1 §2). N'envoie QUE `typeClient` : les autres champs viennent
// d'Odoo, et le backend répond 400 si on renvoie les coordonnées (email, telephone…).
export const updateTypeClientFacture = createAsyncThunk<
  { id: string; typeClient: TypeClient },
  { id: string; typeClient: TypeClient },
  { rejectValue: string }
>('clientFactures/updateTypeClient', async ({ id, typeClient }, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.patch(`/client-factures/${id}`, { typeClient });
    if (response.data.success) return { id, typeClient };
    return rejectWithValue(response.data.message || "Le type de client n'a pas pu être enregistré");
  } catch (error) {
    const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
    return rejectWithValue(message || "Le type de client n'a pas pu être enregistré");
  }
});

export const fetchClientFactureById = createAsyncThunk<
  ClientFactureDetail,
  string,
  { state: RootState }
>(
  'clientFactures/fetchById',
  async (id, { getState, rejectWithValue }) => {
    try {
      const { auth } = getState();
      if (!auth.token) return rejectWithValue('Token manquant');

      const response = await axiosInstance.get(`/client-factures/${id}`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      });

      if (response.data.success && response.data.data) {
        return response.data.data as ClientFactureDetail;
      }
      return rejectWithValue('Client facture non trouvé ou réponse invalide');
    } catch (error: any) {
      console.error("Erreur fetchClientFactureById :", error.response?.data || error.message);
      return rejectWithValue(
        error.response?.data?.message || 'Erreur lors de la récupération du client facture'
      );
    }
  }
);

export const fetchPreferencesBeneficiaire = createAsyncThunk<
  PreferenceItem[],
  string // clientBeneficiaireId
>(
  'clientFactures/fetchPreferences',
  async (clientBeneficiaireId, { rejectWithValue }) => {
    try {
      const res = await axiosInstance.get(
        `/service-specifique/preferences/${clientBeneficiaireId}`
      );
      if (!res.data.success) throw new Error('Erreur lors du chargement des préférences');
      return res.data.data as PreferenceItem[];
    } catch (err: any) {
      return rejectWithValue(err.message ?? 'Erreur inconnue');
    }
  }
);

const clientFacturesSlice = createSlice({
  name: 'clientFactures',
  initialState,
  reducers: {
    clearPreferences: (state) => {
      state.preferences = [];
      state.preferencesClientId = null;
      state.errorPreferences = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchClientFactures.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchClientFactures.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload.success) state.data = action.payload.data;
      })
      .addCase(fetchClientFactures.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchClientFacturesPaginated.pending, (state) => {
        state.listLoading = true;
        state.listError = null;
      })
      .addCase(fetchClientFacturesPaginated.fulfilled, (state, action) => {
        state.listLoading = false;
        state.listData = action.payload.data;
        state.listMeta = action.payload.meta;
      })
      .addCase(fetchClientFacturesPaginated.rejected, (state, action) => {
        state.listLoading = false;
        state.listError = action.payload as string;
      })
      .addCase(createClientFacture.pending, (state) => { state.loading = true; })
      .addCase(createClientFacture.fulfilled, (state) => { state.loading = false; })
      .addCase(createClientFacture.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(updateClientFacture.pending, (state) => { state.loading = true; })
      .addCase(updateClientFacture.fulfilled, (state) => { state.loading = false; })
      .addCase(updateClientFacture.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(activateClientFacture.pending, (state) => { state.loading = true; })
      .addCase(activateClientFacture.fulfilled, (state) => { state.loading = false; })
      .addCase(activateClientFacture.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(deactivateClientFacture.pending, (state) => { state.loading = true; })
      .addCase(deactivateClientFacture.fulfilled, (state) => { state.loading = false; })
      .addCase(deactivateClientFacture.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(deleteClientFacture.pending, (state) => { state.loading = true; })
      .addCase(deleteClientFacture.fulfilled, (state) => { state.loading = false; })
      .addCase(deleteClientFacture.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(addBeneficiaireToClientFacture.pending, (state) => { state.loading = true; })
      .addCase(addBeneficiaireToClientFacture.fulfilled, (state) => { state.loading = false; })
      .addCase(addBeneficiaireToClientFacture.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(removeBeneficiaireFromClientFacture.pending, (state) => { state.loading = true; })
      .addCase(removeBeneficiaireFromClientFacture.fulfilled, (state) => { state.loading = false; })
      .addCase(removeBeneficiaireFromClientFacture.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(assignUserToClientFacture.pending, (state) => {
        state.loading = true;
      })
      .addCase(assignUserToClientFacture.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(assignUserToClientFacture.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // fetchClientFactureById
      .addCase(updateTypeClientFacture.fulfilled, (state, action) => {
        const { id, typeClient } = action.payload;
        // Répercute le nouveau type partout où ce client est déjà chargé.
        for (const c of state.data) if (c.id === id) c.typeClient = typeClient;
        for (const c of state.listData) if (c.id === id) c.typeClient = typeClient;
        if (state.current?.id === id) state.current.typeClient = typeClient;
        if (state.currentDetail?.id === id) state.currentDetail.typeClient = typeClient;
      })
      .addCase(fetchClientFactureById.pending, (state) => {
        state.loadingDetail = true;
        state.errorDetail = null;
      })
      .addCase(fetchClientFactureById.fulfilled, (state, action) => {
        state.loadingDetail = false;
        state.currentDetail = action.payload;   // ← currentDetail
        state.current = action.payload;
      })
      .addCase(fetchClientFactureById.rejected, (state, action) => {
        state.loadingDetail = false;
        state.errorDetail = action.payload as string;
        state.currentDetail = null;
      })
      .addCase(fetchPreferencesBeneficiaire.pending, (state, action) => {
        state.loadingPreferences = true;
        state.errorPreferences = null;
        state.preferencesClientId = action.meta.arg;
      })
      .addCase(fetchPreferencesBeneficiaire.fulfilled, (state, action) => {
        state.loadingPreferences = false;
        state.preferences = action.payload;
      })
      .addCase(fetchPreferencesBeneficiaire.rejected, (state, action) => {
        state.loadingPreferences = false;
        state.errorPreferences = action.payload as string;
      });
  },
});

export const { clearPreferences } = clientFacturesSlice.actions;
export default clientFacturesSlice.reducer;