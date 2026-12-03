// Sous-onglets soulignés (style des pages Contrôle / État de vente), communs à tous les modules.
// Remplacent les « pilules » grises codées dans chaque page.
export interface SousOnglet<T extends string = string> {
  id: T;
  label: string;
  /** Petit compteur affiché après le libellé */
  compteur?: number;
}

export default function SousOnglets<T extends string>({ onglets, actif, onChange, accent = '#0f172a' }: {
  onglets: SousOnglet<T>[];
  actif: T;
  onChange: (id: T) => void;
  /** Couleur du trait sous l'onglet actif (couleur du module) */
  accent?: string;
}) {
  return (
    <nav role="tablist" className="flex items-stretch gap-4 self-stretch">
      {onglets.map((o) => {
        const estActif = o.id === actif;
        return (
          <button key={o.id} type="button" role="tab" aria-selected={estActif} onClick={() => onChange(o.id)}
            className={`relative flex items-center gap-1.5 whitespace-nowrap py-2 text-tableau font-medium transition-colors ${estActif ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}>
            {o.label}
            {o.compteur != null && (
              <span className={`rounded-full px-1.5 text-2xs tabular-nums ${estActif ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}>
                {o.compteur}
              </span>
            )}
            <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full" style={{ background: estActif ? accent : 'transparent' }} />
          </button>
        );
      })}
    </nav>
  );
}
