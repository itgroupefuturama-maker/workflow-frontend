// Paramètre « Aéroports » (2026-12-10_ITINERAIRE_AEROPORTS_ESCALE_REPONSE.md §1) : code IATA, nom, ville
// (DestinationVoyage, celle des itinéraires) et terminaux. Les aéroports d'une ville sont proposés sur les lignes
// dont l'itinéraire part de cette ville ou y arrive. Appels directs : listes courtes, propres à l'écran.
import axios from '../../../service/Axios';

/** Aéroport tel qu'embarqué dans un itinéraire ou une ligne (`…Ref`) */
export interface AeroportResume {
  id: string;
  code: string;
  nom: string;
  terminaux: string[];
}

export interface Aeroport extends AeroportResume {
  villeId: string;
  statut: 'ACTIF' | 'INACTIF';
  createdAt: string;
  updatedAt: string;
  ville?: { id: string; ville: string; code: string; pays?: { id: string; pays: string } | null } | null;
}

export interface AeroportPayload {
  code?: string;
  nom?: string;
  villeId?: string;
  terminaux?: string[];
  statut?: 'ACTIF' | 'INACTIF';
}

const MESSAGES: Record<string, string> = {
  AEROPORT_CODE_INVALIDE: 'Le code doit faire 3 lettres (code IATA, ex. CDG).',
  AEROPORT_NOM_INVALIDE: 'Le nom est obligatoire (100 caractères au plus).',
  TERMINAUX_INVALIDES: 'Terminaux : 10 caractères au plus chacun, sans doublon.',
  VILLE_INCONNUE: 'Cette ville n’existe plus.',
  AEROPORT_INCONNU: 'Cet aéroport n’existe plus.',
  AEROPORT_CODE_EXISTANT: 'Ce code est déjà utilisé par un autre aéroport.',
  AEROPORT_UTILISE: 'Aéroport déjà utilisé : son code et sa ville ne peuvent plus changer, et il ne peut pas être supprimé (désactivez-le).',
  AEROPORT_INACTIF: 'Cet aéroport est désactivé.',
  AEROPORT_HORS_VILLE: 'L’aéroport n’est pas dans la ville de départ ou d’arrivée de la ligne.',
  TERMINAL_INVALIDE: 'Un terminal fait 10 caractères au plus.',
};

/** Message lisible d'une erreur de ces routes (codes du backend traduits) */
export function messageAeroport(err: unknown, defaut: string): string {
  const data = (err as { response?: { data?: { code?: string; message?: string } } })?.response?.data;
  return (data?.code && MESSAGES[data.code]) || data?.message || defaut;
}

const donnees = <T,>(res: { data: unknown }): T => {
  const d = res.data as { data?: T } | T;
  return ((d as { data?: T })?.data ?? d) as T;
};

/** Tous les aéroports (liste courte : une page large, filtrée et triée par code côté serveur) */
export async function listerAeroports(params: { search?: string; villeId?: string; statut?: 'ACTIF' | 'INACTIF' } = {}): Promise<Aeroport[]> {
  const res = await axios.get('/aeroports', { params: { page: 1, limit: 500, ...params } });
  const d = donnees<Aeroport[] | { data: Aeroport[] }>(res);
  return Array.isArray(d) ? d : d?.data ?? [];
}

export async function creerAeroport(payload: Required<Pick<AeroportPayload, 'code' | 'nom' | 'villeId'>> & AeroportPayload): Promise<Aeroport> {
  return donnees<Aeroport>(await axios.post('/aeroports', payload));
}

export async function modifierAeroport(id: string, payload: AeroportPayload): Promise<Aeroport> {
  return donnees<Aeroport>(await axios.patch(`/aeroports/${id}`, payload));
}

export async function supprimerAeroport(id: string): Promise<void> {
  await axios.delete(`/aeroports/${id}`);
}

/** Libellé court d'un aéroport : « CDG · Charles-de-Gaulle » */
export const libelleAeroport = (a?: Pick<AeroportResume, 'code' | 'nom'> | null) => (a ? `${a.code} · ${a.nom}` : '');
