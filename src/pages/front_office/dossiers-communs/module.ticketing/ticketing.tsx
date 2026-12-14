import { Suspense } from 'react';
import { useSelector } from 'react-redux';
import { Outlet } from 'react-router-dom';
import type { RootState } from '../../../../app/store';
import Sidebar from '../../../../layouts/Sidebar';
import PageLoader from '../../../../components/PageLoader';

/** Contexte transmis aux pages du ticketing (refonte : plus d'en-têtes de prospection) */
export interface TicketingContext {
  prestationId: string;
}

const HomePageTicketing = () => {
  // Dossier actif (Redux) : on en tire la prestation ticketing
  const dossierActif = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);
  const prestationId = dossierActif?.dossierCommunColab
    ?.find((colab) => colab.module?.nom?.toLowerCase() === 'ticketing')
    ?.prestation?.[0]?.id || '';

  const contextValue: TicketingContext = { prestationId };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* La Sidebar est une barre horizontale, empilée au-dessus du contenu */}
      <Sidebar module="ticketing" />
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden py-2 px-2">
        <Suspense fallback={<PageLoader />}>
          <Outlet context={contextValue} />
        </Suspense>
      </div>
    </div>
  );
};

export default HomePageTicketing;
