// Rappel du compte fidélité en tête des modales « Ajouter des miles » / « Modifier le solde ».
import type { CompagnieClient } from '../../../../../app/front_office/parametre_miles_compagnie/compagnieClientsSlice';

export default function ResumeCompte({ cc }: { cc: CompagnieClient }) {
  const solde = cc.milesCompagnie.reduce((s, m) => s + m.miles, 0);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-marine to-marine-clair text-2xs font-semibold text-white">
        {cc.clientBeneficiaire.libelle.trim().split(/\s+/).slice(0, 2).map((m) => m[0]).join('').toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">{cc.clientBeneficiaire.libelle}</p>
        <p className="truncate text-2xs text-slate-500">
          <span className="font-mono">{cc.clientBeneficiaire.code}</span> · {cc.fournisseur.libelle} · {cc.identifiant}
        </p>
      </div>
      <div className="text-right">
        <p className="text-2xs font-medium uppercase tracking-wide text-slate-500">Solde actuel</p>
        {cc.milesCompagnie.length > 0
          ? <p className="text-sm font-semibold tabular-nums text-emerald-600">{solde.toLocaleString('fr-FR')} miles</p>
          : <p className="text-xs italic text-slate-400">Aucun miles</p>}
      </div>
    </div>
  );
}
