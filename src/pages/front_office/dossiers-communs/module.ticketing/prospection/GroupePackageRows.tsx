// Lignes d'affichage d'un package dans le tableau de prospection (FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md §4)
// En-tête de groupe + articles SERVICE / TOTAL : une seule cellule large, le contenu reste visible
// même quand le tableau défile horizontalement (sticky left).
import { PackageOpen } from 'lucide-react';
import { commissionPackage, fmtPctCommission, type LigneArticle, type PackageGroupeResume } from '../../../../../app/front_office/packageTypes';
import { TITRE_COMMISSION_INCLUSE } from './CommissionPackage';
import type { ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import { fmtAriary, fmtDevise, fmtNombre } from '../../../../../utils/format';
import { venteGroupeAriary } from './calculPackage';

interface EnTeteProps {
  groupe: PackageGroupeResume;
  lignes: ProspectionLigne[];
  articles: LigneArticle[];
  selectionMode: boolean;
  selectionne: boolean;
  onToggleSelection: () => void;
  onRetirer: () => void;
}

export function EnTeteGroupePackage({ groupe, lignes, articles, selectionMode, selectionne, onToggleSelection, onRetirer }: EnTeteProps) {
  const retire = groupe.statut === 'ANNULE';
  // ANNULE = retiré en prospection (lignes SUPPRIMER) ou annulé après vente (lot 5, depuis le billet)
  const libelleAnnule = lignes.length > 0 && lignes.every((l) => l.status === 'SUPPRIMER') ? 'Retiré' : 'Annulé';
  return (
    <tr className={retire ? 'bg-slate-50' : 'bg-indigo-50/70'}>
      <td colSpan={99} className="px-4 py-2 border-t-2 border-indigo-200">
        <div className="sticky left-4 inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          {selectionMode && (
            <input type="checkbox" checked={selectionne} disabled={retire} onChange={onToggleSelection}
              aria-label={`Sélectionner tout le package ${groupe.libelle}`}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 disabled:opacity-40" />
          )}
          <PackageOpen size={15} className={retire ? 'text-slate-400' : 'text-indigo-600'} aria-hidden="true" />
          <span className={`text-sm font-semibold ${retire ? 'text-slate-500 line-through' : 'text-indigo-900'}`}>{groupe.libelle}</span>
          <span className="font-mono text-2xs text-slate-500">{groupe.code}</span>
          {retire && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-2xs font-medium text-slate-600">{libelleAnnule}</span>}
          {groupe.avecTotal && !retire && (
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-2xs font-medium text-violet-700">Prix total</span>
          )}
          <span className="text-xs text-slate-600" title="Taux figé : jamais recalculé (résa, émission)">
            Taux figé : 1 {groupe.devise} = {fmtNombre(groupe.tauxEchange)} Ar
          </span>
          <span className="text-xs text-slate-500">
            {lignes.length} billet{lignes.length > 1 ? 's' : ''} · {articles.length} article{articles.length > 1 ? 's' : ''}
          </span>
          {!retire && (
            <span className="text-xs font-semibold text-slate-800">Vente : {fmtAriary(venteGroupeAriary(lignes, articles))} Ar</span>
          )}
          {!retire && (() => {
            const c = commissionPackage(articles, lignes.filter((l) => l.status !== 'SUPPRIMER'));
            return c && (
              <span className="text-xs font-semibold text-emerald-700" title="Commission du package (celle envoyée à Odoo)">
                Commission : {fmtAriary(c.ariary)} Ar <span className="font-normal text-emerald-700/70">· {fmtDevise(c.devise)} {groupe.devise}</span>
              </span>
            );
          })()}
          {!retire && !selectionMode && (
            <button type="button" onClick={onRetirer}
              title="Retirer ce package (erreur de saisie) : possible tant qu'il n'est ni en devis en cours ni vendu"
              className="rounded-md border border-red-200 bg-white px-2 py-0.5 text-2xs font-medium text-red-700 hover:bg-red-50">
              Retirer le package
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

const LIBELLE: Record<LigneArticle['type'], string> = { SERVICE: 'Service', TOTAL: 'Prix total' };

export function LigneArticleRow({ article: a, avecTotal, annule, selectionMode }: {
  article: LigneArticle;
  avecTotal: boolean;
  annule: boolean;
  selectionMode: boolean;
}) {
  // Avec un TOTAL, les services sont « Inclus » : leurs prix restent visibles pour information
  const inclus = avecTotal && a.type !== 'TOTAL';
  const unitaire = (v: number | null) => (v === null || v === undefined ? '—' : `${fmtDevise(v)} ${a.devise}`);
  return (
    <tr className={`${annule || a.statut === 'ANNULE' ? 'opacity-60' : ''} bg-white`}>
      {selectionMode && <td />}
      <td colSpan={99} className="px-4 py-1.5">
        <div className="sticky left-4 inline-flex flex-wrap items-center gap-x-4 gap-y-1 pl-6 text-xs text-slate-600">
          <span className={`rounded px-1.5 py-0.5 text-2xs font-semibold ring-1 ${a.type === 'TOTAL' ? 'bg-violet-50 text-violet-700 ring-violet-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}`}>
            {LIBELLE[a.type]}
          </span>
          <span className="text-sm font-medium text-slate-800">{a.libelle}</span>
          <span>× {a.quantite}</span>
          <span>Achat unit. : {unitaire(a.prixAchat)}</span>
          {fmtPctCommission(a.commissionPct) && <span>Commission : <span className="font-medium text-violet-700">{fmtPctCommission(a.commissionPct)}</span></span>}
          <span>Vente unit. : {unitaire(a.prixVente)}</span>
          <span className="font-semibold text-slate-800">
            Vente : {inclus ? <span className="italic font-normal text-slate-400">Inclus</span> : `${fmtAriary(a.montantVenteAriary)} Ar`}
          </span>
          {inclus && a.commissionDetaillee ? (
            <span className="cursor-help text-emerald-700/80" title={TITRE_COMMISSION_INCLUSE}>
              Commission : {fmtAriary(a.commissionDetaillee.ariary)} Ar · {fmtDevise(a.commissionDetaillee.devise)} {a.devise} <span className="italic text-slate-400">(incluse)</span>
            </span>
          ) : (() => {
            const ar = a.commissionDetaillee?.ariary ?? a.montantCommissionAriary;
            const dev = a.commissionDetaillee?.devise ?? a.montantCommissionDevise;
            return (
              <span className={`font-semibold ${ar < 0 ? 'text-red-600' : 'text-emerald-700'}`}
                title={a.type === 'TOTAL' ? 'Commission de tout le package (lignes billet + services)' : undefined}>
                {a.type === 'TOTAL' ? 'Commission du package' : 'Commission'} : {fmtAriary(ar)} Ar · {fmtDevise(dev)} {a.devise}
              </span>
            );
          })()}
          {a.statut === 'ANNULE' && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-2xs font-medium text-slate-600">Annulé</span>}
        </div>
      </td>
    </tr>
  );
}
