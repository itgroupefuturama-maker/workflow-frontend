// Qualités des bénéficiaires (Médecin, Infirmier…) — FRONTEND_PROMPT_PACKAGE_BILLET_LOT1.md §1
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from '../../../service/Axios';
import { messageErreurApi } from '../packageTypes';

export interface Qualite {
  id: string;
  libelle: string;
  actif: boolean;
  createdAt: string;
  updatedAt: string;
}

interface QualiteState {
  items: Qualite[];
  loading: boolean;
  error: string | null;
}

const initialState: QualiteState = { items: [], loading: false, error: null };

/** Toutes les qualités (actives et inactives) ; filtrer à l'écran si besoin */
export const fetchQualites = createAsyncThunk('qualite/fetchAll', async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get('/qualites');
    if (!res.data?.success) throw new Error('Réponse serveur invalide');
    return res.data.data as Qualite[];
  } catch (err) {
    return rejectWithValue(messageErreurApi(err, 'Erreur lors du chargement des qualités'));
  }
});

export const createQualite = createAsyncThunk('qualite/create', async (libelle: string, { rejectWithValue }) => {
  try {
    const res = await axios.post('/qualites', { libelle });
    if (!res.data?.success) throw new Error(res.data?.message || 'Échec de la création');
    return res.data.data as Qualite;
  } catch (err) {
    return rejectWithValue(messageErreurApi(err, 'Erreur lors de la création de la qualité'));
  }
});

export const updateQualite = createAsyncThunk(
  'qualite/update',
  async ({ id, libelle }: { id: string; libelle: string }, { rejectWithValue }) => {
    try {
      const res = await axios.patch(`/qualites/${id}`, { libelle });
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec de la modification');
      return res.data.data as Qualite;
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, 'Erreur lors de la modification de la qualité'));
    }
  }
);

export const setQualiteActif = createAsyncThunk(
  'qualite/setActif',
  async ({ id, actif }: { id: string; actif: boolean }, { rejectWithValue }) => {
    try {
      const res = await axios.patch(`/qualites/${id}/${actif ? 'activer' : 'desactiver'}`);
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec');
      return res.data.data as Qualite;
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, 'Erreur lors du changement de statut'));
    }
  }
);

const upsert = (items: Qualite[], q: Qualite) => {
  const i = items.findIndex((x) => x.id === q.id);
  if (i >= 0) items[i] = q;
  else items.push(q);
  items.sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'));
};

const qualiteSlice = createSlice({
  name: 'qualite',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchQualites.pending, (s) => { s.loading = true; s.error = null; })
      .addCase(fetchQualites.fulfilled, (s, a) => { s.loading = false; s.items = a.payload; })
      .addCase(fetchQualites.rejected, (s, a) => { s.loading = false; s.error = a.payload as string; })
      .addCase(createQualite.fulfilled, (s, a) => upsert(s.items, a.payload))
      .addCase(updateQualite.fulfilled, (s, a) => upsert(s.items, a.payload))
      .addCase(setQualiteActif.fulfilled, (s, a) => upsert(s.items, a.payload));
  },
});

export default qualiteSlice.reducer;
