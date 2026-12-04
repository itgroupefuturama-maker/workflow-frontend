// Commission détaillée d'un élément de package (réponse backend 2026-12-03_COMMISSION_PACKAGE.md).
// Avec un prix total, la commission d'une ligne ou d'un service est comprise dans le TOTAL : on l'affiche
// pour information (« Commission … »), elle n'est pas facturée en plus.
import type { CommissionDetaillee } from '../../../../../app/front_office/packageTypes';
import { fmtAriary, fmtDevise } from '../../../../../utils/format';

export const TITRE_COMMISSION_INCLUSE =
  'Commission de cet élément, comprise dans le prix total du package : pour information, pas facturée en plus';

/** « Commission 1 207 360 Ar » + devise en dessous (cellule de tableau) */
export function CommissionIncluse({ c, devise, ligneUnique = false }: { c: CommissionDetaillee; devise?: string | null; ligneUnique?: boolean }) {
  if (ligneUnique) {
    return (
      <span className="cursor-help text-2xs text-emerald-700/80" title={TITRE_COMMISSION_INCLUSE}>
        Commission {fmtAriary(c.ariary, true)}{devise ? ` · ${fmtDevise(c.devise, devise)}` : ''}
      </span>
    );
  }
  return (
    <span className="block cursor-help text-2xs leading-tight text-emerald-700/80" title={TITRE_COMMISSION_INCLUSE}>
      Commission {fmtAriary(c.ariary, true)}
      {devise && <span className="block text-slate-400">{fmtDevise(c.devise, devise)}</span>}
    </span>
  );
}
