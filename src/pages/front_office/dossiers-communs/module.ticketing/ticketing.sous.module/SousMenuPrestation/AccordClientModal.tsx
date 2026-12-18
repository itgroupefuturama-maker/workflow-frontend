// « Accord du client » (ordre du 2026-12-11) : après l'envoi de la réservation, l'agent note les lignes que le client
// accepte (preuve facultative : capture WhatsApp, e-mail). Seules ces lignes peuvent ensuite partir à Odoo.
// Aller-retour et lignes d'un package avancent ensemble (refus RETOUR_INCOMPLET / GROUPE_PACKAGE_INCOMPLET).
import { useState, type FormEvent } from 'react';
import { useDispatch } from 'react-redux';
import { CheckCircle2 } from 'lucide-react';
import type { AppDispatch } from '../../../../../../app/store';
import { accorderClient, type BilletEntete, type BilletLigne } from '../../../../../../app/front_office/billetSlice';
import { ModalAdmin } from '../../../../../../components/admin';
import { ChampPreuves } from '../../../../../../components/ui/Preuve';
import { toast } from '../../../../../../components/Toast/toast';

export default function AccordClientModal({ reservation, lignes, onFermer, onAccorde }: {
  reservation: BilletEntete;
  /** Lignes envoyées au client, en attente de son accord */
  lignes: BilletLigne[];
  onFermer: () => void;
  onAccorde: () => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const [coches, setCoches] = useState<Set<string>>(() => new Set(lignes.map((l) => l.id)));
  const [preuves, setPreuves] = useState<File[]>([]);
  const [enCours, setEnCours] = useState(false);

  // Aller et retour se cochent ensemble
  const liees = (l: BilletLigne) => lignes.filter((x) => x.id === l.id
    || x.id === l.billetLigneRetourId || x.billetLigneRetourId === l.id
    || x.id === l.billetLigneAllerId || x.billetLigneAllerId === l.id).map((x) => x.id);
  const basculer = (l: BilletLigne) => setCoches((prev) => {
    const n = new Set(prev);
    const ids = liees(l);
    if (n.has(l.id)) ids.forEach((id) => n.delete(id)); else ids.forEach((id) => n.add(id));
    return n;
  });

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (coches.size === 0) { toast.warning('Cochez les lignes acceptées par le client.'); return; }
    setEnCours(true);
    try {
      const res = await dispatch(accorderClient({ billetId: reservation.id, billetLigneIds: [...coches], preuves }));
      if (accorderClient.rejected.match(res)) {
        const lignesManquantes = res.payload?.lignes ?? [];
        if (lignesManquantes.length) setCoches((prev) => new Set([...prev, ...lignesManquantes]));
        toast.error(`${res.payload?.message ?? "L'accord du client n'a pas été enregistré"}${lignesManquantes.length ? ' Les lignes manquantes ont été cochées.' : ''}`, 'Accord du client');
        return;
      }
      toast.success(`${coches.size} ligne${coches.size > 1 ? 's' : ''} acceptée${coches.size > 1 ? 's' : ''} par le client : envoyez-les maintenant à Odoo (Gérer → « Envoyer à Odoo »).`);
      onAccorde();
    } finally {
      setEnCours(false);
    }
  };

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours} largeur="max-w-xl"
      titre={`Accord du client — ${reservation.numeroBillet}`} sousTitre="Lignes que le client a acceptées"
      icone={<CheckCircle2 size={16} aria-hidden="true" />}
      libelleValider={`Noter l'accord${coches.size ? ` (${coches.size})` : ''}`}>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {lignes.map((l) => (
          <li key={l.id}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
              <input type="checkbox" checked={coches.has(l.id)} onChange={() => basculer(l)} className="h-4 w-4 accent-emerald-600" />
              <span className="font-mono font-semibold text-slate-800">{l.referenceLine}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-slate-500">
                {l.prospectionLigne?.fournisseur?.libelle ?? ''} · {l.prospectionLigne?.numeroVol ?? ''} {l.prospectionLigne?.itineraire ?? ''}
                {l.billetLigneAllerId ? ' · retour' : ''}
              </span>
              {l.reservation && <span className="font-mono text-2xs text-slate-400">PNR {l.reservation}</span>}
            </label>
          </li>
        ))}
      </ul>
      <div>
        <p className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">
          Preuves de l'accord (facultatives{preuves.length ? ` · ${preuves.length} fichier${preuves.length > 1 ? 's' : ''}` : ''})
        </p>
        <ChampPreuves libelleErreur="La preuve" placeholder="Captures WhatsApp, e-mails du client… (plusieurs fichiers possibles)"
          files={preuves} onChange={setPreuves} onErreur={(m) => toast.error(m)} />
      </div>
      <p className="text-2xs text-slate-500">
        Les lignes non cochées restent « envoyées au client ». Une ligne modifiée ensuite repart à « Confirmée » : il faudra la renvoyer au client.
      </p>
    </ModalAdmin>
  );
}
