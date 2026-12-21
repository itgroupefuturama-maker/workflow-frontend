// Performance des agents (ticketing) — 2026-12-21_PERFORMANCE_AGENTS.md / _REPONSE.md (échanges front ↔ back).
// Précisions du back : écarts calculés sur le % SAISI par l'agent (la commission réelle en Ar peut s'en éloigner, le
// prix de vente étant figé à l'émission) ; retours exclus (l'aller porte le prix) ; reprogrammations et frais
// d'annulation : seuls leurs frais comptent dans les montants ; émission directe comptée ; lignes créées avant le
// 14/12/2026 (avant la grille) traitées comme « sans proposée ».
// Décisions : vente comptée au responsable ticketing du dossier, lignes émises seulement (date d'émission),
// CA = prix client TTC en Ariary, écran ADMIN seulement, ligne signalée à partir de 5 points d'écart.
// Appels directs (pas de state Redux) : les chiffres ne vivent que le temps de la page.
import axios from '../../../service/Axios';
import { messageErreurApi } from '../packageTypes';

/** Écart (proposée − appliquée, en points) à partir duquel une ligne est signalée */
export const SEUIL_ECART_DEFAUT = 5;
/** Identifiant de route des dossiers sans responsable ticketing */
export const SANS_RESPONSABLE = 'sans-responsable';

export interface AgentResume { id: string; nom: string | null; prenom: string | null }

export interface IndicateursAgent {
  dossiersTraites: number;
  dossiersFinalises: number;
  dossiersAnnules: number;
  lignesProposees: number;
  lignesEmises: number;
  lignesAnnulees: number;
  lignesRefuseesOdoo: number;
  /** Reprogrammations et frais d'annulation : frais seulement dans les montants, hors lignes émises et moyennes */
  lignesReprogrammees: number;
  lignesFraisAnnulation: number;
  /** Comprises dans lignesEmises */
  lignesEmissionDirecte: number;
  /** Prix client TTC (Ar) des lignes émises */
  chiffreAffaire: number;
  prixAchat: number;
  commission: number;
  /** Moyennes pondérées par le prix d'achat, lignes émises avec une proposée ; null = aucune */
  commissionMoyenneAppliquee: number | null;
  commissionMoyenneProposee: number | null;
  /** Commission réelle (Σ commission Ar / Σ achat Ar × 100) ; null = aucune ligne émise */
  commissionMoyenneReelle: number | null;
  /** Proposée − appliquée (points) ; négatif = l'agent a pris plus que la grille */
  ecartPoints: number | null;
  /** Commission cédée au client (Ar) ; négatif = gagnée en plus */
  ecartAriary: number | null;
  lignesSousProposee: number;
  lignesSignalees: number;
  lignesSansProposee: number;
  delaiMoyenJours: number | null;
}

export interface PerformanceAgent extends IndicateursAgent {
  /** null = dossiers sans responsable ticketing */
  agent: AgentResume | null;
}

export interface PerformanceAgentsResultat {
  periode: { du: string; au: string };
  seuilEcart: number;
  agents: PerformanceAgent[];
  totaux: IndicateursAgent;
}

export interface LigneAgent {
  billetLigneId: string;
  billetId: string | null;
  referenceLine: string;
  numDosCommun: string;
  clientFacture: { id: string; libelle: string } | null;
  compagnie: string | null;
  itineraire: string | null;
  dateEmission: string | null;
  emissionDirecte: boolean;
  prixAchat: number;
  commissionPropose: number | null;
  commissionAppliquer: number | null;
  commissionProposeMotif: string | null;
  ecartPoints: number | null;
  ecartAriary: number | null;
  commission: number;
  prixClient: number;
  signalee: boolean;
}

export interface LignesAgentResultat {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  data: LigneAgent[];
}

export interface FiltresPerformance {
  dateDebut: string;
  dateFin: string;
  seuilEcart?: number;
}

const params = (f: FiltresPerformance, extra: Record<string, string | number | boolean | undefined> = {}) => {
  const q = new URLSearchParams({ dateDebut: f.dateDebut, dateFin: f.dateFin, seuilEcart: String(f.seuilEcart ?? SEUIL_ECART_DEFAUT) });
  Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return q.toString();
};

export async function fetchPerformanceAgents(f: FiltresPerformance): Promise<PerformanceAgentsResultat> {
  try {
    const res = await axios.get(`/dashboard/performance-agents?${params(f)}`);
    return res.data.data as PerformanceAgentsResultat;
  } catch (err) {
    throw new Error(messageErreurApi(err, 'Impossible de charger la performance des agents'));
  }
}

export async function fetchLignesAgent(
  agentId: string, f: FiltresPerformance, opts: { signaleesSeulement?: boolean; page?: number; limit?: number } = {},
): Promise<LignesAgentResultat> {
  try {
    const res = await axios.get(`/dashboard/performance-agents/${encodeURIComponent(agentId)}/lignes?${params(f, {
      signaleesSeulement: opts.signaleesSeulement || undefined, page: opts.page ?? 1, limit: opts.limit ?? 50,
    })}`);
    return res.data.data as LignesAgentResultat;
  } catch (err) {
    throw new Error(messageErreurApi(err, 'Impossible de charger les lignes de cet agent'));
  }
}

// ─── Calculs d'affichage ──────────────────────────────────────

export const nomAgent = (a: AgentResume | null) =>
  a ? [a.prenom, a.nom].filter(Boolean).join(' ') || 'Agent sans nom' : 'Sans responsable';

/** Taux de conversion (lignes émises / proposées) en % ; null si aucune ligne proposée */
export const tauxConversion = (i: Pick<IndicateursAgent, 'lignesEmises' | 'lignesProposees'>): number | null =>
  i.lignesProposees > 0 ? Math.round((i.lignesEmises / i.lignesProposees) * 1000) / 10 : null;

export type NiveauEcart = 'aucun' | 'favorable' | 'leger' | 'signale';

/** Niveau d'un écart en points : signalé à partir du seuil, léger en dessous, favorable si négatif */
export function niveauEcart(ecartPoints: number | null | undefined, seuil = SEUIL_ECART_DEFAUT): NiveauEcart {
  if (ecartPoints === null || ecartPoints === undefined || Number.isNaN(ecartPoints)) return 'aucun';
  if (ecartPoints >= seuil) return 'signale';
  if (ecartPoints > 0) return 'leger';
  if (ecartPoints < 0) return 'favorable';
  return 'aucun';
}

/** Premier et dernier jour du mois (AAAA-MM-JJ) */
export function bornesMois(annee: number, mois: number): { dateDebut: string; dateFin: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const dernier = new Date(annee, mois, 0).getDate();
  return { dateDebut: `${annee}-${pad(mois)}-01`, dateFin: `${annee}-${pad(mois)}-${pad(dernier)}` };
}
