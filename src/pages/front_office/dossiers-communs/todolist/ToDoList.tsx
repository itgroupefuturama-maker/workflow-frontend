import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  FiArrowLeft, FiArrowRight, FiCheck, FiEdit2, FiGrid, FiList, FiSearch, FiX,
} from 'react-icons/fi';
import { Link, useNavigate } from 'react-router-dom';
import { lienDemandeHotel } from '../../../../app/front_office/demandeHotel';
import { useEstAdmin } from '../../../../hooks/useEstAdmin';
import { fetchTodosPaginated, markAsDone, updateTodo, type Todo } from '../../../../app/front_office/todosSlice';
import { setCurrentClientFactureId, type DossierCommun } from '../../../../app/front_office/dossierCommunSlice';
import type { AppDispatch, RootState } from '../../../../app/store';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import Pagination from '../../../../components/Pagination';
import axios from '../../../../service/Axios';
import LigneDuRappel from '../../../../components/rappel/LigneDuRappel';
import { toast } from '../../../../components/Toast/toast';

const useAppDispatch = () => useDispatch<AppDispatch>();

type ViewMode = 'grid' | 'list';
type Urgence = 'depasse' | 'critique' | 'bientot' | null;

// ── Urgence : seulement pour les rappels du jour, non terminés ──────────────
const urgenceDe = (date: Date, termine: boolean): { niveau: Urgence; texte: string } => {
  if (termine) return { niveau: null, texte: '' };
  const maintenant = new Date();
  const debut = new Date(); debut.setHours(0, 0, 0, 0);
  const fin = new Date(); fin.setHours(23, 59, 59, 999);
  if (date < debut || date > fin) return { niveau: null, texte: '' };
  const diffMin = Math.round((date.getTime() - maintenant.getTime()) / 60000);
  if (diffMin < 0) return { niveau: 'depasse', texte: 'Heure dépassée' };
  const h = Math.floor(diffMin / 60), m = String(diffMin % 60).padStart(2, '0');
  if (diffMin <= 120) return { niveau: 'critique', texte: `Dans ${h}h${m}` };
  if (diffMin <= 240) return { niveau: 'bientot', texte: `Dans ${h}h${m}` };
  return { niveau: null, texte: '' };
};

const STYLE_URGENCE: Record<Exclude<Urgence, null>, { barre: string; badge: string }> = {
  depasse:  { barre: 'bg-slate-700', badge: 'bg-slate-100 text-slate-700 ring-slate-300' },
  critique: { barre: 'bg-red-500',   badge: 'bg-red-50 text-red-700 ring-red-200' },
  bientot:  { barre: 'bg-amber-400', badge: 'bg-amber-50 text-amber-800 ring-amber-200' },
};

const STYLE_TYPE: Record<string, string> = {
  URGENT: 'bg-red-50 text-red-700 ring-red-200',
  NORMAL: 'bg-slate-100 text-slate-600 ring-slate-200',
  FAIBLE: 'bg-sky-50 text-sky-700 ring-sky-200',
};
const LIBELLE_TYPE: Record<string, string> = { URGENT: 'Urgent', NORMAL: 'Normal', FAIBLE: 'Faible' };

