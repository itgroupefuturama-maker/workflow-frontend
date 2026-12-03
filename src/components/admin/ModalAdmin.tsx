// Kit back office — modale de formulaire : en-tête dégradé marine (comme les modals du front office),
// corps défilant, pied avec Annuler / Enregistrer. `onSubmit` présent → le contenu est un <form>.
import type { FormEvent, ReactNode } from 'react';
import { FiX, FiLoader } from 'react-icons/fi';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import BoutonAdmin from './BoutonAdmin';

export default function ModalAdmin({
  ouvert, titre, sousTitre, icone, onFermer, onSubmit, enCours = false, libelleValider = 'Enregistrer', largeur = 'max-w-lg', children, pied,
}: {
  ouvert: boolean;
  titre: string;
  sousTitre?: string;
  icone?: ReactNode;
  onFermer: () => void;
  onSubmit?: (e: FormEvent) => void;
  enCours?: boolean;
  libelleValider?: string;
  largeur?: string;
  children: ReactNode;
  /** Remplace le pied par défaut (Annuler / Enregistrer) */
  pied?: ReactNode;
}) {
  useEscapeKey(ouvert && !enCours, onFermer);
  if (!ouvert) return null;

  const contenu = (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-5"><div className="flex flex-col gap-4">{children}</div></div>
      <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-6 py-3">
        {pied ?? (<>
          <BoutonAdmin variante="secondaire" onClick={onFermer} disabled={enCours}>Annuler</BoutonAdmin>
          {onSubmit && (
            <BoutonAdmin type="submit" disabled={enCours} icone={enCours ? <FiLoader className="animate-spin" size={14} /> : undefined}>
              {enCours ? 'Enregistrement…' : libelleValider}
            </BoutonAdmin>
          )}
        </>)}
      </footer>
    </>
  );

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div role="dialog" aria-modal="true" aria-label={titre}
        className={`flex max-h-[90vh] w-full ${largeur} flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-900/5`}>
        <header className="relative flex shrink-0 items-center gap-3 overflow-hidden bg-linear-to-r from-marine-fonce via-marine to-marine-clair px-6 py-3.5">
          <span className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-ciel/25 blur-2xl" aria-hidden="true" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-linear-to-r from-ciel via-ciel/60 to-transparent" aria-hidden="true" />
          {icone && (
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-ciel ring-1 ring-white/20">{icone}</span>
          )}
          <div className="relative min-w-0 flex-1 leading-tight">
            <h2 className="truncate text-sm font-semibold text-white">{titre}</h2>
            {sousTitre && <p className="truncate text-2xs text-ciel-clair/80">{sousTitre}</p>}
          </div>
          <button type="button" onClick={onFermer} disabled={enCours} aria-label="Fermer"
            className="relative rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"><FiX size={18} /></button>
        </header>
        {onSubmit ? <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">{contenu}</form> : contenu}
      </div>
    </div>
  );
}
