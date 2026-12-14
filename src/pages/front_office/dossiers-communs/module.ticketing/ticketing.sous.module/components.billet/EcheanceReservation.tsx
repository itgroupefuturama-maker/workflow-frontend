// Échéance de la réservation (date limite d'émission de la compagnie), sous le PNR : rouge une fois passée,
// orange dans les 48 h. Rien sur une ligne déjà émise.
// Modifiable sur place (`ligneId`) : PATCH …/echeance, sans faire reculer l'étape (2026-12-12 §2).
import { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { modifierEcheanceLigne } from '../../../../../../app/front_office/billetSlice';
import { messageErreurApi } from '../../../../../../components/modals/commissionEntete';
import { toast } from '../../../../../../components/Toast/toast';
import { versDatetimeLocal } from '../../../../../../components/rappel/rappel';

export default function EcheanceReservation({ date, emise, ligneId, onModifiee }: {
  date?: string | null;
  emise?: boolean;
  /** Ligne (l'aller pour un aller-retour) : rend l'échéance modifiable */
  ligneId?: string;
  onModifiee?: () => void;
}) {
  const [edition, setEdition] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  if (emise) return null;
  const d = date ? new Date(date) : null;
  const valide = d && !Number.isNaN(d.getTime());

  const enregistrer = async (valeur: string) => {
    if (!ligneId || enCours) return;
    setEnCours(true);
    try {
      await modifierEcheanceLigne(ligneId, valeur ? new Date(valeur).toISOString() : '');
      toast.success(valeur ? 'Échéance enregistrée' : 'Échéance effacée');
      setEdition(null);
      onModifiee?.();
    } catch (err) {
      toast.error(messageErreurApi(err, "L'échéance n'a pas été enregistrée"), 'Échéance');
    } finally {
      setEnCours(false);
    }
  };

  if (edition !== null) {
    return (
      <span className="mt-1 flex items-center gap-1 font-sans" onClick={(e) => e.stopPropagation()}>
        <input type="datetime-local" value={edition} onChange={(e) => setEdition(e.target.value)} disabled={enCours} autoFocus
          aria-label="Échéance de la réservation"
          className="h-7 rounded-md border border-slate-200 px-1.5 text-2xs text-slate-800 outline-none focus:ring-2 focus:ring-indigo-200" />
        <button type="button" onClick={() => void enregistrer(edition)} disabled={enCours} aria-label="Enregistrer l'échéance"
          className="rounded p-1 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"><Check size={12} aria-hidden="true" /></button>
        <button type="button" onClick={() => setEdition(null)} disabled={enCours} aria-label="Annuler"
          className="rounded p-1 text-slate-500 hover:bg-slate-100"><X size={12} aria-hidden="true" /></button>
        {valide && (
          <button type="button" onClick={() => void enregistrer('')} disabled={enCours}
            className="text-2xs text-red-600 hover:underline">Effacer</button>
        )}
      </span>
    );
  }

  const crayon = ligneId && (
    <button type="button" onClick={(e) => { e.stopPropagation(); setEdition(valide ? versDatetimeLocal(d!) : ''); }}
      aria-label={valide ? "Modifier l'échéance" : 'Ajouter une échéance'} title="Échéance de la réservation (date limite d'émission)"
      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
      <Pencil size={10} aria-hidden="true" />
    </button>
  );

  if (!valide) {
    return ligneId ? (
      <button type="button" onClick={(e) => { e.stopPropagation(); setEdition(''); }}
        className="mt-0.5 block font-sans text-2xs text-slate-400 hover:text-indigo-700 hover:underline">+ Échéance</button>
    ) : null;
  }
  const reste = d!.getTime() - Date.now();
  const ton = reste < 0 ? 'text-red-600' : reste < 48 * 3600 * 1000 ? 'text-amber-700' : 'text-slate-500';
  return (
    <span className={`flex items-center gap-1 font-sans text-2xs ${ton}`} title="Date limite d'émission fixée par la compagnie">
      {reste < 0 ? 'Échue le ' : 'Échéance '}
      {d!.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
      {crayon}
    </span>
  );
}
