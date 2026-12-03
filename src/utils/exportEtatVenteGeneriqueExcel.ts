import ExcelJS from 'exceljs';
import {
  commissionCompagnie, estAnnule, nomsPassagers, numerosBillet, prixAchatHT, taxeAchat,
  telechargerClasseur, trierParDate, type LigneAchat,
} from './etatVenteCompagnie';

// Modèle Excel de base « ÉTAT DE VENTE », utilisé pour toute compagnie qui n'a pas de modèle dédié
// (voir EXPORTS_COMPAGNIES dans exportsCompagnies.ts). Prix d'ACHAT uniquement (voir etatVenteCompagnie.ts) :
// jamais de prix client ni de marge agence.

export interface AgenceExport {
  nom: string;
  iata?: string;
  adresse?: string;
  tel?: string;
  mail?: string;
}

interface EtatVenteGeneriqueOptions {
  lignes: LigneAchat[];
  fournisseurNom: string; // ex. "MADAGASCAR AIRLINES"
  periodeLabel: string;   // ex. "DU 01 AU 30 NOVEMBRE 2026"
  agence: AgenceExport;
  currency?: string;      // défaut "MGA"
}

// ─── Style ───────────────────────────────────────────────────
const SOMBRE = 'FF1E293B';   // slate-800
const CLAIR = 'FFF1F5F9';    // slate-100
const ZEBRE = 'FFF8FAFC';    // slate-50
const BORD = 'FFCBD5E1';     // slate-300
const GRIS = 'FF64748B';     // slate-500
const NB = '#,##0';
const NB_DEV = '#,##0.00';

const fin: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: BORD } }, left: { style: 'thin', color: { argb: BORD } },
  bottom: { style: 'thin', color: { argb: BORD } }, right: { style: 'thin', color: { argb: BORD } },
};
const fond = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

const COLONNES: { titre: string; largeur: number; montant?: 'ar' | 'devise' }[] = [
  { titre: 'N°', largeur: 6 },
  { titre: "Date d'émission", largeur: 14 },
  { titre: 'N° dossier', largeur: 16 },
  { titre: 'Réf. ligne', largeur: 10 },
  { titre: 'Passager(s)', largeur: 30 },
  { titre: 'N° billet(s)', largeur: 22 },
  { titre: 'Itinéraire', largeur: 30 },
  { titre: 'Type', largeur: 14 },
  { titre: 'Devise', largeur: 8 },
  { titre: 'Total dû (devise)', largeur: 16, montant: 'devise' },
  { titre: 'Prix achat HT (Ar)', largeur: 18, montant: 'ar' },
  { titre: 'Taxe (Ar)', largeur: 15, montant: 'ar' },
  { titre: 'Total dû (Ar)', largeur: 18, montant: 'ar' },
];
const NB_COL = COLONNES.length;
const lettre = (c: number) => String.fromCharCode(64 + c); // 13 colonnes max : A..M

const typeLigne = (l: LigneAchat) =>
  estAnnule(l) ? 'Remboursement' : l.type === 'MODIFICATION' ? 'Modification' : 'Émission';

const dateCourte = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { timeZone: 'Indian/Antananarivo' });
};

