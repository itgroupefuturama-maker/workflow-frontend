// Ancienne URL de détail (/dashboard/stats/:numDosCommun) : redirige vers la page unique des résultats,
// le dossier étant choisi dans la liste de gauche (?dossier=N).
import { Navigate, useParams } from 'react-router-dom';

export default function RedirectionStatsDossier() {
  const { numDosCommun } = useParams<{ numDosCommun: string }>();
  const suffixe = numDosCommun ? `?dossier=${encodeURIComponent(numDosCommun)}` : '';
  return <Navigate to={`/dossiers-communs/pageResultatStatDossierCommun${suffixe}`} replace />;
}
