import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  createCommission,
  updateCommission,
  deleteCommission,
  activateCommission,
  deactivateCommission,
} from '../../app/back_office/commissionsSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Commission, ModuleRef } from '../../app/back_office/commissionsSlice';
import { FiPlus, FiPercent, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const CommissionPage = () => {
  const dispatch = useAppDispatch();
  const { data: commissions, loading: commissionsLoading, error: globalError } = useSelector((state: RootState) => state.commissions);
  const { data: modules } = useSelector((state: RootState) => state.modules);

  // States UI
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingCommission, setEditingCommission] = useState<Commission | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // Audit
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [aSupprimer, setASupprimer] = useState<Commission | null>(null);

  // Form State initial
  const initialState = {
    moduleId: '',
    provenantOdoo: 'OUI',
    librePrixModule: 'NON',
    forfaitUnite: 'OUI',
    difPrixClientPrixModule: 'NON',
    libre: 'NON',
    dateApplication: new Date().toISOString().slice(0, 10)
  };

  const [formData, setFormData] = useState(initialState);

  const resetForm = () => {
    setFormData(initialState);
    setEditingCommission(null);
    setMessage(null);
    setIsModalOpen(false);
  };

  const handleOpenEdit = (comm: Commission) => {
    setEditingCommission(comm);
    setFormData({
      moduleId: comm.moduleId,
      provenantOdoo: comm.provenantOdoo,
      librePrixModule: comm.librePrixModule,
      forfaitUnite: comm.forfaitUnite,
      difPrixClientPrixModule: comm.DifPrixClientPrixModule,
      libre: comm.libre,
      dateApplication: comm.dateApplication.slice(0, 10)
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    const payload = {
      ...formData,
      DifPrixClientPrixModule: formData.difPrixClientPrixModule, // Mapping pour l'API
      dateApplication: new Date(formData.dateApplication).toISOString(),
    };

    const action = editingCommission 
      ? updateCommission({ id: editingCommission.id, ...payload }) 
      : createCommission(payload);

    const result = await dispatch(action);

    if (createCommission.fulfilled.match(result) || updateCommission.fulfilled.match(result)) {
      setMessage({ text: editingCommission ? 'Modifié avec succès !' : 'Commission créée !', isError: false });
      setTimeout(resetForm, 1500);
    } else {
      setMessage({ text: 'Erreur lors de l\'enregistrement.', isError: true });
    }
    setIsSubmitting(false);
  };

  const handleAction = async (actionFn: any, id: string) => {
    setIsSubmitting(true);
    await dispatch(actionFn({ id }));
    setIsSubmitting(false);
  };

  const openAudit = (commission: Commission) => {
      setAuditEntityId(commission.id);
      setAuditEntityName(commission.module.nom);
    };

  const closeAudit = () => {
    setAuditEntityId(null);
    setAuditEntityName('');
  };

  const colonnes: ColonneAdmin<Commission>[] = [
    {
      cle: 'code', titre: 'Code catégorie', className: 'w-32',
      rendu: (c) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{c.module?.code}</span>,
    },
    { cle: 'nom', titre: 'Catégorie prestation', rendu: (c) => <span className="font-medium text-slate-900">{c.module?.nom || 'N/A'}</span> },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (c) => <BadgeStatut statut={c.status} /> },
    {
      cle: 'date', titre: "Date d'application", className: 'whitespace-nowrap',
      rendu: (c) => <span className="text-xs text-slate-500">{new Date(c.createdAt).toLocaleDateString('fr-FR')}</span>,
    },
    { cle: 'odoo', titre: 'Provenant Odoo', align: 'centre', rendu: (c) => <BooleanBadge value={c.provenantOdoo} /> },
    { cle: 'librePrix', titre: 'Libre sur prix prestataire', align: 'centre', rendu: (c) => <BooleanBadge value={c.librePrixModule} /> },
    { cle: 'forfait', titre: 'Forfaitaire par unité', align: 'centre', rendu: (c) => <BooleanBadge value={c.forfaitUnite} /> },
    { cle: 'diff', titre: 'Diff. prix client/prestataire', align: 'centre', rendu: (c) => <BooleanBadge value={c.DifPrixClientPrixModule} /> },
    { cle: 'libre', titre: 'Libre', align: 'centre', rendu: (c) => <BooleanBadge value={c.libre} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (c) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => handleOpenEdit(c) },
          {
            libelle: c.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: c.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAction(c.status === 'ACTIF' ? deactivateCommission : activateCommission, c.id),
          },
          { libelle: 'Tracer', icone: <FiActivity size={14} />, onClick: () => openAudit(c) },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(c) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Exploitation"
      titre="Commissions"
      description="Règles de calcul de commission par catégorie de prestation."
      icone={<FiPercent size={16} />}
      accent="ambre"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => { resetForm(); setIsModalOpen(true); }}>
          Nouvelle commission
        </BoutonAdmin>
      }
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={commissions}
        cleLigne={(c) => c.id}
        chargement={commissionsLoading}
        texteRecherche={(c) => `${c.module?.code ?? ''} ${c.module?.nom ?? ''}`}
        placeholderRecherche="Rechercher une commission…"
        libelleCompte="commission"
        vide="Aucune commission. Créez la première avec « Nouvelle commission »."
      />

      <ModalAdmin
        ouvert={isModalOpen}
        titre={editingCommission ? 'Modifier la commission' : 'Nouvelle commission'}
        sousTitre={editingCommission ? `${editingCommission.module?.code ?? ''} · ${editingCommission.module?.nom ?? ''}` : 'Paramètres › Exploitation'}
        icone={<FiPercent size={15} />}
        onFermer={resetForm}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
        libelleValider={editingCommission ? 'Mettre à jour' : 'Confirmer la création'}
        largeur="max-w-2xl"
      >
        <ChampAdmin libelle="Module">
          <select value={formData.moduleId} onChange={(e) => setFormData({...formData, moduleId: e.target.value})} className={inputAdmin}>
            <option value="">Sélectionner un module</option>
            {modules.map((m: ModuleRef) => <option key={m.id} value={m.id}>{m.nom} ({m.code})</option>)}
          </select>
        </ChampAdmin>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Provenant Odoo" value={formData.provenantOdoo} onChange={(v) => setFormData({...formData, provenantOdoo: v})} />
          <SelectField label="Libre prix module" value={formData.librePrixModule} onChange={(v) => setFormData({...formData, librePrixModule: v})} />
          <SelectField label="Forfait unité" value={formData.forfaitUnite} onChange={(v) => setFormData({...formData, forfaitUnite: v})} />
          <SelectField label="Diff. prix client/module" value={formData.difPrixClientPrixModule} onChange={(v) => setFormData({...formData, difPrixClientPrixModule: v})} />
          <SelectField label="Libre" value={formData.libre} onChange={(v) => setFormData({...formData, libre: v})} />
          <ChampAdmin libelle="Date d'application">
            <input type="date" value={formData.dateApplication} onChange={(e) => setFormData({...formData, dateApplication: e.target.value})} className={inputAdmin} />
          </ChampAdmin>
        </div>

        <MessageAdmin texte={message?.text} erreur={message?.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer la commission"
        message={aSupprimer ? `Supprimer la configuration de commission « ${aSupprimer.module?.nom ?? ''} » ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => {
          if (aSupprimer) {
            setIsSubmitting(true);
            await dispatch(deleteCommission({ id: aSupprimer.id }));
            setIsSubmitting(false);
          }
          setASupprimer(null);
        }}
      />

      <AuditModal
        entity="COMMISSIONS"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={closeAudit}
      />
    </PageAdmin>
  );
};

// Composants internes pour le style
const BooleanBadge = ({ value }: { value: string }) => (
  <span className={`rounded-full px-2 py-0.5 text-2xs font-semibold ${value === 'OUI' ? 'bg-blue-50 text-marine ring-1 ring-blue-100' : 'text-slate-300'}`}>
    {value}
  </span>
);

// Bascule OUI / NON (contrôle segmenté, même style que les onglets du back office)
const SelectField = ({ label, value, onChange }: { label: string, value: string, onChange: (v: string) => void }) => (
  <div className="flex flex-col gap-1">
    <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-slate-100 p-0.5">
      {['OUI', 'NON'].map((opt) => (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={value === opt}
          onClick={() => onChange(opt)}
          className={`h-8 flex-1 rounded-md px-3 text-xs font-medium transition-colors ${value === opt ? 'bg-white text-marine shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
        >
          {opt}
        </button>
      ))}
    </div>
  </div>
);

export default CommissionPage;