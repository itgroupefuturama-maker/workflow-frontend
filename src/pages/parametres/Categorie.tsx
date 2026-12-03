import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchCategories,
  createCategorie,
  updateCategorie,
  deleteCategorie,
} from '../../app/back_office/categoriesSlice';
import {
  fetchSousCategories,
  createSousCategorie,
  updateSousCategorie,
  activateSousCategorie,
  deactivateSousCategorie,
  deleteSousCategorie,
} from '../../app/back_office/sousCategoriesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Categorie } from '../../app/back_office/categoriesSlice';
import type { SousCategorie } from '../../app/back_office/sousCategoriesSlice';
import { FiPlus, FiTag, FiLayers, FiCheck, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

// --- Choix Oui/Non (contrôle segmenté) ---
type OuiNonButtonProps = {
  value: 'OUI' | 'NON';
  setValue: (v: 'OUI' | 'NON') => void;
  label: string;
};

// Pas de <ChampAdmin> ici : c'est un <label>, et un clic sur son texte déclencherait le premier bouton.
const OuiNonButton: React.FC<OuiNonButtonProps> = ({ value, setValue, label }) => (
  <div className="flex flex-col gap-1">
    <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
    <div role="radiogroup" aria-label={label} className="inline-flex w-fit rounded-lg bg-slate-100 p-0.5">
      {(['OUI', 'NON'] as const).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => setValue(v)}
          className={`flex h-8 items-center gap-1.5 rounded-md px-4 text-xs font-medium transition-colors ${
            value === v ? `bg-white shadow-sm ${v === 'OUI' ? 'text-emerald-700' : 'text-red-600'}` : 'text-slate-500 hover:text-slate-800'
          }`}>
          {value === v && <FiCheck size={13} />} {v === 'OUI' ? 'Oui' : 'Non'}
        </button>
      ))}
    </div>
  </div>
);

