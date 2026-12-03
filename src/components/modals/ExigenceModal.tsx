// src/components/modals/ExigenceModal.tsx
import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { createExigence } from '../../app/front_office/parametre_ticketing/exigenceSlice';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface ExigenceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const useAppDispatch = () => useDispatch<AppDispatch>();

// Suggestions proposées en plus des valeurs déjà utilisées
const TYPES_SUGGERES = ['Visa', 'Passeport', 'Vaccin', 'Test PCR', 'Assurance voyage', 'Autorisation de sortie'];
const PERIMETRES_SUGGERES = ['Tous', 'Schengen', 'Europe', 'Afrique', 'Asie', 'Amériques'];

const champCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200';
const norm = (v: string) => v.trim().toLowerCase();

/** Valeurs déjà utilisées + suggestions, sans doublon (casse ignorée) */
const fusion = (existants: string[], suggeres: string[]) => {
  const vus = new Set<string>();
  return [...existants, ...suggeres].filter((v) => {
    const k = norm(v);
    if (!k || vus.has(k)) return false;
    vus.add(k);
    return true;
  }).slice(0, 8);
};

/** Contenu monté à chaque ouverture : le formulaire repart vide */
function ContenuExigence({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch();
  const { creating, items } = useSelector((state: RootState) => state.exigence);

  const [type, setType] = useState('');
  const [description, setDescription] = useState('');
  const [perimetre, setPerimetre] = useState('');
  const [error, setError] = useState<string | null>(null);

  const typesProposes = useMemo(() => fusion(items.map((i) => i.type), TYPES_SUGGERES), [items]);
  const perimetresProposes = useMemo(() => fusion(items.map((i) => i.perimetre), PERIMETRES_SUGGERES), [items]);

  // Même type + même périmètre déjà présents dans le catalogue
  const doublon = !!type.trim() && !!perimetre.trim()
    && items.some((i) => norm(i.type) === norm(type) && norm(i.perimetre) === norm(perimetre));

  const fermer = () => { if (!creating) onClose(); };
  useEscapeKey(true, fermer);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!type.trim()) { setError('Le type est requis'); return; }
    if (!description.trim()) { setError('La description est requise'); return; }
    if (!perimetre.trim()) { setError('Le périmètre est requis'); return; }

    const resultAction = await dispatch(createExigence({
      type: type.trim(), description: description.trim(), perimetre: perimetre.trim(),
    }));
    if (createExigence.fulfilled.match(resultAction)) onClose();
    else setError((resultAction.payload as string) || "Erreur lors de la création de l'exigence");
  };

  const puces = (valeurs: string[], actuelle: string, choisir: (v: string) => void) => (
    <div className="mt-2 flex flex-wrap gap-1">
      {valeurs.map((v) => {
        const actif = norm(v) === norm(actuelle);
        return (
          <button key={v} type="button" onClick={() => { choisir(v); setError(null); }}
            className={`h-6 rounded-full border px-2 text-2xs font-medium transition-colors ${
              actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`}>
            {v}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={fermer}>
      <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Nouvelle exigence de voyage</h2>
            <p className="mt-0.5 text-xs text-slate-500">Document ou condition demandé au voyageur. Elle s'associe ensuite aux pays concernés.</p>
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
              <label className="mb-1 block text-xs text-slate-500">Type <span className="text-red-500">*</span></label>
              <input type="text" value={type} autoFocus
                onChange={(e) => { setType(e.target.value); setError(null); }}
                className={`${champCls} h-10`} placeholder="Ex. : Visa, Vaccin…" required />
              {puces(typesProposes, type, setType)}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs text-slate-500">Description <span className="text-red-500">*</span></label>
                <span className="text-2xs text-slate-400">{description.trim().length} caractères</span>
              </div>
              <textarea value={description} rows={3}
                onChange={(e) => { setDescription(e.target.value); setError(null); }}
                className={`${champCls} resize-none py-2 leading-relaxed`}
                placeholder="Ex. : Visa obligatoire pour les ressortissants malgaches, à demander 15 jours avant le départ." required />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-500">Périmètre <span className="text-red-500">*</span></label>
              <input type="text" value={perimetre}
                onChange={(e) => { setPerimetre(e.target.value); setError(null); }}
                className={`${champCls} h-10 ${doublon ? 'border-amber-300 ring-1 ring-amber-200' : ''}`}
                placeholder="Ex. : Schengen, Tous…" required />
              {puces(perimetresProposes, perimetre, setPerimetre)}
              {doublon && (
                <p className="mt-2 text-2xs text-amber-700">Une exigence « {type.trim()} » existe déjà pour ce périmètre.</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={fermer} disabled={creating}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              Annuler
            </button>
            <button type="submit" disabled={creating}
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

export default function ExigenceModal({ isOpen, onClose }: ExigenceModalProps) {
  if (!isOpen) return null;
  return <ContenuExigence onClose={onClose} />;
}
