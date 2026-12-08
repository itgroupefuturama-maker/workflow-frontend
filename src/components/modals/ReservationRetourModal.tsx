// Réservation du RETOUR d'un aller-retour : tout est repris de la ligne aller déjà réservée
// (passagers, préférences de services, devise, taux) ; l'agent ne saisit que le n° de réservation.
// Le prix du retour est figé à 0 par le backend (2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md §5).
// Le backend recopie lui-même de l'aller les passagers, préférences, devise, taux, nombre et preuves
// (2026-12-08_RESERVATION_RETOUR_REPONSE.md) : le minimum à envoyer est le n° de réservation.
import { useState, type FormEvent } from 'react';
import { toast } from '../Toast/toast';
import { ChampPreuve } from '../ui/Preuve';
import { useSelector } from 'react-redux';
import { Repeat } from 'lucide-react';
import { ModalAdmin, ChampAdmin, inputAdmin } from '../admin';
import type { BilletLigne, ReservationPayload } from '../../app/front_office/billetSlice';
import { selectServicesByType } from '../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';

type BilletPassager = BilletLigne['billet'][number];

const nomPassager = (b: BilletPassager) =>
  `${b.clientbeneficiaireInfo?.prenom || ''} ${b.clientbeneficiaireInfo?.nom || ''}`.trim() || 'Passager inconnu';