const PastilleOuiNon = ({ v }: { v: 'OUI' | 'NON' }) => (
  <span className={`inline-flex rounded-full px-2 py-0.5 text-2xs font-semibold ring-1 ${v === 'OUI' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
    {v === 'OUI' ? 'Oui' : 'Non'}
  </span>
);


const useAppDispatch = () => useDispatch<AppDispatch>();

const CategoriePage = () => {
  const dispatch = useAppDispatch();
  const { data: categories, loading: catLoading, error: catError } = useSelector((state: RootState) => state.categories);
  const { data: sousCategories, loading: sousLoading, error: sousError } = useSelector((state: RootState) => state.sousCategories);
  const { data: modules } = useSelector((state: RootState) => state.modules);

  useEffect(() => {
    dispatch(fetchCategories());
    dispatch(fetchSousCategories());
  }, [dispatch]);

  const [catModal, setCatModal] = useState<'none' | 'form'>('none');
  const [editingCat, setEditingCat] = useState<Categorie | null>(null);
  const [catModuleId, setCatModuleId] = useState('');
  const [catAchat, setCatAchat] = useState<'OUI' | 'NON'>('OUI');
  const [catVente, setCatVente] = useState<'OUI' | 'NON'>('NON');

  const [sousModal, setSousModal] = useState<'none' | 'form'>('none');
  const [editingSous, setEditingSous] = useState<SousCategorie | null>(null);
  const [sousLibelle, setSousLibelle] = useState('');
  const [sousCategorieId, setSousCategorieId] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [catASupprimer, setCatASupprimer] = useState<Categorie | null>(null);
  const [sousASupprimer, setSousASupprimer] = useState<SousCategorie | null>(null);

  // --- Gestion des Actions de ligne (Loading inclus) ---
  const handleAsyncAction = async (actionFn: any, id: string) => {
    setIsSubmitting(true);
    await dispatch(actionFn(id));
    setIsSubmitting(false);
  };

  const handleCatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const payload = { moduleId: catModuleId, achat: catAchat, vente: catVente };
    if (editingCat) {
      await dispatch(updateCategorie({ id: editingCat.id, ...payload }));
    } else {
      await dispatch(createCategorie(payload));
    }
    setIsSubmitting(false);
    closeCatModal();
  };

  const handleSousSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const payload = { libelleSousCategorie: sousLibelle, categorieId: sousCategorieId };
    if (editingSous) {
      await dispatch(updateSousCategorie({ id: editingSous.id, ...payload }));
    } else {
      await dispatch(createSousCategorie(payload));
    }
    setIsSubmitting(false);
    closeSousModal();
  };

  const openCatEdit = (cat: Categorie) => {
    setEditingCat(cat);
    setCatModuleId(cat.moduleId);
    setCatAchat(cat.achat);
    setCatVente(cat.vente);
    setCatModal('form');
  };

  const closeCatModal = () => {
    setCatModal('none');
    setEditingCat(null);
    setCatModuleId('');
    setCatAchat('OUI');
    setCatVente('NON');
  };

  const openSousEdit = (sous: SousCategorie) => {
    setEditingSous(sous);
    setSousLibelle(sous.libelleSousCategorie);
    setSousCategorieId(sous.categorieId);
    setSousModal('form');
  };

  const closeSousModal = () => {
    setSousModal('none');
    setEditingSous(null);
    setSousLibelle('');
    setSousCategorieId('');
  };

  const colonnesCat: ColonneAdmin<Categorie>[] = [
    {
      cle: 'categorie', titre: 'Catégorie',
      rendu: (cat) => (
        <div className="leading-tight">
          <p className="font-medium uppercase text-slate-900">{cat.module.nom}</p>
          <p className="font-mono text-2xs text-slate-400">{cat.module.code}</p>
        </div>
      ),
    },
    { cle: 'achat', titre: 'Achat', align: 'centre', className: 'w-28', rendu: (cat) => <PastilleOuiNon v={cat.achat} /> },
    { cle: 'vente', titre: 'Vente', align: 'centre', className: 'w-28', rendu: (cat) => <PastilleOuiNon v={cat.vente} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-32',
      rendu: (cat) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openCatEdit(cat) },
          { libelle: 'Historique des modifications', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(cat.id); setAuditEntityName(cat.module.nom); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setCatASupprimer(cat) },
        ]} />
      ),
    },
  ];

  const colonnesSous: ColonneAdmin<SousCategorie>[] = [
    {
      cle: 'code', titre: 'Code famille article', className: 'w-44',
      rendu: (sous) => (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
          <FiTag size={11} className="text-slate-400" /> {sous.codeSousCategorie}
        </span>
      ),
    },
    { cle: 'libelle', titre: 'Libellé famille article', rendu: (sous) => <span className="font-medium uppercase text-slate-900">{sous.libelleSousCategorie}</span> },
    { cle: 'categorie', titre: 'Catégorie', rendu: (sous) => <span className="text-slate-500">{sous.categorie.module.nom}</span> },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (sous) => <BadgeStatut statut={sous.status} /> },
    {
      cle: 'date', titre: "Date d'application", align: 'centre', className: 'w-36',
      rendu: (sous) => <span className="text-xs tabular-nums text-slate-500">{sous.createdAt ? new Date(sous.createdAt).toLocaleDateString('fr-FR') : '—'}</span>,
    },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-32',
      rendu: (sous) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openSousEdit(sous) },
          {
            libelle: sous.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: sous.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAsyncAction(sous.status === 'ACTIF' ? deactivateSousCategorie : activateSousCategorie, sous.id),
          },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setSousASupprimer(sous) },
        ]} />
      ),
    },
  ];

  const titreSection = (titre: string, sousTitre: string) => (
    <div className="flex items-baseline gap-2">
      <h2 className="text-sm font-semibold text-slate-900">{titre}</h2>
      <p className="text-xs text-slate-400">{sousTitre}</p>
    </div>
  );

  return (
    <PageAdmin
      surtitre="Commercial & Facturation"
      titre="Famille article"
      description="Catégories (module, flux d'achat et de vente) et familles d'articles rattachées."
      icone={<FiLayers size={16} />}
      accent="emeraude"
      actions={<>
        <BoutonAdmin variante="secondaire" icone={<FiPlus size={15} />} onClick={() => setCatModal('form')}>
          Nouvelle catégorie
        </BoutonAdmin>
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setSousModal('form')}>
          Nouvelle famille article
        </BoutonAdmin>
      </>}
    >
      <MessageAdmin texte={catError || sousError} erreur />

      <section className="flex flex-col gap-2">
        {titreSection('Catégories', 'Module et flux autorisés')}
        <TableauAdmin
          colonnes={colonnesCat}
          lignes={categories}
          cleLigne={(c) => c.id}
          chargement={catLoading}
          texteRecherche={(c) => `${c.module.nom} ${c.module.code}`}
          placeholderRecherche="Rechercher une catégorie…"
          libelleCompte="catégorie"
          vide="Aucune catégorie. Créez la première avec « Nouvelle catégorie »."
        />
      </section>

      <section className="flex flex-col gap-2">
        {titreSection('Familles article', 'Rattachées à une catégorie')}
        <TableauAdmin
          colonnes={colonnesSous}
          lignes={sousCategories}
          cleLigne={(s) => s.id}
          chargement={sousLoading}
          texteRecherche={(s) => `${s.codeSousCategorie} ${s.libelleSousCategorie} ${s.categorie?.module?.nom ?? ''}`}
          placeholderRecherche="Rechercher une famille article…"
          libelleCompte="famille article"
          vide="Aucune famille article. Créez la première avec « Nouvelle famille article »."
        />
      </section>

      <ModalAdmin
        ouvert={catModal === 'form'}
        titre={editingCat ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
        sousTitre={editingCat ? `${editingCat.module.nom} · ${editingCat.module.code}` : 'Paramètres › Commercial & Facturation'}
        icone={<FiLayers size={15} />}
        onFermer={closeCatModal}
        onSubmit={handleCatSubmit}
        enCours={isSubmitting}
      >
        <ChampAdmin libelle="Module associé" requis>
          <select value={catModuleId} onChange={(e) => setCatModuleId(e.target.value)} required className={inputAdmin}>
            <option value="">Sélectionner un module</option>
            {modules.map(m => <option key={m.id} value={m.id}>{m.nom}</option>)}
          </select>
        </ChampAdmin>
        <OuiNonButton value={catAchat} setValue={setCatAchat} label="Autoriser les flux d'achat" />
        <OuiNonButton value={catVente} setValue={setCatVente} label="Autoriser les flux de vente" />
      </ModalAdmin>

      <ModalAdmin
        ouvert={sousModal === 'form'}
        titre={editingSous ? 'Modifier la famille article' : 'Nouvelle famille article'}
        sousTitre={editingSous ? `${editingSous.codeSousCategorie} · ${editingSous.libelleSousCategorie}` : 'Paramètres › Commercial & Facturation'}
        icone={<FiTag size={15} />}
        onFermer={closeSousModal}
        onSubmit={handleSousSubmit}
        enCours={isSubmitting}
      >
        <ChampAdmin libelle="Libellé" requis>
          <input
            type="text"
            placeholder="NOM DE LA FAMILLE ARTICLE"
            value={sousLibelle}
            onChange={(e) => setSousLibelle(e.target.value.toUpperCase())}
            required
            className={`${inputAdmin} uppercase`}
          />
        </ChampAdmin>
        <ChampAdmin libelle="Catégorie parente" requis>
          <select value={sousCategorieId} onChange={(e) => setSousCategorieId(e.target.value)} required className={inputAdmin}>
            <option value="">Lier à une catégorie</option>
            {categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.module.nom} (Flux: {c.achat}/{c.vente})
              </option>
            ))}
          </select>
        </ChampAdmin>
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!catASupprimer}
        title="Supprimer la catégorie"
        message={catASupprimer ? `Supprimer la catégorie « ${catASupprimer.module.nom} » ?` : ''}
        confirmLabel="Supprimer"
        onClose={() => setCatASupprimer(null)}
        onConfirm={() => { if (catASupprimer) dispatch(deleteCategorie(catASupprimer.id)); setCatASupprimer(null); }}
      />

      <ConfirmDialog
        isOpen={!!sousASupprimer}
        title="Supprimer la famille article"
        message={sousASupprimer ? `Supprimer la famille article « ${sousASupprimer.libelleSousCategorie} » (${sousASupprimer.codeSousCategorie}) ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setSousASupprimer(null)}
        onConfirm={async () => { if (sousASupprimer) await handleAsyncAction(deleteSousCategorie, sousASupprimer.id); setSousASupprimer(null); }}
      />

      <AuditModal entity="CATEGORIE" entityId={auditEntityId} entityName={auditEntityName} isOpen={!!auditEntityId} onClose={() => setAuditEntityId(null)} />
    </PageAdmin>
  );
};

export default CategoriePage;
