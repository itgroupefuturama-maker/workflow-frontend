// src/pages/parametres/Miles.tsx
import { useEffect, useState } from 'react';
import {
  fetchMiles,
  createMiles,
  updateMiles,
  // activateMiles,
  // deactivateMiles,
} from '../../app/back_office/milesSlice';
import type { Miles } from '../../app/back_office/milesSlice';
import { FiPlus, FiAward, FiEdit2, FiActivity, FiCalendar } from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../app/store';
import AuditModal from '../../components/AuditModal';
import { toast } from '../../components/Toast/toast';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

const MilesPage = () => {
  const dispatch = useAppDispatch();
  const { data: milesList, loading, error: globalError } = useSelector((state: RootState) => state.miles);
  const { data: allModules } = useSelector((state: RootState) => state.modules);

  // --- FORMULAIRE CRÉATION ---
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newModuleId, setNewModuleId] = useState('');
  const [newTaux, setNewTaux] = useState<number>(0);

  // --- ÉDITION TAUX ---
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editedTaux, setEditedTaux] = useState<number>(0);

  // --- AUDIT ---
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');

  useEffect(() => {
    dispatch(fetchMiles());
  }, [dispatch]);

  // TRI par date décroissante
  const sortedMilesList = [...milesList].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const handleCreate = () => {
    if (!newModuleId || newTaux <= 0) {
      toast.warning('Veuillez sélectionner un module et saisir un taux valide');
      return;
    }

    dispatch(createMiles({ moduleId: newModuleId, taux: newTaux }));
    setNewModuleId('');
    setNewTaux(0);
    setShowCreateForm(false);
  };

  const handleSaveTaux = (miles: Miles) => {
    dispatch(updateMiles({ id: miles.id, taux: editedTaux }));
    setEditingId(null);
  };

  const openAudit = (miles: Miles) => {
    setAuditEntityId(miles.id);
    setAuditEntityName(miles.numMiles);
  };

  const closeAudit = () => {
    setAuditEntityId(null);
    setAuditEntityName('');
  };

  const editingMiles = editingId ? milesList.find((m) => m.id === editingId) ?? null : null;

  const colonnes: ColonneAdmin<Miles>[] = [
    {
      cle: 'numMiles', titre: 'N° barème', className: 'w-36',
      rendu: (m) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{m.numMiles}</span>,
    },
    {
      cle: 'module', titre: 'Module',
      rendu: (m) => (
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-blue-50 px-1.5 py-0.5 font-mono text-2xs font-semibold text-marine ring-1 ring-blue-100">{m.module.code}</span>
          <span className="font-medium text-slate-900">{m.module.nom}</span>
        </div>
      ),
    },
    {
      cle: 'taux', titre: 'Taux', align: 'droite', className: 'w-24',
      rendu: (m) => <span className="font-semibold tabular-nums text-slate-900">{m.taux}<span className="ml-0.5 text-xs font-normal text-slate-400">%</span></span>,
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (m) => <BadgeStatut statut={m.status} /> },
    {
      cle: 'dateApplication', titre: 'Application', className: 'w-36',
      rendu: (m) => (
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          <FiCalendar size={12} className="text-slate-400" /> {formatDate(m.dateApplication)}
        </span>
      ),
    },
    {
      cle: 'dateDesactivation', titre: 'Désactivation', className: 'w-36',
      rendu: (m) => m.dateDesactivation
        ? <span className="text-xs text-slate-500">{formatDate(m.dateDesactivation)}</span>
        : <span className="text-slate-300">—</span>,
    },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-24',
      rendu: (m) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier le taux', icone: <FiEdit2 size={14} />, onClick: () => { setEditingId(m.id); setEditedTaux(m.taux); } },
          { libelle: 'Historique des modifications', icone: <FiActivity size={14} />, onClick: () => openAudit(m) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Exploitation"
      titre="Miles"
      description="Barèmes de points Miles par module."
      icone={<FiAward size={16} />}
      accent="ambre"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setShowCreateForm(true)}>
          Nouveau barème
        </BoutonAdmin>
      }
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={sortedMilesList}
        cleLigne={(m) => m.id}
        chargement={loading}
        texteRecherche={(m) => `${m.numMiles} ${m.module.code} ${m.module.nom}`}
        placeholderRecherche="Rechercher un barème…"
        libelleCompte="barème"
        vide="Aucun barème Miles. Créez le premier avec « Nouveau barème »."
      />

      {/* Création */}
      <ModalAdmin
        ouvert={showCreateForm}
        titre="Nouveau barème Miles"
        sousTitre="Associez un module à un taux de conversion"
        icone={<FiAward size={15} />}
        onFermer={() => setShowCreateForm(false)}
        onSubmit={(e) => { e.preventDefault(); handleCreate(); }}
        libelleValider="Créer le barème"
      >
        <ChampAdmin libelle="Module" requis>
          <select value={newModuleId} onChange={(e) => setNewModuleId(e.target.value)} className={inputAdmin}>
            <option value="">— Sélectionner un module —</option>
            {allModules.map((mod) => (
              <option key={mod.id} value={mod.id}>{mod.code} – {mod.nom}</option>
            ))}
          </select>
        </ChampAdmin>
        <ChampAdmin libelle="Taux (%)" requis aide="Pourcentage converti en points Miles.">
          <input type="number" step="0.1" min="0" value={newTaux} onChange={(e) => setNewTaux(Number(e.target.value))}
            placeholder="ex. 2.5" className={inputAdmin} />
        </ChampAdmin>
      </ModalAdmin>

      {/* Modification du taux */}
      <ModalAdmin
        ouvert={!!editingMiles}
        titre="Modifier le taux"
        sousTitre={editingMiles ? `${editingMiles.numMiles} · ${editingMiles.module.nom}` : undefined}
        icone={<FiEdit2 size={15} />}
        onFermer={() => setEditingId(null)}
        onSubmit={(e) => { e.preventDefault(); if (editingMiles) handleSaveTaux(editingMiles); }}
        libelleValider="Valider"
      >
        <ChampAdmin libelle="Taux (%)" requis>
          <input type="number" step="0.1" min="0" value={editedTaux} onChange={(e) => setEditedTaux(Number(e.target.value))}
            className={inputAdmin} autoFocus />
        </ChampAdmin>
      </ModalAdmin>

      <AuditModal
        entity="MILES"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={closeAudit}
      />
    </PageAdmin>
  );
};

export default MilesPage;
