// src/components/modals/EmissionBilletModal.tsx
// « Émettre » (en-tête) : simple confirmation. La référence BC client vient d'Odoo (vente validée) et ne change
// pas : elle est affichée, pas saisie. Saisie seulement si aucune référence n'est connue (anciens dossiers).
import { useState, type FormEvent } from 'react';
import { FiCheck } from 'react-icons/fi';
import { toast } from '../Toast/toast';
import ModalAdmin from '../admin/ModalAdmin';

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
  const referenceConnue = initialReference.trim();
  const [saisie, setSaisie] = useState('');
  const reference = referenceConnue || saisie.trim();
  // L'envoi à Odoo peut prendre jusqu'à ~10 s : boutons bloqués pendant ce temps
  const [submitting, setSubmitting] = useState(false);
  const nbPartent = recap?.partent.length ?? 0;

  const confirmer = async (e: FormEvent) => {
    e.preventDefault();
    if (!reference) {
      toast.warning('La référence BC client est obligatoire');
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm(reference);
      onClose();
    } catch (err) {
      // La fenêtre reste ouverte : « Confirmer » relance le même envoi (renvoi après un 502)
      toast.error(err instanceof Error ? err.message : "Échec de l'envoi à Odoo");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalAdmin
      ouvert={isOpen}
      titre="Confirmer l'émission"
      sousTitre="L'achat part à Odoo ; les billets passeront « émis » après sa validation."
      icone={<FiCheck size={16} aria-hidden="true" />}
      onFermer={onClose}
      onSubmit={confirmer}
      enCours={submitting}
      libelleValider={nbPartent ? `Émettre ${nbPartent} ligne${nbPartent > 1 ? 's' : ''}` : 'Émettre'}
      largeur="max-w-md"
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
        <dt className="text-slate-500">Référence BC client</dt>
        <dd className="font-mono font-semibold text-slate-900">
          {referenceConnue || (
            <input
              type="text"
              value={saisie}
              onChange={(e) => setSaisie(e.target.value.trimStart())}
              placeholder="Référence du bon de commande"
              disabled={submitting}
              autoFocus
              className="w-full rounded-md border border-slate-300 px-2 py-1 font-sans text-sm font-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          )}
        </dd>
        {referenceConnue && origineReference && (
          <dd className="col-span-2 -mt-1 text-2xs text-slate-500">
            {origineReference === 'ODOO' ? 'Renvoyée par Odoo à la validation de la vente.' : 'Celle du dernier envoi de l\'achat.'}
          </dd>
        )}
        <dt className="text-slate-500">Lignes émises</dt>
        <dd className="font-semibold text-slate-900">{nbPartent}</dd>
        {nbLignesDirectes > 0 && (<>
          <dt className="text-slate-500">Émission directe</dt>
          <dd className="font-semibold text-amber-700">{nbLignesDirectes} ligne{nbLignesDirectes > 1 ? 's' : ''}</dd>
        </>)}
      </dl>

      {recap && recap.partent.length > 0 && (
        <ul className="space-y-1 text-xs text-slate-700">
          {recap.partent.map((t) => (
            <li key={t} className="flex items-start gap-1.5"><FiCheck size={12} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />{t}</li>
          ))}
        </ul>
      )}
      {recap && recap.ignorees.length > 0 && (
        <div className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500">
          <p className="font-medium text-slate-600">Pas émises (billets pas encore saisis)</p>
          <ul className="mt-1 space-y-0.5">{recap.ignorees.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
    </ModalAdmin>
  );
}
