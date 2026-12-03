import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  activateClientBeneficiaire,
  deactivateClientBeneficiaire,
  deleteClientBeneficiaire,
} from '../../../../../app/back_office/clientBeneficiairesSlice';
import type { ClientBeneficiaire } from '../../../../../app/back_office/clientBeneficiairesSlice';
import type { RootState, AppDispatch } from '../../../../../app/store';
import { FiAlertTriangle, FiLoader, FiSearch, FiTrash2, FiUserCheck } from 'react-icons/fi';
import TypeClientBadge from '../../../../../components/ui/TypeClientBadge';
import { AVATAR, initiales } from '../../../../../components/clientPanel/ficheUtils';
import { formatStatut } from '../../../../../utils/statut';
import AuditModal from '../../../../../components/AuditModal';
import { useNavigate } from 'react-router-dom';
import ModalFormBeneficiaire from '../modals/ModalFormBeneficiaire';

// ─── Modale de confirmation suppression ──────────────────────────────────────

function ModalConfirmDelete({
  client,
  onClose,
  onConfirm,
  loading,
}: {
  client: ClientBeneficiaire;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">

        {/* Header */}
        <div className="px-6 py-5 flex items-start gap-4">
          <div className="p-3 bg-red-50 rounded-xl border border-red-100 shrink-0">
            <FiAlertTriangle size={22} className="text-red-500" />
          </div>
          <div>
            <h3 className="font-bold text-gray-900 text-base">Supprimer ce bénéficiaire ?</h3>
            <p className="text-sm text-gray-500 mt-1">
              Cette action est <span className="font-bold text-red-500">irréversible</span>. Le bénéficiaire suivant sera définitivement supprimé :
            </p>
          </div>
        </div>

        {/* Carte client */}
        <div className="mx-6 mb-5 px-4 py-3 bg-gray-50 border border-gray-100 rounded-xl flex items-center gap-3">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl border border-indigo-100">
            <FiUserCheck size={16} />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900">{client.libelle}</p>
            <p className="text-2xs text-gray-400 font-mono uppercase">{client.code}</p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
          <button
            onClick={onClose}
            disabled={loading}
            className="text-sm px-5 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 font-bold transition-all disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="text-sm px-5 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {loading
              ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <FiTrash2 size={14} />
            }
            Supprimer définitivement
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Composant Principal ──────────────────────────────────────────────────────

const TabListeBeneficiaires = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();

  const { data: beneficiaires, loading } = useSelector(
    (state: RootState) => state.clientBeneficiaires
  );

  const [showModal, setShowModal]             = useState(false);
  const [editingClient, setEditingClient]     = useState<ClientBeneficiaire | null>(null);
  const [auditEntityId, setAuditEntityId]     = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [globalSearch, setGlobalSearch]       = useState('');
  const [deletingClient, setDeletingClient]   = useState<ClientBeneficiaire | null>(null); // ← nouveau
  const [deleteLoading, setDeleteLoading]     = useState(false);                           // ← nouveau
  const [searchFilters, setSearchFilters]     = useState({
    codeBen: true, libelleBen: true, codeFact: false, libelleFact: false,
  });

  const toggleFilter = (f: keyof typeof searchFilters) =>
    setSearchFilters(prev => ({ ...prev, [f]: !prev[f] }));

  const handleAction = async (actionFn: any, payload: any) => {
    await dispatch(actionFn(payload));
  };

  const handleConfirmDelete = async () => {
    if (!deletingClient) return;
    setDeleteLoading(true);
    await dispatch(deleteClientBeneficiaire({ id: deletingClient.id }));
    setDeleteLoading(false);
    setDeletingClient(null);
  };

  const filteredBeneficiaires = useMemo(() => {
    if (!globalSearch) return beneficiaires;
    const s = globalSearch.toLowerCase();
    return beneficiaires.filter((ben) => {
      const matchCodeBen     = searchFilters.codeBen     && ben.code.toLowerCase().includes(s);
      const matchLibelleBen  = searchFilters.libelleBen  && ben.libelle.toLowerCase().includes(s);
      const matchCodeFact    = searchFilters.codeFact    && ben.factures.some(f => f.clientFacture.code.toLowerCase().includes(s));
      const matchLibelleFact = searchFilters.libelleFact && ben.factures.some(f => f.clientFacture.libelle.toLowerCase().includes(s));
      return matchCodeBen || matchLibelleBen || matchCodeFact || matchLibelleFact;
    });
  }, [beneficiaires, globalSearch, searchFilters]);

  const champCls = 'h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200';
  const FILTRES: { id: keyof typeof searchFilters; label: string; actif: string }[] = [
    { id: 'codeBen',     label: 'Code bénéficiaire', actif: 'border-slate-900 bg-slate-900 text-white' },
    { id: 'libelleBen',  label: 'Nom bénéficiaire',  actif: 'border-slate-900 bg-slate-900 text-white' },
    { id: 'codeFact',    label: 'Code facturé',      actif: 'border-indigo-600 bg-indigo-600 text-white' },
    { id: 'libelleFact', label: 'Nom facturé',       actif: 'border-indigo-600 bg-indigo-600 text-white' },
  ];
  const STATUT: Record<string, string> = {
    ACTIF: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    CREER: 'border-sky-200 bg-sky-50 text-sky-700',
  };
  const action = 'rounded-md px-2 py-1 text-2xs font-medium transition-colors';

  return (
    <>
      {/* ── Filtres ── */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[220px] flex-1" title="Rechercher">
            <FiSearch size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" value={globalSearch} onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Rechercher par nom, code ou client facturé…"
              className={`${champCls} w-full pl-8 placeholder:text-slate-300`} />
          </label>
          <span className="text-2xs text-slate-400">Chercher dans :</span>
          {FILTRES.map((f) => (
            <button key={f.id} type="button" onClick={() => toggleFilter(f.id)} aria-pressed={searchFilters[f.id]}
              className={`h-7 rounded-full border px-2.5 text-2xs font-medium transition-colors ${searchFilters[f.id] ? f.actif : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-800'}`}>
              {f.label}
            </button>
          ))}
          {globalSearch && (
            <span className="ml-auto text-xs text-slate-500">
              <span className="font-semibold text-slate-900">{filteredBeneficiaires.length}</span> résultat{filteredBeneficiaires.length > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      {/* ── Tableau ── */}
      <main className="flex min-h-0 flex-1 flex-col px-4 py-3">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-10">
                <tr>
                  {['Bénéficiaire', 'Clients facturés', 'Type', 'Statut', 'Date application', ''].map((h, i) => (
                    <th key={h || i} className={`whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-2xs font-semibold text-slate-500 ${h ? 'text-left' : 'text-right'}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredBeneficiaires.map((client) => (
                  <tr key={client.id} className="group transition-colors hover:bg-slate-50">
                    <td className="border-b border-slate-100 px-3 py-2.5">
                      <button type="button" onClick={() => navigate(`/dossiers-communs/base-donnee/details/${client.id}`)}
                        className="flex items-center gap-2.5 text-left" title="Ouvrir le profilage">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-2xs font-bold ${AVATAR[client.typeClient ?? 'SIMPLE'] ?? AVATAR.SIMPLE}`}>
                          {initiales(client.libelle)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-slate-900 group-hover:underline">{client.libelle}</span>
                          <span className="block font-mono text-2xs text-slate-400">{client.code}</span>
                        </span>
                      </button>
                    </td>
                    <td className="border-b border-slate-100 px-3 py-2.5">
                      {client.factures.length === 0 ? (
                        <span className="text-xs text-slate-400">Aucun</span>
                      ) : (
                        <div className="flex max-w-[360px] flex-wrap gap-1">
                          {client.factures.map((f) => (
                            <span key={f.clientFacture.id} title={f.clientFacture.code}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-2xs text-slate-700">
                              {f.clientFacture.libelle}
                              <span className="font-mono text-slate-400">{f.clientFacture.code}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="border-b border-slate-100 px-3 py-2.5"><TypeClientBadge type={client.typeClient} /></td>
                    <td className="border-b border-slate-100 px-3 py-2.5">
                      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${STATUT[client.statut] ?? 'border-red-200 bg-red-50 text-red-600'}`}>
                        <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                        {formatStatut(client.statut)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap border-b border-slate-100 px-3 py-2.5 text-xs text-slate-500">
                      {new Date(client.dateApplication).toLocaleDateString('fr-FR')}
                    </td>
                    <td className="whitespace-nowrap border-b border-slate-100 px-3 py-2.5 text-right">
                      <div className="flex justify-end gap-0.5">
                        <button type="button" onClick={() => navigate(`/dossiers-communs/base-donnee/details/${client.id}`)}
                          className={`${action} text-slate-900 hover:bg-slate-100`}>Profilage</button>
                        <button type="button" onClick={() => navigate(`/dossiers-communs/client-beneficiaire/${client.id}/infos`)}
                          className={`${action} text-slate-600 hover:bg-slate-100 hover:text-slate-900`}>Infos</button>
                        <button type="button" onClick={() => navigate(`/parametre/client-beneficiaire/${client.id}`)}
                          className={`${action} text-slate-600 hover:bg-slate-100 hover:text-slate-900`}>Modifier</button>
                        <button type="button"
                          onClick={() => handleAction(client.statut === 'ACTIF' ? deactivateClientBeneficiaire : activateClientBeneficiaire, { id: client.id })}
                          className={`${action} ${client.statut === 'ACTIF' ? 'text-amber-700 hover:bg-amber-50' : 'text-emerald-700 hover:bg-emerald-50'}`}>
                          {client.statut === 'ACTIF' ? 'Désactiver' : 'Activer'}
                        </button>
                        <button type="button" onClick={() => { setAuditEntityId(client.id); setAuditEntityName(client.libelle); }}
                          className={`${action} text-slate-600 hover:bg-slate-100 hover:text-slate-900`}>Tracer</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {loading && beneficiaires.length === 0 && (
              <div className="flex items-center justify-center py-16 text-slate-400">
                <FiLoader size={18} className="mr-3 animate-spin text-slate-500" /> Chargement des bénéficiaires…
              </div>
            )}

            {!loading && filteredBeneficiaires.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                <FiUserCheck size={28} className="mb-3 opacity-40" />
                <p className="text-tableau">{globalSearch ? `Aucun bénéficiaire pour « ${globalSearch} ».` : 'Aucun bénéficiaire.'}</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Modals */}
      {showModal && (
        <ModalFormBeneficiaire
          editingClient={editingClient}
          onClose={() => { setShowModal(false); setEditingClient(null); }}
        />
      )}

      {/* ← Modale confirmation suppression */}
      {deletingClient && (
        <ModalConfirmDelete
          client={deletingClient}
          onClose={() => setDeletingClient(null)}
          onConfirm={handleConfirmDelete}
          loading={deleteLoading}
        />
      )}

      <AuditModal
        entity="CLIENT_BENEFICIAIRE"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </>
  );
};

export default TabListeBeneficiaires;