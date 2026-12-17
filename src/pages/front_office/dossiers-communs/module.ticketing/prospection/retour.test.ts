import { describe, expect, it } from 'vitest';
import { aeroportsRetourDepuisAller, saisieRetourVide, versPayloadRetour } from './retour';

const base = { ...saisieRetourVide(), dateHeureDepart: '2026-12-20T10:00', dateHeureArrive: '2026-12-20T20:00', numeroVol: 'AF934', avion: 'B777' };

describe('aéroports du retour', () => {
  it("reprend l'aller inversé", () => {
    expect(aeroportsRetourDepuisAller({ aeroportDepartId: 'A1', aeroportDepart: 'TNR', terminalDepart: '1', aeroportArriveeId: 'A2', aeroportArrivee: 'CDG', terminalArrivee: '2E' }))
      .toEqual({ aeroportDepartId: 'A2', aeroportDepart: 'CDG', terminalDepart: '2E', aeroportArriveeId: 'A1', aeroportArrivee: 'TNR', terminalArrivee: '1' });
  });

  it("vides : non envoyés (le serveur inverse ceux de l'aller)", () => {
    const p = versPayloadRetour(base);
    expect('aeroportDepartId' in p).toBe(false);
    expect('aeroportArrivee' in p).toBe(false);
  });

  it('renseignés : envoyés, terminal changé compris', () => {
    const p = versPayloadRetour({ ...base, aeroportDepartId: 'A2', aeroportDepart: 'CDG', terminalDepart: '3' });
    expect(p).toMatchObject({ aeroportDepartId: 'A2', aeroportDepart: 'CDG', terminalDepart: '3' });
    expect('aeroportArriveeId' in p).toBe(false);
  });
});

describe('retour : classe et type de passager propres (2026-12-17)', () => {
  it("absents tant qu'ils ne sont pas renseignés : le serveur reprend ceux de l'aller", () => {
    const p = versPayloadRetour(base);
    expect(p).not.toHaveProperty('classe');
    expect(p).not.toHaveProperty('typePassager');
  });

  it('envoyés quand ils sont renseignés', () => {
    const p = versPayloadRetour({ ...base, classe: 'BUSINESS', typePassager: 'ENFANT' });
    expect(p.classe).toBe('BUSINESS');
    expect(p.typePassager).toBe('ENFANT');
  });
});
