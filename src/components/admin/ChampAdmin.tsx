// Kit back office — champ de formulaire (libellé, aide, erreur) + classes d'entrée communes.
import type { ReactNode } from 'react';

export const inputAdmin =
  'h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15 disabled:bg-slate-50';
export const textareaAdmin =
  'min-h-24 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15';

export default function ChampAdmin({ libelle, requis, aide, erreur, children }: {
  libelle: string; requis?: boolean; aide?: ReactNode; erreur?: string | null; children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">
        {libelle}{requis && <span className="text-red-500"> *</span>}
      </span>
      {children}
      {erreur ? <span className="text-2xs text-red-600">{erreur}</span> : aide && <span className="text-2xs text-slate-400">{aide}</span>}
    </label>
  );
}