// ── Regroupement par jour ───────────────────────────────────────────────────
const cleJour = (d: Date) => d.toISOString().slice(0, 10);
const libelleJour = (d: Date) => {
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const jour = new Date(d); jour.setHours(0, 0, 0, 0);
  const ecart = Math.round((jour.getTime() - auj.getTime()) / 86_400_000);
  const date = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: jour.getFullYear() !== auj.getFullYear() ? 'numeric' : undefined });
  if (ecart === 0) return `Aujourd'hui · ${date}`;
  if (ecart === 1) return `Demain · ${date}`;
  if (ecart === -1) return `Hier · ${date}`;
  return date.charAt(0).toUpperCase() + date.slice(1);
};
const heure = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const versInputLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function ToDoList() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const {
    listData: todos = [],
    listMeta: meta = { total: 0, page: 1, limit: 10, totalPages: 1 },
    listLoading: loadingTodos,
  } = useSelector((state: RootState) => state.todos);
  const dossiersCharges = useSelector((state: RootState) => state.dossierCommun.data);

  // Modifier une note (rappel) : réservé aux administrateurs
  const estAdmin = useEstAdmin();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ objet: '', moment: '' });
  const [ouverture, setOuverture] = useState<string | null>(null);

  // ── Filtres (envoyés au serveur) ────────────────────────────────
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [statutFilter, setStatutFilter] = useState<'' | 'FAIT'>('');
  const [typeFilter, setTypeFilter] = useState<'' | 'URGENT' | 'NORMAL' | 'FAIBLE'>('');
  const [periodeFilter, setPeriodeFilter] = useState<'' | 'passe' | 'avenir'>('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  // Revenir à la page 1 quand un filtre change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statutFilter, typeFilter, periodeFilter]);

  const loadList = () => {
    dispatch(fetchTodosPaginated({
      page,
      limit,
      search: debouncedSearch || undefined,
      statut: statutFilter || undefined,
      type: typeFilter || undefined,
      periode: periodeFilter || undefined,
    }));
  };

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, page, limit, debouncedSearch, statutFilter, typeFilter, periodeFilter]);

  // Les rappels supprimés ne devraient jamais remonter : masqués par sécurité
  const visibleTodos = todos.filter(todo => todo.rappel?.status !== 'SUPPRIMER');

  // Groupes par jour, dans l'ordre reçu du serveur
  const groupes = useMemo(() => {
    const map = new Map<string, { titre: string; items: Todo[] }>();
    visibleTodos.forEach((t) => {
      const d = new Date(t.rappel?.moment);
      const k = cleJour(d);
      if (!map.has(k)) map.set(k, { titre: libelleJour(d), items: [] });
      map.get(k)!.items.push(t);
    });
    return [...map.values()];
  }, [visibleTodos]);

  // Résumé de la page : à traiter aujourd'hui
  const resume = useMemo(() => {
    let depasses = 0, deuxHeures = 0, quatreHeures = 0;
    visibleTodos.forEach((t) => {
      const u = urgenceDe(new Date(t.rappel?.moment), t.rappel?.status === 'FAIT').niveau;
      if (u === 'depasse') depasses++;
      else if (u === 'critique') deuxHeures++;
      else if (u === 'bientot') quatreHeures++;
    });
    return { depasses, deuxHeures, quatreHeures };
  }, [visibleTodos]);

  const commencerEdition = (todo: Todo) => {
    if (!estAdmin) return;
    setEditingId(todo.rappel.id);
    setEditForm({ objet: todo.rappel.objet, moment: versInputLocal(todo.rappel.moment) });
  };

  const handleSaveEdit = async (rappelId: string) => {
    if (!editForm.objet.trim() || !editForm.moment) return;
    await dispatch(updateTodo({ rappelId, objet: editForm.objet.trim(), moment: new Date(editForm.moment).toISOString() }));
    setEditingId(null);
    loadList();
  };

  const handleMarkDone = async (rappelId: string) => {
    await dispatch(markAsDone(rappelId));
    loadList();
  };

  // ── Ouvrir le dossier du rappel ─────────────────────────────────
  // Avant : on naviguait vers le module sans sélectionner le dossier → la page affichait le
  // dossier actif (souvent un autre). On sélectionne maintenant le dossier du rappel.
  const ouvrirDossier = async (todo: Todo) => {
    const colab = todo.prestation?.dossierCommunColab;
    const module = colab?.module?.nom?.toLowerCase();
    const dossierId = colab?.dossierCommunId;
    if (!module) return;
    setOuverture(todo.id);
    try {
      if (dossierId) {
        let dossier: DossierCommun | undefined = dossiersCharges.find((d) => d.id === dossierId);
        if (!dossier) {
          const res = await axios.get(`/dossier-commun/${dossierId}`);
          dossier = (res.data?.data ?? res.data) as DossierCommun;
        }
        if (dossier) dispatch(setCurrentClientFactureId(dossier));
      }
      navigate(`/dossiers-communs/${module}/pages`, { state: { targetTab: 'prospection' } });
    } catch {
      toast.error("Impossible d'ouvrir le dossier de ce rappel");
    } finally {
      setOuverture(null);
    }
  };

  const selectCls = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-slate-200 cursor-pointer';
  const filtresActifs = [periodeFilter, typeFilter, statutFilter, search].filter(Boolean).length;

  // ── Petits blocs réutilisés par les deux vues (fonctions, pas composants : la saisie garde le focus) ──
  const badges = (todo: Todo, urgence: ReturnType<typeof urgenceDe>) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {todo.rappel?.status === 'FAIT' && (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-2xs font-medium text-emerald-700 ring-1 ring-emerald-200">
          <FiCheck size={11} /> Terminé
        </span>
      )}
      {urgence.niveau && (
        <span className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ${STYLE_URGENCE[urgence.niveau].badge}`}>{urgence.texte}</span>
      )}
      {todo.rappel?.type && (
        <span className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ${STYLE_TYPE[todo.rappel.type] ?? STYLE_TYPE.NORMAL}`}>
          {LIBELLE_TYPE[todo.rappel.type] ?? todo.rappel.type}
        </span>
      )}
    </div>
  );

  const actions = (todo: Todo, compact = false) => {
    const termine = todo.rappel?.status === 'FAIT';
    return (
      <div className="flex items-center gap-1">
        {!termine && (
          <>
            {estAdmin && (
              <button type="button" onClick={() => commencerEdition(todo)} title="Modifier le rappel (administrateur)"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <FiEdit2 size={14} />
              </button>
            )}
            <button type="button" onClick={() => handleMarkDone(todo.rappel.id)} title="Marquer comme fait"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-emerald-50 hover:text-emerald-700">
              <FiCheck size={15} />
            </button>
          </>
        )}
        <button type="button" onClick={() => ouvrirDossier(todo)} disabled={ouverture === todo.id}
          title={`Ouvrir le dossier ${todo.prestation?.numeroDos ?? ''}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50">
          {ouverture === todo.id ? 'Ouverture…' : compact ? 'Ouvrir' : 'Ouvrir le dossier'} <FiArrowRight size={13} />
        </button>
      </div>
    );
  };

  const edition = (todo: Todo) => (
    <div className="flex flex-col gap-2">
      <textarea rows={2} value={editForm.objet} onChange={(e) => setEditForm({ ...editForm, objet: e.target.value })}
        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-slate-200" />
      <div className="flex items-center gap-2">
        <input type="datetime-local" value={editForm.moment} onChange={(e) => setEditForm({ ...editForm, moment: e.target.value })}
          className="h-8 flex-1 rounded-md border border-slate-300 px-2 text-xs outline-none focus:ring-2 focus:ring-slate-200" />
        <button type="button" onClick={() => handleSaveEdit(todo.rappel.id)}
          className="h-8 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">Enregistrer</button>
        <button type="button" onClick={() => setEditingId(null)} title="Annuler"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100"><FiX size={14} /></button>
      </div>
    </div>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-slate-900">
      {/* ── En-tête ── */}
      <header className="z-10 shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('/')} title="Retour"
              className="rounded-lg p-2 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
              <FiArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">Planning des rappels</h1>
              <p className="text-xs text-slate-500">{meta.total} rappel{meta.total > 1 ? 's' : ''}</p>
            </div>
          </div>

          <div className="relative min-w-[240px] max-w-xl flex-1">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un rappel…"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm outline-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
            {search && (
              <button type="button" onClick={() => setSearch('')} title="Effacer"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={15} /></button>
            )}
          </div>

          <div className="flex rounded-lg bg-slate-100 p-1" role="group" aria-label="Affichage">
            <button type="button" onClick={() => setViewMode('grid')} title="Cartes"
              className={`rounded-md p-2 transition-colors ${viewMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              <FiGrid size={16} />
            </button>
            <button type="button" onClick={() => setViewMode('list')} title="Liste"
              className={`rounded-md p-2 transition-colors ${viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              <FiList size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* ── Filtres + résumé du jour ── */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-6 py-2.5">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2">
          <select value={periodeFilter} onChange={(e) => setPeriodeFilter(e.target.value as '' | 'passe' | 'avenir')} className={selectCls}>
            <option value="">Toutes les périodes</option>
            <option value="avenir">À venir</option>
            <option value="passe">Passés</option>
          </select>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as '' | 'URGENT' | 'NORMAL' | 'FAIBLE')} className={selectCls}>
            <option value="">Tous les types</option>
            <option value="URGENT">Urgent</option>
            <option value="NORMAL">Normal</option>
            <option value="FAIBLE">Faible</option>
          </select>
          <select value={statutFilter} onChange={(e) => setStatutFilter(e.target.value as '' | 'FAIT')} className={selectCls}>
            <option value="">Tous les statuts</option>
            <option value="FAIT">Terminés</option>
          </select>
          {filtresActifs > 0 && (
            <button type="button" onClick={() => { setPeriodeFilter(''); setTypeFilter(''); setStatutFilter(''); setSearch(''); }}
              className="h-9 rounded-lg px-3 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800">
              Réinitialiser
            </button>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Aujourd'hui :</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700"><span className="h-2 w-2 rounded-full bg-slate-700" />{resume.depasses} dépassé{resume.depasses > 1 ? 's' : ''}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 font-medium text-red-700"><span className="h-2 w-2 rounded-full bg-red-500" />{resume.deuxHeures} dans 2 h</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800"><span className="h-2 w-2 rounded-full bg-amber-400" />{resume.quatreHeures} dans 4 h</span>
          </div>
        </div>
      </div>

      {/* ── Contenu ── */}
      <main className="flex flex-1 flex-col overflow-hidden px-6 py-5">
        <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col overflow-hidden">
          {loadingTodos ? (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-400">Chargement…</div>
          ) : visibleTodos.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-1 text-sm text-slate-400">
              <span>Aucun rappel trouvé.</span>
              {filtresActifs > 0 && <span className="text-xs">Essayez de modifier les filtres.</span>}
            </div>
          ) : viewMode === 'grid' ? (
            /* ── VUE CARTES, regroupées par jour ── */
            <div className="flex-1 overflow-y-auto pr-1">
              {groupes.map((g) => (
                <section key={g.titre} className="mb-6">
                  <h2 className="sticky top-0 z-[1] mb-3 bg-slate-50 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {g.titre} <span className="font-normal text-slate-400">· {g.items.length}</span>
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {g.items.map((todo) => {
                      const date = new Date(todo.rappel?.moment);
                      const termine = todo.rappel?.status === 'FAIT';
                      const urgence = urgenceDe(date, termine);
                      const enEdition = editingId === todo.rappel?.id;
                      return (
                        <article key={todo.id}
                          className={`relative flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md ${termine ? 'opacity-60' : ''}`}>
                          <span className={`absolute inset-y-0 left-0 w-1 ${urgence.niveau ? STYLE_URGENCE[urgence.niveau].barre : 'bg-slate-200'}`} aria-hidden="true" />
                          <div className="flex flex-1 flex-col gap-3 py-3.5 pl-5 pr-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-sm font-semibold text-slate-900">{heure(date)}</span>
                              {badges(todo, urgence)}
                            </div>

                            {enEdition ? edition(todo) : (
                              <div>
                                <p className={`line-clamp-3 text-sm leading-snug ${termine ? 'text-slate-400 line-through' : 'text-slate-800'}`} title={todo.rappel?.objet}>
                                  {todo.rappel?.objet}
                                </p>
                                <LigneDuRappel ligne={todo.prospectionLigne} />
                              </div>
                            )}
                            {todo.demandeHotelId && (
                              <Link to={lienDemandeHotel(todo.demandeHotelId)} onClick={(e) => e.stopPropagation()}
                                className="mt-1 inline-flex w-fit items-center gap-1 text-xs font-medium text-emerald-700 hover:underline">
                                🏨 Voir la demande d'hôtel
                              </Link>
                            )}

                            <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                              <div className="min-w-0 text-xs text-slate-500">
                                <span className="font-mono font-medium text-slate-700">{todo.prestation?.numeroDos ?? '—'}</span>
                                <span className="text-slate-300"> · </span>
                                <span className="capitalize">{todo.prestation?.dossierCommunColab?.module?.nom ?? '—'}</span>
                              </div>
                              {!enEdition && actions(todo, true)}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            /* ── VUE LISTE ── */
            <div className="flex-1 overflow-y-auto pr-1">
              <div className="mb-4 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full divide-y divide-slate-100">
                  <thead className="bg-slate-50 text-left text-2xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date et heure</th>
                      <th className="px-4 py-3">Rappel</th>
                      <th className="px-4 py-3">Dossier</th>
                      <th className="px-4 py-3">Statut</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleTodos.map((todo) => {
                      const date = new Date(todo.rappel?.moment);
                      const termine = todo.rappel?.status === 'FAIT';
                      const urgence = urgenceDe(date, termine);
                      const enEdition = editingId === todo.rappel?.id;
                      return (
                        <tr key={todo.id} className={`align-top hover:bg-slate-50/70 ${termine ? 'opacity-60' : ''}`}>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex items-start gap-2.5">
                              <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${urgence.niveau ? STYLE_URGENCE[urgence.niveau].barre : 'bg-slate-200'}`} />
                              <div>
                                <p className="font-mono text-sm font-semibold text-slate-900">{heure(date)}</p>
                                <p className="text-xs capitalize text-slate-500">{date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                              </div>
                            </div>
                          </td>
                          <td className="max-w-[520px] px-4 py-3">
                            {enEdition ? edition(todo) : (
                              <div>
                                <p className={`line-clamp-2 text-sm ${termine ? 'text-slate-400 line-through' : 'text-slate-800'}`} title={todo.rappel?.objet}>{todo.rappel?.objet}</p>
                                <LigneDuRappel ligne={todo.prospectionLigne} />
                              </div>
                            )}
                            {todo.demandeHotelId && (
                              <Link to={lienDemandeHotel(todo.demandeHotelId)} onClick={(e) => e.stopPropagation()}
                                className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline">
                                🏨 Voir la demande d'hôtel
                              </Link>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs">
                            <p className="font-mono font-medium text-slate-700">{todo.prestation?.numeroDos ?? '—'}</p>
                            <p className="capitalize text-slate-500">{todo.prestation?.dossierCommunColab?.module?.nom ?? '—'}</p>
                          </td>
                          <td className="px-4 py-3">{badges(todo, urgence)}</td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end">{!enEdition && actions(todo)}</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <Pagination
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(l) => { setLimit(l); setPage(1); }}
            itemLabel="rappel"
          />
        </div>
      </main>
    </div>
  );
}
