import { Fragment, useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FiCheckCircle, FiChevronDown, FiChevronRight, FiEye, FiMoreVertical, FiRefreshCw, FiSearch, FiSend, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { useDispatch, useSelector } from 'react-redux';
import { fetchDevisByDossier, updateApprouverDevisStatut, type Devis as DevisType, type Ligne } from '../../../../../app/front_office/devisSlice';
import { annulerDevis } from '../../../../../app/front_office/devisSlice';
import { Bell, Building2, Repeat, UserPlus } from 'lucide-react';
import RappelRapideModal from '../../../../../components/rappel/RappelRapideModal';
import PasseportsLigneModal from '../prospection/PasseportsLigneModal';
import ChampPnrLigne from '../prospection/ChampPnrLigne';
import type { PiecePasseport } from '../../../../../app/front_office/prospectionsLignesSlice';
import { nomFiche, pieceAFiche } from '../../../../../app/front_office/fichePasseport';
import axios from '../../../../../service/Axios';
import EnTeteDossier from '../../../../../components/ui/EnTeteDossier';
import DossierActifCard from '../../../../../components/CarteDossierActif/DossierActifCard';
import AnnulationDevisModal from '../../../../../components/modals/AnnulationDevisModal';
import ConfirmDialog from '../../../../../components/ConfirmDialog';
import { urlFichier } from '../../../../../service/env';
import { ongletTicketingItems } from './components.billet/utils/ticketingHeaderItems';
import { PdfDownloadButton } from '../../module.pdf/pdf.generation/components/PdfDownloadButton';
import EnvoiDocumentModal from './SousMenuPrestation/EnvoiDocumentModal';
import type { DevisListItem } from '../../module.pdf/pdf.generation/types/devis.types';
import { toast } from '../../../../../components/Toast/toast';
import SkeletonTableRows from '../../../../../components/ui/SkeletonTableRows';
import { useAuthorization } from '../../../../../hooks/useAuthorization';

import { fmtAriary, fmtDevise } from '../../../../../utils/format';
import { fmtPctCommission, type LigneArticle, type PackageGroupeResume } from '../../../../../app/front_office/packageTypes';
import { TITRE_COMMISSION_INCLUSE } from '../prospection/CommissionPackage';
import { useCreditClient } from '../../../../../components/clientPanel/credit/credit';
import { PastilleCredit } from '../../../../../components/clientPanel/credit/IndicateursCredit';
import { libelleClasse } from '../../../../../app/front_office/classeVol';

/** Lignes d'un devis (refonte : `prospectionLigne`, sinon l'instantané `data.lignes`) */
const lignesDuDevis = (d: DevisType): Ligne[] => (d.prospectionLigne?.length ? d.prospectionLigne : d.data?.lignes ?? []);

/** Compagnies d'un devis : `compagnies` du serveur, sinon regroupement des lignes par compagnie */
const compagniesDuDevis = (d: DevisType) => {
  if (d.compagnies?.length) return d.compagnies;
  const parId = new Map<string, { fournisseur: { id: string; code: string; libelle: string }; lignes: Ligne[]; sousTotal: number }>();
  lignesDuDevis(d).forEach((l) => {
    const f = l.fournisseur ?? d.data?.entete?.fournisseur ?? { id: 'inconnue', code: '', libelle: 'Compagnie' };
    const c = parId.get(f.id) ?? { fournisseur: f, lignes: [], sousTotal: 0 };
    c.lignes.push(l);
    parId.set(f.id, c);
  });
  return [...parId.values()];
};

/**
 * Le générateur PDF du front lit un en-tête (une compagnie) : on lui donne un en-tête de synthèse
 * (compagnies réunies, commission des lignes) et toutes les lignes du devis.
 */
const devisPourPdf = (d: DevisType, lignes: Ligne[], compagnies: ReturnType<typeof compagniesDuDevis>): DevisListItem => {
  const premiere = lignes.find((l) => !l.ligneAllerId) ?? lignes[0];
  const pcts = lignes.filter((l) => l.commissionAppliquer != null).map((l) => Number(l.commissionAppliquer));
  const entete = {
    ...(d.data?.entete ?? {}),
    id: d.id,
    credit: premiere?.credit ?? d.data?.entete?.credit ?? '',
    typeVol: premiere?.typeVol ?? d.data?.entete?.typeVol ?? '',
    numeroEntete: d.reference,
    commissionPropose: String(premiere?.commissionPropose ?? ''),
    commissionAppliquer: String(pcts.length ? Math.max(...pcts) : ''),
    preuveClient: d.preuveClient ?? '',
    prestation: d.prestation ?? d.data?.entete?.prestation ?? { id: '', numeroDos: '', status: '' },
    fournisseur: {
      id: compagnies[0]?.fournisseur.id ?? '',
      code: compagnies.map((c) => c.fournisseur.code).filter(Boolean).join(' / '),
      libelle: compagnies.map((c) => c.fournisseur.libelle).join(' / ') || '—',
    },
  };
  return {
    ...d,
    prospectionEntete: entete,
    data: { ...(d.data ?? { dateCreation: d.createdAt, totalGeneral: d.totalGeneral }), entete, lignes },
  } as unknown as DevisListItem;
};

/** % appliqués des lignes : « 7 % » ou « 7 % à 9 % » */
const plageCommission = (lignes: Ligne[]) => {
  const pcts = lignes.filter((l) => !l.ligneAllerId && !l.packageGroupeId && l.commissionAppliquer != null).map((l) => Number(l.commissionAppliquer));
  if (!pcts.length) return null;
  const min = Math.min(...pcts);
  const max = Math.max(...pcts);
  return min === max ? `${min} %` : `${min} % à ${max} %`;
};
const useAppDispatch = () => useDispatch<AppDispatch>();

const MODULE = 'ticketing';

/* ------------------------------------------------------------------ */
/*  Badge de statut                                                    */
/* ------------------------------------------------------------------ */
const STATUT_CONFIG: Record<string, { label: string; className: string }> = {
  CREER:               { label: 'Créé',        className: 'bg-slate-100 text-slate-600 ring-slate-200' },
  DEVIS_A_APPROUVER:   { label: 'Envoyé au client', className: 'bg-sky-50 text-sky-700 ring-sky-200' },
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
    onEnvoyerClient: () => void;
    onTransformer: () => void;
    onVoirBillets: () => void;
  },
  loadingFlags: { client: boolean; transformer: boolean },
  canManage: boolean,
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
    // Refonte : plus d'approbation ; un devis envoyé au client se transforme directement en réservation
    case 'DEVIS_A_APPROUVER':
    case 'DEVIS_APPROUVE':
      // Un devis déjà transformé reste bloqué en UI (même si la relation backend est 1-N) —
      // évite de créer plusieurs billets par erreur pour le même devis.
      if (transformeEnBilletAt) {
        // Lecture seule : disponible même sans privilège Gestion.
        return {
          label: 'Voir la réservation',
          icon: <FiEye size={14} />,
          onClick: handlers.onVoirBillets,
          variant: 'voir',
        };
      }
      if (!canManage) return null;
      // Limite de crédit : contrôlée à la confirmation de la réservation (plus à la transformation)
      return {
        label: 'Réserver',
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

/**
 * Onglet Devis du dossier (refonte : 2026-12-09_REFONTE_PROCESSUS_TICKETING_REPONSE.md §2).
 * Un devis peut regrouper plusieurs compagnies ; il devient UNE réservation une fois approuvé.
 */
export default function Devis ({ onVoirReservation }: {
  /** Après la transformation, ou « Voir la réservation » : ouvrir la réservation */
  onVoirReservation?: (billetEnteteId: string) => void;
}) {

  const dispatch = useAppDispatch();
  const { canManage } = useAuthorization();
  // Articles des packages de la prestation chargée : secours si le devis n'a pas son instantané lignesArticle
  const lignesArticleEntete = useSelector((state: RootState) => state.prospectionsLignes.lignesArticle);
  const canManageTicketing = canManage(MODULE);

  const { items: devisList, loading, error } = useSelector((state: RootState) => state.devis);
  // Limite de crédit Odoo du client facturé (rappel ; le contrôle se fait à la confirmation de la réservation)
  const dossierActif = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);
  const dossierCommunId = dossierActif?.id ?? '';
  const prestationTicketing = dossierActif?.dossierCommunColab
    ?.find((c) => c.module?.nom?.toLowerCase() === 'ticketing')?.prestation?.[0]?.id || '';
  const recharger = () => { if (dossierCommunId) dispatch(fetchDevisByDossier(dossierCommunId)); };
  const credit = useCreditClient(dossierActif?.clientfacture?.id ?? null);
  const [openDevisId, setOpenDevisId] = useState<string | null>(null);
  const [statutFiltre, setStatutFiltre] = useState('');
  const [recherche, setRecherche] = useState('');
  const devisAffiches = devisList.filter((d) =>
    (!statutFiltre || d.statut === statutFiltre)
    && (!recherche.trim() || (d.reference ?? '').toLowerCase().includes(recherche.trim().toLowerCase())));

  const [lignePasseports, setLignePasseports] = useState<{ id: string; numeroDosRef: string; nombre?: number | null; dateDepart?: string | null } | null>(null);
  // Passeports à jour (avec fiches) lus par la fenêtre Passagers, par ligne : le compteur ne dépend pas du
  // rechargement des devis (dont les lignes peuvent être une copie figée)
  const [passeportsLus, setPasseportsLus] = useState<Record<string, PiecePasseport[]>>({});
  // Rappel rapide d'une ligne (« Rappels et Tâches »)
  const [rappelLigne, setRappelLigne] = useState<{ prestationId: string; ligne: Ligne } | null>(null);
  const [showAnnulationModal, setShowAnnulationModal] = useState(false);
  const [selectedDevisForCancel, setSelectedDevisForCancel] = useState<any | null>(null);
  const [annulationLoading, setAnnulationLoading] = useState(false);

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

  // Envoi du devis au client (WhatsApp, PDF, image) ; `renvoi` : le statut est déjà « envoyé », rien à enregistrer
  const [envoiDevis, setEnvoiDevis] = useState<{ id: string; reference: string; document: DevisListItem; renvoi: boolean } | null>(null);

  const isPendingLoading = pendingAction
    ? !!clientLoading[pendingAction.devisId] || !!transformerLoading[pendingAction.devisId]
    : false;

  const handleConfirmPending = () => {
    pendingAction?.run();
  };


  useEffect(() => {
    recharger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dossierCommunId]);

  // Le devis le plus récent s'ouvre d'office : ses lignes (passagers, PNR) sont visibles sans clic
  const devisOuvertAuto = useRef(false);
  useEffect(() => {
    if (devisOuvertAuto.current || devisList.length === 0) return;
    devisOuvertAuto.current = true;
    const plusRecent = [...devisList].sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0];
    if (plusRecent) setOpenDevisId((o) => o ?? plusRecent.id);
  }, [devisList]);

  const toggleDevis = (devisId: string) => {
    setOpenDevisId(openDevisId === devisId ? null : devisId);
  };

  /** Enregistre l'envoi du devis (CREER → DEVIS_A_APPROUVER) après la production du document */
  const enregistrerEnvoiDevis = async (devisId: string) => {
    setClientLoading((prev) => ({ ...prev, [devisId]: true }));
    try {
      await dispatch(updateApprouverDevisStatut({ enteteId: devisId })).unwrap();
      toast.success('Devis marqué « envoyé au client ». Vous pouvez maintenant le réserver.');
      recharger();
      return true;
    } catch {
      toast.error("Le document est prêt, mais l'envoi n'a pas été enregistré : réessayez.", 'Envoi du devis');
      return false;
    } finally {
      setClientLoading((prev) => ({ ...prev, [devisId]: false }));
    }
  };





  return (
        <div className="flex h-full min-h-0 overflow-hidden">
          <div className="flex-1 min-w-0 flex flex-col min-h-0">
            <EnTeteDossier etapes={ongletTicketingItems('Devis')} actions={<PastilleCredit etat={credit} />} infos={<DossierActifCard />} />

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
                            <h2 className="text-base font-semibold text-slate-900">Devis du dossier</h2>
                            <p className="text-xs text-slate-500">Envoi au client, approbation, puis transformation en réservation (une par devis).</p>
                          </div>
                          <div className="flex items-center gap-2">
                          <button type="button" onClick={recharger} title="Recharger les devis" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                            <FiRefreshCw size={12} aria-hidden="true" /> Actualiser
                          </button>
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
                          <th className="px-4 py-3 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">Compagnies</th>
                          <th className="px-4 py-3 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">Lignes</th>
                          <th className="px-4 py-3 text-right text-2xs font-semibold text-slate-500 whitespace-nowrap">Commission</th>
                          <th className="px-4 py-3 text-right text-2xs font-semibold text-slate-500 whitespace-nowrap">Total</th>
                          <th className="px-4 py-3 text-center text-2xs font-semibold text-slate-500 whitespace-nowrap">Statut</th>
                          <th className="px-4 py-3 text-right text-2xs font-semibold text-slate-500 whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loading ? (
                          <SkeletonTableRows columns={9} />
                        ) : devisAffiches.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-12 text-center text-tableau text-slate-400">
                              {devisList.length === 0 ? 'Aucun devis : cochez des lignes dans l’onglet Prospection.' : 'Aucun devis ne correspond à ces filtres.'}
                              {devisList.length > 0 && (
                                <button type="button" onClick={() => { setStatutFiltre(''); setRecherche(''); }}
                                  className="ml-2 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">
                                  Réinitialiser
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : devisAffiches.map((devis) => {
                          const lignes = lignesDuDevis(devis);
                          const compagnies = compagniesDuDevis(devis);
                          const reservationId = devis.reservationId ?? devis.billetEnteteId ?? null;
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
                          // Réservation : une par devis approuvé, rien n'est envoyé à Odoo (§3.1)
                          const handleCreateBillet = async () => {
                            setTransformerLoading((prev) => ({ ...prev, [devis.id]: true }));
                            try {
                              const response = await axios.post('/billet/entete', { devisId: devis.id });
                              if (response.data?.success && response.data?.data?.id) {
                                setPendingAction(null);
                                toast.success(`Réservation ${response.data.data.numeroBillet ?? ''} créée`.trim());
                                recharger();
                                onVoirReservation?.(response.data.data.id);
                              } else {
                                toast.error(response.data?.message || 'Erreur lors de la création de la réservation');
                              }
                            } catch (err: any) {
                              // 409 DEVIS_DEJA_RESERVE (data.billetEnteteId) / LIGNE_EMISE ; 400 devis non approuvé
                              const corps = err.response?.data;
                              setPendingAction(null);
                              toast.error(corps?.message || 'Erreur serveur', 'Transformation refusée');
                              if (corps?.code === 'DEVIS_DEJA_RESERVE' && corps?.data?.billetEnteteId) recharger();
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
                                <td className="px-4 py-3 text-slate-800">
                                  <div className="flex max-w-[280px] flex-wrap gap-1">
                                    {compagnies.length ? compagnies.map((c) => (
                                      <span key={c.fournisseur.id} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700" title={c.fournisseur.code}>
                                        {c.fournisseur.libelle}
                                      </span>
                                    )) : '—'}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{lignes.length}</td>
                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                  <p className="font-medium text-slate-800">{plageCommission(lignes) ?? '—'}</p>
                                  {lignes.length > 0 && (
                                    <p className="text-2xs font-semibold text-emerald-700" title="Commission obtenue : somme des commissions des lignes du devis">
                                      {fmtAriary(lignes.reduce((t: number, l: Ligne) => t + (Number(l.commissionEnAriary) || 0), 0)
                                        + articlesDevis.reduce((t, a) => t + (Number(a.montantCommissionAriary) || 0), 0))} Ar
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                                  {fmtAriary(devis.totalGeneral)} Ar
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <StatusBadge statut={devis.statut} />
                                </td>
                                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                  <div className="flex items-center justify-end gap-1.5">
                                    <PrimaryActionButton
                                      action={getPrimaryAction(
                                        devis.statut,
                                        reservationId ?? devis.transformeEnBilletAt,
                                        {
                                          onEnvoyerClient: () => setEnvoiDevis({
                                            id: devis.id, reference: devis.reference,
                                            document: devisPourPdf(devis, lignes, compagnies), renvoi: false,
                                          }),
                                          onTransformer: () => setPendingAction({
                                            devisId: devis.id,
                                            title: 'Réserver',
                                            message: `Réserver le devis ${devis.reference} ? Une seule réservation par devis ; rien n'est envoyé à Odoo à cette étape.`,
                                            confirmLabel: 'Réserver',
                                            tone: 'primary',
                                            run: handleCreateBillet,
                                          }),
                                          onVoirBillets: () => reservationId && onVoirReservation?.(reservationId),
                                        },
                                        { client: !!clientLoading[devis.id], transformer: !!transformerLoading[devis.id] },
                                        canManageTicketing,
                                      )}
                                    />
                                    {/* Nouvel envoi du document (WhatsApp, PDF, image) : le statut ne change pas */}
                                    {devis.statut !== 'CREER' && devis.statut !== 'ANNULER' && (
                                      <button type="button"
                                        onClick={() => setEnvoiDevis({
                                          id: devis.id, reference: devis.reference,
                                          document: devisPourPdf(devis, lignes, compagnies), renvoi: true,
                                        })}
                                        title="Renvoyer le devis au client (le statut ne change pas)"
                                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-200 bg-sky-50 px-3 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-100">
                                        <FiSend size={14} /> Renvoyer
                                      </button>
                                    )}
                                    <PdfDownloadButton
                                    // GET /devis/entete/:id (ce screen) garantit toujours `data` rempli,
                                    // contrairement à GET /devis (liste paginée globale) — d'où le non-null ici.
                                    data={devisPourPdf(devis, lignes, compagnies)}
                                    filename={`${devis.reference}.pdf`}
                                  />
                                    <RowMenu
                                      onOpen={() => setOpenDevisId(devis.id)}
                                      items={[
                                        {
                                          label: 'Voir la réservation',
                                          icon: <FiEye size={14} />,
                                          disabled: !reservationId,
                                          onClick: () => reservationId && onVoirReservation?.(reservationId),
                                        },
                                        {
                                          // Possible seulement si toutes les lignes de la réservation existante sont annulées (sinon 409)
                                          label: 'Nouvelle réservation',
                                          icon: <FiRefreshCw size={14} />,
                                          disabled: !reservationId || devis.statut === 'CREER' || devis.statut === 'ANNULER' || !canManageTicketing,
                                          onClick: () => setPendingAction({
                                            devisId: devis.id,
                                            title: 'Nouvelle réservation',
                                            message: `Refaire une réservation pour ${devis.reference} ? Possible seulement si toutes les lignes de la réservation actuelle sont annulées.`,
                                            confirmLabel: 'Transformer',
                                            tone: 'warning',
                                            run: handleCreateBillet,
                                          }),
                                        },
                                        {
                                          label: 'Annuler le devis',
                                          icon: <FiX size={14} />,
                                          danger: true,
                                          disabled: devis.statut === 'ANNULER' || !!reservationId || !canManageTicketing,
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
                                  <td colSpan={9} className="px-4 pb-5 pt-1">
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
                                              <th className="px-3 py-2 text-left font-medium text-slate-400 whitespace-nowrap">Passagers · réservation</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {compagnies.map((c) => (
                                            <Fragment key={c.fournisseur.id}>
                                            {compagnies.length > 0 && (
                                              <tr className="bg-slate-100/70">
                                                <td colSpan={8} className="px-3 py-1.5">
                                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                                    <Building2 size={12} aria-hidden="true" /> {c.fournisseur.libelle}
                                                    <span className="font-normal text-slate-500">· {c.lignes.length} ligne{c.lignes.length > 1 ? 's' : ''}</span>
                                                    {plageCommission(c.lignes) && <span className="font-normal text-slate-500">· commission {plageCommission(c.lignes)}</span>}
                                                    {Number(c.sousTotal) > 0 && <span className="font-normal text-slate-500">· sous-total {fmtAriary(c.sousTotal)} Ar</span>}
                                                  </span>
                                                </td>
                                              </tr>
                                            )}
                                            {c.lignes.map((ligne: Ligne) => {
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
                                                  {(devis.prestationId || devis.prestation?.id || prestationTicketing) && devis.statut !== 'ANNULER' && (
                                                    <button type="button" title="Créer un rappel pour cette ligne"
                                                      onClick={(e) => { e.stopPropagation(); setRappelLigne({ prestationId: devis.prestationId || devis.prestation?.id || prestationTicketing, ligne }); }}
                                                      className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-2xs font-medium text-amber-800 hover:bg-amber-100">
                                                      <Bell size={10} aria-hidden="true" /> Rappel
                                                    </button>
                                                  )}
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
                                                    Classe {libelleClasse(ligne.classe)}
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
                                                <td className="px-3 py-2 align-top">
                                                  {/* Passagers (fiche + image du passeport) et PNR, ligne par ligne. Retour : ceux de l'aller
                                                      (une seule réservation, le serveur range passeports et fiches sur l'aller). */}
                                                  {(() => {
                                                    // Ligne à jour (prospectionLigne du devis) : les lignes des compagnies peuvent venir de la
                                                    // copie figée à la création du devis, sans les passeports ni fiches ajoutés depuis
                                                    const source = (estRetour ? lignes.find((x: Ligne) => x.id === ligne.ligneAllerId) : lignes.find((x: Ligne) => x.id === ligne.id)) ?? ligne;
                                                    const pieces = passeportsLus[source.id] ?? source.passeports ?? [];
                                                    const nombre = Number(source.nombre) || 0;
                                                    const renseignes = pieces.filter(pieceAFiche).length;
                                                    if (estRetour) {
                                                      return <p className="text-2xs italic text-slate-500">PNR et passagers de l'aller{source.numeroReservation ? ` · ${source.numeroReservation}` : ''}</p>;
                                                    }
                                                    // PNR et passagers seulement une fois le devis envoyé au client (pas avant, ni sur un devis annulé)
                                                    if (devis.statut === 'CREER' || devis.statut === 'ANNULER') {
                                                      return (
                                                        <p className="max-w-[200px] text-2xs italic text-slate-400">
                                                          {devis.statut === 'CREER' ? 'Après l’envoi du devis au client' : '—'}
                                                        </p>
                                                      );
                                                    }
                                                    return (
                                                      <div className="flex min-w-[190px] flex-col items-start gap-1.5">
                                                        <ChampPnrLigne ligneId={source.id} valeur={source.numeroReservation} onEnregistre={recharger} />
                                                        {pieces.length > 0 && (
                                                          <ul className="max-w-[220px] space-y-0.5">
                                                            {pieces.map((pc) => (
                                                              <li key={pc.id} className="flex items-center gap-1 truncate text-2xs">
                                                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${pieceAFiche(pc) ? 'bg-emerald-500' : 'bg-amber-400'}`} aria-hidden="true" />
                                                                <a href={urlFichier(pc.chemin)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
                                                                  className={`truncate hover:underline ${pieceAFiche(pc) ? 'font-medium text-slate-800' : 'text-amber-700'}`}
                                                                  title={pc.nomOriginal}>{pieceAFiche(pc) ? nomFiche(pc) : `${pc.nomOriginal} (fiche à remplir)`}</a>
                                                              </li>
                                                            ))}
                                                          </ul>
                                                        )}
                                                        <button type="button" onClick={(e) => { e.stopPropagation(); setLignePasseports({ id: source.id, numeroDosRef: source.numeroDosRef, nombre: source.nombre, dateDepart: source.dateHeureDepart }); }}
                                                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs font-semibold ${
                                                            nombre > 0 && renseignes >= nombre
                                                              ? 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                                              : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}>
                                                          <UserPlus size={11} aria-hidden="true" />
                                                          {pieces.length ? 'Passagers' : '+ Passager'}
                                                          {nombre > 0 && <span className="tabular-nums opacity-80">· {renseignes}/{nombre}</span>}
                                                        </button>
                                                      </div>
                                                    );
                                                  })()}
                                                </td>
                                              </tr>
                                              );
                                            })}
                                            </Fragment>
                                            ))}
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
                                                  <td colSpan={2} />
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

            {rappelLigne && (() => {
              const l = rappelLigne.ligne;
              const depart = l.dateHeureDepart ? new Date(l.dateHeureDepart).toLocaleDateString('fr-FR', { dateStyle: 'medium' }) : '';
              const vol = [l.numeroVol, l.itineraire, depart && `le ${depart}`].filter(Boolean).join(' ');
              return createPortal(
                <RappelRapideModal prestationId={rappelLigne.prestationId} prospectionLigneId={l.ligneAllerId || l.id}
                  objetDefaut={`Relancer le client : ${vol}`} sousTitre={`Ligne ${l.numeroDosRef || ''} · ${vol}`}
                  onFermer={() => setRappelLigne(null)} />,
                document.body,
              );
            })()}

            <PasseportsLigneModal ligne={lignePasseports} onFermer={() => setLignePasseports(null)}
              onModifie={(p) => { if (lignePasseports) setPasseportsLus((m) => ({ ...m, [lignePasseports.id]: p })); }} />

            {envoiDevis && createPortal(
              <EnvoiDocumentModal
                titre={`${envoiDevis.renvoi ? 'Renvoyer' : 'Envoyer'} le devis ${envoiDevis.reference} au client`}
                sousTitre={envoiDevis.renvoi ? 'Nouvel envoi du document ; le statut du devis ne change pas' : 'Le devis passera « Envoyé au client »'}
                document={envoiDevis.document}
                nomFichier={`${envoiDevis.reference}.pdf`}
                messageDefaut={`Bonjour, voici votre devis ${envoiDevis.reference}.`}
                enregistrer={envoiDevis.renvoi ? undefined : () => enregistrerEnvoiDevis(envoiDevis.id)}
                note={`L’envoi au client se fait hors de l’application (WhatsApp, e-mail). Ce bouton produit le document${
                  envoiDevis.renvoi ? '.' : ' et passe le devis « Envoyé au client ».'}`}
                onFermer={() => setEnvoiDevis(null)}
                onTermine={() => setEnvoiDevis(null)}
              />,
              document.body,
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
                    recharger();
                    setShowAnnulationModal(false);
                    setSelectedDevisForCancel(null);
                  } catch (err: any) {
                    toast.error(err || 'Erreur lors de l\'annulation');
                  } finally {
                    setAnnulationLoading(false);
                  }
                }}
                lignes={lignesDuDevis(selectedDevisForCancel)}
                loading={annulationLoading}
              />
            )}

          </div>
        </div>
  );
}