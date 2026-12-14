// src/components/modals/commissionEntete.ts
//
// Utilitaires communs (motif minimal, vente en vigueur d'une ligne, message d'erreur d'API).
// Refonte ticketing : la commission est sur chaque ligne (prospectionLigneApi.ts, CommissionLigneModal.tsx).

import type { BilletLigne } from '../../app/front_office/billetSlice';

/** Longueur minimale du motif exigée par le backend */
export const MOTIF_MIN = 10;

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
