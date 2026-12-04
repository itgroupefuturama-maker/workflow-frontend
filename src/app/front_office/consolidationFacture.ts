// Consolidation de la facture d'un dossier (FRONTEND_PROMPT_CONSOLIDATION_FACTURE.md).
// Le backend envoie à Odoo (/api/invoice/consolidate) toutes les lignes émises pas encore consolidées
// du dossier, y compris les frais d'annulation et les lignes en émission directe (emission_directe: true).
// Tout ou rien : en cas d'erreur, aucune ligne n'est marquée. Messages d'erreur à afficher tels quels.
import axiosInstance from '../../service/Axios';

export interface AgentRef { id: string; nom: string | null; prenom: string | null }

export interface ConsolidationLigne {
  billetLigneId: string;
  referenceLine: string;
  numeroBillet: string;
  billetEnteteId?: string;
  montantClientAriary?: number | null;
  /** Ligne d'un package (2026-12-03_ODOO_PACKAGE.md) */
  packageGroupeId?: string | null;
  /** Sur la 1re ligne de chaque package seulement : montant client de ses articles (services + prix total) */
  montantArticlesAriary?: number | null;
}

/** Total facturé d'une consolidation : lignes + articles des packages (sinon un package à prix total paraît à 0) */
export const totalConsolidation = (lignes: ConsolidationLigne[]) =>
  lignes.reduce((t, l) => t + (Number(l.montantClientAriary) || 0) + (Number(l.montantArticlesAriary) || 0), 0);

export interface ConsolidationEnvoi {
  id: string;
  statut: 'ENVOYE' | 'ERREUR' | 'EN_COURS' | string;
  message: string | null;
  /** Numéro de la facture consolidée renvoyé par Odoo */
  reference: string | null;
  lignes: ConsolidationLigne[];
  envoyePar: AgentRef | null;
  createdAt: string;
}

export interface ConsolidationResultat {
  consolidationId: string;
  reference: string | null;
  nbLignesEnvoyees: number;
  lignes: ConsolidationLigne[];
  consolidationEnvoyeeAt: string;
}

export const nomAgent = (a?: AgentRef | null) => (a ? [a.prenom, a.nom].filter(Boolean).join(' ') || '—' : '—');

const messageApi = (err: unknown, defaut: string) => {
  const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
  const m = e?.response?.data?.message;
  return (Array.isArray(m) ? m.join(' · ') : m) || e?.message || defaut;
};

export async function consoliderFacture(dossierCommunId: string): Promise<ConsolidationResultat> {
  try {
    const res = await axiosInstance.post(`/billet/dossier-commun/${dossierCommunId}/consolider-facture`);
    if (res.data?.success === false) throw new Error(res.data?.message || 'La consolidation a échoué');
    return res.data.data as ConsolidationResultat;
  } catch (err) {
    throw new Error(messageApi(err, 'La consolidation a échoué'));
  }
}

export async function chargerConsolidations(dossierCommunId: string): Promise<ConsolidationEnvoi[]> {
  try {
    const res = await axiosInstance.get(`/billet/dossier-commun/${dossierCommunId}/consolidations`);
    if (res.data?.success === false) throw new Error(res.data?.message);
    const data = res.data?.data ?? res.data;
    return (Array.isArray(data) ? data : []) as ConsolidationEnvoi[];
  } catch (err) {
    throw new Error(messageApi(err, 'Suivi des consolidations indisponible'));
  }
}
