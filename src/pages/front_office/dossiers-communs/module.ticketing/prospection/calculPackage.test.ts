import { describe, expect, it } from 'vitest';
import { calculerApercuPackage, commissionUnitaire, lirePrix, prixAEnvoyer, type ArticleSaisi } from './calculPackage';

// Règle 2026-12-02 : achat saisi + % de commission par article → vente = achat × (1 + %) ; TOTAL = somme des articles (taux 5 000)
const benef: ArticleSaisi = { id: 'b', type: 'BILLET', libelle: 'Billet bénéficiaire', quantite: 1, prixAchat: 400, commissionPct: 25 };
const medecin: ArticleSaisi = { id: 'm', type: 'BILLET', libelle: 'Billet médecin', quantite: 1, prixAchat: 400, commissionPct: -100 };
const oxygene: ArticleSaisi = { id: 'o', type: 'SERVICE', libelle: 'Oxygène', quantite: 2, prixAchat: 30, commissionPct: 66.6667 };
const total: ArticleSaisi = { id: 't', type: 'TOTAL', libelle: 'Prix total', quantite: 1, prixAchat: null, commissionPct: 0 };

describe('calculerApercuPackage', () => {
  it('sans TOTAL : vente = achat × (1 + %), × quantité (% négatif possible : −100 % = gratuit)', () => {
    const r = calculerApercuPackage([benef, medecin, oxygene], 5000);
    expect(r.avecTotal).toBe(false);
    expect(r.lignes.b).toMatchObject({ prixVente: 500, commissionUnitaire: 100, venteDevise: 500, commissionDevise: 100, venteCompteeDevise: 500 });
    expect(r.lignes.m).toMatchObject({ prixVente: 0, venteDevise: 0, commissionDevise: -400 });
    expect(r.lignes.o).toMatchObject({ prixVente: 50, venteDevise: 100, achatDevise: 60, commissionDevise: 40 });
    expect(r.venteAriary).toBe(3_000_000);
    expect(r.commissionDevise).toBe(-260);
    expect(r.prixAchatManquants).toEqual([]);
  });

  it('avec TOTAL : le TOTAL vaut la somme des articles et seul lui est compté à la vente', () => {
    const r = calculerApercuPackage([benef, oxygene, total], 5000);
    expect(r.avecTotal).toBe(true);
    expect(r.lignes.t).toMatchObject({ achatDevise: 460, commissionDevise: 140, prixVente: 600, venteCompteeDevise: 600 });
    expect(r.lignes.b.venteCompteeDevise).toBe(0);
    expect(r.lignes.o.venteCompteeDevise).toBe(0);
    // Mêmes totaux qu'avec ou sans TOTAL
    expect(r.venteDevise).toBe(600);
    expect(r.commissionDevise).toBe(140);
  });

  it('envoi au backend : achat + % de commission, rien pour le TOTAL', () => {
    const r = calculerApercuPackage([benef, oxygene, total], 5000);
    expect(r.lignes.t.prixVente).toBe(600);
    // On envoie l'achat et le % ; le serveur recalcule la vente. TOTAL : rien que son id.
    expect(prixAEnvoyer(benef)).toEqual({ prixAchat: 400, commissionPct: 25 });
    expect(prixAEnvoyer(medecin)).toEqual({ prixAchat: 400, commissionPct: -100 });
    expect(prixAEnvoyer(total)).toBeNull();
  });

  it('signale les achats manquants, les ventes négatives et l’absence de billet', () => {
    const sansAchat: ArticleSaisi = { ...oxygene, prixAchat: null };
    const negatif: ArticleSaisi = { ...medecin, commissionPct: -120 };
    const r = calculerApercuPackage([benef, sansAchat, negatif], 5000);
    expect(r.prixAchatManquants).toEqual(['Oxygène']);
    expect(r.ventesNegatives).toEqual(['Billet médecin']);
    expect(r.lignes.o).toMatchObject({ prixVente: null, commissionDevise: 0 });
    expect(calculerApercuPackage([oxygene], 5000).billetManquant).toBe(true);
  });
});

describe('commissionUnitaire', () => {
  it('% de la ligne appliqué à l’achat, arrondi au centime', () => {
    expect(commissionUnitaire(400, 10)).toBe(40);
    expect(commissionUnitaire(33.33, 7)).toBe(2.33);
    expect(commissionUnitaire(null, 10)).toBe(0);
  });
});

describe('lirePrix', () => {
  it('vide = non renseigné, 0 = vraie valeur, virgule acceptée', () => {
    expect(lirePrix('')).toBeNull();
    expect(lirePrix('0')).toBe(0);
    expect(lirePrix('12,5')).toBe(12.5);
  });
  it('espaces de milliers acceptés', () => {
    expect(lirePrix('3 177')).toBe(3177);
    expect(lirePrix('1 250,50')).toBe(1250.5);
    expect(lirePrix('abc')).toBeNull();
  });
});
