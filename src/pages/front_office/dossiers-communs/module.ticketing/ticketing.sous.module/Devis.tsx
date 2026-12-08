import { Fragment, useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FiCheck, FiCheckCircle, FiChevronDown, FiChevronRight, FiEye, FiMoreVertical, FiRefreshCw, FiSearch, FiX } from 'react-icons/fi';
import { useNavigate, useParams } from 'react-router-dom';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { useDispatch, useSelector } from 'react-redux';
import { approuverDirectionDevis, fetchDevisByEntete, updateApprouverDevisStatut, updateValidateDevisStatut, type Ligne, type Entete } from '../../../../../app/front_office/devisSlice';
import { annulerDevis } from '../../../../../app/front_office/devisSlice';
import { Repeat } from 'lucide-react';
import axios from '../../../../../service/Axios';
import EnTeteDossier from '../../../../../components/ui/EnTeteDossier';
import TabContainer from '../../../../../layouts/TabContainer';
import AnnulationDevisModal from '../../../../../components/modals/AnnulationDevisModal';
import ConfirmDialog from '../../../../../components/ConfirmDialog';
import { urlFichier } from '../../../../../service/env';
import { devisListeItems } from './components.billet/utils/ticketingHeaderItems';
import { PdfDownloadButton } from '../../module.pdf/pdf.generation/components/PdfDownloadButton';
import type { DevisListItem } from '../../module.pdf/pdf.generation/types/devis.types';
import Button from '../../../../../components/ui/Button';
import { toast } from '../../../../../components/Toast/toast';
import SkeletonTableRows from '../../../../../components/ui/SkeletonTableRows';
import { useAuthorization } from '../../../../../hooks/useAuthorization';

import { fmtAriary, fmtDevise } from '../../../../../utils/format';
import { fmtPctCommission, type LigneArticle, type PackageGroupeResume } from '../../../../../app/front_office/packageTypes';
import { TITRE_COMMISSION_INCLUSE } from '../prospection/CommissionPackage';
import { ligneBloqueeParCredit, montantClientLigne, useCreditClient } from '../../../../../components/clientPanel/credit/credit';
import { BadgeCreditLigne, PastilleCredit } from '../../../../../components/clientPanel/credit/IndicateursCredit';
const useAppDispatch = () => useDispatch<AppDispatch>();

const MODULE = 'ticketing';

