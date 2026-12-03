import { configureStore} from '@reduxjs/toolkit'; 
import type { ThunkDispatch, Action }from '@reduxjs/toolkit'; 
import authReducer from './authSlice';

// UI
import uiReducer from './uiSlice';
import demandeClientReducer from './front_office/parametre_specification/demandeClientSlice';
import demandeClientAttributReducer from './front_office/parametre_specification/demandeClientAttributSlice';

import privilegesReducer from './back_office/privilegesSlice';
import { combineReducers } from 'redux';
import { persistStore, persistReducer, createTransform } from 'redux-persist';
import type { PersistConfig } from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import profilesReducer from './back_office/profilesSlice';
import autorisationsReducer from './back_office/autorisationsSlice';
import usersReducer from './back_office/usersSlice';
import transactionTypesReducer from './back_office/transactionTypesSlice';
import transactionsReducer from './back_office/transactionsSlice';
import modulesReducer from './back_office/modulesSlice';
import modelesReducer from './back_office/modelesSlice';
import commissionsReducer from './back_office/commissionsSlice';
import numerotationReducer from './back_office/numerotationSlice';
import milesReducer from './back_office/milesSlice';
import piecesReducer from './back_office/piecesSlice';
import clientBeneficiairesReducer from './back_office/clientBeneficiairesSlice';
import clientFacturesReducer from './back_office/clientFacturesSlice';
import devisTransactionsReducer from './back_office/devisTransactionsSlice';
import categoriesReducer from './back_office/categoriesSlice';
import sousCategoriesReducer from './back_office/sousCategoriesSlice';
import articlesReducer from './back_office/articlesSlice';
import fournisseursReducer from './back_office/fournisseursSlice';

// Portail-client
import clientBeneficiaireInfosReducer from './portail_client/clientBeneficiaireInfosSlice';

// Front-Office
import dossierCommunReducer from './front_office/dossierCommunSlice';
import devisPrestationReducer from './front_office/devisPrestationSlice';
import todosReducer from './front_office/todosSlice';
import prospectionsEntetesReducer from './front_office/prospectionsEntetesSlice';
import prospectionsLignesReducer from './front_office/prospectionsLignesSlice';
import serviceSpecifiqueReducer from './front_office/parametre_ticketing/serviceSpecifiqueSlice';
import packageReducer from './front_office/parametre_ticketing/packageSlice';
import qualiteReducer from './front_office/parametre_ticketing/qualiteSlice';
import devisReducer from './front_office/devisSlice';
import billetLigneReducer from './front_office/billetLigneSlice';
import exigenceReducer from './front_office/parametre_ticketing/exigenceSlice';
import destinationReducer from './front_office/parametre_ticketing/destinationSlice';
import paysReducer from './front_office/parametre_ticketing/paysSlice';
import itineraireReducer from './front_office/parametre_ticketing/itineraireSlice';
import associationsPaysVoyageReducer from './front_office/parametre_ticketing/associationsPaysVoyageSlice';
import billetReducer from './front_office/billetSlice';
import suiviReducer from './front_office/suiviSlice';
import commentaireReducer from './front_office/commentaireSlice';
import etatVenteReducer from './front_office/etatVenteSlice';
import etatAnnulationReducer from './front_office/etatAnnulationSlice';
import etatMensuelDestinationReducer from './front_office/etatMensuelDestinationSlice';
import raisonAnnulationReducer from './front_office/parametre_ticketing/raisonAnnulationSlice';
import attestationEnteteReducer from './front_office/parametre_attestation/attestationEnteteSlice';
import plateformeReducer from './front_office/parametre_hotel/plateformeSlice';
import typeChambreReducer from './front_office/parametre_hotel/typeChambreSlice';
import hotelProspectionReducer from './front_office/parametre_hotel/hotelProspectionEnteteSlice';
import hotelReservationEnteteReducer from './front_office/parametre_hotel/hotelReservationEnteteSlice';
import fournisseurCommentaireReducer from './front_office/fournisseurCommentaire/fournisseurCommentaireSlice';
import attestationParamsReducer from './front_office/parametre_attestation/attestationParamsSlice';
import hotelDevisReducer from './front_office/parametre_hotel/hotelDevisSlice';
import visaTypeReducer from './front_office/parametre_visa/visaTypeSlice';
import visaDureeReducer from './front_office/parametre_visa/visaDureeSlice';
import visaEntreeReducer from './front_office/parametre_visa/visaEntreeSlice';
import visaParamReducer from './front_office/parametre_visa/visaParamSlice';
import visaDocParamsReducer from './front_office/parametre_visa/visaDocParamsSlice';
import visaDocReducer from './front_office/parametre_visa/visaDocSlice';
import visaConsultatReducer from './front_office/parametre_visa/visaConsultatSlice';
import visaProspectionEnteteReducer from './front_office/parametre_visa/prospectionEnteteVisaSlice';
import visaDevisReducer from './front_office/parametre_visa/visaDevisSlice';
import visaEnteteReducer from './front_office/parametre_visa/visaEnteteSlice';
import visaEnteteDetailReducer from './front_office/parametre_visa/visaEnteteDetailSlice';
import passagerDetailReducer from './front_office/parametre_visa/passagerDetailSlice';
import assuranceParamsReducer from './front_office/parametre_assurance/assuranceParamsSlice';
import assuranceProspectionReducer from './front_office/parametre_assurance/assuranceProspectionSlice';
import assuranceEnteteReducer from './front_office/parametre_assurance/assuranceEnteteSlice';
import assuranceEnteteDetailReducer from './front_office/parametre_assurance/assuranceEnteteDetailSlice';
import clientBeneficiaireDetailReducer from './front_office/parametre_baseDonnee/clientBeneficiaireDetailSlice';
import userReducer from './front_office/parametre_utilisateur/userSlice';
import deviseReducer from './front_office/parametre-global/deviseSlice';
import clientFormReducer from './portail_client/clientFormSlice';
import savSondageReducer from './front_office/parametre_sav/savSondageSlice';
import savRappelReducer from './front_office/parametre_sav/savRappelSlice';
import savParamsReducer from './front_office/parametre_sav/savParamsSlice';
import annivParamsReducer from './front_office/paramatre_anniversaire/annivParamsSlice';
import annivClientsReducer from './front_office/paramatre_anniversaire/annivClientsSlice';
import milesTransactionReducer from './front_office/paramatre_anniversaire/milesTransactionSlice';
import compagnieClientsReducer from './front_office/parametre_miles_compagnie/compagnieClientsSlice';
import passagerListeReducer from './front_office/parametre_liste_passager/passagerListeSlice';
import clientMilesReducer from './front_office/parametre_client_beneficiaire/clientMilesSlice';
import clientProfilageReducer from './front_office/parametre_baseDonnee/clientProfilageSlice';
import knowledgeBaseReducer from './front_office/parametre_base_connaissance/knowledgeBaseSlice';
import controleReducer from './front_office/parametre_controle/controleSlice';
import dashboardReducer from './front_office/parametre_dashboard/dashboardSlice';
import clientPanelReducer from './front_office/clientPanelSlice';

