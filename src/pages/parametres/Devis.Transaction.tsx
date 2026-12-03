import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchDevisTransactions,
  createDevisTransaction,
  updateDevisTransaction,
  activateDevisTransaction,
  deactivateDevisTransaction,
  deleteDevisTransaction,
} from '../../app/back_office/devisTransactionsSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { DevisTransaction } from '../../app/back_office/devisTransactionsSlice';
import { FiPlus, FiFileText, FiPackage, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

type OuiNonButtonProps = {
  value: 'OUI' | 'NON';
  setValue: (v: 'OUI' | 'NON') => void;
  label: string;
};

// Bascule OUI / NON (contrôle segmenté, même style que les onglets du back office)
const OuiNonButton: React.FC<OuiNonButtonProps> = ({ value, setValue, label }) => (
  <div className="flex flex-col gap-1">
    <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-slate-100 p-0.5">
      {(['OUI', 'NON'] as const).map((opt) => (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={value === opt}
          onClick={() => setValue(opt)}
          className={`h-8 flex-1 rounded-md px-3 text-xs font-medium transition-colors ${value === opt ? 'bg-white text-marine shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
        >
          {opt === 'OUI' ? 'Oui' : 'Non'}
        </button>
      ))}
    </div>
  </div>
);

const BooleanBadge = ({ value }: { value: string }) => (
  <span className={`rounded-full px-2 py-0.5 text-2xs font-semibold ${value === 'OUI' ? 'bg-blue-50 text-marine ring-1 ring-blue-100' : 'text-slate-300'}`}>
    {value}
  </span>
);

const useAppDispatch = () => useDispatch<AppDispatch>();

const DevisTransactionPage = () => {
  const dispatch = useAppDispatch();
  const { data: devisTransactions, loading, error: globalError } = useSelector((state: RootState) => state.devisTransactions);
  const { data: modules } = useSelector((state: RootState) => state.modules);

  useEffect(() => {
    dispatch(fetchDevisTransactions());
  }, [dispatch]);

  const [activeModal, setActiveModal] = useState<'none' | 'form'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingItem, setEditingItem] = useState<DevisTransaction | null>(null);
  const [message, setMessage] = useState({ text: '', isError: false });

  // Form states
  const [moduleId, setModuleId] = useState('');
  const [multiDevise, setMultiDevise] = useState<'OUI' | 'NON'>('OUI');
  const [devisPrestataire, setDevisPrestataire] = useState<'OUI' | 'NON'>('OUI');
  const [devisClient, setDevisClient] = useState<'OUI' | 'NON'>('NON');
  const [bcPrestataire, setBcPrestataire] = useState<'OUI' | 'NON'>('OUI');
  const [bcClient, setBcClient] = useState<'OUI' | 'NON'>('NON');
  const [facturationClient, setFacturationClient] = useState<'OUI' | 'NON'>('OUI');
  const [facturationPrestataire, setFacturationPrestataire] = useState<'OUI' | 'NON'>('NON');

  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [aSupprimer, setASupprimer] = useState<DevisTransaction | null>(null);

  const closeModal = () => {
    setActiveModal('none');
    setEditingItem(null);
    setModuleId('');
    setMultiDevise('OUI');
    setDevisPrestataire('OUI');
    setDevisClient('NON');
    setBcPrestataire('OUI');
    setBcClient('NON');
    setFacturationClient('OUI');
    setFacturationPrestataire('NON');
    setMessage({ text: '', isError: false });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const payload = {
      moduleId,
      multiDevise,
      devisPrestataire,
      devisClient,
      bcPrestataire,
      bcClient,
      facturationClient,
      facturationPrestataire,
    };

    if (editingItem) {
      const result = await dispatch(updateDevisTransaction({ id: editingItem.id, ...payload }));
      if (updateDevisTransaction.fulfilled.match(result)) {
        setMessage({ text: 'Configuration mise à jour !', isError: false });
        setTimeout(closeModal, 1500);
      } else {
        setMessage({ text: 'Erreur lors de la mise à jour.', isError: true });
      }
    } else {
      const result = await dispatch(createDevisTransaction(payload));
      if (createDevisTransaction.fulfilled.match(result)) {
        setMessage({ text: 'Configuration créée !', isError: false });
        setTimeout(closeModal, 1500);
      } else {
        setMessage({ text: 'Erreur lors de la création.', isError: true });
      }
    }
    setIsSubmitting(false);
  };

  const openEdit = (item: DevisTransaction) => {
    setEditingItem(item);
    setModuleId(item.moduleId);
    setMultiDevise(item.multiDevise);
    setDevisPrestataire(item.devisPrestataire);
    setDevisClient(item.devisClient);
    setBcPrestataire(item.bcPrestataire);
    setBcClient(item.bcClient);
    setFacturationClient(item.facturationClient);
    setFacturationPrestataire(item.facturationPrestataire);
    setActiveModal('form');
  };

  const champsOuiNon: { cle: keyof DevisTransaction; titre: string }[] = [
    { cle: 'multiDevise', titre: 'Multi devise' },
    { cle: 'devisPrestataire', titre: 'Devis prest.' },
    { cle: 'devisClient', titre: 'Devis client' },
    { cle: 'bcPrestataire', titre: 'BC prest.' },
    { cle: 'bcClient', titre: 'BC client' },
    { cle: 'facturationClient', titre: 'Fact. client' },
    { cle: 'facturationPrestataire', titre: 'Fact. prest.' },
  ];

  const colonnes: ColonneAdmin<DevisTransaction>[] = [
    {
      cle: 'module', titre: 'Module',
      rendu: (item) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
            <FiPackage size={15} />
          </span>
          <div className="leading-tight">
            <p className="font-medium text-slate-900">{item.module.nom}</p>
            <p className="font-mono text-2xs text-slate-400">{item.module.code}</p>
          </div>
        </div>
      ),
    },
    ...champsOuiNon.map((c): ColonneAdmin<DevisTransaction> => ({
      cle: c.cle, titre: c.titre, align: 'centre', rendu: (item) => <BooleanBadge value={item[c.cle] as string} />,
    })),
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (item) => <BadgeStatut statut={item.status} /> },
    {
      cle: 'date', titre: "Date d'application", className: 'whitespace-nowrap',
      rendu: (item) => <span className="text-xs text-slate-500">{new Date(item.dateApplication).toLocaleDateString('fr-FR')}</span>,
    },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (item) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEdit(item) },
          {
            libelle: item.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: item.status === 'ACTIF' ? 'alerte' : 'succes',
            onClick: () => dispatch(item.status === 'ACTIF' ? deactivateDevisTransaction(item.id) : activateDevisTransaction(item.id)),
          },
          { libelle: 'Tracer', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(item.id); setAuditEntityName(item.module.nom); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(item) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Commercial & Facturation"
      titre="Gestion de devise par transaction"
      description="Configuration des devis, bons de commande et facturation par module."
      icone={<FiFileText size={16} />}
      accent="emeraude"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setActiveModal('form')}>
          Nouvelle configuration
        </BoutonAdmin>
      }
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={devisTransactions}
        cleLigne={(item) => item.id}
        chargement={loading}
        texteRecherche={(item) => `${item.module?.nom ?? ''} ${item.module?.code ?? ''}`}
        placeholderRecherche="Rechercher un module…"
        libelleCompte="configuration"
        vide="Aucune configuration. Créez la première avec « Nouvelle configuration »."
      />

      <ModalAdmin
        ouvert={activeModal === 'form'}
        titre={editingItem ? 'Modifier la configuration devis' : 'Nouvelle configuration devis'}
        sousTitre={editingItem ? `${editingItem.module?.nom ?? ''} · ${editingItem.module?.code ?? ''}` : 'Paramètres › Commercial & Facturation'}
        icone={<FiFileText size={15} />}
        onFermer={closeModal}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
        libelleValider="Confirmer"
        largeur="max-w-2xl"
      >
        <ChampAdmin libelle="Module concerné" requis>
          <select value={moduleId} onChange={(e) => setModuleId(e.target.value)} required className={inputAdmin}>
            <option value="">Sélectionner un module</option>
            {modules.map((mod) => (
              <option key={mod.id} value={mod.id}>
                {mod.nom} ({mod.code})
              </option>
            ))}
          </select>
        </ChampAdmin>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <OuiNonButton value={multiDevise} setValue={setMultiDevise} label="Multi-devise autorisée" />
          <OuiNonButton value={devisPrestataire} setValue={setDevisPrestataire} label="Devis prestataire" />
          <OuiNonButton value={devisClient} setValue={setDevisClient} label="Devis client" />
          <OuiNonButton value={bcPrestataire} setValue={setBcPrestataire} label="Bon de commande prestataire" />
          <OuiNonButton value={bcClient} setValue={setBcClient} label="Bon de commande client" />
          <OuiNonButton value={facturationClient} setValue={setFacturationClient} label="Facturation client" />
          <OuiNonButton value={facturationPrestataire} setValue={setFacturationPrestataire} label="Facturation prestataire" />
        </div>

        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer la configuration"
        message={aSupprimer ? `Supprimer la configuration devis du module « ${aSupprimer.module?.nom ?? ''} » ?` : ''}
        confirmLabel="Supprimer"
        onClose={() => setASupprimer(null)}
        onConfirm={() => {
          if (aSupprimer) dispatch(deleteDevisTransaction(aSupprimer.id));
          setASupprimer(null);
        }}
      />

      <AuditModal
        entity="DEVISTRANSACTION"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </PageAdmin>
  );
};

export default DevisTransactionPage;
