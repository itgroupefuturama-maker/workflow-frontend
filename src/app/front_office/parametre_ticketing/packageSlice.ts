// Paramétrage des packages billet — FRONTEND_PROMPT_PACKAGE_BILLET_LOT1.md §2 et §3
// Chaque route sur un package ou un article renvoie le package complet (articles triés par ordre).
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from '../../../service/Axios';
import { messageErreurApi, type QualiteResume, type TypeArticlePackage } from '../packageTypes';

export const TYPES_PASSAGER = ['ADULTE', 'ENFANT', 'BEBE', 'JEUNE', 'CONJOINT'] as const;
export const CLASSES_VOL = ['ECONOMIE', 'PREMIUM', 'BUSINESS', 'FIRST'] as const;

export interface PackageArticle {
  id: string;
  packageId: string;
  type: TypeArticlePackage;
  libelle: string;
  ordre: number;
  quantiteParDefaut: number;
  obligatoire: boolean;
  role: string | null;
  qualiteAttendueId: string | null;
  qualiteAttendue: QualiteResume | null;
  typePassagerParDefaut: string | null;
  classeParDefaut: string | null;
  serviceSpecifiqueId: string | null;
  serviceSpecifique: { id: string; code?: string; libelle: string; type?: string | null } | null;
  odooProductId: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Package {
  id: string;
  code: string;
  libelle: string;
  description: string | null;
  actif: boolean;
  createdAt: string;
  updatedAt: string;
  articles: PackageArticle[];
}

/** Corps d'un article (création) ; en PATCH, seuls les champs à modifier, null vide un champ facultatif */
export interface ArticlePayload {
  type: TypeArticlePackage;
  libelle: string;
  ordre?: number;
  quantiteParDefaut?: number;
  obligatoire?: boolean;
  role?: string | null;
  qualiteAttendueId?: string | null;
  typePassagerParDefaut?: string | null;
  classeParDefaut?: string | null;
  serviceSpecifiqueId?: string | null;
  odooProductId?: string | null;
}

export interface CreatePackagePayload {
  code: string;
  libelle: string;
  description?: string | null;
  articles?: ArticlePayload[];
}

interface PackageState {
  items: Package[];
  loading: boolean;
  error: string | null;
}

const initialState: PackageState = { items: [], loading: false, error: null };

const unwrap = (res: { data?: { success?: boolean; message?: string; data?: unknown } }, fallback: string): Package => {
  if (!res.data?.success) throw new Error(res.data?.message || fallback);
  return res.data.data as Package;
};

/** Tous les packages (actifs et inactifs), articles inclus */
export const fetchPackages = createAsyncThunk('package/fetchAll', async (_, { rejectWithValue }) => {
  try {
    const res = await axios.get('/packages');
    if (!res.data?.success) throw new Error('Réponse serveur invalide');
    return res.data.data as Package[];
  } catch (err) {
    return rejectWithValue(messageErreurApi(err, 'Erreur lors du chargement des packages'));
  }
});

export const createPackage = createAsyncThunk('package/create', async (data: CreatePackagePayload, { rejectWithValue }) => {
  try {
    return unwrap(await axios.post('/packages', data), 'Échec de la création');
  } catch (err) {
    return rejectWithValue(messageErreurApi(err, 'Erreur lors de la création du package'));
  }
});

export const updatePackage = createAsyncThunk(
  'package/update',
  async ({ id, ...data }: { id: string; code?: string; libelle?: string; description?: string | null }, { rejectWithValue }) => {
    try {
      return unwrap(await axios.patch(`/packages/${id}`, data), 'Échec de la modification');
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, 'Erreur lors de la modification du package'));
    }
  }
);

export const setPackageActif = createAsyncThunk(
  'package/setActif',
  async ({ id, actif }: { id: string; actif: boolean }, { rejectWithValue }) => {
    try {
      return unwrap(await axios.patch(`/packages/${id}/${actif ? 'activer' : 'desactiver'}`), 'Échec');
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, 'Erreur lors du changement de statut'));
    }
  }
);

export const addPackageArticle = createAsyncThunk(
  'package/addArticle',
  async ({ packageId, article }: { packageId: string; article: ArticlePayload }, { rejectWithValue }) => {
    try {
      return unwrap(await axios.post(`/packages/${packageId}/articles`, article), "Échec de l'ajout");
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, "Erreur lors de l'ajout de l'article"));
    }
  }
);

export const updatePackageArticle = createAsyncThunk(
  'package/updateArticle',
  async (
    { packageId, articleId, article }: { packageId: string; articleId: string; article: Partial<ArticlePayload> },
    { rejectWithValue }
  ) => {
    try {
      return unwrap(await axios.patch(`/packages/${packageId}/articles/${articleId}`, article), 'Échec de la modification');
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, "Erreur lors de la modification de l'article"));
    }
  }
);

export const deletePackageArticle = createAsyncThunk(
  'package/deleteArticle',
  async ({ packageId, articleId }: { packageId: string; articleId: string }, { rejectWithValue }) => {
    try {
      return unwrap(await axios.delete(`/packages/${packageId}/articles/${articleId}`), 'Échec de la suppression');
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, "Erreur lors de la suppression de l'article"));
    }
  }
);

/** articleIds = TOUS les articles du package, dans le nouvel ordre */
export const reorderPackageArticles = createAsyncThunk(
  'package/reorderArticles',
  async ({ packageId, articleIds }: { packageId: string; articleIds: string[] }, { rejectWithValue }) => {
    try {
      return unwrap(await axios.put(`/packages/${packageId}/articles/ordre`, { articleIds }), 'Échec du réordonnancement');
    } catch (err) {
      return rejectWithValue(messageErreurApi(err, 'Erreur lors du réordonnancement'));
    }
  }
);

const trier = (p: Package): Package => ({ ...p, articles: [...(p.articles ?? [])].sort((a, b) => a.ordre - b.ordre) });

const upsert = (items: Package[], p: Package) => {
  const pkg = trier(p);
  const i = items.findIndex((x) => x.id === pkg.id);
  if (i >= 0) items[i] = pkg;
  else items.push(pkg);
  items.sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'));
};

const packageSlice = createSlice({
  name: 'package',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPackages.pending, (s) => { s.loading = true; s.error = null; })
      .addCase(fetchPackages.fulfilled, (s, a) => { s.loading = false; s.items = a.payload.map(trier); })
      .addCase(fetchPackages.rejected, (s, a) => { s.loading = false; s.error = a.payload as string; });
    for (const thunk of [createPackage, updatePackage, setPackageActif, addPackageArticle, updatePackageArticle, deletePackageArticle, reorderPackageArticles]) {
      builder.addCase(thunk.fulfilled, (s, a) => upsert(s.items, a.payload as Package));
    }
  },
});

export default packageSlice.reducer;
