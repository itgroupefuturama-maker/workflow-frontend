// src/components/modals/DestinationModal.tsx
import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { createDestination, type Destination } from '../../app/front_office/parametre_ticketing/destinationSlice';
import { fetchPays } from '../../app/front_office/parametre_ticketing/paysSlice';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface DestinationModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Pays pré-sélectionné (ex. pays ouvert dans « Vue par pays ») ; reste modifiable */
  defaultPaysId?: string | null;
  /** Appelé après la création (ex. pour rafraîchir le détail du pays) */
  onCreated?: (destination: Destination) => void;
}

const useAppDispatch = () => useDispatch<AppDispatch>();

const champCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200 disabled:opacity-50';

/** Contenu de la modal : monté à chaque ouverture, l'état repart donc de zéro sans effet de synchronisation */
function ContenuDestination({ onClose, defaultPaysId, onCreated }: Omit<DestinationModalProps, 'isOpen'>) {
  const dispatch = useAppDispatch();
  const { items: paysList, loading: paysLoading, error: paysError } = useSelector((state: RootState) => state.pays);
  const { creating } = useSelector((state: RootState) => state.destination);

  const [ville, setVille] = useState('');
  const [paysId, setPaysId] = useState(defaultPaysId ?? '');
  const [error, setError] = useState<string | null>(null);

  // Chargement des pays : UNE seule demande par ouverture.
  // (Avant : l'effet relançait fetchPays tant que la liste restait vide → boucle infinie
  //  quand l'API renvoyait une liste vide ou une erreur.)
  const demande = useRef(false);
  useEffect(() => {
    if (demande.current) return;
    demande.current = true;
    // Toujours redemandé à l'ouverture : un pays ajouté entre-temps apparaît sans recharger la page
    dispatch(fetchPays());
  }, [dispatch]);

  const fermer = () => { if (!creating) onClose(); };
  useEscapeKey(true, fermer);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ville.trim()) { setError('La ville est requise'); return; }
    if (!paysId) { setError('Veuillez sélectionner un pays'); return; }

    const resultAction = await dispatch(createDestination({ ville: ville.trim(), paysId }));
    if (createDestination.fulfilled.match(resultAction)) {
      onCreated?.(resultAction.payload);
      onClose();
    } else {
      setError((resultAction.payload as string) || 'Erreur lors de la création de la destination');
    }
  };

  const paysTries = [...paysList].sort((a, b) => a.pays.localeCompare(b.pays, 'fr'));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={fermer}>
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Nouvelle destination</h2>
            <p className="mt-0.5 text-xs text-slate-500">Ville de destination rattachée à un pays.</p>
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
              <label className="mb-1 block text-xs text-slate-500">Pays <span className="text-red-500">*</span></label>
              {paysLoading && paysList.length === 0 ? (
                <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-tableau text-slate-400">Chargement des pays…</div>
              ) : paysList.length === 0 ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-tableau text-amber-800">
                  <span>{paysError ? 'Les pays n\'ont pas pu être chargés.' : 'Aucun pays : créez-en un d\'abord.'}</span>
                  <button type="button" onClick={() => dispatch(fetchPays())}
                    className="shrink-0 rounded-md border border-amber-300 bg-white px-2 py-1 text-xs font-medium hover:bg-amber-100">
                    Réessayer
                  </button>
                </div>
              ) : (
                <select value={paysId} onChange={(e) => { setPaysId(e.target.value); setError(null); }} className={champCls} required>
                  <option value="">— Sélectionner un pays —</option>
                  {paysTries.map((p) => <option key={p.id} value={p.id}>{p.pays}</option>)}
                </select>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">Ville <span className="text-red-500">*</span></label>
              <input type="text" value={ville} autoFocus
                onChange={(e) => { setVille(e.target.value); setError(null); }}
                className={champCls} placeholder="Ex. : Paris, Dubaï, Tokyo…" required />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={fermer} disabled={creating}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              Annuler
            </button>
            <button type="submit" disabled={creating || paysList.length === 0}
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

export default function DestinationModal({ isOpen, ...props }: DestinationModalProps) {
  if (!isOpen) return null;
  return <ContenuDestination {...props} />;
}
