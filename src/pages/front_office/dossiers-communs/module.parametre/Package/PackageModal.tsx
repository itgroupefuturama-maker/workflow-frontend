// Création / modification d'un package (code, libellé, description) — FRONTEND_PROMPT_PACKAGE_BILLET_LOT1.md §2
// Les articles se gèrent ensuite dans le détail du package.
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { FiX } from 'react-icons/fi';
import type { AppDispatch } from '../../../../../app/store';
import { createPackage, updatePackage, type Package } from '../../../../../app/front_office/parametre_ticketing/packageSlice';
import { useEscapeKey } from '../../../../../hooks/useEscapeKey';
import { toast } from '../../../../../components/Toast/toast';

const champCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200';

interface Props {
  editing: Package | null;
  onClose: () => void;
  /** Package créé ou modifié (pour le sélectionner dans la liste) */
  onSaved: (p: Package) => void;
}

/** À monter seulement quand la modale est ouverte : l'état part du package édité */
export default function PackageModal({ editing, onClose, onSaved }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const [code, setCode] = useState(editing?.code ?? '');
  const [libelle, setLibelle] = useState(editing?.libelle ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fermer = () => { if (!saving) onClose(); };
  useEscapeKey(true, fermer);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !libelle.trim()) { setError('Le code et le libellé sont obligatoires.'); return; }
    setSaving(true);
    setError(null);
    const desc = description.trim() || null;
    const res = editing
      ? await dispatch(updatePackage({ id: editing.id, code: code.trim(), libelle: libelle.trim(), description: desc }))
      : await dispatch(createPackage({ code: code.trim(), libelle: libelle.trim(), description: desc }));
    setSaving(false);
    if (createPackage.fulfilled.match(res) || updatePackage.fulfilled.match(res)) {
      toast.success(editing ? 'Package modifié' : 'Package créé : ajoutez maintenant ses articles');
      onSaved(res.payload);
      onClose();
    } else {
      setError((res.payload as string) || "Erreur lors de l'enregistrement du package");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={fermer}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{editing ? `Modifier le package ${editing.code}` : 'Nouveau package'}</h2>
            <p className="mt-0.5 text-xs text-slate-500">Raccourci qui crée en une fois les billets et services d'un dossier (ex. EVASAN).</p>
          </div>
          <button type="button" onClick={fermer} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-4">
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-tableau text-red-700">{error}</div>}
            <div className="grid grid-cols-[140px_1fr] gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Code <span className="text-red-500">*</span></label>
                <input type="text" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="EVASAN"
                  className={`${champCls} font-mono`} required />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Libellé <span className="text-red-500">*</span></label>
                <input type="text" value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Évacuation sanitaire"
                  className={champCls} required />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Description <span className="text-slate-400">(facultatif)</span></label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
                placeholder="Bénéficiaire, médecin, accompagnateur, civière et oxygène"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200" />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
            <button type="button" onClick={fermer} disabled={saving}
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">Annuler</button>
            <button type="submit" disabled={saving}
              className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
              {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer le package'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
