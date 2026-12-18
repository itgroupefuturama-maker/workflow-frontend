import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axiosInstance from '../../service/Axios';

/** Type de document d'une identité. OCI (Overseas Citizenship of India) n'est PAS un document de voyage :
 *  refusé à la réservation (DOCUMENT_NON_VOYAGE) et à la création d'une personne externe. */
export type TypeDocIdentite = 'LAISSE_PASSER' | 'PASSEPORT' | 'CIN' | 'OCI';
/** Types proposés dans les formulaires, dans l'ordre d'affichage */
export const TYPES_DOC_IDENTITE: TypeDocIdentite[] = ['PASSEPORT', 'LAISSE_PASSER', 'CIN', 'OCI'];
export const LIBELLE_TYPE_DOC: Record<TypeDocIdentite, string> = {
  PASSEPORT: 'Passeport', LAISSE_PASSER: 'Laissez-passer', CIN: 'CIN', OCI: 'OCI (Inde)',
};

export interface ClientBeneficiaireInfo {
  id: string;
  clientbeneficiaireId: string;  // ← minuscule maintenant
  prenom: string;
  nom: string;
  nationalite: string;
  clientType: 'ADULTE' | 'ENFANT' | 'BEBE' | 'JEUNE' | null; // ← peut être null
  typeDoc: TypeDocIdentite;
  referenceDoc: string;
  document: string | null;       // ← c'est la référence doc maintenant (pas un File)
  referenceCin?: string | null;
  dateDelivranceDoc: string;
  dateValiditeDoc: string;
  dateDelivranceCin?: string | null;
  dateValiditeCin?: string | null;
  dateNaissance?: string | null;
  /** 'M' | 'F' | 'X' (2026-12-14_SEXE_DELIVRANCE_FICHE_PASSAGER) */
  sexe?: string | null;
  whatsapp?: string | null;
  tel?: string | null;
  cin?: string | null;
  clientBeneficiaireFormId: string; // ← nouveau champ
  statut: string;
  createdAt: string;
  updatedAt: string;
  clientbeneficiaire?: {          // ← nouveau champ nested
    id: string;
    code: string;
    libelle: string;
    statut: string;
  };
  dossierCommunClient?: any[];
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FetchAllClientBeneficiaireInfosPaginatedParams {
  page: number;
  limit: number;
  search?: string;
  statut?: string;
  typeDoc?: string;
  clientType?: string;
  validite?: 'valide' | 'expire';
}

export interface ClientBeneficiaireInfosState {
  list: ClientBeneficiaireInfo[];    // Toutes les infos du bénéficiaire
  current?: ClientBeneficiaireInfo | null;  // Pour édition future
  loading: boolean;
  loadingList: boolean;
  error: string | null;
  // Liste paginée (écran PagePassport.tsx uniquement) — distincte de `list` ci-dessus,
  // qui reste alimentée par `fetchClientBeneficiaireInfos` (infos d'un seul bénéficiaire)
  // et lue par de nombreux autres écrans/modales (réservation, dossier commun, hôtel...).
  listData: ClientBeneficiaireInfo[];
  listMeta: PaginationMeta;
  listLoading: boolean;
  listError: string | null;
}

const initialState: ClientBeneficiaireInfosState = {
  list: [],
  current: null,
  loading: false,
  loadingList: false,
  error: null,
  listData: [],
  listMeta: { total: 0, page: 1, limit: 10, totalPages: 1 },
  listLoading: false,
  listError: null,
};

// Thunk : Récupérer toutes les infos d'un bénéficiaire
export const fetchClientBeneficiaireInfos = createAsyncThunk<
  ClientBeneficiaireInfo[],
  string, // clientbeneficiaireId
  { rejectValue: string }
>('clientBeneficiaireInfos/fetchByClient', async (clientbeneficiaireId, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.get(`/clientbeneficiaire-infos/clientbeneficiaire/${clientbeneficiaireId}`);
    if (response.data.success) {
      return response.data.data;
    }
    return rejectWithValue(response.data.message || 'Échec récupération');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Thunk : Créer (déjà corrigé avec multipart)
export const createClientBeneficiaireInfos = createAsyncThunk<
  { success: boolean; data: ClientBeneficiaireInfo },
  {
    clientbeneficiaireId: string;
    prenom: string;
    nom: string;
    nationalite: string;
    clientType: 'ADULTE' | 'ENFANT' | 'BEBE' | 'JEUNE';
    typeDoc: TypeDocIdentite;
    referenceDoc: string;
    referenceCin?: string;
    dateDelivranceDoc: string;
    dateValiditeDoc: string;
    dateDelivranceCin?: string;
    dateValiditeCin?: string;
    dateNaissance?: string;
    sexe?: string;
    whatsapp?: string;
    tel?: string;
    document?: File;
    cin?: File;
  },
  { rejectValue: string }
>('clientBeneficiaireInfos/create', async (payload, { rejectWithValue }) => {
  try {

    const formData = new FormData();
    formData.append('clientbeneficiaireId', payload.clientbeneficiaireId);
    formData.append('prenom', payload.prenom);
    formData.append('nom', payload.nom);
    formData.append('nationalite', payload.nationalite);
    formData.append('clientType', payload.clientType);
    formData.append('typeDoc', payload.typeDoc);
    formData.append('referenceDoc', payload.referenceDoc);
    if (payload.referenceCin) formData.append('referenceCin', payload.referenceCin);
    // Vides (CIN sans dates) : non envoyées
    if (payload.dateDelivranceDoc) formData.append('dateDelivranceDoc', payload.dateDelivranceDoc);
    if (payload.dateValiditeDoc) formData.append('dateValiditeDoc', payload.dateValiditeDoc);
    if (payload.dateNaissance) formData.append('dateNaissance', payload.dateNaissance);
    if (payload.sexe) formData.append('sexe', payload.sexe);
    if (payload.dateDelivranceCin) formData.append('dateDelivranceCin', payload.dateDelivranceCin);
    if (payload.dateValiditeCin) formData.append('dateValiditeCin', payload.dateValiditeCin);
    if (payload.whatsapp) formData.append('whatsapp', payload.whatsapp);
    if (payload.tel) formData.append('tel', payload.tel);
    if (payload.document) formData.append('document', payload.document);
    if (payload.cin) formData.append('cin', payload.cin);

    const response = await axiosInstance.post('/clientbeneficiaire-infos', formData, {
      headers: {
        'Content-Type': 'multipart/form-data', // ← Important, comme dans modeles
      },
    });

    if (response.data.success) {
      return { success: true, data: response.data.data };
    }
    return rejectWithValue(response.data.message || 'Échec création infos');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

export const updateClientBeneficiaireInfo = createAsyncThunk<
  { success: boolean; data: ClientBeneficiaireInfo },
  {
    id: string;
    prenom: string;
    nom: string;
    nationalite: string;
    clientType: 'ADULTE' | 'ENFANT' | 'BEBE' | 'JEUNE';
    typeDoc: TypeDocIdentite;
    referenceDoc: string;
    referenceCin?: string;
    dateDelivranceDoc: string;
    dateValiditeDoc: string;
    dateDelivranceCin?: string;
    dateValiditeCin?: string;
    dateNaissance?: string;
    sexe?: string;
    whatsapp?: string;
    tel?: string;
    document?: File;  // Nouveau fichier ou undefined (pas de suppression pour l'instant)
    cin?: File;
  },
  { rejectValue: string }
>('clientBeneficiaireInfos/update', async (payload, { rejectWithValue }) => {
  try {

    const formData = new FormData();
    formData.append('prenom', payload.prenom);
    formData.append('nom', payload.nom);
    formData.append('nationalite', payload.nationalite);
    formData.append('clientType', payload.clientType);
    formData.append('typeDoc', payload.typeDoc);
    formData.append('referenceDoc', payload.referenceDoc);
    if (payload.referenceCin) formData.append('referenceCin', payload.referenceCin);
    // Vides (CIN sans dates) : non envoyées
    if (payload.dateDelivranceDoc) formData.append('dateDelivranceDoc', payload.dateDelivranceDoc);
    if (payload.dateValiditeDoc) formData.append('dateValiditeDoc', payload.dateValiditeDoc);
    if (payload.dateNaissance) formData.append('dateNaissance', payload.dateNaissance);
    // Absent = inchangé, vide = effacé (2026-12-14_SEXE_DELIVRANCE_FICHE_PASSAGER_REPONSE §2)
    if (payload.sexe !== undefined) formData.append('sexe', payload.sexe);
    if (payload.dateDelivranceCin) formData.append('dateDelivranceCin', payload.dateDelivranceCin);
    if (payload.dateValiditeCin) formData.append('dateValiditeCin', payload.dateValiditeCin);
    if (payload.whatsapp) formData.append('whatsapp', payload.whatsapp);
    if (payload.tel) formData.append('tel', payload.tel);
    if (payload.document) formData.append('document', payload.document);
    if (payload.cin) formData.append('cin', payload.cin);

    const response = await axiosInstance.put(`/clientbeneficiaire-infos/${payload.id}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    if (response.data.success) {
      return { success: true, data: response.data.data };
    }
    return rejectWithValue(response.data.message || 'Échec mise à jour');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Thunk : Récupérer TOUS les infos (toutes bénéficiaires)
export const fetchAllClientBeneficiaireInfos = createAsyncThunk<
  ClientBeneficiaireInfo[],
  void,
  { rejectValue: string }
>('clientBeneficiaireInfos/fetchAll', async (_, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.get('/clientbeneficiaire-infos');
    if (response.data.success) {
      return response.data.data;
    }
    return rejectWithValue(response.data.message || 'Échec récupération');
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

// Thunk : Récupérer TOUTES les infos, paginé + recherche/filtres côté serveur
// (écran PagePassport.tsx uniquement)
export const fetchAllClientBeneficiaireInfosPaginated = createAsyncThunk<
  { data: ClientBeneficiaireInfo[]; meta: PaginationMeta },
  FetchAllClientBeneficiaireInfosPaginatedParams,
  { rejectValue: string }
>('clientBeneficiaireInfos/fetchAllPaginated', async (params, { rejectWithValue }) => {
  try {
    const response = await axiosInstance.get('/clientbeneficiaire-infos', { params });
    if (!response.data.success) {
      return rejectWithValue(response.data.message || 'Échec récupération');
    }
    // Mode paginé : response.data.data = { data: ClientBeneficiaireInfo[], meta: PaginationMeta }
    const payload = response.data.data;
    return { data: payload.data as ClientBeneficiaireInfo[], meta: payload.meta as PaginationMeta };
  } catch (error: any) {
    return rejectWithValue(error.response?.data?.message || 'Erreur réseau');
  }
});

const clientBeneficiaireInfosSlice = createSlice({
  name: 'clientBeneficiaireInfos',
  initialState,
  reducers: {
    clearCurrentInfo: (state) => {
      state.current = null;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch list
      .addCase(fetchClientBeneficiaireInfos.pending, (state) => {
        state.loadingList = true;
        state.error = null;
      })
      .addCase(fetchClientBeneficiaireInfos.fulfilled, (state, action) => {
        state.loadingList = false;
        state.list = action.payload;
      })
      .addCase(fetchClientBeneficiaireInfos.rejected, (state, action) => {
        state.loadingList = false;
        state.error = action.payload || 'Erreur';
      })
      .addCase(updateClientBeneficiaireInfo.pending, (state) => {
        state.loading = true;
        state.error = null;
        })
        .addCase(updateClientBeneficiaireInfo.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload.success) {
            const updated = action.payload.data;
            state.list = state.list.map(item => item.id === updated.id ? updated : item);
            state.current = updated;
        }
        })
        .addCase(updateClientBeneficiaireInfo.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
        })
      // Create
      .addCase(createClientBeneficiaireInfos.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createClientBeneficiaireInfos.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload.success) {
          state.list.push(action.payload.data); // Ajoute à la liste locale
          state.current = action.payload.data;
        }
      })
      .addCase(createClientBeneficiaireInfos.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchAllClientBeneficiaireInfos.pending, (state) => {
        state.loadingList = true;
        state.error = null;
      })
      .addCase(fetchAllClientBeneficiaireInfos.fulfilled, (state, action) => {
        state.loadingList = false;
        state.list = action.payload;
      })
      .addCase(fetchAllClientBeneficiaireInfos.rejected, (state, action) => {
        state.loadingList = false;
        state.error = action.payload || 'Erreur';
      })
      .addCase(fetchAllClientBeneficiaireInfosPaginated.pending, (state) => {
        state.listLoading = true;
        state.listError = null;
      })
      .addCase(fetchAllClientBeneficiaireInfosPaginated.fulfilled, (state, action) => {
        state.listLoading = false;
        state.listData = action.payload.data;
        state.listMeta = action.payload.meta;
      })
      .addCase(fetchAllClientBeneficiaireInfosPaginated.rejected, (state, action) => {
        state.listLoading = false;
        state.listError = action.payload || 'Erreur';
      });
  },
});

export const { clearCurrentInfo } = clientBeneficiaireInfosSlice.actions;
export default clientBeneficiaireInfosSlice.reducer;