// Sous-onglet « Crédit » de la fiche client complète (onglet du dossier, étape 10 + 9).
import CreditClientBloc from './CreditClientBloc';
import { useCreditClient } from './credit';

export default function CreditClientFiche({ clientFactureId }: { clientFactureId: string }) {
  const etat = useCreditClient(clientFactureId);
  return (
    <div className="mx-auto max-w-md">
      <CreditClientBloc etat={etat} />
    </div>
  );
}
