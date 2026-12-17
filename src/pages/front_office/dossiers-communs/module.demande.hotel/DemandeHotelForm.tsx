// Formulaire « Demander un hôtel » pour une ligne de billet : pré-rempli par le backend
// (ville, dates, passagers), complété par l'agent (note, tâches, priorité), puis envoyé à l'agent hôtel.
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiAlertTriangle, FiArrowRight, FiCheck, FiChevronDown, FiHome, FiInfo, FiLoader, FiPlus, FiSend, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../app/store';
import { fetchTypesChambre } from '../../../../app/front_office/parametre_hotel/typeChambreSlice';
import { useModulesColabs } from '../../../../hooks/useModulesColabs';
import { useEscapeKey } from '../../../../hooks/useEscapeKey';
import {
  creerDemandeHotel, depuisSaisieDate, ErreurDemandeHotel, nomPersonne, preremplirDemandeHotel, STATUT_DEMANDE_HOTEL,
  versSaisieDate, type DemandeHotel, type PreremplissageDemandeHotel, type PrioriteDemandeHotel,
} from '../../../../app/front_office/demandeHotel';

const TACHES_PAR_DEFAUT = ['Proposer 3 hôtels', "Vérifier les conditions d'annulation", 'Envoyer la proposition au client'];
const DEVISES = ['EUR', 'USD', 'MGA'];

const champ = 'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-tableau text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50';
// Tout est facultatif sauf la ligne : l'agent billetterie remplit ce qu'il sait, l'agent hôtel complète.
const Label = ({ children, aide }: { children: React.ReactNode; aide?: string }) => (
  <span className="mb-1 flex items-baseline justify-between gap-2 text-2xs font-medium text-slate-500">
    <span>{children}</span>
    <span className="font-normal text-slate-400">{aide ?? 'facultatif'}</span>
  </span>
);

