// Limite de crédit Odoo d'un client facturé (FRONTEND_PROMPT_FICHE_CLIENT_LOT2.md §2, étape 9).
// Le backend interroge Odoo (GET /api/customer/balance/{id}) et garde la réponse 5 min ;
// `rafraichir=true` force une nouvelle lecture (FRONTEND_PROMPT_FICHE_CLIENT_CREDIT.md).
// En cas d'erreur (client inconnu dans Odoo, Odoo injoignable, client non relié), la réponse est
// `success: false` (HTTP 200) : on affiche « Crédit indisponible » sans bloquer le reste de la fiche.
import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../../../service/Axios';
import { onClientFactureMaj } from '../../../service/notifications';
import { fmtAriary, fmtDevise } from '../../../utils/format';
import { estClientTemporaire } from '../../../app/front_office/clientTemporaire';

export interface CreditClient {
  limiteCredit: number | null;    // null = pas de limite dans Odoo
  /** Encours = soldeClient + ventesNonFacturees : c'est lui qui est comparé à la limite */
  encours: number;
  /** Factures émises, pas encore réglées */
  soldeClient?: number | null;
  /** Ventes confirmées dans Odoo, pas encore facturées */
  ventesNonFacturees?: number | null;
  disponible: number | null;      // négatif en cas de dépassement
  tauxUtilisation: number | null; // > 100 en cas de dépassement
  devise: string;
  depassement: boolean;
  dateSynchro: string;
  source: 'ODOO';
  /** Laisser-passer : valeur d'Odoo, recopiée telle quelle. C'est Odoo qui l'accorde et le retire (décision du
   *  04/12) ; chez nous, tant qu'il est à true, la limite de crédit ne bloque rien (l'alerte reste affichée). */
  laisserPasser?: boolean;
  /** Date à laquelle on l'a vu accordé (information) */
  laisserPasserAccordeAt?: string | null;
}

/** Odoo a accordé un laisser-passer à ce client */
export const aLaisserPasser = (credit: CreditClient | null | undefined) => !!credit?.laisserPasser;

export interface CreditEtat {
  credit: CreditClient | null;
  /** Message du backend quand le crédit est indisponible (Odoo injoignable, client non relié…). */
  indisponible: string | null;
  loading: boolean;
  actualiser: () => void;
}

/**
 * Crédit d'un client facturé. `null` = aucun client choisi (formulaire de création) : rien n'est chargé.
 * Résultat rangé par clé (client + n° d'actualisation) : un changement de client n'affiche jamais
 * le crédit du client précédent ; « Actualiser » garde l'ancien affichage, grisé, pendant la relecture.
 */
export function useCreditClient(clientFactureIdBrut: string | null): CreditEtat {
  // Client temporaire « Client à définir » : pas de crédit (pas de client Odoo)
  const clientFactureId = estClientTemporaire(clientFactureIdBrut) ? null : clientFactureIdBrut;
  const [rafraichir, setRafraichir] = useState(0);
  const cle = clientFactureId ? `${clientFactureId}#${rafraichir}` : null;
  const [resultat, setResultat] = useState<{ cle: string; credit: CreditClient | null; indisponible: string | null } | null>(null);

  useEffect(() => {
    if (!cle || !clientFactureId) return;
    let cancelled = false;
    axiosInstance
      .get(`/client-factures/${clientFactureId}/credit`, { params: rafraichir ? { rafraichir: true } : undefined })
      .then((res) => {
        if (cancelled) return;
        if (res.data?.success && res.data.data) setResultat({ cle, credit: res.data.data as CreditClient, indisponible: null });
        else setResultat({ cle, credit: null, indisponible: res.data?.message || 'Crédit indisponible' });
      })
      .catch((err) => {
        if (cancelled) return;
        const message = (err as { response?: { data?: { message?: string } } }).response?.data?.message;
        setResultat({ cle, credit: null, indisponible: message || 'Crédit indisponible (Odoo)' });
      });
    return () => { cancelled = true; };
  }, [cle, clientFactureId, rafraichir]);

  const actualiser = useCallback(() => setRafraichir((n) => n + 1), []);

  // Client modifié dans Odoo (socket `client-facture:maj`) : recharger le crédit dans tous les cas
  useEffect(() => {
    if (!clientFactureId) return;
    return onClientFactureMaj((e) => { if (e.clientFactureId === clientFactureId) actualiser(); });
  }, [clientFactureId, actualiser]);
  // Dernier résultat connu pour CE client (y compris pendant une actualisation)
  const dernier = resultat && clientFactureId && resultat.cle.startsWith(`${clientFactureId}#`) ? resultat : null;
  return {
    credit: dernier?.credit ?? null,
    indisponible: dernier?.indisponible ?? null,
    loading: !!cle && resultat?.cle !== cle,
    actualiser,
  };
}

