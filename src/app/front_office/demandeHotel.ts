// Demandes d'hôtel depuis une ligne de billet (FRONTEND_PROMPT_DEMANDE_HOTEL.md).
// Appels directs (pas de state Redux partagé) : chaque écran garde son propre résultat.
import axiosInstance from '../../service/Axios';

export type StatutDemandeHotel = 'EN_ATTENTE' | 'PRISE_EN_CHARGE' | 'PROPOSEE' | 'TERMINEE' | 'ANNULEE';
export type PrioriteDemandeHotel = 'NORMALE' | 'URGENTE';

export interface PersonneCourte { id: string; nom: string; prenom: string }

export interface PreremplissageDemandeHotel {
  billetLigneId: string;
  referenceLigne: string;
  numDosPrestation: string;
  itineraire: string | null;
  ligneAcceptee: boolean;
  motifRefus: string | null;
  ville: string | null;
  pays: string | null;
  dateArrivee: string | null;
  dateDepart: string | null;
  nombrePersonnes: number;
  nuits: number | null;
  passagers: { nom: string | null; prenom: string | null }[];
  hotel: { actif: boolean; prestationHotelId: string | null; numeroDos: string | null; responsable: PersonneCourte | null };
  demandeExistante: { id: string; statut: StatutDemandeHotel } | null;
}

export interface TacheDemandeHotel {
  id: string;
  libelle: string;
  fait: boolean;
  faitLe: string | null;
  faitPar: PersonneCourte | null;
  ordre: number;
}

export interface DemandeHotel {
  id: string;
  statut: StatutDemandeHotel;
  priorite: PrioriteDemandeHotel;
  ville: string | null;
  pays: string | null;
  dateArrivee: string | null;
  dateDepart: string | null;
  nuits: number | null;
  nombrePersonnes: number;
  nombreChambres: number | null;
  typeChambreId: string | null;
  typeChambre: { id: string; type: string } | null;
  budgetParNuit: number | null;
  devise: string | null;
  note: string | null;
  commentaire: string | null;
  dossierCommunId: string;
  numeroDossierCommun: number;
  billetEnteteId: string;
  billetLigneId: string;
  prestationHotelId: string | null;
  numeroDosHotel: string | null;
  demandePar: PersonneCourte | null;
  assigneA: PersonneCourte | null;
  ligne: { referenceLigne: string; numeroDosRef: string | null; itineraire: string | null; dateHeureDepart: string | null; dateHeureArrive: string | null } | null;
  passagers: { nom: string | null; prenom: string | null }[];
  benchmarking: { id: string; numero: string } | null;
  taches: TacheDemandeHotel[];
  createdAt: string;
  updatedAt: string;
}

/** Résumé renvoyé sur chaque ligne de billet */
export interface DemandeHotelResume { id: string; statut: StatutDemandeHotel; assigneA: PersonneCourte | null }

export interface CreerDemandeHotelPayload {
  billetLigneId: string;
  ville?: string | null;
  pays?: string | null;
  dateArrivee?: string | null;
  dateDepart?: string | null;
  nombrePersonnes?: number;
  nombreChambres?: number | null;
  typeChambreId?: string | null;
  budgetParNuit?: number | null;
  devise?: string | null;
  note?: string | null;
  taches?: string[];
  priorite?: PrioriteDemandeHotel;
  /** Seulement si le module hôtel n'est pas encore actif sur le dossier */
  responsableHotelId?: string;
}

export interface FiltresDemandesHotel {
  dossierCommunId?: string;
  billetEnteteId?: string;
  billetLigneId?: string;
  statut?: StatutDemandeHotel;
  assigneA?: 'moi';
  demandePar?: 'moi';
  page?: number;
  limit?: number;
}

