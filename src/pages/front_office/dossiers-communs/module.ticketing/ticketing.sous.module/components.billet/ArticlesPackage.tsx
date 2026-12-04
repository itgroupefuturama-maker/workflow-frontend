// Articles SERVICE / TOTAL des packages d'un billet (FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md §4)
// Ce ne sont pas des billets : ni réservation ni émission, seulement facturés.
import { Package as PackageIcon } from 'lucide-react';
import { commissionPackage, fmtPctCommission, type CommissionDetaillee, type LigneArticle, type PackageGroupeResume } from '../../../../../../app/front_office/packageTypes';
import { CommissionIncluse } from '../../prospection/CommissionPackage';
import { fmtDevise, fmtNombre } from '../../../../../../utils/format';

interface Props {
  packageGroupes?: PackageGroupeResume[];
  lignesArticle?: LigneArticle[];
  /** Commission détaillée des lignes billet du package (billetLigne[].prospectionLigne), pour le total sans prix total */
  lignesPackage?: { packageGroupeId?: string | null; commissionDetaillee?: CommissionDetaillee | null }[];
}

const thCls = 'border-b border-slate-200 bg-slate-50 px-3 py-2 text-2xs font-semibold text-slate-500 whitespace-nowrap';
const tdNum = 'px-3 py-2 text-right tabular-nums text-xs';

const montant = (devise: number | null | undefined, ariary: number | null | undefined, code: string) =>
  devise === null || devise === undefined ? (
    <span className="text-slate-300">—</span>
  ) : (
    <>
      <span className="text-slate-900">{fmtDevise(devise)} <small className="text-2xs text-slate-400">{code}</small></span>
      <span className="block text-2xs text-slate-400">{fmtNombre(ariary ?? 0)} Ar</span>
    </>
  );

export default function ArticlesPackage({ packageGroupes = [], lignesArticle = [], lignesPackage = [] }: Props) {
  if (packageGroupes.length === 0) return null;

  return (
    <section className="mt-4 space-y-3">
      {packageGroupes.map((g) => {
        const articles = lignesArticle
          .filter((a) => a.packageGroupeId === g.id)
          .sort((a, b) => a.ordre - b.ordre);
        const annule = g.statut === 'ANNULE';
        const commission = annule ? null : commissionPackage(articles, lignesPackage.filter((l) => l.packageGroupeId === g.id));
        return (
          <div key={g.id} className={`overflow-hidden rounded-lg border bg-white shadow-sm ${annule ? 'border-slate-200 opacity-60' : 'border-violet-200'}`}>
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-violet-50/40 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <PackageIcon size={15} className="shrink-0 text-violet-600" aria-hidden="true" />
                <h3 className="truncate text-sm font-semibold text-slate-900">Articles du package · {g.libelle}</h3>
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-2xs text-slate-500 ring-1 ring-inset ring-slate-200">{g.code}</span>
                {annule && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold text-slate-600">Annulé</span>}
              </div>
              <p className="text-2xs text-slate-500">
                Taux figé : <span className="font-semibold text-slate-700">{fmtNombre(g.tauxEchange)} Ar</span> / {g.devise}
                {g.avecTotal && <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-700">Prix total</span>}
                {commission && (
                  <span className="ml-2 font-semibold text-emerald-700" title="Commission du package (celle envoyée à Odoo)">
                    Commission : {fmtNombre(commission.ariary)} Ar · {fmtDevise(commission.devise)} {g.devise}
                  </span>
                )}
              </p>
            </header>
            {articles.length === 0 ? (
              <p className="px-4 py-3 text-xs text-slate-400">Aucun service ni prix total dans ce package.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr>
                      <th className={`${thCls} text-left`}>Type</th>
                      <th className={`${thCls} text-left`}>Article</th>
                      <th className={`${thCls} text-right`}>Qté</th>
                      <th className={`${thCls} text-right`}>Achat</th>
                      <th className={`${thCls} text-right`}>Vente</th>
                      <th className={`${thCls} text-right`}>Commission</th>
                      <th className={`${thCls} text-left`}>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {articles.map((a) => {
                      const inclus = g.avecTotal && a.type !== 'TOTAL';
                      return (
                        <tr key={a.id} className={`[&>td]:border-b [&>td]:border-slate-100 ${a.statut === 'ANNULE' ? 'text-slate-400 line-through' : ''}`}>
                          <td className="px-3 py-2">
                            <span className={`rounded-full px-2 py-0.5 text-2xs font-semibold ${a.type === 'TOTAL' ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-600'}`}>
                              {a.type === 'TOTAL' ? 'Total' : 'Service'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs font-medium text-slate-800">{a.libelle}</td>
                          <td className={tdNum}>{a.quantite}</td>
                          <td className={tdNum}>{montant(a.prixAchat === null ? null : a.montantAchatDevise, a.montantAchatAriary, a.devise)}</td>
                          <td className={tdNum}>
                            {inclus ? <span className="text-2xs font-medium text-violet-700">Inclus</span> : montant(a.prixVente === null ? null : a.montantVenteDevise, a.montantVenteAriary, a.devise)}
                          </td>
                          <td className={`${tdNum} ${a.montantCommissionDevise < 0 ? 'text-red-600' : 'text-green-700'}`}>
                            {inclus
                              ? (a.commissionDetaillee ? <CommissionIncluse c={a.commissionDetaillee} devise={a.devise} /> : <span className="text-slate-300">—</span>)
                              : montant(a.commissionDetaillee?.devise ?? a.montantCommissionDevise, a.commissionDetaillee?.ariary ?? a.montantCommissionAriary, a.devise)}
                            {a.type === 'TOTAL' && g.avecTotal && <span className="block text-2xs text-slate-400">commission du package</span>}
                            {fmtPctCommission(a.commissionPct) && <span className="block text-2xs font-medium text-violet-700">{fmtPctCommission(a.commissionPct)}</span>}
                          </td>
                          <td className="px-3 py-2 text-2xs">{a.statut === 'ANNULE' ? 'Annulé' : 'Actif'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
