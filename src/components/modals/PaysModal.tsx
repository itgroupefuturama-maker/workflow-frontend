// src/components/modals/PaysModal.tsx
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiImage, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { createPays, type Pays } from '../../app/front_office/parametre_ticketing/paysSlice';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface PaysModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Appelé après la création (ex. pour sélectionner le nouveau pays) */
  onCreated?: (pays: Pays) => void;
}

const useAppDispatch = () => useDispatch<AppDispatch>();

const champCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200';

/** Contenu monté à chaque ouverture : l'état repart de zéro */
function ContenuPays({ onClose, onCreated }: Omit<PaysModalProps, 'isOpen'>) {
  const dispatch = useAppDispatch();
  const { creating, items } = useSelector((state: RootState) => state.pays);

  const [pays, setPays] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apercu = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu); }, [apercu]);

  // Doublon : même nom (sans tenir compte des majuscules ni des espaces)
  const doublon = pays.trim() !== '' && items.some((p) => p.pays.trim().toLowerCase() === pays.trim().toLowerCase());

  const fermer = () => { if (!creating) onClose(); };
  useEscapeKey(true, fermer);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pays.trim()) { setError('Le nom du pays est requis'); return; }
    if (doublon) { setError('Ce pays existe déjà'); return; }
    if (!photo) { setError('Une photo est requise'); return; }

    const resultAction = await dispatch(createPays({ pays: pays.trim(), photo }));
    if (createPays.fulfilled.match(resultAction)) {
      onCreated?.(resultAction.payload);
      onClose();
    } else {
      setError((resultAction.payload as string) || 'Erreur lors de la création du pays');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={fermer}>
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Nouveau pays</h2>
            <p className="mt-0.5 text-xs text-slate-500">La photo illustre le pays dans les documents de voyage.</p>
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
              <label className="mb-1 block text-xs text-slate-500">Nom du pays <span className="text-red-500">*</span></label>
              <input type="text" value={pays} autoFocus
                onChange={(e) => { setPays(e.target.value); setError(null); }}
                className={`${champCls} ${doublon ? 'border-amber-300 ring-1 ring-amber-200' : ''}`}
                placeholder="Ex. : Japon, Brésil, Maurice…" required />
              {doublon && <p className="mt-1 text-2xs text-amber-700">Ce pays existe déjà dans la liste.</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">Photo <span className="text-red-500">*</span></label>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 transition-colors hover:border-slate-400 hover:bg-slate-100">
                {apercu ? (
                  <img src={apercu} alt="" className="h-14 w-20 shrink-0 rounded-md object-cover ring-1 ring-slate-200" />
                ) : (
                  <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-md bg-white text-slate-300 ring-1 ring-slate-200">
                    <FiImage size={20} />
                  </span>
                )}
                <span className="min-w-0 text-xs text-slate-600">
                  <span className="block truncate font-medium">{photo ? photo.name : 'Choisir une image'}</span>
                  <span className="text-slate-400">JPG, PNG ou WebP{photo ? ' · cliquer pour changer' : ''}</span>
                </span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPhoto(f); setError(null); } }} />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={fermer} disabled={creating}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              Annuler
            </button>
            <button type="submit" disabled={creating || doublon}
              className="flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
              {creating && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />}
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PaysModal({ isOpen, ...props }: PaysModalProps) {
  if (!isOpen) return null;
  return <ContenuPays {...props} />;
}
