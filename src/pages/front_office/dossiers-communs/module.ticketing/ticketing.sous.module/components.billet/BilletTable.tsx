import React, { useLayoutEffect, useRef, useState } from 'react';
import type { BilletLigne, ServiceProspectionLigne, ServiceSpecifique } from '../../../../../../app/front_office/billetSlice';
import { FiChevronDown, FiChevronRight, FiFilter, FiList, FiGrid, FiX } from 'react-icons/fi';
import { ChevronRight as ChevronGroupe } from 'lucide-react';
import { BilletActions } from './BilletActions';
import OdooEnvoisStatus from './OdooEnvoisStatus';
import { PassagersCell } from './PassagersCell';
import { MiniaturePreuve } from '../../../../../../components/ui/Preuve';
import HistoriquePiecesJointes from './HistoriquePiecesJointes';
import ReprogrammationsLigne from './ReprogrammationsLigne';
import AnnulationLigne from './AnnulationLigne';
import FraisLigne from './FraisLigne';
import { afficheFraisSeuls } from './utils/affichageLigne';
import { etatCorrection } from './utils/correctionLigne';
import EcheanceReservation from './EcheanceReservation';
import EnvoiEbilletModal from '../SousMenuPrestation/EnvoiEbilletModal';
import {
  CLASSES_TON,
  estEnAttente,
  motifRefusEmissionDirecte,
  estLectureSeule,
  estLigneFrais,
  estTerminee,
  libelleFacture,
  libelleLigne,
  libelleNature,
  peutAnnuler,
  peutMettreAJourResa,
  peutReprogrammer,
  peutReserver,
  peutSaisirNumeros,
  motifRefusConfirmation,
} from './utils/billetStatuts';

import { fmtAriary, fmtDevise, fmtNombre } from '../../../../../../utils/format';
import { urlFichier } from '../../../../../../service/env';
import { AlertTriangle, Building2, Coins, History, Lock, Plane, Repeat, Send, ShieldCheck, Ticket, User } from 'lucide-react';
import SelecteurVuesPrix from '../../prospection/SelecteurVuesPrix';
import BarreGroupes from '../../prospection/BarreGroupes';
import { useGroupesMasques } from '../../prospection/groupesMasques';
import { CellulesBillet, EnTeteGroupeBillet, SousEnTetesBillet } from '../../prospection/ColonnesPrixBillet';
import { aEmission, aResa, useVuesPrix } from '../../prospection/vuesPrix';
import type { ControleCreditBillet } from './utils/creditBillet';
import { montantClientBilletLigne, texteBlocage } from './utils/creditBillet';
import { Link } from 'react-router-dom';
import { lienDemandeHotel, STATUT_DEMANDE_HOTEL, type StatutDemandeHotel } from '../../../../../../app/front_office/demandeHotel';
import { estLigneBilletPackage, groupeDeLigne } from './utils/packageLigne';
import { fmtPctCommission } from '../../../../../../app/front_office/packageTypes';
import { CommissionIncluse } from '../../prospection/CommissionPackage';
import { libelleClasse } from '../../../../../../app/front_office/classeVol';

// --- Sous-composant pour les cellules de prix (évite la répétition et les erreurs de rendu) ---
// Lignes MODIFICATION / ANNULATION : seuls les frais s'affichent (barre sous la ligne), pas les prix
// (FRONTEND_PROMPT_LIGNE_MODIFIEE_FRAIS.md). Fourni par ligne autour des cellules.
/** Ligne achetée avec au moins un e-billet (hors retour d'un aller-retour, qui partage ceux de l'aller) */
const aDesEbillets = (l: BilletLigne) =>
  !l.billetLigneAllerId && l.statut !== 'ANNULER' && (l.billet ?? []).some((b) => b.statut !== 'ANNULER' && !!b.pjBillet);

const MasquerPrix = React.createContext(false);
// Ligne d'un package avec un prix total, ou retour d'un aller-retour : les prix client sont « Inclus »
// (FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md §4, 2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md §5). Valeur = infobulle.
const PrixInclus = React.createContext<string | null>(null);

const PriceCell = ({ value, isCurrency = false, className = "", client = false }: { value: number, isCurrency?: boolean, className?: string, client?: boolean }) => {
  const masquer = React.useContext(MasquerPrix);
  const titreInclus = React.useContext(PrixInclus);
  if (titreInclus && client && !masquer) {
    return <td className="px-3 py-2 text-right text-2xs font-medium text-violet-700" title={titreInclus}>Inclus</td>;
  }
  return (
    <td className={`px-3 py-2 text-right ${masquer ? 'text-slate-300' : className}`}>
      {masquer ? '—' : isCurrency ? fmtDevise(value) : fmtNombre(value)}
    </td>
  );
};

/** Somme de montants (billet + service + pénalité) ; undefined si aucun n'est renseigné */
const somme = (...valeurs: (number | string | null | undefined)[]): number => {
  const nombres = valeurs.filter((v) => v !== null && v !== undefined && v !== '').map(Number).filter((n) => !Number.isNaN(n));
  return (nombres.length ? nombres.reduce((a, b) => a + b, 0) : undefined) as number;
};

/**
 * Commission de la ligne de prospection, répartie billet / service.
 * Le backend ne renvoie que le total : même taux sur billet, service et pénalité, donc on répartit
 * au prorata des montants compagnie. Le total inclut la commission sur la pénalité.
 */
const commissionProspection = (p: {
  commissionEnAriary?: number | null; montantBilletCompagnieAriary?: number | null;
  montantServiceCompagnieAriary?: number | null; montantPenaliteCompagnieAriary?: number | null;
} | null | undefined) => {
  const total = Number(p?.commissionEnAriary) || 0;
  const billet = Number(p?.montantBilletCompagnieAriary) || 0;
  const service = Number(p?.montantServiceCompagnieAriary) || 0;
  const cie = billet + service + (Number(p?.montantPenaliteCompagnieAriary) || 0);
  return cie > 0
    ? { billet: (total * billet) / cie, service: (total * service) / cie, total }
    : { billet: total, service: 0, total };
};

/** Commission (billet / service / total) : « — » si absente ou nulle */
const ComCell = ({ value, devise = false, total = false }: { value?: number | null; devise?: boolean; total?: boolean }) => {
  const masquer = React.useContext(MasquerPrix);
  if (masquer) return <td className="px-3 py-2 text-right text-slate-300">—</td>;
  const v = value === null || value === undefined || Number(value) === 0 ? undefined : Number(value);
  return (
    <td className={`px-3 py-2 text-right tabular-nums text-green-700 ${total ? 'font-semibold' : ''}`}>
      {v === undefined ? <span className="text-slate-300">—</span> : devise ? fmtDevise(v) : fmtNombre(v)}
    </td>
  );
};

interface BilletTableProps {
  loading?: boolean;
  lignes: any[];
  groups: any[];
  billet: any;
  billetLignes: any[];
  handleOpenReservation: (ligne: any) => void;
  handleOpenEmission: (ligne: any) => void;
  // « Modifier » : choix mise à jour de la réservation / reprogrammation (ou reprogrammation directe si achetée)
  handleModifier: (ligne: BilletLigne) => void;
  handleRemove: (ligne: BilletLigne) => void;
  serviceById: Map<string, ServiceSpecifique>;
  handleReporter: (ligne: BilletLigne) => void;
  envoiOdooEnCours: 'VENTE' | 'ACHAT' | null;
  onRenvoyerAchat: () => void;
  onActualiser: () => void;
  onApprouver: (billetId: string) => void;
  onShowEmission: () => void;
  onAnnulerReservation?: () => void;
  onAnnulerEmission?: () => void;
  /** Utilisateur ADMIN : peut traiter les demandes de correction */
  estAdmin?: boolean;
  /** Limite de crédit Odoo : lignes bloquées et messages (utils/creditBillet.ts) */
  creditBillet?: ControleCreditBillet;
  /** Mode « Demander un hôtel » : un bouton radio par ligne pour choisir le vol */
  selectionHotel?: { ligneId: string | null; onChoisir: (ligneId: string) => void };
  /** Mode « Émission directe » : cases à cocher sur les lignes (numéros saisis, pas encore émises) */
  selectionDirecte?: { coches: Set<string>; onBasculer: (ligneId: string) => void };
  /** Mode « Confirmer » (refonte §4.2) : cases à cocher sur les lignes acceptées par le client */
  selectionConfirmation?: { coches: Set<string>; onBasculer: (ligneId: string) => void };
  /** Onglet du dossier (Réservation / Émission) : boutons d'entête affichés */
  mode?: 'reservation' | 'emission';
  /** « Envoyer au client », à côté de « Envoyer à Odoo » */
  onEnvoyerClient?: (lignes: BilletLigne[]) => void;
  /** « Accord du client », à côté de « Envoyer à Odoo » */
  onAccordClient?: (lignes: BilletLigne[]) => void;
  /** « Transformer en émission », après « Envoyer à Odoo » */
  onTransformerEmission?: (lignes: BilletLigne[]) => void;
  /** Boutons en fin de ligne d'actions (PDF client / direction) */
  actionsFin?: React.ReactNode;
  /** Ligne visible mais sans action ici (ex. passée dans l'onglet Émission) : message affiché à la place des boutons */
  actionsAilleurs?: (ligne: BilletLigne) => string | null;
  onTraiterDemande?: (ligne: BilletLigne) => void;
}
// ────────────────────────────────────────────────
// Sous-composant pour afficher les services spécifiques
// ────────────────────────────────────────────────
const ServicesSpecifiquesCell = ({
  services,
}: {
  services: ServiceProspectionLigne[] | undefined;
}) => {
  if (!services || services.length === 0) {
    return <span className="text-slate-400 text-xs">—</span>;
  }

  // Une seule ligne : services actifs en pastilles, ceux à « Non » regroupés (détail au survol)
  const non = services.filter((svc) => svc.valeur === 'false' || svc.valeur === '');
  const actifs = services.filter((svc) => !non.includes(svc));
  return (
    <div className="flex flex-row flex-nowrap items-center gap-1 whitespace-nowrap">
      {non.length > 0 && (
        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-2xs font-medium text-slate-500"
          title={`Non : ${non.map((svc) => svc.serviceSpecifique?.libelle ?? '—').join(', ')}`}>
          {non.length} non
        </span>
      )}
      {actifs.map((svc) => {
        const libelle = svc.serviceSpecifique?.libelle ?? '—';
        const valeur =
          svc.valeur === 'true'  ? 'Oui' :
          svc.valeur === 'false' ? 'Non' :
          svc.valeur;

        return (
          <span
            key={svc.id}
            className="whitespace-nowrap px-2 py-0.5 bg-indigo-50 text-indigo-700 text-xs font-medium rounded border border-indigo-200"
            title={svc.serviceSpecifique?.code ?? ''}
          >
            {libelle} : {valeur}
          </span>
        );
      })}
    </div>
  );
};

