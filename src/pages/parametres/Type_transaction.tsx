import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  createTransactionType,
  activateTransactionType,
  deactivateTransactionType,
  deleteTransactionType,
} from '../../app/back_office/transactionTypesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { TransactionType as TypeTransactionLigne } from '../../app/back_office/transactionTypesSlice';
import { FiSettings, FiPlus, FiPower, FiTrash2 } from 'react-icons/fi';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const TRANSACTION_TYPES = ['AUTOMATIQUE', 'SEMI_AUTOMATIQUE', 'MANUEL'] as const;
const BC_TYPES = ['AUTOMATIQUE', 'MANUEL'] as const;

const EVENTS = [
  'APPROBATION_BC_CLIENT',
  'CREATION_FACTURE_CLIENT',
  'CREATION_BC_FOURNISSEUR',
  'APPROBATION_BC_FOURNISSEUR',
  'CREATION_BR_FOURNISSEUR',
  'CREATION_FACTURE_FOURNISSEUR',
] as const;



const TypeTransaction = () => {
  const dispatch = useAppDispatch();
  const { data: types, loading: globalLoading, error: globalError } = useSelector((state: RootState) => state.transactionTypes);
  
  // UI States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false); // Chargement spécifique aux actions
  const [message, setMessage] = useState({ text: '', isError: false });
  const [aSupprimer, setASupprimer] = useState<TypeTransactionLigne | null>(null);

  // Form states
  const [transactionType, setTransactionType] = useState<'AUTOMATIQUE' | 'SEMI_AUTOMATIQUE' | 'MANUEL'>('AUTOMATIQUE');
  
  const [event, setEvent] = useState<typeof EVENTS[number]>(EVENTS[0]);
  // const [executionMode, setExecutionMode] = useState<'MANUEL' | 'AUTOMATIQUE'>('MANUEL');
  
  const [approbation_BC_Client, setApprobation_BC_Client] = useState<'AUTOMATIQUE' | 'MANUEL'>('AUTOMATIQUE');
  const [creation_Facture_Client, setCreation_Facture_Client] = useState<'AUTOMATIQUE' | 'MANUEL'>('AUTOMATIQUE');
  const [creation_BC_Fournisseur, setCreation_BC_Fournisseur] = useState<'AUTOMATIQUE' | 'MANUEL'>('AUTOMATIQUE');
  const [approbation_BC_Fournisseur, setApprobation_BC_Fournisseur] = useState<'AUTOMATIQUE' | 'MANUEL'>('AUTOMATIQUE');
  const [creation_BR_Fournisseur, setCreation_BR_Fournisseur] = useState<'AUTOMATIQUE' | 'MANUEL'>('AUTOMATIQUE');
  const [creation_Facture_Fournisseur, setCreation_Facture_Fournisseur] = useState<'AUTOMATIQUE' | 'MANUEL'>('AUTOMATIQUE');

  const closeModals = () => {
    setIsModalOpen(false);
    setMessage({ text: '', isError: false });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const result = await dispatch(createTransactionType({ 
      transactionType,
      event,
      approbation_BC_Client,
      creation_Facture_Client,
      creation_BC_Fournisseur,
      approbation_BC_Fournisseur,
      creation_BR_Fournisseur,
      creation_Facture_Fournisseur
    }));

    if (createTransactionType.fulfilled.match(result)) {
      setMessage({ text: 'Type de transaction créé !', isError: false });
      setTimeout(() => {
        setTransactionType('AUTOMATIQUE');
        setEvent(EVENTS[0]);
        setApprobation_BC_Client('AUTOMATIQUE');
        setCreation_Facture_Client('AUTOMATIQUE');
        setCreation_BC_Fournisseur('AUTOMATIQUE');
        setApprobation_BC_Fournisseur('AUTOMATIQUE');
        setCreation_BR_Fournisseur('AUTOMATIQUE');
        setCreation_Facture_Fournisseur('AUTOMATIQUE');
        closeModals();
      }, 1500);
    } else {
      setMessage({ text: 'Erreur lors de la création', isError: true });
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
    await dispatch(deleteTransactionType({ id }));
    setIsSubmitting(false);
  };

  const pastille = (valeur?: string | null) => valeur
    ? <span className="whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 font-mono text-2xs font-medium text-slate-700">{valeur}</span>
    : <span className="italic text-slate-300">—</span>;

  const colonnes: ColonneAdmin<TypeTransactionLigne>[] = [
    {
      cle: 'transactionType', titre: 'Type de transaction',
      rendu: (t) => <span className="whitespace-nowrap font-medium text-slate-900">{t.transactionType}</span>,
    },
    { cle: 'event', titre: 'Événement', rendu: (t) => pastille(t.event) },
    { cle: 'approbation_BC_Client', titre: 'Approbation BC client', rendu: (t) => pastille(t.approbation_BC_Client) },
    { cle: 'creation_Facture_Client', titre: 'Création facture client', rendu: (t) => pastille(t.creation_Facture_Client) },
    { cle: 'creation_BC_Fournisseur', titre: 'Création BC fournisseur', rendu: (t) => pastille(t.creation_BC_Fournisseur) },
    { cle: 'approbation_BC_Fournisseur', titre: 'Approbation BC fournisseur', rendu: (t) => pastille(t.approbation_BC_Fournisseur) },
    { cle: 'creation_BR_Fournisseur', titre: 'Création BR fournisseur', rendu: (t) => pastille(t.creation_BR_Fournisseur) },
    { cle: 'creation_Facture_Fournisseur', titre: 'Création facture fournisseur', rendu: (t) => pastille(t.creation_Facture_Fournisseur) },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (t) => <BadgeStatut statut={t.status} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-28',
      rendu: (t) => (
        <ActionsLigne actions={[
          {
            libelle: t.status !== 'ACTIF' ? 'Activer' : 'Désactiver', icone: <FiPower size={14} />,
            ton: t.status !== 'ACTIF' ? 'succes' : 'alerte', desactive: isSubmitting,
            onClick: () => handleAction(t.status !== 'ACTIF' ? activateTransactionType : deactivateTransactionType, t.id),
          },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(t) },
        ]} />
      ),
    },
  ];

  const titreSection = (texte: string) => (
    <h3 className="col-span-full text-2xs font-semibold uppercase tracking-wider text-slate-400">{texte}</h3>
  );

  const etapes: { libelle: string; valeur: 'AUTOMATIQUE' | 'MANUEL'; setter: (v: 'AUTOMATIQUE' | 'MANUEL') => void }[] = [
    { libelle: 'Approbation BC client', valeur: approbation_BC_Client, setter: setApprobation_BC_Client },
    { libelle: 'Création facture client', valeur: creation_Facture_Client, setter: setCreation_Facture_Client },
    { libelle: 'Création BC fournisseur', valeur: creation_BC_Fournisseur, setter: setCreation_BC_Fournisseur },
    { libelle: 'Approbation BC fournisseur', valeur: approbation_BC_Fournisseur, setter: setApprobation_BC_Fournisseur },
    { libelle: 'Création BR fournisseur', valeur: creation_BR_Fournisseur, setter: setCreation_BR_Fournisseur },
    { libelle: 'Création facture fournisseur', valeur: creation_Facture_Fournisseur, setter: setCreation_Facture_Fournisseur },
  ];

  return (
    <PageAdmin
      surtitre="Transactions"
      titre="Types de transaction"
      description="Définissez les règles d'automatisation de vos flux de documents."
      icone={<FiSettings size={16} />}
      accent="ciel"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setIsModalOpen(true)}>
          Nouveau type
        </BoutonAdmin>
      }
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={types}
        cleLigne={(t) => t.id}
        chargement={globalLoading}
        texteRecherche={(t) => `${t.transactionType} ${t.event}`}
        placeholderRecherche="Rechercher un type…"
        libelleCompte="type"
        vide="Aucun type de transaction. Créez le premier avec « Nouveau type »."
      />

      <ModalAdmin
        ouvert={isModalOpen}
        titre="Nouveau type de transaction"
        sousTitre="Paramètres › Transactions"
        icone={<FiSettings size={15} />}
        onFermer={closeModals}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
        largeur="max-w-2xl"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {titreSection('Identité du flux')}
          <ChampAdmin libelle="Type de flux" requis>
            <select value={transactionType} onChange={(e) => setTransactionType(e.target.value as typeof TRANSACTION_TYPES[number])} required className={inputAdmin}>
              {TRANSACTION_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </ChampAdmin>
          <ChampAdmin libelle="Événement déclencheur" requis>
            <select value={event} onChange={(e) => setEvent(e.target.value as typeof EVENTS[number])} required className={inputAdmin}>
              {EVENTS.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
            </select>
          </ChampAdmin>

          {titreSection('Workflow de validation')}
          {etapes.map((et) => (
            <ChampAdmin key={et.libelle} libelle={et.libelle} requis>
              <select value={et.valeur} onChange={(e) => et.setter(e.target.value as typeof BC_TYPES[number])} required className={inputAdmin}>
                {BC_TYPES.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
              </select>
            </ChampAdmin>
          ))}
        </div>
        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer le type de transaction"
        message={aSupprimer ? `Supprimer le type de transaction « ${aSupprimer.transactionType} — ${aSupprimer.event} » ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => { if (aSupprimer) await handleDelete(aSupprimer.id); setASupprimer(null); }}
      />
    </PageAdmin>
  );
};

export default TypeTransaction;
