import { Link, useLocation, useNavigate } from "react-router-dom";
import { FiBell, FiUser, FiChevronDown, FiLogOut, FiX, FiTrash2, FiHome, FiCheck, FiSettings, FiWifiOff, FiUsers, FiShield, FiGrid } from "react-icons/fi";
import { useEstAdmin } from '../hooks/useEstAdmin';
import { toggleClientPanel } from '../app/front_office/clientPanelSlice';
import { useState, useRef, useEffect, useCallback, lazy, Suspense } from "react";
import { Calculator } from "lucide-react";
import { logout } from '../app/authSlice';
import { useDispatch, useSelector } from 'react-redux';
import { persistor, store, type AppDispatch, type RootState } from '../app/store';
import { setCurrentClientFactureId } from '../app/front_office/dossierCommunSlice';
import { ICONE_NOTIFICATION, clientFactureDeNotification, lienNotification, onNotification, onNotificationsChangees, type AppNotification } from '../service/notifications';
import { ouvrirClientPanelSur } from '../app/front_office/clientPanelSlice';
import logo from '../assets/logo.jpg';
import axiosInstance from '../service/Axios';
import { toast } from './Toast/toast';
import { formatStatut } from '../utils/statut';

const useAppDispatch = () => useDispatch<AppDispatch>();

const formatRelativeTime = (dateString: string) => {
  const now = new Date();
  const date = new Date(dateString);
  const diffInMs = now.getTime() - date.getTime();
  const diffInMinutes = Math.floor(diffInMs / (1000 * 60));
  const diffInHours = Math.floor(diffInMinutes / 60);
  const diffInDays = Math.floor(diffInHours / 24);

  if (diffInMinutes < 1) return "À l'instant";
  if (diffInMinutes < 60) return `Il y a ${diffInMinutes} min`;
  if (diffInHours < 24) return `Il y a ${diffInHours}h`;
  if (diffInDays < 7) return `Il y a ${diffInDays}j`;
  return new Date(dateString).toLocaleDateString('fr-FR');
};

// ── Hook : ferme un menu quand on clique en dehors ────────────────────────────
function useClickOutside(ref: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [ref, onClose]);
}

// ── Hook : ferme menus et modale avec la touche Échap ─────────────────────────
function useEscape(onEscape: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onEscape(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onEscape]);
}

// Simulateur de prix billet : aussi dans la barre du haut, accessible depuis tout le front office (22/12) ;
// chargé à l'ouverture seulement
const SimulateurBilletPanel = lazy(() => import('./simulateur/SimulateurBilletPanel'));

