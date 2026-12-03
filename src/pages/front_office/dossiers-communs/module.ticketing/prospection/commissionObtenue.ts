// Commission obtenue sur un en-tête de prospection : pour chaque ligne, la commission de l'étape la plus avancée
// (émission, sinon réservation, sinon prospection), plus la commission des frais de modification / d'annulation.
import type { ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import { aEmission, aResa, indexerParProspectionLigne } from './vuesPrix';
import { afficheFraisSeuls } from '../ticketing.sous.module/components.billet/utils/affichageLigne';

export type EtapeCommission = 'PROSPECTION' | 'RESA' | 'EMISSION';

export interface CommissionObtenue {
  /** Total en Ariary (étape la plus avancée de chaque ligne + commission des frais) */
  totalAr: number;
  parEtape: Record<EtapeCommission, { ariary: number; lignes: number }>;
  /** Commission des frais de modification / d'annulation (lignes « frais seuls ») */
  fraisAr: number;
}

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function calculerCommissionObtenue(lignes: ProspectionLigne[]): CommissionObtenue {
  const parEtape: CommissionObtenue['parEtape'] = {
    PROSPECTION: { ariary: 0, lignes: 0 }, RESA: { ariary: 0, lignes: 0 }, EMISSION: { ariary: 0, lignes: 0 },
  };
  let fraisAr = 0;

  for (const l of lignes ?? []) {
    const billetLignes = Array.isArray(l.billetLignes) ? l.billetLignes : [];
    const b = indexerParProspectionLigne(billetLignes).get(l.id)?.principale;
    // Ligne annulée sans remplacement : plus de commission de vente (sauf frais d'annulation comptés plus bas)
    const annulee = b && (b.statut === 'ANNULER' || b.statut === 'MODIFIER');
    if (!annulee) {
      if (aEmission(b)) { parEtape.EMISSION.ariary += num(b!.emissionCommissionEnAriary); parEtape.EMISSION.lignes++; }
      else if (aResa(b)) { parEtape.RESA.ariary += num(b!.resaCommissionEnAriary); parEtape.RESA.lignes++; }
      else { parEtape.PROSPECTION.ariary += num(l.commissionEnAriary); parEtape.PROSPECTION.lignes++; }
    }
    // Frais de modification / d'annulation : commission calculée par le backend
    for (const bl of billetLignes.filter(afficheFraisSeuls)) {
      const a = bl.affichage!;
      fraisAr += num(a.totalCommission?.ariary ?? (a.frais ?? []).reduce((t, f) => t + num(f.montantCommissionAriary), 0));
    }
  }

  const totalAr = parEtape.PROSPECTION.ariary + parEtape.RESA.ariary + parEtape.EMISSION.ariary + fraisAr;
  return { totalAr, parEtape, fraisAr };
}
