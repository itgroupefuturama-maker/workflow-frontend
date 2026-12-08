// Billet retour (2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md) : saisie, contrôles et éligibilité d'une ligne aller.
import type { ProspectionLigne, RetourPayload } from '../../../../../app/front_office/prospectionsLignesSlice';
import { venteEnVigueur } from '../../../../../components/modals/commissionEntete';
import { validerDatesVol } from './datesVol';

/** Valeurs saisies (dates au format datetime-local) */
export interface SaisieRetour {
  dateHeureDepart: string;
  dateHeureArrive: string;
  numeroVol: string;
  avion: string;
  dureeVol: string;
  dureeEscale: string;
}

export const saisieRetourVide = (): SaisieRetour => ({
  dateHeureDepart: '', dateHeureArrive: '', numeroVol: '', avion: '', dureeVol: '', dureeEscale: '',
});

/** ISO → « AAAA-MM-JJTHH:mm » en heure locale (valeur d'un champ datetime-local) */
export const versSaisieLocale = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * Contrôle avant envoi ; `true` si on peut continuer.
 * `finAller` : arrivée de l'aller (sinon son départ) — le retour ne peut pas partir avant.
 */
export function validerSaisieRetour(s: SaisieRetour, finAller: string | null | undefined, erreur: (m: string) => void): boolean {
  if (!s.numeroVol.trim() || !s.avion.trim()) { erreur('Retour : renseignez le numéro de vol et l\'avion'); return false; }
  if (!s.dateHeureDepart || !s.dateHeureArrive) { erreur('Retour : renseignez les dates de départ et d\'arrivée'); return false; }
  const fin = finAller ? new Date(finAller) : null;
  if (fin && !Number.isNaN(fin.getTime()) && new Date(s.dateHeureDepart).getTime() < fin.getTime()) {
    erreur('Le retour ne peut pas partir avant l\'arrivée de l\'aller');
    return false;
  }
  return validerDatesVol(s.dateHeureDepart, s.dateHeureArrive, erreur);
}

export const versPayloadRetour = (s: SaisieRetour): RetourPayload => ({
  dateHeureDepart: new Date(s.dateHeureDepart).toISOString(),
  dateHeureArrive: new Date(s.dateHeureArrive).toISOString(),
  numeroVol: s.numeroVol.trim(),
  avion: s.avion.trim(),
  dureeVol: s.dureeVol.trim(),
  dureeEscale: s.dureeEscale.trim(),
});

/** Raison pour laquelle une ligne ne peut pas recevoir de retour (null = possible) */
export function raisonSansRetour(l: ProspectionLigne): string | null {
  if (l.typeTrajet === 'RETOUR' || l.ligneAllerId) return 'C\'est déjà un retour';
  if (l.typeTrajet === 'ALLER_RETOUR' || l.ligneRetour) return 'A déjà un retour';
  if (l.status === 'SUPPRIMER') return 'Ligne supprimée';
  if (l.packageGroupeId) return 'Ligne de package';
  if (venteEnVigueur(l.billetLignes)) return 'Déjà vendue';
  return null;
}

