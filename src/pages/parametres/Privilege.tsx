import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { 
  createPrivilege, 
  updatePrivilege, 
  deletePrivilege, 
  activatePrivilege, 
  deactivatePrivilege, 
  // fetchAutorisationsByPrivilege 
} from '../../app/back_office/privilegesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Privilege } from '../../app/back_office/privilegesSlice';
import { FiPlus, FiKey, FiEdit2, FiPower, FiTrash2 } from 'react-icons/fi';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const PrivilegeComponent = () => {
  const dispatch = useAppDispatch();
  const { data: privileges, loading: privLoading, error: globalError } = useSelector((state: RootState) => state.privileges);

  // UI States
  const [activeModal, setActiveModal] = useState<'none' | 'create' | 'edit' | 'view-auth'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState({ text: '', isError: false });

  // Form states
  const [privilegeName, setPrivilegeName] = useState('');
  const [fonctionnalite, setFonctionnalite] = useState('');
  const [editingPrivilege, setEditingPrivilege] = useState<Privilege | null>(null);
  const [aSupprimer, setASupprimer] = useState<Privilege | null>(null);

  // Autorisations liées
  // const [selectedPrivilegeAutorisations, setSelectedPrivilegeAutorisations] = useState<Autorisation[]>([]);
  // const [selectedPrivilegeName, setSelectedPrivilegeName] = useState('');

  const closeModals = () => {
    setActiveModal('none');
    setPrivilegeName('');
    setFonctionnalite('');
    setEditingPrivilege(null);
    setMessage({ text: '', isError: false });
  };

  const handleAction = async (actionFn: any, payload: any) => {
    setIsSubmitting(true);
    await dispatch(actionFn(payload));
    setIsSubmitting(false);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const result = await dispatch(createPrivilege({ privilege: privilegeName, fonctionnalite }));
    if (createPrivilege.fulfilled.match(result)) {
      setMessage({ text: 'Privilège créé avec succès !', isError: false });
      setTimeout(closeModals, 1500);
    } else {
      setMessage({ text: 'Erreur lors de la création', isError: true });
    }
    setIsSubmitting(false);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrivilege) return;
    setIsSubmitting(true);
    const result = await dispatch(updatePrivilege({
      id: editingPrivilege.id,
      privilege: privilegeName,
      fonctionnalite,
    }));
    if (updatePrivilege.fulfilled.match(result)) {
      setMessage({ text: 'Privilège mis à jour !', isError: false });
      setTimeout(closeModals, 1500);
    } else {
      setMessage({ text: 'Erreur lors de la modification', isError: true });
    }
    setIsSubmitting(false);
  };

  const openEdit = (p: Privilege) => {
    setEditingPrivilege(p);
    setPrivilegeName(p.privilege);
    setFonctionnalite(p.fonctionnalite);
    setActiveModal('edit');
  };

  // const openAutorisations = async (p: Privilege) => {
  //   setIsSubmitting(true);
  //   const result = await dispatch(fetchAutorisationsByPrivilege({ id: p.id }));
  //   if (fetchAutorisationsByPrivilege.fulfilled.match(result)) {
  //     // setSelectedPrivilegeAutorisations(result.payload.data);
  //     setSelectedPrivilegeName(p.privilege);
  //     setActiveModal('view-auth');
  //   }
  //   setIsSubmitting(false);
  // };

  const colonnes: ColonneAdmin<Privilege>[] = [
    {
      cle: 'privilege', titre: 'Privilège',
      rendu: (p) => <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-marine ring-1 ring-blue-100">{p.privilege}</span>,
    },
    { cle: 'fonctionnalite', titre: 'Fonctionnalité', rendu: (p) => <span className="text-slate-700">{p.fonctionnalite}</span> },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (p) => <BadgeStatut statut={p.status} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-32',
      rendu: (p) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEdit(p) },
          {
            libelle: p.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: p.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAction(p.status === 'ACTIF' ? deactivatePrivilege : activatePrivilege, { id: p.id }),
          },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(p) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Accès & Sécurité"
      titre="Privilèges"
      description="Droits d'accès par fonctionnalité."
      icone={<FiKey size={16} />}
      accent="marine"
      actions={<BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setActiveModal('create')}>Nouveau privilège</BoutonAdmin>}
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={privileges}
        cleLigne={(p) => p.id}
        chargement={privLoading}
        texteRecherche={(p) => `${p.privilege} ${p.fonctionnalite}`}
        placeholderRecherche="Rechercher un privilège…"
        libelleCompte="privilège"
        vide="Aucun privilège. Créez le premier avec « Nouveau privilège »."
      />

      <ModalAdmin
        ouvert={activeModal === 'create' || activeModal === 'edit'}
        titre={activeModal === 'create' ? 'Nouveau privilège' : 'Modifier le privilège'}
        sousTitre={editingPrivilege ? editingPrivilege.privilege : 'Accès & Sécurité'}
        icone={<FiKey size={15} />}
        onFermer={closeModals}
        onSubmit={activeModal === 'create' ? handleCreateSubmit : handleEditSubmit}
        enCours={isSubmitting}
      >
        <ChampAdmin libelle="Privilège" requis>
          <input type="text" placeholder="ex. LECTURE_TOTALE" value={privilegeName} onChange={(e) => setPrivilegeName(e.target.value)} required className={`${inputAdmin} font-mono`} />
        </ChampAdmin>
        <ChampAdmin libelle="Fonctionnalité" requis>
          <input type="text" placeholder="ex. Gestion des flux" value={fonctionnalite} onChange={(e) => setFonctionnalite(e.target.value)} required className={inputAdmin} />
        </ChampAdmin>
        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer le privilège"
        message={aSupprimer ? `Supprimer le privilège « ${aSupprimer.privilege} » ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => { if (aSupprimer) await handleAction(deletePrivilege, { id: aSupprimer.id }); setASupprimer(null); }}
      />
    </PageAdmin>
  );
};

export default PrivilegeComponent;
