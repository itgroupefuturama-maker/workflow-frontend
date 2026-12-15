// Refonte ticketing (2026-12-09_REFONTE_PROCESSUS_TICKETING_REPONSE.md §1.1) : plus d'en-tête de prospection.
// La compagnie, le type de vol, le crédit et les commissions sont saisis sur chaque ligne.
import type { ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';

export interface ConditionsLigne {
  fournisseurId: string;
  typeVol: string;
  credit: string;
  /** Commission proposée : calculée par la grille (lecture seule, ignorée par le serveur à l'envoi) */
  commissionPropose: string;
  /** % saisi en texte ; initialisé avec la proposée ; vide = le serveur prend la proposée */
  commissionAppliquer: string;
}

export const CREDIT_OPTIONS = ['CREDIT_0', 'CREDIT_15', 'CREDIT_30', 'CREDIT_60', 'CREDIT_90'];

export const TYPES_VOL: { value: string; label: string }[] = [
  { value: 'LONG_COURRIER', label: 'Long courrier' },
  { value: 'REGIONAL', label: 'Vol régional' },
  // Valeur NATIONAL gardée côté serveur ; affichée « Vol intérieur » (mot de la grille de commission)
  { value: 'NATIONAL', label: 'Vol intérieur' },
  // Parcours spéciaux de la grille de commission (2026-12-10_GRILLE_COMMISSION_PROPOSEE_REPONSE)
  { value: 'ETHIOPIAN_AIRLINES', label: 'Ethiopian Airlines' },
  { value: 'BOHRA_FARE_KQ', label: 'Bohra fare KQ' },
  { value: 'DUBAI_MUMBAI', label: 'Dubai et Mumbai' },
  { value: 'TRAVELEX_FLORA_INDIA', label: 'Travelex & Flora India' },
];

export const libelleTypeVol = (v?: string | null) =>
  v === 'INTERIEUR' ? 'Vol intérieur' : TYPES_VOL.find((t) => t.value === v)?.label ?? v ?? '—';

export const conditionsVides = (creditClient?: string | null): ConditionsLigne => ({
  fournisseurId: '',
  typeVol: 'LONG_COURRIER',
  credit: creditClient || 'CREDIT_15',
  commissionPropose: '',
  commissionAppliquer: '',
});

const texte = (n?: number | null) => (n === null || n === undefined ? '' : String(n));

/** Reprend les conditions d'une ligne (bouton « + Ligne » d'une compagnie, duplication) */
export const conditionsDeLigne = (l: Pick<ProspectionLigne, 'fournisseurId' | 'typeVol' | 'credit' | 'commissionPropose' | 'commissionAppliquer'>): ConditionsLigne => ({
  fournisseurId: l.fournisseurId ?? '',
  typeVol: l.typeVol ?? 'LONG_COURRIER',
  credit: l.credit ?? 'CREDIT_15',
  commissionPropose: texte(l.commissionPropose),
  commissionAppliquer: texte(l.commissionAppliquer),
});

const nombreOuNull = (s: string): number | null => {
  // Espaces de milliers acceptés (« 3 177 », « 1 250,50 »)
  const t = s.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/** % utilisé pour l'aperçu des prix (vide : 0 ; le serveur prendra la commission proposée par la grille) */
export const commissionApercu = (c: ConditionsLigne) => nombreOuNull(c.commissionAppliquer) ?? 0;

export function validerConditions(c: ConditionsLigne, erreur: (m: string) => void): boolean {
  if (!c.fournisseurId) { erreur('Choisissez la compagnie'); return false; }
  if (!c.typeVol) { erreur('Choisissez le type de vol'); return false; }
  if (!c.credit) { erreur('Choisissez la durée de crédit'); return false; }
  if (c.commissionAppliquer.trim() !== '' && nombreOuNull(c.commissionAppliquer) === null) { erreur('Commission appliquée : nombre attendu'); return false; }
  return true;
}

/**
 * Champs envoyés à POST /prospections/lignes. La proposée n'est plus envoyée (calculée par la grille côté serveur) ;
 * appliquée absente = la proposée.
 */
export const versPayloadConditions = (c: ConditionsLigne) => {
  const appliquer = nombreOuNull(c.commissionAppliquer);
  return {
    fournisseurId: c.fournisseurId,
    typeVol: c.typeVol,
    credit: c.credit,
    ...(appliquer !== null ? { commissionAppliquer: appliquer } : {}),
  };
};
