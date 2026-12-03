import { useState, useMemo } from 'react'; // Ajout de useMemo pour la performance
import { useDispatch, useSelector } from 'react-redux';
import {
  updatePiece,
  activatePiece,
  deactivatePiece,
  deletePiece,
  // addModuleToPiece,
  // removeModuleFromPiece,
  createPiece,
} from '../../app/back_office/piecesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Piece } from '../../app/back_office/piecesSlice';
import { FiPlus, FiFileText, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import AuditModal from '../../components/AuditModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const PiecePage = () => {
  const dispatch = useAppDispatch();
  const { data: pieces, loading, error: globalError } = useSelector((state: RootState) => state.pieces);
  // const { data: modules } = useSelector((state: RootState) => state.modules);

  // UI States
  const [activeModal, setActiveModal] = useState<'none' | 'form'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState({ text: '', isError: false });
  const [aSupprimer, setASupprimer] = useState<Piece | null>(null);

  // Remplacement de editingPiece (objet) par editingPieceId (string)
  const [editingPieceId, setEditingPieceId] = useState<string | null>(null);

  // On récupère la pièce "live" depuis le store Redux
  const currentPiece = useMemo(() =>
    pieces.find(p => p.id === editingPieceId) || null
  , [pieces, editingPieceId]);

  // Form States
  const [document, setDocument] = useState('');
  // const [selectedModuleIds, setSelectedModuleIds] = useState<string[]>([]);
  // const [newModuleIdToAdd, setNewModuleIdToAdd] = useState('');

  // Audit
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');

  const closeModals = () => {
    setActiveModal('none');
    setEditingPieceId(null);
    setDocument('');
    // setSelectedModuleIds([]);
    // setNewModuleIdToAdd('');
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

    if (currentPiece) {
      const result = await dispatch(updatePiece({ id: currentPiece.id, document }));
      if (updatePiece.fulfilled.match(result)) {
        setMessage({ text: 'Document mis à jour !', isError: false });
        setTimeout(closeModals, 1500);
      }
    } else {
      const result = await dispatch(createPiece({ document }));
      if (createPiece.fulfilled.match(result)) {
        setMessage({ text: 'Pièce créée avec succès !', isError: false });
        setTimeout(closeModals, 1500);
      }
    }
    setIsSubmitting(false);
  };

  // Les fonctions d'ajout/suppression de modules liés (addModuleToPiece / removeModuleFromPiece)
  // sont désactivées pour l'instant — voir l'historique git pour l'ancienne interface.

  const openEdit = (piece: Piece) => {
    setEditingPieceId(piece.id);
    setDocument(piece.document);
    setActiveModal('form');
  };

  const colonnes: ColonneAdmin<Piece>[] = [
    {
      cle: 'codeDoc', titre: 'Code', className: 'w-36',
      rendu: (p) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold uppercase text-slate-700">{p.codeDoc}</span>,
    },
    {
      cle: 'document', titre: 'Document',
      rendu: (p) => <span className="font-medium uppercase text-slate-900">{p.document}</span>,
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (p) => <BadgeStatut statut={p.status} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (p) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEdit(p) },
          {
            libelle: p.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: p.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAction(p.status === 'ACTIF' ? deactivatePiece : activatePiece, { id: p.id }),
          },
          { libelle: 'Tracer', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(p.id); setAuditEntityName(p.document); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(p) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Exploitation"
      titre="Pièces"
      description="Référentiel des documents requis par module."
      icone={<FiFileText size={16} />}
      accent="ambre"
      actions={
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => { setEditingPieceId(null); setActiveModal('form'); }}>
          Nouvelle pièce
        </BoutonAdmin>
      }
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={pieces}
        cleLigne={(p) => p.id}
        chargement={loading}
        texteRecherche={(p) => `${p.codeDoc} ${p.document}`}
        placeholderRecherche="Rechercher une pièce…"
        libelleCompte="pièce"
        vide="Aucune pièce. Créez la première avec « Nouvelle pièce »."
      />

      <ModalAdmin
        ouvert={activeModal === 'form'}
        titre={currentPiece ? 'Modifier la pièce' : 'Nouvelle pièce'}
        sousTitre={currentPiece ? `${currentPiece.codeDoc} · ${currentPiece.document}` : 'Paramètres › Exploitation'}
        icone={<FiFileText size={15} />}
        onFermer={closeModals}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
      >
        <ChampAdmin libelle="Nom du document" requis>
          <input type="text" placeholder="ex. ATTESTATION DE RÉSIDENCE" value={document} onChange={(e) => setDocument(e.target.value)}
            className={`${inputAdmin} uppercase`} required />
        </ChampAdmin>
        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer la pièce"
        message={aSupprimer ? `Supprimer la pièce « ${aSupprimer.document} » (${aSupprimer.codeDoc}) ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => { if (aSupprimer) await handleAction(deletePiece, { id: aSupprimer.id }); setASupprimer(null); }}
      />

      <AuditModal
        entity="PIECES"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </PageAdmin>
  );
};

export default PiecePage;