// Valeur d'un champ datetime-local (« AAAA-MM-JJTHH:mm ») + 1 jour, même heure. '' si vide ou invalide.
const lendemain = (saisie: string) => {
  if (!saisie) return '';
  const d = new Date(saisie);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + 1);
  const n = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}T${n(d.getHours())}:${n(d.getMinutes())}`;
};

interface Props {
  billetLigneId: string;
  /** Client facturé du dossier : responsable hôtel suggéré si le module hôtel n'est pas actif */
  clientFactureId: string | null;
  onClose: () => void;
  onCree: (demande: DemandeHotel) => void;
  onOuvrirDemande: (id: string) => void;
}

export default function DemandeHotelForm({ billetLigneId, clientFactureId, onClose, onCree, onOuvrirDemande }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  useEscapeKey(true, onClose);
  const typesChambre = useSelector((s: RootState) => s.typeChambre.items);
  const { modules, responsableParDefaut } = useModulesColabs(clientFactureId);
  const moduleHotel = useMemo(
    () => modules.find((m) => /h[oô]tel/i.test(m.module?.nom ?? '') || /hotel/i.test(m.module?.code ?? '')),
    [modules],
  );

  useEffect(() => { if (!typesChambre.length) dispatch(fetchTypesChambre()); }, [dispatch, typesChambre.length]);

  // ── Pré-remplissage ──
  const [pre, setPre] = useState<PreremplissageDemandeHotel | null>(null);
  const [erreurPre, setErreurPre] = useState<string | null>(null);
  const [form, setForm] = useState({
    ville: '', pays: '', dateArrivee: '', dateDepart: '', nombrePersonnes: 1, nombreChambres: '', typeChambreId: '',
    budgetParNuit: '', devise: 'EUR', note: '', priorite: 'NORMALE' as PrioriteDemandeHotel,
  });
  const [taches, setTaches] = useState<string[]>(TACHES_PAR_DEFAUT);
  const [nouvelleTache, setNouvelleTache] = useState('');
  const [responsableChoisi, setResponsable] = useState<string | null>(null);
  const [precisions, setPrecisions] = useState(false);
  // Départ inconnu (pas de vol retour) : proposé par défaut au lendemain de l'arrivée, car la création
  // de la prospection hôtel en a besoin. Suit l'arrivée tant que l'agent ne l'a pas modifié.
  const [departParDefaut, setDepartParDefaut] = useState(false);
  const responsableHotelId = responsableChoisi ?? (moduleHotel ? responsableParDefaut(moduleHotel.id, { agentEnPremier: false }) : '');

  useEffect(() => {
    let annule = false;
    preremplirDemandeHotel(billetLigneId)
      .then((p) => {
        if (annule) return;
        setPre(p);
        const arrivee = versSaisieDate(p.dateArrivee);
        const depart = versSaisieDate(p.dateDepart) || lendemain(arrivee);
        setDepartParDefaut(!p.dateDepart && !!depart);
        setForm((f) => ({
          ...f,
          ville: p.ville ?? '', pays: p.pays ?? '',
          dateArrivee: arrivee, dateDepart: depart,
          nombrePersonnes: p.nombrePersonnes || 1,
        }));
      })
      .catch((e: ErreurDemandeHotel) => { if (!annule) setErreurPre(e.message); });
    return () => { annule = true; };
  }, [billetLigneId]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const nuits = useMemo(() => {
    if (!form.dateArrivee || !form.dateDepart) return null;
    const a = new Date(form.dateArrivee); const d = new Date(form.dateDepart);
    const j = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
    return Math.round((j(d) - j(a)) / 86_400_000);
  }, [form.dateArrivee, form.dateDepart]);
  const datesIncoherentes = nuits !== null && nuits < 0;

  // ── Envoi ──
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<{ message: string; code: string | null } | null>(null);
  const hotelInactif = !!pre && !pre.hotel.actif;

  const envoyer = async () => {
    if (!pre || envoi) return;
    setEnvoi(true);
    setErreur(null);
    try {
      // Seule la ligne est obligatoire : un champ vide n'est pas envoyé (le backend garde alors
      // sa valeur pré-remplie, ou rien), sauf la date de départ vidée volontairement (inconnue).
      const tachesRemplies = taches.map((t) => t.trim()).filter(Boolean);
      const demande = await creerDemandeHotel({
        billetLigneId,
        ...(form.ville.trim() ? { ville: form.ville.trim() } : {}),
        ...(form.pays.trim() ? { pays: form.pays.trim() } : {}),
        ...(form.dateArrivee ? { dateArrivee: depuisSaisieDate(form.dateArrivee) } : {}),
        dateDepart: depuisSaisieDate(form.dateDepart),
        ...(Number(form.nombrePersonnes) > 0 ? { nombrePersonnes: Number(form.nombrePersonnes) } : {}),
        ...(form.nombreChambres ? { nombreChambres: Number(form.nombreChambres) } : {}),
        ...(form.typeChambreId ? { typeChambreId: form.typeChambreId } : {}),
        ...(form.budgetParNuit ? { budgetParNuit: Number(form.budgetParNuit), devise: form.devise } : {}),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
        ...(tachesRemplies.length ? { taches: tachesRemplies } : {}),
        priorite: form.priorite,
        ...(hotelInactif && responsableHotelId ? { responsableHotelId } : {}),
      });
      onCree(demande);
    } catch (e) {
      const err = e as ErreurDemandeHotel;
      setErreur({ message: err.message, code: err.code });
      if (err.code === 'MODULE_HOTEL_INACTIF' && pre) setPre({ ...pre, hotel: { ...pre.hotel, actif: false } });
    } finally {
      setEnvoi(false);
    }
  };

  const ajouterTache = () => {
    const t = nouvelleTache.trim();
    if (!t) return;
    setTaches((l) => [...l, t]);
    setNouvelleTache('');
  };

  const refus = pre && !pre.ligneAcceptee;
  const existante = pre?.demandeExistante;
  const bloque = !pre || !!refus || !!existante || datesIncoherentes || (hotelInactif && !responsableHotelId);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Demander un hôtel" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* En-tête */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><FiHome size={16} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-slate-900">Demander un hôtel</h2>
            <p className="truncate text-xs text-slate-500">
              {pre ? <>Ligne {pre.referenceLigne} · {pre.numDosPrestation}{pre.itineraire && <> · {pre.itineraire}</>}</> : 'Chargement de la ligne…'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"><FiX size={16} /></button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {!pre && !erreurPre && <p className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400"><FiLoader className="animate-spin" /> Préparation de la demande…</p>}
          {erreurPre && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{erreurPre}</p>}

          {pre && (
            <>
              <p className="flex items-start gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <FiInfo size={13} className="mt-0.5 shrink-0 text-slate-400" />
                <span>Seule la ligne du vol est obligatoire. Les informations ci-dessous sont pré-remplies depuis le billet :
                  corrigez ou laissez vide ce que vous ne savez pas, <strong>l'agent hôtel complétera</strong>.</span>
              </p>

              {refus && (
                <p className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <FiAlertTriangle size={14} className="mt-0.5 shrink-0" /> {pre.motifRefus || 'Cette ligne ne peut pas recevoir de demande d\'hôtel.'}
                </p>
              )}
              {existante && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span>Une demande d'hôtel est déjà en cours sur cette ligne ({STATUT_DEMANDE_HOTEL[existante.statut]?.label ?? existante.statut}).</span>
                  <button type="button" onClick={() => onOuvrirDemande(existante.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 font-medium hover:bg-amber-100">
                    Ouvrir la demande <FiArrowRight size={12} />
                  </button>
                </div>
              )}

              {/* Séjour */}
              <section>
                <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">Séjour</h3>
                <div className="grid grid-cols-2 gap-3">
                  <label><Label aide="d'après le vol">Ville</Label><input className={champ} value={form.ville} onChange={(e) => set('ville', e.target.value)} /></label>
                  <label><Label aide="d'après le vol">Pays</Label><input className={champ} value={form.pays} onChange={(e) => set('pays', e.target.value)} /></label>
                  <label><Label aide="atterrissage du vol">Arrivée</Label>
                    <input type="datetime-local" className={champ} value={form.dateArrivee}
                      onChange={(e) => {
                        const v = e.target.value;
                        setForm((f) => ({ ...f, dateArrivee: v, ...(departParDefaut ? { dateDepart: lendemain(v) } : {}) }));
                      }} /></label>
                  <label><Label aide={pre.dateDepart ? 'vol retour du billet' : departParDefaut ? 'par défaut : arrivée + 1 jour' : 'si connu'}>Départ</Label>
                    <input type="datetime-local" className={`${champ} ${datesIncoherentes ? 'border-red-300' : ''}`} value={form.dateDepart}
                      onChange={(e) => { setDepartParDefaut(false); set('dateDepart', e.target.value); }} /></label>
                </div>
                <p className={`mt-1.5 text-xs ${datesIncoherentes ? 'text-red-600' : 'text-slate-500'}`}>
                  {datesIncoherentes ? 'Le départ est avant l\'arrivée.'
                    : nuits !== null ? <><strong className="text-slate-800">{nuits} nuit{nuits > 1 ? 's' : ''}</strong> (calcul indicatif, le backend fait foi)</>
                      : 'Date de départ inconnue : l\'agent hôtel la précisera.'}
                </p>
              </section>

              {/* Occupants */}
              <section>
                <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">Occupants</h3>
                <label className="block max-w-[180px]"><Label aide="d'après le billet">Personnes</Label>
                  <input type="number" min={1} className={champ} value={form.nombrePersonnes} onChange={(e) => set('nombrePersonnes', Number(e.target.value))} /></label>
                {pre.passagers.length > 0 && (
                  <p className="mt-1.5 text-xs text-slate-500">Passagers : {pre.passagers.map(nomPersonne).filter(Boolean).join(', ')}</p>
                )}
              </section>

              {/* Consignes */}
              <section>
                <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">Consignes pour l'agent hôtel</h3>
                <div>
                  <Label aide="normale par défaut">Priorité</Label>
                  <div className="inline-flex h-9 rounded-md border border-slate-200 bg-slate-50 p-0.5">
                    {(['NORMALE', 'URGENTE'] as const).map((p) => (
                      <button key={p} type="button" onClick={() => set('priorite', p)}
                        className={`rounded px-4 text-xs font-medium ${form.priorite === p ? (p === 'URGENTE' ? 'bg-red-600 text-white' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}>
                        {p === 'NORMALE' ? 'Normale' : 'Urgente'}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="mt-3 block"><Label>Note</Label>
                  <textarea rows={2} className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-tableau focus:outline-none focus:ring-2 focus:ring-slate-200"
                    placeholder="Ce que vous savez des souhaits du client : quartier, petit-déjeuner, budget approximatif…" value={form.note} onChange={(e) => set('note', e.target.value)} /></label>

                {/* Précisions rarement connues de l'agent billetterie : repliées par défaut */}
                <button type="button" onClick={() => setPrecisions((o) => !o)} aria-expanded={precisions}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900">
                  <FiChevronDown size={13} className={`transition-transform ${precisions ? 'rotate-180' : ''}`} />
                  Chambres, type de chambre, budget <span className="font-normal text-slate-400">(facultatif)</span>
                </button>
                {precisions && (
                  <div className="mt-2 grid grid-cols-2 gap-3 rounded-md border border-slate-200 p-3 sm:grid-cols-4">
                    <label><Label>Chambres</Label><input type="number" min={1} className={champ} value={form.nombreChambres} onChange={(e) => set('nombreChambres', e.target.value)} /></label>
                    <label><Label>Type</Label>
                      <select className={`${champ} cursor-pointer`} value={form.typeChambreId} onChange={(e) => set('typeChambreId', e.target.value)}>
                        <option value="">Indifférent</option>
                        {typesChambre.map((t) => <option key={t.id} value={t.id}>{t.type} ({t.capacite} pers.)</option>)}
                      </select></label>
                    <label><Label>Budget / nuit</Label><input type="number" min={0} className={champ} value={form.budgetParNuit} onChange={(e) => set('budgetParNuit', e.target.value)} /></label>
                    <label><Label aide="">Devise</Label>
                      <select className={`${champ} cursor-pointer`} value={form.devise} onChange={(e) => set('devise', e.target.value)}>
                        {DEVISES.map((d) => <option key={d}>{d}</option>)}
                      </select></label>
                  </div>
                )}
              </section>

              {/* Tâches */}
              <section>
                <h3 className="mb-2 flex items-baseline justify-between text-2xs font-semibold uppercase tracking-wide text-slate-400">
                  Liste de tâches de l'agent hôtel <span className="font-normal normal-case tracking-normal">facultatif · proposée par défaut</span>
                </h3>
                <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
                  {taches.map((t, i) => (
                    <li key={`${t}-${i}`} className="flex items-center gap-2 px-3 py-1.5 text-tableau text-slate-700">
                      <FiCheck size={12} className="text-slate-300" />
                      <span className="flex-1">{t}</span>
                      <button type="button" onClick={() => setTaches((l) => l.filter((_, j) => j !== i))} title="Retirer"
                        className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700"><FiX size={12} /></button>
                    </li>
                  ))}
                  <li className="flex items-center gap-2 px-2 py-1.5">
                    <input className="h-8 flex-1 rounded-md border border-transparent px-2 text-tableau focus:border-slate-200 focus:outline-none" placeholder="Ajouter une tâche…"
                      value={nouvelleTache} onChange={(e) => setNouvelleTache(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouterTache(); } }} />
                    <button type="button" onClick={ajouterTache} disabled={!nouvelleTache.trim()}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"><FiPlus size={12} /> Ajouter</button>
                  </li>
                </ul>
              </section>

              {/* Agent hôtel */}
              <section className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
                {pre.hotel.actif ? (
                  pre.hotel.responsable
                    ? <p>La demande sera envoyée à <strong>{nomPersonne(pre.hotel.responsable)}</strong>, responsable hôtel du dossier{pre.hotel.numeroDos && <> ({pre.hotel.numeroDos})</>}.</p>
                    : <p className="text-amber-800">Le module hôtel du dossier n'a pas de responsable : la demande sera refusée tant qu'il n'est pas affecté.</p>
                ) : (
                  <div>
                    <p className="mb-1.5 text-slate-700">Le module hôtel n'est pas encore actif sur ce dossier : il sera activé avec ce responsable (pré-sélectionné, à changer si besoin).</p>
                    <select className={`${champ} cursor-pointer`} value={responsableHotelId} onChange={(e) => setResponsable(e.target.value)}>
                      <option value="">Choisir le responsable hôtel…</option>
                      {(moduleHotel?.users ?? []).map((u) => <option key={u.userId} value={u.userId}>{u.prenom} {u.nom}</option>)}
                    </select>
                    {!moduleHotel && <p className="mt-1 text-red-600">Aucun agent n'a accès au module hôtel.</p>}
                  </div>
                )}
              </section>

              {erreur && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <span>{erreur.message}</span>
                  {erreur.code === 'DEMANDE_HOTEL_EXISTANTE' && existante && (
                    <button type="button" onClick={() => onOuvrirDemande(existante.id)} className="font-semibold underline">Ouvrir la demande</button>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" onClick={onClose} className="h-9 rounded-md px-3 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button>
          <button type="button" onClick={envoyer} disabled={bloque || envoi}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">
            {envoi ? <FiLoader size={14} className="animate-spin" /> : <FiSend size={14} />} Envoyer à l'agent hôtel
          </button>
        </div>
      </div>
    </div>
  );
}
