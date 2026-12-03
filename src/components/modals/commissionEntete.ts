// src/components/modals/commissionEntete.ts
//
// Sécurité de la commission appliquée d'un en-tête de prospection (FRONTEND_PROMPT_SECURITE_COMMISSION.md) :
// impact avant modification, historique des changements, ventes déjà en vigueur d'une ligne.

import axios from '../../service/Axios';
import type { BilletLigne } from '../../app/front_office/billetSlice';

/** Longueur minimale du motif exigée par le backend */
export const MOTIF_MIN = 10;

export interface ImpactCommission {
  commissionPropose: number;
  commissionAppliquer: number;
  devis: { id: string; reference: string; statut: string; commissionAppliquer: number }[];
  billets: { id: string; numeroBillet: string; statut: string; commissionAppliquer: number }[];
  lignesLibres: { id: string; numeroDosRef: string }[];
  motifObligatoire: boolean;
}

export type OrigineCommission = 'CREATION_ENTETE' | 'MODIFICATION_ENTETE' | 'CREATION_BILLET' | 'MODIFICATION_BILLET';

export interface HistoriqueCommission {
  id: string;
  origine: OrigineCommission;
  ancienneCommissionPropose: number | null;
  nouvelleCommissionPropose: number | null;
  ancienneCommissionAppliquer: number | null;
  nouvelleCommissionAppliquer: number | null;
  motif: string | null;
  contexte?: {
    devis?: { id: string; reference: string; statut?: string; commissionAppliquer?: number }[];
    billets?: { id: string; numeroBillet: string; statut?: string; commissionAppliquer?: number }[];
    lignesRecalculees?: { id: string; numeroDosRef: string }[];
    commissionEntete?: number;
    reprise?: boolean | string;
  } | null;
  user?: { id: string; nom?: string; prenom?: string } | null;
  billetEntete?: { id: string; numeroBillet: string } | null;
  createdAt: string;
}

export const LIBELLE_ORIGINE: Record<OrigineCommission, string> = {
  CREATION_ENTETE: "Création de l'en-tête",
  MODIFICATION_ENTETE: "Modification de l'en-tête",
  CREATION_BILLET: 'Création du billet',
  MODIFICATION_BILLET: 'Modification du billet',
};

const donnees = <T,>(res: { data: unknown }): T => {
  const d = res.data as { data?: T } | T;
  return ((d as { data?: T })?.data ?? d) as T;
};

export async function chargerImpactCommission(enteteId: string): Promise<ImpactCommission> {
  return donnees<ImpactCommission>(await axios.get(`/prospections/entetes/${enteteId}/impact-commission`));
}

export async function chargerHistoriqueCommission(enteteId: string): Promise<HistoriqueCommission[]> {
  const d = donnees<HistoriqueCommission[]>(await axios.get(`/prospections/entetes/${enteteId}/historique-commission`));
  return Array.isArray(d) ? d : [];
}

/**
 * Ligne billet « en vigueur » d'une ligne de prospection (ni annulée, ni remplacée, pas une ligne de frais).
 * Une ligne de prospection vendue ne peut pas entrer dans un nouveau devis (409 LIGNE_DEJA_EN_BILLET).
 */
export const venteEnVigueur = (billetLignes?: BilletLigne[] | null): BilletLigne | undefined =>
  (billetLignes ?? []).find((b) => b.statut !== 'ANNULER' && b.statut !== 'MODIFIER' && b.statusLigne !== 'ANNULATION');

/** Message lisible d'une erreur d'API (409 LIGNE_DEJA_EN_BILLET, DEVIS_DEJA_TRANSFORME…) */
export const messageErreurApi = (err: unknown, defaut: string): string => {
  if (typeof err === 'string') return err;
  if (Array.isArray(err)) return err.join(' · ') || defaut;
  const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
  const m = e?.response?.data?.message;
  return (Array.isArray(m) ? m.join(' · ') : m) || e?.message || defaut;
};
