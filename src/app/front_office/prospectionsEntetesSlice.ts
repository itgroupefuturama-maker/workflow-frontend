import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type {PayloadAction} from '@reduxjs/toolkit';
import axios from '../../service/Axios'; // ton instance axios configurée
import type { ChampsPackageEntete } from './packageTypes';

// ────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────
interface Fournisseur {
  id: string;
  code: string;
  libelle: string;
  // ... autres champs si besoin
}

interface Prestation {
  id: string;
  numeroDos: string;
  status: string;
  // ...
}

export interface ProspectionEntete extends ChampsPackageEntete {
  id: string;
  prestationId: string;
  numeroEntete: string;
  fournisseurId: string;
  credit: string;           // ex: "CREDIT_15"
  typeVol: string;          // ex: "LONG_COURRIER"
  commissionPropose: number;
  commissionAppliquer: number;
  /** true si la commission a changé après la création de l'en-tête (badge + historique) */
  commissionModifiee?: boolean;
  createdAt: string;
  updatedAt: string;
  prestation: Prestation;
  fournisseur: Fournisseur;
  prospectionLigne: any[];  // tableau vide pour l'instant
}

interface ProspectionEntetesState {
  items: ProspectionEntete[];
  loading: boolean;
  error: string | null;
}

export interface UpdateEntetePayload {
  id: string;
  prestationId: string;
  fournisseurId: string;
  credit: string;
  typeVol: string;
  commissionPropose: number;
  commissionAppliquer: number;
  /** Obligatoire (≥ 10 caractères) si un devis ou un billet utilise déjà la commission */
  motifModificationCommission?: string;
}

export interface CreateEntetePayload {
  prestationId: string;
  fournisseurId: string;
  credit: string;
  typeVol: string;
}

// ────────────────────────────────────────────────
// Thunk
// ────────────────────────────────────────────────
export const fetchProspectionEntetes = createAsyncThunk(
  'prospectionsEntetes/fetchByPrestation',
  async (prestationId: string, { rejectWithValue }) => {
    try {
      const response = await axios.get(`/prospections/entetes/prestation/${prestationId}`);
      return response.data.data as ProspectionEntete[];
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.message || 'Erreur lors du chargement des entêtes');
    }
  }
);

// Thunk : un seul en-tête par id (page détail ouverte directement, ex. après un F5)
export const fetchProspectionEnteteById = createAsyncThunk(
  'prospectionsEntetes/fetchById',
  async (enteteId: string, { rejectWithValue }) => {
    try {
      const response = await axios.get(`/prospections/entetes/${enteteId}`);
      return response.data.data as ProspectionEntete;
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.message || "Erreur lors du chargement de l'en-tête");
    }
  }
);

// Thunk UPDATE
export const updateProspectionEntete = createAsyncThunk(
  'prospectionsEntetes/updateEntete',
  async (data: UpdateEntetePayload, { rejectWithValue }) => {
    try {
      const { id, ...body } = data;
      const response = await axios.put(`/prospections/entetes/${id}`, body);
      return response.data.data as ProspectionEntete; // ou juste l'id si le serveur renvoie peu
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors de la mise à jour de l’entête'
      );
    }
  }
);

// Thunk CREATE
export const createProspectionEntete = createAsyncThunk(
  'prospectionsEntetes/createEntete',
  async (data: CreateEntetePayload, { rejectWithValue }) => {
    try {
      const response = await axios.post('/prospections/entetes', data);
      return response.data.data as ProspectionEntete; // on attend que le serveur renvoie l'entête créé
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors de la création de l’entête'
      );
    }
  }
);

// ────────────────────────────────────────────────
// Slice
// ────────────────────────────────────────────────
const initialState: ProspectionEntetesState = {
  items: [],
  loading: false,
  error: null,
};

const prospectionsEntetesSlice = createSlice({
  name: 'prospectionsEntetes',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
        // Ajoute ou remplace l'en-tête dans la liste, sans toucher aux autres
        .addCase(fetchProspectionEnteteById.fulfilled, (state, action: PayloadAction<ProspectionEntete>) => {
            if (!action.payload?.id) return;
            const i = state.items.findIndex((e) => e.id === action.payload.id);
            if (i >= 0) state.items[i] = { ...state.items[i], ...action.payload };
            else state.items.push(action.payload);
        })
        .addCase(fetchProspectionEntetes.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(fetchProspectionEntetes.fulfilled, (state, action: PayloadAction<ProspectionEntete[]>) => {
            state.loading = false;
            state.items = action.payload;
        })
        .addCase(fetchProspectionEntetes.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload as string;
        })
        .addCase(updateProspectionEntete.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(updateProspectionEntete.fulfilled, (state, action: PayloadAction<ProspectionEntete>) => {
            state.loading = false;
            // Mise à jour optimiste : on remplace l'élément dans la liste
            const index = state.items.findIndex((item) => item.id === action.payload.id);
            if (index !== -1) {
                state.items[index] = action.payload;
            }
        })
        .addCase(updateProspectionEntete.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload as string;
        })
        .addCase(createProspectionEntete.pending, (state) => {
            state.loading = true;
            state.error = null;
        })
        .addCase(createProspectionEntete.fulfilled, (state, action: PayloadAction<ProspectionEntete>) => {
            state.loading = false;
            state.items.push(action.payload); // ajout optimiste
        })
        .addCase(createProspectionEntete.rejected, (state, action) => {
            state.loading = false;
            state.error = action.payload as string;
        });
  },
});

export default prospectionsEntetesSlice.reducer;