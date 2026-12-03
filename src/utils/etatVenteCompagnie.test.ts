// Garde-fou : les états de vente envoyés aux compagnies ne contiennent que le PRIX D'ACHAT (+ taxe).
// On simule la réponse de GET /etat-vente/etat-vente avec des montants « témoins » pour le prix client
// et la marge agence, on génère chaque modèle, puis on vérifie qu'aucune cellule ne les contient.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ExcelJS from 'exceljs';
import { chargerLignesAchat, type EtatVenteApiLigne } from './etatVenteCompagnie';
import { EXPORTS_COMPAGNIES, bornesApi, exportGenerique, modeleExportFournisseur, periodeDe } from '../pages/front_office/dossiers-communs/module.etat.vente/exportsCompagnies';

const fichiers: Blob[] = [];
vi.mock('file-saver', () => ({ saveAs: (blob: Blob) => { fichiers.push(blob); } }));

const ACHAT = 7_384_000;
const TAXE = 738_400;
const MARGE = 1_624_481;        // commissions (marge agence) : ne doit jamais sortir
const PRIX_CLIENT = 9_746_881;  // tarifsTTC / montants.vente : ne doit jamais sortir

const ligneApi = (id: string, type: string): EtatVenteApiLigne => ({
  id,
  type,
  dateEmission: '2026-03-05T08:00:00.000Z',
  emissionDirecte: false,
  referenceLigne: 'A_10',
  numeroDos: 'DOSTIC_14',
  numerosBillet: type === 'VENTE' ? ['2582401234567'] : [],
  passagers: ['Rabarozaka Fanja'],
  itineraire: 'Antananarivo - Paris',
  compagnie: 'COMPAGNIE',
  devise: 'EUR',
  tauxChange: 5200,
  tarifsMachine: ACHAT,
  commissions: MARGE,
  taxe: TAXE,
  tarifsTTC: PRIX_CLIENT,
  montants: {
    achat: { devise: 1420, ariary: ACHAT },
    commission: { devise: 312.41, ariary: MARGE },
    taxe: { devise: 142, ariary: TAXE },
    vente: { devise: 1874.41, ariary: PRIX_CLIENT },
  },
});

const get = vi.fn();
vi.mock('../service/Axios', () => ({ default: { get: (...args: unknown[]) => get(...args) } }));

async function nombresDu(blob: Blob): Promise<number[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  const nombres: number[] = [];
  wb.eachSheet((sheet) => sheet.eachRow((row) => row.eachCell((cell) => {
    if (typeof cell.value === 'number') nombres.push(Math.abs(cell.value));
  })));
  return nombres;
}

describe("états de vente compagnies : prix d'achat uniquement", () => {
  beforeEach(() => {
    fichiers.length = 0;
    get.mockResolvedValue({
      data: { success: true, data: { jours: [{ date: '2026-03-05', lignes: [ligneApi('a', 'VENTE'), ligneApi('b', 'MODIFICATION')] }] } },
    });
  });

  it('charge les billets émis avec les bornes de la période', async () => {
    const p = periodeDe(2026, 3, 2);
    const lignes = await chargerLignesAchat(bornesApi(p).dateDebut, bornesApi(p).dateFin, 'f1');
    expect(get).toHaveBeenCalledWith('/etat-vente/etat-vente', { params: { dateDebut: '2026-03-16', dateFin: '2026-03-31', fournisseurId: 'f1' } });
    expect(lignes).toHaveLength(2);
    expect(lignes[0]).toMatchObject({ achatAriary: ACHAT, taxeAriary: TAXE, achatDevise: 1420 });
    expect(Object.values(lignes[0])).not.toContain(MARGE);
    expect(Object.values(lignes[0])).not.toContain(PRIX_CLIENT);
  });

  for (const modele of [...EXPORTS_COMPAGNIES, exportGenerique('MADAGASCAR AIRLINES')]) {
    it(`${modele.label} : ni prix client ni marge agence`, async () => {
      const lignes = await chargerLignesAchat('2026-03-01', '2026-03-31', 'f1');
      await modele.exporter(lignes, modele.periode(periodeDe(2026, 3)));
      expect(fichiers).toHaveLength(1);

      const nombres = await nombresDu(fichiers[0]);
      for (const interdit of [PRIX_CLIENT, MARGE, PRIX_CLIENT - TAXE, 1874.41, 312.41]) {
        expect(nombres).not.toContain(interdit);
      }
      // Le prix d'achat est présent (ligne, total par jour ou total balance).
      expect(nombres.some((n) => [ACHAT, ACHAT + TAXE, 2 * ACHAT, 2 * (ACHAT + TAXE)].includes(n))).toBe(true);
    });
  }

  it('modèle de base pour une compagnie sans modèle dédié', () => {
    expect(modeleExportFournisseur('MADAGASCAR AIRLINES')).toMatchObject({ label: 'MADAGASCAR AIRLINES', generique: true });
    expect(modeleExportFournisseur('Air Austral')?.generique).toBeFalsy();
    expect(modeleExportFournisseur(undefined)).toBeUndefined();
  });

  it('modèle choisi au back office (modeleExportEtatVente) prioritaire sur le nom', () => {
    expect(modeleExportFournisseur({ libelle: 'Compagnie X', modeleExportEtatVente: 'EMIRATES' })?.cle).toBe('EMIRATES');
    expect(modeleExportFournisseur({ libelle: 'Air Austral', modeleExportEtatVente: null })).toMatchObject({ generique: true });
    expect(modeleExportFournisseur({ libelle: 'Air Austral', modeleExportEtatVente: 'GENERIQUE' })).toMatchObject({ generique: true });
    // Champ absent (ancien serveur) : reconnaissance par le nom
    expect(modeleExportFournisseur({ libelle: 'Air Austral' })?.cle).toBe('AIR_AUSTRAL');
  });

  it('période : quinzaine et dernier jour réel du mois', () => {
    expect(periodeDe(2028, 2)).toMatchObject({ jourDebut: 1, jourFin: 29 });
    expect(periodeDe(2026, 2, 2)).toMatchObject({ jourDebut: 16, jourFin: 28 });
    expect(bornesApi(periodeDe(2026, 4, 1))).toEqual({ dateDebut: '2026-04-01', dateFin: '2026-04-15' });
  });
});
