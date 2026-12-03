// Module « Notes clients » : tableau de toutes les notes de tous les clients, avec recherche,
// filtres, création, modification, épinglage et suppression.
// Liste : GET /client-notes/toutes (FRONTEND_PROMPT_NOTES_CLIENTS_GLOBALES.md §2), filtres catégorie
// et portée (partout / limitées / par module) avec leurs compteurs.
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  FiArrowLeft, FiPlus, FiSearch, FiX, FiStar, FiEdit2, FiTrash2, FiFileText, FiAlertCircle, FiGlobe,
} from 'react-icons/fi';
import axiosInstance from '../../../../service/Axios';
import type { AppDispatch } from '../../../../app/store';
import { ouvrirClientPanelSur, ouvrirClientPanelSurBeneficiaire } from '../../../../app/front_office/clientPanelSlice';
import Pagination from '../../../../components/Pagination';
import SkeletonTableRows from '../../../../components/ui/SkeletonTableRows';
import ConfirmDialog from '../../../../components/ConfirmDialog';
import { toast } from '../../../../components/Toast/toast';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import { useEscapeKey } from '../../../../hooks/useEscapeKey';
import NoteForm from '../../../../components/clientPanel/notes/NoteForm';
import PorteeBadge from '../../../../components/clientPanel/notes/PorteeBadge';
import {
  CATEGORIES, MODULES_NOTE, messageErreur, noteInputDe,
  type ClientNote, type ClientRef, type ClientType, type ModuleNote, type NoteCategorie, type NoteInput,
} from '../../../../components/clientPanel/notes/clientNotes';
import NouvelleNoteModal from './NouvelleNoteModal';

