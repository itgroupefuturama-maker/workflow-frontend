// Classes de vol d'une ligne (prospection, devis, réservation, packages). Les codes enregistrés ne changent pas ;
// seuls les libellés suivent ceux des compagnies : Éco, Premium éco, Business, First (2026-12-14).
// Grille de commission (backend) : ECONOMIE et PREMIUM → ECO ; BUSINESS → AFFAIRE ; FIRST → FIRST.
export const CLASSES_VOL = ['ECONOMIE', 'PREMIUM', 'BUSINESS', 'FIRST'] as const;
export type ClasseVol = (typeof CLASSES_VOL)[number];

export const LIBELLE_CLASSE_VOL: Record<ClasseVol, string> = {
  ECONOMIE: 'Éco',
  PREMIUM: 'Premium éco',
  BUSINESS: 'Business',
  FIRST: 'First',
};

/** Libellé d'une classe ; une valeur inconnue (ancienne donnée) est affichée telle quelle */
export const libelleClasse = (c?: string | null): string =>
  c ? LIBELLE_CLASSE_VOL[c as ClasseVol] ?? c : '';

/** Options d'une liste déroulante, dans l'ordre éco → first */
export const OPTIONS_CLASSE_VOL = CLASSES_VOL.map((value) => ({ value, label: LIBELLE_CLASSE_VOL[value] }));
