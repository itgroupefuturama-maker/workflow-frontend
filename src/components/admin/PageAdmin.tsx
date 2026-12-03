// Kit back office — gabarit de page : en-tête (retour, icône, surtitre, titre, description, actions) + contenu.
// Même style que « Paramètres des modules › Ticketing ». Voir README dans index.ts.
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { ACCENTS_ADMIN, type AccentAdmin } from './accents';

export default function PageAdmin({
  titre, surtitre, description, icone, accent = 'marine', actions, retour = '/parametre', children,
}: {
  titre: string;
  surtitre?: string;
  description?: ReactNode;
  icone?: ReactNode;
  accent?: AccentAdmin;
  /** Boutons à droite de l'en-tête (ex. « Nouveau ») */
  actions?: ReactNode;
  /** Où mène la flèche retour (par défaut : l'accueil de l'administration) */
  retour?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const a = ACCENTS_ADMIN[accent];
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-slate-50 text-sm text-slate-900">
      <header className="relative shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <span className={`pointer-events-none absolute bottom-0 left-0 h-0.5 w-40 rounded-full bg-linear-to-r ${a.trait}`} aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => navigate(retour)} title="Retour à l'administration" aria-label="Retour"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
            <FiArrowLeft size={18} />
          </button>
          {icone && (
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${a.icone}`}>{icone}</span>
          )}
          <div className="min-w-0 flex-1">
            {surtitre && <p className="text-2xs font-semibold uppercase tracking-wider text-slate-400">{surtitre}</p>}
            <h1 className="text-lg font-semibold tracking-tight">{titre}</h1>
            {description && <p className="text-xs text-slate-500">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-6">{children}</div>
    </div>
  );
}
