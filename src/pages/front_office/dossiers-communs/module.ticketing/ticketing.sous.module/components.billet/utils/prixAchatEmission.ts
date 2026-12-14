// Prix d'achat saisi à l'émission (2026-12-11_PASSAGERS_DEVIS_ET_PRIX_ACHAT_REPONSE §2) : la vente au client et la
// taxe restent celles de la confirmation, la commission absorbe l'écart d'achat.
//   commission = vente − taxe − achat  ⇒  commission émission = commission confirmation + (achat confirmation − achat émission)
// Aperçu côté front ; le serveur fait le calcul qui fait foi (et refuse une perte non confirmée).

export interface PrixUnitaires { billet: number; service: number; penalite: number }

export const totalUnitaire = (p: PrixUnitaires) => (Number(p.billet) || 0) + (Number(p.service) || 0) + (Number(p.penalite) || 0);

export interface ApercuAchat {
  achatResaAriary: number;
  achatAriary: number;
  achatDevise: number;
  commissionResaAriary: number;
  commissionAriary: number;
  commissionDevise: number;
  /** commission émission − commission confirmation (négatif = la commission baisse) */
  ecartAriary: number;
  perte: boolean;
}

export function apercuAchat({ achatResa, tauxResa, commissionResaAriary, commissionResaDevise, achat, tauxEmission, nombre }: {
  achatResa: PrixUnitaires;
  tauxResa: number;
  commissionResaAriary: number;
  commissionResaDevise: number;
  achat: PrixUnitaires;
  tauxEmission: number;
  nombre: number;
}): ApercuAchat {
  const n = Number(nombre) || 0;
  const achatResaDevise = totalUnitaire(achatResa) * n;
  const achatResaAriary = achatResaDevise * (Number(tauxResa) || 0);
  const achatDevise = totalUnitaire(achat) * n;
  const achatAriary = achatDevise * (Number(tauxEmission) || 0);
  const commissionAriary = (Number(commissionResaAriary) || 0) + achatResaAriary - achatAriary;
  const commissionDevise = (Number(commissionResaDevise) || 0) + achatResaDevise - achatDevise;
  return {
    achatResaAriary,
    achatAriary,
    achatDevise,
    commissionResaAriary: Number(commissionResaAriary) || 0,
    commissionAriary,
    commissionDevise,
    ecartAriary: commissionAriary - (Number(commissionResaAriary) || 0),
    perte: commissionAriary < 0,
  };
}
