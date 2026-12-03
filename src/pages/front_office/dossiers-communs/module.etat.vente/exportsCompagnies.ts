// Exports Excel « état de vente » envoyés aux compagnies : un modèle (mise en page) par compagnie.
// Ajouter une compagnie = ajouter une entrée. Les montants (prix d'ACHAT uniquement) viennent de
// utils/etatVenteCompagnie.ts (route GET /etat-vente/etat-vente), commun à tous les modèles.
import type { LigneAchat } from '../../../../utils/etatVenteCompagnie';
import { exportAirAustralExcel } from '../../../../utils/exportAirAustralExcel';
import { exportCompagnieAerienneExcel } from '../../../../utils/exportCompagnieAerienneExcel';
import { exportBalanceCompagnieExcel } from '../../../../utils/exportBalanceCompagnieExcel';
import { exportAgentIataExcel } from '../../../../utils/exportAgentIataExcel';
import { exportEmiratesExcel } from '../../../../utils/exportEmiratesExcel';
import { exportEthiopianExcel } from '../../../../utils/exportEthiopianExcel';
import { exportAirMauritiusExcel } from '../../../../utils/exportAirMauritiusExcel';
import { exportTurkishExcel } from '../../../../utils/exportTurkishExcel';
import { exportEtatVenteGeneriqueExcel } from '../../../../utils/exportEtatVenteGeneriqueExcel';
import { adresseUneLigne, agence } from '../../../../app/parametresAgence';
import type { ModeleExportEtatVente } from '../../../../app/back_office/fournisseursSlice';

// ─── Agence (en-têtes des modèles) ───────────────────────────
// Lue au moment de l'export : Paramètres de l'application (en base, communs à tous les postes).
const AGENCE = {
  get nom() { return agence().nomCommercial; },
  get iata() { return agence().numeroIata ?? ''; },
  get codeMd() { return agence().codeAgence ?? ''; },
  get adresse() { return adresseUneLigne(agence(), false).toUpperCase(); },
  get adresseLongue() { return adresseUneLigne(); },
  get tel() { return agence().telephones[0] ?? ''; },
  get mail() { return agence().email ?? ''; },
};
const DEVISE = 'MGA';

// ─── Période ─────────────────────────────────────────────────
const MOIS = ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'];

/** Période recherchée : un mois entier ou une quinzaine (1 → du 1 au 15, 2 → du 16 à la fin du mois). */
export interface Periode {
  annee: number;
  mois: number; // 1..12
  jourDebut: number;
  jourFin: number;
}

export function periodeDe(annee: number, mois: number, quinzaine?: 1 | 2): Periode {
  const dernierJour = new Date(annee, mois, 0).getDate(); // gère février et les années bissextiles
  return {
    annee,
    mois,
    jourDebut: quinzaine === 2 ? 16 : 1,
    jourFin: quinzaine === 1 ? 15 : dernierJour,
  };
}

const p2 = (n: number) => String(n).padStart(2, '0');
const nomMois = (p: Periode) => MOIS[p.mois - 1];

/** Bornes pour l'API (`dateDebut` / `dateFin`, AAAA-MM-JJ, fin comprise). */
export const bornesApi = (p: Periode) => ({
  dateDebut: `${p.annee}-${p2(p.mois)}-${p2(p.jourDebut)}`,
  dateFin: `${p.annee}-${p2(p.mois)}-${p2(p.jourFin)}`,
});

// ─── Modèles ─────────────────────────────────────────────────
export interface ExportCompagnie {
  label: string;
  /** Valeur de `modeleExportEtatVente` du fournisseur (back office › Fournisseurs) */
  cle: ModeleExportEtatVente;
  /** Reconnaît le fournisseur à partir de son libellé (seulement si le serveur ne renvoie pas le modèle). */
  test: (libelle: string) => boolean;
  /** Période telle qu'elle s'écrit sur le modèle de la compagnie. */
  periode: (p: Periode) => string;
  exporter: (lignes: LigneAchat[], periodeLabel: string) => Promise<void>;
  /** Modèle de base (compagnie sans modèle dédié) */
  generique?: boolean;
}

