// src/components/modals/EmissionBilletModal.tsx
import {useState } from 'react';
import { toast } from '../Toast/toast';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface EmissionBilletModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reference: string) => Promise<void>;
  initialReference?: string;
  /** D'où vient la référence pré-remplie : renvoyée par Odoo (vente validée) ou déjà envoyée (renvoi) */
  origineReference?: 'ODOO' | 'ENVOYEE' | null;
  /** Lignes marquées « émission directe » envoyées avec cet achat (resumeLignes.aEmettreDirect) */
  nbLignesDirectes?: number;
  /** Récapitulatif avant l'envoi : lignes qui partent (billets saisis) et lignes ignorées (billets à saisir) */
  recap?: { partent: string[]; ignorees: string[] };
}

export default function EmissionBilletModal({
  isOpen,
  onClose,
  onConfirm,
  initialReference = '',
  origineReference = null,
  nbLignesDirectes = 0,
  recap,
}: EmissionBilletModalProps) {
  const [reference, setReference] = useState(initialReference);
  // L'envoi à Odoo peut prendre jusqu'à ~10 s : boutons bloqués pendant ce temps
  const [submitting, setSubmitting] = useState(false);

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!reference.trim()) {
      toast.warning('La référence BC client est obligatoire');
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm(reference.trim());
      setReference('');
      onClose();
    } catch (err) {
      // La modal reste ouverte : « Confirmer » relance le même envoi (renvoi après un 502)
      toast.error(err instanceof Error ? err.message : "Échec de l'envoi à Odoo");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-2xl">
        <h3 className="text-lg font-semibold mb-1">Valider l'émission</h3>
        <p className="text-sm text-slate-500 mb-4">
          L'achat est envoyé à Odoo. Le billet passera « émis » quand Odoo l'aura validé.
        </p>
        {recap && (
          <div className="mb-4 space-y-2 text-xs">
            <div className="rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-900">
              <p className="font-semibold">{recap.partent.length} ligne{recap.partent.length > 1 ? 's' : ''} envoyée{recap.partent.length > 1 ? 's' : ''} à Odoo</p>
              <ul className="mt-1 space-y-0.5">{recap.partent.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            {recap.ignorees.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600">
                <p className="font-semibold">Pas envoyées (billets pas encore saisis)</p>
                <ul className="mt-1 space-y-0.5">{recap.ignorees.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            )}
          </div>
        )}
        {nbLignesDirectes > 0 && (
          <p className="-mt-2 mb-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Dont {nbLignesDirectes} ligne{nbLignesDirectes > 1 ? 's' : ''} en émission directe : Odoo {nbLignesDirectes > 1 ? 'les' : 'la'} traitera comme telle{nbLignesDirectes > 1 ? 's' : ''}.
          </p>
        )}

        <label className="block text-sm font-medium text-slate-700 mb-2">
          Référence BC client <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={reference}
          onChange={(e) => setReference(e.target.value.trimStart())}
          placeholder="Référence du bon de commande client"
          disabled={submitting}
          className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          autoFocus
        />
        {origineReference && reference === initialReference && (
          <p className="mt-1.5 text-xs text-slate-500">
            {origineReference === 'ODOO'
              ? 'Pré-remplie avec la référence renvoyée par Odoo à la validation de la vente. Modifiable si besoin.'
              : 'Pré-remplie avec la référence du dernier envoi de l\'achat.'}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => {
              setReference('');
              onClose();
            }}
            disabled={submitting}
            className="px-5 py-2.5 text-slate-600 hover:bg-slate-100 rounded-lg disabled:opacity-50"
          >
            Annuler
          </button>

          <button
            onClick={handleSubmit}
            disabled={!reference.trim() || submitting}
            className={`px-5 py-2.5 rounded-lg text-white font-medium flex items-center gap-2 ${
              reference.trim() && !submitting
                ? 'bg-indigo-600 hover:bg-indigo-700'
                : 'bg-indigo-300 cursor-not-allowed'
            }`}
          >
            {submitting && (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            )}
            {submitting ? 'Envoi à Odoo…' : 'Envoyer à Odoo'}
          </button>
        </div>
      </div>
    </div>
  );
}