export async function exportEtatVenteGeneriqueExcel(opts: EtatVenteGeneriqueOptions) {
  const { lignes, fournisseurNom, periodeLabel, agence, currency = 'MGA' } = opts;
  const data = trierParDate(lignes);

  const wb = new ExcelJS.Workbook();
  wb.creator = agence.nom;
  wb.created = new Date();
  const ws = wb.addWorksheet('Etat de vente', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } },
    headerFooter: { oddFooter: `&L${agence.nom}&RPage &P / &N` },
  });
  ws.columns = COLONNES.map((c) => ({ width: c.largeur }));

  // ── En-tête agence (gauche) et document (droite) ──
  const ecrire = (r: number, c: number, v: string, font: Partial<ExcelJS.Font> = {}, align: Partial<ExcelJS.Alignment> = {}) => {
    const cell = ws.getCell(r, c);
    cell.value = v;
    cell.font = { size: 10, ...font };
    cell.alignment = { vertical: 'middle', ...align };
    return cell;
  };
  ecrire(1, 1, agence.nom, { bold: true, size: 14, color: { argb: SOMBRE } });
  const infos = [
    agence.iata ? `IATA ${agence.iata}` : '',
    agence.adresse ?? '',
    [agence.tel && `Tél. ${agence.tel}`, agence.mail].filter(Boolean).join('  ·  '),
  ].filter(Boolean);
  infos.forEach((t, i) => ecrire(2 + i, 1, t, { color: { argb: GRIS } }));

  ecrire(1, NB_COL, 'ÉTAT DE VENTE', { bold: true, size: 14, color: { argb: SOMBRE } }, { horizontal: 'right' });
  ecrire(2, NB_COL, fournisseurNom.toUpperCase(), { bold: true, size: 11 }, { horizontal: 'right' });
  ecrire(3, NB_COL, `Période : ${periodeLabel.toUpperCase()}`, {}, { horizontal: 'right' });
  ecrire(4, NB_COL, `Devise de règlement : ${currency}  ·  Édité le ${new Date().toLocaleDateString('fr-FR')}`,
    { color: { argb: GRIS } }, { horizontal: 'right' });

  // ── Tableau ──
  const ligneTitre = 6;
  const entete = ws.getRow(ligneTitre);
  COLONNES.forEach((c, i) => {
    const cell = entete.getCell(i + 1);
    cell.value = c.titre;
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = fond(SOMBRE);
    cell.border = fin;
    cell.alignment = { vertical: 'middle', horizontal: c.montant ? 'right' : 'left', wrapText: true };
  });
  entete.height = 30;

  const premiere = ligneTitre + 1;
  data.forEach((l, i) => {
    const r = premiere + i;
    const signe = estAnnule(l) ? -1 : 1;
    const row = ws.getRow(r);
    row.values = [
      i + 1,
      dateCourte(l.dateEmission),
      l.numeroDos,
      l.referenceLigne,
      nomsPassagers(l),
      numerosBillet(l),
      l.itineraire,
      typeLigne(l),
      l.devise || '',
      signe * (l.achatDevise + l.taxeDevise),
      signe * prixAchatHT(l),
      signe * taxeAchat(l),
    ];
    row.getCell(13).value = { formula: `K${r}+L${r}` };
    COLONNES.forEach((c, ci) => {
      const cell = row.getCell(ci + 1);
      cell.font = { size: 10 };
      cell.border = fin;
      cell.alignment = { vertical: 'middle', horizontal: c.montant ? 'right' : ci === 0 ? 'center' : 'left', wrapText: ci === 4 || ci === 5 };
      if (c.montant) cell.numFmt = c.montant === 'ar' ? NB : NB_DEV;
      if (i % 2 === 1) cell.fill = fond(ZEBRE);
    });
    row.getCell(13).font = { size: 10, bold: true };
  });

  const derniere = premiere + data.length - 1;
  const rTotal = derniere + 1;
  const totalRow = ws.getRow(rTotal);
  ws.mergeCells(rTotal, 1, rTotal, 9);
  totalRow.getCell(1).value = `TOTAL (${data.length} ligne${data.length > 1 ? 's' : ''})`;
  for (let c = 1; c <= NB_COL; c++) {
    const cell = totalRow.getCell(c);
    cell.font = { bold: true, size: 10 };
    cell.fill = fond(CLAIR);
    cell.border = fin;
    cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'right' : 'right' };
  }
  for (const c of [11, 12, 13]) {
    const col = lettre(c);
    totalRow.getCell(c).value = data.length ? { formula: `SUM(${col}${premiere}:${col}${derniere})` } : 0;
    totalRow.getCell(c).numFmt = NB;
  }
  totalRow.height = 20;

  // ── Récapitulatif ──
  const commission = data.reduce((s, l) => s + commissionCompagnie(l).montant, 0);
  let r = rTotal + 2;
  const recap = (label: string, valeur: ExcelJS.CellValue, fort = false) => {
    ws.mergeCells(r, 10, r, 12);
    const lab = ws.getCell(r, 10);
    lab.value = label;
    lab.font = { bold: fort, size: 10 };
    lab.alignment = { horizontal: 'right', vertical: 'middle' };
    const v = ws.getCell(r, 13);
    v.value = valeur;
    v.numFmt = NB;
    v.font = { bold: true, size: fort ? 11 : 10, color: fort ? { argb: 'FFFFFFFF' } : undefined };
    v.alignment = { horizontal: 'right', vertical: 'middle' };
    v.border = fin;
    if (fort) { v.fill = fond(SOMBRE); lab.fill = fond(CLAIR); }
    r++;
  };
  recap('Total prix d’achat HT', { formula: `K${rTotal}` });
  recap('Total taxes', { formula: `L${rTotal}` });
  recap('Commission compagnie', -commission);
  recap(`TOTAL À PAYER (${currency})`, { formula: `M${rTotal}+M${r - 1}` }, true);

  // ── Signature ──
  r += 2;
  ecrire(r, 1, `Établi par ${agence.nom}`, { color: { argb: GRIS } });
  ecrire(r, 10, 'Cachet et signature', { color: { argb: GRIS } });

  ws.views = [{ state: 'frozen', ySplit: ligneTitre }];
  if (data.length) ws.autoFilter = { from: { row: ligneTitre, column: 1 }, to: { row: derniere, column: NB_COL } };
  ws.pageSetup.printTitlesRow = `${ligneTitre}:${ligneTitre}`;

  await telechargerClasseur(wb, 'Etat_Vente', fournisseurNom, periodeLabel);
}
