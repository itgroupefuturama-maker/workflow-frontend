// Fil d'étapes compact (ex. « Liste des billets › Billet n° 12 »), commun à tous les modules.
// Remplace les en-têtes propres à chaque module (TicketingHeader, VisaHeader…).
import { FiChevronRight } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';

export interface BreadcrumbItem {
  label: string;
  /** Chemin vers lequel naviguer au clic (étape précédente) */
  path?: string;
  /** State passé à navigate (ex. { targetTab: 'billet' }) */
  state?: unknown;
  /** Étape affichée */
  isCurrent?: boolean;
}

export default function FilEtapes({ items }: { items: BreadcrumbItem[] }) {
  const navigate = useNavigate();
  return (
    <nav aria-label="Fil d'étapes" className="flex min-w-0 items-center gap-1 text-tableau">
      {items.map((item, i) => {
        const cliquable = !!item.path && !item.isCurrent;
        return (
          <span key={`${item.label}-${i}`} className="flex min-w-0 items-center gap-1">
            {i > 0 && <FiChevronRight size={13} className="shrink-0 text-slate-300" aria-hidden="true" />}
            {cliquable ? (
              <button type="button" onClick={() => navigate(item.path!, { state: item.state })}
                className="truncate rounded px-1 py-0.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900">
                {item.label}
              </button>
            ) : (
              <span aria-current={item.isCurrent ? 'page' : undefined}
                className={`truncate px-1 py-0.5 ${item.isCurrent ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
