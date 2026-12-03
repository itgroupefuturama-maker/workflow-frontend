// Affichage d'une ligne billet selon `affichage.type` (FRONTEND_PROMPT_LIGNE_MODIFIEE_FRAIS.md) :
//  - INITIALE     : prix complet de la ligne ;
//  - MODIFICATION : seulement les frais (le prix du billet reste celui de la ligne d'origine) ;
//  - ANNULATION   : seulement la pénalité et la commission (frais).
import type { BilletLigne, FraisAffichage, TypeFraisReprogrammation } from '../../../../../../../app/front_office/billetSlice';

export const LIBELLE_FRAIS: Record<TypeFraisReprogrammation, string> = {
  HAUSSE_BILLET: 'Hausse du prix du billet',
  COMMISSION: 'Commission',
  SERVICE: 'Frais de service',
  PENALITE: 'Pénalité',
  SURCLASSEMENT: 'Surclassement',
};

/** La ligne ne doit afficher que ses frais (pas de prix de billet / service / total) */
export const afficheFraisSeuls = (l?: BilletLigne | null) =>
  l?.affichage?.type === 'MODIFICATION' || l?.affichage?.type === 'ANNULATION';

/** La ligne est émise : les frais ont aussi un montant au taux d'émission */
export const estEmiseAffichage = (l?: BilletLigne | null) => Number(l?.affichage?.tauxEchangeEmission) > 0;

export const fraisClient = (l?: BilletLigne | null): FraisAffichage[] =>
  (l?.affichage?.frais ?? []).filter((f) => f.aLaChargeDe === 'CLIENT' && Number(f.montantDevise) > 0);

export const fraisAgence = (l?: BilletLigne | null): FraisAffichage[] =>
  (l?.affichage?.frais ?? []).filter((f) => f.aLaChargeDe === 'AGENCE' && Number(f.montantDevise) > 0);

/** Somme des frais client (au taux de vente, ou d'émission si demandé et disponible) des lignes MODIFICATION / ANNULATION */
export const totalFraisClientAr = (lignes: BilletLigne[], emission = false) =>
  lignes.filter(afficheFraisSeuls).reduce((s, l) => {
    const t = l.affichage!.totalClient;
    return s + Number((emission && t.ariaryEmission != null ? t.ariaryEmission : t.ariary) || 0);
  }, 0);
