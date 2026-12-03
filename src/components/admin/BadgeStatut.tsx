// Kit back office — statut d'un paramètre (ACTIF / CREER / INACTIF…), même rendu partout.
const STATUTS: Record<string, { libelle: string; cls: string }> = {
  ACTIF:   { libelle: 'Actif',   cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  CREER:   { libelle: 'Créé',    cls: 'bg-blue-50 text-blue-700 ring-blue-200' },
  INACTIF: { libelle: 'Inactif', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
  SUPPRIMER: { libelle: 'Supprimé', cls: 'bg-red-50 text-red-600 ring-red-200' },
};

export default function BadgeStatut({ statut }: { statut?: string | null }) {
  const s = STATUTS[statut ?? ''] ?? { libelle: statut || '—', cls: 'bg-slate-100 text-slate-600 ring-slate-200' };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-2xs font-semibold ring-1 ${s.cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
      {s.libelle}
    </span>
  );
}
