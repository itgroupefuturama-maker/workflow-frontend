// Champs d'un rappel (objet, date et heure, priorité) : partagés par le rappel rapide du devis et la confirmation
// de la réservation.
import { useSelector } from 'react-redux';
import type { RootState } from '../../app/store';
import type { SaisieRappel, TypeRappel } from './rappel';

const champCls = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-amber-200';
const libelleCls = 'text-2xs font-medium uppercase tracking-wide text-slate-500';

export default function ChampsRappel({ valeur, onChange, aideMoment }: {
  valeur: SaisieRappel;
  onChange: (v: SaisieRappel) => void;
  /** Sous le champ date (ex. « Échéance le … ») */
  aideMoment?: string;
}) {
  const googleAccount = useSelector((s: RootState) => s.user.data?.googleAccount?.[0] ?? null);
  const maj = (p: Partial<SaisieRappel>) => onChange({ ...valeur, ...p });
  const types: { id: TypeRappel; libelle: string }[] = [
    { id: 'NORMAL', libelle: 'Normal' },
    { id: 'URGENT', libelle: googleAccount ? 'Urgent · Google Agenda' : 'Urgent' },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className={libelleCls}>Objet du rappel</span>
        <input type="text" value={valeur.objet} onChange={(e) => maj({ objet: e.target.value })} maxLength={250}
          placeholder="Ex. : émettre le billet avant l'échéance" className={champCls} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={libelleCls}>Date et heure</span>
        <input type="datetime-local" value={valeur.moment} onChange={(e) => maj({ moment: e.target.value })} className={champCls} />
        {aideMoment && <span className="text-2xs text-slate-500">{aideMoment}</span>}
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className={`${libelleCls} mb-1`}>Priorité</legend>
        <div className="flex gap-1.5">
          {types.map((t) => (
            <label key={t.id} className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg border px-2 text-xs font-medium ${
              valeur.type === t.id
                ? t.id === 'URGENT' ? 'border-red-300 bg-red-50 text-red-700' : 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
              <input type="radio" className="sr-only" name="type-rappel" checked={valeur.type === t.id} onChange={() => maj({ type: t.id })} />
              {t.libelle}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
