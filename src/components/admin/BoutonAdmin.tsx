// Kit back office — bouton principal (dégradé marine) ou secondaire.
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export default function BoutonAdmin({
  variante = 'principal', icone, children, className = '', ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'principal' | 'secondaire' | 'danger'; icone?: ReactNode }) {
  const styles = {
    principal: 'bg-linear-to-r from-marine to-marine-clair text-white shadow-sm shadow-marine/20 hover:from-marine-fonce hover:to-marine',
    secondaire: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  }[variante];
  return (
    <button type="button" {...rest}
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marine/40 focus-visible:ring-offset-1 ${styles} ${className}`}>
      {icone}
      {children}
    </button>
  );
}
