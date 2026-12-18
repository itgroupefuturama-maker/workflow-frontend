import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import io, { Socket } from 'socket.io-client';
import AppBar from '../components/AppBar'; // ton AppBar actuelle
import { store } from '../app/store';
import type { RootState, AppDispatch } from '../app/store';
import { setSocketConnected, notificationReceived } from '../app/uiSlice';
import { EVENEMENT_BENEFICIAIRES_MODIFIES, emitBilletStatut, emitClientFactureMaj, emitNotification, onClientFactureMaj, type BilletStatutEvent, type ClientFactureMajEvent } from '../service/notifications';
import { rafraichirClientFactureModifie } from '../app/front_office/clientPanelSlice';
import AppLoader from './AppLoader';
import PageLoader from '../components/PageLoader';
import ClientPanel from '../components/clientPanel/ClientPanel';
import { toast } from '../components/Toast/toast';
import { SOCKET_URL } from '../service/env';
import { appliquerParametresAgence, chargerParametresAgence, type ParametresAgence } from '../app/parametresAgence';

const useAppDispatch = () => useDispatch<AppDispatch>();

export default function FrontOfficeLayout() {
    const dispatch = useAppDispatch();
    const navigate = useNavigate();
    const { token, user } = useSelector((state: RootState) => state.auth);

  // Bénéficiaire créé ou lié dans cet onglet : fiches du client chargées (panneau, dossier) rechargées sans F5
  useEffect(() => onClientFactureMaj((e) => {
    if (e.evenement === EVENEMENT_BENEFICIAIRES_MODIFIES) dispatch(rafraichirClientFactureModifie(e));
  }), [dispatch]);

  useEffect(() => {
    if (!token) navigate('/login');
  }, [token, navigate]);

  // true dès qu'une coupure a été détectée — sert à distinguer la connexion initiale
  // (silencieuse) d'une reconnexion après coupure (qui déclenche le toast ci-dessous).
  const wasDisconnected = useRef(false);

  // Gestion du socket global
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

    // Notifications temps réel (cloche AppBar) — voir FRONTEND_PROMPT_REASSIGNATION_COLAB.md
    // Si la notification complète est jointe (nouveau format), la cloche l'ajoute directement en tête ;
    // sinon (ancien format), elle recharge sa liste — voir FRONTEND_PROMPT_NOTIFICATIONS_ODOO_BILLET.md
    socket.on('notification', (data: any) => {
      if (data?.entityType === 'NOTIFICATION' && data?.action === 'CREATE' && data?.receiverId === user.id) {
        if (data.notification) emitNotification(data.notification);
        else dispatch(notificationReceived());
      }
    });

    // Changement de statut d'un billet par Odoo (envoyé à tous) : la page Billet se recharge si concernée
    socket.on('billet:statut', (data: BilletStatutEvent) => emitBilletStatut(data));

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

  return (
    <AppLoader>
      <div className="flex flex-col h-screen bg-slate-300">
        <AppBar isBackOffice={false} />
        {/* Page + fiche client côte à côte : fixée, la fiche prend la colonne de droite et la page
            se rétrécit (rien n'est caché) ; flottante, elle se superpose (position fixed). */}
        <div className="flex flex-1 min-h-0">
          <main className="flex-1 min-w-0 min-h-0 overflow-auto">
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </main>
          {/* Fiche client (PLAN_FICHE_CLIENT.md) — ouverte depuis l'AppBar */}
          <ClientPanel />
        </div>
      </div>
    </AppLoader>
  );
}