export interface PageDemandesHotel {
  data: DemandeHotel[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

// ── Erreurs : `message` à afficher tel quel, `code` pour réagir ──

export type CodeErreurDemandeHotel =
  | 'LIGNE_REFUSEE' | 'DEMANDE_HOTEL_EXISTANTE' | 'MODULE_HOTEL_INACTIF' | 'MODULE_HOTEL_SANS_RESPONSABLE'
  | 'TRANSITION_IMPOSSIBLE' | 'DEMANDE_HOTEL_CLOSE' | 'DATE_DEPART_REQUISE' | 'FOURNISSEUR_REQUIS';

export class ErreurDemandeHotel extends Error {
  code: CodeErreurDemandeHotel | null;
  constructor(message: string, code: string | null) {
    super(message);
    this.code = (code as CodeErreurDemandeHotel) ?? null;
  }
}

const appel = async <T>(requete: () => Promise<{ data: { success: boolean; data?: T; message?: string; code?: string } }>): Promise<T> => {
  try {
    const res = await requete();
    if (!res.data?.success) throw new ErreurDemandeHotel(res.data?.message || 'Erreur', res.data?.code ?? null);
    return res.data.data as T;
  } catch (err) {
    if (err instanceof ErreurDemandeHotel) throw err;
    const data = (err as { response?: { data?: { message?: string; code?: string } } }).response?.data;
    throw new ErreurDemandeHotel(data?.message || 'Erreur réseau', data?.code ?? null);
  }
};

export const preremplirDemandeHotel = (billetLigneId: string) =>
  appel<PreremplissageDemandeHotel>(() => axiosInstance.get('/demandes-hotel/preremplissage', { params: { billetLigneId } }));

export const creerDemandeHotel = (payload: CreerDemandeHotelPayload) =>
  appel<DemandeHotel>(() => axiosInstance.post('/demandes-hotel', payload));

export const listerDemandesHotel = (filtres: FiltresDemandesHotel) =>
  appel<PageDemandesHotel>(() => axiosInstance.get('/demandes-hotel', { params: filtres }));

export const lireDemandeHotel = (id: string) =>
  appel<DemandeHotel>(() => axiosInstance.get(`/demandes-hotel/${id}`));

export const changerStatutDemandeHotel = (id: string, statut: 'PRISE_EN_CHARGE' | 'TERMINEE' | 'ANNULEE', commentaire?: string) =>
  appel<DemandeHotel>(() => axiosInstance.patch(`/demandes-hotel/${id}/statut`, { statut, commentaire: commentaire || undefined }));

export const ajouterTacheDemandeHotel = (id: string, libelle: string) =>
  appel<DemandeHotel>(() => axiosInstance.post(`/demandes-hotel/${id}/taches`, { libelle }));

export const cocherTacheDemandeHotel = (id: string, tacheId: string, fait: boolean) =>
  appel<DemandeHotel>(() => axiosInstance.patch(`/demandes-hotel/${id}/taches/${tacheId}`, { fait }));

export const creerPropositionDemandeHotel = (id: string, fournisseurId?: string) =>
  appel<{ demande: DemandeHotel; benchmarking: { id: string; numero: string } }>(
    () => axiosInstance.post(`/demandes-hotel/${id}/benchmarking`, fournisseurId ? { fournisseurId } : {}),
  );

// ── Libellés ──

export const STATUT_DEMANDE_HOTEL: Record<StatutDemandeHotel, { label: string; badge: string; court: string }> = {
  EN_ATTENTE: { label: 'En attente', court: 'Hôtel demandé', badge: 'bg-amber-50 text-amber-700 ring-amber-200' },
  PRISE_EN_CHARGE: { label: 'Pris en charge', court: 'Hôtel en cours', badge: 'bg-sky-50 text-sky-700 ring-sky-200' },
  PROPOSEE: { label: 'Hôtel proposé', court: 'Hôtel proposé', badge: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  TERMINEE: { label: 'Terminée', court: 'Hôtel réglé', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  ANNULEE: { label: 'Annulée', court: 'Demande annulée', badge: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

export const estDemandeOuverte = (s: StatutDemandeHotel) => s === 'EN_ATTENTE' || s === 'PRISE_EN_CHARGE' || s === 'PROPOSEE';

/** Lien vers une demande (page des demandes d'hôtel, demande sélectionnée) */
export const lienDemandeHotel = (id: string) => `/dossiers-communs/demandes-hotel?id=${encodeURIComponent(id)}`;

export const nomPersonne = (p: { nom?: string | null; prenom?: string | null } | null | undefined) =>
  p ? `${p.prenom ?? ''} ${p.nom ?? ''}`.trim() : '';

/** Date ISO → valeur d'un <input type="datetime-local"> (heure locale) */
export const versSaisieDate = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const depuisSaisieDate = (v: string) => (v ? new Date(v).toISOString() : null);

export const formatDateHeure = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
