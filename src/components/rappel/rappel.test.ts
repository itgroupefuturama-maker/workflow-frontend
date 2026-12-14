import { describe, expect, it } from 'vitest';
import { momentAvantEcheance, rappelValide, versDatetimeLocal } from './rappel';

describe('momentAvantEcheance', () => {
  const maintenant = new Date(2026, 11, 12, 10, 0);
  it('la veille à 9 h quand elle est à venir', () => {
    expect(momentAvantEcheance(new Date(2026, 11, 20, 18, 0), maintenant)).toBe('2026-12-19T09:00');
  });
  it('dans une heure si la veille est passée', () => {
    expect(momentAvantEcheance(new Date(2026, 11, 12, 23, 0), maintenant)).toBe('2026-12-12T11:00');
  });
  it("jamais après l'échéance", () => {
    expect(momentAvantEcheance(new Date(2026, 11, 12, 10, 30), maintenant)).toBe('2026-12-12T10:30');
  });
  it('date invalide : vide', () => {
    expect(momentAvantEcheance('pas une date', maintenant)).toBe('');
  });
});

describe('rappelValide', () => {
  it('exige objet et moment', () => {
    expect(rappelValide({ objet: ' ', moment: versDatetimeLocal(new Date()), type: 'NORMAL' })).toBe(false);
    expect(rappelValide({ objet: 'Émettre', moment: '', type: 'NORMAL' })).toBe(false);
    expect(rappelValide({ objet: 'Émettre', moment: '2026-12-19T09:00', type: 'URGENT' })).toBe(true);
  });
});