export const EXPORTS_COMPAGNIES: ExportCompagnie[] = [
  {
    label: 'Air Austral',
    cle: 'AIR_AUSTRAL',
    test: (l) => /air\s*austral/i.test(l),
    periode: (p) => `${p2(p.jourDebut)} ${nomMois(p)} - ${p2(p.jourFin)} ${nomMois(p)} ${p.annee}`,
    exporter: (lignes, periodeLabel) => exportAirAustralExcel({
      lignes, periodeLabel, salesStation: AGENCE.nom, iataCode: AGENCE.iata, currency: DEVISE, fournisseurNom: 'Air Austral',
    }),
  },
  {
    label: 'Kenya Airways',
    cle: 'KENYA_AIRWAYS',
    test: (l) => /kenya\s*airways|^\s*kq\s*$/i.test(l),
    periode: (p) => `${p.jourDebut}-${p.jourFin} ${nomMois(p)} ${p.annee}`,
    exporter: (lignes, periodeLabel) => exportCompagnieAerienneExcel({
      lignes, periodeLabel, fournisseurNom: 'Kenya Airways', agenceDenomination: 'ARIO MADAGASCAR',
      codeAirlineNumeric: '706', codeAirlineAlpha: 'KQ', commissionLabel: 'MK',
    }),
  },
  {
    label: 'Air Madagascar',
    cle: 'AIR_MADAGASCAR',
    test: (l) => /air\s*mad/i.test(l),
    periode: (p) => `DU ${p2(p.jourDebut)} AU ${p2(p.jourFin)} ${nomMois(p)} ${p.annee}`,
    exporter: (lignes, periodeLabel) => exportBalanceCompagnieExcel({
      lignes, periodeLabel, fournisseurNom: 'Air Madagascar',
      agence: {
        nom: AGENCE.nom, codeMdEtIata: `${AGENCE.codeMd} - IATA ${AGENCE.iata}`,
        adresse: AGENCE.adresse, tel: AGENCE.tel, mail: AGENCE.mail,
      },
    }),
  },
  {
    label: 'Air France',
    cle: 'AIR_FRANCE',
    test: (l) => /air\s*france/i.test(l),
    periode: (p) => `${p2(p.jourDebut)} ${nomMois(p)} ${p.annee} AU ${p2(p.jourFin)} ${nomMois(p)} ${p.annee}`,
    exporter: (lignes, periodeLabel) => exportAgentIataExcel({
      lignes, periodeLabel, fournisseurNom: 'Air France', codeCourt: 'AF', currency: DEVISE,
      agence: { nom: AGENCE.nom, adresse: AGENCE.adresseLongue, codeAgent: AGENCE.iata },
    }),
  },
  {
    label: 'Emirates',
    cle: 'EMIRATES',
    test: (l) => /emirates/i.test(l),
    periode: (p) => `${p2(p.jourDebut)}.${p2(p.mois)}.${p.annee} AU ${p2(p.jourFin)}.${p2(p.mois)}.${p.annee}`,
    exporter: (lignes, periodeLabel) => exportEmiratesExcel({
      lignes, periodeLabel, fournisseurNom: 'Emirates', agenceNom: AGENCE.nom, currency: DEVISE,
    }),
  },
  {
    label: 'Ethiopian Airlines',
    cle: 'ETHIOPIAN',
    test: (l) => /ethiopian/i.test(l),
    periode: (p) => `DU ${p2(p.jourDebut)} AU ${p2(p.jourFin)} ${nomMois(p)} ${p.annee}`,
    exporter: (lignes, periodeLabel) => exportEthiopianExcel({
      lignes, periodeLabel, fournisseurNom: 'Ethiopian', agencyName: AGENCE.nom, currency: DEVISE,
    }),
  },
  {
    label: 'Air Mauritius',
    cle: 'AIR_MAURITIUS',
    test: (l) => /air\s*mauritius/i.test(l),
    periode: (p) => `${p2(p.jourDebut)} AU ${p2(p.jourFin)} ${nomMois(p)} ${p.annee}`,
    exporter: (lignes, periodeLabel) => exportAirMauritiusExcel({
      lignes, fournisseurNom: 'Air Mauritius', gsaOffice: AGENCE.nom,
      periodeLabelVente: periodeLabel, periodeLabelRefund: periodeLabel, currency: DEVISE,
    }),
  },
  {
    label: 'Turkish Airlines',
    cle: 'TURKISH',
    test: (l) => /turkish/i.test(l),
    periode: (p) => `${p2(p.jourDebut)}/${p2(p.mois)}/${p.annee} AU ${p2(p.jourFin)}/${p2(p.mois)}/${p.annee}`,
    exporter: (lignes, periodeLabel) => exportTurkishExcel({
      lignes, periodeLabel, fournisseurNom: 'Turkish Airlines', agenceNom: AGENCE.nom,
      agenceContact: `${AGENCE.mail} ${AGENCE.tel} ${AGENCE.adresseLongue}`,
      iataCode: AGENCE.iata,
    }),
  },
];

/** Modèle dédié à la compagnie, s'il existe. */
export const exportPourFournisseur = (libelle?: string) =>
  libelle ? EXPORTS_COMPAGNIES.find((c) => c.test(libelle)) : undefined;

/** Modèle de base « ÉTAT DE VENTE » pour une compagnie sans modèle dédié. */
export const exportGenerique = (libelle: string): ExportCompagnie => ({
  label: libelle,
  cle: 'GENERIQUE',
  generique: true,
  test: () => true,
  periode: (p) => `DU ${p2(p.jourDebut)} AU ${p2(p.jourFin)} ${nomMois(p)} ${p.annee}`,
  exporter: (lignes, periodeLabel) => exportEtatVenteGeneriqueExcel({
    lignes, periodeLabel, fournisseurNom: libelle, currency: DEVISE,
    agence: { nom: AGENCE.nom, iata: AGENCE.iata, adresse: AGENCE.adresseLongue, tel: AGENCE.tel, mail: AGENCE.mail },
  }),
});

/** Fournisseur tel que renvoyé par GET /fournisseurs */
type FournisseurExport = { libelle: string; modeleExportEtatVente?: ModeleExportEtatVente | null };

/** Modèle à utiliser pour un fournisseur : celui choisi au back office (`modeleExportEtatVente`),
 *  sinon le modèle de base. Si le serveur ne renvoie pas encore ce champ, on reconnaît la compagnie par son nom. */
export function modeleExportFournisseur(f?: FournisseurExport | string): ExportCompagnie | undefined {
  if (!f) return undefined;
  const four = typeof f === 'string' ? { libelle: f } : f;
  if (!four.libelle) return undefined;
  if (four.modeleExportEtatVente !== undefined) {
    const cle = four.modeleExportEtatVente;
    return (cle && cle !== 'GENERIQUE' ? EXPORTS_COMPAGNIES.find((c) => c.cle === cle) : undefined) ?? exportGenerique(four.libelle);
  }
  return exportPourFournisseur(four.libelle) ?? exportGenerique(four.libelle);
}
