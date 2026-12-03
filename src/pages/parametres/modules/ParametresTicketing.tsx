// Back office › Paramètres des modules › Ticketing.
// Réunit, en onglets, tous les paramètres du ticketing (même vue que le front office : ParametreView).
// Le back office n'a pas l'AppLoader du front office : on charge ici les listes dont la vue a besoin.
import { lazy, Suspense, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { FiSend } from 'react-icons/fi';
import { PageAdmin } from '../../../components/admin';
import type { AppDispatch } from '../../../app/store';
import { fetchPays } from '../../../app/front_office/parametre_ticketing/paysSlice';
import { fetchRaisonsAnnulation } from '../../../app/front_office/parametre_ticketing/raisonAnnulationSlice';
import { fetchExigences } from '../../../app/front_office/parametre_ticketing/exigenceSlice';
import { fetchServicesByType } from '../../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import { fetchDestinations } from '../../../app/front_office/parametre_ticketing/destinationSlice';
import { fetchAssociationsPaysVoyage } from '../../../app/front_office/parametre_ticketing/associationsPaysVoyageSlice';

const ParametreView = lazy(() => import('../../front_office/dossiers-communs/module.ticketing/ticketing.sous.module/SousMenuPrestation/ParametreView'));

export default function ParametresTicketing() {
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    dispatch(fetchRaisonsAnnulation());
    dispatch(fetchServicesByType('TICKET'));
    dispatch(fetchExigences());
    dispatch(fetchPays());
    dispatch(fetchDestinations());
    dispatch(fetchAssociationsPaysVoyage());
  }, [dispatch]);

  return (
    <PageAdmin surtitre="Paramètres des modules" titre="Ticketing" icone={<FiSend size={16} />} accent="orange"
      description="Annulations, services, exigences de voyage, itinéraires, packages et qualités.">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-slate-100" />}>
        <ParametreView module="ticketing" />
      </Suspense>
    </PageAdmin>
  );
}
