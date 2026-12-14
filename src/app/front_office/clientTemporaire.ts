// Client facturé temporaire « Client à définir » (2026-12-10_CLIENT_FACTURE_TEMPORAIRE_REPONSE.md) :
// un dossier peut être créé sans client ; le vrai client est obligatoire avant tout envoi à Odoo.
// Enregistrement technique unique : jamais envoyé à Odoo, pas de crédit, pas de bénéficiaires.
import axiosInstance from '../../service/Axios';
import type { DossierCommun } from './dossierCommunSlice';

export const CLIENT_TEMPORAIRE_ID = 'client-facture-temporaire';

/** Le client (ou l'id) est-il le client temporaire ? */
export const estClientTemporaire = (client?: { id?: string | null; temporaire?: boolean | null } | string | null): boolean =>
  typeof client === 'string'
    ? client === CLIENT_TEMPORAIRE_ID
    : !!client && (client.temporaire === true || client.id === CLIENT_TEMPORAIRE_ID);

export interface ResultatChoixClient {
  dossier: DossierCommun;
  beneficiairesLies: number;
  commissionsRecalculees: { prospectionLigneId: string; numeroDosRef: string; ancienneCommission: number; nouvelleCommission: number }[];
}

/** Erreur de la route de choix du client, avec son code (CLIENT_FACTURE_DEJA_DEFINI…) */
export class ErreurChoixClient extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

/** PATCH /dossier-commun/:id/client-facture : remplace « Client à définir » par le vrai client */
export async function choisirClientFactureDossier(dossierId: string, clientFactureId: string): Promise<ResultatChoixClient> {
  try {
    const res = await axiosInstance.patch(`/dossier-commun/${dossierId}/client-facture`, { clientFactureId });
    const d = (res.data?.data ?? res.data) as DossierCommun & Omit<ResultatChoixClient, 'dossier'>;
    const { beneficiairesLies = 0, commissionsRecalculees = [], ...dossier } = d;
    return { dossier: dossier as DossierCommun, beneficiairesLies, commissionsRecalculees };
  } catch (err) {
    const data = (err as { response?: { data?: { code?: string; message?: string } } }).response?.data;
    const messages: Record<string, string> = {
      CLIENT_FACTURE_DEJA_DEFINI: 'Le client facturé de ce dossier a déjà été choisi (peut-être par un autre agent). Rechargez le dossier.',
      CLIENT_FACTURE_TEMPORAIRE_INTERDIT: 'Choisissez un vrai client facturé.',
      CLIENT_FACTURE_INCONNU: 'Ce client facturé n’existe plus.',
      DOSSIER_ANNULE: 'Ce dossier est annulé.',
    };
    throw new ErreurChoixClient((data?.code && messages[data.code]) || data?.message || 'Le client facturé n’a pas été enregistré', data?.code);
  }
}
