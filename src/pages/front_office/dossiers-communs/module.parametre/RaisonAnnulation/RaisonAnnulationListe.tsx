import { useSelector, useDispatch } from 'react-redux';
import { useState } from 'react';
import { FiInbox, FiSearch, FiX } from 'react-icons/fi';
import type { RootState, AppDispatch } from '../../../../../app/store';
import { activateRaisonAnnulation, deactivateRaisonAnnulation } from '../../../../../app/front_office/parametre_ticketing/raisonAnnulationSlice';
import RaisonAnnulationModal from '../../../../../components/modals/RaisonAnnulationModal';

type Filtre = '' | 'ACTIF' | 'CREER' | 'INACTIF';

const STATUTS: Record<string, { cls: string; label: string }> = {
  ACTIF: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', label: 'Active' },
  CREER: { cls: 'bg-sky-50 text-sky-700 ring-sky-200', label: 'Créée' },
  INACTIF: { cls: 'bg-slate-100 text-slate-500 ring-slate-200', label: 'Inactive' },
};

const puce = (actif: boolean) =>
  `h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
    actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`;

export default function RaisonAnnulationListe() {
  const dispatch = useDispatch<AppDispatch>();
  const { items, loading, error } = useSelector((state: RootState) => state.raisonAnnulation);

  // Ligne en cours d'activation / désactivation
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [modalRaisonOpen, setModalRaisonOpen] = useState(false);
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState<Filtre>('');

  const basculer = async (id: string, activer: boolean) => {
    setLoadingId(id);
    await dispatch(activer ? activateRaisonAnnulation(id) : deactivateRaisonAnnulation(id));
    setLoadingId(null);
  };

  const q = recherche.trim().toLowerCase();
  const affichees = items.filter((i) => (!q || i.libelle.toLowerCase().includes(q)) && (!filtre || i.statut === filtre));
  const compte = (s: string) => items.filter((i) => i.statut === s).length;
  const filtresActifs = !!(q || filtre);
  const reinitialiser = () => { setRecherche(''); setFiltre(''); };

  return (
    <div className="space-y-4">

      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Raisons d'annulation</h2>
          <p className="text-xs text-slate-500">Seules les raisons actives sont proposées à l'agent lors d'une annulation.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher une raison…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-tableau outline-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
            {recherche && (
              <button type="button" onClick={() => setRecherche('')} title="Effacer"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
            )}
          </div>
          <button type="button" onClick={() => setModalRaisonOpen(true)}
            className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">
            + Nouvelle raison
          </button>
        </div>
      </div>

      {/* Filtres par statut */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setFiltre('')} className={puce(filtre === '')}>Toutes <span className="opacity-60">{items.length}</span></button>
        {(['ACTIF', 'CREER', 'INACTIF'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setFiltre(filtre === s ? '' : s)} className={puce(filtre === s)}>
            {STATUTS[s].label}s <span className="opacity-60">{compte(s)}</span>
          </button>
        ))}
      </div>

      {/* Tableau */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              {['Libellé', 'Statut', 'Créée le', ''].map((h) => (
                <th key={h} className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr><td colSpan={4} className="py-14 text-center text-tableau text-slate-400">Chargement des raisons d'annulation…</td></tr>
            ) : error && items.length === 0 ? (
              <tr><td colSpan={4} className="p-4"><div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">{error}</div></td></tr>
            ) : affichees.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-14 text-center text-slate-400">
                  <FiInbox size={24} className="mx-auto mb-2 opacity-40" />
                  <p className="text-tableau">{filtresActifs ? 'Aucune raison ne correspond à ces filtres.' : "Aucune raison d'annulation. Créez la première."}</p>
                  {filtresActifs && (
                    <button type="button" onClick={reinitialiser}
                      className="mt-3 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                      Réinitialiser les filtres
                    </button>
                  )}
                </td>
              </tr>
            ) : affichees.map((item) => {
              const enCours = loadingId === item.id;
              const actif = item.statut === 'ACTIF';
              const st = STATUTS[item.statut] ?? { cls: 'bg-slate-100 text-slate-500 ring-slate-200', label: item.statut };
              return (
                <tr key={item.id} className={`transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100 ${actif ? '' : 'text-slate-500'}`}>
                  <td className={`px-4 py-3 text-tableau font-medium ${actif ? 'text-slate-900' : 'text-slate-500'}`}>{item.libelle}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${st.cls}`}>{st.label}</span>
                  </td>
                  <td className="px-4 py-3 text-tableau text-slate-500 whitespace-nowrap">
                    {item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" onClick={() => basculer(item.id, !actif)} disabled={enCours}
                      className={`inline-flex h-8 min-w-[92px] items-center justify-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                        actif ? 'border-slate-200 bg-white text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700'
                          : 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'}`}>
                      {enCours && <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />}
                      {actif ? 'Désactiver' : 'Activer'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <RaisonAnnulationModal isOpen={modalRaisonOpen} onClose={() => setModalRaisonOpen(false)} />
    </div>
  );
}
