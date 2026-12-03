import { Suspense, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Outlet } from 'react-router-dom';
import type {AppDispatch, RootState } from '../../../../app/store';
import { fetchProspectionEntetes, updateProspectionEntete, createProspectionEntete } from '../../../../app/front_office/prospectionsEntetesSlice';
import { messageErreurApi } from '../../../../components/modals/commissionEntete';
import type { ProspectionEntete } from '../../../../app/front_office/prospectionsEntetesSlice';
import { fetchFournisseurs } from '../../../../app/back_office/fournisseursSlice';
import ProspectionModals from '../../../../components/modals/ProspectionModals';
import Sidebar from '../../../../layouts/Sidebar';
import { toast } from '../../../../components/Toast/toast';
import PageLoader from '../../../../components/PageLoader';

const useAppDispatch = () => useDispatch<AppDispatch>();

const HomePageTicketing = () => {
  const { data: fournisseurs, loading: fournisseursLoading } = useSelector(
    (state: RootState) => state.fournisseurs
  );

  const dispatch = useAppDispatch();
  
  const [selectedEntete, setSelectedEntete] = useState<ProspectionEntete | null>(null);
  const [modalCommission, setModalCommission] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newEntete, setNewEntete] = useState({
    fournisseurId: '',
    credit: 'CREDIT_15',     // valeur par défaut
    typeVol: 'LONG_COURRIER', // valeur par défaut
  });

  const [isCreating, setIsCreating] = useState(false);

  const {
    items: entetes,
    loading: loadingEntetes,
    error: errorEntetes,
  } = useSelector((state: RootState) => state.prospectionsEntetes);

  // On récupère le dossier actif de Redux au lieu de l'URL
  const dossierActif = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);

  // On extrait l'id de la prestation ticketing
  const prestationId = dossierActif?.dossierCommunColab
    ?.find(colab => colab.module?.nom?.toLowerCase() === "ticketing")
    ?.prestation?.[0]?.id || '';

  const clientFacture = dossierActif?.clientfacture;

  // Ajoute dans le useEffect existant :
  useEffect(() => {
    if (!prestationId) return; // ← on attend que prestationId soit défini
    dispatch(fetchFournisseurs());
    dispatch(fetchProspectionEntetes(prestationId));
  }, [prestationId, dispatch]);

  const openEditModal = (entete: ProspectionEntete) => {
    setSelectedEntete(entete);
    setModalCommission(entete.commissionAppliquer);
  };

  const closeModal = () => {
    setSelectedEntete(null);
    setModalCommission(0);
    setIsSaving(false);
  };

  const handleSaveModal = async (motif?: string) => {
    if (!selectedEntete) return;

    if (modalCommission === selectedEntete.commissionAppliquer) {
      closeModal();
      return;
    }

    setIsSaving(true);

    try {
      await dispatch(
        updateProspectionEntete({
          id: selectedEntete.id,
          prestationId: selectedEntete.prestationId,
          fournisseurId: selectedEntete.fournisseurId,
          credit: selectedEntete.credit,
          typeVol: selectedEntete.typeVol,
          commissionPropose: selectedEntete.commissionPropose,
          commissionAppliquer: modalCommission,
          motifModificationCommission: motif,
        })
      ).unwrap();

      toast.success('Commission appliquée mise à jour');
      closeModal();
    } catch (err: any) {
      console.error(err);
      toast.error("Erreur lors de la sauvegarde : " + messageErreurApi(err, 'Erreur inconnue'));
    } finally {
      setIsSaving(false);
    }
  };

  const openCreateModal = () => {
    setShowCreateModal(true);

    // reset formulaire
    setNewEntete({
      fournisseurId: '',
      // Pré-sélectionne le crédit par défaut du client facturé (repli : 15 jours)
      credit: clientFacture?.creditdefault || 'CREDIT_15',
      typeVol: 'LONG_COURRIER',
    });
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setIsCreating(false);
  };

  const handleCreateEntete = async () => {
    if (!prestationId) return;
    if (!newEntete.fournisseurId) {
      toast.error("Veuillez sélectionner une compagnie");
      return;
    }

    setIsCreating(true);

    try {
      await dispatch(
        createProspectionEntete({
          prestationId,
          fournisseurId: newEntete.fournisseurId,
          credit: newEntete.credit,
          typeVol: newEntete.typeVol,
        })
      ).unwrap();
      closeCreateModal();
      // La liste est déjà mise à jour via le slice (push optimiste)
    } catch (err: any) {
      console.error(err);
      toast.error("Erreur lors de la création : " + (err?.message || "Vérifiez la console"));
    } finally {
      setIsCreating(false);
    }
  };

  const contextValue = {
    prestationId,
    entetes,
    loadingEntetes,
    errorEntetes,
    openCreateModal, // Votre fonction pour ouvrir la modale
    openEditModal,   // Votre fonction pour éditer
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* La Sidebar est maintenant une barre horizontale, empilée au-dessus du contenu */}
      <Sidebar module="ticketing"/>
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden py-2 px-2">

        {/* Système de routage interne */}
        <Suspense fallback={<PageLoader />}>
          <Outlet context={contextValue} />
        </Suspense>

        <ProspectionModals
          terme="compagnie"
          selectedEntete={selectedEntete}
          modalCommission={modalCommission}
          setModalCommission={setModalCommission}
          isSaving={isSaving}
          onCloseEdit={closeModal}
          onSaveEdit={handleSaveModal}
          showCreateModal={showCreateModal}
          newEntete={newEntete}
          setNewEntete={setNewEntete}
          isCreating={isCreating}
          fournisseurs={fournisseurs}
          clientFacture={clientFacture}
          fournisseursLoading={fournisseursLoading}
          onCloseCreate={closeCreateModal}
          onConfirmCreate={handleCreateEntete}
        />
      </div>
    </div>
  );
}

export default HomePageTicketing;