// Refonte ticketing (2026-12-09_REFONTE_PROCESSUS_TICKETING_REPONSE.md) : commission d'une ligne,
// dossiers cibles de la duplication, passeports d'une ligne. Messages d'erreur à afficher tels quels.
import axios from '../../service/Axios';
import type { ConditionsTarifairesPayload, PiecePasseport, ProspectionLigne } from './prospectionsLignesSlice';
import type { FichePasseportPayload } from './fichePasseport';

const donnees = <T,>(res: { data: unknown }): T => {
  const d = res.data as { data?: T } | T;
  return ((d as { data?: T })?.data ?? d) as T;
};

// ─── Commission (§1.3) ───

export interface ImpactCommissionLigne {
  commissionPropose: number | null;
  commissionAppliquer: number | null;
  devis: { id: string; reference: string; statut: string }[];
  billets: { id: string; numeroBillet: string; statut: string }[];
  motifObligatoire: boolean;
}

export interface HistoriqueCommissionLigne {
  id: string;
  origine: 'CREATION_LIGNE' | 'MODIFICATION_LIGNE' | string;
  ancienneCommissionPropose: number | null;
  nouvelleCommissionPropose: number | null;
  ancienneCommissionAppliquer: number | null;
  nouvelleCommissionAppliquer: number | null;
  motif: string | null;
  user?: { id: string; nom?: string | null; prenom?: string | null } | null;
  createdAt: string;
}

export const chargerImpactCommissionLigne = async (id: string) =>
  donnees<ImpactCommissionLigne>(await axios.get(`/prospections/lignes/${id}/impact-commission`));

export const chargerHistoriqueCommissionLigne = async (id: string) => {
  const d = donnees<HistoriqueCommissionLigne[]>(await axios.get(`/prospections/lignes/${id}/historique-commission`));
  return Array.isArray(d) ? d : [];
};

export const modifierCommissionLigne = async (id: string, body: { commissionAppliquer?: number; motif?: string }) =>
  donnees<ProspectionLigne>(await axios.patch(`/prospections/lignes/${id}/commission`, body));

// ─── Duplication vers un autre dossier (§1.4) ───

export interface DossierCible {
  dossierCommunId: string;
  numero: number | string;
  description: string | null;
  clientFacture: { id: string; code: string; libelle: string } | null;
  prestationId: string;
  numeroDos: string;
}

export const chercherDossiersCibles = async (recherche: string) => {
  const d = donnees<DossierCible[]>(await axios.get('/prospections/dossiers-cibles', { params: { recherche } }));
  return Array.isArray(d) ? d : [];
};

// ─── Passeports (§1.5) ───

export const chargerPasseports = async (ligneId: string) => {
  const d = donnees<PiecePasseport[]>(await axios.get(`/prospections/lignes/${ligneId}/passeports`));
  return Array.isArray(d) ? d : [];
};

/** `fiches` : dans l'ordre des fichiers, peut être plus court (fichiers sans fiche) */
export const ajouterPasseports = async (ligneId: string, fichiers: File[], fiches?: FichePasseportPayload[]) => {
  const fd = new FormData();
  fichiers.forEach((f) => fd.append('fichiers', f));
  if (fiches?.length) fd.append('fiches', JSON.stringify(fiches));
  const d = donnees<PiecePasseport[]>(await axios.post(`/prospections/lignes/${ligneId}/passeports`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }));
  return Array.isArray(d) ? d : [];
};

export const retirerPasseport = async (ligneId: string, pieceId: string) => {
  const d = donnees<PiecePasseport[]>(await axios.delete(`/prospections/lignes/${ligneId}/passeports/${pieceId}`));
  return Array.isArray(d) ? d : [];
};

/** Fiche passager d'un passeport (champ absent = inchangé, null = effacé). Sur un retour, c'est celle de l'aller. */
export const modifierFichePasseport = async (ligneId: string, pieceId: string, fiche: FichePasseportPayload) => {
  const d = donnees<PiecePasseport[]>(await axios.patch(`/prospections/lignes/${ligneId}/passeports/${pieceId}`, fiche));
  return Array.isArray(d) ? d : [];
};

/** N° de réservation (PNR) saisi au devis, ligne par ligne ('' = effacé). Sur un retour : celui de l'aller. */
export const modifierNumeroReservationLigne = async (id: string, numeroReservation: string) =>
  donnees<ProspectionLigne>(await axios.patch(`/prospections/lignes/${id}`, { numeroReservation: numeroReservation.trim() || null }));

/**
 * Conditions tarifaires (2026-12-15_CONDITIONS_TARIFAIRES_LIGNE_REPONSE) : modifiables jusqu'à l'émission (409 LIGNE_EMISE),
 * même en devis ou en réservation ; sur un aller, le retour suit (400 RETOUR_SUIT_ALLER si on l'envoie sur un retour).
 */
export const modifierConditionsTarifairesLigne = async (id: string, conditions: ConditionsTarifairesPayload) =>
  donnees<ProspectionLigne>(await axios.patch(`/prospections/lignes/${id}`, conditions));

/** Services d'une ligne, liste complète (aller ou retour) ; modifiables jusqu'à l'émission (2026-12-17_SERVICES_CONDITIONS_DU_RETOUR_REPONSE) */
export const modifierServicesLigne = async (id: string, services: { serviceSpecifiqueId: string; valeur: string }[]) =>
  donnees<ProspectionLigne>(await axios.patch(`/prospections/lignes/${id}`, { services }));