/** Plusieurs preuves d'une ligne : petites miniatures côte à côte (2026-12-17_PREUVES_MULTIPLES_REPONSE) */
const PreuvesLigne = ({ chemins, premier, libelle }: { chemins?: string[]; premier?: string | null; libelle: string }) => {
  const liste = chemins?.length ? chemins : premier ? [premier] : [];
  if (liste.length <= 1) return <MiniaturePreuve chemin={liste[0]} libelle={libelle} taille="sm" />;
  return (
    <span className="flex items-center gap-1">
      {liste.map((c, i) => <MiniaturePreuve key={c} chemin={c} libelle={`${libelle} (${i + 1}/${liste.length})`} taille="sm" />)}
    </span>
  );
};

const BilletTable: React.FC<BilletTableProps> = ({
  loading = false,
  lignes,
  billet,
  handleOpenReservation,
  handleOpenEmission,
  handleModifier,
  handleRemove,
  handleReporter,
  billetLignes,
  envoiOdooEnCours,
  onRenvoyerAchat,
  onActualiser,
  onApprouver,
  onShowEmission,
  onAnnulerReservation,
  onAnnulerEmission,
  estAdmin = false,
  onTraiterDemande,
  creditBillet,
  selectionHotel,
  selectionDirecte,
  selectionConfirmation,
  mode,
  actionsAilleurs,
  onEnvoyerClient,
  onAccordClient,
  onTransformerEmission,
  actionsFin,
}) => {
  const [sortOriginAsc, setSortOriginAsc] = useState(true);
  // Présentation (22/12) : « simple » = une ligne lisible par vol (prix, commission, état, actions) et le détail complet
  // à la demande ; « tableau complet » = l'ancien tableau de toutes les colonnes. Choix mémorisé par onglet.
  const clePresentation = `billet.presentation.${mode ?? 'page'}`;
  const [presentation, setPresentationEtat] = useState<'simple' | 'tableau'>(() => {
    try {
      const v = localStorage.getItem(clePresentation);
      if (v === 'simple' || v === 'tableau') return v;
    } catch { /* stockage indisponible */ }
    return mode === 'reservation' || mode === 'emission' ? 'simple' : 'tableau';
  });
  const setPresentation = (v: 'simple' | 'tableau') => {
    setPresentationEtat(v);
    try { localStorage.setItem(clePresentation, v); } catch { /* stockage indisponible */ }
  };
  const simple = presentation === 'simple';
  /** Lignes dont tout le détail est ouvert (vue simple) */
  const [detailsOuverts, setDetailsOuverts] = useState<Set<string>>(new Set());
  const basculerDetails = (id: string) => setDetailsOuverts((prev) => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  /** Colonnes du tableau complet affichées : toujours en vue tableau, en vue simple dès qu'un détail est ouvert */
  const colonnesVisibles = !simple || detailsOuverts.size > 0;
  // Ligne dont on affiche l'historique des fichiers
  const [historiqueLigne, setHistoriqueLigne] = useState<BilletLigne | null>(null);
  /** Envoi des e-billets d'une ligne achetée au client (WhatsApp : lien ou PDF) */
  const [envoiEbillet, setEnvoiEbillet] = useState<BilletLigne | null>(null);

  // ── Prix affichés : Prospection / Résa / Émission (choix libre, mémorisé pour l'écran billet) ──
  const { vues, setVues, afficher } = useVuesPrix('billet.vuesPrix', ['PROSPECTION', 'RESA']);
  const compteursVues = {
    RESA: lignes.filter((l) => aResa(l)).length,
    EMISSION: lignes.filter((l) => aEmission(l)).length,
  };

  // On trie les lignes (copie pour ne pas muter la prop)
  // Regroupement par compagnie (comme la prospection) : chaque groupe se replie, état mémorisé
  const compagnieDe = (l: BilletLigne) =>
    l.prospectionLigne?.fournisseur?.libelle || billet?.prospectionEntete?.fournisseur?.libelle || '—';
  const [compagniesRepliees, setCompagniesRepliees] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('billet.compagniesRepliees') ?? '[]')); } catch { return new Set(); }
  });
  const basculerCompagnie = (nom: string) => setCompagniesRepliees((prev) => {
    const n = new Set(prev);
    if (n.has(nom)) n.delete(nom); else n.add(nom);
    try { localStorage.setItem('billet.compagniesRepliees', JSON.stringify([...n])); } catch { /* stockage indisponible */ }
    return n;
  });
  // Nombre de colonnes du tableau (pour la ligne de titre d'une compagnie), mesuré sur l'en-tête
  const tableRef = useRef<HTMLTableElement>(null);
  const [nbColonnes, setNbColonnes] = useState(40);
  useLayoutEffect(() => {
    const ligne = tableRef.current?.querySelector('tbody tr[data-ligne-billet]');
    if (!ligne) return;
    const n = [...ligne.children].reduce((t, c) => t + ((c as HTMLTableCellElement).colSpan || 1), 0);
    if (n && n !== nbColonnes) setNbColonnes(n);
  });
  // % de commission appliqué à la ligne (package : celui de la ligne) ; retour : compris dans l'aller
  const pctCommission = (l: BilletLigne): string | null => {
    const p = l.prospectionLigne as (BilletLigne['prospectionLigne'] & { commissionAppliquer?: number | string | null; commissionPct?: number | string | null }) | undefined;
    const v = p?.packageGroupeId ? p?.commissionPct : p?.commissionAppliquer;
    return v != null && String(v) !== '' && !Number.isNaN(Number(v)) ? `${fmtNombre(Number(v))} %` : null;
  };

  const sortedLignes = [...lignes].sort((a, b) => {
    const valA = (a.referenceLine || '').toString().trim().toLowerCase();
    const valB = (b.referenceLine || '').toString().trim().toLowerCase();
    
    if (valA < valB) return sortOriginAsc ? -1 : 1;
    if (valA > valB) return sortOriginAsc ? 1 : -1;
    return 0;
  });

  const groupesCompagnie: { nom: string; lignes: typeof sortedLignes }[] = [];
  sortedLignes.forEach((l) => {
    const nom = compagnieDe(l);
    const g = groupesCompagnie.find((x) => x.nom === nom);
    if (g) g.lignes.push(l); else groupesCompagnie.push({ nom, lignes: [l] });
  });
  const lignesAffichees = groupesCompagnie.flatMap((g) => g.lignes);

  const toggleSortOrigin = () => {
    setSortOriginAsc(prev => !prev);
  };

  // Groupes de colonnes MASQUÉS (0 colonne), mémorisés — voir BarreGroupes.tsx
  const [collapsedGroups, setCollapsedGroups] = useGroupesMasques('billet.groupesMasques', {
    infosVol: false,
    puCieDevise: false,
    puCieAriary: false,
    puClientDevise: false,
    puClientAriary: false,
    mtCieDevise: false,
    mtCieAriary: false,
    mtClientDevise: false,
    mtClientAriary: false,
    mtResa: false,
    commissions: false,
    annulation: false,
    services: false,
  });

  const toggleGroup = (group: keyof typeof collapsedGroups) => {
    setCollapsedGroups(prev => ({ ...prev, [group]: !prev[group] }));
  };


  if (lignes.length === 0) {
    return (
      <div className="p-12 text-center text-slate-500">
        Aucune ligne enregistrée pour ce billet
      </div>
    );
  }

  // En-têtes des colonnes : en haut du tableau complet ; en vue simple, au-dessus de chaque ligne dont le détail est ouvert
  const lignesEnTete = (
    <>
              {/* Ligne 1 — groupes */}
              <tr className="border-b-2 border-slate-300">
                {/* Colonnes fixes (rowSpan=2) */}
                {selectionConfirmation && (
                  <th rowSpan={2} className="px-3 py-3 text-center font-semibold text-blue-800 uppercase bg-blue-50 w-20" title="Cochez les lignes confirmées à envoyer à Odoo">Envoyer</th>
                )}
                {selectionDirecte && (
                  <th rowSpan={2} className="px-3 py-3 text-center font-semibold text-amber-800 uppercase bg-amber-50 w-16" title="Cochez les lignes à émettre directement">Directe</th>
                )}
                {selectionHotel && (
                  <th rowSpan={2} className="px-3 py-3 text-center font-semibold text-emerald-800 uppercase bg-emerald-50 w-16" title="Choisissez la ligne du vol pour la demande d'hôtel">Hôtel</th>
                )}
                <th rowSpan={2} className="px-4 py-3 text-center font-semibold text-slate-700 uppercase bg-slate-100 w-12">N°</th>
                <th rowSpan={2} className="px-4 py-3 text-left font-semibold text-slate-700 uppercase bg-slate-100 min-w-[130px]">N° Dos Ref</th>
                <th rowSpan={2} className="px-4 py-3 text-left font-semibold text-slate-700 uppercase bg-slate-100">Origin Ligne</th>
                <th rowSpan={2} className="px-4 py-3 text-left font-semibold text-slate-700 uppercase bg-slate-100">Compagnie</th>
                <th rowSpan={2} className="px-4 py-3 text-left font-semibold text-slate-700 uppercase bg-slate-100">N° Résa</th>
                <th rowSpan={2} className="px-4 py-3 text-right font-semibold text-slate-700 uppercase bg-slate-100">Taux Prospection</th>
                <th rowSpan={2} className="px-4 py-3 text-right font-semibold text-slate-700 uppercase bg-slate-100">Taux Resa</th>
                <th rowSpan={2} className="px-4 py-3 text-center font-semibold text-slate-700 uppercase bg-slate-100">Statut</th>
                <th rowSpan={2} className="px-4 py-3 text-center font-semibold text-slate-700 uppercase bg-slate-100">Nb pax</th>
                <th rowSpan={2} className="px-3 py-3 text-right font-semibold text-slate-700 uppercase bg-slate-100 whitespace-nowrap" title="% de commission appliqué à la ligne">% Comm.</th>

                {/* Groupe Infos Vol */}
                {!collapsedGroups.infosVol && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={12}
                  onClick={() => toggleGroup('infosVol')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-slate-700 border-x border-slate-500 cursor-pointer hover:bg-slate-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Plane size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Infos Vol
                    <span className="text-slate-300 text-xs">✕</span>
                  </div>
                </th>
                )}

                {afficher.PROSPECTION && (<>
                {/* ********************** Prix Prospection ********************** */}
                {/* Groupe PU Cie Devise */}
                {!collapsedGroups.puCieDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={6}
                  onClick={() => toggleGroup('puCieDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Cie Devise Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe PU Cie Ariary */}
                {!collapsedGroups.puCieAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('puCieAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Cie Ariary Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe PU Client Devise */}
                {!collapsedGroups.puClientDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('puClientDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Client Devise Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe PU Client Ariary */}
                {!collapsedGroups.puClientAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('puClientAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Client Ariary Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Cie Devise */}
                {!collapsedGroups.mtCieDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtCieDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Cie Devise Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Cie Ariary */}
                {!collapsedGroups.mtCieAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtCieAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Cie Ariary Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Client Devise */}
                {!collapsedGroups.mtClientDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtClientDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Client Devise Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Client Ariary */}
                {!collapsedGroups.mtClientAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtClientAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Client Ariary Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Réservation */}
                {!collapsedGroups.mtResa && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={2}
                  onClick={() => toggleGroup('mtResa')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-emerald-700 border-x border-emerald-500 cursor-pointer hover:bg-emerald-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Ticket size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Totaux Ar Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Commission Prospection (masqué avec le groupe « Commissions ») */}
                {!collapsedGroups.commissions && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('commissions')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-green-700 border-x border-green-500 cursor-pointer hover:bg-green-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Coins size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Commission Prospection
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                </>)}

                {afficher.RESA && (<>
                {/* ****************************** Prix Reservation ****************************** */}

                {/* Groupe PU Cie Devise */}
                {!collapsedGroups.puCieDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('puCieDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Cie Devise Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe PU Cie Ariary */}
                {!collapsedGroups.puCieAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('puCieAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Cie Ariary Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe PU Client Devise */}
                {!collapsedGroups.puClientDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('puClientDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Client Devise Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe PU Client Ariary */}
                {!collapsedGroups.puClientAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('puClientAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />PU Client Ariary Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Cie Devise */}
                {!collapsedGroups.mtCieDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtCieDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Cie Devise Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Cie Ariary */}
                {!collapsedGroups.mtCieAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtCieAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Building2 size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Cie Ariary Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Client Devise */}
                {!collapsedGroups.mtClientDevise && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtClientDevise')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Client Devise Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Client Ariary */}
                {!collapsedGroups.mtClientAriary && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={3}
                  onClick={() => toggleGroup('mtClientAriary')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <User size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Mt Client Ariary Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Mt Réservation */}
                {!collapsedGroups.mtResa && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={2}
                  onClick={() => toggleGroup('mtResa')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-violet-700 border-x border-violet-500 cursor-pointer hover:bg-violet-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Ticket size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Totaux Ar Réservation
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                </>)}

                {/* Prix Émission */}
                {afficher.EMISSION && (
                  <EnTeteGroupeBillet vue="EMISSION" showPenalite collapsed={false} />
                )}

                {/* Groupe Commissions */}
                {!collapsedGroups.commissions && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={6}
                  onClick={() => toggleGroup('commissions')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-green-700 border-x border-green-500 cursor-pointer hover:bg-green-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <Coins size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Commissions
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Groupe Annulation */}
                {!collapsedGroups.annulation && (
                <th
                  title="Masquer ce groupe (réaffichable avec les puces « Groupes »)"
                  colSpan={2}
                  onClick={() => toggleGroup('annulation')}
                  className="px-4 py-2 text-center font-bold text-white uppercase bg-orange-700 border-x border-orange-500 cursor-pointer hover:bg-orange-600 transition-colors select-none"
                >
                  <div className="flex items-center justify-center gap-2">
                    <AlertTriangle size={14} aria-hidden="true" className="inline -mt-0.5 mr-1 shrink-0" />Conditions
                    <span className="text-xs">✕</span>
                  </div>
                </th>
                )}

                {/* Services + Actions fixes */}
                <th rowSpan={2} className="px-4 py-3 text-left font-semibold text-slate-700 uppercase bg-slate-100">Mode de paiement</th>
                <th rowSpan={2} className="px-4 py-3 text-left font-semibold text-slate-700 uppercase bg-slate-100">Services</th>
                <th rowSpan={2} className="px-4 py-3 text-left font-semibold text-slate-700 uppercase bg-slate-100 min-w-[600px]">
                  Passagers & Billets
                </th>
                <th rowSpan={2} className="px-4 py-3 text-center font-semibold text-slate-700 uppercase bg-slate-100 min-w-[380px]">Preuves</th>
                <th rowSpan={2} className="px-4 py-3 text-center font-semibold text-slate-700 uppercase bg-slate-100 min-w-[220px]">Actions</th>
              </tr>

              {/* Ligne 2 — sous-en-têtes */}
              <tr>
                {/* Infos Vol */}
                {!collapsedGroups.infosVol && (
                  <>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10">Avion</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10">N° Vol</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10">Compagnie</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10">Itinéraire</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10">Classe</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500 bg-slate-800/10">Type pax</th>
                    <th className="px-4 py-2 text-center text-xs font-semibold text-slate-500 bg-slate-800/10">Date départ</th>
                    <th className="px-4 py-2 text-center text-xs font-semibold text-slate-500 bg-slate-800/10">Date arrivée</th>
                    <th className="px-4 py-2 text-center text-xs font-semibold text-slate-500 bg-slate-800/10">Aéroport départ</th>
                    <th className="px-4 py-2 text-center text-xs font-semibold text-slate-500 bg-slate-800/10">Aéroport arrivée</th>
                    <th className="px-4 py-2 text-center text-xs font-semibold text-slate-500 bg-slate-800/10">Durée vol</th>
                    <th className="px-4 py-2 text-center text-xs font-semibold text-slate-500 bg-slate-800/10">Durée escale</th>
                  </>
                )}

                {afficher.PROSPECTION && (<>
                {/* PU Cie Devise */}
                {!collapsedGroups.puCieDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Taux Taxe</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Taxe Devise</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Taxe Ariary</th>
                  </>
                )}

                {/* PU Cie Ariary */}
                {!collapsedGroups.puCieAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité Ar</th>
                  </>
                )}

                {/* PU Client Devise */}
                {!collapsedGroups.puClientDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité</th>
                  </>
                )}

                {/* PU Client Ariary */}
                {!collapsedGroups.puClientAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité Ar</th>
                  </>
                )}

                {/* Mt Cie Devise */}
                {!collapsedGroups.mtCieDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité</th>
                  </>
                )}

                {/* Mt Cie Ariary */}
                {!collapsedGroups.mtCieAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité Ar</th>
                  </>
                )}

                {/* Mt Client Devise */}
                {!collapsedGroups.mtClientDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité</th>
                  </>
                )}

                {/* Mt Client Ariary */}
                {!collapsedGroups.mtClientAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50">Pénalité Ar</th>
                  </>
                )}

                {/* Totaux Ar : billet + service + pénalité */}
                {!collapsedGroups.mtResa && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50" title="Total payé à la compagnie : billet + service + pénalité (Ar)">Total Cie</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-emerald-800 bg-emerald-50" title="Total facturé au client : billet + service + pénalité, taxe incluse (Ar)">Total client</th>
                  </>
                )}

                {/* Commission Prospection */}
                {!collapsedGroups.commissions && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50" title="Commission gagnée sur le billet (prix de prospection)">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50" title="Commission gagnée sur le service (prix de prospection)">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50" title="Commission totale de la ligne : billet + service + pénalité">Total Ar</th>
                  </>
                )}

                </>)}

                {afficher.RESA && (<>
                {/* ********************** Prix resa ******************* */}

                {/* PU Cie Devise */}
                {!collapsedGroups.puCieDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité</th>
                  </>
                )}

                {/* PU Cie Ariary */}
                {!collapsedGroups.puCieAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité Ar</th>
                  </>
                )}

                {/* PU Client Devise */}
                {!collapsedGroups.puClientDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité</th>
                  </>
                )}

                {/* PU Client Ariary */}
                {!collapsedGroups.puClientAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité Ar</th>
                  </>
                )}

                {/* Mt Cie Devise */}
                {!collapsedGroups.mtCieDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité</th>
                  </>
                )}

                {/* Mt Cie Ariary */}
                {!collapsedGroups.mtCieAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité Ar</th>
                  </>
                )}

                {/* Mt Client Devise */}
                {!collapsedGroups.mtClientDevise && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité</th>
                  </>
                )}

                {/* Mt Client Ariary */}
                {!collapsedGroups.mtClientAriary && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50">Pénalité Ar</th>
                  </>
                )}

                {/* Totaux Ar : billet + service + pénalité */}
                {!collapsedGroups.mtResa && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50" title="Total payé à la compagnie : billet + service + pénalité (Ar)">Total Cie</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-violet-800 bg-violet-50" title="Total facturé au client : billet + service + pénalité, taxe incluse (Ar)">Total client</th>
                  </>
                )}

                </>)}

                {afficher.EMISSION && <SousEnTetesBillet vue="EMISSION" collapsed={false} showPenalite />}

                {/* Commissions */}
                {!collapsedGroups.commissions && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50">Billet</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50">Service</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50" title="Commission de résa : billet + service + pénalité">Total</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50">Billet Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50">Service Ar</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-green-700 bg-green-50" title="Commission de résa : billet + service + pénalité">Total Ar</th>
                  </>
                )}

                {/* Conditions */}
                {!collapsedGroups.annulation && (
                  <>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-orange-700 bg-orange-50">Modif</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-orange-700 bg-orange-50">Annulation</th>
                  </>
                )}
              </tr>
    </>
  );

  return (
    <div className="relative overflow-x-auto" aria-busy={loading}>
      {/* Voile pendant un re-fetch : le tableau reste visible mais non cliquable (évite les doubles actions) */}
      {loading && (
        <div className="absolute inset-0 z-20 flex items-start justify-center pt-16 bg-white/60 backdrop-blur-[1px]">
          <div className="flex items-center gap-3 px-4 py-2 bg-white rounded-lg shadow border border-slate-200">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
            <span className="text-sm font-medium text-slate-600">Mise à jour…</span>
          </div>
        </div>
      )}
      <div className="bg-white overflow-hidden border border-slate-300">
        {/* Titre + icône filtre */}
        <div className="border-b p-3 border-slate-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-tableau font-semibold text-slate-800 flex items-center gap-2 whitespace-nowrap">
              Lignes du billet
            </h2>
            <div role="radiogroup" aria-label="Présentation des lignes" className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium ring-1 ring-slate-200">
              {([['simple', 'Vue simple', FiList, 'Une ligne lisible par vol : prix, commission, état et actions ; « Détails » ouvre tout'],
                ['tableau', 'Tableau complet', FiGrid, 'Toutes les colonnes (prix compagnie / client, devise / Ar, preuves…)']] as const).map(([v, lib, Icone, aide]) => (
                <button key={v} type="button" role="radio" aria-checked={presentation === v} title={aide}
                  onClick={() => setPresentation(v)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 ${presentation === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  <Icone size={13} aria-hidden="true" /> {lib}
                </button>
              ))}
            </div>
            <button
                onClick={toggleSortOrigin}
                className="flex items-center gap-2 px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-600 hover:text-slate-800 rounded-xl border border-slate-300 transition-all text-xs font-semibold"
                title="Trier par Origin Ligne"
              >
              <FiFilter size={14} />
              <span>Origin Ligne</span>
              <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-2xs font-bold transition-colors ${
                sortOriginAsc
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-amber-100 text-amber-700'
              }`}>
                {sortOriginAsc ? '▲ A→Z' : '▼ Z→A'}
              </span>
            </button>
            {colonnesVisibles && <SelecteurVuesPrix
              value={vues}
              onChange={setVues}
              compteurs={compteursVues}
              total={lignes.length}
            />}
          </div>
          <div className="flex items-center gap-3">
            <BilletActions
              billet={billet}
              lignes={billetLignes}
              envoiEnCours={envoiOdooEnCours}
              onApprouver={onApprouver}
              onShowEmission={onShowEmission}
              blocageVente={creditBillet?.blocageVente ?? null}
              blocageEmission={creditBillet?.blocageEmission ?? null}
              onAnnulerReservation={onAnnulerReservation}
              onAnnulerEmission={onAnnulerEmission}
              mode={mode}
              onEnvoyerClient={onEnvoyerClient}
              onAccordClient={onAccordClient}
              onTransformerEmission={onTransformerEmission}
              actionsFin={actionsFin}
              choixOdooOuvert={!!selectionConfirmation}
            />
            
          </div>
        </div>

        <OdooEnvoisStatus
          envois={billet?.odooEnvois}
          envoiEnCours={envoiOdooEnCours}
          onRenvoyerVente={() => onApprouver(billet.id)}
          onRenvoyerAchat={onRenvoyerAchat}
          onActualiser={onActualiser}
        />

        {/* Groupes de colonnes : vues rapides + masquer / afficher (vue simple : seulement si un détail est ouvert) */}
        {colonnesVisibles && <BarreGroupes
          groupes={[
            { key: 'infosVol', label: 'Infos Vol', icon: Plane },
            { key: 'puCieDevise', label: 'PU Cie Devise', icon: Building2 },
            { key: 'puCieAriary', label: 'PU Cie Ar', icon: Building2 },
            { key: 'puClientDevise', label: 'PU Client Devise', icon: User },
            { key: 'puClientAriary', label: 'PU Client Ar', icon: User },
            { key: 'mtCieDevise', label: 'Mt Cie Devise', icon: Building2 },
            { key: 'mtCieAriary', label: 'Mt Cie Ar', icon: Building2 },
            { key: 'mtClientDevise', label: 'Mt Client Devise', icon: User },
            { key: 'mtClientAriary', label: 'Mt Client Ar', icon: User },
            { key: 'mtResa', label: 'Totaux Ar', icon: Ticket },
            { key: 'commissions', label: 'Commissions', icon: Coins },
            { key: 'annulation', label: 'Conditions', icon: AlertTriangle },
          ]}
          masques={collapsedGroups}
          onChange={(m) => setCollapsedGroups(m as typeof collapsedGroups)}
          vues={[
            { id: 'essentiel', label: 'Essentiel', title: 'Infos vol, montants client en ariary, totaux, commissions',
              masques: ['puCieDevise', 'puCieAriary', 'puClientDevise', 'puClientAriary', 'mtCieDevise', 'mtCieAriary', 'mtClientDevise', 'annulation'] },
            { id: 'compagnie', label: 'Compagnie', title: 'Prix compagnie uniquement',
              masques: ['puClientDevise', 'puClientAriary', 'mtClientDevise', 'mtClientAriary'] },
            { id: 'client', label: 'Client', title: 'Prix client uniquement',
              masques: ['puCieDevise', 'puCieAriary', 'mtCieDevise', 'mtCieAriary'] },
            { id: 'tout', label: 'Tout', masques: [], title: 'Tous les groupes' },
          ]}
        />}

        <div className="@container overflow-x-auto">
          <table ref={tableRef} className="min-w-full divide-y divide-slate-200">
            {!simple && <thead className="bg-slate-200 sticky top-0 z-10 text-xs">{lignesEnTete}</thead>}
            <tbody className="divide-y divide-slate-300">
              {lignesAffichees.map((ligne, index) => {
                const p = ligne.prospectionLigne;
                const nomCompagnie = compagnieDe(ligne);
                const groupeCie = groupesCompagnie.find((g) => g.nom === nomCompagnie)!;
                const premiereDuGroupe = groupeCie.lignes[0].id === ligne.id;
                const groupeReplie = compagniesRepliees.has(nomCompagnie);
                const pctsGroupe = [...new Set(groupeCie.lignes.filter((x) => !x.billetLigneAllerId).map(pctCommission).filter(Boolean))];
                const titreGroupe = premiereDuGroupe ? (
                  <tr className="bg-slate-100/90">
                    <td colSpan={nbColonnes} className="p-0">
                      <button type="button" onClick={() => basculerCompagnie(nomCompagnie)} aria-expanded={!groupeReplie}
                        className="sticky left-0 flex items-center gap-2 px-3 py-1.5 text-left text-xs hover:text-slate-950"
                        title={groupeReplie ? 'Afficher les lignes de cette compagnie' : 'Replier les lignes de cette compagnie'}>
                        <ChevronGroupe size={14} className={`shrink-0 text-slate-500 transition-transform ${groupeReplie ? '' : 'rotate-90'}`} aria-hidden="true" />
                        <span className="font-bold uppercase tracking-wide text-slate-800">{nomCompagnie}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-2xs font-semibold text-slate-600 ring-1 ring-slate-200">
                          {groupeCie.lignes.length} ligne{groupeCie.lignes.length > 1 ? 's' : ''}
                        </span>
                        {pctsGroupe.length > 0 && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-2xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            Comm. {pctsGroupe.join(' · ')}
                          </span>
                        )}
                        {groupeReplie && groupeCie.lignes.some((x) => x.etatOdoo === 'A_MODIFIER' || x.etape === 'CONFIRMATION_A_MODIFIER') && (
                          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-2xs font-semibold text-white">⚠ À modifier (Odoo)</span>
                        )}
                      </button>
                    </td>
                  </tr>
                ) : null;
                if (groupeReplie) return <React.Fragment key={ligne.id}>{titreGroupe}</React.Fragment>;
                // Refonte : la compagnie est sur la ligne de prospection (plusieurs compagnies par réservation)
                const fournisseurLibelle = p?.fournisseur?.libelle || billet?.prospectionEntete?.fournisseur?.libelle || '—';
                const prospectionEntete = billet?.prospectionEntete;
                // Preuve d'accord du client : rangée sur le devis depuis la refonte
                const preuveClientDevis = billet?.devis?.preuveClient ?? prospectionEntete?.preuveClient;

                // Calculs simples par ligne (plus de group)
                // Règles du backend (utils/billetStatuts) : ligne annulée, remplacée ou de frais = lecture seule
                // Annulée / remplacée : grisée et barrée ; frais d'annulation : grisée ; en attente d'Odoo : verrouillée
                const lectureSeule = estLectureSeule(billet, ligne);
                const terminee     = estTerminee(ligne);
                const ligneFrais   = estLigneFrais(ligne);
                const etatLigne    = libelleLigne(ligne);
                const fraisSeuls   = afficheFraisSeuls(ligne);
                const ligneDePackage = estLigneBilletPackage(ligne);
                const groupePackage  = groupeDeLigne(ligne, billet);
                // Aller-retour : le retour est compris dans le prix de l'aller
                const estRetour = !!ligne.billetLigneAllerId || p?.typeTrajet === 'RETOUR';
                const refAller = estRetour ? lignes.find((x) => x.id === ligne.billetLigneAllerId)?.referenceLine : undefined;
                const refRetour = ligne.billetLigneRetourId ? lignes.find((x) => x.id === ligne.billetLigneRetourId)?.referenceLine : undefined;
                // Odoo demande une correction / refus définitif : ligne bien visible (fond, barre, badge plein)
                const aModifierOdoo = !terminee && (ligne.etatOdoo === 'A_MODIFIER' || ligne.etape === 'CONFIRMATION_A_MODIFIER');
                const refuseeOdoo = !terminee && (ligne.etatOdoo === 'REJETE' || ligne.etape === 'CONFIRMATION_REFUSEE');

                // Boutons de la ligne : colonne « Actions » du tableau complet, ou ligne de la vue simple
                const contenuActions = (
                  <>
                        {ligne.demandeHotel && (
                          <Link to={lienDemandeHotel(ligne.demandeHotel.id)}
                            title={ligne.demandeHotel.assigneA ? `Agent hôtel : ${ligne.demandeHotel.assigneA.prenom} ${ligne.demandeHotel.assigneA.nom}` : "Voir la demande d'hôtel"}
                            className={`mb-1.5 mr-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-semibold ring-1 ring-inset hover:underline ${STATUT_DEMANDE_HOTEL[ligne.demandeHotel.statut as StatutDemandeHotel]?.badge ?? ''}`}>
                            🏨 {STATUT_DEMANDE_HOTEL[ligne.demandeHotel.statut as StatutDemandeHotel]?.court ?? ligne.demandeHotel.statut}
                          </Link>
                        )}
                        {creditBillet?.bloquees.has(ligne.id) && (
                          <p className="mb-1.5 inline-flex cursor-help items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-2xs font-semibold text-red-700 ring-1 ring-inset ring-red-200"
                            title={texteBlocage(creditBillet.parLigne.get(ligne.id)!, 'Réservation, vente et émission')}>
                            ⛔ Limite de crédit dépassée
                          </p>
                        )}
                        {actionsAilleurs?.(ligne) ? (
                          <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-700">
                            {actionsAilleurs(ligne)}
                          </span>
                        ) : (
                        <div className="flex items-center justify-center gap-2 flex-nowrap whitespace-nowrap">

                          {/* Retour d'un aller-retour : une seule réservation, confirmée et modifiée avec l'aller (même n° de réservation) */}
                          {ligne.billetLigneAllerId && (ligne.statut === 'CREER' || peutMettreAJourResa(billet, ligne)) && (
                            <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800"
                              title="Aller-retour : une seule réservation. Confirmez ou modifiez l'aller, le retour suit avec le même n° de réservation.">
                              {ligne.statut === 'CREER' ? 'Se confirme' : 'Confirmé'} avec l'aller {lignes.find((x) => x.id === ligne.billetLigneAllerId)?.referenceLine ?? ''}
                            </span>
                          )}

                          {peutReserver(billet, ligne) && ligne.statut === 'CREER' && !ligne.billetLigneAllerId && (
                            <button
                              onClick={() => handleOpenReservation(ligne)}
                              title={creditBillet?.bloquees.has(ligne.id) ? `${texteBlocage(creditBillet.parLigne.get(ligne.id)!, 'Confirmation')}\n\nLe détail et le prix sont dans la fenêtre « Confirmer ».` : undefined}
                              className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md text-xs font-semibold hover:bg-blue-600 hover:text-white transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-blue-50 disabled:hover:text-blue-700"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                              Confirmer
                            </button>
                          )}

                          {/* Saisie des numéros : seulement après validation de la vente de CETTE ligne par Odoo */}
                          {/* Retour d'un aller-retour : même billet que l'aller, acheté et corrigé avec lui (mêmes numéros et e-billets) */}
                          {ligne.billetLigneAllerId && ligne.statut !== 'CREER' && (peutSaisirNumeros(billet, ligne) || ligne.statut === 'CLOTURER') && (
                            <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800"
                              title="Aller-retour : un seul billet. Achetez l'aller (n° de billet, e-billet, preuve d'achat) : le retour reçoit les mêmes.">
                              {ligne.statut === 'CLOTURER' ? 'Acheté' : 'S’achète'} avec l'aller {lignes.find((x) => x.id === ligne.billetLigneAllerId)?.referenceLine ?? ''}
                            </span>
                          )}

                          {ligne.statut === 'FAIT' && !lectureSeule && !peutSaisirNumeros(billet, ligne) && !ligne.billetLigneAllerId && (
                            <span title="La vente doit d'abord être validée par Odoo">
                              <button
                                disabled
                                className="flex items-center gap-1 px-3 py-1.5 bg-slate-50 text-slate-300 border border-slate-100 rounded-md text-xs font-semibold cursor-not-allowed"
                              >
                                Acheter
                              </button>
                            </span>
                          )}

                          {peutSaisirNumeros(billet, ligne) && !ligne.billetLigneAllerId && (
                            <button
                              onClick={() => handleOpenEmission(ligne)}
                              disabled={!!creditBillet?.bloquees.has(ligne.id)}
                              title={creditBillet?.bloquees.has(ligne.id) ? texteBlocage(creditBillet.parLigne.get(ligne.id)!, 'Achat') : 'Saisir les numéros de billet compagnie'}
                              className="flex items-center gap-1 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md text-xs font-semibold hover:bg-emerald-600 hover:text-white transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-emerald-50 disabled:hover:text-emerald-700"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5z" />
                              </svg>
                              {ligne.statut === 'CLOTURER'
                                ? (etatCorrection(ligne, 'NUMEROS_BILLET', estAdmin).mode === 'DEMANDE'
                                    ? <><Lock size={12} /> Demander une correction</>
                                    : 'Corriger les numéros')
                                : 'Acheter'}
                            </button>
                          )}

                          {/* FAIT : modal de choix (réservation / reprogrammation) ; CREER, CLOTURER : reprogrammation seule */}
                          {/* Ligne de package : annulation / modification en bloc de tout le package (lot 5) */}
                          {ligneDePackage && peutReprogrammer(billet, ligne) && !peutMettreAJourResa(billet, ligne) && (
                            <button
                              type="button"
                              onClick={() => handleModifier(ligne)}
                              title={`Modifier tout le package${groupePackage ? ` « ${groupePackage.libelle} »` : ''} : vol, classes, passagers et frais`}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold transition-all bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-600 hover:text-white active:scale-95"
                            >
                              Modifier le package
                            </button>
                          )}
                          {ligneDePackage && peutAnnuler(billet, ligne) && (
                            <button
                              type="button"
                              onClick={() => handleRemove(ligne)}
                              title={`Annuler tout le package${groupePackage ? ` « ${groupePackage.libelle} »` : ''} : toutes ses lignes et ses articles`}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold transition-all bg-red-50 text-red-700 border border-red-200 hover:bg-red-600 hover:text-white active:scale-95"
                            >
                              <FiX size={14} /> Annuler le package
                            </button>
                          )}

                          {/* Modifier : prix d'une ligne confirmée (même ligne) ou billet émis (reprogrammation).
                              Ligne pas encore confirmée : le prix se change dans la fenêtre « Confirmer ». */}
                          {((peutMettreAJourResa(billet, ligne) && !ligne.billetLigneAllerId) || (!ligneDePackage && peutReprogrammer(billet, ligne) && ligne.statut !== 'CREER')) && (
                            <button
                              onClick={() => handleModifier(ligne)}
                              title={aModifierOdoo ? `Odoo demande une correction${ligne.motifRejet ? ` : ${ligne.motifRejet}` : ''}. Modifiez la ligne, puis renvoyez-la.` : undefined}
                              className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold transition-all active:scale-95 ${aModifierOdoo
                                ? 'bg-amber-500 text-white border border-amber-600 shadow ring-2 ring-amber-300 hover:bg-amber-600'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-600 hover:text-white'}`}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                              {aModifierOdoo ? 'Modifier (demandé par Odoo)' : 'Modifier'}
                            </button>
                          )}

                          {!ligneDePackage && peutAnnuler(billet, ligne) && (
                            <button
                              onClick={() => handleRemove(ligne)}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold transition-all bg-red-50 text-red-700 border border-red-200 hover:bg-red-600 hover:text-white active:scale-95"
                            >
                              <FiX size={14} />
                              Annuler
                            </button>
                          )}

                          {/* Demande de correction en attente : badge (agent) ou traitement (admin) */}
                          {ligne.demandeCorrection?.statut === 'EN_ATTENTE' && !terminee && (
                            estAdmin && onTraiterDemande ? (
                              <button
                                onClick={() => onTraiterDemande(ligne)}
                                className="flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-all hover:bg-amber-100 active:scale-95"
                                title={`Motif : ${ligne.demandeCorrection.motif}`}
                              >
                                <ShieldCheck size={13} /> Traiter la demande de correction
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700"
                                title={`Motif : ${ligne.demandeCorrection.motif}`}>
                                <Lock size={11} /> Correction demandée — en attente d'un administrateur
                              </span>
                            )
                          )}
                          {ligne.demandeCorrection?.statut === 'REFUSEE' && !terminee && (
                            <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700"
                              title={ligne.demandeCorrection.commentaireAdmin ?? ''}>
                              Correction refusée
                            </span>
                          )}

                          {estEnAttente(ligne) && !terminee && (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                              En attente de la réponse d'Odoo
                            </span>
                          )}

                          {/* Après l'achat : envoyer les e-billets au client. Retour : mêmes e-billets, envoyés depuis l'aller */}
                          {mode !== 'reservation' && aDesEbillets(ligne) && (
                            <button
                              type="button"
                              onClick={() => setEnvoiEbillet(ligne)}
                              title="Envoyer les e-billets au client par WhatsApp (lien de téléchargement ou PDF joint)"
                              className="flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold transition-all bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white active:scale-95"
                            >
                              <Send size={12} /> Envoyer au client
                            </button>
                          )}

                          {lectureSeule && !estEnAttente(ligne) && !(mode !== 'reservation' && aDesEbillets(ligne)) && (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                        )}
                  </>
                );

                // ── Vue simple : l'essentiel de la ligne et ses actions, sans faire défiler ──
                const nbPax = Number(p?.nombre) || 1;
                const totalClient = montantClientBilletLigne(ligne);
                const commissionAr = Number(ligne.resaCommissionEnAriary ?? p?.commissionEnAriary) || 0;
                const nomsPassagers = (ligne.billet ?? [])
                  .map((b: { clientbeneficiaireInfo?: { nom?: string | null; prenom?: string | null } | null }) =>
                    `${b.clientbeneficiaireInfo?.nom ?? ''} ${b.clientbeneficiaireInfo?.prenom ?? ''}`.trim())
                  .filter(Boolean);
                const depart = p?.dateHeureDepart ? new Date(p.dateHeureDepart) : null;
                const detailOuvert = detailsOuverts.has(ligne.id);
                const caseSelection = (() => {
                  if (selectionConfirmation) {
                    const refus = motifRefusConfirmation(billet, ligne);
                    return (
                      <label className="flex items-center gap-1.5 text-2xs font-medium text-blue-800" title={refus ?? 'Envoyer cette ligne à Odoo'}>
                        <input type="checkbox" aria-label={`Envoyer la ligne ${ligne.referenceLine} à Odoo`} checked={selectionConfirmation.coches.has(ligne.id)}
                          disabled={!!refus} onChange={() => selectionConfirmation.onBasculer(ligne.id)}
                          className="h-4 w-4 cursor-pointer accent-blue-600 disabled:cursor-not-allowed disabled:opacity-30" /> Odoo
                      </label>
                    );
                  }
                  if (selectionDirecte) {
                    const refus = motifRefusEmissionDirecte(billet, ligne);
                    return (
                      <label className="flex items-center gap-1.5 text-2xs font-medium text-amber-800" title={refus ?? 'Émission directe'}>
                        <input type="checkbox" aria-label={`Émission directe pour la ligne ${ligne.referenceLine}`} checked={selectionDirecte.coches.has(ligne.id)}
                          disabled={!!refus} onChange={() => selectionDirecte.onBasculer(ligne.id)}
                          className="h-4 w-4 cursor-pointer accent-amber-600 disabled:cursor-not-allowed disabled:opacity-30" /> Directe
                      </label>
                    );
                  }
                  if (selectionHotel) {
                    const refus = terminee ? 'Ligne annulée ou remplacée' : estLigneFrais(ligne) ? "Ligne de frais d'annulation" : null;
                    return (
                      <label className="flex items-center gap-1.5 text-2xs font-medium text-emerald-800" title={refus ?? 'Choisir cette ligne'}>
                        <input type="radio" name="ligne-demande-hotel" aria-label={`Choisir la ligne ${ligne.referenceLine}`} checked={selectionHotel.ligneId === ligne.id}
                          disabled={!!refus} onChange={() => selectionHotel.onChoisir(ligne.id)}
                          className="h-4 w-4 cursor-pointer accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-30" /> Hôtel
                      </label>
                    );
                  }
                  return null;
                })();
                const ligneSimple = (
                  <tr data-ligne-simple className={`text-xs ${aModifierOdoo ? 'bg-amber-50' : refuseeOdoo ? 'bg-red-50' : estRetour ? 'bg-sky-50/40' : 'bg-white'} ${detailOuvert ? '' : 'border-b border-slate-200'}`}>
                    <td colSpan={99} className="p-0">
                      <div className={`sticky left-0 flex w-[100cqw] flex-wrap items-center gap-x-5 gap-y-2 px-3 py-2.5 @5xl:grid @5xl:gap-x-4 ${caseSelection ? '@5xl:grid-cols-[3.5rem_8.5rem_minmax(0,1.6fr)_minmax(0,1.1fr)_8.5rem_7rem_9rem_minmax(0,1.2fr)_auto]' : '@5xl:grid-cols-[8.5rem_minmax(0,1.6fr)_minmax(0,1.1fr)_8.5rem_7rem_9rem_minmax(0,1.2fr)_auto]'} ${aModifierOdoo ? 'shadow-[inset_4px_0_0_#f59e0b]' : refuseeOdoo ? 'shadow-[inset_4px_0_0_#dc2626]' : ligneDePackage ? 'shadow-[inset_3px_0_0_#8b5cf6]' : ''}`}>
                        {caseSelection}
                        {/* Référence */}
                        <div className={`min-w-[130px] @5xl:min-w-0 ${estRetour ? 'border-l-2 border-sky-300 pl-2' : ''}`}>
                          <p className={`font-mono text-xs font-bold ${terminee ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{ligne.referenceLine}</p>
                          <p className="flex flex-wrap items-center gap-1 text-2xs text-slate-400">
                            {ligne.numeroDosRef || p?.numeroDosRef}
                            {(estRetour || ligne.billetLigneRetourId) && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-800">
                                <Repeat size={9} aria-hidden="true" /> {estRetour ? 'Retour' : 'Aller-retour'}
                              </span>
                            )}
                            {ligneDePackage && <span className="rounded-full bg-violet-100 px-1.5 py-0.5 font-semibold text-violet-700">📦 {groupePackage?.libelle ?? 'Package'}</span>}
                          </p>
                        </div>
                        {/* Vol */}
                        <div className="min-w-[230px] flex-1 @5xl:min-w-0 @5xl:max-w-none">
                          <p className="text-slate-800">
                            <span className="font-semibold text-indigo-700">{p?.numeroVol || '—'}</span>
                            <span className="ml-1.5">{p?.itineraire || '—'}</span>
                          </p>
                          {/* Compagnie : déjà dans le titre du groupe */}
                          <p className="text-2xs text-slate-500" title={fournisseurLibelle}>
                            {depart ? `${depart.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' })} ${depart.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '—'}
                            {p?.classe && <> · {libelleClasse(p.classe)}</>}
                          </p>
                        </div>
                        {/* Passagers */}
                        <div className="min-w-[140px] max-w-[220px] @5xl:min-w-0 @5xl:max-w-none">
                          <p className="font-medium text-slate-800">{nbPax} × {String(p?.typePassager ?? 'passager').toLowerCase()}</p>
                          {nomsPassagers.length > 0 && <p className="truncate text-2xs text-slate-500" title={nomsPassagers.join(', ')}>{nomsPassagers.join(', ')}</p>}
                        </div>
                        {/* Prix client et commission */}
                        <div className="min-w-[150px] text-right tabular-nums @5xl:min-w-0 @5xl:max-w-none">
                          {estRetour || fraisSeuls ? (
                            <p className="text-2xs italic text-slate-400">{estRetour ? 'Compris dans l’aller' : 'Frais seuls (voir dessous)'}</p>
                          ) : (
                            <>
                              <p className="font-bold text-slate-900">{fmtAriary(totalClient)} Ar</p>
                              {nbPax > 1 && <p className="text-2xs text-slate-500">{fmtAriary(totalClient / nbPax)} Ar / pers.</p>}
                            </>
                          )}
                        </div>
                        <div className="min-w-[110px] text-right tabular-nums @5xl:min-w-0 @5xl:max-w-none">
                          {estRetour ? <p className="text-2xs italic text-slate-400">—</p> : (
                            <>
                              <p className={`font-semibold ${commissionAr < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{fmtAriary(commissionAr)} Ar</p>
                              <p className="text-2xs text-slate-400">Comm.{pctCommission(ligne) ? ` ${pctCommission(ligne)}` : ''}</p>
                            </>
                          )}
                        </div>
                        {/* N° de réservation */}
                        <div className="min-w-[120px] @5xl:min-w-0 @5xl:max-w-none">
                          <p className="font-mono text-slate-700">{ligne.reservation || '—'}</p>
                          {/* Émission : numéros de billet saisis */}
                          {(() => {
                            const nums = (ligne.billet ?? []).map((b: { numeroBillet?: string | null }) => b.numeroBillet).filter(Boolean) as string[];
                            return nums.length > 0 && !estRetour
                              ? <p className="truncate font-mono text-2xs text-emerald-700" title={nums.join(', ')}>🎫 {nums.join(', ')}</p>
                              : null;
                          })()}
                          <EcheanceReservation date={ligne.dateEcheanceReservation} emise={!!ligne.billet?.some((b: { numeroBillet?: string | null }) => b.numeroBillet)}
                            ligneId={!ligne.billetLigneAllerId && !lectureSeule && ligne.statut !== 'ANNULER' ? ligne.id : undefined} onModifiee={onActualiser} />
                        </div>
                        {/* État */}
                        <div className="min-w-[150px] max-w-[260px] @5xl:min-w-0 @5xl:max-w-none">
                          <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${
                            aModifierOdoo ? 'border-amber-600 bg-amber-500 text-white' : refuseeOdoo ? 'border-red-700 bg-red-600 text-white' : CLASSES_TON[etatLigne.ton]}`}>
                            {(aModifierOdoo || refuseeOdoo) && <span aria-hidden="true">⚠</span>}{etatLigne.texte}
                          </span>
                          {(ligne.etatOdoo === 'REJETE' || ligne.etatOdoo === 'A_MODIFIER') && ligne.motifRejet && (
                            <p className="mt-1 text-2xs font-medium text-amber-900"><span className="font-semibold">Odoo :</span> {ligne.motifRejet}</p>
                          )}
                          <p className="mt-0.5 flex flex-wrap gap-x-2 text-2xs text-slate-500">
                            {ligne.documentEnvoyeClient && (
                              <a href={urlFichier(ligne.documentEnvoyeClient)} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 hover:underline">Document envoyé</a>
                            )}
                            {ligne.accepteeClientAt && <span>accord du {new Date(ligne.accepteeClientAt).toLocaleDateString('fr-FR')}</span>}
                          </p>
                          {/* Facture / avoir Odoo de la ligne */}
                          {[ligne.facture, ligne.avoir].map((f) => {
                            const lib = libelleFacture(f);
                            return f && lib ? (
                              <span key={f.id} title={f.numero}
                                className={`mr-1 mt-1 inline-flex whitespace-nowrap rounded-full border px-1.5 py-0.5 text-2xs font-semibold ${CLASSES_TON[lib.ton]}`}>
                                {lib.texte} · {f.numero}
                              </span>
                            ) : null;
                          })}
                        </div>
                        {/* Actions de la ligne, puis le détail complet */}
                        <div className="ml-auto flex flex-wrap items-center justify-end gap-2 @5xl:ml-0">
                          <div className="[&>div]:justify-end [&>div]:flex-wrap">{contenuActions}</div>
                          <button type="button" onClick={() => basculerDetails(ligne.id)} aria-expanded={detailOuvert}
                            className={`inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium ${detailOuvert ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
                            {detailOuvert ? <FiChevronDown size={13} /> : <FiChevronRight size={13} />} {detailOuvert ? 'Masquer le détail' : 'Tous les détails'}
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );

                return (
                  <React.Fragment key={ligne.id}>
                    {titreGroupe}
                    {simple && ligneSimple}
                    {/* Plus d'effet grisé / transparent sur les lignes annulées ou de frais : l'état est dans le badge */}
                    {simple && detailOuvert && <>{React.Children.map(lignesEnTete.props.children, (enfant) =>
                      React.isValidElement<{ className?: string }>(enfant)
                        ? React.cloneElement(enfant, { className: `${enfant.props.className ?? ''} bg-slate-200 text-xs` })
                        : enfant)}</>}
                    {(!simple || detailOuvert) && (
                    <tr data-ligne-billet className={`transition-colors text-xs ${aModifierOdoo ? 'bg-amber-100/80 hover:bg-amber-100' : refuseeOdoo ? 'bg-red-50 hover:bg-red-100/70' : 'hover:bg-slate-50/70'} ${fraisSeuls ? 'border-b-0' : ''}`}>
                    <MasquerPrix.Provider value={fraisSeuls}>
                    <PrixInclus.Provider value={groupePackage?.avecTotal ? 'Compris dans le prix total du package' : estRetour ? `Compris dans le prix de l'aller ${refAller ?? ''}` : null}>
                      {/* Colonnes fixes */}
                      {selectionConfirmation && (() => {
                        const refus = motifRefusConfirmation(billet, ligne);
                        const coche = selectionConfirmation.coches.has(ligne.id);
                        return (
                          <td className={`px-3 py-2 text-center ${coche ? 'bg-blue-50' : ''}`} title={refus ?? (coche ? 'Sera envoyée à Odoo' : 'Cocher pour envoyer cette ligne à Odoo')}>
                            <input type="checkbox" aria-label={`Envoyer la ligne ${ligne.referenceLine} à Odoo`}
                              checked={coche} disabled={!!refus}
                              onChange={() => selectionConfirmation.onBasculer(ligne.id)}
                              className="h-4 w-4 cursor-pointer accent-blue-600 disabled:cursor-not-allowed disabled:opacity-30" />
                          </td>
                        );
                      })()}
                      {selectionDirecte && (() => {
                        const refus = motifRefusEmissionDirecte(billet, ligne);
                        const coche = selectionDirecte.coches.has(ligne.id);
                        return (
                          <td className={`px-3 py-2 text-center ${coche ? 'bg-amber-50' : ''}`} title={refus ?? (coche ? 'Émission directe' : 'Émission normale')}>
                            <input type="checkbox" aria-label={`Émission directe pour la ligne ${ligne.referenceLine}`}
                              checked={coche} disabled={!!refus}
                              onChange={() => selectionDirecte.onBasculer(ligne.id)}
                              className="h-4 w-4 cursor-pointer accent-amber-600 disabled:cursor-not-allowed disabled:opacity-30" />
                          </td>
                        );
                      })()}
                      {selectionHotel && (() => {
                        const refus = terminee ? 'Ligne annulée ou remplacée' : estLigneFrais(ligne) ? "Ligne de frais d'annulation" : null;
                        return (
                          <td className={`px-3 py-2 text-center ${selectionHotel.ligneId === ligne.id ? 'bg-emerald-50' : ''}`} title={refus ?? 'Choisir cette ligne'}>
                            <input type="radio" name="ligne-demande-hotel" aria-label={`Choisir la ligne ${ligne.referenceLine}`}
                              checked={selectionHotel.ligneId === ligne.id} disabled={!!refus}
                              onChange={() => selectionHotel.onChoisir(ligne.id)}
                              className="h-4 w-4 cursor-pointer accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-30" />
                          </td>
                        );
                      })()}
                      <td className={`px-3 py-2 text-center text-slate-500 font-medium ${aModifierOdoo ? 'shadow-[inset_5px_0_0_#f59e0b]' : refuseeOdoo ? 'shadow-[inset_5px_0_0_#dc2626]' : ligneDePackage ? 'shadow-[inset_3px_0_0_#8b5cf6]' : ''}`}>{index + 1}</td>
                    <td className={`px-3 py-2 whitespace-nowrap font-mono text-xs font-semibold text-slate-800 ${terminee ? 'line-through' : ''}`}>
                      {ligne.numeroDosRef || p?.numeroDosRef || '—'}
                    </td>
                      <td className="px-3 py-2 text-xs text-slate-600">
                        <span className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className={terminee ? 'line-through' : ''}>{ligne.referenceLine}</span>
                        {(estRetour || ligne.billetLigneRetourId) && (
                          <span className="flex">
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sky-100 px-2 py-0.5 text-2xs font-semibold text-sky-800"
                              title={estRetour ? 'Prix compris dans celui de l\'aller' : 'Aller-retour'}>
                              <Repeat size={10} aria-hidden="true" />
                              {estRetour ? `Retour de ${refAller ?? '—'}` : `A/R${refRetour ? ` · ${refRetour}` : ''}`}
                            </span>
                          </span>
                        )}
                        </span>
                        {/* Ligne issue d'un package : rôle (remplace le passager attendu) + package */}
                        {ligneDePackage && (
                          <span className="mt-1 flex flex-wrap items-center gap-1">
                            {fmtPctCommission(p?.commissionPct) && (
                              <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-2xs font-medium tabular-nums text-violet-700 ring-1 ring-violet-200"
                                title="% de commission propre à cette ligne du package">
                                {fmtPctCommission(p?.commissionPct)}
                              </span>
                            )}
                            {p?.role && (
                              <span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-2xs font-semibold text-violet-700"
                                title={p?.qualiteAttendue ? `Qualité attendue : ${p.qualiteAttendue.libelle}` : undefined}>
                                {p.role}
                              </span>
                            )}
                            <span className="inline-flex items-center rounded-full border border-violet-200 bg-white px-2 py-0.5 text-2xs font-medium text-violet-700"
                              title={groupePackage ? `Package ${groupePackage.code} · taux figé ${groupePackage.tauxEchange} Ar` : 'Package'}>
                              📦 {groupePackage?.libelle ?? 'Package'}
                            </span>
                          </span>
                        )}
                        {/* Modification : changements + frais (surclassement, pénalité, service, commission) */}
                        <ReprogrammationsLigne reprogrammations={ligne.reprogrammations} referenceLine={ligne.referenceLine} affichage={ligne.affichage} />
                        {/* Annulation : pénalité + commission + taux (ligne de frais rattachée à la ligne annulée) */}
                        {ligneFrais ? (
                          <AnnulationLigne frais={ligne} surLigneFrais
                            origineRef={sortedLignes.find((x) => x.id === ligne.origineLine)?.referenceLine} />
                        ) : (
                          <AnnulationLigne frais={sortedLignes.find((x) => estLigneFrais(x) && x.origineLine === ligne.id)}
                            origineRef={ligne.referenceLine} />
                        )}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-800">{fournisseurLibelle}</td>
                      <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">{ligne.reservation || '—'}
                        <EcheanceReservation date={ligne.dateEcheanceReservation} emise={!!ligne.billet?.some((b: { numeroBillet?: string | null }) => b.numeroBillet)}
                          ligneId={!ligne.billetLigneAllerId && !lectureSeule && ligne.statut !== 'ANNULER' ? ligne.id : undefined} onModifiee={onActualiser} /></td>
                      <td className="px-3 py-2 text-right font-medium">{ligne.prospectionLigne.tauxEchange || '—'}</td>
                      <td className="px-3 py-2 text-right font-medium">{ligne.resaTauxEchange || '—'}</td>
                      <td className="px-3 py-2 text-center text-xs min-w-[160px]">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold whitespace-nowrap ${
                          aModifierOdoo ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                          : refuseeOdoo ? 'border-red-700 bg-red-600 text-white shadow-sm'
                          : CLASSES_TON[etatLigne.ton]}`}>
                          {(aModifierOdoo || refuseeOdoo) && <span aria-hidden="true">⚠</span>}
                          {etatLigne.texte}
                        </span>
                        {/* Marquée « émission directe », pas encore émise (le libellé « À émettre (directe) » le dit déjà) */}
                        {ligne.emissionDirecte && !terminee && ligne.etatOdoo !== 'VALIDE' && !etatLigne.texte.includes('directe') && (
                          <span className="ml-1 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-2xs font-semibold text-amber-700" title="Marquée en émission directe">Directe</span>
                        )}
                        {/* Facture / avoir Odoo de la ligne (2026-12-10_FACTURE_PAR_EMISSION_REPONSE) */}
                        {[ligne.facture, ligne.avoir].map((f) => {
                          const lib = libelleFacture(f);
                          return f && lib ? (
                            <span key={f.id} title={f.numero}
                              className={`ml-1 mt-1 inline-flex whitespace-nowrap rounded-full border px-1.5 py-0.5 text-2xs font-semibold ${CLASSES_TON[lib.ton]}`}>
                              {lib.texte} · {f.numero}
                            </span>
                          ) : null;
                        })}
                        {/* Nature de la ligne (ne change pas) : Initiale / Modification / Frais d'annulation */}
                        {libelleNature(ligne) && <p className="mt-1 text-2xs text-slate-500">{libelleNature(ligne)}</p>}
                        {(ligne.etatOdoo === 'REJETE' || ligne.etatOdoo === 'A_MODIFIER') && ligne.motifRejet && (
                          <p className={`mt-1 max-w-[260px] rounded px-1.5 py-0.5 text-left text-xs font-medium ${ligne.etatOdoo === 'REJETE' ? 'bg-red-100 text-red-800' : 'bg-amber-200/70 text-amber-900'}`}>
                            <span className="font-semibold">Odoo : </span>
                            {ligne.motifRejet}
                            {ligne.rejeteAt && (
                              <span className="opacity-70"> — {new Date(ligne.rejeteAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                            )}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center font-medium">{ligne.prospectionLigne.nombre || '—'}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {estRetour
                          ? <span className="text-2xs italic text-slate-400" title="Commission comprise dans celle de l'aller">Aller</span>
                          : pctCommission(ligne)
                            ? <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold tabular-nums text-emerald-700">{pctCommission(ligne)}</span>
                            : <span className="text-slate-300">—</span>}
                      </td>

                      {/* Infos Vol */}
                      {!collapsedGroups.infosVol && (
                        <>
                          <td className="px-3 py-2">{p?.avion || '—'}</td>
                          <td className="px-3 py-2 font-medium">{p?.numeroVol || '—'}</td>
                          <td className="px-3 py-2 font-medium text-slate-800">{fournisseurLibelle}</td>
                          <td className="px-3 py-2">{p?.itineraire || '—'}</td>
                          <td className="px-3 py-2">{libelleClasse(p?.classe) || '—'}</td>
                          <td className="px-3 py-2">{p?.typePassager || '—'}</td>
                          <td className="px-3 py-2 text-center">
                            {p?.dateHeureDepart ? new Date(p.dateHeureDepart).toLocaleDateString('fr-FR') : '—'}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {p?.dateHeureArrive ? new Date(p.dateHeureArrive).toLocaleDateString('fr-FR') : '—'}
                          </td>
                          <td className="px-3 py-2">{p?.aeroportDepart || '—'}</td>
                          <td className="px-3 py-2">{p?.aeroportArrivee || '—'}</td>
                          <td className="px-3 py-2">{p?.dureeVol || '—'}</td>
                          <td className="px-3 py-2">{p?.dureeEscale || '—'}</td>
                        </>
                      )}

                      {afficher.PROSPECTION && (<>
                      {/* **************************** Prix Prospection **************************** */}

                      {/* ===== SECTION PRIX PROSPECTION (depuis ligne.prospectionLigne) ===== */}

                      {/* PU Cie Devise - Prospection */}
                      {!collapsedGroups.puCieDevise && (
                        <>
                          <PriceCell value={p?.puBilletCompagnieDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.puServiceCompagnieDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.puPenaliteCompagnieDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.tauxTaxe} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.montantTaxeDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.montantTaxeAriary} isCurrency className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* PU Cie Ariary - Prospection */}
                      {!collapsedGroups.puCieAriary && (
                        <>
                          <PriceCell value={p?.puBilletCompagnieAriary} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.puServiceCompagnieAriary} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.puPenaliteCompagnieAriary} isCurrency className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* PU Client Devise - Prospection */}
                      {/* ⚠️ ProspectionLigne n'a PAS de puBilletClientDevise séparé,
                          il a montantBilletClientDevise — à adapter selon votre modèle */}
                      {!collapsedGroups.puClientDevise && (
                        <>
                          <PriceCell client value={p?.montantBilletClientDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantServiceClientDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantPenaliteClientDevise} isCurrency className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* PU Client Ariary - Prospection */}
                      {!collapsedGroups.puClientAriary && (
                        <>
                          <PriceCell client value={p?.montantBilletClientAriary} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantServiceClientAriary} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantPenaliteClientAriary} isCurrency className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* Mt Cie Devise - Prospection */}
                      {!collapsedGroups.mtCieDevise && (
                        <>
                          <PriceCell value={p?.montantBilletCompagnieDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.montantServiceCompagnieDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell value={p?.montantPenaliteCompagnieDevise} isCurrency className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* Mt Cie Ariary - Prospection */}
                      {!collapsedGroups.mtCieAriary && (
                        <>
                          <PriceCell value={p?.montantBilletCompagnieAriary} className="font-medium text-emerald-800" />
                          <PriceCell value={p?.montantServiceCompagnieAriary} className="font-medium text-emerald-800" />
                          <PriceCell value={p?.montantPenaliteCompagnieAriary} className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* Mt Client Devise - Prospection */}
                      {!collapsedGroups.mtClientDevise && (
                        <>
                          <PriceCell client value={p?.montantBilletClientDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantServiceClientDevise} isCurrency className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantPenaliteClientDevise} isCurrency className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* Mt Client Ariary - Prospection */}
                      {!collapsedGroups.mtClientAriary && (
                        <>
                          <PriceCell client value={p?.montantBilletClientAriary} className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantServiceClientAriary} className="font-medium text-emerald-800" />
                          <PriceCell client value={p?.montantPenaliteClientAriary} className="font-medium text-emerald-800" />
                        </>
                      )}

                      {/* Totaux Ar - Prospection */}
                      {!collapsedGroups.mtResa && (
                        <>
                          <PriceCell value={somme(p?.montantBilletCompagnieAriary, p?.montantServiceCompagnieAriary, p?.montantPenaliteCompagnieAriary)} className="font-semibold text-emerald-900" />
                          <PriceCell client value={somme(p?.montantBilletClientAriary, p?.montantServiceClientAriary, p?.montantPenaliteClientAriary)} className="font-semibold text-emerald-900" />
                        </>
                      )}

                      {/* Commission Prospection : billet / service / total */}
                      {!collapsedGroups.commissions && (() => {
                        const c = commissionProspection(p);
                        // Package avec prix total : commission comprise dans le TOTAL, affichée pour information
                        if (groupePackage?.avecTotal && p?.commissionDetaillee) {
                          return (
                            <>
                              <ComCell value={null} />
                              <ComCell value={null} />
                              <td className="px-3 py-2 text-right">
                                <span className="text-2xs font-medium text-violet-700">Inclus</span>
                                <CommissionIncluse c={p.commissionDetaillee} devise={groupePackage.devise} />
                              </td>
                            </>
                          );
                        }
                        return (
                          <>
                            <ComCell value={c.billet} />
                            <ComCell value={c.service} />
                            <ComCell value={c.total} total />
                          </>
                        );
                      })()}

                      </>)}

                      {afficher.RESA && (<>
                      {/* **************************** Prix Resa **************************** */}
                      {/* PU Cie Devise */}
                      {!collapsedGroups.puCieDevise && (
                        <>
                          <PriceCell value={ligne.puResaBilletCompagnieDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaServiceCompagnieDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaPenaliteCompagnieDevise} isCurrency className="font-medium text-violet-800" />
                        </>
                      )}

                      {/* PU Cie Ariary */}
                      {!collapsedGroups.puCieAriary && (
                        <>
                          <PriceCell value={ligne.puResaBilletCompagnieAriary} isCurrency className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaServiceCompagnieAriary} isCurrency className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaPenaliteCompagnieAriary} isCurrency className="font-medium text-violet-800" />
                        </>
                      )}

                      {/* PU Client Devise */}
                      {!collapsedGroups.puClientDevise && (
                        <>
                          <PriceCell client value={ligne.puResaBilletClientDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaServiceClientDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaPenaliteClientDevise} isCurrency className="font-medium text-violet-800" />
                        </>
                      )}

                      {/* PU Client Ariary */}
                      {!collapsedGroups.puClientAriary && (
                        <>
                          <PriceCell client value={ligne.puResaBilletClientAriary} className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaServiceClientAriary} className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaPenaliteClientAriary} className="font-medium text-violet-800" />
                        </>
                      )}

                      {/* Mt Cie Devise */}
                      {!collapsedGroups.mtCieDevise && (
                        <>
                          <PriceCell value={ligne.puResaMontantBilletCompagnieDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaMontantServiceCompagnieDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaMontantPenaliteCompagnieDevise} isCurrency className="font-medium text-violet-800" />
                        </>
                      )}

                      {/* Mt Cie Ariary */}
                      {!collapsedGroups.mtCieAriary && (
                        <>
                          <PriceCell value={ligne.puResaMontantBilletCompagnieAriary} className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaMontantServiceCompagnieAriary} className="font-medium text-violet-800" />
                          <PriceCell value={ligne.puResaMontantPenaliteCompagnieAriary} className="font-medium text-violet-800" />
                        </>
                      )}

                      {/* Mt Client Devise */}
                      {!collapsedGroups.mtClientDevise && (
                        <>
                          <PriceCell client value={ligne.puResaMontantBilletClientDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaMontantServiceClientDevise} isCurrency className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaMontantPenaliteClientDevise} isCurrency className="font-medium text-violet-800" />
                        </>
                      )}

                      {/* Mt Client Ariary */}
                      {!collapsedGroups.mtClientAriary && (
                        <>
                          <PriceCell client value={ligne.puResaMontantBilletClientAriary} className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaMontantServiceClientAriary} className="font-medium text-violet-800" />
                          <PriceCell client value={ligne.puResaMontantPenaliteClientAriary} className="font-medium text-violet-800" />
                        </>
                      )}
                      

                      {/* Totaux Ar - Résa */}
                      {!collapsedGroups.mtResa && (
                        <>
                          <PriceCell value={somme(ligne.puResaMontantBilletCompagnieAriary, ligne.puResaMontantServiceCompagnieAriary, ligne.puResaMontantPenaliteCompagnieAriary)} className="font-semibold text-violet-900" />
                          <PriceCell client value={somme(ligne.puResaMontantBilletClientAriary, ligne.puResaMontantServiceClientAriary, ligne.puResaMontantPenaliteClientAriary)} className="font-semibold text-violet-900" />
                        </>
                      )}

                      </>)}

                      {/* Prix Émission */}
                      {afficher.EMISSION && (
                        <CellulesBillet vue="EMISSION" liee={{ principale: ligne, toutes: [ligne] }}
                          collapsed={false} showPenalite tauxTaxe={p?.tauxTaxe} fraisSeuls={fraisSeuls} />
                      )}

                      {/* Commissions */}
                      {!collapsedGroups.commissions && (
                        <>
                          <ComCell value={ligne.resaCommissionBilletEnDevise} devise />
                          <ComCell value={ligne.resaCommissionServiceEnDevise} devise />
                          <ComCell value={ligne.resaCommissionEnDevise} devise total />
                          <ComCell value={ligne.resaCommissionBilletEnAriary} />
                          <ComCell value={ligne.resaCommissionServiceEnAriary} />
                          <ComCell value={ligne.resaCommissionEnAriary} total />
                        </>
                      )}

                      {/* Conditions */}
                      {!collapsedGroups.annulation && (
                        <>
                          {/* Conditions enregistrées sur la ligne billet (repli sur la prospection pour la modif) */}
                          <td className="px-3 py-2">{ligne.conditionModif || p?.conditionModif || '—'}</td>
                          <td className="px-3 py-2">{ligne.conditionAnnul || '—'}</td>
                        </>
                      )}

                      <td className="px-3 py-2">
                        {ligne.prospectionLigne?.modePaiement}
                      </td>

                      <td className="px-3 py-2">
                        <ServicesSpecifiquesCell 
                          services={ligne.prospectionLigne?.serviceProspectionLigne} 
                        />
                      </td>

                      <td className="px-3 py-2 align-top">
                        <PassagersCell billets={ligne.billet} handleReporter={handleReporter} ligne={ligne} billetEntete={billet} />
                      </td>

                      {/* Preuves : devis (en-tête), acceptation de la résa par le client, capture du n° de résa */}
                      <td className="px-3 py-2">
                        <div className="flex flex-row items-end gap-3">
                          {/* Refonte : plus de preuve sur le devis ; affichée seulement pour les anciens dossiers */}
                          {preuveClientDevis && (
                            <div>
                              <p className="mb-1 whitespace-nowrap text-2xs font-medium uppercase tracking-wide text-slate-400">Devis client</p>
                              <MiniaturePreuve chemin={preuveClientDevis} libelle="Preuve d'acceptation du devis" taille="sm" />
                            </div>
                          )}
                          {ligne.documentEnvoyeClient && (
                            <div>
                              <p className="mb-1 whitespace-nowrap text-2xs font-medium uppercase tracking-wide text-slate-400">Doc. envoyé</p>
                              <MiniaturePreuve chemin={ligne.documentEnvoyeClient} libelle="Document envoyé au client" taille="sm" />
                            </div>
                          )}
                          <div>
                            <p className="mb-1 whitespace-nowrap text-2xs font-medium uppercase tracking-wide text-slate-400">Accept. client</p>
                            <PreuvesLigne chemins={ligne.preuvesAcceptationClient} premier={ligne.preuveAcceptationClient} libelle="Preuve d'acceptation de la réservation" />
                          </div>
                          <div>
                            <p className="mb-1 whitespace-nowrap text-2xs font-medium uppercase tracking-wide text-slate-400" title="Facultative">N° résa (facult.)</p>
                            <MiniaturePreuve chemin={ligne.preuveResa} libelle="Capture du n° de réservation" taille="sm" />
                          </div>
                          <div>
                            <p className="mb-1 whitespace-nowrap text-2xs font-medium uppercase tracking-wide text-slate-400">Achat</p>
                            <PreuvesLigne chemins={ligne.preuvesAchat} premier={ligne.preuveAchat} libelle="Preuve d'achat (paiement à la compagnie)" />
                          </div>
                          <button
                            type="button"
                            onClick={() => setHistoriqueLigne(ligne)}
                            className="inline-flex h-8 items-center gap-1 self-end rounded-md border border-slate-200 px-2 text-2xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                            title="Historique des fichiers : tous les fichiers de la ligne, y compris ceux qui ont été remplacés"
                          >
                            <History size={12} /> Historique
                          </button>
                        </div>
                      </td>

                      <td className="px-3 py-2 text-center min-w-[220px]">
                        {simple
                          ? <span className="text-2xs text-slate-400">Actions sur la ligne ci-dessus</span>
                          : contenuActions}
                      </td>
                    </PrixInclus.Provider>
                    </MasquerPrix.Provider>
                    </tr>
                    )}
                    {/* Ligne modifiée / annulation : prix inchangé + frais seuls */}
                    {fraisSeuls && (
                      <tr className="bg-slate-50/60">
                        <td colSpan={99} className="px-4 pb-2.5 pt-0">
                          <FraisLigne ligne={ligne} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {envoiEbillet && <EnvoiEbilletModal ligne={envoiEbillet} onFermer={() => setEnvoiEbillet(null)} />}
      {historiqueLigne && (
        <HistoriquePiecesJointes
          ligneId={historiqueLigne.id}
          referenceLine={historiqueLigne.referenceLine}
          nomsPassagers={Object.fromEntries(
            (historiqueLigne.billet ?? []).map((b) => [
              b.id,
              `${b.clientbeneficiaireInfo?.prenom ?? ''} ${b.clientbeneficiaireInfo?.nom ?? ''}`.trim(),
            ])
          )}
          onClose={() => setHistoriqueLigne(null)}
        />
      )}
    </div>
  );
};

export default BilletTable;