// utils/correctionLigne.ts
//
// Restriction des corrections (BACKEND_RESTRICTION_CORRECTIONS.md) :
// - agent : correction libre pendant 1 h après la saisie, tant que rien n'est parti à Odoo (ou si Odoo demande une modification) ;
// - au-delà : demande de correction validée par un ADMIN (qui ouvre une nouvelle fenêtre d'1 h) ;
// - ADMIN : correction directe ;
// - achat validé par Odoo : aucune correction (reprogrammation / annulation).
// Le motif est toujours obligatoire. Le backend applique les mêmes règles : ceci n'est que l'affichage.

import axios from '../../../../../../../service/Axios';
import type { BilletLigne } from '../../../../../../../app/front_office/billetSlice';

export type TypeCorrection = 'RESERVATION' | 'NUMEROS_BILLET';
export type ModeCorrection = 'LIBRE' | 'ADMIN' | 'DEMANDE' | 'INTERDIT';

export const DELAI_CORRECTION_MS = 60 * 60 * 1000; // 1 heure
export const MOTIF_MIN = 10;

export interface EtatCorrection {
  mode: ModeCorrection;
  /** Explication affichée à l'agent */
  raison: string;
  /** Fin de la correction libre (si applicable) */
  jusqua?: Date;
}

const heure = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function etatCorrection(ligne: BilletLigne, type: TypeCorrection, estAdmin: boolean, maintenant = new Date()): EtatCorrection {
  const etatOdoo = ligne.etatOdoo ?? 'AUCUN';

  // Refus définitif d'Odoo (2026-12-17) : la ligne ne se corrige plus, même par un administrateur
  if (etatOdoo === 'REJETE' || ligne.etape === 'CONFIRMATION_REFUSEE') {
    return { mode: 'INTERDIT', raison: 'Refusée définitivement par Odoo : elle ne se corrige plus, annulez-la' };
  }
  if (type === 'NUMEROS_BILLET' && ligne.statut === 'CLOTURER' && etatOdoo === 'VALIDE') {
    return { mode: 'INTERDIT', raison: 'Achat validé par Odoo : utilisez la reprogrammation ou l\'annulation' };
  }
  if (estAdmin) return { mode: 'ADMIN', raison: 'Correction directe (administrateur)' };
  if (etatOdoo === 'A_MODIFIER') return { mode: 'LIBRE', raison: 'Odoo demande une modification : correction autorisée' };

  if (ligne.correctionAutoriseeJusquA) {
    const fin = new Date(ligne.correctionAutoriseeJusquA);
    if (maintenant < fin) return { mode: 'LIBRE', raison: `Correction autorisée par un administrateur jusqu'à ${heure(fin)}`, jusqua: fin };
  }

  // Date de la saisie : champ dédié du backend, sinon updatedAt (provisoire)
  const saisie = type === 'RESERVATION' ? (ligne.resaSaisieAt ?? ligne.updatedAt) : (ligne.achatSaisieAt ?? ligne.updatedAt);
  if (etatOdoo === 'AUCUN' && saisie) {
    const fin = new Date(new Date(saisie).getTime() + DELAI_CORRECTION_MS);
    if (maintenant < fin) return { mode: 'LIBRE', raison: `Correction possible jusqu'à ${heure(fin)} (1 h après la saisie)`, jusqua: fin };
  }

  return {
    mode: 'DEMANDE',
    raison: etatOdoo === 'AUCUN'
      ? 'Plus d\'une heure depuis la saisie : demande de correction à faire valider par un administrateur'
      : 'Déjà envoyé à Odoo : demande de correction à faire valider par un administrateur',
  };
}

export const demandeEnAttente = (ligne: BilletLigne) => ligne.demandeCorrection?.statut === 'EN_ATTENTE';

// ─── API ─────────────────────────────────────────────────────

const message = (err: any, defaut: string) => err?.response?.data?.message || err?.message || defaut;

export async function creerDemandeCorrection(ligneId: string, body: { type: TypeCorrection; motif: string; changementsDemandes: string }) {
  try {
    const res = await axios.post(`/billet/ligne/${ligneId}/demandes-correction`, body);
    return res.data?.data ?? res.data;
  } catch (err: any) {
    if (err?.response?.status === 404) throw new Error('Les demandes de correction ne sont pas encore disponibles (mise à jour du backend en attente)');
    throw new Error(message(err, 'Erreur lors de l\'envoi de la demande de correction'));
  }
}

export async function traiterDemandeCorrection(demandeId: string, body: { decision: 'APPROUVEE' | 'REFUSEE'; commentaireAdmin?: string }) {
  try {
    const res = await axios.patch(`/billet/demandes-correction/${demandeId}`, body);
    return res.data?.data ?? res.data;
  } catch (err: any) {
    throw new Error(message(err, 'Erreur lors du traitement de la demande'));
  }
}

// ─── Liste des demandes (page ADMIN « Demandes de correction ») ───

export type StatutDemande = 'EN_ATTENTE' | 'APPROUVEE' | 'REFUSEE' | 'UTILISEE' | 'EXPIREE';

/** Demande renvoyée par GET /billet/demandes-correction, avec le contexte de la ligne */
export interface DemandeCorrectionListe {
  id: string;
  billetLigneId: string;
  type: TypeCorrection;
  statut: StatutDemande;
  motif: string;
  changementsDemandes: string;
  demandeePar?: { nom: string; prenom: string } | null;
  createdAt: string;
  traiteePar?: { nom: string; prenom: string } | null;
  commentaireAdmin?: string | null;
  traiteeAt?: string | null;
  billetLigne?: {
    id: string;
    referenceLine?: string;
    numeroDosRef?: string | null;
    statut?: string;
    etatOdoo?: string;
    billetEntete?: { id: string; numeroBillet?: string; devisId?: string; prospectionEnteteId?: string } | null;
  } | null;
}

export async function listerDemandesCorrection(statut?: StatutDemande): Promise<DemandeCorrectionListe[]> {
  try {
    const res = await axios.get('/billet/demandes-correction', { params: statut ? { statut } : {} });
    const data = res.data?.data ?? res.data;
    return Array.isArray(data) ? data : [];
  } catch (err: any) {
    if (err?.response?.status === 404) throw new Error('Les demandes de correction ne sont pas encore disponibles (mise à jour du backend en attente)');
    throw new Error(message(err, 'Erreur lors du chargement des demandes de correction'));
  }
}