export default function AppBar( { isBackOffice = false }: { isBackOffice?: boolean }) {
  const [simulateurOuvert, setSimulateurOuvert] = useState(false);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const paths = pathname.split("/").filter(Boolean);

  const [openUserMenu, setOpenUserMenu]         = useState(false);
  const [openProfileModal, setOpenProfileModal] = useState(false);
  const [openNotifications, setOpenNotifications] = useState(false);
  const [notifications, setNotifications]       = useState<AppNotification[]>([]);
  const [loadingNotifs, setLoadingNotifs]       = useState(false);

  const userMenuRef  = useRef<HTMLDivElement>(null);
  const notifRef     = useRef<HTMLDivElement>(null);
  const modalRef     = useRef<HTMLDivElement>(null);
  const lastNotifIdRef = useRef<string | null>(null);

  const user = useSelector((state: RootState) => state.auth.user);
  const estAdmin = useEstAdmin();
  const notificationTick = useSelector((state: RootState) => state.ui.notificationTick);

  // ── Fermeture au clic extérieur ──────────────────────────────────────────────
  useClickOutside(notifRef,    () => setOpenNotifications(false));
  useClickOutside(userMenuRef, () => setOpenUserMenu(false));
  useEscape(useCallback(() => {
    setOpenNotifications(false);
    setOpenUserMenu(false);
    setOpenProfileModal(false);
  }, []));

  // Fermeture modal profil au clic extérieur
  useEffect(() => {
    if (!openProfileModal) return;
    const handler = (e: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
        setOpenProfileModal(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [openProfileModal]);

  // ── Notifications ────────────────────────────────────────────────────────────
  // ── Stratégie de chargement ──────────────────────────────────────────────────
  // • Au démarrage : les NOTIFS_LIMIT plus récentes de l'utilisateur (/notifications/me, déjà filtré
  //   côté backend sur l'utilisateur connecté) + le vrai nombre de non lues (/notifications/me/count).
  // • Ensuite : temps réel par le socket (la notification arrive complète, aucun appel API).
  // • Resynchronisation seulement si nécessaire : reconnexion du socket (événements manqués pendant
  //   la coupure), ou ouverture de la cloche si la liste a plus de NOTIFS_TTL_MS.
  const NOTIFS_LIMIT = 30;
  const NOTIFS_TTL_MS = 5 * 60_000;
  const [unreadCount, setUnreadCount] = useState(0);
  const lastFetchRef = useRef<number>(0);
  // Copie à jour de la liste, lisible depuis les abonnements socket sans les réabonner
  const notifsRef = useRef<AppNotification[]>([]);
  useEffect(() => { notifsRef.current = notifications; }, [notifications]);

  const fetchNotifications = async () => {
    if (!user?.id || isBackOffice) return;   // pas de cloche dans le back office
    setLoadingNotifs(true);
    try {
      const [res, count] = await Promise.all([
        axiosInstance.get('/notifications/me', { params: { limit: NOTIFS_LIMIT } }),
        axiosInstance.get('/notifications/me/count').catch(() => null),
      ]);
      lastFetchRef.current = Date.now();
      const liste = (res.data.success ? res.data.data : []) as AppNotification[];
      if (res.data.success) setNotifications(liste);
      // Vrai total côté serveur (peut dépasser les NOTIFS_LIMIT chargées) ; repli : compte local
      const total = count?.data?.data?.unreadCount ?? count?.data?.unreadCount;
      setUnreadCount(typeof total === 'number' ? total : liste.filter((n) => !n.isRead).length);
      return liste;
    } catch (e) {
      console.error(e);
      toast.error('Erreur lors du chargement des notifications');
    } finally {
      setLoadingNotifs(false);
    }
  };

  useEffect(() => { fetchNotifications(); }, [user?.id]);

  // Lecture / suppression faites depuis la page Notifications : on resynchronise la cloche
  useEffect(() => onNotificationsChangees(() => { fetchNotifications(); }), [user?.id]);

  // Socket reconnecté après une coupure : on rattrape les notifications manquées
  const socketConnectedNotif = useSelector((state: RootState) => state.ui.socketConnected);
  const etaitDeconnecteRef = useRef(false);
  useEffect(() => {
    if (!socketConnectedNotif) { etaitDeconnecteRef.current = true; return; }
    if (etaitDeconnecteRef.current) {
      etaitDeconnecteRef.current = false;
      fetchNotifications();
    }
  }, [socketConnectedNotif]);

  // Réception temps réel, ancien format (socket 'notification' sans notification jointe) :
  // refetch puis toast si un nouvel élément est bien apparu en tête de liste. `lastNotifIdRef` reste
  // `null` tant qu'aucun fetch initial n'a eu lieu, pour ne pas toaster au premier chargement.
  useEffect(() => {
    if (notificationTick === 0) return;
    fetchNotifications().then((data) => {
      const top = data?.[0];
      if (top && lastNotifIdRef.current && top.id !== lastNotifIdRef.current) {
        toast.info(top.description);
      }
      if (top) lastNotifIdRef.current = top.id;
    });
  }, [notificationTick]);

  useEffect(() => {
    if (!lastNotifIdRef.current && notifications[0]) {
      lastNotifIdRef.current = notifications[0].id;
    }
  }, [notifications]);


  // Clic sur une notification (cloche ou toast) : marque comme lue puis ouvre la page concernée.
  // Les anciennes notifications n'ont pas de lien : on se contente de les marquer comme lues.
  const ouvrirNotification = useCallback(async (n: AppNotification) => {
    if (!n.isRead) {
      try {
        await axiosInstance.patch(`/notifications/${n.id}/read`);
        setNotifications((prev) => prev.map((x) => x.id === n.id ? { ...x, isRead: true } : x));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch (e) {
        console.error(e);
        toast.error('Impossible de marquer la notification comme lue');
      }
    }
    // Client facturé modifié par Odoo : ouvrir sa fiche dans le panneau
    const clientFactureId = clientFactureDeNotification(n);
    if (clientFactureId) {
      setOpenNotifications(false);
      dispatch(ouvrirClientPanelSur(clientFactureId));
      return;
    }
    const lien = lienNotification(n);
    if (!lien) return;
    // Sélectionne le dossier de la notification s'il est déjà chargé (la page Billet lit le client facturé
    // du dossier courant). La page elle-même se charge sur le devisId de l'URL.
    const { data: dossiers, currentClientFactureId } = store.getState().dossierCommun;
    const dossier = dossiers.find((d) => d.id === n.data?.dossierCommunId);
    if (dossier && currentClientFactureId?.id !== dossier.id) {
      dispatch(setCurrentClientFactureId(dossier));
    }
    setOpenNotifications(false);
    navigate(lien);
  }, [dispatch, navigate]);

  // Réception temps réel, nouveau format : la notification complète arrive avec l'événement socket,
  // pas besoin de recharger la liste.
  useEffect(() => onNotification((n) => {
    if (notifsRef.current.some((x) => x.id === n.id)) return;   // déjà reçue (doublon socket)
    setNotifications((prev) => [n, ...prev.filter((x) => x.id !== n.id)].slice(0, NOTIFS_LIMIT));
    if (!n.isRead) setUnreadCount((c) => c + 1);
    lastNotifIdRef.current = n.id;
    toast.notification(n.description, n.titre ?? undefined, () => ouvrirNotification(n));
  }), [ouvrirNotification]);

  const deleteNotification = async (id: string) => {
    try {
      await axiosInstance.delete(`/notifications/${id}`);
      const supprimee = notifsRef.current.find((n) => n.id === id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (supprimee && !supprimee.isRead) setUnreadCount((c) => Math.max(0, c - 1));
    } catch (e) {
      console.error(e);
      toast.error('Impossible de supprimer la notification');
    }
  };

  const markAllAsRead = async () => {
    if (!user?.id) return;
    try {
      await axiosInstance.patch('/notifications/me/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (e) {
      console.error(e);
      toast.error('Impossible de marquer toutes les notifications comme lues');
    }
  };

  const handleLogout = async () => {
    // 0. Révoque le refresh token côté serveur avant de nettoyer l'état local,
    // sinon il reste valide côté backend après un logout purement local.
    try {
      await axiosInstance.post('/auth/logout');
    } catch (e) {
      console.error(e);
    }

    // 1. Vider redux-persist (supprime persist:root)
    await persistor.purge();

    // 2. Reset tout le state Redux
    dispatch({ type: 'RESET_APP' });

    // 3. Logout auth + localStorage spécifiques
    dispatch(logout());

    // 4. Tout vider par sécurité
    localStorage.clear();
    sessionStorage.clear();

    // 5. Naviguer
    navigate('/login');
  };

  // Groupé par profil (pas fusionné entre profils) : un utilisateur avec plusieurs profils
  // actifs peut avoir des privilèges différents sur un même module selon le profil — il n'y a
  // pas de lien module↔privilège en base (voir BACKEND_PROMPT_PRIVILEGES_AUTH.md), donc le
  // seul regroupement fiable est "par profil".
  const profilsActifs = user?.profiles?.filter((p) => p.status === 'ACTIF') || [];

  const collapsed = useSelector((state: RootState) => state.ui.sidebarCollapsed);
  const socketConnected = useSelector((state: RootState) => state.ui.socketConnected);
  const clientPanelOpen = useSelector((state: RootState) => state.clientPanel.open);
  const alerteClientDossier = useSelector((state: RootState) => state.clientPanel.alerteClientDossier);

  return (
    <>
      <header className={`stick relative p-1 top-0 px-4 bg-slate-700 border-b border-slate-600`}>
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-marine-clair via-ciel/70 to-transparent" aria-hidden="true" />
        <div className="h-10 flex items-center justify-between gap-4">

          {/* ── Gauche : Logo + Accueil ── */}
          <div className="flex items-center gap-4">
            <Link to="/" className="flex items-center gap-2.5 group shrink-0">
              <div className="h-8 w-8 rounded-lg overflow-hidden ring-1 ring-white/20 shadow-sm transition group-hover:ring-ciel/60">
                <img src={logo} alt="Logo" className="h-full w-full object-cover" />
              </div>
              {!collapsed ? (
                <span className="font-bold text-slate-100 text-sm tracking-tight hidden sm:block">
                  AL BOURAQ TRAVEL
                </span>
              ) : (
                null
              )}
            </Link>

            {!isBackOffice && paths.length > 0 && (
              <nav className="ml-3 hidden md:flex items-center text-sm font-medium">
                <div className="h-5 w-px bg-white/10 mx-2" />
                <button
                  onClick={() => navigate("/")}
                  className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-1.5 text-slate-100 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <FiHome size={15} className="text-ciel" />
                  <span className="text-xs font-semibold">Accueil</span>
                </button>
              </nav>
            )}
          </div>

          {/* ── Droite : Actions ── */}
          <div className="flex items-center gap-1.5">

            {/* ── Bascule front office ↔ back office (administrateurs uniquement) ──
                Le login mène toujours au front office ; /parametre reste protégé par ProtectedRoute adminOnly. */}
            {estAdmin && (
              <div role="group" aria-label="Espace de travail"
                className="flex items-center rounded-lg bg-slate-800/60 p-0.5 ring-1 ring-white/10">
                {([
                  { cle: 'front', actif: !isBackOffice, vers: '/', icone: <FiGrid size={14} />, libelle: 'Front office', titre: 'Aller au front office' },
                  { cle: 'back', actif: isBackOffice, vers: '/parametre', icone: <FiShield size={14} />, libelle: 'Administration', titre: 'Ouvrir le back office (administration)' },
                ]).map((e) => (
                  <button
                    key={e.cle}
                    type="button"
                    onClick={() => { if (!e.actif) navigate(e.vers); }}
                    aria-pressed={e.actif}
                    title={e.actif ? `Vous êtes dans : ${e.libelle}` : e.titre}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                      e.actif
                        ? 'cursor-default bg-linear-to-r from-marine to-marine-clair text-white shadow-sm shadow-black/20 ring-1 ring-ciel/30'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className={e.actif ? 'text-ciel' : ''}>{e.icone}</span>
                    <span className="hidden sm:inline">{e.libelle}</span>
                  </button>
                ))}
              </div>
            )}

            {/* ── Simulateur de prix billet (front office) : calculer un prix sans créer de dossier ── */}
            {!isBackOffice && (
              <button type="button" onClick={() => setSimulateurOuvert(true)} aria-pressed={simulateurOuvert}
                title="Simulateur de prix billet : calculer un prix sans créer de dossier"
                aria-label="Simulateur de prix billet"
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  simulateurOuvert
                    ? 'bg-linear-to-r from-marine to-marine-clair text-white shadow-sm shadow-black/20 ring-1 ring-ciel/30'
                    : 'bg-white/5 text-slate-100 ring-1 ring-white/10 hover:bg-white/10 hover:text-white'
                }`}>
                <Calculator size={14} className="text-ciel" aria-hidden="true" />
                <span className="hidden sm:inline">Simulateur</span>
              </button>
            )}
            {simulateurOuvert && (
              <Suspense fallback={null}>
                <SimulateurBilletPanel onFermer={() => setSimulateurOuvert(false)} />
              </Suspense>
            )}

            {/* ── Fiche client (front office) : ouvre le panneau à droite — PLAN_FICHE_CLIENT.md ── */}
            {!isBackOffice && (
              <button
                onClick={() => dispatch(toggleClientPanel())}
                aria-pressed={clientPanelOpen}
                title={alerteClientDossier ? 'Fiche client — ce client a une alerte' : 'Fiche client'}
                aria-label={alerteClientDossier ? 'Fiche client (alerte sur le client du dossier)' : 'Fiche client'}
                className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  clientPanelOpen
                    ? 'bg-linear-to-r from-marine to-marine-clair text-white shadow-sm shadow-black/20 ring-1 ring-ciel/30'
                    : 'bg-white/5 text-slate-100 ring-1 ring-white/10 hover:bg-white/10 hover:text-white'
                }`}
              >
                {alerteClientDossier && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
                  </span>
                )}
                <FiUsers size={14} className="text-ciel" />
                <span className="hidden sm:inline">Fiche client</span>
              </button>
            )}

            {/* ── Indicateur hors ligne — visible uniquement si le socket est déconnecté ── */}
            {!socketConnected && (
              <div
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-red-500/15 border border-red-400/30 text-red-200 rounded-lg text-xs font-semibold"
                title="Connexion au serveur perdue — tentative de reconnexion en cours"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                </span>
                <FiWifiOff size={13} />
                <span className="hidden sm:inline">Hors ligne</span>
              </div>
            )}

            {/* Aide : bouton retiré tant qu'aucune page d'aide n'existe (il n'avait pas d'action).
                À réactiver avec <FiHelpCircle /> et aria-label="Aide" quand la page sera prête. */}

            {/* ── Notifications (front office uniquement : elles concernent les billets) ── */}
            {!isBackOffice && (<>
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => {
                  setOpenNotifications((prev) => !prev);
                  // Pas de rechargement à chaque ouverture : le socket tient la liste à jour.
                  if (Date.now() - lastFetchRef.current > NOTIFS_TTL_MS) fetchNotifications();
                }}
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} non lues)` : 'Notifications'}
                aria-expanded={openNotifications}
                title="Notifications"
                className={`relative rounded-lg p-2 text-slate-100 transition-all hover:bg-white/10 hover:text-white ${openNotifications ? 'bg-white/10 ring-1 ring-white/15' : ''}`}
              >
                <FiBell size={17} />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 h-4 min-w-4 px-0.5 bg-red-500 text-white text-2xs font-bold rounded-full flex items-center justify-center ring-2 ring-slate-700">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {openNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-999">

                  {/* Header notifs */}
                  <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-linear-to-r from-ciel-clair/70 to-white">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-marine">Notifications</h3>
                      {unreadCount > 0 && (
                        <span className="text-xs font-semibold text-white bg-red-500 px-1.5 py-0.5 rounded-full">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllAsRead}
                        className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800 transition-colors"
                      >
                        <FiCheck size={12} />
                        Tout lire
                      </button>
                    )}
                  </div>

                  {/* Liste */}
                  <div className="max-h-80 overflow-y-auto">
                    {loadingNotifs ? (
                      <div className="flex items-center justify-center py-10 gap-2">
                        <div className="w-5 h-5 border-2 border-gray-200 border-t-gray-700 rounded-full animate-spin" />
                        <span className="text-sm text-gray-400">Chargement...</span>
                      </div>
                    ) : notifications.filter((n) => n.status === 'ACTIF').length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12">
                        <FiBell size={28} className="text-gray-200 mb-2" />
                        <p className="text-sm text-gray-400">Aucune notification</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-50">
                        {notifications
                          .filter((n) => n.status === 'ACTIF')
                          .map((notif) => (
                            <div
                              key={notif.id}
                              className={`flex items-start gap-3 px-4 py-3 group hover:bg-gray-50 transition-colors ${
                                !notif.isRead ? 'bg-ciel-clair/40' : ''
                              }`}
                            >
                              {/* Indicateur lu/non lu */}
                              <div className="shrink-0 mt-1.5">
                                <span className={`block w-2 h-2 rounded-full ${!notif.isRead ? 'bg-marine-clair ring-2 ring-ciel/30' : 'bg-gray-200'}`} />
                              </div>

                              {/* Contenu */}
                              <div
                                className="flex-1 min-w-0 cursor-pointer"
                                onClick={() => ouvrirNotification(notif)}
                              >
                                {notif.titre && (
                                  <p className={`text-sm leading-snug ${!notif.isRead ? 'font-semibold text-gray-900' : 'font-medium text-gray-600'}`}>
                                    {notif.type && ICONE_NOTIFICATION[notif.type] && (
                                      (() => {
                                        const { icon: Icone, className } = ICONE_NOTIFICATION[notif.type];
                                        return <Icone size={14} aria-hidden="true" className={`inline -mt-0.5 mr-1.5 ${className}`} />;
                                      })()
                                    )}
                                    {notif.titre}
                                  </p>
                                )}
                                <p className={`leading-snug ${notif.titre ? 'text-xs mt-0.5 ' : 'text-sm '}${!notif.isRead ? 'font-medium text-gray-800' : 'text-gray-500'}`}>
                                  {notif.description}
                                </p>
                                <p className="text-xs text-gray-400 mt-0.5">
                                  {formatRelativeTime(notif.createdAt)}
                                </p>
                              </div>

                              {/* Supprimer */}
                              <button
                                onClick={(e) => { e.stopPropagation(); deleteNotification(notif.id); }}
                                className="shrink-0 p-1 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-md transition-all opacity-0 group-hover:opacity-100"
                              >
                                <FiTrash2 size={13} />
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Footer notifs */}
                  <div className="px-4 py-2.5 border-t border-gray-100">
                    <button
                      onClick={() => { setOpenNotifications(false); navigate('/dossiers-communs/notifications'); }}
                      className="w-full text-center text-xs font-medium text-gray-500 hover:text-marine transition-colors py-1"
                    >
                      Voir toutes les notifications
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="w-px h-5 bg-white/10 mx-1" />
            </>)}

            {/* ── Menu utilisateur ── */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setOpenUserMenu((prev) => !prev)}
                aria-label="Menu utilisateur"
                aria-expanded={openUserMenu}
                className={`flex items-center gap-2 px-2 py-1 rounded-lg transition-all hover:bg-white/10 ${openUserMenu ? 'bg-white/10' : ''}`}
              >
                {/* Avatar */}
                <div className="relative h-7 w-7 bg-linear-to-br from-marine to-marine-clair rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0 ring-1 ring-ciel/30">
                  {user?.prenom?.[0]?.toUpperCase() ?? 'A'}
                  <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-slate-700 ${socketConnected ? 'bg-emerald-400' : 'bg-slate-400'}`} aria-hidden="true" />
                </div>
                <div className="hidden lg:flex flex-col items-start leading-none">
                  <span className="text-xs font-semibold text-slate-100">
                    {user ? `${user.prenom} ${user.nom}` : 'Administrateur'}
                  </span>
                  <span className="text-2xs text-slate-400 mt-0.5 font-medium">{socketConnected ? 'En ligne' : 'Hors ligne'}</span>
                </div>
                <FiChevronDown
                  size={13}
                  className={`text-gray-400 transition-transform duration-200 ${openUserMenu ? 'rotate-180' : ''}`}
                />
              </button>

              {openUserMenu && (
                <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 z-50">
                  <div className="px-4 py-2.5 border-b border-gray-100 mb-1 bg-linear-to-r from-ciel-clair/70 to-white -mt-1.5 rounded-t-xl pt-3">
                    <p className="text-xs font-semibold text-marine truncate">
                      {user ? `${user.prenom} ${user.nom}` : 'Administrateur'}
                    </p>
                    <p className="text-xs text-gray-400 truncate mt-0.5" title={user?.email}>{user?.email}</p>
                  </div>

                  <button
                    onClick={() => { setOpenProfileModal(true); setOpenUserMenu(false); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-gray-600 hover:bg-ciel-clair/50 hover:text-marine transition-colors"
                  >
                    <FiUser size={14} />
                    Mon profil
                  </button>

                  <div className="h-px bg-gray-50 mx-3 my-1" />

                  <button
                    onClick={() => { navigate('/dossiers-communs/parametre', { state: { key: 'utilisateurs' } }) }}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-gray-600 hover:bg-ciel-clair/50 hover:text-marine transition-colors"
                  >
                    <FiSettings size={14} />
                    Paramètres
                  </button>

                  <div className="h-px bg-gray-50 mx-3 my-1" />

                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors"
                  >
                    <FiLogOut size={14} />
                    Déconnexion
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ── Modal Profil ── */}
      {openProfileModal && user && (
        <div className="fixed inset-0 z-999 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div
            ref={modalRef}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            {/* Header modal */}
            <div className="relative overflow-hidden bg-linear-to-r from-marine-fonce via-marine to-marine-clair px-6 py-5">
              <span className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-ciel/25 blur-2xl" aria-hidden="true" />
              <button
                onClick={() => setOpenProfileModal(false)}
                aria-label="Fermer"
                className="absolute top-4 right-4 p-1.5 text-white/60 hover:text-white hover:bg-white/10 rounded-lg transition-all"
              >
                <FiX size={16} />
              </button>
              <div className="relative flex items-center gap-4">
                <div className="h-14 w-14 bg-white rounded-xl flex items-center justify-center text-2xl font-bold text-marine shrink-0 ring-2 ring-ciel/40">
                  {user.prenom[0].toUpperCase()}
                </div>
                <div>
                  <h2 className="text-white font-bold text-lg">{user.prenom} {user.nom}</h2>
                  <p className="text-ciel-clair/80 text-xs mt-0.5">{user.email}</p>
                </div>
              </div>
            </div>

            {/* Contenu */}
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'Pseudo',       value: user.pseudo },
                  { label: 'Département',  value: user.departement },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">{label}</p>
                    <p className="text-sm font-semibold text-gray-800">{value || '—'}</p>
                  </div>
                ))}

                <div className="col-span-2">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Statut</p>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    user.status === 'ACTIF' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${user.status === 'ACTIF' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                    {formatStatut(user.status)}
                  </span>
                </div>
              </div>
              

              {profilsActifs.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Profils actifs</p>
                  {profilsActifs.map((p) => (
                    <div key={p.profileId} className="bg-gray-50 border border-gray-100 rounded-xl p-3">
                      <span className="inline-block px-2.5 py-1 bg-gray-800 text-white rounded-lg text-xs font-bold mb-2">
                        {p.profile.profil}
                      </span>

                      {p.profile.modules?.length > 0 && (
                        <div className="mb-2">
                          <p className="text-2xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Modules</p>
                          <div className="flex flex-wrap gap-1">
                            {p.profile.modules.map((m) => (
                              <span key={m.moduleId} className="px-2 py-0.5 bg-white border border-gray-200 text-gray-700 rounded text-2xs font-medium">
                                {m.module.nom}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {p.profile.privileges?.length > 0 && (
                        <div>
                          <p className="text-2xs font-semibold text-gray-400 uppercase tracking-wide mb-1">Privilèges</p>
                          <div className="flex flex-wrap gap-1">
                            {p.profile.privileges.map((pr) => (
                              <span key={pr.privilegeId} className="px-2 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded text-2xs font-medium">
                                {pr.privilege.privilege}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="bg-gray-50 border-t border-gray-100 px-6 py-3.5 flex justify-end">
              <button
                onClick={() => setOpenProfileModal(false)}
                className="px-5 py-2 bg-gray-900 text-white text-sm font-medium rounded-lg hover:bg-gray-800 transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}