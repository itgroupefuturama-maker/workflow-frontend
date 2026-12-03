// Règles communes aux états de vente envoyés aux compagnies aériennes (exportAirAustralExcel, …).
//
// Source : GET /etat-vente/etat-vente (FRONTEND_PROMPT_ETAT_VENTE.md §2) — billets ÉMIS (achat validé
// par Odoo ou émission directe), à leur date d'émission, ticketing uniquement.
//
// ⚠️ Ces fichiers partent CHEZ LA COMPAGNIE : ils ne contiennent que le PRIX D'ACHAT.
//   • `tarifsMachine` / `montants.achat` = prix d'achat compagnie (montant à régler) ;
//   • `taxe` : incluse dans le montant dû à la compagnie (décision métier du 2026-11-24) ;
//   • jamais `tarifsTTC` / `montants.vente` (prix client) ni `commissions` (marge de l'agence).
// Toutes les valeurs de prix passent par ce fichier : en cas de changement, on ne corrige qu'ici.
import type ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import axiosInstance from '../service/Axios';

// ─── Réponse de la route ─────────────────────────────────────
type Montant = { devise: number; ariary: number };

export interface EtatVenteApiLigne {
  id: string;
  type: 'VENTE' | 'MODIFICATION' | string;
  dateEmission: string;
  emissionDirecte: boolean;
  emissionDirectePar?: unknown;
  referenceLigne: string;
  numeroDossier?: number;
  dossierCommunId?: string;
  numeroDos: string;
  billetEnteteId?: string;
  numeroBillet?: string;
  numerosBillet?: string[];
  passagers?: string[];
  itineraire: string;
  compagnie: string;
  fournisseurId?: string;
  devise?: string;
  tauxChange?: number;
  tarifsMachine: number;
  commissions: number;
  taxe?: number;
  tarifsTTC: number;
  montants?: { achat: Montant; commission: Montant; taxe: Montant; vente: Montant };
}

interface EtatVenteApi {
  jours: { date: string; lignes: EtatVenteApiLigne[] }[];
}

/** Ligne prête pour un fichier compagnie : uniquement des données d'achat. */
export interface LigneAchat {
  id: string;
  type: string;
  dateEmission: string;
  emissionDirecte: boolean;
  referenceLigne: string;
  numeroDos: string;
  numerosBillet: string[];
  passagers: string[];
  itineraire: string;
  devise: string;
  achatAriary: number;
  achatDevise: number;
  taxeAriary: number;
  taxeDevise: number;
}

const versLigneAchat = (l: EtatVenteApiLigne): LigneAchat => ({
  id: l.id,
  type: l.type,
  dateEmission: l.dateEmission,
  emissionDirecte: !!l.emissionDirecte,
  referenceLigne: l.referenceLigne,
  numeroDos: l.numeroDos,
  numerosBillet: (l.numerosBillet ?? []).filter(Boolean),
  passagers: (l.passagers ?? []).filter(Boolean),
  itineraire: l.itineraire,
  devise: l.devise ?? '',
  achatAriary: l.montants?.achat.ariary ?? l.tarifsMachine ?? 0,
  achatDevise: l.montants?.achat.devise ?? 0,
  taxeAriary: l.montants?.taxe.ariary ?? l.taxe ?? 0,
  taxeDevise: l.montants?.taxe.devise ?? 0,
});

/** Billets émis d'une compagnie entre deux dates (AAAA-MM-JJ, fin comprise). */
export async function chargerLignesAchat(dateDebut: string, dateFin: string, fournisseurId: string): Promise<LigneAchat[]> {
  const res = await axiosInstance.get('/etat-vente/etat-vente', { params: { dateDebut, dateFin, fournisseurId } });
  if (!res.data?.success) throw { response: { data: { message: res.data?.message } } };
  const data = res.data.data as EtatVenteApi;
  // Une ligne émise directement est payée directement : elle n'entre pas dans l'état de vente
  // (FRONTEND_PROMPT_EMISSION_DIRECTE_PAR_LIGNE.md §4). Le backend les exclut déjà ; filtre de sécurité.
  return (data.jours ?? []).flatMap((j) => j.lignes).filter((l) => !l.emissionDirecte).map(versLigneAchat);
}

