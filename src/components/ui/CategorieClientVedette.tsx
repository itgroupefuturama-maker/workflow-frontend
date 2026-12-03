// Pastille de catégorie mise en valeur (en-tête des fiches client) : icône, libellé et rang en étoiles.
import { Star } from 'lucide-react';
import { styleCategorie } from './categorieClient';

export default function CategorieClientVedette({ type, className = '' }: { type?: string | null; className?: string }) {
  const c = styleCategorie(type);
  const Icone = c.icone;
  return (
    <span
      title={`Catégorie client : ${c.label}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-2xs font-bold uppercase tracking-wide ${c.pastille} ${className}`}
    >
      <Icone size={13} strokeWidth={2.4} aria-hidden="true" />
      {c.label}
      {c.rang > 0 && (
        <span className="ml-0.5 inline-flex items-center gap-px" aria-label={`Rang ${c.rang} sur 5`}>
          {Array.from({ length: c.rang }, (_, i) => (
            <Star key={i} size={9} className="fill-current" aria-hidden="true" />
          ))}
        </span>
      )}
    </span>
  );
}