export default function ReservationRetourModal({ isOpen, onClose, onSubmit, ligne, ligneAller, loading = false }: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ReservationPayload) => void;
  /** Ligne billet du retour */
  ligne: BilletLigne;
  /** Ligne billet de l'aller (déjà réservée) */
  ligneAller: BilletLigne;
  loading?: boolean;
}) {
  // Modification d'une réservation de retour : on part des passagers du retour lui-même
  const estModification = ligne.statut === 'FAIT';
  const source = estModification && (ligne.billet?.length ?? 0) > 0 ? ligne : ligneAller;
  const passagers = source.billet ?? [];
  const [reservation, setReservation] = useState(estModification ? ligne.reservation || '' : '');
  // Preuves : reprises de l'aller par le backend ; à joindre à la main seulement si l'aller n'en a pas (anciennes lignes)
  const preuvesObligatoires = !estModification;
  const [preuveClient, setPreuveClient] = useState<File | null>(null);
  const [preuveResa, setPreuveResa] = useState<File | null>(null);
  const manqueClientAller = preuvesObligatoires && !ligneAller.preuveAcceptationClient;
  const manqueResaAller = preuvesObligatoires && !ligneAller.preuveResa;

  // Le billet garde les préférences en libellés ; l'API attend des ids
  const services = useSelector(selectServicesByType('TICKET'));
  const prefsParLibelle = new Map(services.flatMap((s) => s.servicePreference ?? []).map((p) => [p.preference, p.id]));
  const idsPreferences = (b: BilletPassager) =>
    (b.servicePreference ?? []).map((l) => prefsParLibelle.get(l)).filter((id): id is string => !!id);

  const devise = ligneAller.devise || ligneAller.prospectionLigne?.devise || 'EUR';
  const taux = Number(ligneAller.resaTauxEchange) || Number(ligneAller.prospectionLigne?.tauxEchange) || 0;
  const p = ligne.prospectionLigne;

  const valider = (e: FormEvent) => {
    e.preventDefault();
    if (!reservation.trim() || loading) return;
    if (manqueClientAller && !preuveClient) { toast.error("L'aller n'a pas de preuve d'acceptation du client : joignez-la"); return; }
    if (manqueResaAller && !preuveResa) { toast.error("L'aller n'a pas de capture de réservation : joignez-la"); return; }
    onSubmit({
      // Seulement si l'aller n'en a pas ; sinon le backend reprend celles de l'aller
      preuveAcceptationClient: preuveClient,
      preuveResa,
      // Ignorés par le backend pour un retour (recopiés de l'aller) : envoyés pour garder la forme habituelle
      passagers: passagers.map((b) => ({
        clientbeneficiaireInfoId: b.clientbeneficiaireInfo?.id ?? b.clientbeneficiaireInfoId,
        clientBeneficiaireId: b.clientbeneficiaireInfo?.clientbeneficiaireId,
        servicePreferenceIds: idsPreferences(b),
      })),
      nombre: passagers.length,
      reservation: reservation.trim(),
      // Prix du retour : compris dans l'aller (figé à 0 côté serveur)
      puResaBilletCompagnieDevise: 0,
      puResaServiceCompagnieDevise: 0,
      puResaPenaliteCompagnieDevise: 0,
      devise,
      resaTauxEchange: taux,
    });
  };

  return (
    <ModalAdmin ouvert={isOpen} onFermer={onClose} onSubmit={valider} enCours={loading}
      titre={`${estModification ? 'Modifier la réservation' : 'Réservation'} du retour ${ligne.referenceLine}`}
      sousTitre={`Repris de l'aller ${ligneAller.referenceLine} : passagers, préférences, devise et taux`}
      icone={<Repeat size={16} aria-hidden="true" />} libelleValider="Réserver le retour" largeur="max-w-xl">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm">
        <dt className="text-slate-500">Vol retour</dt>
        <dd className="font-medium text-slate-800">
          {p?.numeroVol || '—'} · {p?.aeroportDepart || '—'} → {p?.aeroportArrivee || '—'}
        </dd>
        <dt className="text-slate-500">Réservation de l'aller</dt>
        <dd className="font-medium text-slate-800">{ligneAller.reservation || '—'}</dd>
        <dt className="text-slate-500">Devise et taux</dt>
        <dd className="font-medium tabular-nums text-slate-800">{devise} à {taux.toLocaleString('fr-FR')} Ar</dd>
        <dt className="text-slate-500">Prix</dt>
        <dd className="font-medium text-slate-800">Compris dans l'aller {ligneAller.referenceLine}</dd>
        {preuvesObligatoires && (<>
          <dt className="text-slate-500">Preuves</dt>
          <dd className="font-medium text-slate-800">
            {manqueClientAller || manqueResaAller ? 'À joindre ci-dessous' : `Celles de l'aller ${ligneAller.referenceLine}`}
          </dd>
        </>)}
      </dl>

      <div>
        <p className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">
          Passagers ({passagers.length})
        </p>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {passagers.map((b, i) => (
            <li key={b.id} className="flex items-center gap-3 px-3 py-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-2xs font-semibold text-white">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-slate-900">{nomPassager(b)}</span>
              {(b.servicePreference?.length ?? 0) > 0 && (
                <span className="truncate text-xs text-slate-500">{b.servicePreference.join(', ')}</span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {manqueClientAller && (
        <div className="flex flex-col gap-1">
          <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Preuve d'acceptation du client<span className="text-red-500"> *</span></span>
          <span className="text-2xs text-slate-400">L'aller n'en a pas : WhatsApp, e-mail, bon signé…</span>
          <ChampPreuve libelleErreur="La preuve d'acceptation du client" placeholder="Choisir la preuve du client"
            file={preuveClient} onChange={setPreuveClient} onErreur={(m) => toast.error(m)} />
        </div>
      )}
      {manqueResaAller && (
        <div className="flex flex-col gap-1">
          <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Capture du n° de réservation<span className="text-red-500"> *</span></span>
          <span className="text-2xs text-slate-400">L'aller n'en a pas : écran de la plateforme de la compagnie</span>
          <ChampPreuve libelleErreur="La capture du n° de réservation" placeholder="Choisir la capture"
            file={preuveResa} onChange={setPreuveResa} onErreur={(m) => toast.error(m)} />
        </div>
      )}

      <ChampAdmin libelle="N° de réservation du retour" requis>
        <input type="text" value={reservation} onChange={(e) => setReservation(e.target.value)} autoFocus
          placeholder={ligneAller.reservation || 'RES-2026-002'} className={inputAdmin} />
      </ChampAdmin>
    </ModalAdmin>
  );
}