// ─── Montants ────────────────────────────────────────────────
/** Prix d'achat compagnie hors taxe, en Ariary. */
export const prixAchatHT = (l: LigneAchat) => l.achatAriary;

/** Taxe de la ligne, en Ariary. */
export const taxeAchat = (l: LigneAchat) => l.taxeAriary;

/** Montant dû à la compagnie pour la ligne : achat + taxe. */
export const prixAchatTTC = (l: LigneAchat) => prixAchatHT(l) + taxeAchat(l);

/**
 * Commission versée PAR la compagnie à l'agence (colonnes « Commission » des modèles).
 * Donnée non fournie par l'API → 0. Ne jamais y mettre `commissions` (marge agence).
 */
export const commissionCompagnie = (l: LigneAchat): { taux: number; montant: number } => {
  void l;
  return { taux: 0, montant: 0 };
};

/**
 * Billet remboursé : l'état de vente n'en contient plus (ils sont dans l'état d'annulation),
 * donc les onglets « remboursement » des modèles restent vides pour l'instant.
 */
export const estAnnule = (l: LigneAchat) => l.type === 'ANNULATION';

/** Remarque de ligne pour les colonnes « Remarks / Observations ». */
export const remarque = (l: LigneAchat) => (l.type === 'MODIFICATION' ? 'MODIFICATION' : '');

/** Statut pour les modèles qui ont une colonne « Ticket Status ». */
export const statutBillet = (l: LigneAchat) => (l.type === 'MODIFICATION' ? 'MODIFICATION' : 'ISSUED');

// ─── Infos billet ────────────────────────────────────────────
export const numerosBillet = (l: LigneAchat) => l.numerosBillet.join(', ');
export const nombreBillets = (l: LigneAchat) => (l.type === 'MODIFICATION' ? 0 : l.numerosBillet.length);
export const nomsPassagers = (l: LigneAchat) => l.passagers.map((p) => p.toUpperCase()).join(', ');

export const trierParDate = (lignes: LigneAchat[]) =>
  lignes.slice().sort((a, b) => new Date(a.dateEmission).getTime() - new Date(b.dateEmission).getTime());

/** Résumé affiché avant le téléchargement (aperçu). */
export function resumeAchat(lignes: LigneAchat[]) {
  const ventes = lignes.filter((l) => !estAnnule(l));
  const somme = (f: (l: LigneAchat) => number) => ventes.reduce((s, l) => s + f(l), 0);
  // Total en devise, seulement si toutes les lignes ont la même devise.
  const devises = [...new Set(ventes.map((l) => l.devise).filter(Boolean))];
  return {
    nbLignes: ventes.length,
    nbModifications: ventes.filter((l) => l.type === 'MODIFICATION').length,
    achatHT: somme(prixAchatHT),
    taxes: somme(taxeAchat),
    achatTTC: somme(prixAchatTTC),
    devise: devises.length === 1 ? devises[0] : null,
    achatDevise: somme((l) => l.achatDevise + l.taxeDevise),
    sansNumeroBillet: ventes.filter((l) => l.type !== 'MODIFICATION' && l.numerosBillet.length === 0).length,
  };
}

// ─── Téléchargement ──────────────────────────────────────────
const nettoyer = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Écrit le classeur et le télécharge : `<prefixe>_<compagnie>_<période>.xlsx`. */
export async function telechargerClasseur(workbook: ExcelJS.Workbook, prefixe: string, compagnie: string, periode: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `${prefixe}_${nettoyer(compagnie)}_${nettoyer(periode) || new Date().toISOString().slice(0, 10)}.xlsx`);
}
