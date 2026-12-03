// Détail d'une demande d'hôtel : séjour, consignes, liste de tâches et actions de suivi
// (prise en charge, proposition hôtel pré-remplie, fin, annulation). Les droits sont contrôlés par le backend.
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  FiAlertTriangle, FiArrowRight, FiCheck, FiExternalLink, FiHome, FiLoader, FiPlus, FiRefreshCw, FiX,
} from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../app/store';
import { fetchFournisseurs } from '../../../../app/back_office/fournisseursSlice';
import { setCurrentClientFactureId } from '../../../../app/front_office/dossierCommunSlice';
import { toast } from '../../../../components/Toast/toast';
import ConfirmDialog from '../../../../components/ConfirmDialog';
import {
  ajouterTacheDemandeHotel, changerStatutDemandeHotel, cocherTacheDemandeHotel, creerPropositionDemandeHotel,
  estDemandeOuverte, formatDateHeure, lireDemandeHotel, nomPersonne, STATUT_DEMANDE_HOTEL,
  type DemandeHotel, type ErreurDemandeHotel,
} from '../../../../app/front_office/demandeHotel';

const Ligne = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3 py-1">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="text-right text-tableau font-medium text-slate-800">{children}</dd>
  </div>
);

export default function DemandeHotelDetail({ id, onMaj, onFermer }: {
  id: string;
  /** Appelé après chaque modification (pour rafraîchir la liste) */
  onMaj?: (d: DemandeHotel) => void;
  onFermer?: () => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const fournisseurs = useSelector((s: RootState) => s.fournisseurs.data);
  const dossiers = useSelector((s: RootState) => s.dossierCommun.data);

  // Chargement rangé par id : changer de demande n'affiche jamais l'ancienne
  const [recharge, setRecharge] = useState(0);
  const cle = `${id}#${recharge}`;
  const [etat, setEtat] = useState<{ cle: string; demande: DemandeHotel | null; erreur: string | null } | null>(null);
  useEffect(() => {
    let annule = false;
    lireDemandeHotel(id)
      .then((d) => { if (!annule) setEtat({ cle, demande: d, erreur: null }); })
      .catch((e: ErreurDemandeHotel) => { if (!annule) setEtat({ cle, demande: null, erreur: e.message }); });
    return () => { annule = true; };
  }, [id, cle]);

  // Dernière version reçue d'une action (plus récente que le chargement)
  const [maj, setMaj] = useState<DemandeHotel | null>(null);
  const chargee = etat?.cle === cle ? etat : null;
  const demande = maj && maj.id === id ? maj : chargee?.demande ?? null;

  const [action, setAction] = useState<string | null>(null);
  const [commentaire, setCommentaire] = useState('');
  const [nouvelleTache, setNouvelleTache] = useState('');
  const [demanderFournisseur, setDemanderFournisseur] = useState(false);
  const [fournisseurId, setFournisseurId] = useState('');
  const [confirmerAnnulation, setConfirmerAnnulation] = useState(false);

  const appliquer = (d: DemandeHotel) => { setMaj(d); onMaj?.(d); };
  const executer = async (nom: string, fn: () => Promise<DemandeHotel>, succes?: string) => {
    setAction(nom);
    try {
      appliquer(await fn());
      if (succes) toast.success(succes);
      setCommentaire('');
    } catch (e) {
      toast.error((e as ErreurDemandeHotel).message);
    } finally {
      setAction(null);
    }
  };

  const proposer = async (fid?: string) => {
    if (!demande) return;
    setAction('proposer');
    try {
      const r = await creerPropositionDemandeHotel(demande.id, fid);
      appliquer(r.demande);
      setDemanderFournisseur(false);
      toast.success(`Proposition ${r.benchmarking.numero} créée : complétez-la dans le module hôtel`);
    } catch (e) {
      const err = e as ErreurDemandeHotel;
      if (err.code === 'FOURNISSEUR_REQUIS') {
        setDemanderFournisseur(true);
        if (!fournisseurs.length) dispatch(fetchFournisseurs());
      }
      toast.error(err.message);
    } finally {
      setAction(null);
    }
  };

  const ouvrirModuleHotel = () => {
    if (!demande) return;
    const dossier = dossiers.find((d) => d.id === demande.dossierCommunId);
    if (dossier) dispatch(setCurrentClientFactureId(dossier));
    navigate('/dossiers-communs/hotel/pages');
  };

  if (!demande) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-400 shadow-sm">
        {chargee?.erreur ? <span className="text-red-600">{chargee.erreur}</span> : <span className="inline-flex items-center gap-2"><FiLoader className="animate-spin" /> Chargement de la demande…</span>}
      </div>
    );
  }

  const st = STATUT_DEMANDE_HOTEL[demande.statut];
  const ouverte = estDemandeOuverte(demande.statut);
  const faites = demande.taches.filter((t) => t.fait).length;
  const btn = 'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors disabled:opacity-40';

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* En-tête */}
      <header className="flex items-start gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><FiHome size={15} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Hôtel à {demande.ville ?? '—'}{demande.pays && <span className="font-normal text-slate-500">, {demande.pays}</span>}</h3>
            <span className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${st.badge}`}>{st.label}</span>
            {demande.priorite === 'URGENTE' && <span className="rounded-full bg-red-600 px-2 py-0.5 text-2xs font-semibold text-white">Urgente</span>}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Dossier N° {demande.numeroDossierCommun}
            {demande.ligne && <> · ligne {demande.ligne.referenceLigne}{demande.ligne.itineraire && <> ({demande.ligne.itineraire})</>}</>}
            {demande.numeroDosHotel && <> · {demande.numeroDosHotel}</>}
          </p>
          <p className="text-xs text-slate-500">
            De <strong className="font-medium text-slate-700">{nomPersonne(demande.demandePar) || '—'}</strong>
            {' '}<FiArrowRight className="inline" size={11} />{' '}
            <strong className="font-medium text-slate-700">{nomPersonne(demande.assigneA) || 'aucun responsable hôtel'}</strong>
            {' · '}le {formatDateHeure(demande.createdAt)}
          </p>
        </div>
        <button type="button" onClick={() => setRecharge((n) => n + 1)} title="Actualiser" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"><FiRefreshCw size={14} /></button>
        {onFermer && <button type="button" onClick={onFermer} title="Fermer" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"><FiX size={15} /></button>}
      </header>

      <div className="grid gap-4 p-4 md:grid-cols-2">
        {/* Séjour */}
        <div>
          <h4 className="mb-1 text-2xs font-semibold uppercase tracking-wide text-slate-400">Séjour</h4>
          <dl className="divide-y divide-slate-100">
            <Ligne label="Arrivée">{formatDateHeure(demande.dateArrivee)}</Ligne>
            <Ligne label="Départ">{demande.dateDepart ? formatDateHeure(demande.dateDepart) : <span className="text-amber-700">à préciser</span>}</Ligne>
            <Ligne label="Nuits">{demande.nuits ?? '—'}</Ligne>
            <Ligne label="Personnes">{demande.nombrePersonnes}{demande.nombreChambres ? ` · ${demande.nombreChambres} chambre${demande.nombreChambres > 1 ? 's' : ''}` : ''}</Ligne>
            {demande.typeChambre && <Ligne label="Type de chambre">{demande.typeChambre.type}</Ligne>}
            {demande.budgetParNuit != null && <Ligne label="Budget par nuit">{demande.budgetParNuit.toLocaleString('fr-FR')} {demande.devise ?? ''}</Ligne>}
            {demande.passagers.length > 0 && <Ligne label="Passagers">{demande.passagers.map(nomPersonne).filter(Boolean).join(', ')}</Ligne>}
          </dl>
          {demande.note && (
            <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900"><strong>Note :</strong> {demande.note}</p>
          )}
          {demande.commentaire && (
            <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700"><strong>Dernier commentaire :</strong> {demande.commentaire}</p>
          )}
        </div>

        {/* Tâches */}
        <div>
          <h4 className="mb-1 flex items-center justify-between text-2xs font-semibold uppercase tracking-wide text-slate-400">
            Tâches <span className="normal-case tracking-normal text-slate-500">{faites}/{demande.taches.length} faites</span>
          </h4>
          {demande.taches.length > 0 && (
            <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(faites / demande.taches.length) * 100}%` }} />
            </div>
          )}
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {demande.taches.length === 0 && <li className="px-3 py-2 text-xs text-slate-400">Aucune tâche</li>}
            {[...demande.taches].sort((a, b) => a.ordre - b.ordre).map((t) => (
              <li key={t.id}>
                <label className={`flex items-start gap-2 px-3 py-1.5 text-tableau ${ouverte ? 'cursor-pointer hover:bg-slate-50' : ''}`}>
                  <input type="checkbox" checked={t.fait} disabled={!ouverte || action !== null} className="mt-0.5 accent-emerald-600"
                    onChange={() => executer(`tache-${t.id}`, () => cocherTacheDemandeHotel(demande.id, t.id, !t.fait))} />
                  <span className="flex-1">
                    <span className={t.fait ? 'text-slate-400 line-through' : 'text-slate-700'}>{t.libelle}</span>
                    {t.fait && t.faitPar && <span className="block text-2xs text-slate-400">par {nomPersonne(t.faitPar)}{t.faitLe && ` le ${formatDateHeure(t.faitLe)}`}</span>}
                  </span>
                </label>
              </li>
            ))}
            {ouverte && (
              <li className="flex items-center gap-2 px-2 py-1.5">
                <input className="h-8 flex-1 rounded-md border border-transparent px-2 text-tableau focus:border-slate-200 focus:outline-none" placeholder="Ajouter une tâche…"
                  value={nouvelleTache} onChange={(e) => setNouvelleTache(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && nouvelleTache.trim()) { e.preventDefault(); executer('ajout', () => ajouterTacheDemandeHotel(demande.id, nouvelleTache.trim())).then(() => setNouvelleTache('')); } }} />
                <button type="button" disabled={!nouvelleTache.trim() || action !== null}
                  onClick={() => executer('ajout', () => ajouterTacheDemandeHotel(demande.id, nouvelleTache.trim())).then(() => setNouvelleTache(''))}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"><FiPlus size={12} /> Ajouter</button>
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Proposition hôtel */}
      {demande.benchmarking && (
        <div className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
          <span><FiCheck className="mr-1 inline" /> Proposition <strong>{demande.benchmarking.numero}</strong> créée dans le module hôtel.</span>
          <button type="button" onClick={ouvrirModuleHotel} className="inline-flex items-center gap-1 font-semibold hover:underline">Ouvrir le module hôtel <FiExternalLink size={11} /></button>
        </div>
      )}

      {demanderFournisseur && ouverte && (
        <div className="mx-4 mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <p className="mb-1.5 flex items-center gap-1.5 font-medium"><FiAlertTriangle size={13} /> Le dossier hôtel n'a pas encore de prospection : choisissez le fournisseur.</p>
          <div className="flex gap-2">
            <select value={fournisseurId} onChange={(e) => setFournisseurId(e.target.value)}
              className="h-8 flex-1 cursor-pointer rounded-md border border-amber-300 bg-white px-2 text-xs">
              <option value="">Choisir un fournisseur…</option>
              {fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.libelle}</option>)}
            </select>
            <button type="button" disabled={!fournisseurId || action !== null} onClick={() => proposer(fournisseurId)}
              className={`${btn} bg-slate-900 text-white hover:bg-slate-800`}>Créer la proposition</button>
          </div>
        </div>
      )}

      {/* Actions */}
      {ouverte && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
          <input value={commentaire} onChange={(e) => setCommentaire(e.target.value)} placeholder="Commentaire (facultatif)"
            className="h-8 min-w-[180px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200" />
          {demande.statut === 'EN_ATTENTE' && (
            <button type="button" disabled={action !== null}
              onClick={() => executer('prise', () => changerStatutDemandeHotel(demande.id, 'PRISE_EN_CHARGE', commentaire), 'Demande prise en charge')}
              className={`${btn} border border-sky-200 bg-white text-sky-700 hover:bg-sky-50`}>Je m'en occupe</button>
          )}
          {(demande.statut === 'EN_ATTENTE' || demande.statut === 'PRISE_EN_CHARGE') && (
            <button type="button" disabled={action !== null} onClick={() => proposer()}
              className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>
              {action === 'proposer' ? <FiLoader size={12} className="animate-spin" /> : <FiHome size={12} />} Créer la proposition hôtel
            </button>
          )}
          {demande.statut === 'PROPOSEE' && (
            <button type="button" disabled={action !== null}
              onClick={() => executer('fin', () => changerStatutDemandeHotel(demande.id, 'TERMINEE', commentaire), 'Demande terminée')}
              className={`${btn} bg-slate-900 text-white hover:bg-slate-800`}><FiCheck size={12} /> Marquer terminée</button>
          )}
          <button type="button" disabled={action !== null}
            onClick={() => setConfirmerAnnulation(true)}
            className={`${btn} text-red-600 hover:bg-red-50`}>Annuler la demande</button>
        </footer>
      )}

      <ConfirmDialog
        isOpen={confirmerAnnulation}
        title="Annuler la demande d'hôtel"
        message="L'agent hôtel sera prévenu et sa tâche sera retirée de sa liste. Continuer ?"
        confirmLabel="Annuler la demande"
        cancelLabel="Garder"
        tone="danger"
        isLoading={action === 'annuler'}
        onClose={() => setConfirmerAnnulation(false)}
        onConfirm={() => executer('annuler', () => changerStatutDemandeHotel(demande.id, 'ANNULEE', commentaire), 'Demande annulée')
          .then(() => setConfirmerAnnulation(false))}
      />
    </section>
  );
}
