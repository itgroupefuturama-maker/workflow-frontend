// Badge de portée d'une note : « Partout » (GLOBALE) ou la liste des modules (MODULES).
// `masquerGlobale` : dans le panneau, une note globale n'affiche rien (c'est le cas par défaut).
import { FiGlobe, FiLayers } from 'react-icons/fi';
import { labelModule, type ClientNote } from './clientNotes';

export default function PorteeBadge({ note, masquerGlobale = false }: { note: Pick<ClientNote, 'portee' | 'modules'>; masquerGlobale?: boolean }) {
  const modules = note.portee === 'MODULES' ? note.modules ?? [] : [];
  if (modules.length === 0) {
    if (masquerGlobale) return null;
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white px-1.5 py-0.5 text-2xs font-semibold text-slate-500" title="Note visible dans tous les modules">
        <FiGlobe size={9} /> Partout
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-2xs font-semibold text-teal-700"
      title={`Note visible seulement dans : ${modules.map(labelModule).join(', ')}`}
    >
      <FiLayers size={9} /> {modules.map(labelModule).join(' · ')}
    </span>
  );
}
