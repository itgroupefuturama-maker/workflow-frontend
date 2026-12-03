import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchArticles,
  createArticle,
  updateArticle,
  activateArticle,
  deactivateArticle,
  deleteArticle,
} from '../../app/back_office/articlesSlice';
import {
  fetchSousCategories, // Pour le select dans le formulaire
} from '../../app/back_office/sousCategoriesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Article } from '../../app/back_office/articlesSlice';
import { FiPlus, FiLoader, FiTag, FiBox, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const ArticlePage = () => {
  const dispatch = useAppDispatch();
  const { data: articles, loading, error: globalError } = useSelector((state: RootState) => state.articles);
  const { data: sousCategories } = useSelector((state: RootState) => state.sousCategories);

  useEffect(() => {
    dispatch(fetchArticles());
    dispatch(fetchSousCategories()); // Pour remplir le select
  }, [dispatch]);

  const [activeModal, setActiveModal] = useState<'none' | 'form'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [message, setMessage] = useState({ text: '', isError: false });

  // Form states
  const [libelleArticle, setLibelleArticle] = useState('');
  const [sousCategorieId, setSousCategorieId] = useState('');

  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [aSupprimer, setASupprimer] = useState<Article | null>(null);

  const closeModal = () => {
    setActiveModal('none');
    setEditingArticle(null);
    setLibelleArticle('');
    setSousCategorieId('');
    setMessage({ text: '', isError: false });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const payload = { libelleArticle, sousCategorieId };

    if (editingArticle) {
      const result = await dispatch(updateArticle({ id: editingArticle.id, ...payload }));
      if (updateArticle.fulfilled.match(result)) {
        setMessage({ text: 'Article mis à jour !', isError: false });
        setTimeout(closeModal, 1500);
      } else {
        setMessage({ text: 'Erreur lors de la mise à jour.', isError: true });
      }
    } else {
      const result = await dispatch(createArticle(payload));
      if (createArticle.fulfilled.match(result)) {
        setMessage({ text: 'Article créé !', isError: false });
        setTimeout(closeModal, 1500);
      } else {
        setMessage({ text: 'Erreur lors de la création.', isError: true });
      }
    }
    setIsSubmitting(false);
  };

  const openEdit = (art: Article) => {
    setEditingArticle(art);
    setLibelleArticle(art.libelleArticle);
    setSousCategorieId(art.sousCategorieId);
    setActiveModal('form');
  };

  const ouiNon = (v: string) => (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-2xs font-semibold ring-1 ${v === 'OUI' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
      {v === 'OUI' ? 'Oui' : v === 'NON' ? 'Non' : v}
    </span>
  );

  const colonnes: ColonneAdmin<Article>[] = [
    {
      cle: 'code', titre: 'Code famille article', className: 'w-40',
      rendu: (art) => (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
          <FiTag size={11} className="text-slate-400" /> {art.codeArticle}
        </span>
      ),
    },
    { cle: 'libelle', titre: 'Libellé famille article', rendu: (art) => <span className="font-medium text-slate-900">{art.libelleArticle}</span> },
    { cle: 'categorie', titre: 'Catégorie', rendu: (art) => <span className="text-slate-500">{art.sousCategorie.categorie.module.nom}</span> },
    { cle: 'achat', titre: 'Transaction achat', align: 'centre', rendu: (art) => ouiNon(art.sousCategorie.categorie.achat) },
    { cle: 'vente', titre: 'Transaction vente', align: 'centre', rendu: (art) => ouiNon(art.sousCategorie.categorie.vente) },
    {
      cle: 'sousCategorie', titre: 'Sous-catégorie',
      rendu: (art) => (
        <div className="leading-tight">
          <p className="text-slate-700">{art.sousCategorie.libelleSousCategorie}</p>
          <p className="font-mono text-2xs text-slate-400">{art.sousCategorie.codeSousCategorie}</p>
        </div>
      ),
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (art) => <BadgeStatut statut={art.status} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (art) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEdit(art) },
          {
            libelle: art.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: art.status === 'ACTIF' ? 'alerte' : 'succes',
            onClick: () => dispatch(art.status === 'ACTIF' ? deactivateArticle(art.id) : activateArticle(art.id)),
          },
          { libelle: 'Historique des modifications', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(art.id); setAuditEntityName(art.libelleArticle); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(art) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Commercial & Facturation"
      titre="Articles"
      description="Articles rattachés à une sous-catégorie (famille article)."
      icone={<FiBox size={16} />}
      accent="emeraude"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setActiveModal('form')}>
          Nouvel article
        </BoutonAdmin>
      }
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={articles}
        cleLigne={(a) => a.id}
        chargement={loading}
        texteRecherche={(a) => `${a.codeArticle} ${a.libelleArticle} ${a.sousCategorie?.libelleSousCategorie ?? ''} ${a.sousCategorie?.codeSousCategorie ?? ''} ${a.sousCategorie?.categorie?.module?.nom ?? ''}`}
        placeholderRecherche="Rechercher un article…"
        libelleCompte="article"
        vide="Aucun article. Créez le premier avec « Nouvel article »."
      />

      <ModalAdmin
        ouvert={activeModal === 'form'}
        titre={editingArticle ? "Modifier l'article" : 'Nouvel article'}
        sousTitre={editingArticle ? `${editingArticle.codeArticle} · ${editingArticle.libelleArticle}` : 'Paramètres › Commercial & Facturation'}
        icone={<FiBox size={15} />}
        onFermer={closeModal}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
        pied={<>
          <BoutonAdmin variante="secondaire" onClick={closeModal} disabled={isSubmitting}>Annuler</BoutonAdmin>
          <BoutonAdmin type="submit" disabled={isSubmitting || !sousCategorieId}
            icone={isSubmitting ? <FiLoader className="animate-spin" size={14} /> : undefined}>
            {isSubmitting ? 'Enregistrement…' : 'Confirmer'}
          </BoutonAdmin>
        </>}
      >
        <ChampAdmin libelle="Libellé article" requis>
          <input
            type="text"
            placeholder="ex. Ordinateur portable"
            value={libelleArticle}
            onChange={(e) => setLibelleArticle(e.target.value)}
            className={inputAdmin}
            required
          />
        </ChampAdmin>
        <ChampAdmin libelle="Sous-catégorie" requis>
          <select value={sousCategorieId} onChange={(e) => setSousCategorieId(e.target.value)} required className={inputAdmin}>
            <option value="">Sélectionner une sous-catégorie</option>
            {sousCategories.map((sous) => (
              <option key={sous.id} value={sous.id}>
                {sous.libelleSousCategorie}
              </option>
            ))}
          </select>
        </ChampAdmin>
        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer l'article"
        message={aSupprimer ? `Supprimer l'article « ${aSupprimer.libelleArticle} » (${aSupprimer.codeArticle}) ?` : ''}
        confirmLabel="Supprimer"
        onClose={() => setASupprimer(null)}
        onConfirm={() => { if (aSupprimer) dispatch(deleteArticle(aSupprimer.id)); setASupprimer(null); }}
      />

      <AuditModal
        entity="ARTICLE"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </PageAdmin>
  );
};

export default ArticlePage;
