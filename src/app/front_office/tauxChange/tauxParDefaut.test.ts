import { describe, expect, it } from 'vitest';
import type { Devise } from '../parametre-global/deviseSlice';
import { codesDevises, infoTaux, tauxParametre, tauxPropose, TAUX_SECOURS } from './tauxParDefaut';

const d = (devise: string, tauxParDefaut?: number | string | null, status = 'ACTIF'): Devise =>
  ({ id: devise, devise, status, tauxParDefaut, tauxMisAJourLe: '2026-12-14T08:00:00Z', createdAt: '', updatedAt: '' });

describe('taux par défaut', () => {
  const devises = [d('EUR', 4950), d('USD', '4520.5'), d('ZAR', null), d('GBP', 5800, 'INACTIF')];

  it('lit le taux paramétré, MGA vaut 1, sans taux → null', () => {
    expect(tauxParametre(devises, 'EUR')).toBe(4950);
    expect(tauxParametre(devises, 'usd')).toBe(4520.5);
    expect(tauxParametre(devises, 'MGA')).toBe(1);
    expect(tauxParametre(devises, 'ZAR')).toBeNull();
    expect(tauxParametre(devises, 'CHF')).toBeNull();
    expect(tauxParametre(devises, '')).toBeNull();
  });

  it('propose l’ancienne valeur quand rien n’est paramétré', () => {
    expect(tauxPropose(devises, 'EUR')).toBe(4950);
    expect(tauxPropose(devises, 'ZAR')).toBe(TAUX_SECOURS);
    expect(tauxPropose([], 'EUR', 4850)).toBe(4850);
  });

  it('liste les devises actives (EUR, USD, autres, MGA), secours si vide', () => {
    expect(codesDevises(devises)).toEqual(['EUR', 'USD', 'ZAR', 'MGA']);
    expect(codesDevises([])).toEqual(['EUR', 'USD', 'MGA']);
  });

  it('aide : rien pour MGA ni sans taux', () => {
    expect(infoTaux(devises, 'EUR')).toEqual({ taux: 4950, le: '2026-12-14T08:00:00Z' });
    expect(infoTaux(devises, 'MGA')).toBeNull();
    expect(infoTaux(devises, 'ZAR')).toBeNull();
  });
});
