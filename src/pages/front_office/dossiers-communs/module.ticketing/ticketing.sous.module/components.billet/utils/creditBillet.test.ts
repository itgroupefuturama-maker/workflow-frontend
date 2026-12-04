import { describe, expect, it } from 'vitest';
import type { BilletLigne } from '../../../../../../../app/front_office/billetSlice';
import { creationBloqueeParCredit, ligneBloqueeParCredit, type CreditClient } from '../../../../../../../components/clientPanel/credit/credit';
import { controlerCreditBillet } from './creditBillet';

const credit = (c: Partial<CreditClient> = {}): CreditClient => ({
  limiteCredit: 1000, encours: 1200, disponible: -200, tauxUtilisation: 120, devise: 'MGA',
  depassement: true, dateSynchro: '2026-12-03T08:00:00Z', source: 'ODOO', ...c,
});
const ligne = (id: string, ref: string, statut = 'CREER', extra: Partial<BilletLigne> = {}) =>
  ({ id, referenceLine: ref, statut, statusLigne: 'ACTIF', origineLine: null, puResaMontantBilletClientAriary: 100, ...extra }) as unknown as BilletLigne;

describe('laisser-passer de crédit', () => {
  it('sans laisser-passer : dossier, devis et réservation bloqués', () => {
    const c = credit();
    expect(creationBloqueeParCredit(c)).toBe(true);
    expect(ligneBloqueeParCredit(c, 100)).toBe(true);
    const r = controlerCreditBillet([ligne('a', 'A_10')], c);
    expect(r.bloquees.has('a')).toBe(true);
    expect(r.laisserPasser).toBe(false);
  });

  it('laisser-passer accordé par Odoo : rien n\'est bloqué, le dépassement reste visible', () => {
    const c = credit({ laisserPasser: true });
    expect(creationBloqueeParCredit(c)).toBe(false);
    expect(ligneBloqueeParCredit(c, 100)).toBe(false);
    const r = controlerCreditBillet([ligne('a', 'A_10'), ligne('b', 'A_20', 'FAIT')], c);
    expect(r.bloquees.size).toBe(0);
    expect(r.depassees.size).toBe(2);
    expect(r.blocageVente).toBeNull();
    expect(r.blocageEmission).toBeNull();
  });
});
