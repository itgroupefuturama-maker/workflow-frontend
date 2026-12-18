import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import io, { Socket } from 'socket.io-client';
import AppBar from '../components/AppBar'; // ton AppBar actuelle
import { toast } from '../components/Toast/toast';
import { fetchDossiersCommuns } from '../app/front_office/dossierCommunSlice';
import { fetchPrivileges } from '../app/back_office/privilegesSlice';
import { fetchProfiles } from '../app/back_office/profilesSlice';
import { fetchAutorisations } from '../app/back_office/autorisationsSlice';
import { fetchUsers } from '../app/back_office/usersSlice';
import { fetchTransactionTypes } from '../app/back_office/transactionTypesSlice';
import { fetchTransactions } from '../app/back_office/transactionsSlice';
import { fetchModules } from '../app/back_office/modulesSlice';
import { fetchModeles} from '../app/back_office/modelesSlice';
import { fetchCommissions } from '../app/back_office/commissionsSlice';
import { fetchDossiers } from '../app/back_office/numerotationSlice';
import { fetchMiles } from '../app/back_office/milesSlice';
import { fetchPieces } from '../app/back_office/piecesSlice';
import { fetchClientBeneficiaires } from '../app/back_office/clientBeneficiairesSlice';
import { fetchDevisTransactions } from '../app/back_office/devisTransactionsSlice';
import { fetchClientFactures } from '../app/back_office/clientFacturesSlice';
import { rafraichirClientFactureModifie } from '../app/front_office/clientPanelSlice';
import { fetchArticles } from '../app/back_office/articlesSlice';
import { fetchFournisseurs } from '../app/back_office/fournisseursSlice';
import { store } from '../app/store';
import type { RootState, AppDispatch } from '../app/store';
import { setSocketConnected, notificationReceived } from '../app/uiSlice';
import { EVENEMENT_BENEFICIAIRES_MODIFIES, emitNotification, emitClientFactureMaj, onClientFactureMaj, type ClientFactureMajEvent } from '../service/notifications';
import PageLoader from '../components/PageLoader';
import { SOCKET_URL } from '../service/env';
import { appliquerParametresAgence, chargerParametresAgence, type ParametresAgence } from '../app/parametresAgence';

const useAppDispatch = () => useDispatch<AppDispatch>();

export default function ParametreLayout() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state: RootState) => state.auth);

  // true dès qu'une coupure a été détectée — sert à distinguer la connexion initiale
  // (silencieuse) d'une reconnexion après coupure (qui déclenche le toast ci-dessous).
  const wasDisconnected = useRef(false);

  // Gestion du socket global
  // Bénéficiaire créé ou lié dans cet onglet : fiches du client chargées (panneau, dossier) rechargées sans F5
  useEffect(() => onClientFactureMaj((e) => {
    if (e.evenement === EVENEMENT_BENEFICIAIRES_MODIFIES) dispatch(rafraichirClientFactureModifie(e));
  }), [dispatch]);

  useEffect(() => {
    if (!token || !user?.id) return;

    // Paramètres de l'agence (en-têtes PDF, exports, notifications) : lus une fois par session
    void chargerParametresAgence();

    const socket: Socket = io(SOCKET_URL, {
      transports: ['websocket'],
      autoConnect: true,
      reconnection: true,
      // Pas de reconnectionAttempts : Socket.io retente indéfiniment (défaut = Infinity).
      // Avec un plafond fini, le client abandonnait après ~15-20s et restait bloqué en
      // "Hors ligne" si le serveur mettait plus longtemps à revenir (nécessitait un F5).
      reconnectionDelay: 3000,
      reconnectionDelayMax: 10000,
      // Fonction plutôt qu'objet statique : chaque tentative de connexion/reconnexion
      // (y compris la reconnexion automatique interne de Socket.io) relit le token
      // courant dans le store, au lieu de renvoyer celui figé à la création du socket.
      auth: (cb) => cb({ token: store.getState().auth.token }),
    });

    // Indicateur "hors ligne" (AppBar) — reflète l'état réel de la connexion socket,
    // y compris les coupures/reprises réseau après la connexion initiale.
    socket.on('connect', () => {
      dispatch(setSocketConnected(true));
      if (wasDisconnected.current) {
        toast.success('Connexion au serveur rétablie.');
        wasDisconnected.current = false;
      }
    });
    socket.on('disconnect', () => {
      dispatch(setSocketConnected(false));
      wasDisconnected.current = true;
    });
    socket.on('connect_error', () => {
      dispatch(setSocketConnected(false));
      wasDisconnected.current = true;
    });

    // Écoute l'événement 'notification' (cloche AppBar, voir FRONTEND_PROMPT_REASSIGNATION_COLAB.md)
    socket.on('notification', (data: any) => {
      if (
        data.entityType === 'NOTIFICATION' &&
        data.action === 'CREATE' &&
        data.receiverId === user.id
      ) {
        // Nouveau format : notification complète jointe → ajout direct dans la cloche
        if (data.notification) emitNotification(data.notification);
        else dispatch(notificationReceived());

        // Optionnel : refresh des données concernées
        if (data.payload?.relatedEntity === 'DOSSIER_COMMUN') {
          dispatch(fetchDossiersCommuns());
        }
        // Tu peux ajouter des conditions pour d'autres entités (ex: 'CLIENT_FACTURE' → fetchClientFactures())
      }
    });

    // Client facturé modifié dans Odoo (FRONTEND_PROMPT_ODOO_NOTIFICATION_CLIENT.md §2) : diffusé à tous
    // Paramètres de l'agence modifiés (identité, logo, notifications…) sur un autre poste
    socket.on('parametres-agence:maj', (data: { parametres?: ParametresAgence }) => {
      if (data?.parametres) void appliquerParametresAgence(data.parametres);
    });

    socket.on('client-facture:maj', (data: ClientFactureMajEvent) => {
      emitClientFactureMaj(data);
      dispatch(rafraichirClientFactureModifie(data));
    });

    return () => {
      socket.disconnect();
    };
  }, [token, user?.id, dispatch]);

  // Chargement initial des données globales
  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    // Chargement conditionnel (seulement si pas déjà chargé)
    const loadGlobalData = () => {
      if (!token) return;

      dispatch(fetchDossiersCommuns());

      // Exemples : charge seulement si vide
      dispatch(fetchPrivileges());
      dispatch(fetchProfiles());
      dispatch(fetchAutorisations());
      dispatch(fetchUsers());
      dispatch(fetchTransactionTypes());
      dispatch(fetchTransactions());
      dispatch(fetchModules());
      dispatch(fetchModeles());
      dispatch(fetchCommissions());
      dispatch(fetchDossiers()); // numerotation
      dispatch(fetchMiles());
      dispatch(fetchPieces());
      dispatch(fetchClientBeneficiaires());
      dispatch(fetchDevisTransactions());
      dispatch(fetchClientFactures());
      dispatch(fetchArticles());
      dispatch(fetchFournisseurs());
    };

    loadGlobalData();

    // Optionnel : refresh toutes les X minutes
    // const interval = setInterval(loadGlobalData, 5 * 60 * 1000); // 5 min

    // return () => clearInterval(interval);
  }, [dispatch, token, navigate]);
  return (
    <div className="flex flex-col h-screen bg-slate-200">
      <AppBar isBackOffice={true} />
      <main className="flex-1 min-h-0 overflow-auto">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
