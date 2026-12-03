import type { EtatVenteLigne, MontantEtatVente } from '../app/front_office/parametre_dashboard/dashboardSlice';

// Affichage de l'état de vente, construit depuis la table Contrôle (FRONTEND_PROMPT_ETAT_VENTE_CONTROLE.md).
// Bénéficiaires et n° de billet : champ `passagers`, comme la page Contrôle.

const nomPassager = (p: { nom: string | null; prenom: string | null }) => `${p.prenom ?? ''} ${p.nom ?? ''}`.trim();

export const beneficiairesEtatVente = (l: EtatVenteLigne): string =>
  [...new Set((l.passagers ?? []).map(nomPassager).filter(Boolean))].join(', ');

export const numerosBilletEtatVente = (l: EtatVenteLigne): string =>
  [...new Set((l.passagers ?? []).map((p) => p.numeroBillet).filter(Boolean) as string[])].join(', ');

/** Date de la ligne : date d'émission, sinon date de la vente */
export const dateEtatVente = (l: EtatVenteLigne): string => l.dateEmission ?? l.dateTransaction;

const ar = (m: MontantEtatVente | null | undefined) => m?.ariary ?? 0;
const dev = (m: MontantEtatVente | null | undefined) => m?.devise ?? 0;

export interface TotauxEtatVente {
  prixAchat: number;
  commission: number;
  prixClientHorsTaxe: number;
  taxeDevise: number;
  taxe: number;
  prixClient: number;
}

export const totauxEtatVente = (lignes: EtatVenteLigne[]): TotauxEtatVente =>
  lignes.reduce<TotauxEtatVente>(
    (t, l) => ({
      prixAchat: t.prixAchat + ar(l.prixAchat),
      commission: t.commission + ar(l.commission),
      prixClientHorsTaxe: t.prixClientHorsTaxe + ar(l.prixClientHorsTaxe),
      taxeDevise: t.taxeDevise + dev(l.taxe),
      taxe: t.taxe + ar(l.taxe),
      prixClient: t.prixClient + ar(l.prixClient),
    }),
    { prixAchat: 0, commission: 0, prixClientHorsTaxe: 0, taxeDevise: 0, taxe: 0, prixClient: 0 },
  );
