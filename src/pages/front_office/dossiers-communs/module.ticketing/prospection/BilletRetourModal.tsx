// Bouton « Billet retour » de l'en-tête du tableau : choix de la ligne aller, puis saisie du retour
// (POST /prospections/lignes/:ligneAllerId/retour — 2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md §2.1).
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Repeat } from 'lucide-react';
import { ModalAdmin } from '../../../../../components/admin';
import type { ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import { toast } from '../../../../../components/Toast/toast';
import { fmtAriary } from '../../../../../utils/format';
import ChampsRetour from './ChampsRetour';
import { conditionsTarifairesDeLigne } from './conditionsTarifaires';
import { raisonSansRetour, saisieRetourVide, useDureesRetourSuiventAller, validerSaisieRetour, versPayloadRetour, type SaisieRetour } from './retour';
import type { RetourPayload } from '../../../../../app/front_office/prospectionsLignesSlice';

// Même affichage que le tableau des lignes (Prospection.tsx, formatDateISO) : date et heure telles qu'enregistrées
const dateCourte = (iso?: string | null) => {
  if (!iso) return '—';
  const [date, heure] = iso.slice(0, 16).split('T');
  const [a, m, j] = date.split('-');
  return `${j}/${m}/${a} ${heure ?? ''}`.trim();
};

const totalClient = (l: ProspectionLigne) =>
  (Number(l.montantBilletClientAriary) || 0) + (Number(l.montantServiceClientAriary) || 0) + (Number(l.montantPenaliteClientAriary) || 0);

export default function BilletRetourModal({ ouvert, onFermer, lignes, onCreer }: {
  ouvert: boolean;
  onFermer: () => void;
  lignes: ProspectionLigne[];
  /** Rejette avec { message, code } en cas de refus du backend */
  onCreer: (ligneAllerId: string, retour: RetourPayload) => Promise<void>;
}) {
  const [allerId, setAllerId] = useState('');
  const [saisie, setSaisie] = useState<SaisieRetour>(saisieRetourVide());
  const [enCours, setEnCours] = useState(false);

  // Les lignes supprimées ou déjà retour ne sont pas proposées ; les autres refusées restent visibles, grisées
  const candidates = useMemo(
    () => lignes.filter((l) => l.status !== 'SUPPRIMER' && l.typeTrajet !== 'RETOUR' && !l.ligneAllerId),
    [lignes],
  );
  const aller = candidates.find((l) => l.id === allerId) ?? null;
  // Durées et aéroports (inversés) repris de l'aller choisi, modifiables
  useDureesRetourSuiventAller(aller, ouvert ? saisie : null, (maj) => setSaisie((r) => maj(r)));

  useEffect(() => {
    if (!ouvert) return;
    const possibles = candidates.filter((l) => !raisonSansRetour(l));
    setAllerId(possibles.length === 1 ? possibles[0].id : '');
    setSaisie(saisieRetourVide());
    setEnCours(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert]);

  const finAller = aller ? (aller.dateHeureArrive || aller.dateHeureDepart) : null;

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (!aller) { toast.error('Choisissez la ligne aller'); return; }
    if (!validerSaisieRetour(saisie, finAller, (m) => toast.error(m))) return;
    setEnCours(true);
    try {
      await onCreer(aller.id, versPayloadRetour(saisie));
      toast.success(`Retour de ${aller.numeroDosRef} créé`);
      onFermer();
    } catch (err) {
      const e2 = err as { message?: string; code?: string };
      toast.error(e2?.message || 'Erreur inconnue', 'Retour non créé');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <ModalAdmin ouvert={ouvert} onFermer={onFermer} onSubmit={valider} enCours={enCours}
      titre="Billet retour" sousTitre="Le prix de l'aller couvre l'aller-retour : le retour ne s'ajoute pas au total"
      icone={<Repeat size={16} aria-hidden="true" />} libelleValider="Créer le retour" largeur="max-w-5xl">
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-800">1. Ligne aller</h3>
        {candidates.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
            Aucune ligne ne peut recevoir de retour.
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-2xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 px-3 py-2" />
                  <th className="px-3 py-2 text-left">Ligne</th>
                  <th className="px-3 py-2 text-left">Vol</th>
                  <th className="px-3 py-2 text-left">Trajet</th>
                  <th className="px-3 py-2 text-left">Départ</th>
                  <th className="px-3 py-2 text-right">Prix client</th>
                  <th className="px-3 py-2 text-left" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidates.map((l) => {
                  const raison = raisonSansRetour(l);
                  const choisie = l.id === allerId;
                  return (
                    <tr key={l.id} onClick={() => !raison && !enCours && setAllerId(l.id)}
                      className={raison ? 'text-slate-400' : `cursor-pointer ${choisie ? 'bg-indigo-50/60' : 'hover:bg-slate-50'}`}>
                      <td className="px-3 py-2 text-center">
                        <input type="radio" name="ligne-aller" checked={choisie} disabled={!!raison || enCours}
                          onChange={() => setAllerId(l.id)} aria-label={`Aller ${l.numeroDosRef}`}
                          className="h-4 w-4 text-indigo-600 disabled:opacity-40" />
                      </td>
                      <td className="px-3 py-2 font-medium">{l.numeroDosRef || '—'}</td>
                      <td className="px-3 py-2">{l.numeroVol || '—'}</td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          {l.departVoyage?.ville || '—'} <ArrowRight size={12} aria-hidden="true" /> {l.destinationVoyage?.ville || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{dateCourte(l.dateHeureDepart)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmtAriary(totalClient(l))}</td>
                      <td className="px-3 py-2 text-xs">{raison}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {aller && (
        <section className="border-t border-slate-200 pt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-800">2. Retour de {aller.numeroDosRef}</h3>
          <ChampsRetour value={saisie} onChange={setSaisie} disabled={enCours} finAller={finAller}
            changementAvion={!!aller.changementAvion}
            classeAller={aller.classe} typePassagerAller={aller.typePassager}
            servicesAller={(aller.serviceProspectionLigne ?? []).map((s) => ({ serviceSpecifiqueId: s.serviceSpecifiqueId, valeur: s.valeur }))}
            conditionsAller={conditionsTarifairesDeLigne(aller)}
            trajet={{
              villeDepart: aller.destinationVoyage?.ville,
              villeArrivee: aller.departVoyage?.ville,
              villeDepartId: aller.destinationId,
              villeArriveeId: aller.departId,
            }} />
          <p className="mt-3 text-xs text-slate-500">
            Prix aller-retour : <span className="font-semibold tabular-nums text-slate-700">{fmtAriary(totalClient(aller), true)}</span> (celui de {aller.numeroDosRef}).
          </p>
        </section>
      )}
    </ModalAdmin>
  );
}
