// « + Nouvelle devise » sous le choix de la devise d'une ligne : création dans Paramètres › Devises et taux sans
// quitter la saisie. La devise créée est choisie aussitôt, avec son taux (la liste vient du même store).
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import type { AppDispatch } from '../../app/store';
import { createDevise } from '../../app/front_office/parametre-global/deviseSlice';
import { toast } from '../Toast/toast';

const champCls = 'h-7 rounded-md border border-slate-300 px-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50';

export default function NouvelleDeviseRapide({ onCree, disabled, className = '' }: {
  /** Devise créée : code et taux par défaut (null si non saisi) */
  onCree: (code: string, taux: number | null) => void;
  disabled?: boolean;
  className?: string;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const [ouvert, setOuvert] = useState(false);
  const [code, setCode] = useState('');
  const [taux, setTaux] = useState('');
  const [enCours, setEnCours] = useState(false);

  const fermer = () => { setOuvert(false); setCode(''); setTaux(''); };

  const enregistrer = async () => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(c)) { toast.error('Code devise : 3 lettres (ex. USD)'); return; }
    // Espaces de milliers acceptés (« 3 177 », « 4 940,5 »)
    const saisi = taux.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
    const t = saisi === '' ? null : Number(saisi);
    if (t !== null && !(t > 0)) { toast.error('Le taux doit être un nombre supérieur à 0'); return; }
    setEnCours(true);
    const res = await dispatch(createDevise({ devise: c, ...(t ? { tauxParDefaut: t } : {}) }));
    setEnCours(false);
    if (createDevise.fulfilled.match(res)) {
      toast.success(`Devise ${c} ajoutée aux paramètres`);
      onCree(c, t);
      fermer();
    } else {
      toast.error((res.payload as string) || 'La devise n’a pas pu être créée', 'Devise');
    }
  };

  if (!ouvert) {
    return (
      <button type="button" disabled={disabled} onClick={() => setOuvert(true)}
        className={`text-2xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline disabled:opacity-50 ${className}`}
        title="Ajouter une devise aux paramètres (Devises et taux)">
        + Nouvelle devise
      </button>
    );
  }
  return (
    <div data-echap-local className={`flex flex-wrap items-center gap-1 ${className}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); void enregistrer(); }
        if (e.key === 'Escape') { e.stopPropagation(); fermer(); }
      }}>
      <input type="text" value={code} autoFocus maxLength={3} placeholder="USD" aria-label="Code de la devise" disabled={enCours}
        onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())} className={`${champCls} w-14 uppercase placeholder:normal-case`} />
      <input type="text" inputMode="decimal" value={taux} placeholder="Taux Ar" aria-label="Taux par défaut en Ariary" disabled={enCours}
        onChange={(e) => setTaux(e.target.value)} className={`${champCls} w-20 text-right`} />
      <button type="button" onClick={() => void enregistrer()} disabled={enCours}
        className="rounded-md bg-indigo-600 px-2 py-1 text-2xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
        {enCours ? '…' : 'OK'}
      </button>
      <button type="button" onClick={fermer} disabled={enCours} className="text-2xs text-slate-500 hover:underline">Annuler</button>
    </div>
  );
}
