// Mot de passe d'un compte fidélité : jamais renvoyé par les listes (profil client lot 4).
// Affiché masqué ; un ADMIN peut le révéler (GET /compagnie-clients/:id/mot-de-passe).
// La valeur lue n'est gardée qu'en mémoire dans ce composant, le temps de l'affichage.
import { useState } from 'react';
import { FiEye, FiEyeOff, FiLoader, FiLock } from 'react-icons/fi';
import { useEstAdmin } from '../../../../../hooks/useEstAdmin';
import { lireMotDePasseCompagnieClient } from '../../../../../app/front_office/parametre_miles_compagnie/compagnieClientsSlice';
import { toast } from '../../../../../components/Toast/toast';

export default function MotDePasseMasque({ compagnieClientId }: { compagnieClientId: string }) {
  const estAdmin = useEstAdmin();
  const [valeur, setValeur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);

  const basculer = async () => {
    if (valeur !== null) { setValeur(null); return; }
    setChargement(true);
    try {
      setValeur(await lireMotDePasseCompagnieClient(compagnieClientId));
    } catch (err) {
      const e = err as { response?: { status?: number; data?: { message?: string } }; message?: string };
      toast.error(e.response?.status === 403
        ? 'Seul un administrateur peut afficher ce mot de passe.'
        : e.response?.data?.message || e.message || 'Mot de passe indisponible');
    } finally {
      setChargement(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1 font-mono text-2xs text-slate-600 ring-1 ring-slate-200">
      <FiLock size={11} className="text-slate-400" aria-hidden="true" />
      <span className={valeur === null ? 'tracking-wider' : ''}>
        {valeur === null ? '••••••••' : valeur || '(vide)'}
      </span>
      {estAdmin && (
        <button
          type="button"
          onClick={basculer}
          disabled={chargement}
          title={valeur === null ? 'Afficher le mot de passe (administrateur)' : 'Masquer le mot de passe'}
          aria-label={valeur === null ? 'Afficher le mot de passe' : 'Masquer le mot de passe'}
          className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-ciel-clair hover:text-marine disabled:opacity-50"
        >
          {chargement ? <FiLoader size={12} className="animate-spin" /> : valeur === null ? <FiEye size={12} /> : <FiEyeOff size={12} />}
        </button>
      )}
    </span>
  );
}
