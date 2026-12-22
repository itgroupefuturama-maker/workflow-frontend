import { describe, expect, it } from 'vitest';
import { indexLigneChamp, lignesIncompletes, versPayloadSimulation, type SaisieLigneSimulation, type SaisieSimulation } from './simulateurBillet';

const ligne = (o: Partial<SaisieLigneSimulation> = {}): SaisieLigneSimulation => ({
  cle: 'l', typePassager: 'ADULTE', nombre: '1', typeVol: 'LONG_COURRIER', classe: 'ECONOMIE',
  puBillet: '', puService: '', puPenalite: '', tauxTaxe: '', commission: '', ...o,
});
const saisie = (o: Partial<SaisieSimulation> = {}): SaisieSimulation => ({
  clientFactureId: null, deviseId: 'EUR', tauxEchange: '4 940', credit: '', lignes: [ligne({ puBillet: '850,5' })], ...o,
});

describe('simulateur billet', () => {
  it('n’envoie que les champs saisis', () => {
    expect(versPayloadSimulation(saisie())).toEqual({
      deviseId: 'EUR', tauxEchange: 4940,
      lignes: [{ typeVol: 'LONG_COURRIER', typePassager: 'ADULTE', classe: 'ECONOMIE', puBilletCompagnieDevise: 850.5, nombre: 1 }],
    });
  });

  it('envoie la commission saisie, le crédit et le client', () => {
    const p = versPayloadSimulation(saisie({
      clientFactureId: 'c1', credit: 'CREDIT_60',
      lignes: [ligne({ puBillet: '850', puService: '20', tauxTaxe: '1', nombre: '2', commission: '6' })],
    }));
    expect(p).toMatchObject({ clientFactureId: 'c1', credit: 'CREDIT_60' });
    expect(p.lignes[0]).toEqual({
      typeVol: 'LONG_COURRIER', typePassager: 'ADULTE', classe: 'ECONOMIE', puBilletCompagnieDevise: 850,
      puServiceCompagnieDevise: 20, nombre: 2, tauxTaxe: 1, commissionAppliquer: 6,
    });
  });

  it('garde une commission à 0 saisie', () => {
    expect(versPayloadSimulation(saisie({ lignes: [ligne({ puBillet: '100', commission: '0' })] })).lignes[0].commissionAppliquer).toBe(0);
  });

  it('repère les lignes sans prix compagnie', () => {
    expect(lignesIncompletes(saisie({ lignes: [ligne({ puBillet: '850' }), ligne(), ligne({ puBillet: '0' })] }))).toEqual([1, 2]);
  });

  it('lit l’index de ligne d’un champ en erreur', () => {
    expect(indexLigneChamp('lignes[1].typeVol')).toBe(1);
    expect(indexLigneChamp('credit')).toBeNull();
  });
});
