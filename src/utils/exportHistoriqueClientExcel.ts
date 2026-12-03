// Export Excel de l'historique d'un client (lot 3 §4 : pas de route d'export, on lit page par page,
// 100 lignes max par appel). ExcelJS est chargé à la demande pour ne pas alourdir la page.
import { saveAs } from 'file-saver';
import { formatStatut } from './statut';
import {
  fetchHistorique, typeHistorique, PAIEMENT, MODULES_HISTORIQUE,
  type HistoriqueFiltres, type HistoriqueLigne,
} from '../components/clientPanel/historique/historique';
import type { ClientType } from '../components/clientPanel/notes/clientNotes';

const LIMIT = 100;

export async function exportHistoriqueClientExcel(
  clientType: ClientType,
  clientId: string,
  filtres: HistoriqueFiltres,
  onProgress?: (lues: number, total: number) => void,
) {
  // 1. Toutes les lignes, page par page.
  const premiere = await fetchHistorique(clientType, clientId, { ...filtres, page: 1, limit: LIMIT });
  const lignes: HistoriqueLigne[] = [...premiere.data];
  onProgress?.(lignes.length, premiere.meta.total);
  for (let page = 2; page <= premiere.meta.totalPages; page++) {
    const suite = await fetchHistorique(clientType, clientId, { ...filtres, page, limit: LIMIT });
    lignes.push(...suite.data);
    onProgress?.(lignes.length, premiere.meta.total);
  }

  // 2. Classeur.
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Historique');
  const { client, totaux } = premiere;

  ws.addRow([`Historique — ${client.libelle} (${client.code})`]).font = { bold: true, size: 14 };
  ws.addRow([
    `Dossiers : ${totaux.nombreDossiers}`,
    `Ventes : ${totaux.nombreVentes}`,
    totaux.chiffreAffaires !== null ? `CA : ${totaux.chiffreAffaires} Ar` : 'CA : —',
    totaux.commission !== null ? `Commission : ${totaux.commission} Ar` : 'Commission : —',
  ]);
  const filtresTexte = [
    filtres.module && `Module : ${MODULES_HISTORIQUE.find((m) => m.value === filtres.module)?.label}`,
    filtres.type && `Type : ${typeHistorique(filtres.type).label}`,
    filtres.dateDebut && `Du ${filtres.dateDebut}`,
    filtres.dateFin && `Au ${filtres.dateFin}`,
  ].filter(Boolean).join(' · ');
  ws.addRow([filtresTexte || 'Aucun filtre']).font = { italic: true, color: { argb: 'FF64748B' } };
  ws.addRow([]);

  const entete = ws.addRow([
    'Date', 'Type', 'Module', 'Dossier n°', 'Référence', 'Libellé', 'Montant (Ar)', 'Commission (Ar)',
    'Statut', 'Facture', 'Paiement',
  ]);
  entete.font = { bold: true };
  entete.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  });

  for (const l of lignes) {
    ws.addRow([
      new Date(l.date),
      typeHistorique(l.type).label,
      l.module ?? (l.modules ?? []).join(', '),
      l.lien.numeroDossier ?? '',
      l.reference ?? '',
      l.libelle ?? '',
      l.montant ?? null,
      l.commission ?? null,
      l.statut ? formatStatut(l.statut) : '',
      l.referenceFacture ?? '',
      l.statutPaiement ? PAIEMENT[l.statutPaiement]?.label ?? l.statutPaiement : '',
    ]);
  }

  ws.getColumn(1).numFmt = 'dd/mm/yyyy hh:mm';
  ws.getColumn(7).numFmt = '#,##0';
  ws.getColumn(8).numFmt = '#,##0';
  [18, 14, 14, 11, 20, 40, 15, 15, 16, 16, 11].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const buffer = await wb.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  saveAs(new Blob([buffer]), `historique_${client.code}_${date}.xlsx`);
  return lignes.length;
}
