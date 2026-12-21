// Export Excel de la synthèse « Performance des agents » (ce qui est affiché). ExcelJS chargé à la demande.
import { saveAs } from 'file-saver';
import {
  nomAgent, tauxConversion, type IndicateursAgent, type PerformanceAgentsResultat,
} from '../../../app/front_office/parametre_dashboard/performanceAgents';

const ENTETES = [
  'Agent', 'Dossiers traités', 'Dossiers finalisés', 'Dossiers annulés', 'Lignes proposées', 'Lignes émises',
  'Conversion (%)', 'Dont émission directe', 'Lignes annulées', 'Refusées Odoo', 'Reprogrammations', 'Frais d’annulation', 'CA TTC (Ar)', 'Prix d’achat (Ar)', 'Commission (Ar)',
  'Commission appliquée (%)', 'Commission proposée (%)', 'Commission réelle (%)', 'Écart (points)', 'Commission cédée (Ar)',
  'Lignes sous la proposée', 'Lignes signalées', 'Lignes sans proposée', 'Délai moyen (jours)',
];

const valeurs = (i: IndicateursAgent) => [
  i.dossiersTraites, i.dossiersFinalises, i.dossiersAnnules, i.lignesProposees, i.lignesEmises, tauxConversion(i), i.lignesEmissionDirecte,
  i.lignesAnnulees, i.lignesRefuseesOdoo, i.lignesReprogrammees, i.lignesFraisAnnulation, i.chiffreAffaire, i.prixAchat, i.commission, i.commissionMoyenneAppliquee,
  i.commissionMoyenneProposee, i.commissionMoyenneReelle, i.ecartPoints, i.ecartAriary, i.lignesSousProposee, i.lignesSignalees,
  i.lignesSansProposee, i.delaiMoyenJours,
];

export async function exportPerformanceAgentsExcel(r: PerformanceAgentsResultat) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Performance agents');
  const du = new Date(r.periode.du).toLocaleDateString('fr-FR');
  const au = new Date(r.periode.au).toLocaleDateString('fr-FR');

  ws.addRow([`Performance des agents — Ticketing — du ${du} au ${au}`]).font = { bold: true, size: 14 };
  ws.addRow([`Lignes émises, comptées au responsable ticketing du dossier. Ligne signalée : appliquée ${r.seuilEcart} points ou plus sous la proposée.`])
    .font = { italic: true, color: { argb: 'FF64748B' } };
  ws.addRow([]);
  const entete = ws.addRow(ENTETES);
  entete.font = { bold: true };
  entete.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }; });

  r.agents.forEach((a) => {
    const row = ws.addRow([nomAgent(a.agent), ...valeurs(a)]);
    if (a.lignesSignalees > 0) row.getCell(ENTETES.indexOf('Lignes signalées') + 1).font = { bold: true, color: { argb: 'FFB91C1C' } };
  });
  ws.addRow(['Total', ...valeurs(r.totaux)]).font = { bold: true };

  ws.columns.forEach((col, i) => {
    col.width = i === 0 ? 28 : 16;
    if (i > 0) col.numFmt = '#,##0.##';
  });
  ws.views = [{ state: 'frozen', ySplit: 4, xSplit: 1 }];

  const buffer = await wb.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `performance-agents_${r.periode.du}_${r.periode.au}.xlsx`);
}
