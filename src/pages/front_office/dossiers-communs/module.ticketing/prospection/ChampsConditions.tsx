// Compagnie, type de vol, crédit et commissions d'une ligne (refonte : plus d'en-tête de prospection).
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { fetchFournisseurs } from '../../../../../app/back_office/fournisseursSlice';
import { fmtCredit } from '../../../../../utils/format';
import { CREDIT_OPTIONS, TYPES_VOL, type ConditionsLigne } from './conditionsLigne';
import type { ApercuProposee } from './commissionGrille';

const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 ${focusCls}`;
const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
const requis = <span className="text-red-500">*</span>;

interface Props {
  value: ConditionsLigne;
  onChange: (v: ConditionsLigne) => void;
  disabled?: boolean;
  /** Masque les commissions (ex. package : commission par article) */
  sansCommission?: boolean;
  /** Libellé du champ commission appliquée (package : « % par défaut des articles ») */
  libelleCommission?: string;
  /** Masque seulement la commission proposée */
  sansCommissionPropose?: boolean;
  /** Commission proposée par la grille (aperçu pendant la saisie) ; sinon celle déjà connue de la ligne */
  proposee?: ApercuProposee;
  /**
   * Partie affichée : « conditions » = compagnie, type de vol, crédit (en haut) ; « commission » = proposée et
   * appliquée (sous le prix, car la proposée n'est connue qu'une fois le prix saisi) ; « tout » par défaut.
   */
  partie?: 'tout' | 'conditions' | 'commission';
}

export default function ChampsConditions({ value, onChange, disabled, sansCommission, libelleCommission, sansCommissionPropose, proposee, partie = 'tout' }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const { data: fournisseurs, loading } = useSelector((s: RootState) => s.fournisseurs);
  const creditClient = useSelector((s: RootState) => s.dossierCommun.currentClientFactureId?.clientfacture?.creditdefault as string | undefined);

  useEffect(() => {
    if (fournisseurs.length === 0 && !loading) dispatch(fetchFournisseurs());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (champ: keyof ConditionsLigne, v: string) => onChange({ ...value, [champ]: v });
  const credits = [...CREDIT_OPTIONS, ...(creditClient && !CREDIT_OPTIONS.includes(creditClient) ? [creditClient] : [])];

  const champsConditions = (
    <>
      <div className="col-span-2 md:col-span-1">
        <label className={labelCls}>Compagnie {requis}</label>
        <select value={value.fournisseurId} disabled={disabled || loading} onChange={(e) => set('fournisseurId', e.target.value)} className={inputCls}>
          <option value="">{loading ? 'Chargement…' : '— Choisir —'}</option>
          {fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls}>Type de vol {requis}</label>
        <select value={value.typeVol} disabled={disabled} onChange={(e) => set('typeVol', e.target.value)} className={inputCls}>
          {TYPES_VOL.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls}>Crédit {requis}</label>
        <select value={value.credit} disabled={disabled} onChange={(e) => set('credit', e.target.value)} className={inputCls}>
          {credits.map((c) => <option key={c} value={c}>{fmtCredit(c)}{c === creditClient ? ' (client)' : ''}</option>)}
        </select>
      </div>
    </>
  );
  const champsCommission = (
    <>
      {!sansCommission && !sansCommissionPropose && (
        <div>
          <label className={labelCls}>Commission proposée</label>
          {/* Calculée par la grille (type de vol, classe, prix, crédit) : lecture seule */}
          <div title={proposee?.motif ?? 'Grille de commission : type de vol, passager, classe, tranche de prix et crédit'}
            className={`flex h-9 items-center justify-end gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums ${
              proposee?.motif ? 'text-amber-700' : 'text-slate-900'}`}>
            {proposee?.chargement ? <span className="text-xs text-slate-400">Calcul…</span>
              : (proposee ? proposee.taux != null : value.commissionPropose !== '')
                ? <><span className="font-semibold">{proposee ? proposee.taux : value.commissionPropose}</span><span className="text-xs text-slate-400">%</span></>
                : <span className="text-xs text-slate-400">—</span>}
          </div>
          {proposee?.motif && <p className="mt-1 text-2xs leading-tight text-amber-700">{proposee.motif}</p>}
        </div>
      )}
      <div className={sansCommission ? 'hidden' : ''}>
        <label className={labelCls}>{libelleCommission ?? 'Commission appliquée'}</label>
        <div className="relative">
          <input type="text" inputMode="decimal" value={value.commissionAppliquer} disabled={disabled}
            onChange={(e) => set('commissionAppliquer', e.target.value)} placeholder={sansCommissionPropose ? '0' : '= proposée'}
            title={sansCommissionPropose ? undefined : 'Initialisée avec la commission proposée ; modifiable. Vide : la proposée s\'applique.'}
            className={`${inputCls} pr-8 text-right`} />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
        </div>
      </div>
    </>
  );

  if (partie === 'conditions') return <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">{champsConditions}</div>;
  if (partie === 'commission') return <div className="grid grid-cols-2 gap-x-4 gap-y-3">{champsCommission}</div>;
  return (
    <div className={`grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3 ${sansCommission ? 'xl:grid-cols-3' : 'xl:grid-cols-5'}`}>
      {champsConditions}
      {champsCommission}
    </div>
  );
}