/**
 * Création de dossier bloquée : encours au-delà de la limite de crédit Odoo.
 * Un crédit indisponible (Odoo injoignable, client non relié) ne bloque pas.
 * Laisser-passer accordé par Odoo : création permise, l'alerte reste affichée.
 */
export const creationBloqueeParCredit = (credit: CreditClient | null) => !!credit?.depassement && !aLaisserPasser(credit);

export const fmtMontantCredit = (v: number | null, devise: string) =>
  devise === 'MGA' ? fmtAriary(v, true) : fmtDevise(v, devise);

/** Couleur de la jauge : vert < 80 %, orange 80–100 %, rouge si dépassement. */
export const niveauCredit = (c: CreditClient): 'ok' | 'attention' | 'depasse' | 'sansLimite' => {
  if (c.depassement) return 'depasse';
  if (c.tauxUtilisation === null) return 'sansLimite';
  return c.tauxUtilisation >= 80 ? 'attention' : 'ok';
};

/** Taux d'utilisation lisible, même très élevé (ex. « 13 032 % ») */
export const fmtTaux = (taux: number) => `${taux.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %`;

export function ilYa(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `le ${new Date(iso).toLocaleDateString('fr-FR')}`;
}

// ─── Projection : ce que le client doit déjà + le montant d'une ligne (prospection, billet) ───
// Règle métier, réglable ici uniquement :
//   moins de SEUIL_BORD_CREDIT % de la limite → ok
//   SEUIL_BORD_CREDIT % … 100 %              → « proche de la limite » : l'agent est prévenu
//   au-delà de 100 %                         → limite dépassée : la ligne ne peut pas être ajoutée
// Une ligne déjà vendue (envoyée à Odoo) est déjà comptée dans l'encours : ne pas la rajouter.
// Si Odoo ne répond pas (crédit inconnu), rien n'est bloqué.

/** À partir de ce % de la limite, le client est « proche de sa limite » */
export const SEUIL_BORD_CREDIT = 90;

export type NiveauProjection = 'ok' | 'bord' | 'depasse' | 'sansLimite' | 'inconnu';

export interface ProjectionCredit {
  niveau: NiveauProjection;
  /** Ce que le client doit déjà (encours Odoo) */
  encoursActuel: number;
  /** Montant de la ligne */
  montant: number;
  /** Total après la ligne */
  encoursApres: number;
  limite: number | null;
  /** % de la limite utilisé après la ligne */
  tauxApres: number | null;
  /** Reste après la ligne (négatif = dépassement) */
  disponibleApres: number | null;
  devise: string;
}

export function projeterCredit(credit: CreditClient | null, montant = 0): ProjectionCredit {
  const m = Number.isFinite(montant) ? Math.max(0, montant) : 0;
  if (!credit) {
    return { niveau: 'inconnu', encoursActuel: 0, montant: m, encoursApres: m, limite: null, tauxApres: null, disponibleApres: null, devise: 'MGA' };
  }
  const encoursApres = credit.encours + m;
  const limite = credit.limiteCredit;
  if (limite === null || limite <= 0) {
    return { niveau: 'sansLimite', encoursActuel: credit.encours, montant: m, encoursApres, limite: null, tauxApres: null, disponibleApres: null, devise: credit.devise };
  }
  const tauxApres = (encoursApres / limite) * 100;
  const niveau: NiveauProjection = encoursApres > limite ? 'depasse' : tauxApres >= SEUIL_BORD_CREDIT ? 'bord' : 'ok';
  return { niveau, encoursActuel: credit.encours, montant: m, encoursApres, limite, tauxApres, disponibleApres: limite - encoursApres, devise: credit.devise };
}

/** Avec cette ligne, le client dépasse sa limite de crédit (alerte toujours affichée) */
export const ligneDepasseCredit = (credit: CreditClient | null, montant: number) =>
  projeterCredit(credit, montant).niveau === 'depasse';

/**
 * La ligne ne peut pas être ajoutée / le devis ne peut pas être transformé : avec elle, le client dépasserait
 * sa limite. Laisser-passer accordé par Odoo : pas de blocage.
 */
export const ligneBloqueeParCredit = (credit: CreditClient | null, montant: number) =>
  ligneDepasseCredit(credit, montant) && !aLaisserPasser(credit);

/** Montant client TTC d'une ligne (billet + service + pénalité, en Ariary) */
export const montantClientLigne = (l: {
  montantBilletClientAriary?: number | null; montantServiceClientAriary?: number | null; montantPenaliteClientAriary?: number | null;
}) => (Number(l.montantBilletClientAriary) || 0) + (Number(l.montantServiceClientAriary) || 0) + (Number(l.montantPenaliteClientAriary) || 0);
