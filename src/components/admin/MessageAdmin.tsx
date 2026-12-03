// Kit back office — message de succès / d'erreur (formulaire, erreur globale de page).
import { FiAlertCircle, FiCheckCircle } from 'react-icons/fi';

export default function MessageAdmin({ texte, erreur = false }: { texte?: string | null; erreur?: boolean }) {
  if (!texte) return null;
  return (
    <p role={erreur ? 'alert' : 'status'}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${erreur ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
      {erreur ? <FiAlertCircle size={14} className="shrink-0" /> : <FiCheckCircle size={14} className="shrink-0" />} {texte}
    </p>
  );
}
