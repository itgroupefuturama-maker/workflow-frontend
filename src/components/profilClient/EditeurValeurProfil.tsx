// Saisie d'une valeur de profil selon le type du champ (fiche client et vue tableau).
// La valeur manipulée est celle du backend : "true"/"false" (OUI_NON), id d'option (CHOIX), texte (TEXTE) ;
// '' = non renseigné.
import type { ChampProfil } from '../../app/front_office/profilClient/profilClient';
import { optionsActives } from '../../app/front_office/profilClient/profilClient';

interface Props {
  champ: ChampProfil;
  valeur: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  /** Version compacte (cellule du tableau) */
  compact?: boolean;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}

const base = 'w-full rounded-md border border-slate-200 bg-white text-slate-800 outline-none focus:border-marine focus:ring-2 focus:ring-ciel/25 disabled:opacity-60';

export default function EditeurValeurProfil({ champ, valeur, onChange, disabled, compact, autoFocus, onKeyDown }: Props) {
  const taille = compact ? 'h-7 px-1.5 text-xs' : 'h-8 px-2 text-sm';

  if (champ.type === 'OUI_NON') {
    const choix: { v: string; label: string }[] = [{ v: 'true', label: 'Oui' }, { v: 'false', label: 'Non' }, { v: '', label: '—' }];
    return (
      <div role="radiogroup" aria-label={champ.libelle} className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5" onKeyDown={onKeyDown}>
        {choix.map((c, i) => {
          const actif = valeur === c.v;
          return (
            <button
              key={c.v}
              type="button"
              role="radio"
              aria-checked={actif}
              disabled={disabled}
              autoFocus={autoFocus && i === 0}
              onClick={() => onChange(c.v)}
              title={c.v === '' ? 'Non renseigné' : undefined}
              className={`rounded px-2.5 ${compact ? 'h-6 text-2xs' : 'h-7 text-xs'} font-semibold transition-colors ${
                actif ? 'bg-marine text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>
    );
  }

  if (champ.type === 'CHOIX') {
    const actives = optionsActives(champ);
    // Une valeur déjà saisie dont l'option a été retirée reste affichée, sans pouvoir être choisie à nouveau
    const retiree = valeur && !actives.some((o) => o.id === valeur)
      ? (champ.options ?? []).find((o) => o.id === valeur) : null;
    return (
      <select
        aria-label={champ.libelle}
        value={valeur}
        disabled={disabled}
        autoFocus={autoFocus}
        onKeyDown={onKeyDown}
        onChange={(e) => onChange(e.target.value)}
        className={`${base} ${taille}`}
      >
        <option value="">— Non renseigné —</option>
        {retiree && <option value={retiree.id} disabled>{retiree.libelle} (option retirée)</option>}
        {actives.map((o) => <option key={o.id} value={o.id}>{o.libelle}</option>)}
      </select>
    );
  }

  return (
    <input
      type="text"
      aria-label={champ.libelle}
      value={valeur}
      maxLength={500}
      disabled={disabled}
      autoFocus={autoFocus}
      onKeyDown={onKeyDown}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Non renseigné"
      className={`${base} ${taille}`}
    />
  );
}
