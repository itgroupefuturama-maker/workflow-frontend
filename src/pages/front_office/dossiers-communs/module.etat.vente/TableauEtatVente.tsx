// Tableau de l'état de vente (lignes du Contrôle : VENTE + ACHAT jumeau), partagé par la page
// « État de vente » et l'onglet « État des ventes » des modules (AccueilView).
// Regroupement par jour d'émission puis par prestation, sous-totaux, total général et bandeau de totaux.
import React, { useMemo } from 'react';
import type { EtatVenteLigne } from '../../../../app/front_office/parametre_dashboard/dashboardSlice';
import {
  beneficiairesEtatVente, dateEtatVente, numerosBilletEtatVente, totauxEtatVente, type TotauxEtatVente,
} from '../../../../utils/etatVenteAffichage';
import { FiFileText } from 'react-icons/fi';

const formatAriary = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' Ar';

const formatNombre = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

const formatJour = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

const STATUTS: Record<string, { label: string; color: string }> = {
  INITIALE: { label: 'Initiale', color: 'gray' },
  MODIFIER: { label: 'Modifiée', color: 'amber' },
  ANNULER: { label: 'Annulée', color: 'red' },
};

const Badge = ({ label, color, title }: { label: string; color: string; title?: string }) => {
  const styles: Record<string, string> = {
    indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200',
    gray: 'bg-slate-100 text-slate-600 ring-slate-200',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    red: 'bg-red-50 text-red-700 ring-red-200',
  };
  return (
    <span title={title} className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${styles[color] ?? styles.gray}`}>
      {label}
    </span>
  );
};

const Td = ({ children, right = false, mono = false, muted = false, first = false, strong = false }: {
  children: React.ReactNode; right?: boolean; mono?: boolean; muted?: boolean; first?: boolean; strong?: boolean;
}) => (
  <td className={[
    'px-3 py-2.5 text-tableau whitespace-nowrap align-middle',
    right ? 'text-right tabular-nums' : '',
    mono ? 'font-mono text-xs' : '',
    strong ? 'font-semibold text-slate-900' : muted ? 'text-slate-500' : 'text-slate-700',
    first ? 'border-l border-slate-100' : '',
  ].join(' ')}>
    {children}
  </td>
);

// ── Groupes de colonnes ──
const GROUPES = [
  { id: 'ligne', label: 'Ligne', couleur: '#64748b', colonnes: ['Fournisseur', 'Statut', 'N° dossier', 'Client facturé'] },
  { id: 'passagers', label: 'Passagers', couleur: '#0f766e', colonnes: ['Bénéficiaire', 'N° billet'] },
  { id: 'montants', label: 'Montants (émission)', couleur: '#4f46e5', colonnes: ['Prix achat', 'Commission', 'Prix client HT'] },
  { id: 'taxe', label: 'Taxe', couleur: '#9333ea', colonnes: ['Taux', 'Taxe (devise)', 'Taxe (Ar)'] },
  { id: 'total', label: 'Total', couleur: '#d97706', colonnes: ['Prix client TTC'] },
];
const NB_COLONNES = GROUPES.reduce((n, g) => n + g.colonnes.length, 0);
const NB_COLONNES_TEXTE = 6; // Ligne + Passagers : le libellé des totaux s'étend sur ces colonnes
const EST_MONTANT = new Set(['Prix achat', 'Commission', 'Prix client HT', 'Taux', 'Taxe (devise)', 'Taxe (Ar)', 'Prix client TTC']);

// Cellules de montants d'une ligne de totaux (prestation, jour, général)
const CellulesTotaux = ({ t, cls }: { t: TotauxEtatVente; cls: string }) => (
  <>
    <td className={`${cls} border-l border-slate-200`}>{formatAriary(t.prixAchat)}</td>
    <td className={cls}>{formatAriary(t.commission)}</td>
    <td className={cls}>{formatAriary(t.prixClientHorsTaxe)}</td>
    <td className={`${cls} border-l border-slate-200`}>—</td>
    <td className={cls}>{formatNombre(t.taxeDevise)}</td>
    <td className={cls}>{formatAriary(t.taxe)}</td>
    <td className={`${cls} border-l border-slate-200`}>{formatAriary(t.prixClient)}</td>
  </>
);

const Indicateur = ({ label, valeur, accent = false }: { label: string; valeur: string; accent?: boolean }) => (
  <span className={`inline-flex items-baseline gap-1.5 whitespace-nowrap ${accent ? 'rounded-md bg-slate-900 px-2 py-0.5 text-white' : ''}`}>
    <span className={`text-2xs font-medium uppercase tracking-wide ${accent ? 'text-white/60' : 'text-slate-400'}`}>{label}</span>
    <span className={`text-xs font-semibold tabular-nums ${accent ? 'text-white' : 'text-slate-900'}`}>{valeur}</span>
  </span>
);

export default function TableauEtatVente({ lignes }: { lignes: EtatVenteLigne[] }) {
  // ── Groupement : jour (date d'émission) → prestation ──
  const jours = useMemo(() => {
    const parJour = new Map<string, { iso: string; lignes: EtatVenteLigne[] }>();
    for (const l of lignes) {
      const iso = dateEtatVente(l);
      const cle = new Date(iso).toLocaleDateString('fr-FR');
      if (!parJour.has(cle)) parJour.set(cle, { iso, lignes: [] });
      parJour.get(cle)!.lignes.push(l);
    }
    return [...parJour.entries()].map(([cle, j]) => {
      const parPrestation = new Map<string, EtatVenteLigne[]>();
      for (const l of j.lignes) {
        const p = l.prestation || '—';
        if (!parPrestation.has(p)) parPrestation.set(p, []);
        parPrestation.get(p)!.push(l);
      }
      return { cle, iso: j.iso, lignes: j.lignes, prestations: [...parPrestation.entries()] };
    });
  }, [lignes]);

  const totalGeneral = totauxEtatVente(lignes);

  // ── Rendu d'une ligne ──
  const ligneTableau = (l: EtatVenteLigne) => {
    const statut = STATUTS[l.statutTransaction] ?? { label: l.statutTransaction, color: 'gray' };
    return (
      <tr key={l.id} className="transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
        <Td>{l.fournisseur?.libelle || <span className="text-slate-300">—</span>}</Td>
        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5">
            <Badge label={statut.label} color={statut.color} />
            {l.fraisSeulement && <Badge label="Frais de modification" color="amber" title="Seuls les frais sont comptés : le billet l'est déjà par sa ligne initiale" />}
            {l.valeurs === 'BC' && <Badge label="Valeurs BC" color="gray" title="Montants du bon de commande : facture pas encore confirmée" />}
          </span>
        </td>
        <Td mono>
          {l.numDosPrestation}
          {l.origineLigne && <span className="ml-1 text-slate-400">· {l.origineLigne}</span>}
        </Td>
        <Td muted>{l.clientFacture?.libelle || '—'}</Td>
        <Td first>{beneficiairesEtatVente(l) || <span className="text-slate-300">—</span>}</Td>
        <Td mono muted>{numerosBilletEtatVente(l) || '—'}</Td>
        <Td right first strong>{formatAriary(l.prixAchat?.ariary)}</Td>
        <Td right>
          {formatAriary(l.commission?.ariary)}
          <span className="ml-1 text-2xs text-slate-400">{l.commissionAppliquer} %</span>
        </Td>
        <Td right>{formatAriary(l.prixClientHorsTaxe?.ariary)}</Td>
        <Td right first muted>{formatNombre(l.tauxTaxe)} %</Td>
        <Td right>{l.taxe ? `${formatNombre(l.taxe.devise)} ${l.devise ?? ''}`.trim() : '—'}</Td>
        <Td right>{formatAriary(l.taxe?.ariary)}</Td>
        <Td right first strong>{formatAriary(l.prixClient?.ariary)}</Td>
      </tr>
    );
  };

  return (
    <>
      {/* Totaux : une ligne fine au-dessus du tableau */}
      {lignes.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 rounded-md border border-slate-200 bg-white px-3 py-1.5">
          <Indicateur label="Prix achat" valeur={formatAriary(totalGeneral.prixAchat)} />
          <Indicateur label="Commission" valeur={formatAriary(totalGeneral.commission)} />
          <Indicateur label="Prix client HT" valeur={formatAriary(totalGeneral.prixClientHorsTaxe)} />
          <Indicateur label="Taxe" valeur={formatAriary(totalGeneral.taxe)} />
          <span className="ml-auto"><Indicateur label="Prix client TTC" valeur={formatAriary(totalGeneral.prixClient)} accent /></span>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead className="sticky top-0 z-20">
              <tr>
                {GROUPES.map((g, i) => (
                  <th key={g.id} colSpan={g.colonnes.length}
                    className={`border-b border-slate-200 bg-white px-3 pb-1.5 pt-2.5 text-left text-2xs font-semibold uppercase tracking-wide ${i > 0 ? 'border-l border-l-slate-100' : ''}`}
                    style={{ color: g.couleur }}>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: g.couleur }} />
                      {g.label}
                    </span>
                  </th>
                ))}
              </tr>
              <tr>
                {GROUPES.map((g, gi) => g.colonnes.map((col, ci) => (
                  <th key={col}
                    className={`whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-2xs font-semibold text-slate-500 ${EST_MONTANT.has(col) ? 'text-right' : 'text-left'} ${gi > 0 && ci === 0 ? 'border-l border-l-slate-200' : ''}`}>
                    {col}
                  </th>
                )))}
              </tr>
            </thead>

            <tbody>
              {lignes.length === 0 ? (
                <tr>
                  <td colSpan={NB_COLONNES} className="py-16 text-center text-slate-400">
                    <FiFileText size={28} className="mx-auto mb-3 opacity-40" />
                    <p className="text-tableau">Aucun billet émis pour ces filtres</p>
                  </td>
                </tr>
              ) : jours.map((jour) => (
                <React.Fragment key={jour.cle}>
                  {/* Jour */}
                  <tr>
                    <td colSpan={NB_COLONNES} className="border-b border-slate-200 bg-slate-100/70 px-3 py-2 text-xs font-semibold capitalize text-slate-700">
                      {formatJour(jour.iso)}
                      <span className="ml-2 font-normal normal-case text-slate-400">{jour.lignes.length} ligne{jour.lignes.length > 1 ? 's' : ''}</span>
                    </td>
                  </tr>

                  {jour.prestations.map(([prestation, items]) => (
                    <React.Fragment key={prestation}>
                      <tr>
                        <td colSpan={NB_COLONNES} className="border-b border-slate-100 px-3 pb-1 pt-2.5 text-2xs font-semibold uppercase tracking-wide text-slate-400">
                          {prestation}
                        </td>
                      </tr>
                      {items.map(ligneTableau)}
                      {jour.prestations.length > 1 && (
                        <tr className="[&>td]:border-b [&>td]:border-slate-100">
                          <td colSpan={NB_COLONNES_TEXTE} className="px-3 py-2 text-right text-xs text-slate-500">Sous-total {prestation}</td>
                          <CellulesTotaux t={totauxEtatVente(items)} cls="px-3 py-2 text-right text-xs font-medium tabular-nums whitespace-nowrap text-slate-700" />
                        </tr>
                      )}
                    </React.Fragment>
                  ))}

                  <tr className="bg-slate-50 [&>td]:border-b [&>td]:border-slate-200">
                    <td colSpan={NB_COLONNES_TEXTE} className="px-3 py-2.5 text-right text-xs font-semibold text-slate-700">Total du jour</td>
                    <CellulesTotaux t={totauxEtatVente(jour.lignes)} cls="px-3 py-2.5 text-right text-xs font-semibold tabular-nums whitespace-nowrap text-slate-900" />
                  </tr>
                </React.Fragment>
              ))}
            </tbody>

            {lignes.length > 0 && (
              <tfoot className="sticky bottom-0 z-10">
                <tr className="bg-slate-900">
                  <td colSpan={NB_COLONNES_TEXTE} className="px-3 py-3 text-right text-xs font-semibold text-white">
                    Total général · {lignes.length} ligne{lignes.length > 1 ? 's' : ''}
                  </td>
                  <CellulesTotaux t={totalGeneral} cls="px-3 py-3 text-right text-xs font-semibold tabular-nums whitespace-nowrap text-white !border-l-slate-700" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </>
  );
}
