import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchClientBeneficiairesPaginated,
} from '../../app/back_office/clientBeneficiairesSlice';
// Gestion des clients bénéficiaires désormais assurée par l'équipe Odoo :
// cette page n'est plus qu'un écran d'affichage. La création, l'édition,
// l'activation/désactivation et la suppression sont conservées en commentaire
// ci-dessous pour une éventuelle réactivation future. Seul "Modifier" reste,
// renommé "Voir" en lecture seule.
// import {
//   createClientBeneficiaire,
//   updateClientBeneficiaire,
//   activateClientBeneficiaire,
//   deactivateClientBeneficiaire,
//   deleteClientBeneficiaire,
// } from '../../app/back_office/clientBeneficiairesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { ClientBeneficiaire } from '../../app/back_office/clientBeneficiairesSlice';
import { FiUsers, FiSearch, FiX, FiEye, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { ActionsLigne, BadgeStatut, MessageAdmin, PageAdmin, TableauAdmin, type ColonneAdmin } from '../../components/admin';
// import { FiPlus, FiX, FiCheckCircle } from 'react-icons/fi';
// import AuditModal from '../../components/AuditModal';
import { useNavigate } from 'react-router-dom';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

const useAppDispatch = () => useDispatch<AppDispatch>();

const ClientBeneficiairePage = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const {
    listData: beneficiaires = [],
    listMeta: meta = { total: 0, page: 1, limit: 10, totalPages: 1 },
    listLoading: loading,
    listError: globalError,
  } = useSelector((state: RootState) => state.clientBeneficiaires);

  // UI States — désactivés avec les actions (création/édition/audit)
  // const [activeModal, setActiveModal] = useState<'none' | 'form'>('none');
  // const [isSubmitting, setIsSubmitting] = useState(false);
  // const [editingClient, setEditingClient] = useState<ClientBeneficiaire | null>(null);
  // const [message, setMessage] = useState({ text: '', isError: false });

  // Form States
  // const [libelle, setLibelle] = useState('');
  // const [statut, setStatut] = useState<'ACTIF' | 'INACTIF'>('ACTIF');

  // const [typeClient, setTypeClient] = useState<'SIMPLE' | 'GOLD'| 'SILVER' | 'BRONZE' | 'VIP' >('SIMPLE');

  // Audit
  // const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  // const [auditEntityName, setAuditEntityName] = useState('');

  // États pour la recherche & les filtres serveur
  const [globalSearch, setGlobalSearch] = useState('');
  const debouncedSearch = useDebouncedValue(globalSearch, 400);
  const [statutFilter, setStatutFilter] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const [typeClientFilter, setTypeClientFilter] = useState<'' | 'SIMPLE' | 'GOLD' | 'SILVER' | 'BRONZE' | 'VIP'>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Revenir à la page 1 quand la recherche ou les filtres changent
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statutFilter, typeClientFilter]);

  const loadList = () => {
    dispatch(fetchClientBeneficiairesPaginated({
      page,
      limit,
      search: debouncedSearch || undefined,
      statut: statutFilter || undefined,
      typeClient: typeClientFilter || undefined,
    }));
  };

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, page, limit, debouncedSearch, statutFilter, typeClientFilter]);

  // const closeModals = () => {
  //   setActiveModal('none');
  //   setEditingClient(null);
  //   setLibelle('');
  //   setStatut('ACTIF');
  //   setTypeClient('SIMPLE');
  //   setMessage({ text: '', isError: false });
  // };

  // const handleAction = async (actionFn: any, payload: any) => {
  //   setIsSubmitting(true);
  //   await dispatch(actionFn(payload));
  //   loadList(); // resynchronise la page paginée après activation/désactivation/suppression
  //   setIsSubmitting(false);
  // };

  // const handleSubmit = async (e: React.FormEvent) => {
  //   e.preventDefault();
  //   setIsSubmitting(true);

  //   const dateApplication = new Date().toISOString();

  //   if (editingClient) {
  //     const result = await dispatch(updateClientBeneficiaire({ id: editingClient.id, libelle, statut, typeClient }));
  //     if (updateClientBeneficiaire.fulfilled.match(result)) {
  //       setMessage({ text: 'Client bénéficiaire mis à jour !', isError: false });
  //       loadList();
  //       setTimeout(closeModals, 1500);
  //     } else {
  //       setMessage({ text: 'Une erreur est survenue.', isError: true });
  //     }
  //   } else {
  //     const result = await dispatch(createClientBeneficiaire({ libelle, statut, typeClient, dateApplication }))
  //     if (createClientBeneficiaire.fulfilled.match(result)) {
  //       setMessage({ text: 'Client bénéficiaire créé !', isError: false });
  //       loadList();
  //       setTimeout(closeModals, 1500);
  //     } else {
  //       setMessage({ text: 'Une erreur est survenue.', isError: true });
  //     }
  //   }
  //   setIsSubmitting(false);
  // };

  // ── Affichage (lecture seule : création, édition et audit sont gérés dans Odoo ;
  //    l'ancien formulaire est dans l'historique git) ──
  const TYPES = ['SIMPLE', 'GOLD', 'SILVER', 'BRONZE', 'VIP'] as const;
  const STYLE_TYPE: Record<string, string> = {
    VIP: 'bg-violet-50 text-violet-700 ring-violet-200',
    GOLD: 'bg-amber-50 text-amber-700 ring-amber-200',
    SILVER: 'bg-slate-100 text-slate-600 ring-slate-300',
    BRONZE: 'bg-orange-50 text-orange-700 ring-orange-200',
    SIMPLE: 'bg-white text-slate-600 ring-slate-200',
  };
  const segment = (actif: boolean) =>
    `h-8 rounded-md px-3 text-xs font-medium transition-colors ${actif ? 'bg-white text-marine shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;
  const boutonPage = 'flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:hover:bg-white';
  const filtresActifs = !!(globalSearch || statutFilter || typeClientFilter);
  const reinitialiser = () => { setGlobalSearch(''); setStatutFilter(''); setTypeClientFilter(''); };
  const ouvrir = (id: string) => navigate(`/parametre/client-beneficiaire/${id}`);

  const colonnes: ColonneAdmin<ClientBeneficiaire>[] = [
    {
      cle: 'beneficiaire', titre: 'Bénéficiaire',
      rendu: (client) => (
        <div>
          <p className="font-semibold text-slate-900">{client.libelle}</p>
          <p className="font-mono text-2xs text-slate-400">{client.code}</p>
        </div>
      ),
    },
    {
      cle: 'factures', titre: 'Client(s) facturé(s)',
      rendu: (client) => client.factures.length === 0 ? (
        <span className="text-slate-300">—</span>
      ) : (
        <div className="flex flex-col gap-1">
          {client.factures.map((f) => (
            <p key={f.clientFacture.id} className="text-slate-700">
              {f.clientFacture.libelle}
              <span className="ml-1.5 font-mono text-2xs text-slate-400">{f.clientFacture.code}</span>
            </p>
          ))}
        </div>
      ),
    },
    {
      cle: 'type', titre: 'Type', className: 'whitespace-nowrap',
      rendu: (client) => client.typeClient ? (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${STYLE_TYPE[client.typeClient] ?? STYLE_TYPE.SIMPLE}`}>
          {client.typeClient.charAt(0) + client.typeClient.slice(1).toLowerCase()}
        </span>
      ) : <span className="text-slate-300">—</span>,
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28 whitespace-nowrap', rendu: (client) => <BadgeStatut statut={client.statut} /> },
    {
      cle: 'dateApplication', titre: "Date d'application", className: 'whitespace-nowrap',
      rendu: (client) => <span className="text-slate-500">{client.dateApplication ? new Date(client.dateApplication).toLocaleDateString('fr-FR') : '—'}</span>,
    },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-16',
      rendu: (client) => <ActionsLigne actions={[{ libelle: 'Voir', icone: <FiEye size={14} />, onClick: () => ouvrir(client.id) }]} />,
    },
  ];

  return (
    <PageAdmin
      surtitre="Commercial & Facturation"
      titre="Clients bénéficiaires"
      description="Bénéficiaires et clients facturés auxquels ils sont rattachés (gérés dans Odoo, lecture seule). Cliquez sur une ligne pour l'ouvrir."
      icone={<FiUsers size={16} />}
      accent="emeraude"
    >
      <MessageAdmin texte={globalError} erreur />

      <div className={loading && beneficiaires.length > 0 ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
        <TableauAdmin
        totalServeur={meta.total}
          colonnes={colonnes}
          lignes={beneficiaires}
          cleLigne={(c) => c.id}
          chargement={loading}
          onClicLigne={(c) => ouvrir(c.id)}
          libelleCompte="bénéficiaire"
          vide={
            <span className="flex flex-col items-center gap-3">
              {filtresActifs ? 'Aucun bénéficiaire ne correspond à ces filtres.' : 'Aucun bénéficiaire.'}
              {filtresActifs && (
                <button type="button" onClick={reinitialiser}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                  Réinitialiser les filtres
                </button>
              )}
            </span>
          }
          filtres={<>
            {/* Recherche côté serveur (debounce) — pas le filtre local de TableauAdmin */}
            <div className="relative w-full sm:w-72">
              <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="text" value={globalSearch} onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Rechercher un bénéficiaire (nom ou code)…" aria-label="Rechercher un bénéficiaire"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm placeholder:text-slate-400 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15" />
              {globalSearch && (
                <button type="button" onClick={() => setGlobalSearch('')} aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
              )}
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
                <button key={v} type="button" onClick={() => setStatutFilter(v)} className={segment(statutFilter === v)}>{l}</button>
              ))}
            </div>
            <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5">
              <button type="button" onClick={() => setTypeClientFilter('')} className={segment(typeClientFilter === '')}>Tous types</button>
              {TYPES.map((t) => (
                <button key={t} type="button" onClick={() => setTypeClientFilter(typeClientFilter === t ? '' : t)} className={segment(typeClientFilter === t)}>
                  {t.charAt(0) + t.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
            {filtresActifs && (
              <button type="button" onClick={reinitialiser}
                className="h-8 rounded-md px-3 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                Réinitialiser
              </button>
            )}
          </>}
        />
      </div>

      {/* Pagination serveur */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <span>
            Page <span className="font-semibold text-slate-700">{meta.totalPages === 0 ? 0 : meta.page}</span> / {meta.totalPages}
            {' · '}{meta.total} bénéficiaire{meta.total > 1 ? 's' : ''} au total
          </span>
          <label className="flex items-center gap-1.5">
            <span className="text-slate-400">Lignes</span>
            <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
              className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15">
              {[10, 25, 50, 100].map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className={boutonPage} onClick={() => setPage(Math.max(1, meta.page - 1))} disabled={meta.page <= 1} aria-label="Page précédente"><FiChevronLeft size={13} /></button>
          <button type="button" className={boutonPage} onClick={() => setPage(Math.min(meta.totalPages, meta.page + 1))} disabled={meta.page >= meta.totalPages} aria-label="Page suivante"><FiChevronRight size={13} /></button>
        </div>
      </div>
    </PageAdmin>
  );
};

export default ClientBeneficiairePage;
