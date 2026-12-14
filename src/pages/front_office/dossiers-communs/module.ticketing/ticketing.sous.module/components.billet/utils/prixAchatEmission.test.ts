import { describe, expect, it } from 'vitest';
import { apercuAchat } from './prixAchatEmission';

const base = {
  achatResa: { billet: 700, service: 30, penalite: 0 },
  tauxResa: 5000,
  commissionResaAriary: 400_000,
  commissionResaDevise: 80,
  nombre: 1,
};

describe('apercuAchat', () => {
  it('même prix et même taux : commission de la confirmation', () => {
    const a = apercuAchat({ ...base, achat: { billet: 700, service: 30, penalite: 0 }, tauxEmission: 5000 });
    expect(a.commissionAriary).toBe(400_000);
    expect(a.ecartAriary).toBe(0);
    expect(a.perte).toBe(false);
  });

  it("achat qui monte de 50 : la commission baisse d'autant (exemple du serveur)", () => {
    const a = apercuAchat({ ...base, achat: { billet: 750, service: 30, penalite: 0 }, tauxEmission: 5000 });
    expect(a.commissionDevise).toBe(30);
    expect(a.ecartAriary).toBe(-250_000);
  });

  it('achat qui baisse : la commission monte', () => {
    const a = apercuAchat({ ...base, achat: { billet: 650, service: 30, penalite: 0 }, tauxEmission: 5000 });
    expect(a.commissionAriary).toBe(650_000);
  });

  it('perte quand la commission devient négative, par passager × nombre', () => {
    const a = apercuAchat({ ...base, nombre: 2, commissionResaAriary: 400_000, achat: { billet: 800, service: 30, penalite: 0 }, tauxEmission: 5000 });
    expect(a.commissionAriary).toBe(400_000 - 1_000_000);
    expect(a.perte).toBe(true);
  });
});
