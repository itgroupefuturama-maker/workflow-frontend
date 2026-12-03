import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { createRaisonAnnulation } from '../../app/front_office/parametre_ticketing/raisonAnnulationSlice';
import { toast } from '../Toast/toast';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const SUGGESTIONS = ['Demande du client', 'Vol annulé par la compagnie', 'Changement de programme', 'Visa refusé', 'Raison médicale'];
const norm = (v: string) => v.trim().toLowerCase();

/** Contenu monté à chaque ouverture : le formulaire repart vide */
function ContenuRaison({ onClose }: { onClose: () => void }) {
  const dispatch = useDispatch<AppDispatch>();
  const { createLoading, items } = useSelector((state: RootState) => state.raisonAnnulation);

  const [libelle, setLibelle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const doublon = !!libelle.trim() && items.some((i) => norm(i.libelle) === norm(libelle));
  const suggestions = SUGGESTIONS.filter((s) => !items.some((i) => norm(i.libelle) === norm(s)));

  const fermer = () => { if (!createLoading) onClose(); };
  useEscapeKey(true, fermer);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libelle.trim()) { setError('Le libellé est requis'); return; }
    if (doublon) { setError('Cette raison existe déjà'); return; }
    try {
      await dispatch(createRaisonAnnulation(libelle.trim())).unwrap();
      toast.success("Raison d'annulation créée");
      onClose();
    } catch (err) {
      setError(typeof err === 'string' ? err : "La raison d'annulation n'a pas pu être créée");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={fermer}>
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Nouvelle raison d'annulation</h2>
            <p className="mt-0.5 text-xs text-slate-500">Proposée à l'agent lors de l'annulation d'un billet.</p>
          </div>
          <button type="button" onClick={fermer} aria-label="Fermer"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-4">
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-tableau text-red-700">{error}</div>}

            <div>
              <label className="mb-1 block text-xs text-slate-500">Libellé <span className="text-red-500">*</span></label>
              <input type="text" value={libelle} autoFocus
                onChange={(e) => { setLibelle(e.target.value); setError(null); }}
                className={`h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200 ${
                  doublon ? 'border-amber-300 ring-1 ring-amber-200' : ''}`}
                placeholder="Ex. : Demande du client" />
              {doublon && <p className="mt-1 text-2xs text-amber-700">Cette raison existe déjà dans la liste.</p>}
              {suggestions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => { setLibelle(s); setError(null); }}
                      className={`h-6 rounded-full border px-2 text-2xs font-medium transition-colors ${
                        norm(s) === norm(libelle) ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={fermer} disabled={createLoading}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              Annuler
            </button>
            <button type="submit" disabled={createLoading || doublon}
              className="flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
              {createLoading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />}
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function RaisonAnnulationModal({ isOpen, onClose }: Props) {
  if (!isOpen) return null;
  return <ContenuRaison onClose={onClose} />;
}