import {
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';

const appReducer = combineReducers({
  auth: authReducer,

  ui: uiReducer,
  demandeClient: demandeClientReducer,
  demandeClientAttribut: demandeClientAttributReducer,

  user: userReducer,

  // Back-Office
  privileges: privilegesReducer,
  profiles: profilesReducer,
  autorisations: autorisationsReducer,
  users: usersReducer,
  transactionTypes: transactionTypesReducer,
  transactions: transactionsReducer,
  modules: modulesReducer,
  modeles: modelesReducer,
  commissions: commissionsReducer,
  numerotation: numerotationReducer,
  miles: milesReducer,
  pieces: piecesReducer,
  clientBeneficiaires: clientBeneficiairesReducer,
  clientFactures: clientFacturesReducer,
  devisTransactions: devisTransactionsReducer,
  categories: categoriesReducer,
  sousCategories: sousCategoriesReducer,
  articles: articlesReducer,
  fournisseurs: fournisseursReducer,

  // Front-Office
  dossierCommun: dossierCommunReducer,
  devisPrestation: devisPrestationReducer,
  todos: todosReducer,
  prospectionsEntetes: prospectionsEntetesReducer,
  prospectionsLignes: prospectionsLignesReducer,
  serviceSpecifique: serviceSpecifiqueReducer,
  package: packageReducer,
  qualite: qualiteReducer,
  devis: devisReducer,
  billetLigne: billetLigneReducer,
  exigence: exigenceReducer,
  destination: destinationReducer,
  pays: paysReducer,
  itineraire: itineraireReducer,
  associationsPaysVoyage: associationsPaysVoyageReducer,
  billet: billetReducer,
  suivi: suiviReducer,
  commentaire: commentaireReducer,
  etatVente: etatVenteReducer,
  etatAnnulation: etatAnnulationReducer,
  etatMensuelDestination: etatMensuelDestinationReducer,
  raisonAnnulation: raisonAnnulationReducer,
  attestationEntete: attestationEnteteReducer,
  plateforme: plateformeReducer,
  typeChambre: typeChambreReducer,
  hotelProspectionEntete: hotelProspectionReducer,
  hotelReservationEntete: hotelReservationEnteteReducer,
  fournisseurCommentaire: fournisseurCommentaireReducer,
  attestationParams: attestationParamsReducer,
  hotelDevis: hotelDevisReducer,

  visaType: visaTypeReducer,
  visaDuree: visaDureeReducer,
  visaEntree: visaEntreeReducer,
  visaParam: visaParamReducer,
  visaDocParams: visaDocParamsReducer,
  visaDoc: visaDocReducer,
  visaConsultat: visaConsultatReducer,
  visaProspectionEntete: visaProspectionEnteteReducer,
  visaDevis: visaDevisReducer,
  visaEntete: visaEnteteReducer,
  visaEnteteDetail: visaEnteteDetailReducer,
  passagerDetail: passagerDetailReducer,


  assuranceParams: assuranceParamsReducer,
  assuranceProspection: assuranceProspectionReducer,
  assuranceEntete: assuranceEnteteReducer,
  assuranceEnteteDetail: assuranceEnteteDetailReducer,

  clientBeneficiaireDetail: clientBeneficiaireDetailReducer,
  devise: deviseReducer,

  // Portail-client
  clientBeneficiaireInfos: clientBeneficiaireInfosReducer,
  clientForm: clientFormReducer,

  // SAV
  savSondage: savSondageReducer,
  savRappel:  savRappelReducer,
  savParams: savParamsReducer,

  // Anniversaire
  annivClients: annivClientsReducer,
  annivParams:  annivParamsReducer,
  milesTransaction: milesTransactionReducer,

  // Miles Compagnie client
  compagnieClients: compagnieClientsReducer,

  // Passager Liste
  passagerListe: passagerListeReducer,

  // Miles Client
  clientMiles: clientMilesReducer,

  // Client Profilage
  clientProfilage: clientProfilageReducer,

  // Paramètre Base Connaissance
  knowledgeBase: knowledgeBaseReducer,

  // Paramètre Contrôle
  controle: controleReducer,

  // Paramètre Dashboard
  dashboard: dashboardReducer,
  clientPanel: clientPanelReducer,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rootReducer = (state: any, action: any) => {
  if (action.type === 'RESET_APP') {
    state = undefined;
  }
  return appReducer(state, action);
};

// Le `token` d'auth ne doit jamais être écrit sur disque (localStorage), même via redux-persist —
// sinon on ne fait que déplacer le problème XSS (voir PRODUCTION_CHECKLIST.md, "Sécurité des
// tokens d'auth"). `user`/`isAuthenticated` restent persistés normalement pour éviter un flash
// "déconnecté" au rechargement ; `token` est explicitement omis à l'écriture et remis à `null` à
// la lecture (rehydratation) — il est ensuite regénéré en mémoire via /auth/refresh (cookie
// httpOnly), voir ProtectedRoute.tsx.
const authTransform = createTransform<any, any>(
  (inboundState, key) => {
    if (key !== 'auth') return inboundState;
    const { token, ...rest } = inboundState;
    return rest;
  },
  (outboundState, key) => {
    if (key !== 'auth') return outboundState;
    return { ...outboundState, token: null };
  },
  { whitelist: ['auth'] }
);

// Seules ces slices survivent à un rechargement (F5) : la session, le dossier actif et les
// préférences d'affichage. Tout le reste est rechargé depuis l'API par les pages / AppLoader.
// Avant : tout l'état (~86 slices, 1,6 Mo) était réécrit dans le localStorage à chaque action.
const PERSISTED_SLICES = ['auth', 'dossierCommun', 'ui'] as const;

const persistConfig: PersistConfig<ReturnType<typeof appReducer>> = {
  key: 'root',
  storage,
  version: 2,
  whitelist: [...PERSISTED_SLICES],
  transforms: [authTransform],
  // Nettoie une ancienne sauvegarde complète (version < 2) : on ne réhydrate que les slices utiles.
  migrate: (state: any) => {
    if (!state) return Promise.resolve(state);
    const kept: any = { _persist: state._persist };
    PERSISTED_SLICES.forEach((k) => { if (k in state) kept[k] = state[k]; });
    return Promise.resolve(kept);
  },
};

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export const persistor = persistStore(store);

// Types pour TypeScript (infère l'état global)
export type RootState = ReturnType<typeof store.getState>;

// Étendu pour supporter les thunks (fix l'erreur dispatch)
export type AppDispatch = ThunkDispatch<RootState, unknown, Action> & typeof store.dispatch;