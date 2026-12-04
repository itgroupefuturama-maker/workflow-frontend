// Types partagés des packages billet (FRONTEND_PROMPT_PACKAGE_BILLET_LOT1 à LOT4).
// Utilisés par les lignes de prospection, les lignes billet et les entêtes (prospection et billet).

export type TypeArticlePackage = 'BILLET' | 'SERVICE' | 'TOTAL';
export type StatutPackageGroupe = 'ACTIF' | 'ANNULE';

export interface QualiteResume {
  id: string;
  libelle: string;
  actif?: boolean;
}

/** Une application d'un package dans un dossier (lot 3 §4) */
export interface PackageGroupeResume {
  id: string;
  packageId: string;
  code: string;
  libelle: string;
  statut: StatutPackageGroupe | string;
  /** true si l'article TOTAL a un prix de vente : les autres prix sont « Inclus » */
  avecTotal: boolean;
  devise: string;
  tauxEchange: number;
}

/** Commission d'un élément du package, calculée par le backend au taux du package (= `commission_detaillee`
 *  envoyée à Odoo). Avec un prix total, celle des lignes et services est informative (comprise dans le TOTAL). */
export interface CommissionDetaillee {
  devise: number;
  ariary: number;
}

/** Article SERVICE ou TOTAL d'un groupe : ni vol ni passager (lot 3 §4) */
export interface LigneArticle {
  id: string;
  packageGroupeId: string;
  packageArticleId: string;
  type: Exclude<TypeArticlePackage, 'BILLET'>;
  libelle: string;
  serviceSpecifiqueId: string | null;
  serviceSpecifique: { id: string; code?: string; libelle: string } | null;
  ordre: number;
  quantite: number;
  prixAchat: number | null;
  /** Vente unitaire calculée par le serveur (TOTAL : somme des ventes des autres articles) */
  prixVente: number | null;
  /** % de commission de l'article (10 = 10 %) ; null pour le TOTAL */
  commissionPct?: number | null;
  devise: string;
  tauxEchange: number;
  montantAchatDevise: number;
  montantAchatAriary: number;
  montantVenteDevise: number;
  montantVenteAriary: number;
  montantCommissionDevise: number;
  montantCommissionAriary: number;
  /** SERVICE : sa commission (même avec un prix total) ; TOTAL : la commission de tout le package */
  commissionDetaillee?: CommissionDetaillee | null;
  statut: StatutPackageGroupe | string;
  prospectionEnteteId: string | null;
  billetEnteteId: string | null;
}

/** Champs ajoutés sur une ligne de prospection (null pour une ligne normale) */
export interface ChampsPackageLigne {
  packageGroupeId?: string | null;
  packageArticleId?: string | null;
  role?: string | null;
  qualiteAttendueId?: string | null;
  qualiteAttendue?: QualiteResume | null;
  /** Prix unitaires saisis à l'application du package (devise du package) */
  prixAchat?: number | null;
  prixVente?: number | null;
  /** % de commission propre à la ligne du package (null pour une ligne normale) */
  commissionPct?: number | null;
  /** Commission de la ligne de package ; null pour une ligne normale */
  commissionDetaillee?: CommissionDetaillee | null;
  packageGroupe?: PackageGroupeResume | null;
}

/** Champs ajoutés sur une entête de prospection ou une entête billet */
export interface ChampsPackageEntete {
  packageGroupes?: PackageGroupeResume[];
  lignesArticle?: LigneArticle[];
}

export const estLignePackage = (l: ChampsPackageLigne | null | undefined): boolean =>
  !!l?.packageGroupeId;

/** Groupes encore actifs (un groupe retiré passe ANNULE) */
export const groupesActifs = (groupes: PackageGroupeResume[] | undefined): PackageGroupeResume[] =>
  (groupes ?? []).filter((g) => g.statut !== 'ANNULE');

/** Forme minimale d'une erreur axios renvoyée par le backend */
export interface ErreurApi {
  message?: string;
  response?: { status?: number; data?: { message?: string | string[]; code?: string; data?: unknown } };
}

export const commeErreurApi = (err: unknown): ErreurApi => (err ?? {}) as ErreurApi;

/** Message d'erreur backend : string ou tableau de messages de validation */
export const messageErreurApi = (err: unknown, fallback: string): string => {
  const e = commeErreurApi(err);
  const m = e.response?.data?.message;
  return (Array.isArray(m) ? m.join(' · ') : m) || e.message || fallback;
};

/** « 25 % », « −100 % » ; null si pas de % (ligne normale, TOTAL) */
export const fmtPctCommission = (p: number | null | undefined): string | null =>
  p === null || p === undefined || Number.isNaN(Number(p))
    ? null
    : `${Number(p).toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace('-', '−')} %`;

/**
 * Commission d'un package : celle du TOTAL s'il existe, sinon la somme des éléments (lignes + services).
 * Ne jamais additionner le TOTAL avec les éléments : ce serait compter la commission deux fois.
 */
export function commissionPackage(
  articles: Pick<LigneArticle, 'type' | 'statut' | 'commissionDetaillee'>[],
  lignes: Pick<ChampsPackageLigne, 'commissionDetaillee'>[] = [],
): CommissionDetaillee | null {
  const actifs = articles.filter((a) => a.statut !== 'ANNULE');
  const total = actifs.find((a) => a.type === 'TOTAL')?.commissionDetaillee;
  if (total) return total;
  const elements = [...actifs.map((a) => a.commissionDetaillee), ...lignes.map((l) => l.commissionDetaillee)]
    .filter((c): c is CommissionDetaillee => !!c);
  if (elements.length === 0) return null;
  return elements.reduce((t, c) => ({ devise: t.devise + Number(c.devise || 0), ariary: t.ariary + Number(c.ariary || 0) }), { devise: 0, ariary: 0 });
}
