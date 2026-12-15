// Aperçu des prix d'un package avant application.
// Règle (2026-12-02) : l'agent saisit TOUJOURS le prix d'achat ; chaque article a son propre % de commission
// (initialisé avec celui de l'entête, modifiable ligne par ligne) ; vente = achat × (1 + % / 100). L'article TOTAL n'est plus saisi : ses montants sont
// la somme des autres articles retenus. Le backend reste la source de vérité des montants
// (vers-backend/2026-12-02_PACKAGE_PRIX_ACHAT_COMMISSION.md).
import type { LigneArticle, TypeArticlePackage } from '../../../../../app/front_office/packageTypes';
import type { ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';

export interface ArticleSaisi {
  id: string;
  type: TypeArticlePackage;
  libelle: string;
  quantite: number;
  /** Prix d'achat unitaire dans la devise du package ; null = non saisi (0 est une vraie valeur). Ignoré pour TOTAL. */
  prixAchat: number | null;
  /** % de commission de l'article (10 = 10 %, négatif possible : −100 = gratuit). Ignoré pour TOTAL. */
  commissionPct: number;
}

export interface LigneApercu {
  id: string;
  /** Prix unitaires (TOTAL : quantité 1, donc = montants) ; null si l'achat n'est pas saisi */
  prixAchat: number | null;
  prixVente: number | null;
  /** Commission unitaire calculée (achat × %), null si l'achat n'est pas saisi */
  commissionUnitaire: number | null;
  /** Montants de l'article (unitaire × quantité) */
  achatDevise: number;
  commissionDevise: number;
  venteDevise: number;
  /** Vente comptée côté serveur : avec un TOTAL, seul le TOTAL compte (les autres sont « Inclus ») */
  venteCompteeDevise: number;
}

export interface ApercuPackage {
  /** Un article TOTAL est retenu : les autres prix sont « Inclus » pour le client */
  avecTotal: boolean;
  lignes: Record<string, LigneApercu>;
  venteDevise: number;
  achatDevise: number;
  commissionDevise: number;
  venteAriary: number;
  achatAriary: number;
  commissionAriary: number;
  /** Articles (hors TOTAL) sans prix d'achat */
  prixAchatManquants: string[];
  /** Articles dont le prix de vente calculé est négatif (commission < −achat) */
  ventesNegatives: string[];
  /** Aucun article BILLET retenu (BILLET_REQUIS) */
  billetManquant: boolean;
}

const q = (n: number) => (Number.isFinite(n) && n > 0 ? n : 1);
export const arrondi2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Commission unitaire : % de l'article appliqué au prix d'achat, arrondie au centime */
export const commissionUnitaire = (prixAchat: number | null, commissionPct: number) =>
  arrondi2((prixAchat ?? 0) * (Number(commissionPct) || 0) / 100);

/** articles = articles RETENUS uniquement */
export function calculerApercuPackage(articles: ArticleSaisi[], tauxEchange: number): ApercuPackage {
  const avecTotal = articles.some((a) => a.type === 'TOTAL');
  const lignes: Record<string, LigneApercu> = {};

  let achatDevise = 0, commissionDevise = 0, venteDevise = 0;
  for (const a of articles) {
    if (a.type === 'TOTAL') continue;
    const qte = q(a.quantite);
    const commission = commissionUnitaire(a.prixAchat, a.commissionPct);
    const prixVente = a.prixAchat === null ? null : arrondi2(a.prixAchat + commission);
    const achat = (a.prixAchat ?? 0) * qte;
    const comm = a.prixAchat === null ? 0 : commission * qte;
    const vente = (prixVente ?? 0) * qte;
    achatDevise += achat; commissionDevise += comm; venteDevise += vente;
    lignes[a.id] = {
      id: a.id, prixAchat: a.prixAchat, prixVente, commissionUnitaire: a.prixAchat === null ? null : commission,
      achatDevise: achat, commissionDevise: comm, venteDevise: vente,
      venteCompteeDevise: avecTotal ? 0 : vente,
    };
  }
  achatDevise = arrondi2(achatDevise); commissionDevise = arrondi2(commissionDevise); venteDevise = arrondi2(venteDevise);

  for (const a of articles) {
    if (a.type !== 'TOTAL') continue;
    // Le TOTAL est la somme des autres articles ; il n'a pas d'achat propre (sinon les achats seraient comptés deux fois)
    lignes[a.id] = {
      id: a.id, prixAchat: achatDevise, prixVente: venteDevise, commissionUnitaire: commissionDevise,
      achatDevise, commissionDevise, venteDevise, venteCompteeDevise: venteDevise,
    };
  }

  const taux = Number(tauxEchange) || 0;
  return {
    avecTotal,
    lignes,
    venteDevise,
    achatDevise,
    commissionDevise,
    venteAriary: venteDevise * taux,
    achatAriary: achatDevise * taux,
    commissionAriary: commissionDevise * taux,
    prixAchatManquants: articles.filter((a) => a.type !== 'TOTAL' && a.prixAchat === null).map((a) => a.libelle),
    ventesNegatives: articles.filter((a) => (lignes[a.id]?.prixVente ?? 0) < 0).map((a) => a.libelle),
    billetManquant: !articles.some((a) => a.type === 'BILLET'),
  };
}

/** Prix envoyés au backend (réponse 2026-12-02_PACKAGE_PRIX_ACHAT_COMMISSION) : achat unitaire + % de la ligne ;
 *  la vente est recalculée côté serveur avec la même formule que l'aperçu. TOTAL → null (rien à envoyer). */
export function prixAEnvoyer(a: ArticleSaisi): { prixAchat: number | null; commissionPct: number } | null {
  // TOTAL : le serveur calcule tout (somme des ventes et des commissions) → seul packageArticleId est envoyé
  if (a.type === 'TOTAL') return null;
  return { prixAchat: a.prixAchat, commissionPct: Number(a.commissionPct) || 0 };
}

/** Saisie d'un prix : '' → null (non renseigné), sinon nombre (0 accepté) */
export const lirePrix = (v: string): number | null => {
  // Espaces de milliers acceptés (« 3 177 », « 1 250,50 »)
  const t = v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/** Vente comptée du groupe en Ariary : lignes billet (billet + service) + articles actifs */
export function venteGroupeAriary(lignes: ProspectionLigne[], articles: LigneArticle[]): number {
  const billets = lignes.reduce((s, l) => s + (Number(l.montantBilletClientAriary) || 0) + (Number(l.montantServiceClientAriary) || 0), 0);
  const arts = articles.filter((a) => a.statut !== 'ANNULE').reduce((s, a) => s + (Number(a.montantVenteAriary) || 0), 0);
  return billets + arts;
}
