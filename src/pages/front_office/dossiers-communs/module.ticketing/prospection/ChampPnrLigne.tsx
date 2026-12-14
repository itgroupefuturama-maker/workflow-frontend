// N° de réservation (PNR) de la compagnie saisi dès le devis, ligne par ligne. Enregistré à la sortie du champ
// (ou Entrée) ; repris à la confirmation de la ligne dans l'onglet Réservation.
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { modifierNumeroReservationLigne } from '../../../../../app/front_office/prospectionLigneApi';
import { messageErreurApi } from '../../../../../components/modals/commissionEntete';
import { toast } from '../../../../../components/Toast/toast';

export default function ChampPnrLigne({ ligneId, valeur, onEnregistre, disabled }: {
  ligneId: string;
  valeur?: string | null;
  onEnregistre?: () => void;
  disabled?: boolean;
}) {
  const [saisie, setSaisie] = useState(valeur ?? '');
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'ok'>('repos');
  useEffect(() => { setSaisie(valeur ?? ''); }, [valeur]);

  const enregistrer = async () => {
    const v = saisie.trim().toUpperCase();
    if (v === (valeur ?? '') || etat === 'envoi') return;
    setEtat('envoi');
    try {
      await modifierNumeroReservationLigne(ligneId, v);
      setSaisie(v);
      setEtat('ok');
      onEnregistre?.();
      setTimeout(() => setEtat('repos'), 1500);
    } catch (err) {
      setEtat('repos');
      toast.error(messageErreurApi(err, 'Le n° de réservation n’a pas été enregistré'), 'N° de réservation');
    }
  };

  return (
    <label className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      <span className="text-2xs font-medium text-slate-500">PNR</span>
      <input value={saisie} disabled={disabled || etat === 'envoi'} placeholder="à saisir" maxLength={20}
        onChange={(e) => setSaisie(e.target.value)} onBlur={() => void enregistrer()}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }}
        aria-label="N° de réservation (PNR)"
        className="h-7 w-24 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15" />
      {etat === 'ok' && <Check size={13} className="text-emerald-600" aria-label="Enregistré" />}
    </label>
  );
}
