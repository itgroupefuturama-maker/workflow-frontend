// Limite de crédit Odoo sur un billet : quelles lignes peuvent encore être réservées, vendues ou émises.
//
// Une ligne compte dans l'encours Odoo dès que sa VENTE est validée par Odoo (FAIT + VALIDE, ou CLOTURER) :
// on ne la rajoute pas. Les autres lignes actives (à réserver, réservées, vente en attente ou rejetée)
// viennent s'ajouter, dans l'ordre des lignes (A_10, A_20…) : la 1re peut passer et la 2e dépasser.
// Une ligne est bloquée si, avec elle, le client dépasse sa limite (règle de credit.ts › projeterCredit).
// Si le crédit est inconnu (Odoo indisponible), rien n'est bloqué.
// Laisser-passer : géré entièrement par Odoo (décision du 04/12). Tant qu'Odoo l'indique (credit.laisserPasser),
// rien n'est bloqué ; les projections restent calculées pour l'affichage.
import type { BilletLigne } from '../../../../../../../app/front_office/billetSlice';
import { fmtMontantCredit, montantClientLigne, projeterCredit, type CreditClient, type ProjectionCredit } from '../../../../../../../components/clientPanel/credit/credit';
import { estTerminee } from './billetStatuts';

type LigneBillet = BilletLigne & {
  prospectionLigne?: {
    montantBilletClientAriary?: number | null;
    montantServiceClientAriary?: number | null;
    montantPenaliteClientAriary?: number | null;
  } | null;
};

/** Vente déjà validée par Odoo : la ligne est déjà dans l'encours du client */
export const venteDansEncours = (l: BilletLigne) =>
  l.statut === 'CLOTURER' || (l.statut === 'FAIT' && l.etatOdoo === 'VALIDE');

/** Ligne terminée côté émission (achat validé ou émission directe) : plus rien à bloquer */
const estEmise = (l: BilletLigne) => l.statut === 'CLOTURER' && l.etatOdoo === 'VALIDE';

/** Prix client TTC de la ligne : réservation si saisie, sinon la ligne de prospection d'origine */
export const montantClientBilletLigne = (l: LigneBillet) => {
  const resa = (Number(l.puResaMontantBilletClientAriary) || 0) + (Number(l.puResaMontantServiceClientAriary) || 0)
    + (Number(l.puResaMontantPenaliteClientAriary) || 0);
  return resa > 0 ? resa : (l.prospectionLigne ? montantClientLigne(l.prospectionLigne) : 0);
};

export interface ControleCreditBillet {
  /** Projection par ligne active non émise (id de ligne billet) */
  parLigne: Map<string, ProjectionCredit>;
  /** Lignes qui ne peuvent plus avancer (réserver, approuver la vente, acheter, émettre) */
  bloquees: Set<string>;
  /** Laisser-passer accordé par Odoo : la limite ne bloque rien (information seulement) */
  laisserPasser: boolean;
  /** Lignes qui dépassent la limite (même avec un laisser-passer, pour l'information) */
  depassees: Set<string>;
  /** Projection pour tout le billet (lignes pas encore dans l'encours) */
  global: ProjectionCredit;
  /** Message pour « Approuver » (envoi des ventes), null si autorisé */
  blocageVente: string | null;
  /** Message pour « Acheter » / « Émettre » / « Émission directe », null si autorisé */
  blocageEmission: string | null;
}

const fmt = (p: ProjectionCredit, v: number | null) => fmtMontantCredit(v, p.devise);
export const texteBlocage = (p: ProjectionCredit, action: string) => [
  `${action} impossible : la limite de crédit du client est dépassée.`,
  `Le client doit déjà : ${fmt(p, p.encoursActuel)}`,
  p.montant > 0 ? `Cette ligne : + ${fmt(p, p.montant)}` : null,
  `Limite de crédit autorisée : ${fmt(p, p.limite)}`,
  p.disponibleApres !== null ? `Dépassement : ${fmt(p, Math.abs(p.disponibleApres))}` : null,
].filter(Boolean).join('\n');

export function controlerCreditBillet(lignes: LigneBillet[], credit: CreditClient | null): ControleCreditBillet {
  const parLigne = new Map<string, ProjectionCredit>();
  const laisserPasser = !!credit?.laisserPasser;
  const depassees = new Set<string>();
  const bloquees = new Set<string>();
  const enCours = lignes
    .filter((l) => !estTerminee(l) && !estEmise(l))
    .sort((a, b) => (a.referenceLine || '').localeCompare(b.referenceLine || '', 'fr', { numeric: true }));

  // Encours de départ : ce que le client doit déjà, puis chaque ligne pas encore vendue s'ajoute
  let dejaAjoute = 0;
  for (const l of enCours) {
    const montant = venteDansEncours(l) ? 0 : montantClientBilletLigne(l);
    const base = credit ? { ...credit, encours: credit.encours + dejaAjoute } : null;
    const p = projeterCredit(base, montant);
    parLigne.set(l.id, p);
    if (p.niveau === 'depasse') {
      depassees.add(l.id);
      if (!laisserPasser) bloquees.add(l.id);
    }
    dejaAjoute += montant;
  }
  const global = projeterCredit(credit, dejaAjoute);

  const premiere = (filtre: (l: LigneBillet) => boolean) => enCours.find((l) => filtre(l) && bloquees.has(l.id));
  const venteBloquee = premiere((l) => l.statut === 'FAIT' && !venteDansEncours(l));
  const emissionBloquee = premiere((l) => venteDansEncours(l));
  return {
    parLigne,
    bloquees,
    laisserPasser,
    depassees,
    global,
    blocageVente: venteBloquee ? texteBlocage(parLigne.get(venteBloquee.id)!, `Vente de la ligne ${venteBloquee.referenceLine}`) : null,
    blocageEmission: emissionBloquee ? texteBlocage(parLigne.get(emissionBloquee.id)!, `Émission de la ligne ${emissionBloquee.referenceLine}`) : null,
  };
}