interface Reponse {
  data: ClientNote[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  compteurs?: (Partial<Record<NoteCategorie, number>> & {
    epinglees?: number;
    globales?: number;
    /** Globales comprises (= ce que renverrait module=x). */
    parModule?: Partial<Record<ModuleNote, number>>;
  }) | null;
}

/** Filtre de portée : '' = tout, GLOBALE / MODULES = par portée, sinon un module (globales + ce module). */
type FiltrePortee = '' | 'GLOBALE' | 'MODULES' | ModuleNote;

const NB_COLONNES = 7;

const categorie = (c: NoteCategorie) => CATEGORIES.find((x) => x.value === c) ?? CATEGORIES[CATEGORIES.length - 1];
const nomAuteur = (a: ClientNote['auteur']) => [a.prenom, a.nom].filter(Boolean).join(' ') || a.pseudo || a.email;
const formatDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

/** `integre` : affichée comme onglet de PageClientsProfilsNotes (titre et retour fournis par la page à onglets) */
export default function PageNotesClients({ integre = false }: { integre?: boolean }) {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const [search, setSearch] = useState('');
  const recherche = useDebouncedValue(search, 350);
  const [cat, setCat] = useState<NoteCategorie | ''>('');
  const [clientType, setClientType] = useState<ClientType | ''>('');
  const [epinglees, setEpinglees] = useState(false);
  const [mesNotes, setMesNotes] = useState(false);
  const [filtrePortee, setFiltrePortee] = useState<FiltrePortee>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [rechargement, setRechargement] = useState(0);

  const [reponse, setReponse] = useState<Reponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<{ message: string; routeAbsente: boolean } | null>(null);

  const [creation, setCreation] = useState(false);
  const [edition, setEdition] = useState<ClientNote | null>(null);
  const [aSupprimer, setASupprimer] = useState<ClientNote | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const params = Object.fromEntries(Object.entries({
      page, limit, search: recherche.trim(), categorie: cat, clientType,
      epinglee: epinglees ? 'true' : '', mesNotes: mesNotes ? 'true' : '',
      portee: filtrePortee === 'GLOBALE' || filtrePortee === 'MODULES' ? filtrePortee : '',
      module: filtrePortee !== '' && filtrePortee !== 'GLOBALE' && filtrePortee !== 'MODULES' ? filtrePortee : '',
    }).filter(([, v]) => v !== '' && v !== undefined));
    axiosInstance
      .get('/client-notes/toutes', { params, signal: ctrl.signal })
      .then((res) => {
        if (!res.data.success) throw { response: { data: { message: res.data.message } } };
        setReponse(res.data.data as Reponse);
        setErreur(null);
        setLoading(false);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        const status = (err as { response?: { status?: number } }).response?.status;
        setErreur({ message: messageErreur(err, 'Les notes n\'ont pas pu être chargées'), routeAbsente: status === 404 });
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [page, limit, recherche, cat, clientType, epinglees, mesNotes, filtrePortee, rechargement]);

  // Tout changement de filtre repart de la page 1 et réaffiche le chargement.
  const filtrer = (fn: () => void) => { fn(); setPage(1); setLoading(true); };
  const recharger = () => { setLoading(true); setRechargement((n) => n + 1); };
  const filtresActifs = !!(search || cat || clientType || epinglees || mesNotes || filtrePortee);

  const action = async (fn: () => Promise<unknown>, succes: string) => {
    setBusy(true);
    try {
      const res = (await fn()) as { data: { success: boolean; message?: string } };
      if (!res.data.success) throw { response: { data: { message: res.data.message } } };
      toast.success(succes);
      recharger();
      return true;
    } catch (err) {
      toast.error(messageErreur(err, "L'action n'a pas pu être effectuée"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const ouvrirClient = (l: ClientRef) => {
    if (l.clientType === 'FACTURE') dispatch(ouvrirClientPanelSur(l.clientId));
    else dispatch(ouvrirClientPanelSurBeneficiaire(l.clientId));
  };

  const compteurs = reponse?.compteurs;
  const puce = (actif: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
      actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
    }`;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 text-sm text-slate-900">
      {/* En-tête */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {integre ? (
            <p className="text-xs text-slate-500">Toutes les notes sur les clients facturés et bénéficiaires.</p>
          ) : <div className="flex min-w-0 items-center gap-4">
            <button type="button" onClick={() => navigate(-1)} title="Retour" aria-label="Retour"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
              <FiArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Notes clients</h1>
              <p className="text-xs text-slate-500">Toutes les notes sur les clients facturés et bénéficiaires.</p>
            </div>
          </div>}
          <button
            onClick={() => setCreation(true)}
            className="flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
          >
            <FiPlus size={15} /> Nouvelle note
          </button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-3 p-6">
        {/* Recherche + filtres */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => filtrer(() => setSearch(e.target.value))}
              placeholder="Rechercher (titre, contenu, client)…"
              aria-label="Rechercher une note"
              className="h-9 w-72 rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm outline-none focus:ring-2 focus:ring-slate-200"
            />
            {search && (
              <button onClick={() => filtrer(() => setSearch(''))} aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
            )}
          </div>
          <select
            value={clientType}
            onChange={(e) => filtrer(() => setClientType(e.target.value as ClientType | ''))}
            aria-label="Type de client"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus:ring-2 focus:ring-slate-200"
          >
            <option value="">Tous les clients</option>
            <option value="FACTURE">Clients facturés</option>
            <option value="BENEFICIAIRE">Bénéficiaires</option>
          </select>
          <label className="flex h-9 cursor-pointer select-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600">
            <input type="checkbox" checked={mesNotes} onChange={(e) => filtrer(() => setMesNotes(e.target.checked))} />
            Mes notes
          </label>
          {filtresActifs && (
            <button
              onClick={() => filtrer(() => { setSearch(''); setCat(''); setClientType(''); setEpinglees(false); setMesNotes(false); setFiltrePortee(''); })}
              className="flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200"
            >
              <FiX size={13} /> Effacer les filtres
            </button>
          )}
        </div>

        {/* Puces catégories */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button className={puce(!cat && !epinglees)} onClick={() => filtrer(() => { setCat(''); setEpinglees(false); })}>
            Toutes
          </button>
          <button className={puce(epinglees)} onClick={() => filtrer(() => setEpinglees((v) => !v))}>
            <FiStar size={11} className={epinglees ? 'fill-amber-300 text-amber-300' : 'text-amber-500'} /> Épinglées
            {compteurs?.epinglees !== undefined && <span className="opacity-70">{compteurs.epinglees}</span>}
          </button>
          {CATEGORIES.map((c) => (
            <button key={c.value} className={puce(cat === c.value)} onClick={() => filtrer(() => setCat(cat === c.value ? '' : c.value))}>
              {c.label}
              {compteurs?.[c.value] !== undefined && <span className="opacity-70">{compteurs[c.value]}</span>}
            </button>
          ))}
        </div>

        {/* Puces portée */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs font-semibold uppercase tracking-wide text-slate-400">Affichage</span>
          <button className={puce(filtrePortee === '')} onClick={() => filtrer(() => setFiltrePortee(''))}>Tous</button>
          <button className={puce(filtrePortee === 'GLOBALE')} onClick={() => filtrer(() => setFiltrePortee(filtrePortee === 'GLOBALE' ? '' : 'GLOBALE'))}
            title="Notes visibles dans tous les modules">
            <FiGlobe size={11} /> Partout
            {compteurs?.globales !== undefined && <span className="opacity-70">{compteurs.globales}</span>}
          </button>
          <button className={puce(filtrePortee === 'MODULES')} onClick={() => filtrer(() => setFiltrePortee(filtrePortee === 'MODULES' ? '' : 'MODULES'))}
            title="Notes limitées à certains modules">
            Limitées à des modules
          </button>
          <span className="mx-1 h-4 w-px bg-slate-200" aria-hidden />
          {MODULES_NOTE.map((m) => (
            <button key={m.value} className={puce(filtrePortee === m.value)}
              onClick={() => filtrer(() => setFiltrePortee(filtrePortee === m.value ? '' : m.value))}
              title={`Ce que voit un agent dans un dossier ${m.label} : notes globales + notes ${m.label}`}>
              {m.label}
              {compteurs?.parModule?.[m.value] !== undefined && <span className="opacity-70">{compteurs.parModule[m.value]}</span>}
            </button>
          ))}
        </div>

        {/* Tableau */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-left text-2xs font-semibold uppercase tracking-wide text-slate-500">
                <tr className="[&>th]:border-b [&>th]:border-slate-200 [&>th]:px-3 [&>th]:py-2.5">
                  <th>Note</th>
                  <th>Catégorie</th>
                  <th>Portée</th>
                  <th>Clients</th>
                  <th>Auteur</th>
                  <th>Mise à jour</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && !reponse && !erreur ? (
                  <SkeletonTableRows columns={NB_COLONNES} rows={8} />
                ) : erreur ? (
                  <tr><td colSpan={NB_COLONNES} className="px-6 py-16 text-center">
                    <div className="mx-auto flex max-w-md flex-col items-center gap-2">
                      <FiAlertCircle size={22} className={erreur.routeAbsente ? 'text-amber-500' : 'text-red-500'} />
                      {erreur.routeAbsente ? (
                        <>
                          <p className="font-semibold text-slate-700">Liste en attente du backend</p>
                          <p className="text-xs text-slate-500">
                            La route <code className="rounded bg-slate-100 px-1">GET /client-notes/toutes</code> n'existe pas encore.
                            La création de notes fonctionne déjà avec « Nouvelle note ».
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-red-600">{erreur.message}</p>
                          <button onClick={recharger} className="text-xs font-semibold text-slate-600 underline">Réessayer</button>
                        </>
                      )}
                    </div>
                  </td></tr>
                ) : !reponse?.data.length ? (
                  <tr><td colSpan={NB_COLONNES} className="py-16 text-center text-slate-400">
                    <FiFileText size={22} className="mx-auto mb-2 text-slate-300" />
                    {filtresActifs ? 'Aucune note ne correspond aux filtres.' : 'Aucune note pour le moment.'}
                  </td></tr>
                ) : reponse.data.map((n) => {
                  const c = categorie(n.categorie);
                  return (
                    <tr key={n.id} className={`align-top hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100 [&>td]:px-3 [&>td]:py-3 ${loading ? 'opacity-60' : ''} ${n.categorie === 'ALERTE' ? '[&>td:first-child]:border-l-4 [&>td:first-child]:border-l-red-400' : ''}`}>
                      <td className="max-w-md">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                          {n.epinglee && <FiStar size={12} className="shrink-0 fill-amber-400 text-amber-500" aria-label="Épinglée" />}
                          <span className="truncate">{n.titre}</span>
                        </p>
                        <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-xs text-slate-600" title={n.contenu}>{n.contenu}</p>
                      </td>
                      <td><span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-bold uppercase ${c.badge}`}>{c.label}</span></td>
                      <td><PorteeBadge note={n} /></td>
                      <td className="max-w-xs">
                        <div className="flex flex-wrap gap-1">
                          {n.liens.map((l) => (
                            <button
                              key={`${l.clientType}:${l.clientId}`}
                              onClick={() => ouvrirClient(l)}
                              title={l.clientType === 'FACTURE' ? 'Ouvrir la fiche client' : 'Ouvrir la fiche du bénéficiaire'}
                              className={`max-w-[200px] truncate rounded px-1.5 py-0.5 text-2xs hover:underline ${
                                l.clientType === 'FACTURE' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {l.libelle}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-600">{nomAuteur(n.auteur)}</td>
                      <td className="whitespace-nowrap text-xs text-slate-500">{formatDate(n.updatedAt)}</td>
                      <td className="whitespace-nowrap text-right">
                        {n.peutModifier ? (
                          <div className="inline-flex gap-0.5">
                            <button
                              onClick={() => action(() => axiosInstance.patch(`/client-notes/${n.id}`, { epinglee: !n.epinglee }), n.epinglee ? 'Note désépinglée' : 'Note épinglée')}
                              disabled={busy}
                              className="rounded p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-500"
                              title={n.epinglee ? 'Désépingler' : 'Épingler'}
                              aria-label={n.epinglee ? 'Désépingler la note' : 'Épingler la note'}
                            ><FiStar size={13} /></button>
                            <button onClick={() => setEdition(n)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Modifier" aria-label="Modifier la note">
                              <FiEdit2 size={13} />
                            </button>
                            <button onClick={() => setASupprimer(n)} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Supprimer" aria-label="Supprimer la note">
                              <FiTrash2 size={13} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-2xs text-slate-300" title="Seul l'auteur ou un ADMIN peut modifier cette note">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {reponse && reponse.meta.total > 0 && !erreur && (
            <Pagination
              meta={reponse.meta}
              onPageChange={(p) => { setPage(p); setLoading(true); }}
              onLimitChange={(l) => { setLimit(l); setPage(1); setLoading(true); }}
              limitOptions={[10, 20, 50, 100]}
              itemLabel="note"
            />
          )}
        </div>
      </main>

      {creation && <NouvelleNoteModal onClose={() => setCreation(false)} onCreee={() => { setCreation(false); recharger(); }} />}

      {edition && (
        <ModaleEdition
          note={edition}
          onClose={() => setEdition(null)}
          onSubmit={async (input) => {
            if (await action(() => axiosInstance.patch(`/client-notes/${edition.id}`, input), 'Note modifiée')) setEdition(null);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer la note"
        message={
          aSupprimer && aSupprimer.liens.length > 1
            ? `Cette note est liée à ${aSupprimer.liens.length} clients. Elle sera supprimée pour tous.`
            : 'La note sera supprimée définitivement.'
        }
        confirmLabel="Supprimer"
        isLoading={busy}
        onConfirm={async () => {
          if (aSupprimer && await action(() => axiosInstance.delete(`/client-notes/${aSupprimer.id}`), 'Note supprimée')) setASupprimer(null);
        }}
        onClose={() => setASupprimer(null)}
      />
    </div>
  );
}

function ModaleEdition({ note, onClose, onSubmit }: { note: ClientNote; onClose: () => void; onSubmit: (input: NoteInput) => Promise<void> }) {
  useEscapeKey(true, onClose);
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Modifier la note"
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Modifier la note</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Fermer"><FiX size={16} /></button>
        </div>
        <NoteForm
          initial={noteInputDe(note)}
          onCancel={onClose}
          onSubmit={onSubmit}
        />
      </div>
    </div>
  );
}
