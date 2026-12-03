import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  createTransaction,
  updateTransaction,
  activateTransaction,
  deactivateTransaction,
  deleteTransaction,
} from '../../app/back_office/transactionsSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Transaction } from '../../app/back_office/transactionsSlice';
import type { ModuleRef } from '../../app/back_office/commissionsSlice';
import { FiPlus, FiCalendar, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const TransactionPage = () => {
  const dispatch = useAppDispatch();

  const { data: transactions, loading: transLoading } = useSelector((state: RootState) => state.transactions);
  const { data: modules, loading: modulesLoading } = useSelector((state: RootState) => state.modules);
  const { data: types, loading: typesLoading } = useSelector((state: RootState) => state.transactionTypes);
  const { data: fournisseurs } = useSelector((state: RootState) => state.fournisseurs);

  // UI States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingTrans, setEditingTrans] = useState<Transaction | null>(null);
  const [message, setMessage] = useState({ text: '', isError: false });

  // Form states
  const [selectedModuleId, setSelectedModuleId] = useState('');
  const [selectedTypeId, setSelectedTypeId] = useState('');
  // const [dateApplication, setDateApplication] = useState('');

  // Audit
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');

  const loading = transLoading || modulesLoading || typesLoading;
  const [selectedFournisseurId, setSelectedFournisseurId] = useState('');
  const [aSupprimer, setASupprimer] = useState<Transaction | null>(null);

  const closeModals = () => {
    setIsModalOpen(false);
    setEditingTrans(null);
    setSelectedModuleId('');
    setSelectedTypeId('');
    // setDateApplication('');
    setSelectedFournisseurId('');
    setMessage({ text: '', isError: false });
  };

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage({ text: '', isError: false });

    // Date du jour au format ISO (ex: 2026-01-05T10:30:00.000Z)
    const today = new Date().toISOString();

    const basePayload = {
      moduleId: selectedModuleId,
      transactionId: selectedTypeId,
      dateApplication: today, // ← Automatique !
      fournisseurId: selectedFournisseurId || undefined,
    };

    let action;
    if (editingTrans) {
      action = updateTransaction({
        id: editingTrans.id,
        ...basePayload,
      });
    } else {
      action = createTransaction(basePayload);
    }

    const result = await dispatch(action);

    if (createTransaction.fulfilled.match(result) || updateTransaction.fulfilled.match(result)) {
      setMessage({ text: editingTrans ? 'Transaction mise à jour !' : 'Transaction planifiée !', isError: false });
      setTimeout(closeModals, 1500);
    } else {
      setMessage({ text: 'Une erreur est survenue.', isError: true });
    }
    setIsSubmitting(false);
  };

  const handleAction = async (actionFn: any, id: string) => {
    setIsSubmitting(true);
    await dispatch(actionFn({ id }));
    setIsSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    setIsSubmitting(true);
    await dispatch(deleteTransaction({ id }));
    setIsSubmitting(false);
  };

  const openEdit = (trans: Transaction) => {
    setEditingTrans(trans);
    setSelectedModuleId(trans.moduleId || '');
    setSelectedTypeId(trans.transactionId || trans.transactiontype?.id || '');
    // setDateApplication(trans.dateApplication.slice(0, 16));
    setSelectedFournisseurId(trans.fournisseur?.id || ''); // ← Pré-sélection
    setIsModalOpen(true);
  };

  const pastille = (valeur?: string | null) => valeur
    ? <span className="whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 font-mono text-2xs font-medium text-slate-700">{valeur}</span>
    : <span className="italic text-slate-300">—</span>;

  const colonnes: ColonneAdmin<Transaction>[] = [
    {
      cle: 'code', titre: 'Code prestation',
      rendu: (t) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{t.module?.code}</span>,
    },
    { cle: 'prestation', titre: 'Prestation', rendu: (t) => <span className="whitespace-nowrap font-medium text-slate-900">{t.module?.nom}</span> },
    {
      cle: 'fournisseur', titre: 'Fournisseur',
      rendu: (t) => t.fournisseur?.libelle
        ? <span className="whitespace-nowrap text-slate-700">{t.fournisseur.libelle}</span>
        : <span className="italic text-slate-300">—</span>,
    },
    { cle: 'statut', titre: 'Statut', rendu: (t) => <BadgeStatut statut={t.status} /> },
    {
      cle: 'date', titre: 'Date app.',
      rendu: (t) => <span className="whitespace-nowrap tabular-nums text-slate-500">{new Date(t.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>,
    },
    { cle: 'type', titre: 'Type transaction', rendu: (t) => <span className="whitespace-nowrap font-medium text-slate-900">{t.transactiontype?.transactionType ?? '—'}</span> },
    { cle: 'event', titre: 'Événement', rendu: (t) => pastille(t.transactiontype?.event) },
    { cle: 'approbBcClient', titre: 'Approb. BC client', rendu: (t) => pastille(t.transactiontype?.approbation_BC_Client) },
    { cle: 'factureClient', titre: 'Facture client', rendu: (t) => pastille(t.transactiontype?.creation_Facture_Client) },
    { cle: 'bcFourn', titre: 'BC fourn.', rendu: (t) => pastille(t.transactiontype?.creation_BC_Fournisseur) },
    { cle: 'approbBcFourn', titre: 'Approb. BC fourn.', rendu: (t) => pastille(t.transactiontype?.approbation_BC_Fournisseur) },
    { cle: 'brFourn', titre: 'BR fourn.', rendu: (t) => pastille(t.transactiontype?.creation_BR_Fournisseur) },
    { cle: 'factureFourn', titre: 'Facture fourn.', rendu: (t) => pastille(t.transactiontype?.creation_Facture_Fournisseur) },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (t) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEdit(t) },
          {
            libelle: t.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: t.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAction(t.status === 'ACTIF' ? deactivateTransaction : activateTransaction, t.id),
          },
          { libelle: 'Tracer', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(t.id); setAuditEntityName(t.transactiontype?.transactionType || 'N/A'); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(t) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Transactions"
      titre="Transactions"
      description="Programmez l'exécution des flux de transactions par module."
      icone={<FiCalendar size={16} />}
      accent="ciel"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => { closeModals(); setIsModalOpen(true); }}>
          Nouvelle transaction
        </BoutonAdmin>
      }
    >
      <TableauAdmin
        colonnes={colonnes}
        lignes={transactions}
        cleLigne={(t) => t.id}
        chargement={loading}
        texteRecherche={(t) => [
          t.module?.nom, t.module?.code, t.transactiontype?.transactionType, t.transactiontype?.event,
          t.fournisseur?.libelle, t.fournisseur?.code, t.status,
        ].filter(Boolean).join(' ')}
        placeholderRecherche="Rechercher une transaction, un module, un fournisseur…"
        libelleCompte="transaction"
        vide="Aucune transaction. Créez la première avec « Nouvelle transaction »."
      />

      <ModalAdmin
        ouvert={isModalOpen}
        titre={editingTrans ? 'Modifier la transaction' : 'Nouvelle transaction'}
        sousTitre={editingTrans
          ? `${editingTrans.module?.nom ?? ''} · ${editingTrans.transactiontype?.transactionType ?? ''}`
          : 'Paramètres › Transactions'}
        icone={<FiCalendar size={15} />}
        onFermer={closeModals}
        onSubmit={handleCreateOrUpdate}
        enCours={isSubmitting}
        libelleValider={editingTrans ? 'Mettre à jour' : 'Confirmer'}
      >
        <ChampAdmin libelle="Module cible" requis>
          <select value={selectedModuleId} onChange={(e) => setSelectedModuleId(e.target.value)} required className={inputAdmin}>
            <option value="">Sélectionner un module…</option>
            {modules.map((m: ModuleRef) => (
              <option key={m.id} value={m.id}>{m.nom} ({m.code})</option>
            ))}
          </select>
        </ChampAdmin>

        <ChampAdmin libelle="Type de flux" requis>
          <select value={selectedTypeId} onChange={(e) => setSelectedTypeId(e.target.value)} required className={inputAdmin}>
            <option value="">Sélectionner un type…</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>{t.transactionType} — {t.event}</option>
            ))}
          </select>
        </ChampAdmin>

        <ChampAdmin
          libelle="Fournisseur associé"
          aide={selectedFournisseurId
            ? 'Ce prestataire sera lié à cette transaction.'
            : 'Aucun prestataire spécifique pour cette transaction.'}
        >
          <select value={selectedFournisseurId} onChange={(e) => setSelectedFournisseurId(e.target.value)} className={inputAdmin}>
            <option value="">Aucun fournisseur (désassocier)</option>
            {fournisseurs
              .filter(f => f.status === 'ACTIF' || f.status === 'CREER')
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.libelle} ({f.code})
                </option>
              ))}
          </select>
        </ChampAdmin>

        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer la transaction"
        message={aSupprimer
          ? `Supprimer définitivement la transaction « ${aSupprimer.module?.nom ?? ''} — ${aSupprimer.transactiontype?.transactionType ?? ''} » ?`
          : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => { if (aSupprimer) await handleDelete(aSupprimer.id); setASupprimer(null); }}
      />

      <AuditModal
        entity="TRANSACTION"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </PageAdmin>
  );
};

export default TransactionPage;
