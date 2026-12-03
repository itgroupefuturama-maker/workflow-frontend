// Lignes billet issues d'un package (FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md §4, LOT4, LOT5)
import type { BilletLigne } from '../../../../../../../app/front_office/billetSlice';
import type { LigneArticle, PackageGroupeResume } from '../../../../../../../app/front_office/packageTypes';

type LigneAvecProspection = {
  prospectionLigne?: { packageGroupeId?: string | null; packageGroupe?: PackageGroupeResume | null } | null;
} | null | undefined;

export const estLigneBilletPackage = (ligne: LigneAvecProspection): boolean =>
  !!ligne?.prospectionLigne?.packageGroupeId;

/** Groupe du package d'une ligne billet : inclus dans la ligne, sinon retrouvé dans l'entête billet */
export const groupeDeLigne = (
  ligne: LigneAvecProspection,
  entete?: { packageGroupes?: PackageGroupeResume[] } | null,
): PackageGroupeResume | null => {
  const p = ligne?.prospectionLigne;
  if (!p?.packageGroupeId) return null;
  return p.packageGroupe ?? entete?.packageGroupes?.find((g) => g.id === p.packageGroupeId) ?? null;
};

/** Ligne billet en vigueur : ni annulée, ni remplacée par une modification, ni ligne de frais d'annulation */
export const estLigneEnVigueur = (l: BilletLigne): boolean =>
  !['ANNULER', 'MODIFIER'].includes(l.statut) && l.statusLigne !== 'ANNULATION';

/** Lignes billet en vigueur d'un package, dans l'ordre des références (le bénéficiaire en premier) */
export const lignesEnVigueurDuGroupe = (lignes: BilletLigne[] | undefined, packageGroupeId: string): BilletLigne[] =>
  (lignes ?? [])
    .filter((l) => l.prospectionLigne?.packageGroupeId === packageGroupeId && estLigneEnVigueur(l))
    .sort((a, b) => String(a.referenceLine ?? '').localeCompare(String(b.referenceLine ?? ''), 'fr', { numeric: true }));

/** Articles (SERVICE / TOTAL) actifs d'un package */
export const articlesActifsDuGroupe = (articles: LigneArticle[] | undefined, packageGroupeId: string): LigneArticle[] =>
  (articles ?? []).filter((a) => a.packageGroupeId === packageGroupeId && a.statut !== 'ANNULE');
