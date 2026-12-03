// CorrectionLigneModal.tsx
//
// Fenêtre unique pour les corrections restreintes (BACKEND_RESTRICTION_CORRECTIONS.md) :
// - « motif »   : correction directe autorisée → motif obligatoire avant d'ouvrir la saisie ;
// - « demande » : correction directe impossible → demande à un administrateur ;
// - « traiter » : administrateur → approuver (ouvre 1 h de correction à l'agent) ou refuser.

import { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import type { BilletLigne } from '../../../../../../app/front_office/billetSlice';
import { useEscapeKey } from '../../../../../../hooks/useEscapeKey';
import { toast } from '../../../../../../components/Toast/toast';
import {
  MOTIF_MIN,
  creerDemandeCorrection,
  traiterDemandeCorrection,
  type EtatCorrection,
  type TypeCorrection,
} from './utils/correctionLigne';

export type ModeFenetreCorrection = 'motif' | 'demande' | 'traiter';

interface Props {
  mode: ModeFenetreCorrection;
  ligne: BilletLigne;
  type: TypeCorrection;
  etat?: EtatCorrection;
  /** mode « motif » : motif validé → ouvrir la saisie */
  onMotif?: (motif: string) => void;
  /** modes « demande » / « traiter » : action enregistrée → recharger le billet */
  onFait?: () => void;
  onClose: () => void;
}

const LIBELLE_TYPE: Record<TypeCorrection, string> = {
  RESERVATION: 'la réservation',
  NUMEROS_BILLET: 'les numéros de billet',
};

export default function CorrectionLigneModal({ mode, ligne, type, etat, onMotif, onFait, onClose }: Props) {
  useEscapeKey(true, onClose);
  const [motif, setMotif] = useState('');
  const [changements, setChangements] = useState('');
  const [commentaire, setCommentaire] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const demande = ligne.demandeCorrection;

  const motifOk = motif.trim().length >= MOTIF_MIN;
  const champ = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-500/10';

  const envoyerDemande = async () => {
    if (!motifOk || !changements.trim()) return;
    setEnvoi(true);
    try {
      await creerDemandeCorrection(ligne.id, { type, motif: motif.trim(), changementsDemandes: changements.trim() });
      toast.success('Demande de correction envoyée aux administrateurs');
      onFait?.();
      onClose();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setEnvoi(false);
    }
  };

  const traiter = async (decision: 'APPROUVEE' | 'REFUSEE') => {
    if (!demande) return;
    if (decision === 'REFUSEE' && !commentaire.trim()) {
      toast.warning('Indiquez la raison du refus');
      return;
    }
    setEnvoi(true);
    try {
      await traiterDemandeCorrection(demande.id, { decision, commentaireAdmin: commentaire.trim() || undefined });
      toast.success(decision === 'APPROUVEE' ? "Demande approuvée : l'agent a 1 h pour corriger" : 'Demande refusée');
      onFait?.();
      onClose();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setEnvoi(false);
    }
  };

  const titre = mode === 'motif' ? `Corriger ${LIBELLE_TYPE[type]}`
    : mode === 'demande' ? 'Demander une correction'
    : 'Demande de correction';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={titre}
        className="w-full max-w-md overflow-hidden rounded-lg bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              {mode === 'traiter' ? <ShieldCheck size={16} className="text-slate-500" /> : <Lock size={15} className="text-slate-500" />}
              {titre}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Ligne <span className="font-mono">{ligne.referenceLine}</span>
              {ligne.numeroDosRef && <> · <span className="font-mono">{ligne.numeroDosRef}</span></>}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {etat && mode !== 'traiter' && (
            <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">{etat.raison}</p>
          )}

          {mode === 'traiter' && demande && (
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-slate-400">Demandée par</dt>
                <dd className="text-slate-800">
                  {demande.demandeePar ? `${demande.demandeePar.prenom} ${demande.demandeePar.nom}` : '—'}
                  <span className="text-slate-400"> · {new Date(demande.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Concerne</dt>
                <dd className="text-slate-800">{demande.type === 'RESERVATION' ? 'La réservation' : 'Les numéros de billet'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Motif</dt>
                <dd className="whitespace-pre-wrap text-slate-800">{demande.motif}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Changements demandés</dt>
                <dd className="whitespace-pre-wrap text-slate-800">{demande.changementsDemandes}</dd>
              </div>
            </dl>
          )}

          {mode !== 'traiter' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Motif de la correction <span className="text-red-500">*</span>
              </label>
              <textarea rows={3} value={motif} onChange={(e) => setMotif(e.target.value)} className={champ}
                placeholder="Ex. : erreur de saisie du n° de réservation communiqué par la compagnie" />
              <p className={`mt-1 text-2xs ${motifOk ? 'text-slate-400' : 'text-amber-700'}`}>
                {MOTIF_MIN} caractères minimum · enregistré dans l'historique de la ligne
              </p>
            </div>
          )}

          {mode === 'demande' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Que faut-il modifier ? <span className="text-red-500">*</span>
              </label>
              <textarea rows={3} value={changements} onChange={(e) => setChangements(e.target.value)} className={champ}
                placeholder="Ex. : n° de réservation RES123 → RES132" />
            </div>
          )}

          {mode === 'traiter' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Commentaire (obligatoire en cas de refus)</label>
              <textarea rows={2} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} className={champ} />
              <p className="mt-1 text-2xs text-slate-400">Approuver ouvre une fenêtre d'1 heure pendant laquelle l'agent peut corriger.</p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" onClick={onClose} disabled={envoi}
            className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            Annuler
          </button>
          {mode === 'motif' && (
            <button type="button" disabled={!motifOk} onClick={() => { onMotif?.(motif.trim()); onClose(); }}
              className="h-9 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
              Continuer
            </button>
          )}
          {mode === 'demande' && (
            <button type="button" disabled={!motifOk || !changements.trim() || envoi} onClick={envoyerDemande}
              className="h-9 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
              {envoi ? 'Envoi…' : 'Envoyer la demande'}
            </button>
          )}
          {mode === 'traiter' && (
            <>
              <button type="button" disabled={envoi} onClick={() => traiter('REFUSEE')}
                className="h-9 rounded-md border border-red-200 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-40">
                Refuser
              </button>
              <button type="button" disabled={envoi} onClick={() => traiter('APPROUVEE')}
                className="h-9 rounded-md bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-40">
                Approuver
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
