// Panneau « Fiche client » à droite de l'écran (PLAN_FICHE_CLIENT.md, étapes 1 et 2).
// État volontairement séparé de `clientFactures` : le panneau ne doit pas écraser le
// `currentDetail` lu par BeneficiaireListPageForClientFacture.tsx dans les dossiers.
import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import axiosInstance from '../../service/Axios';
import { fetchClientFactureById, updateTypeClientFacture, type ClientFactureDetail } from '../back_office/clientFacturesSlice';
import type { ClientFactureMajEvent } from '../../service/notifications';
import type { RootState } from '../store';

interface ClientPanelState {
  open: boolean;
  clientFactureId: string | null;
  // Bénéficiaire affiché à la place d'un facturé (FRONTEND_PROMPT_NOTES_BENEFICIAIRE_DIRECT.md).
  // Exclusif avec clientFactureId : au plus un des deux est renseigné.
  // Son détail est chargé par BeneficiaireResume (état local), pas par ce slice.
  beneficiaireId: string | null;
  detail: ClientFactureDetail | null;
  loadingDetail: boolean;
  errorDetail: string | null;
  // Étape 4 : le client facturé du dossier ouvert a-t-il une note ALERTE épinglée ?
  // (point rouge sur le bouton « Fiche client » de l'AppBar)
  alerteClientDossier: boolean;
  // Panneau fixé : il prend la partie droite de la page (plus de superposition).
  // Préférence de l'agent, mémorisée dans le navigateur.
  fixe: boolean;
}

const CLE_FIXE = 'ficheClient.fixe';
const lireFixe = () => {
  try { return localStorage.getItem(CLE_FIXE) === '1'; } catch { return false; }
};
const ecrireFixe = (v: boolean) => {
  try { localStorage.setItem(CLE_FIXE, v ? '1' : '0'); } catch { /* stockage indisponible : préférence non mémorisée */ }
};

const initialState: ClientPanelState = {
  open: false,
  clientFactureId: null,
  beneficiaireId: null,
  detail: null,
  loadingDetail: false,
  errorDetail: null,
  alerteClientDossier: false,
  fixe: lireFixe(),
};

export const fetchPanelClientFacture = createAsyncThunk<ClientFactureDetail, string>(
  'clientPanel/fetchClientFacture',
  async (id, { rejectWithValue }) => {
    try {
      const res = await axiosInstance.get(`/client-factures/${id}`);
      if (res.data.success && res.data.data) return res.data.data as ClientFactureDetail;
      return rejectWithValue('Client facturé introuvable');
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
      return rejectWithValue(message || 'Erreur lors du chargement du client');
    }
  },
);

// Client facturé modifié dans Odoo (socket `client-facture:maj`) : recharge les fiches de ce client
// déjà chargées (panneau + fiche du dossier ouvert). Le crédit est rechargé par useCreditClient.
// Rien à recharger si seule la limite de crédit a changé (`champsModifies` vide).
export const rafraichirClientFactureModifie = createAsyncThunk<void, ClientFactureMajEvent, { state: RootState }>(
  'clientPanel/rafraichirClientFactureModifie',
  async (e, { getState, dispatch }) => {
    if (!e?.clientFactureId || !e.champsModifies?.length) return;
    const state = getState();
    if (state.clientPanel.detail?.id === e.clientFactureId) dispatch(fetchPanelClientFacture(e.clientFactureId));
    if (state.clientFactures.currentDetail?.id === e.clientFactureId) dispatch(fetchClientFactureById(e.clientFactureId));
  },
);

const clientPanelSlice = createSlice({
  name: 'clientPanel',
  initialState,
  reducers: {
    openClientPanel: (state) => { state.open = true; },
    closeClientPanel: (state) => { state.open = false; },
    toggleClientPanel: (state) => { state.open = !state.open; },
    // Sélectionne un client facturé (null = revenir à la recherche).
    selectPanelClientFacture: (state, action: PayloadAction<string | null>) => {
      state.clientFactureId = action.payload;
      state.beneficiaireId = null;
      state.errorDetail = null;
      if (!action.payload) state.detail = null;
    },
    setAlerteClientDossier: (state, action: PayloadAction<boolean>) => {
      state.alerteClientDossier = action.payload;
    },
    toggleClientPanelFixe: (state) => {
      state.fixe = !state.fixe;
      ecrireFixe(state.fixe);
    },
    // Ouvre le panneau directement sur un client (ex. depuis la page Notes clients).
    ouvrirClientPanelSur: (state, action: PayloadAction<string>) => {
      state.open = true;
      state.clientFactureId = action.payload;
      state.beneficiaireId = null;
      state.errorDetail = null;
    },
    // Sélectionne un bénéficiaire (null = revenir à la recherche).
    selectPanelBeneficiaire: (state, action: PayloadAction<string | null>) => {
      state.beneficiaireId = action.payload;
      state.clientFactureId = null;
      state.detail = null;
      state.errorDetail = null;
    },
    // Ouvre le panneau directement sur un bénéficiaire (ex. depuis la page Notes clients).
    ouvrirClientPanelSurBeneficiaire: (state, action: PayloadAction<string>) => {
      state.open = true;
      state.beneficiaireId = action.payload;
      state.clientFactureId = null;
      state.detail = null;
      state.errorDetail = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Type modifié dans le paramétrage : le panneau suit sans rechargement.
      .addCase(updateTypeClientFacture.fulfilled, (state, action) => {
        if (state.detail?.id === action.payload.id) state.detail.typeClient = action.payload.typeClient;
      })
      .addCase(fetchPanelClientFacture.pending, (state) => {
        state.loadingDetail = true;
        state.errorDetail = null;
      })
      .addCase(fetchPanelClientFacture.fulfilled, (state, action) => {
        state.loadingDetail = false;
        // Ignore une réponse arrivée après qu'on a choisi un autre client.
        if (action.meta.arg === state.clientFactureId) state.detail = action.payload;
      })
      .addCase(fetchPanelClientFacture.rejected, (state, action) => {
        state.loadingDetail = false;
        if (action.meta.arg === state.clientFactureId) {
          state.detail = null;
          state.errorDetail = (action.payload as string) ?? 'Erreur inconnue';
        }
      });
  },
});

export const {
  openClientPanel,
  closeClientPanel,
  toggleClientPanel,
  selectPanelClientFacture,
  setAlerteClientDossier,
  toggleClientPanelFixe,
  ouvrirClientPanelSur,
  selectPanelBeneficiaire,
  ouvrirClientPanelSurBeneficiaire,
} = clientPanelSlice.actions;
export default clientPanelSlice.reducer;
