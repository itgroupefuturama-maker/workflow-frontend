// Qualités des bénéficiaires (Médecin, Infirmier…) — FRONTEND_PROMPT_PACKAGE_BILLET_LOT1.md §1
// Pas de suppression : activation / désactivation. Libellé unique sans tenir compte de la casse (backend).
import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiInbox } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../../app/store';
import {
  createQualite,
  fetchQualites,
  setQualiteActif,
  updateQualite,
  type Qualite,
} from '../../../../../app/front_office/parametre_ticketing/qualiteSlice';
import { toast } from '../../../../../components/Toast/toast';

const champCls =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-tableau text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200';

export default function QualiteListe() {
  const dispatch = useDispatch<AppDispatch>();
  const { items, loading, error } = useSelector((s: RootState) => s.qualite);

  const [filtre, setFiltre] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const [nouveau, setNouveau] = useState('');
  const [creating, setCreating] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLibelle, setEditLibelle] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    dispatch(fetchQualites());
  }, [dispatch]);

  const visibles = useMemo(
    () => items.filter((q) => filtre === '' || (filtre === 'ACTIF') === q.actif),
    [items, filtre]
  );

  const ajouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nouveau.trim()) return;
    setCreating(true);
    const res = await dispatch(createQualite(nouveau.trim()));
    setCreating(false);
    if (createQualite.fulfilled.match(res)) { toast.success(`Qualité « ${res.payload.libelle} » ajoutée`); setNouveau(''); }
    else toast.error((res.payload as string) || "Erreur lors de l'ajout de la qualité");
  };

  const enregistrer = async (q: Qualite) => {
    const libelle = editLibelle.trim();
    if (!libelle || libelle === q.libelle) { setEditId(null); return; }
    setBusyId(q.id);
    const res = await dispatch(updateQualite({ id: q.id, libelle }));
    setBusyId(null);
    if (updateQualite.fulfilled.match(res)) { toast.success('Qualité renommée'); setEditId(null); }
    else toast.error((res.payload as string) || 'Erreur lors du renommage');
  };

  const toggle = async (q: Qualite) => {
    setBusyId(q.id);
    const res = await dispatch(setQualiteActif({ id: q.id, actif: !q.actif }));
    setBusyId(null);
    if (!setQualiteActif.fulfilled.match(res)) toast.error((res.payload as string) || 'Erreur lors du changement de statut');
  };

  const puce = (actif: boolean) =>
    `h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
      actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`;
  const thCls = 'border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap';

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Qualités</h2>
          <p className="text-xs text-slate-500">Qualité d'un bénéficiaire (Médecin, Infirmier…). Sert à proposer les bonnes personnes pour les billets d'un package.</p>
        </div>
        <form onSubmit={ajouter} className="flex items-center gap-2">
          <input type="text" value={nouveau} onChange={(e) => setNouveau(e.target.value)} placeholder="Nouvelle qualité…" className={`${champCls} w-56`} />
          <button type="submit" disabled={creating || !nouveau.trim()}
            className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
            {creating ? 'Ajout…' : '+ Ajouter'}
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([['', 'Toutes'], ['ACTIF', 'Actives'], ['INACTIF', 'Inactives']] as const).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setFiltre(v)} className={puce(filtre === v)}>{l}</button>
        ))}
        <p className="ml-auto text-xs text-slate-500"><span className="font-semibold text-slate-900">{visibles.length}</span> qualité{visibles.length > 1 ? 's' : ''}</p>
      </div>

      {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">{error}</div>}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className={thCls}>Qualité</th>
              <th className={thCls}>Statut</th>
              <th className={`${thCls} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              <tr><td colSpan={3} className="py-14 text-center text-tableau text-slate-400">Chargement des qualités…</td></tr>
            ) : visibles.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-14 text-center text-slate-400">
                  <FiInbox size={24} className="mx-auto mb-2 opacity-40" />
                  <p className="text-tableau">{items.length === 0 ? 'Aucune qualité : ajoutez-en une (ex. Médecin).' : 'Aucune qualité ne correspond à ce filtre.'}</p>
                </td>
              </tr>
            ) : visibles.map((q) => {
              const enCours = busyId === q.id;
              const edition = editId === q.id;
              return (
                <tr key={q.id} className="transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                  <td className="px-4 py-3">
                    {edition ? (
                      <input type="text" value={editLibelle} autoFocus onChange={(e) => setEditLibelle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); enregistrer(q); }
                          if (e.key === 'Escape') { e.stopPropagation(); setEditId(null); }
                        }}
                        className={`${champCls} max-w-xs`} />
                    ) : (
                      <p className={`text-tableau font-semibold ${q.actif ? 'text-slate-900' : 'text-slate-500'}`}>{q.libelle}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${
                      q.actif ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
                      {q.actif ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {enCours && <span className="mr-1 h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />}
                      {edition ? (
                        <>
                          <button type="button" onClick={() => enregistrer(q)} disabled={enCours}
                            className="h-8 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">Enregistrer</button>
                          <button type="button" onClick={() => setEditId(null)} disabled={enCours}
                            className="h-8 rounded-md px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50">Annuler</button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => { setEditId(q.id); setEditLibelle(q.libelle); }} disabled={enCours}
                            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                            Renommer
                          </button>
                          <button type="button" onClick={() => toggle(q)} disabled={enCours}
                            title={q.actif ? 'Elle reste sur les articles et bénéficiaires qui l’ont déjà' : undefined}
                            className={`h-8 rounded-md px-2.5 text-xs font-medium disabled:opacity-50 ${
                              q.actif ? 'text-slate-600 hover:bg-slate-100' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
                            {q.actif ? 'Désactiver' : 'Activer'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
