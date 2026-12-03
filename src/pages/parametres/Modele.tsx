import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  createModele,
  updateModele,
  deleteModele,
  activateModele,
  deactivateModele
} from '../../app/back_office/modelesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Modele, ModuleRef } from '../../app/back_office/modelesSlice';
import { API_URL } from '../../service/env';
import { FiPlus, FiFileText, FiExternalLink, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const ModelesPage = () => {
  const dispatch = useAppDispatch();
  const { data: modeles, loading: modelesLoading, error: globalError } = useSelector((state: RootState) => state.modeles);
  const { data: modules } = useSelector((state: RootState) => state.modules);

  // States UI
  const [activeModal, setActiveModal] = useState<'none' | 'form'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingModele, setEditingModele] = useState<Modele | null>(null);

  // Audit
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [aSupprimer, setASupprimer] = useState<Modele | null>(null);

  // Form States
  const [formData, setFormData] = useState({
    moduleId: '',
    fonctionnalite: '',
    modeleIntroduction: '',
    dateApplication: '',
    pdf: null as File | null
  });

  const [error, setError] = useState('');

  const resetForm = () => {
    setFormData({ moduleId: '', fonctionnalite: '', dateApplication: '', modeleIntroduction:'',pdf: null });
    setEditingModele(null);
    setError('');
    setActiveModal('none');
  };

  const openEditModal = (mod: Modele) => {
    setEditingModele(mod);
    setFormData({
      moduleId: mod.moduleId,
      fonctionnalite: mod.fonctionnalite,
      modeleIntroduction: mod.modeleIntroduction || '',
      dateApplication: mod.dateApplication.slice(0, 10),
      pdf: null
    });
    setActiveModal('form');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFormData({ ...formData, pdf: e.target.files[0] });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    const action = editingModele
      ? updateModele({
          id: editingModele.id,
          moduleId: formData.moduleId,
          fonctionnalite: formData.fonctionnalite,
          dateApplication: new Date(formData.dateApplication).toISOString(),
          modeleIntroduction: formData.modeleIntroduction,
          status: editingModele.status,
          pdf: formData.pdf || undefined
        })
      : createModele({
          moduleId: formData.moduleId,
          fonctionnalite: formData.fonctionnalite,
          modeleIntroduction: formData.modeleIntroduction,
          dateApplication: new Date().toISOString(),
          status: 'CREER',
          pdf: formData.pdf as File
        });

    const result = await dispatch(action);
    if (createModele.fulfilled.match(result) || updateModele.fulfilled.match(result)) {
      resetForm();
    } else {
      setError('Une erreur est survenue lors de l\'enregistrement.');
    }
    setIsSubmitting(false);
  };

  const handleAction = async (actionFn: any, id: string) => {
    setIsSubmitting(true);
    await dispatch(actionFn({ id }));
    setIsSubmitting(false);
  };

  const colonnes: ColonneAdmin<Modele>[] = [
    {
      cle: 'module', titre: 'Module',
      rendu: (m) => (
        <div className="leading-tight">
          <p className="font-medium text-slate-900">{m.module.nom}</p>
          <p className="font-mono text-2xs font-semibold uppercase text-slate-400">{m.module.code}</p>
        </div>
      ),
    },
    { cle: 'fonctionnalite', titre: 'Fonctionnalité', rendu: (m) => <span className="font-mono text-xs text-slate-700">{m.fonctionnalite}</span> },
    {
      cle: 'document', titre: 'Modèle document', className: 'whitespace-nowrap',
      rendu: (m) => (
        <a href={`${API_URL}/${m.modeleDocument}`} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-marine ring-1 ring-blue-100 hover:bg-ciel-clair/50">
          <FiFileText size={13} /> Consulter le PDF <FiExternalLink size={11} className="opacity-60" />
        </a>
      ),
    },
    {
      cle: 'introduction', titre: 'Modèle introduction',
      rendu: (m) => m.modeleIntroduction
        ? <span className="block max-w-xs truncate text-slate-500" title={m.modeleIntroduction}>{m.modeleIntroduction}</span>
        : <span className="italic text-slate-300">N/A</span>,
    },
    {
      cle: 'date', titre: "Date d'application", className: 'whitespace-nowrap',
      rendu: (m) => <span className="text-xs text-slate-500">{new Date(m.dateApplication).toLocaleDateString('fr-FR')}</span>,
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (m) => <BadgeStatut statut={m.status} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (m) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEditModal(m) },
          {
            libelle: m.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: m.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAction(m.status === 'ACTIF' ? deactivateModele : activateModele, m.id),
          },
          { libelle: 'Tracer', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(m.id); setAuditEntityName(m.module.nom); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(m) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Exploitation"
      titre="Modèles"
      description="Documents PDF et textes d'introduction par module et fonctionnalité."
      icone={<FiFileText size={16} />}
      accent="ambre"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => { resetForm(); setActiveModal('form'); }}>
          Nouveau modèle
        </BoutonAdmin>
      }
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={modeles}
        cleLigne={(m) => m.id}
        chargement={modelesLoading}
        texteRecherche={(m) => `${m.module.code} ${m.module.nom} ${m.fonctionnalite} ${m.modeleIntroduction ?? ''}`}
        placeholderRecherche="Module ou fonctionnalité…"
        libelleCompte="modèle"
        vide="Aucun modèle. Créez le premier avec « Nouveau modèle »."
      />

      <ModalAdmin
        ouvert={activeModal === 'form'}
        titre={editingModele ? 'Modifier le modèle' : 'Nouveau modèle PDF'}
        sousTitre={editingModele ? `${editingModele.module.code} · ${editingModele.fonctionnalite}` : 'Paramètres › Exploitation'}
        icone={<FiFileText size={15} />}
        onFermer={resetForm}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
        libelleValider={editingModele ? 'Mettre à jour' : 'Confirmer la création'}
        largeur="max-w-2xl"
      >
        <ChampAdmin libelle="Module de référence" requis>
          <select value={formData.moduleId} onChange={(e) => setFormData({...formData, moduleId: e.target.value})} className={inputAdmin} required>
            <option value="">Choisir un module...</option>
            {modules.map((m: ModuleRef) => (
              <option key={m.id} value={m.id}>{m.nom} ({m.code})</option>
            ))}
          </select>
        </ChampAdmin>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ChampAdmin libelle="Nom fonctionnalité" requis>
            <input value={formData.fonctionnalite} onChange={(e) => setFormData({...formData, fonctionnalite: e.target.value})}
              placeholder="Ex: CREATION_FACTURE_CLIENT" className={`${inputAdmin} font-mono`} required />
          </ChampAdmin>
          <ChampAdmin libelle="Modèle d'introduction" requis>
            <input value={formData.modeleIntroduction} onChange={(e) => setFormData({...formData, modeleIntroduction: e.target.value})}
              placeholder="Ex: Bonjour, voici le document..." className={inputAdmin} required />
          </ChampAdmin>
        </div>

        <ChampAdmin libelle="Fichier PDF" requis={!editingModele} aide={editingModele ? "Laissez vide pour conserver l'original." : undefined}>
          <input type="file" accept="application/pdf" onChange={handleFileChange} required={!editingModele}
            className="w-full cursor-pointer rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2 text-sm text-slate-600 file:mr-3 file:h-7 file:cursor-pointer file:rounded-md file:border-0 file:bg-marine file:px-3 file:text-xs file:font-medium file:text-white hover:file:bg-marine-fonce" />
        </ChampAdmin>

        <MessageAdmin texte={error} erreur />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer le modèle"
        message={aSupprimer ? `Supprimer le modèle « ${aSupprimer.fonctionnalite} » (${aSupprimer.module.nom}) ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => { if (aSupprimer) await handleAction(deleteModele, aSupprimer.id); setASupprimer(null); }}
      />

      <AuditModal
        entity="MODELE"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </PageAdmin>
  );
};

export default ModelesPage;