// Saisie des conditions tarifaires d'une ligne : un clic choisit, un second clic sur le même choix l'enlève.
import {
  BAGAGES, MODIFICATIONS, REMBOURSEMENTS, type ConditionsTarifaires,
} from './conditionsTarifaires';

const labelCls = 'mb-1.5 block text-2xs font-medium uppercase tracking-wide text-slate-500';
const pastille = (actif: boolean) =>
  `rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
    actif ? 'border-indigo-400 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-400' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
  }`;

interface Props {
  value: ConditionsTarifaires;
  onChange: (v: ConditionsTarifaires) => void;
  disabled?: boolean;
}

export default function ChampsConditionsTarifaires({ value, onChange, disabled }: Props) {
  const set = <K extends keyof ConditionsTarifaires>(k: K, v: ConditionsTarifaires[K]) => onChange({ ...value, [k]: v });
  const bagage = BAGAGES.find((b) => b.value === value.franchiseBagageType);

  const choix = <T extends string>(
    libelle: string, options: { value: T; label: string }[], actuel: T | null, maj: (v: T | null) => void,
  ) => (
    <div>
      <span className={labelCls}>{libelle}</span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={libelle}>
        {options.map((o) => (
          <button key={o.value} type="button" disabled={disabled} aria-pressed={actuel === o.value}
            onClick={() => maj(actuel === o.value ? null : o.value)} className={pastille(actuel === o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {choix('Remboursement', REMBOURSEMENTS, value.conditionRemboursement, (v) => set('conditionRemboursement', v))}
      {choix('Modification', MODIFICATIONS, value.conditionModification, (v) => set('conditionModification', v))}
      <div>
        <span className={labelCls}>Franchise bagage</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {BAGAGES.map((b) => (
            <button key={b.value} type="button" disabled={disabled} aria-pressed={value.franchiseBagageType === b.value}
              onClick={() => onChange(value.franchiseBagageType === b.value
                ? { ...value, franchiseBagageType: null, franchiseBagageValeur: '', franchiseBagagePoids: '' }
                : { ...value, franchiseBagageType: b.value, ...(b.value === 'PIECE' ? {} : { franchiseBagagePoids: '' }) })}
              className={pastille(value.franchiseBagageType === b.value)}>
              {b.label}
            </button>
          ))}
          {bagage && (
            <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
              <input type="text" inputMode="numeric" maxLength={3} value={value.franchiseBagageValeur} disabled={disabled}
                onChange={(e) => set('franchiseBagageValeur', e.target.value.replace(/\D/g, ''))}
                placeholder={bagage.value === 'PIECE' ? '1' : '23'} aria-label={`Nombre de ${bagage.label.toLowerCase()}`}
                className="h-8 w-16 rounded-lg border border-slate-300 px-2 text-right text-sm tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
              {bagage.unite}
            </label>
          )}
          {/* Pièces : poids par pièce facultatif → « 2 PC de 20 kg » */}
          {bagage?.value === 'PIECE' && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              de
              <input type="text" inputMode="numeric" maxLength={2} value={value.franchiseBagagePoids} disabled={disabled}
                onChange={(e) => set('franchiseBagagePoids', e.target.value.replace(/\D/g, ''))}
                placeholder="20" aria-label="Poids par pièce (kg)" title="Poids par pièce, facultatif"
                className="h-8 w-14 rounded-lg border border-slate-300 px-2 text-right text-sm tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
              kg
            </label>
          )}
        </div>
      </div>
      <div>
        <span className={labelCls}>No show</span>
        <label className={`inline-flex cursor-pointer items-center gap-2 ${pastille(value.billetPerduNoShow)}`}>
          <input type="checkbox" checked={value.billetPerduNoShow} disabled={disabled}
            onChange={(e) => set('billetPerduNoShow', e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" />
          Billet perdu en cas de no show
        </label>
      </div>
    </div>
  );
}
