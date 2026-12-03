import { useState, useEffect } from 'react';
import { onClientFactureMaj } from '../../service/notifications';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchClientFacturesPaginated,
  activateClientFacture,
  deactivateClientFacture,
  deleteClientFacture,
} from '../../app/back_office/clientFacturesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import {
  FiSearch, FiArrowUp, FiArrowDown, FiUsers, FiX, FiEye, FiActivity, FiToggleLeft, FiToggleRight, FiTrash2,
  FiChevronLeft, FiChevronRight,
} from 'react-icons/fi';
import { ActionsLigne, BadgeStatut, PageAdmin, TableauAdmin, type ColonneAdmin } from '../../components/admin';
import ConfirmDialog from '../../components/ConfirmDialog';
import AuditModal from '../../components/AuditModal';
import TypeClientBadge from '../../components/ui/TypeClientBadge';
import type { ClientFacture } from '../../app/back_office/clientFacturesSlice';
import { useNavigate } from 'react-router-dom';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { fmtCredit } from '../../utils/format';

const useAppDispatch = () => useDispatch<AppDispatch>();

// type ActionMode = 'tracer' | 'modifier' | 'activer' | 'supprimer';

const ClientFacturePage = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const {
    listData: clients = [],
    listMeta: meta = { total: 0, page: 1, limit: 10, totalPages: 1 },
    listLoading: loading,
  } = useSelector(
    (state: RootState) => state.clientFactures
  );

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebouncedValue(searchTerm, 400);
  const [statutFilter, setStatutFilter] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  // Client à supprimer (confirmation via ConfirmDialog, remplace window.confirm)
  const [clientASupprimer, setClientASupprimer] = useState<ClientFacture | null>(null);

  type ActionMode = 'modifier' | 'tracer' | 'activer' | 'supprimer';
  // Nouveau état pour le mode d'action sélectionné
  const [selectedAction] = useState<ActionMode>('modifier');

  // Revenir à la page 1 quand la recherche ou le filtre changent
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statutFilter]);

  const loadList = () => {
    dispatch(fetchClientFacturesPaginated({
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

  // Client modifié dans Odoo (socket `client-facture:maj`) : recharger la page s'il y est affiché
  // et que ses données ont changé (rien à faire si seule la limite de crédit a changé).
  useEffect(() => onClientFactureMaj((e) => {
    if (e.champsModifies?.length && clients.some((c) => c.id === e.clientFactureId)) loadList();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [clients, page, limit, debouncedSearch, statutFilter]);

  // Tri local — ne trie que la page actuellement chargée (le backend ne propose pas
  // encore de paramètre de tri sur cet endpoint).
  const sortedClients = [...clients].sort((a, b) => {
    const dateA = new Date(a.dateApplication).getTime();
    const dateB = new Date(b.dateApplication).getTime();
    return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
  });

  const handleAction = async (actionFn: any, payload: any) => {
    setIsSubmitting(true);
    await dispatch(actionFn(payload));
    loadList(); // resynchronise la page paginée après création/modif/activation/suppression
    setIsSubmitting(false);
  };

  const openAudit = (clientFacture: ClientFacture) => {
    setAuditEntityId(clientFacture.id);
    setAuditEntityName(clientFacture.libelle);
  };

  const closeAudit = () => {
    setAuditEntityId(null);
    setAuditEntityName('');
  };

  // Fonction pour gérer le clic sur une ligne → aller aux détails
  const handleRowClick = (clientId: string) => {
    navigate(`/parametre/client-facture/${clientId}`);
  };

  // Groupes de colonnes : TableauAdmin n'a qu'une ligne d'en-tête, le groupe est indiqué par une
  // pastille colorée devant chaque titre (+ infobulle) et rappelé dans la légende au-dessus du tableau.
  const GROUPES = {
    client: { label: 'Client', couleur: '#64748b' },
    vol: { label: 'Commission par type de vol', couleur: '#4f46e5' },
    credit: { label: 'Commission par crédit', couleur: '#d97706' },
    suivi: { label: 'Suivi', couleur: '#0f766e' },
  };
  const titre = (g: keyof typeof GROUPES, libelle: string) => (
    <span className="inline-flex items-center gap-1.5" title={GROUPES[g].label}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: GROUPES[g].couleur }} aria-hidden="true" />
      {libelle}
    </span>
  );
  const pct = (v: number | string | null | undefined) =>
    v === null || v === undefined || v === '' ? <span className="text-slate-300">—</span> : <>{v} %</>;
  const num = 'whitespace-nowrap tabular-nums text-slate-700';
  const sep = 'border-l border-slate-100';
  const filtresActifs = !!(searchTerm || statutFilter);

  const colonnes: ColonneAdmin<ClientFacture>[] = [
    {
      cle: 'client', titre: titre('client', 'Client facturé'), className: 'whitespace-nowrap',
      rendu: (client) => (
        <div>
          <p className="font-semibold text-slate-900">{client.libelle}</p>
          <p className="flex items-center gap-1.5 font-mono text-2xs text-slate-400">
            {client.code}
            <TypeClientBadge type={client.typeClient} />
          </p>
        </div>
      ),
    },
    {
      cle: 'profilRisque', titre: titre('client', 'Profil risque'), className: 'whitespace-nowrap',
      rendu: (client) => client.profilRisque
        ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600 ring-1 ring-slate-200/70">{client.profilRisque}</span>
        : <span className="text-slate-300">—</span>,
    },
    { cle: 'tauxBase', titre: titre('vol', 'Taux base'), align: 'droite', className: `${num} ${sep}`, rendu: (c) => <span className="font-semibold text-slate-900">{pct(c.tauxBase)}</span> },
    { cle: 'volDomestique', titre: titre('vol', 'Domestique'), align: 'droite', className: num, rendu: (c) => pct(c.volDomestique) },
    { cle: 'volRegional', titre: titre('vol', 'Régional'), align: 'droite', className: num, rendu: (c) => pct(c.volRegional) },
    { cle: 'longCourrier', titre: titre('vol', 'Long courrier'), align: 'droite', className: num, rendu: (c) => pct(c.longCourrier) },
    { cle: 'auComptant', titre: titre('credit', 'Comptant'), align: 'droite', className: `${num} ${sep}`, rendu: (c) => pct(c.auComptant) },
    { cle: 'credit15jrs', titre: titre('credit', '15 j'), align: 'droite', className: num, rendu: (c) => pct(c.credit15jrs) },
    { cle: 'credit30jrs', titre: titre('credit', '30 j'), align: 'droite', className: num, rendu: (c) => pct(c.credit30jrs) },
    { cle: 'credit60jrs', titre: titre('credit', '60 j'), align: 'droite', className: num, rendu: (c) => pct(c.credit60jrs) },
    { cle: 'credit90jrs', titre: titre('credit', '90 j'), align: 'droite', className: num, rendu: (c) => pct(c.credit90jrs) },
    { cle: 'creditdefault', titre: titre('credit', 'Crédit par défaut'), className: 'whitespace-nowrap text-slate-700', rendu: (c) => fmtCredit(c.creditdefault) },
    {
      cle: 'beneficiaires', titre: titre('suivi', 'Bénéficiaires'), className: sep,
      rendu: (client) => client.beneficiaires.length === 0 ? (
        <span className="text-slate-300">—</span>
      ) : (
        <div className="flex max-w-[260px] flex-wrap gap-1">
          {client.beneficiaires.slice(0, 2).map((link, idx) => (
            <span key={idx} title={link.clientBeneficiaire?.libelle}
              className="max-w-[120px] truncate rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600 ring-1 ring-slate-200/70">
              {link.clientBeneficiaire?.libelle || '?'}
            </span>
          ))}
          {client.beneficiaires.length > 2 && (
            <span title={client.beneficiaires.slice(2).map((l) => l.clientBeneficiaire?.libelle).join(', ')}
              className="rounded-full px-1.5 py-0.5 text-2xs font-medium text-slate-500">
              +{client.beneficiaires.length - 2}
            </span>
          )}
        </div>
      ),
    },
    { cle: 'statut', titre: titre('suivi', 'Statut'), className: 'whitespace-nowrap', rendu: (c) => <BadgeStatut statut={c.statut} /> },
    {
      cle: 'dateApplication', titre: titre('suivi', "Date d'application"), className: 'whitespace-nowrap',
      rendu: (c) => <span className="text-slate-500">{c.dateApplication ? new Date(c.dateApplication).toLocaleDateString('fr-FR') : '—'}</span>,
    },
    {
      // Colonne d'action figée à droite (le tableau est large)
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite',
      className: 'sticky right-0 w-14 border-l border-slate-100 bg-white',
      rendu: (client) => (
        <ActionsLigne actions={[
          { libelle: 'Tracer', icone: <FiActivity size={14} />, onClick: () => openAudit(client), masque: selectedAction !== 'tracer' },
          { libelle: 'Voir', icone: <FiEye size={14} />, onClick: () => navigate(`/parametre/client-facture/${client.id}`), masque: selectedAction !== 'modifier' },
          {
            libelle: client.statut === 'ACTIF' ? 'Désactiver' : 'Activer',
            icone: client.statut === 'ACTIF' ? <FiToggleRight size={14} /> : <FiToggleLeft size={14} />,
            ton: client.statut === 'ACTIF' ? 'alerte' : 'succes',
            onClick: () => handleAction(client.statut === 'ACTIF' ? deactivateClientFacture : activateClientFacture, { id: client.id }),
            masque: selectedAction !== 'activer', desactive: isSubmitting,
          },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setClientASupprimer(client), masque: selectedAction !== 'supprimer', desactive: isSubmitting },
        ]} />
      ),
    },
  ];

  const segment = (actif: boolean) =>
    `h-8 rounded-md px-3 text-xs font-medium transition-colors ${actif ? 'bg-white text-marine shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;
  const boutonPage = 'flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:hover:bg-white';

  return (
    <PageAdmin
      surtitre="Commercial & Facturation"
      titre="Clients facturés"
      description="Taux de commission par type de vol et par crédit, bénéficiaires rattachés. Cliquez sur une ligne pour ouvrir le client."
      icone={<FiUsers size={16} />}
      accent="emeraude"
    >
      <TableauAdmin
        totalServeur={meta.total}
        colonnes={colonnes}
        lignes={sortedClients}
        cleLigne={(c) => c.id}
        chargement={loading}
        onClicLigne={(c) => handleRowClick(c.id)}
        libelleCompte="client"
        vide={
          <span className="flex flex-col items-center gap-3">
            {searchTerm ? `Aucun client ne correspond à « ${searchTerm} ».` : 'Aucun client facturé.'}
            {filtresActifs && (
              <button type="button" onClick={() => { setSearchTerm(''); setStatutFilter(''); }}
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
            <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Rechercher un client (nom ou code)…" aria-label="Rechercher un client"
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm placeholder:text-slate-400 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15" />
            {searchTerm && (
              <button type="button" onClick={() => setSearchTerm('')} aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
            )}
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setStatutFilter(v)} className={segment(statutFilter === v)}>{l}</button>
            ))}
          </div>
          <button type="button" onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            title="Trie la page affichée par date d'application"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900">
            Date : {sortOrder === 'desc' ? 'plus récent' : 'plus ancien'}
            {sortOrder === 'desc' ? <FiArrowDown size={12} /> : <FiArrowUp size={12} />}
          </button>
          <span className="hidden items-center gap-3 text-2xs text-slate-400 xl:inline-flex">
            {Object.values(GROUPES).map((g) => (
              <span key={g.label} className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: g.couleur }} aria-hidden="true" />{g.label}
              </span>
            ))}
          </span>
        </>}
      />

      {/* Pagination serveur */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          <span>
            Page <span className="font-semibold text-slate-700">{meta.totalPages === 0 ? 0 : meta.page}</span> / {meta.totalPages}
            {' · '}{meta.total} client{meta.total > 1 ? 's' : ''} au total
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

      <AuditModal
        entity="CLIENT_FACTURE"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={closeAudit}
      />

      <ConfirmDialog
        isOpen={!!clientASupprimer}
        title="Supprimer le client facturé"
        message="Supprimer définitivement ce client facturé ?"
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setClientASupprimer(null)}
        onConfirm={async () => {
          if (!clientASupprimer) return;
          await handleAction(deleteClientFacture, { id: clientASupprimer.id });
          setClientASupprimer(null);
        }}
      />
    </PageAdmin>
  );
};

export default ClientFacturePage;
