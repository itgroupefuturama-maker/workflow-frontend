// Helpers partagés par les fiches du panneau (client facturé et bénéficiaire).

// Couleur de l'avatar selon le type de client.
export const AVATAR: Record<string, string> = {
  SIMPLE: 'bg-blue-100 text-blue-700',
  BRONZE: 'bg-orange-100 text-orange-700',
  SILVER: 'bg-slate-200 text-slate-700',
  GOLD: 'bg-yellow-100 text-yellow-800',
  VIP: 'bg-purple-100 text-purple-700',
  PLATINIUM: 'bg-slate-700 text-white',
};

export const initiales = (nom: string) =>
  nom.split(/\s+/).filter(Boolean).map((m) => m[0]).slice(0, 2).join('').toUpperCase() || '?';

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

export const DOC_LABEL: Record<string, string> = { PASSEPORT: 'Passeport', CIN: 'CIN', LAISSE_PASSER: 'Laissez-passer', OCI: 'OCI (Inde)' };
export const CATEGORIE_LABEL: Record<string, string> = { ADULTE: 'Adulte', JEUNE: 'Jeune', ENFANT: 'Enfant', BEBE: 'Bébé' };

// Couleur de la date de validité d'un document : expiré, expire dans moins de 6 mois, valide.
export const validite = (iso?: string | null) => {
  if (!iso) return { classe: 'text-slate-400', texte: 'Validité non renseignée' };
  const mois = (new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44);
  if (mois < 0) return { classe: 'text-red-600 font-semibold', texte: `Expiré le ${formatDate(iso)}` };
  if (mois < 6) return { classe: 'text-amber-600 font-semibold', texte: `Expire le ${formatDate(iso)}` };
  return { classe: 'text-emerald-700', texte: `Valide jusqu'au ${formatDate(iso)}` };
};
