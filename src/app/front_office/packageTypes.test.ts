import { describe, expect, it } from 'vitest';
import { commissionPackage } from './packageTypes';

// Exemple réel du backend (BIL-202612-0040, EVASAN, prix total, 22 %)
const services = [
  { type: 'SERVICE' as const, statut: 'ACTIF', commissionDetaillee: { devise: 70.4, ariary: 344960 } },
  { type: 'SERVICE' as const, statut: 'ACTIF', commissionDetaillee: { devise: 65.78, ariary: 322322 } },
];
const lignes = [
  { commissionDetaillee: { devise: 246.4, ariary: 1207360 } },
  { commissionDetaillee: { devise: 66, ariary: 323400 } },
  { commissionDetaillee: { devise: 121, ariary: 592900 } },
];

describe('commissionPackage', () => {
  it('avec prix total : la commission du TOTAL, sans la compter deux fois', () => {
    const total = { type: 'TOTAL' as const, statut: 'ACTIF', commissionDetaillee: { devise: 569.58, ariary: 2790942 } };
    expect(commissionPackage([...services, total], lignes)).toEqual({ devise: 569.58, ariary: 2790942 });
  });

  it('sans prix total : la somme des lignes et des services', () => {
    const c = commissionPackage(services, lignes)!;
    expect(c.ariary).toBe(2790942);
    expect(c.devise).toBeCloseTo(569.58, 2);
  });

  it('rien à afficher sans commission détaillée', () => {
    expect(commissionPackage([], [{}])).toBeNull();
  });
});
