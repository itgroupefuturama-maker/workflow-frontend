// Panneau « Fiche client » : tiroir à droite, disponible sur tous les écrans du front office.
// Monté une seule fois dans FrontOfficeLayout ; ouvert/fermé depuis le bouton de l'AppBar.
// Il se superpose au contenu (pas de décalage de mise en page) et n'a pas de fond grisé,
// pour que l'agent puisse continuer à travailler à côté.
// PLAN_FICHE_CLIENT.md étapes 1, 2 et 4 : dans un dossier, il s'ouvre sur le client facturé du dossier.
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FiX, FiArrowLeft, FiRefreshCw, FiUsers, FiFolder, FiCornerUpLeft, FiMaximize2, FiSidebar } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import {
  closeClientPanel,
  fetchPanelClientFacture,
  selectPanelClientFacture,
  selectPanelBeneficiaire,
  setAlerteClientDossier,
  toggleClientPanelFixe,
} from '../../app/front_office/clientPanelSlice';
import axiosInstance from '../../service/Axios';
import Skeleton from '../ui/Skeleton';
import ClientSearch, { ChoixTypeRecherche } from './ClientSearch';
import ClientFactureResume from './ClientFactureResume';
import CreationRapideDossier from './CreationRapideDossier';
import BeneficiaireResume from './BeneficiaireResume';
import { useContexteDossier } from './useContexteDossier';
import type { ClientNote, ClientType } from './notes/clientNotes';