/* ------------------------------------------------------------------ */
/*  Badge de statut                                                    */
/* ------------------------------------------------------------------ */
const STATUT_CONFIG: Record<string, { label: string; className: string }> = {
  CREER:               { label: 'Créé',        className: 'bg-slate-100 text-slate-600 ring-slate-200' },
  DEVIS_A_APPROUVER:   { label: 'À approuver', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  DEVIS_APPROUVE:      { label: 'Approuvé',    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  ANNULER:             { label: 'Annulé',      className: 'bg-red-50 text-red-700 ring-red-200' },
};

function StatusBadge({ statut }: { statut: string }) {
  const cfg = STATUT_CONFIG[statut] ?? { label: statut, className: 'bg-slate-100 text-slate-600 ring-slate-200' };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium whitespace-nowrap ring-1 ring-inset ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Actions par ligne : un bouton principal contextuel (texte) +       */
/*  un menu "..." pour les actions secondaires                         */
/* ------------------------------------------------------------------ */
type PrimaryAction = {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  // Une couleur par étape du devis, pour repérer d'un coup d'œil l'action attendue
  variant: 'envoyer' | 'approuver' | 'transformer' | 'voir' | 'bloque';
  loading?: boolean;
  disabled?: boolean;
  title?: string;
} | null;

function getPrimaryAction(
  statut: string,
  transformeEnBilletAt: string | null | undefined,
  handlers: {
    onEnvoyerDirection: () => void;
    onEnvoyerClient: () => void;
    onApprouverClient: () => void;
    onTransformer: () => void;
    onVoirBillets: () => void;
  },
  loadingFlags: { client: boolean; transformer: boolean },
  canManage: boolean,
  /** Calcul en clair si la transformation dépasserait la limite de crédit du client ; null sinon */
  blocageCredit: string | null = null,
): PrimaryAction {
  switch (statut) {
    case 'CREER':
      // Deux actions possibles au même statut : on affiche la plus fréquente
      // en principal, l'autre part dans le menu "..."
      if (!canManage) return null;
      return {
        label: 'Envoyer au client',
        icon: <FiCheckCircle size={14} />,
        onClick: handlers.onEnvoyerClient,
        variant: 'envoyer',
        loading: loadingFlags.client,
      };
    case 'DEVIS_A_APPROUVER':
      if (!canManage) return null;
      return {
        label: 'Approuver / Client',
        icon: <FiCheck size={14} />,
        onClick: handlers.onApprouverClient,
        variant: 'approuver',
      };
    case 'DEVIS_APPROUVE':
      // Un devis déjà transformé reste bloqué en UI (même si la relation backend est 1-N) —
      // évite de créer plusieurs billets par erreur pour le même devis.
      if (transformeEnBilletAt) {
        // Lecture seule : disponible même sans privilège Gestion.
        return {
          label: 'Voir les billets',
          icon: <FiEye size={14} />,
          onClick: handlers.onVoirBillets,
          variant: 'voir',
        };
      }
      if (!canManage) return null;
      if (blocageCredit) {
        return {
          label: 'Limite de crédit dépassée',
          icon: <FiX size={14} />,
          onClick: () => {},
          variant: 'bloque',
          disabled: true,
          title: blocageCredit,
        };
      }
      return {
        label: 'Transformer / Billet',
        icon: <FiRefreshCw size={14} />,
        onClick: handlers.onTransformer,
        variant: 'transformer',
        loading: loadingFlags.transformer,
      };
    default:
      return null; // ANNULER -> pas d'action principale
  }
}

function PrimaryActionButton({ action }: { action: PrimaryAction }) {
  if (!action) return <span className="text-xs text-slate-300 italic px-2">—</span>;
  const variants: Record<string, string> = {
    envoyer: 'bg-sky-600 hover:bg-sky-700 text-white',                                        // 1. Envoyer au client
    approuver: 'bg-amber-500 hover:bg-amber-600 text-white',                                  // 2. Approbation du client
    transformer: 'bg-emerald-600 hover:bg-emerald-700 text-white',                            // 3. Transformer en billet
    voir: 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-700',               // Terminé : consulter les billets
    bloque: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200 cursor-not-allowed',        // Limite de crédit dépassée
  };
  return (
    <button
      type="button"
      onClick={action.onClick}
      disabled={action.loading || action.disabled}
      title={action.title}
      className={`inline-flex h-8 items-center gap-1.5 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${action.disabled ? '' : 'disabled:opacity-60'} ${variants[action.variant]}`}
    >
      {action.loading ? <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-white/70 border-t-transparent" /> : action.icon}
      {action.loading ? 'En cours…' : action.label}
    </button>
  );
}

const ROW_MENU_WIDTH = 208; // w-52

function RowMenu({ items, onOpen }: { items: { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }[]; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    // Ferme le menu si la ligne défile hors de l'écran, pour éviter qu'il reste affiché ailleurs.
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const menuHeight = items.length * 34 + 8;

  const handleToggle = () => {
    setOpen((o) => {
      const next = !o;
      if (next) {
        onOpen?.();
        const rect = btnRef.current?.getBoundingClientRect();
        if (rect) {
          const openUpward = rect.bottom + menuHeight > window.innerHeight;
          setPosition({
            top: openUpward ? rect.top - menuHeight : rect.bottom + 4,
            left: rect.right - ROW_MENU_WIDTH,
          });
        }
      }
      return next;
    });
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={handleToggle}
        className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
        title="Plus d'actions"
      >
        <FiMoreVertical size={16} />
      </button>
      {open && position && createPortal(
        <div
          ref={menuRef}
          style={{ position: 'fixed', top: position.top, left: position.left, width: ROW_MENU_WIDTH }}
          className="bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-50"
        >
          {items.map((item, i) => (
            <button
              key={i}
              type="button"
              disabled={item.disabled}
              onClick={() => { item.onClick(); setOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                item.danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Articles des packages (SERVICE / TOTAL) — lot 3 §5                  */
/* ------------------------------------------------------------------ */
function ArticlesPackageDevis({ groupes, articles }: { groupes: PackageGroupeResume[]; articles: LigneArticle[] }) {
  const ids = [...new Set(articles.map((a) => a.packageGroupeId))];
  return (
    <div className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-white">
      <p className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-2xs font-semibold uppercase tracking-wide text-slate-500">Articles du package</p>
      <table className="min-w-full text-xs">
        <tbody className="divide-y divide-slate-100">
          {ids.map((gid) => {
            const g = groupes.find((x) => x.id === gid);
            return articles
              .filter((a) => a.packageGroupeId === gid)
              .sort((a, b) => a.ordre - b.ordre)
              .map((a) => {
                const inclus = !!g?.avecTotal && a.type !== 'TOTAL';
                return (
                  <tr key={a.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-500">{g?.libelle ?? '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`mr-2 rounded px-1.5 py-0.5 text-2xs font-semibold ring-1 ${a.type === 'TOTAL' ? 'bg-violet-50 text-violet-700 ring-violet-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}`}>
                        {a.type === 'TOTAL' ? 'Prix total' : 'Service'}
                      </span>
                      <span className="font-medium text-slate-800">{a.libelle}</span>
                      <span className="ml-1 text-slate-400">× {a.quantite}</span>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-700 whitespace-nowrap">
                      {a.prixAchat === null ? '—' : <>{fmtDevise(a.montantAchatDevise)} {a.devise}</>}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-indigo-700 whitespace-nowrap">
                      {inclus ? <span className="italic font-normal text-slate-400">Inclus</span> : <>{fmtDevise(a.montantVenteDevise)} {a.devise}</>}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {inclus && a.commissionDetaillee ? (
                        <p className="cursor-help text-2xs text-emerald-700/80" title={TITRE_COMMISSION_INCLUSE}>
                          <span className="italic text-slate-400">Inclus</span> · Commission {fmtAriary(a.commissionDetaillee.ariary)} Ar
                        </p>
                      ) : (
                        <p className="font-semibold text-emerald-700" title={a.type === 'TOTAL' ? 'Commission de tout le package' : undefined}>
                          {fmtAriary(a.commissionDetaillee?.ariary ?? a.montantCommissionAriary)} Ar
                        </p>
                      )}
                      <p className="text-2xs text-slate-400">
                        {fmtDevise(a.commissionDetaillee?.devise ?? a.montantCommissionDevise)} {a.devise}
                        {fmtPctCommission(a.commissionPct) && <span className="ml-1 font-medium text-violet-700">· {fmtPctCommission(a.commissionPct)}</span>}
                      </p>
                    </td>
                  </tr>
                );
              });
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function Devis () {

  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { canManage } = useAuthorization();
  // Articles des packages de l'entête chargée : secours si le devis n'a pas son instantané lignesArticle
  const lignesArticleEntete = useSelector((state: RootState) => state.prospectionsLignes.lignesArticle);
  const canManageTicketing = canManage(MODULE);

  const { enteteId } = useParams<{ enteteId: string }>();

  const { items: devisList, loading, error } = useSelector((state: RootState) => state.devis);
  // Limite de crédit Odoo du client facturé : la transformation en billet est refusée si elle la dépasse
  const dossierActif = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);
  const credit = useCreditClient(dossierActif?.clientfacture?.id ?? null);
  const [openDevisId, setOpenDevisId] = useState<string | null>(null);
  const [statutFiltre, setStatutFiltre] = useState('');
  const [recherche, setRecherche] = useState('');
  const devisAffiches = devisList.filter((d) =>
    (!statutFiltre || d.statut === statutFiltre)
    && (!recherche.trim() || (d.reference ?? '').toLowerCase().includes(recherche.trim().toLowerCase())));

  const [showAnnulationModal, setShowAnnulationModal] = useState(false);
  const [selectedDevisForCancel, setSelectedDevisForCancel] = useState<any | null>(null);
  const [annulationLoading, setAnnulationLoading] = useState(false);

  const [directionLoading, setDirectionLoading] = useState<{ [key: string]: boolean }>({});
  const [clientLoading, setClientLoading] = useState<{ [key: string]: boolean }>({});
  const [transformerLoading, setTransformerLoading] = useState<{ [key: string]: boolean }>({});

  // Boîte de confirmation partagée pour toutes les actions de cette page — jamais de
  // window.confirm natif, toujours notre propre ConfirmDialog.
  const [pendingAction, setPendingAction] = useState<{
    devisId: string;
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'warning' | 'primary';
    run: () => void;
  } | null>(null);

  const isPendingLoading = pendingAction
    ? !!clientLoading[pendingAction.devisId] || !!transformerLoading[pendingAction.devisId] || !!directionLoading[pendingAction.devisId]
    : false;

  const handleConfirmPending = () => {
    pendingAction?.run();
  };

  const tabs: { id: string; label: string }[] = [
    // { id: 'prospection', label: 'Listes des entête prospection' },
    // { id: 'billet', label: 'Listes des billets' }
  ];

  const [showValidateModal, setShowValidateModal] = useState(false);
  const [pendingValidateId, setPendingValidateId] = useState<string | null>(null);
  const [preuveClient, setPreuveClient] = useState<File | null>(null);
  const [preuveClientPreview, setPreuveClientPreview] = useState<string | null>(null);
  const [validateLoading, setValidateLoading] = useState(false);

  const [activeTab, setActiveTab] = useState('prospection');

  const handleTabChange = (id: string) => {
    if (id === 'billet') {
      // On remonte au parent (PageView) en passant le state pour l'onglet
      navigate(`/dossiers-communs/ticketing/pages`, { 
        state: { targetTab: 'billet' }
      });
    } else {
      setActiveTab(id);
    }
  };

  useEffect(() => {
    if (enteteId) {
      dispatch(fetchDevisByEntete(enteteId));
    }
  }, [enteteId, dispatch]);

  const toggleDevis = (devisId: string) => {
    setOpenDevisId(openDevisId === devisId ? null : devisId);
  };

  const handleAsAapprouved = async (billetId: string) => {
    if (!enteteId) return;

    setClientLoading((prev) => ({ ...prev, [billetId]: true }));
    try {
      await dispatch(updateApprouverDevisStatut({ enteteId: billetId })).unwrap();
      dispatch(fetchDevisByEntete(enteteId));
      setPendingAction(null);
    } catch (err: any) {
      toast.error('Erreur lors du changement de statut');
    } finally {
      setClientLoading((prev) => ({ ...prev, [billetId]: false }));
    }
  };

  const handleAsValidate = (billetId: string) => {
    setPendingValidateId(billetId);
    setPreuveClient(null);
    setPreuveClientPreview(null);
    setShowValidateModal(true);
  };

  const handleConfirmValidate = async () => {
    if (!pendingValidateId || !enteteId) return;
    setValidateLoading(true);
    try {
      await dispatch(
        updateValidateDevisStatut({ enteteId: pendingValidateId, preuveClient })
      ).unwrap();
      dispatch(fetchDevisByEntete(enteteId));
      setShowValidateModal(false);
      setPendingValidateId(null);
      setPreuveClient(null);
      setPreuveClientPreview(null);
    } catch (err: any) {
      toast.error('Erreur lors du changement de statut');
    } finally {
      setValidateLoading(false);
    }
  };

  const handleApprouverDirection = async (devisId: string, reference: string) => {
    if (!enteteId) return;

    setDirectionLoading((prev) => ({ ...prev, [devisId]: true }));
    try {
      const payload = {
        client: "CLIENT EXAMPLE SAS",
        facture: `FACT-${new Date().getFullYear()}-${reference.split('-')[2] || 'XXXX'}`,
      };
      const result = await dispatch(
        approuverDirectionDevis({ devisId, client: payload.client, facture: payload.facture })
      ).unwrap();

      const filepath = result?.data?.filepath;
      if (filepath) {
        const pdfUrl = urlFichier(filepath);
        window.open(pdfUrl, '_blank');
        dispatch(fetchDevisByEntete(enteteId));
        setPendingAction(null);
      } else {
        throw new Error('Chemin du PDF non reçu');
      }
    } catch (err: any) {
      console.error('Erreur approuver direction :', err);
      toast.error('Erreur : ' + (err.message || 'Impossible de générer le PDF commission'));
    } finally {
      setDirectionLoading((prev) => ({ ...prev, [devisId]: false }));
    }
  };

  if (!enteteId) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-8 text-center text-red-600">
        ID de l'en-tête manquant dans l'URL
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0">
      <TabContainer tabs={tabs} activeTab={activeTab} setActiveTab={handleTabChange}>
        <div className="flex h-full min-h-0 overflow-hidden">
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            <EnTeteDossier etapes={devisListeItems(enteteId)} actions={<PastilleCredit etat={credit} />} />

            {error && (
              <div className="mt-3 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
                <strong>Erreur :</strong> {error}
              </div>
            )}

            {!error && (
              <div className="flex-1 min-h-0 overflow-y-auto pb-4">
                  {/* En-tête de liste : titre, filtres par statut, recherche */}
                  {(() => {
                    const compte = (st: string) => devisList.filter((d) => d.statut === st).length;
                    const puce = (actif: boolean) =>
                      `h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
                        actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`;
                    return (
                      <div className="mt-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="text-base font-semibold text-slate-900">Devis de l'en-tête</h2>
                            <p className="text-xs text-slate-500">Envoi au client, approbation, puis transformation en billet.</p>
                          </div>
                          <div className="relative w-64">
                            <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher une référence…"
                              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-tableau outline-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
                            {recherche && (
                              <button type="button" onClick={() => setRecherche('')} title="Effacer"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => setStatutFiltre('')} className={puce(statutFiltre === '')}>
                            Tous <span className="opacity-60">{devisList.length}</span>
                          </button>
                          {Object.entries(STATUT_CONFIG).map(([st, cfg]) => (
                            <button key={st} type="button" onClick={() => setStatutFiltre(statutFiltre === st ? '' : st)} className={puce(statutFiltre === st)}>
                              {cfg.label} <span className="opacity-60">{compte(st)}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                    <table className="min-w-full text-sm border-collapse">
                      <thead className="bg-slate-50 sticky top-0 z-10">
                        <tr className="border-b border-slate-200">
                          <th className="w-8"></th>
                          <th className="px-4 py-3 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">Référence</th>
                          <th className="px-4 py-3 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">Créé le</th>
                          <th className="px-4 py-3 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">Compagnie</th>
                          <th className="px-4 py-3 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">Type de vol</th>
                          <th className="px-4 py-3 text-right text-2xs font-semibold text-slate-500 whitespace-nowrap">Commission</th>
                          <th className="px-4 py-3 text-right text-2xs font-semibold text-slate-500 whitespace-nowrap">Total</th>
                          <th className="px-4 py-3 text-center text-2xs font-semibold text-slate-500 whitespace-nowrap">Statut</th>
                          <th className="px-4 py-3 text-center text-2xs font-semibold text-slate-500 whitespace-nowrap">Preuve client</th>
                          <th className="px-4 py-3 text-right text-2xs font-semibold text-slate-500 whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loading ? (
                          <SkeletonTableRows columns={10} />
                        ) : devisAffiches.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="py-12 text-center text-tableau text-slate-400">
                              {devisList.length === 0 ? 'Aucun devis généré pour cet en-tête.' : 'Aucun devis ne correspond à ces filtres.'}
                              {devisList.length > 0 && (
                                <button type="button" onClick={() => { setStatutFiltre(''); setRecherche(''); }}
                                  className="ml-2 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">
                                  Réinitialiser
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : devisAffiches.map((devis) => {
                          const entete: Partial<Entete> = devis.data?.entete || {};
                          const prospectionEntete = devis.prospectionEntete || {};
                          const lignes = devis.data?.lignes || [];
                          const isOpen = openDevisId === devis.id;
                          // Packages du devis (lot 3 §5) : instantané du devis, sinon résumé des lignes / entête chargée
                          const groupesDevis: PackageGroupeResume[] = devis.data?.groupesPackage
                            ?? [...new Map(lignes.filter((l: Ligne) => l.packageGroupe).map((l: Ligne) => [l.packageGroupe!.id, l.packageGroupe!])).values()];
                          const idsGroupes = new Set(groupesDevis.map((g) => g.id));
                          const articlesDevis: LigneArticle[] = (devis.data?.lignesArticle
                            ?? lignesArticleEntete.filter((a) => idsGroupes.has(a.packageGroupeId)))
                            .filter((a) => a.statut !== 'ANNULE');
                          const groupeAvecTotal = (l: Ligne) => !!l.packageGroupeId
                            && !!(groupesDevis.find((g) => g.id === l.packageGroupeId) ?? l.packageGroupe)?.avecTotal;
                          // Montant du devis : prix client TTC de ses lignes (même calcul que la prospection) + articles des packages
                          const montantDevis = lignes.length
                            ? lignes.reduce((t: number, l: Ligne) => t + montantClientLigne(l), 0)
                              + articlesDevis.reduce((t, a) => t + (Number(a.montantVenteAriary) || 0), 0)
                            : Number(devis.totalGeneral) || 0;
                          const aTransformer = devis.statut === 'DEVIS_APPROUVE' && !devis.transformeEnBilletAt;
                          const bloqueParCredit = aTransformer && ligneBloqueeParCredit(credit.credit, montantDevis);
                          const blocageCredit = bloqueParCredit && credit.credit
                            ? [
                                'Transformation refusée : avec ce devis, le client dépasserait sa limite de crédit.',
                                `Le client doit déjà : ${fmtAriary(credit.credit.encours)} Ar`,
                                `Ce devis : + ${fmtAriary(montantDevis)} Ar`,
                                `Total : ${fmtAriary(credit.credit.encours + montantDevis)} Ar`,
                                `Limite de crédit autorisée : ${fmtAriary(credit.credit.limiteCredit ?? 0)} Ar`,
                              ].join('\n')
                            : null;

                          const handleCreateBillet = async () => {
                            if (bloqueParCredit) {
                              setPendingAction(null);
                              toast.error('Avec ce devis, le client dépasserait sa limite de crédit.', 'Transformation refusée');
                              return;
                            }
                            setTransformerLoading((prev) => ({ ...prev, [devis.id]: true }));
                            try {
                              const payload = {
                                devisId: devis.id,
                                prospectionEnteteId: entete.id,
                              };
                              const response = await axios.post('/billet/entete', payload);
                              if (response.data?.success && response.data?.data?.id) {
                                setPendingAction(null);
                                navigate(`/dossiers-communs/ticketing/pages/billet/${devis.id}?prospectionEnteteId=${devis.data?.entete?.id}`);
                              } else {
                                toast.error(response.data?.message || 'Erreur lors de la création du billet');
                              }
                            } catch (err: any) {
                              console.error('Erreur création billet:', err);
                              // 409 LIGNE_DEJA_EN_BILLET / DEVIS_DEJA_TRANSFORME : le message indique le billet concerné
                              const msg = err.response?.data?.message || 'Erreur serveur';
                              toast.error(`Échec création billet : ${msg}`);
                            } finally {
                              setTransformerLoading((prev) => ({ ...prev, [devis.id]: false }));
                            }
                          };

                          return (
                            <Fragment key={devis.id}>
                              <tr
                                key={devis.id}
                                onClick={() => toggleDevis(devis.id)}
                                className={`border-b border-slate-100 cursor-pointer transition-colors ${isOpen ? 'bg-slate-50' : 'hover:bg-slate-50'}`}
                              >
                                <td className="pl-4">
                                  {isOpen ? <FiChevronDown size={14} className="text-slate-400" /> : <FiChevronRight size={14} className="text-slate-400" />}
                                </td>
                                <td className="px-4 py-3 font-mono text-tableau font-semibold text-slate-900 whitespace-nowrap">{devis.reference}</td>
                                <td className="px-4 py-3 text-slate-500">
                                  {new Date(devis.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                                </td>
                                <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{entete.fournisseur?.libelle || '—'}</td>
                                <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                  {({ LONG_COURRIER: 'Long courrier', NATIONAL: 'Vol national', REGIONAL: 'Vol régional' } as Record<string, string>)[entete.typeVol ?? ''] ?? entete.typeVol ?? '—'}
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                  <p className="font-medium text-slate-800">{entete.commissionAppliquer != null ? `${entete.commissionAppliquer} %` : '—'}</p>
                                  {lignes.length > 0 && (
                                    <p className="text-2xs font-semibold text-emerald-700" title="Commission obtenue : somme des commissions des lignes du devis">
                                      {fmtAriary(lignes.reduce((t: number, l: Ligne) => t + (Number(l.commissionEnAriary) || 0), 0)
                                        + articlesDevis.reduce((t, a) => t + (Number(a.montantCommissionAriary) || 0), 0))} Ar
                                    </p>
                                  )}
                                  {entete.commissionPropose != null && (
                                    <p className="text-2xs text-slate-400">proposée {entete.commissionPropose} %</p>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                                  {fmtAriary(devis.totalGeneral)} Ar
                                  {aTransformer && <div><BadgeCreditLigne credit={credit.credit} montant={montantDevis} /></div>}
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <StatusBadge statut={devis.statut} />
                                </td>
                                <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                                  {prospectionEntete?.preuveClient ? (
                                    <a
                                      href={urlFichier(prospectionEntete.preuveClient)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center justify-center"
                                    >
                                      <img
                                        src={urlFichier(prospectionEntete.preuveClient)}
                                        alt="Preuve client"
                                        className="h-9 w-14 object-cover rounded border border-slate-200 hover:opacity-80 transition-opacity"
                                      />
                                    </a>
                                  ) : (
                                    <span className="text-slate-300 text-xs">—</span>
                                  )}
                                </td>
                                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                  <div className="flex items-center justify-end gap-1.5">
                                    <PrimaryActionButton
                                      action={getPrimaryAction(
                                        devis.statut,
                                        devis.transformeEnBilletAt,
                                        {
                                          onEnvoyerDirection: () => setPendingAction({
                                            devisId: devis.id,
                                            title: 'Envoyer à la direction',
                                            message: `Envoyer le devis ${devis.reference} à la direction ? Cela générera le PDF commission.`,
                                            confirmLabel: 'Envoyer',
                                            tone: 'primary',
                                            run: () => handleApprouverDirection(devis.id, devis.reference),
                                          }),
                                          onEnvoyerClient: () => setPendingAction({
                                            devisId: devis.id,
                                            title: 'Envoyer au client',
                                            message: `Envoyer le devis ${devis.reference} au client ?`,
                                            confirmLabel: 'Envoyer',
                                            tone: 'primary',
                                            run: () => handleAsAapprouved(devis.id),
                                          }),
                                          onApprouverClient: () => handleAsValidate(devis.id),
                                          onTransformer: () => setPendingAction({
                                            devisId: devis.id,
                                            title: 'Transformer en billet',
                                            message: `Transformer le devis ${devis.reference} en billet ?`,
                                            confirmLabel: 'Transformer',
                                            tone: 'primary',
                                            run: handleCreateBillet,
                                          }),
                                          onVoirBillets: () => navigate(`/dossiers-communs/ticketing/pages/billet/${devis.id}?prospectionEnteteId=${devis.data?.entete?.id}`),
                                        },
                                        { client: !!clientLoading[devis.id], transformer: !!transformerLoading[devis.id] },
                                        canManageTicketing,
                                        blocageCredit,
                                      )}
                                    />
                                    <PdfDownloadButton
                                    // GET /devis/entete/:id (ce screen) garantit toujours `data` rempli,
                                    // contrairement à GET /devis (liste paginée globale) — d'où le non-null ici.
                                    data={{ ...devis, data: devis.data! } as DevisListItem}
                                    filename={`${devis.reference}.pdf`}
                                  />
                                    <RowMenu
                                      onOpen={() => setOpenDevisId(devis.id)}
                                      items={[
                                        {
                                          label: 'Envoyer à la direction',
                                          icon: <FiCheck size={14} />,
                                          disabled: devis.statut !== 'CREER' || !canManageTicketing || !!directionLoading[devis.id],
                                          onClick: () => setPendingAction({
                                            devisId: devis.id,
                                            title: 'Envoyer à la direction',
                                            message: `Envoyer le devis ${devis.reference} à la direction ? Cela générera le PDF commission.`,
                                            confirmLabel: 'Envoyer',
                                            tone: 'primary',
                                            run: () => handleApprouverDirection(devis.id, devis.reference),
                                          }),
                                        },
                                        {
                                          label: 'Voir les billets',
                                          icon: <FiEye size={14} />,
                                          disabled: !devis.transformeEnBilletAt,
                                          onClick: () => navigate(`/dossiers-communs/ticketing/pages/billet/${devis.id}?prospectionEnteteId=${devis.data?.entete?.id}`),
                                        },
                                        {
                                          label: 'Annuler le devis',
                                          icon: <FiX size={14} />,
                                          danger: true,
                                          disabled: devis.statut === 'ANNULER' || devis.statut === 'DEVIS_APPROUVE' || !canManageTicketing,
                                          onClick: () => {
                                            setSelectedDevisForCancel(devis);
                                            setShowAnnulationModal(true);
                                          },
                                        },
                                      ]}
                                    />
                                  </div>
                                </td>
                              </tr>

                              {isOpen && (
                                <tr className="bg-slate-50/60">
                                  <td colSpan={10} className="px-4 pb-5 pt-1">
                                    {lignes.length > 0 ? (
                                      <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
                                        <table className="min-w-full text-xs">
                                          <thead className="bg-slate-50">
                                            <tr>
                                              <th className="px-3 py-2 text-left font-medium text-slate-400 whitespace-nowrap">Vol & itinéraire</th>
                                              <th className="px-3 py-2 text-left font-medium text-slate-400 whitespace-nowrap">Passager / classe</th>
                                              <th className="px-3 py-2 text-left font-medium text-slate-400 whitespace-nowrap">Horaires</th>
                                              <th className="px-3 py-2 text-right font-medium text-emerald-600 whitespace-nowrap">Tarif compagnie</th>
                                              <th className="px-3 py-2 text-right font-medium text-indigo-500 whitespace-nowrap">Tarif client</th>
                                              <th className="px-3 py-2 text-right font-medium text-emerald-700 whitespace-nowrap">Commission</th>
                                              <th className="px-3 py-2 text-left font-medium text-slate-400 whitespace-nowrap">Services & conditions</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {lignes.map((ligne: Ligne) => {
                                              // Aller-retour : le retour est compris dans le prix de l'aller (montants à 0)
                                              const estRetour = ligne.typeTrajet === 'RETOUR' || !!ligne.ligneAllerId;
                                              const refAller = estRetour ? lignes.find((x: Ligne) => x.id === ligne.ligneAllerId)?.numeroDosRef : undefined;
                                              const refRetour = ligne.typeTrajet === 'ALLER_RETOUR' ? lignes.find((x: Ligne) => x.ligneAllerId === ligne.id)?.numeroDosRef : undefined;
                                              const inclusRetour = <span className="italic font-normal text-slate-400" title={`Compris dans le prix de l'aller ${refAller ?? ''}`}>Inclus</span>;
                                              return (
                                              <tr key={ligne.id} className={estRetour ? 'bg-sky-50/40 hover:bg-sky-50/70' : 'hover:bg-slate-50/60'}>
                                                <td className="px-3 py-2">
                                                  <p className="font-medium text-indigo-600">{ligne.numeroVol || 'N/A'}</p>
                                                  <p className="text-slate-600 mt-0.5">{ligne.itineraire}</p>
                                                  <p className="text-slate-400 mt-1 text-2xs uppercase">Réf : {ligne.numeroDosRef || '—'}</p>
                                                  {(estRetour || ligne.typeTrajet === 'ALLER_RETOUR') && (
                                                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-2xs font-semibold text-sky-800">
                                                      <Repeat size={10} aria-hidden="true" />
                                                      {estRetour ? `Retour de ${refAller ?? '—'}` : `A/R${refRetour ? ` · ${refRetour}` : ''}`}
                                                    </span>
                                                  )}
                                                </td>
                                                <td className="px-3 py-2">
                                                  {ligne.role && (
                                                    <span className="mb-1 inline-block rounded-full bg-indigo-100 px-2 py-0.5 text-2xs font-semibold text-indigo-800">{ligne.role}</span>
                                                  )}
                                                  <p className="text-slate-600">{ligne.typePassager}</p>
                                                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-2xs font-medium">
                                                    Classe {ligne.classe}
                                                  </span>
                                                </td>
                                                <td className="px-3 py-2 text-slate-600">
                                                  <p>Départ : {new Date(ligne.dateHeureDepart).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>
                                                  <p>Arrivée : {ligne.dateHeureArrive ? new Date(ligne.dateHeureArrive).toLocaleString('fr-FR', { timeStyle: 'short' }) : '—'}</p>
                                                  <p className="text-indigo-400 font-medium text-2xs uppercase mt-1">
                                                    {ligne.avion || 'N/A'} · {ligne.aeroportDepart || 'N/A'} → {ligne.aeroportArrivee || 'N/A'}
                                                  </p>
                                                </td>
                                                <td className="px-3 py-2 text-right text-slate-700">
                                                  {estRetour ? inclusRetour : <>{fmtDevise(ligne.montantBilletCompagnieDevise + ligne.montantServiceCompagnieDevise)} {ligne.devise}</>}
                                                </td>
                                                <td className="px-3 py-2 text-right text-indigo-700 font-medium">
                                                  {estRetour ? inclusRetour : groupeAvecTotal(ligne)
                                                    ? <span className="italic font-normal text-slate-400" title="Compris dans le prix total du package">Inclus</span>
                                                    : <>{fmtDevise(ligne.montantBilletClientDevise + ligne.montantServiceClientDevise)} {ligne.devise}</>}
                                                </td>
                                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                                  {estRetour ? inclusRetour : groupeAvecTotal(ligne) && ligne.commissionDetaillee ? (
                                                    <p className="cursor-help text-2xs text-emerald-700/80" title={TITRE_COMMISSION_INCLUSE}>
                                                      <span className="italic text-slate-400">Inclus</span> · Commission {fmtAriary(ligne.commissionDetaillee.ariary)} Ar
                                                    </p>
                                                  ) : (
                                                    <p className="font-semibold text-emerald-700">{fmtAriary(ligne.commissionEnAriary)} Ar</p>
                                                  )}
                                                  {!estRetour && (
                                                  <p className="text-2xs text-slate-400">
                                                    {fmtDevise(groupeAvecTotal(ligne) && ligne.commissionDetaillee ? ligne.commissionDetaillee.devise : ligne.commissionEnDevise)} {ligne.devise}
                                                    {ligne.packageGroupeId && fmtPctCommission(ligne.commissionPct) && <span className="ml-1 font-medium text-violet-700">· {fmtPctCommission(ligne.commissionPct)}</span>}
                                                  </p>
                                                  )}
                                                </td>
                                                <td className="px-3 py-2">
                                                  <div className="flex flex-wrap gap-1">
                                                    {ligne.serviceProspectionLigne?.length > 0
                                                      ? ligne.serviceProspectionLigne.map((svc) => (
                                                          <span key={svc.id} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-500 text-2xs font-medium rounded border border-indigo-100">
                                                            {svc.serviceSpecifique?.libelle}: {svc.valeur === 'true' ? 'Oui' : svc.valeur === 'false' ? 'Non' : svc.valeur}
                                                          </span>
                                                        ))
                                                      : <span className="text-slate-300 italic text-2xs">Aucun service</span>}
                                                  </div>
                                                </td>
                                              </tr>
                                              );
                                            })}
                                          </tbody>
                                          {lignes.length > 1 && (() => {
                                            const somme = (f: (l: Ligne) => number) => lignes.reduce((t: number, l: Ligne) => t + (Number(f(l)) || 0), 0);
                                            const devises = [...new Set(lignes.map((l: Ligne) => l.devise).filter(Boolean))];
                                            const dev = devises.length === 1 ? devises[0] : '';
                                            return (
                                              <tfoot>
                                                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                                                  <td colSpan={3} className="px-3 py-2 text-slate-700">Total des {lignes.length} lignes</td>
                                                  <td className="px-3 py-2 text-right text-slate-800">
                                                    {dev ? <>{fmtDevise(somme((l) => l.montantBilletCompagnieDevise + l.montantServiceCompagnieDevise))} {dev}</> : '—'}
                                                  </td>
                                                  <td className="px-3 py-2 text-right text-indigo-700">
                                                    {dev ? <>{fmtDevise(somme((l) => l.montantBilletClientDevise + l.montantServiceClientDevise))} {dev}</> : '—'}
                                                  </td>
                                                  <td className="px-3 py-2 text-right whitespace-nowrap">
                                                    <p className="text-emerald-700">{fmtAriary(somme((l) => l.commissionEnAriary))} Ar</p>
                                                    {dev && <p className="text-2xs font-normal text-slate-400">{fmtDevise(somme((l) => l.commissionEnDevise))} {dev}</p>}
                                                  </td>
                                                  <td />
                                                </tr>
                                              </tfoot>
                                            );
                                          })()}
                                        </table>
                                      </div>
                                    ) : (
                                      <p className="text-xs text-slate-400 italic py-3">Aucune ligne dans ce devis</p>
                                    )}
                                    {articlesDevis.length > 0 && (
                                      <ArticlesPackageDevis groupes={groupesDevis} articles={articlesDevis} />
                                    )}
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
              </div>
            )}

            <ConfirmDialog
              isOpen={!!pendingAction}
              title={pendingAction?.title}
              message={pendingAction?.message ?? ''}
              confirmLabel={pendingAction?.confirmLabel}
              tone={pendingAction?.tone}
              isLoading={isPendingLoading}
              onConfirm={handleConfirmPending}
              onClose={() => setPendingAction(null)}
            />

            {selectedDevisForCancel && (
              <AnnulationDevisModal
                isOpen={showAnnulationModal}
                onClose={() => {
                  setShowAnnulationModal(false);
                  setSelectedDevisForCancel(null);
                }}
                onSubmit={async (data) => {
                  if (!selectedDevisForCancel) return;
                  setAnnulationLoading(true);
                  try {
                    await dispatch(annulerDevis({ devisId: selectedDevisForCancel.id, payload: data })).unwrap();
                    if (enteteId) dispatch(fetchDevisByEntete(enteteId));
                    setShowAnnulationModal(false);
                    setSelectedDevisForCancel(null);
                  } catch (err: any) {
                    toast.error(err || 'Erreur lors de l\'annulation');
                  } finally {
                    setAnnulationLoading(false);
                  }
                }}
                lignes={selectedDevisForCancel?.data?.lignes || []}
                loading={annulationLoading}
              />
            )}

            {showValidateModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
                  <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiCheck size={18} />
                        Approuver le devis
                      </h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Vous pouvez joindre une preuve d'accord client (optionnel)
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setShowValidateModal(false);
                        setPendingValidateId(null);
                        setPreuveClient(null);
                        setPreuveClientPreview(null);
                      }}
                      className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 p-1.5 rounded transition-colors"
                    >
                      <FiX size={18} />
                    </button>
                  </div>

                  <div className="p-6 space-y-4">
                    <p className="text-sm text-gray-700">
                      Confirmez-vous l'approbation du devis par le client ?
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-2">
                        Preuve client <span className="text-gray-400 font-normal">(image optionnelle)</span>
                      </label>
                      <label className="cursor-pointer group block">
                        <div className={`border-2 border-dashed rounded-lg p-5 text-center transition-colors ${
                          preuveClient ? 'border-green-400 bg-green-50' : 'border-gray-300 hover:border-gray-400 bg-gray-50 hover:bg-white'
                        }`}>
                          <div className="flex flex-col items-center gap-2">
                            {preuveClient ? (
                              <FiCheckCircle size={28} className="text-green-500" />
                            ) : (
                              <svg className="w-7 h-7 text-gray-400 group-hover:text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3 16.5V18a2.25 2.25 0 002.25 2.25h13.5A2.25 2.25 0 0021 18v-1.5" />
                              </svg>
                            )}
                            <p className="text-sm font-medium text-gray-700">
                              {preuveClient ? preuveClient.name : 'Cliquez pour choisir une image'}
                            </p>
                            <p className="text-xs text-gray-400">PNG, JPG, WEBP — max 5 Mo</p>
                          </div>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null;
                            setPreuveClient(file);
                            setPreuveClientPreview(file ? URL.createObjectURL(file) : null);
                          }}
                        />
                      </label>
                    </div>

                    {preuveClientPreview && (
                      <div className="relative inline-block">
                        <img
                          src={preuveClientPreview}
                          alt="Aperçu preuve client"
                          className="w-full max-h-40 object-cover rounded-lg border border-gray-200 shadow-sm"
                        />
                        <button
                          type="button"
                          onClick={() => { setPreuveClient(null); setPreuveClientPreview(null); }}
                          className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 shadow"
                        >
                          <FiX size={12} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setShowValidateModal(false);
                        setPendingValidateId(null);
                        setPreuveClient(null);
                        setPreuveClientPreview(null);
                      }}
                      disabled={validateLoading}
                    >
                      Annuler
                    </Button>
                    <Button
                      variant="primary"
                      onClick={handleConfirmValidate}
                      disabled={validateLoading}
                      icon={validateLoading
                        ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        : <FiCheck size={16} />}
                    >
                      {validateLoading ? 'En cours...' : "Confirmer l'approbation"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </TabContainer>
    </div>
  );
}