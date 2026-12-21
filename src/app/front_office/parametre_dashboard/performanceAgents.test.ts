import { describe, expect, it } from 'vitest';
import { bornesMois, niveauEcart, nomAgent, tauxConversion } from './performanceAgents';

describe('performance des agents', () => {
  it('signale à partir de 5 points d’écart', () => {
    expect(niveauEcart(5)).toBe('signale');
    expect(niveauEcart(7.2)).toBe('signale');
    expect(niveauEcart(4.9)).toBe('leger');
    expect(niveauEcart(0)).toBe('aucun');
    expect(niveauEcart(-1)).toBe('favorable');
    expect(niveauEcart(null)).toBe('aucun');
    expect(niveauEcart(3, 2)).toBe('signale');
  });

  it('calcule le taux de conversion', () => {
    expect(tauxConversion({ lignesEmises: 22, lignesProposees: 40 })).toBe(55);
    expect(tauxConversion({ lignesEmises: 1, lignesProposees: 3 })).toBe(33.3);
    expect(tauxConversion({ lignesEmises: 0, lignesProposees: 0 })).toBeNull();
  });

  it('donne les bornes du mois', () => {
    expect(bornesMois(2026, 12)).toEqual({ dateDebut: '2026-12-01', dateFin: '2026-12-31' });
    expect(bornesMois(2028, 2)).toEqual({ dateDebut: '2028-02-01', dateFin: '2028-02-29' });
  });

  it('nomme l’agent ou « Sans responsable »', () => {
    expect(nomAgent({ id: '1', nom: 'RAKOTO', prenom: 'Fanja' })).toBe('Fanja RAKOTO');
    expect(nomAgent(null)).toBe('Sans responsable');
  });
});
