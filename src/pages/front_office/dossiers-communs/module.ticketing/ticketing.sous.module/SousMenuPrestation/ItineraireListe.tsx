import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../../../app/store';
import {
  fetchItineraires,
  deleteItineraire,
  updateItineraire,
  type Itineraire,
} from '../../../../../../app/front_office/parametre_ticketing/itineraireSlice';
import ItineraireModal from '../../../../../../components/modals/ItineraireModal';
import Pagination from '../../../../../../components/Pagination';
import { FiInbox, FiSearch, FiX } from 'react-icons/fi';
import { useDebouncedValue } from '../../../../../../hooks/useDebouncedValue';
import { toast } from '../../../../../../components/Toast/toast';

const useAppDispatch = () => useDispatch<AppDispatch>();

export default function ItineraireListe() {
  const dispatch = useAppDispatch();
  const { items, meta, loading, error } = useSelector((state: RootState) => state.itineraire);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [statutFilter, setStatutFilter] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItineraire, setEditingItineraire] = useState<Itineraire | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statutFilter]);

  const loadList = () => {
    dispatch(fetchItineraires({
      page,
      limit,
      search: debouncedSearch || undefined,
      statut: statutFilter || undefined,
    }));
  };

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, page, limit, debouncedSearch, statutFilter]);

  const openCreate = () => {
    setEditingItineraire(null);
    setModalOpen(true);
  };

  const openEdit = (itineraire: Itineraire) => {
    setEditingItineraire(itineraire);
    setModalOpen(true);
  };

  const handleToggleStatut = async (itineraire: Itineraire) => {
    setLoadingId(itineraire.id);
    const nextStatut = itineraire.statut === 'ACTIF' ? 'INACTIF' : 'ACTIF';
    const result = await dispatch(updateItineraire({ id: itineraire.id, statut: nextStatut }));
    if (updateItineraire.fulfilled.match(result)) {
      loadList();
    } else {
      toast.error((result.payload as string) || 'Erreur lors du changement de statut');
    }
    setLoadingId(null);
  };

  const handleDelete = async (itineraire: Itineraire) => {
    if (!window.confirm(`Supprimer l'itinéraire "${itineraire.libelle}" ?`)) return;
    setLoadingId(itineraire.id);
    const result = await dispatch(deleteItineraire(itineraire.id));
    if (deleteItineraire.fulfilled.match(result)) {
      toast.success('Itinéraire supprimé.');
      loadList();
    } else {
      // 409 si l'itinéraire est utilisé par une ligne (prospection ou attestation) : on propose de le désactiver
      const message = (result.payload as string) || 'Erreur lors de la suppression';
      setLoadingId(null);
      if (itineraire.statut === 'ACTIF'
        && window.confirm(`${message}\n\nVoulez-vous désactiver « ${itineraire.libelle} » à la place ?`)) {
        await handleToggleStatut(itineraire);
      } else if (itineraire.statut !== 'ACTIF') {
        toast.error(message, 'Suppression impossible');
      }
      return;
    }
    setLoadingId(null);
  };

  const puce = (actif: boolean) =>
    `h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
      actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`;
  const thCls = 'border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap';
  const filtresActifs = !!(search || statutFilter);

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Itinéraires</h2>
          <p className="text-xs text-slate-500">Trajets ville de départ → ville d'arrivée proposés dans la saisie des lignes. Seuls les actifs sont proposés.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-72">
            <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher (code, libellé, ville, pays)…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-tableau outline-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
            {search && (
              <button type="button" onClick={() => setSearch('')} title="Effacer"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
            )}
          </div>
          <button type="button" onClick={openCreate}
            className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">
            + Nouvel itinéraire
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setStatutFilter(v)} className={puce(statutFilter === v)}>{l}</button>
        ))}
        <p className="ml-auto text-xs text-slate-500"><span className="font-semibold text-slate-900">{meta.total}</span> itinéraire{meta.total > 1 ? 's' : ''}</p>
      </div>

      {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">{error}</div>}

      {/* Tableau */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className={thCls}>Itinéraire</th>
              <th className={thCls}>Départ</th>
              <th className={thCls}>Arrivée</th>
              <th className={thCls}>Vol par défaut</th>
              <th className={thCls}>Statut</th>
              <th className={`${thCls} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr><td colSpan={6} className="py-14 text-center text-tableau text-slate-400">Chargement des itinéraires…</td></tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-14 text-center text-slate-400">
                  <FiInbox size={24} className="mx-auto mb-2 opacity-40" />
                  <p className="text-tableau">{filtresActifs ? 'Aucun itinéraire ne correspond à ces filtres.' : 'Aucun itinéraire : la saisie des lignes ne propose aucun trajet.'}</p>
                  {filtresActifs ? (
                    <button type="button" onClick={() => { setSearch(''); setStatutFilter(''); }}
                      className="mt-3 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                      Réinitialiser les filtres
                    </button>
                  ) : (
                    <button type="button" onClick={openCreate}
                      className="mt-3 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">
                      + Créer le premier itinéraire
                    </button>
                  )}
                </td>
              </tr>
            ) : items.map((item) => {
              const enCours = loadingId === item.id;
              const actif = item.statut === 'ACTIF';
              return (
                <tr key={item.id} className={`transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100 ${loading ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className={`text-tableau font-semibold ${actif ? 'text-slate-900' : 'text-slate-500'}`}>{item.libelle}</p>
                    <p className="font-mono text-2xs text-slate-400">{item.code}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className="text-tableau text-slate-800">{item.villeDepart?.ville ?? '—'}</p>
                    <p className="text-2xs text-slate-400">{item.paysDepart?.pays}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className="text-tableau text-slate-800">{item.villeArrivee?.ville ?? '—'}</p>
                    <p className="text-2xs text-slate-400">{item.paysArrivee?.pays}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <p className="whitespace-nowrap">
                      <span className="font-mono">{item.aeroportsDepart?.map((a) => a.code).join('/') || '—'}</span>
                      <span className="mx-1 text-slate-400">→</span>
                      <span className="font-mono">{item.aeroportsArrivee?.map((a) => a.code).join('/') || '—'}</span>
                      {item.dureeVol && <span className="ml-2 tabular-nums">{item.dureeVol}</span>}
                    </p>
                    <p className="text-2xs text-slate-400">
                      {item.aeroportEscale ? `Escale ${item.aeroportEscale.code}${item.dureeEscale ? ` · ${item.dureeEscale}` : ''}` : 'Direct'}
                    </p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${
                      actif ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
                      {actif ? 'Actif' : 'Inactif'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {enCours && <span className="mr-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />}
                      <button type="button" onClick={() => openEdit(item)} disabled={enCours}
                        className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                        Modifier
                      </button>
                      <button type="button" onClick={() => handleToggleStatut(item)} disabled={enCours}
                        className={`h-8 rounded-md px-2.5 text-xs font-medium disabled:opacity-50 ${
                          actif ? 'text-slate-600 hover:bg-slate-100' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
                        {actif ? 'Désactiver' : 'Activer'}
                      </button>
                      <button type="button" onClick={() => handleDelete(item)} disabled={enCours}
                        className="h-8 rounded-md px-2.5 text-xs font-medium text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        title="Refusée si l'itinéraire est utilisé par une ligne">
                        Supprimer
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <Pagination
          meta={meta}
          onPageChange={setPage}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
          itemLabel="itinéraire"
        />
      </section>

      <ItineraireModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadList}
        editingItineraire={editingItineraire}
      />
    </div>
  );
}
