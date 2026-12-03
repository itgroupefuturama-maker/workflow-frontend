// Historique d'un client (FRONTEND_PROMPT_FICHE_CLIENT_LOT3.md) : types, appel API, libellés
// et ouverture du dossier d'une ligne. Partagé par l'aperçu du panneau et PageHistoriqueClient.
import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../../../service/Axios';
import type { AppDispatch, RootState } from '../../../app/store';
import { setCurrentClientFactureId } from '../../../app/front_office/dossierCommunSlice';
import { closeClientPanel } from '../../../app/front_office/clientPanelSlice';
import { toast } from '../../Toast/toast';
import type { ClientType } from '../notes/clientNotes';

export type HistoriqueType = 'DOSSIER' | 'DEVIS' | 'VENTE' | 'MODIFICATION' | 'ANNULATION';
export type ModuleHistorique = 'ticketing' | 'hotel' | 'visa' | 'assurance' | 'attestation';

export const MODULES_HISTORIQUE: { value: ModuleHistorique; label: string }[] = [
  { value: 'ticketing', label: 'Ticketing' },
  { value: 'hotel', label: 'Hôtel' },
  { value: 'visa', label: 'Visa' },
  { value: 'assurance', label: 'Assurance' },
  { value: 'attestation', label: 'Attestation' },
];

export const TYPES_HISTORIQUE: { value: HistoriqueType; label: string; badge: string }[] = [
  { value: 'DOSSIER',      label: 'Dossier',      badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  { value: 'DEVIS',        label: 'Devis',        badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'VENTE',        label: 'Vente',        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'MODIFICATION', label: 'Modification', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'ANNULATION',   label: 'Annulation',   badge: 'bg-red-50 text-red-700 border-red-200' },
];

export const typeHistorique = (t: HistoriqueType) =>
  TYPES_HISTORIQUE.find((x) => x.value === t) ?? TYPES_HISTORIQUE[0];

export const PAIEMENT: Record<string, { label: string; cls: string }> = {
  NON_PAYE: { label: 'Non payé', cls: 'text-red-600' },
  PARTIEL:  { label: 'Partiel',  cls: 'text-amber-600' },
  PAYE:     { label: 'Payé',     cls: 'text-emerald-600' },
};

export interface HistoriqueLigne {
  id: string;
  date: string;
  type: HistoriqueType;
  module: ModuleHistorique | null;
  modules?: ModuleHistorique[]; // seulement pour un DOSSIER
  reference: string | null;
  libelle: string | null;
  montant: number | null;
  commission?: number | null;
  statut: string | null;
  referenceFacture?: string | null;
  statutPaiement?: 'NON_PAYE' | 'PARTIEL' | 'PAYE' | null;
  lien: {
    dossierCommunId: string;
    numeroDossier?: number;
    numeroDos?: string;
    prestationId?: string;
    devisId?: string;
    ligneId?: string;
  };
}

export interface HistoriqueTotaux {
  nombreDossiers: number;
  nombreVentes: number;
  chiffreAffaires: number | null; // null pour un bénéficiaire
  commission: number | null;      // null pour un bénéficiaire
  dernierDossier: { date: string; numeroDossier: number; dossierCommunId: string } | null;
}

export interface HistoriqueReponse {
  client: { clientType: ClientType; clientId: string; code: string; libelle: string };
  totaux: HistoriqueTotaux;
  data: HistoriqueLigne[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface HistoriqueFiltres {
  page?: number;
  limit?: number;
  module?: ModuleHistorique | '';
  type?: HistoriqueType | '';
  dateDebut?: string; // AAAA-MM-JJ
  dateFin?: string;
}

export async function fetchHistorique(
  clientType: ClientType,
  clientId: string,
  filtres: HistoriqueFiltres,
  signal?: AbortSignal,
): Promise<HistoriqueReponse> {
  // N'envoie pas les filtres vides (le backend répond 400 sur un type ou une date invalide).
  const params = Object.fromEntries(Object.entries(filtres).filter(([, v]) => v !== '' && v !== undefined));
  const res = await axiosInstance.get(`/clients/${clientType}/${clientId}/historique`, { params, signal });
  if (!res.data.success) throw { response: { data: { message: res.data.message || 'Historique indisponible' } } };
  return res.data.data as HistoriqueReponse;
}

export const cheminHistorique = (clientType: ClientType, clientId: string) =>
  `/dossiers-communs/client/${clientType}/${clientId}/historique`;

export const formatDateHeure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Ouvre le dossier d'une ligne d'historique : sélectionne le dossier commun (comme la Sidebar)
// puis va sur la page du module. Le dossier doit faire partie de la liste déjà chargée de l'agent.
export function useOuvrirDossierHistorique() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const dossiers = useSelector((state: RootState) => state.dossierCommun.data);

  return useCallback((ligne: HistoriqueLigne) => {
    const module = ligne.module ?? ligne.modules?.[0] ?? null;
    const dossier = dossiers.find((d) => d.id === ligne.lien.dossierCommunId);
    if (!dossier || !module) {
      toast.error(
        dossier ? "Ce dossier n'a aucun module à ouvrir." : "Ce dossier n'est pas dans votre liste de dossiers.",
        `Dossier n° ${ligne.lien.numeroDossier ?? ''}`.trim(),
      );
      return;
    }
    dispatch(setCurrentClientFactureId(dossier));
    dispatch(closeClientPanel());
    navigate(`/dossiers-communs/${module}/pages`, { state: { targetTab: 'prospection' } });
  }, [dispatch, navigate, dossiers]);
}