export default function ClientPanel() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { open, clientFactureId, beneficiaireId, detail, loadingDetail, errorDetail, fixe } = useSelector(
    (state: RootState) => state.clientPanel,
  );
  // Type de client cherché dans la barre de recherche (facturé par défaut).
  const [typeRecherche, setTypeRecherche] = useState<ClientType>('FACTURE');
  // Création d'un dossier sans client facturé (« Client à définir »), sans passer par la recherche
  const [creationSansClient, setCreationSansClient] = useState(false);
  // Incrémenté par « Actualiser » sur une fiche bénéficiaire (elle recharge ses données au remontage).
  const [rechargeBenef, setRechargeBenef] = useState(0);
  // Incrémenté par « Actualiser » sur une fiche client facturé : crédit (Odoo) et onglets rechargés.
  const [rechargeFacture, setRechargeFacture] = useState(0);
  const clientChoisi = !!(clientFactureId || beneficiaireId);
  const contexte = useContexteDossier();
  const clientDuDossier = contexte?.clientFactureId ?? null;

  // Dans un dossier : à l'ouverture du panneau ou au changement de dossier, afficher son client.
  // (Une recherche manuelle ensuite n'est pas écrasée : les dépendances ne changent pas.)
  useEffect(() => {
    if (open && clientDuDossier) dispatch(selectPanelClientFacture(clientDuDossier));
  }, [open, contexte?.dossierId, clientDuDossier, dispatch]);

  // Point rouge sur le bouton de l'AppBar si le client du dossier a une note ALERTE épinglée.
  // Rechargé au changement de dossier et à la fermeture du panneau (l'agent a pu modifier les notes).
  useEffect(() => {
    if (!clientDuDossier) {
      dispatch(setAlerteClientDossier(false));
      return;
    }
    if (open) return;
    let cancelled = false;
    axiosInstance
      // Seulement les notes visibles dans le module ouvert (globales + ce module).
      .get('/client-notes', { params: { clientType: 'FACTURE', clientId: clientDuDossier, module: contexte?.module } })
      .then((res) => {
        const notes = (res.data?.success ? res.data.data : []) as ClientNote[];
        if (!cancelled) dispatch(setAlerteClientDossier(notes.some((n) => n.epinglee && n.categorie === 'ALERTE')));
      })
      .catch(() => { if (!cancelled) dispatch(setAlerteClientDossier(false)); });
    return () => { cancelled = true; };
  }, [clientDuDossier, contexte?.module, open, dispatch]);

  // Charge le client sélectionné (à l'ouverture ou au changement de client).
  useEffect(() => {
    if (open && clientFactureId && detail?.id !== clientFactureId) {
      dispatch(fetchPanelClientFacture(clientFactureId));
    }
  }, [open, clientFactureId, detail?.id, dispatch]);

  // Échap ferme le panneau flottant. Fixé, il reste : il fait partie de la page et Échap sert
  // souvent à fermer une modale de l'écran (ex. ligne billet).
  useEffect(() => {
    if (!open || fixe) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dispatch(closeClientPanel()); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, fixe, dispatch]);

  // Fixé : signale au CSS global (index.css) de laisser la colonne du panneau hors des modales.
  useEffect(() => {
    if (!open || !fixe) return;
    document.body.classList.add('fiche-client-fixee');
    return () => document.body.classList.remove('fiche-client-fixee');
  }, [open, fixe]);

  if (!open) return null;

  return (
    <aside
      role="complementary"
      aria-label="Fiche client"
      className={
        fixe
          // Fixé : colonne de droite de la page, le contenu se rétrécit à côté (FrontOfficeLayout).
          ? 'h-full w-95 shrink-0 bg-slate-50 border-l border-slate-300 flex flex-col'
          // Flottant : par-dessus le contenu.
          : 'fixed top-12 right-0 bottom-0 z-50 w-full sm:w-95 bg-slate-50 border-l border-slate-200 shadow-2xl flex flex-col'
      }
    >
      {/* En-tête */}
      <div className="flex items-center gap-2 px-4 py-3 bg-white border-b border-slate-200">
        {clientChoisi ? (
          <button
            onClick={() => dispatch(selectPanelClientFacture(null))}
            className="p-1.5 -ml-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
            title="Chercher un autre client"
            aria-label="Retour à la recherche"
          >
            <FiArrowLeft size={16} />
          </button>
        ) : (
          <FiUsers size={16} className="text-slate-500" />
        )}
        <h2 className="flex-1 text-sm font-bold text-slate-800">Fiche client</h2>
        {beneficiaireId && (
          <button
            onClick={() => setRechargeBenef((n) => n + 1)}
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
            title="Actualiser"
            aria-label="Actualiser la fiche"
          >
            <FiRefreshCw size={14} />
          </button>
        )}
        {clientFactureId && (
          <button
            onClick={() => {
              dispatch(fetchPanelClientFacture(clientFactureId));
              setRechargeFacture((n) => n + 1);
            }}
            disabled={loadingDetail}
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg disabled:opacity-40"
            title="Actualiser la fiche (infos, crédit Odoo, profil, notes, historique)"
            aria-label="Actualiser la fiche"
          >
            <FiRefreshCw size={14} className={loadingDetail ? 'animate-spin' : ''} />
          </button>
        )}
        <button
          onClick={() => dispatch(toggleClientPanelFixe())}
          aria-pressed={fixe}
          className={`p-1.5 rounded-lg ${fixe ? 'text-blue-700 bg-blue-50 hover:bg-blue-100' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'}`}
          title={fixe ? 'Détacher (le panneau repasse par-dessus la page)' : 'Fixer à droite (la page se rétrécit, plus rien n\'est caché)'}
          aria-label={fixe ? 'Détacher le panneau' : 'Fixer le panneau à droite'}
        >
          <FiSidebar size={15} />
        </button>
        <button
          onClick={() => dispatch(closeClientPanel())}
          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
          title={fixe ? 'Fermer' : 'Fermer (Échap)'}
          aria-label="Fermer la fiche client"
        >
          <FiX size={16} />
        </button>
      </div>

      {/* Bandeau « dossier ouvert » (étape 4) */}
      {contexte && (
        clientFactureId === contexte.clientFactureId ? (
          <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border-b border-blue-100 text-xs text-blue-800">
            <FiFolder size={13} className="shrink-0" />
            <span className="flex-1">Client du dossier <strong>n° {contexte.numero}</strong></span>
            <button
              onClick={() => {
                dispatch(closeClientPanel());
                navigate(`/dossiers-communs/${contexte.module}/pages`, { state: { targetTab: 'beneficiaire' } });
              }}
              className="flex items-center gap-1 font-semibold hover:text-blue-950"
              title="Ouvrir l'onglet Fiche client du dossier"
            >
              <FiMaximize2 size={11} /> Fiche complète
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-4 py-2 bg-slate-100 border-b border-slate-200 text-xs text-slate-600">
            <span className="flex-1 truncate">Dossier ouvert : n° {contexte.numero} · {contexte.clientLibelle}</span>
            <button
              onClick={() => dispatch(selectPanelClientFacture(contexte.clientFactureId))}
              className="flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900 shrink-0"
            >
              <FiCornerUpLeft size={11} /> Revenir au client du dossier
            </button>
          </div>
        )
      )}

      {/* Contenu */}
      {beneficiaireId ? (
        <div className="min-h-0 flex-1">
          <BeneficiaireResume key={`${beneficiaireId}:${rechargeBenef}`} beneficiaireId={beneficiaireId} />
        </div>
      ) : detail && clientFactureId && detail.id === clientFactureId && !errorDetail ? (
        // La fiche gère son propre défilement (en-tête et onglets fixes, contenu qui défile).
        // key : onglet « Infos » et formulaires vierges à chaque changement de client.
        <div className="min-h-0 flex-1">
          <ClientFactureResume key={detail.id} client={detail} recharge={rechargeFacture} />
        </div>
      ) : (
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {!clientFactureId ? (
          <div className="flex flex-col gap-3">
            <ChoixTypeRecherche valeur={typeRecherche} onChange={setTypeRecherche} />
            <ClientSearch
              key={typeRecherche}
              type={typeRecherche}
              onSelect={(id) => dispatch(typeRecherche === 'FACTURE' ? selectPanelClientFacture(id) : selectPanelBeneficiaire(id))}
            />
            {creationSansClient ? (
              <CreationRapideDossier client={null} onFermer={() => setCreationSansClient(false)} />
            ) : (
              <button type="button" onClick={() => setCreationSansClient(true)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900">
                <FiFolder size={13} /> Nouveau dossier sans client
              </button>
            )}
          </div>
        ) : errorDetail ? (
          <div className="text-center py-10 flex flex-col items-center gap-3">
            <p className="text-sm text-red-500">{errorDetail}</p>
            <button
              onClick={() => dispatch(fetchPanelClientFacture(clientFactureId))}
              className="text-xs font-semibold text-slate-600 underline"
            >
              Réessayer
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-11 w-11 rounded-xl" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}
      </div>
      )}
    </aside>
  );
}
