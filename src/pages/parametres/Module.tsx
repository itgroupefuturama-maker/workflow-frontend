import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  createModule,
  updateModule,
  activateModule,
  deactivateModule,
  deleteModule,
} from '../../app/back_office/modulesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Module } from '../../app/back_office/modulesSlice';
import { FiPackage, FiPlus, FiCheckCircle, FiAlertCircle, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, textareaAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const ModulePage = () => {
  const dispatch = useAppDispatch();
  const { data: modules, loading: modulesLoading, error: globalError } = useSelector((state: RootState) => state.modules);

  // UI States
  const [activeModal, setActiveModal] = useState<'none' | 'form'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingModule, setEditingModule] = useState<Module | null>(null);
  const [message, setMessage] = useState({ text: '', isError: false });

  // État pour la modale d'audit
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [aSupprimer, setASupprimer] = useState<Module | null>(null);

  // Form States
  const [code, setCode] = useState('');
  const [nom, setNom] = useState('');
  const [description, setDescription] = useState('');

  const closeModals = () => {
    setActiveModal('none');
    setEditingModule(null);
    setCode(''); setNom(''); setDescription('');
    setMessage({ text: '', isError: false });
  };

  const handleAction = async (actionFn: any, payload: any) => {
    setIsSubmitting(true);
    await dispatch(actionFn(payload));
    setIsSubmitting(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    const action = editingModule 
      ? updateModule({ id: editingModule.id, code, nom, description })
      : createModule({ code, nom, description });

    const result = await dispatch(action);
    
    if (updateModule.fulfilled.match(result) || createModule.fulfilled.match(result)) {
      setMessage({ text: editingModule ? 'Module mis à jour !' : 'Module créé !', isError: false });
      setTimeout(closeModals, 1500);
    } else {
      setMessage({ text: 'Une erreur est survenue.', isError: true });
    }
    setIsSubmitting(false);
  };

  const openEdit = (mod: Module) => {
    setEditingModule(mod);
    setCode(mod.code);
    setNom(mod.nom);
    setDescription(mod.description);
    setActiveModal('form');
  };

  const colonnes: ColonneAdmin<Module>[] = [
    {
      cle: 'code', titre: 'Code', className: 'w-32',
      rendu: (m) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{m.code}</span>,
    },
    {
      cle: 'nom', titre: 'Module',
      rendu: (m) => <span className="font-medium text-slate-900">{m.nom}</span>,
    },
    {
      cle: 'description', titre: 'Description',
      rendu: (m) => m.description
        ? <span className="block max-w-md truncate text-slate-500" title={m.description}>{m.description}</span>
        : <span className="italic text-slate-300">—</span>,
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (m) => <BadgeStatut statut={m.status} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (m) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEdit(m) },
          {
            libelle: m.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: m.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAction(m.status === 'ACTIF' ? deactivateModule : activateModule, { id: m.id }),
          },
          { libelle: 'Historique des modifications', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(m.id); setAuditEntityName(m.nom); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(m) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Exploitation"
      titre="Modules"
      description="Modules de l'application : code système, nom et statut."
      icone={<FiPackage size={16} />}
      accent="ambre"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => { setEditingModule(null); setActiveModal('form'); }}>
          Nouveau module
        </BoutonAdmin>
      }
    >
      {globalError && (
        <p className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <FiAlertCircle size={15} /> {globalError}
        </p>
      )}

      <TableauAdmin
        colonnes={colonnes}
        lignes={modules}
        cleLigne={(m) => m.id}
        chargement={modulesLoading}
        texteRecherche={(m) => `${m.code} ${m.nom} ${m.description ?? ''}`}
        placeholderRecherche="Rechercher un module…"
        libelleCompte="module"
        vide="Aucun module. Créez le premier avec « Nouveau module »."
      />

      <ModalAdmin
        ouvert={activeModal === 'form'}
        titre={editingModule ? 'Modifier le module' : 'Nouveau module'}
        sousTitre={editingModule ? `${editingModule.code} · ${editingModule.nom}` : 'Paramètres › Exploitation'}
        icone={<FiPackage size={15} />}
        onFermer={closeModals}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
      >
        <ChampAdmin libelle="Code système" requis aide="Ex. ACT, ASS, ATT, GUI…">
          <input type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ACT" required
            className={`${inputAdmin} font-mono uppercase`} />
        </ChampAdmin>
        <ChampAdmin libelle="Nom du module" requis>
          <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="ex. Activité, Assurance, Location" required className={inputAdmin} />
        </ChampAdmin>
        <ChampAdmin libelle="Description">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Fonctionnalités de ce module…" className={`${textareaAdmin} resize-none`} />
        </ChampAdmin>
        {message.text && (
          <p className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${message.isError ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
            {message.isError ? <FiAlertCircle size={14} /> : <FiCheckCircle size={14} />} {message.text}
          </p>
        )}
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer le module"
        message={aSupprimer ? `Supprimer le module « ${aSupprimer.nom} » (${aSupprimer.code}) ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => { if (aSupprimer) await handleAction(deleteModule, { id: aSupprimer.id }); setASupprimer(null); }}
      />

      <AuditModal
        entity="MODULE"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </PageAdmin>
  );
};

export default ModulePage;
