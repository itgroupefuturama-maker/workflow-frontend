// Kit back office — actions d'une ligne de tableau : boutons icônes avec infobulle.
import type { ReactNode } from 'react';

export interface ActionLigne {
  libelle: string;
  icone: ReactNode;
  onClick: () => void;
  ton?: 'neutre' | 'succes' | 'alerte' | 'danger';
  masque?: boolean;
  desactive?: boolean;
}

const TONS = {
  neutre: 'hover:bg-ciel-clair hover:text-marine',
  succes: 'hover:bg-emerald-50 hover:text-emerald-700',
  alerte: 'hover:bg-amber-50 hover:text-amber-700',
  danger: 'hover:bg-red-50 hover:text-red-600',
};

export default function ActionsLigne({ actions }: { actions: ActionLigne[] }) {
  return (
    <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
      {actions.filter((a) => !a.masque).map((a) => (
        <button key={a.libelle} type="button" onClick={a.onClick} disabled={a.desactive} title={a.libelle} aria-label={a.libelle}
          className={`rounded-md p-1.5 text-slate-400 transition-colors disabled:opacity-40 ${TONS[a.ton ?? 'neutre']}`}>
          {a.icone}
        </button>
      ))}
    </div>
  );
}
