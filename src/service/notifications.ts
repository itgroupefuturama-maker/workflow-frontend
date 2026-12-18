import { BedDouble, CircleCheck, CircleX, CreditCard, PencilLine, Receipt, Ticket, UserCog, Wallet, type LucideIcon } from 'lucide-react';
import { lienDemandeHotel } from '../app/front_office/demandeHotel';
// Notifications structurées et événements socket temps réel — voir FRONTEND_PROMPT_NOTIFICATIONS_ODOO_BILLET.md

export type NotificationType =
  | 'BILLET_VENTE_VALIDEE'
  | 'BILLET_ACHAT_VALIDE'
  | 'BILLET_VENTE_REJETEE'
  | 'BILLET_ACHAT_REJETE'
  // Odoo demande une correction (2026-12-17_ODOO_A_MODIFIER_REFUS_DEFINITIF) ; REJETEE = refus définitif
  | 'BILLET_VENTE_A_MODIFIER'
  | 'BILLET_ACHAT_A_MODIFIER'
  | 'BILLET_FACTURE_EMISE'
  | 'BILLET_FACTURE_REGLEE'
  // Demandes d'hôtel depuis une ligne de billet (FRONTEND_PROMPT_DEMANDE_HOTEL.md §6)
  | 'HOTEL_DEMANDE_CREEE'
  | 'HOTEL_DEMANDE_PRISE_EN_CHARGE'
  | 'HOTEL_DEMANDE_PROPOSEE'
  | 'HOTEL_DEMANDE_TERMINEE'
  | 'HOTEL_DEMANDE_ANNULEE'
  // Client facturé modifié dans Odoo (FRONTEND_PROMPT_ODOO_NOTIFICATION_CLIENT.md)
  | 'CLIENT_FACTURE_CREDIT_MODIFIE'
  | 'CLIENT_FACTURE_MODIFIE'
  // Laisser-passer de crédit (2026-12-02_LAISSER_PASSER_CREDIT_REPONSE.md §4)
  | 'CLIENT_FACTURE_LAISSER_PASSER_ACCORDE'
  | 'CLIENT_FACTURE_LAISSER_PASSER_CONSOMME';

export interface NotificationBilletData {
  billetEnteteId: string;
  numeroBillet: string;
  devisId: string;
  prospectionEnteteId: string;
  prestationId: string;
  numeroDos: string;
  dossierCommunId: string;
  numeroDossierCommun: number;
  ancienStatut: string;
  nouveauStatut: string;
  // etatOdoo de l'entête après la réponse d'Odoo
  etatOdoo?: string;
  // Lignes concernées par la réponse d'Odoo ([] pour facture et règlement)
  lignes?: NotificationBilletLigne[];
  [key: string]: unknown;
}

export interface NotificationBilletLigne {
  billetLigneId: string;
  referenceLigne: string;
  decision: 'VALIDE' | 'A_MODIFIER' | 'REJETE';
  statut: string;
  etatOdoo: string;
  motif: string | null;
  odooSaleId: string | null;
  odooPurchaseId: string | null;
}

// Les anciennes notifications (attribution de dossier, etc.) n'ont que `description` :
// type / titre / module / entityType / entityId / data valent null.
export interface AppNotification {
  id: string;
  status: string;
  receiverId: string;
  type: NotificationType | string | null;
  titre: string | null;
  description: string;
  isRead: boolean;
  module: string | null;
  entityType: string | null;
  entityId: string | null;
  data: NotificationBilletData | null;
  createdAt: string;
  updatedAt: string;
}

export interface BilletStatutEvent {
  billetEnteteId: string;
  ancienStatut: string;
  nouveauStatut: string;
  etatOdoo?: string;
  type: NotificationType;
}

// Icône + couleur par type de notification (icônes vectorielles plutôt qu'emojis :
// rendu identique sur tous les systèmes).
export const ICONE_NOTIFICATION: Record<string, { icon: LucideIcon; className: string }> = {
  BILLET_VENTE_VALIDEE: { icon: CircleCheck, className: 'text-emerald-600' },
  BILLET_ACHAT_VALIDE: { icon: Ticket, className: 'text-indigo-600' },
  BILLET_VENTE_REJETEE: { icon: CircleX, className: 'text-red-600' },
  BILLET_ACHAT_REJETE: { icon: CircleX, className: 'text-red-600' },
  BILLET_VENTE_A_MODIFIER: { icon: PencilLine, className: 'text-amber-600' },
  BILLET_ACHAT_A_MODIFIER: { icon: PencilLine, className: 'text-amber-600' },
  BILLET_FACTURE_EMISE: { icon: Receipt, className: 'text-blue-600' },
  BILLET_FACTURE_REGLEE: { icon: Wallet, className: 'text-amber-600' },
  HOTEL_DEMANDE_CREEE: { icon: BedDouble, className: 'text-emerald-600' },
  HOTEL_DEMANDE_PRISE_EN_CHARGE: { icon: BedDouble, className: 'text-sky-600' },
  HOTEL_DEMANDE_PROPOSEE: { icon: BedDouble, className: 'text-indigo-600' },
  HOTEL_DEMANDE_TERMINEE: { icon: CircleCheck, className: 'text-emerald-600' },
  HOTEL_DEMANDE_ANNULEE: { icon: CircleX, className: 'text-slate-500' },
  CLIENT_FACTURE_CREDIT_MODIFIE: { icon: CreditCard, className: 'text-amber-600' },
  CLIENT_FACTURE_MODIFIE: { icon: UserCog, className: 'text-sky-600' },
  CLIENT_FACTURE_LAISSER_PASSER_ACCORDE: { icon: CreditCard, className: 'text-violet-600' },
  CLIENT_FACTURE_LAISSER_PASSER_CONSOMME: { icon: CreditCard, className: 'text-slate-500' },
};

/** Client facturé modifié par Odoo : id du client dont il faut ouvrir la fiche (panneau), sinon null */
export function clientFactureDeNotification(n: AppNotification): string | null {
  return n.entityType === 'CLIENT_FACTURE' && n.entityId ? n.entityId : null;
}

// Refonte ticketing : la page d'une réservation est routée sur l'id de la réservation (billet entête).
// Le backend ne fournit pas d'URL volontairement : null = pas de lien (anciennes notifications par devis).
export function lienNotification(n: AppNotification): string | null {
  // Demande d'hôtel : ouvrir la demande (page des demandes, demande sélectionnée)
  if (n.entityType === 'DemandeHotel' && n.entityId) return lienDemandeHotel(n.entityId);
  if (n.module === 'BILLET') {
    const id = n.data?.billetEnteteId ?? (/billet/i.test(n.entityType ?? '') ? n.entityId : null);
    if (id) return `/dossiers-communs/ticketing/pages/billet/${id}`;
  }
  return null;
}

// ── Bus d'événements socket ──────────────────────────────────────────────────
// Le socket vit dans FrontOfficeLayout / ListeParametreLayout ; la cloche (AppBar) et la page Billet
// s'abonnent ici, ce qui leur évite de dépendre de l'instance socket.

const notificationListeners = new Set<(n: AppNotification) => void>();
const billetStatutListeners = new Set<(e: BilletStatutEvent) => void>();

export function emitNotification(n: AppNotification) {
  notificationListeners.forEach((l) => l(n));
}

export function onNotification(listener: (n: AppNotification) => void) {
  notificationListeners.add(listener);
  return () => {
    notificationListeners.delete(listener);
  };
}

// Événement socket `client-facture:maj` (diffusé à tous) : un client facturé a été modifié par Odoo.
// `champsModifies` vide = seule la limite de crédit a changé.
export interface ClientFactureMajEvent {
  clientFactureId: string;
  evenement: string;
  champsModifies: string[];
}

const clientFactureMajListeners = new Set<(e: ClientFactureMajEvent) => void>();

export function emitClientFactureMaj(e: ClientFactureMajEvent) {
  clientFactureMajListeners.forEach((l) => l(e));
}

export function onClientFactureMaj(listener: (e: ClientFactureMajEvent) => void) {
  clientFactureMajListeners.add(listener);
  return () => {
    clientFactureMajListeners.delete(listener);
  };
}

/** Bénéficiaire créé ou lié à un client facturé dans cet onglet : les listes de ce client se rechargent sans F5 */
export const EVENEMENT_BENEFICIAIRES_MODIFIES = 'BENEFICIAIRES_MODIFIES';
export function signalerBeneficiairesModifies(clientFactureId?: string | null) {
  if (clientFactureId) emitClientFactureMaj({ clientFactureId, evenement: EVENEMENT_BENEFICIAIRES_MODIFIES, champsModifies: ['beneficiaires'] });
}

export function emitBilletStatut(e: BilletStatutEvent) {
  billetStatutListeners.forEach((l) => l(e));
}

export function onBilletStatut(listener: (e: BilletStatutEvent) => void) {
  billetStatutListeners.add(listener);
  return () => {
    billetStatutListeners.delete(listener);
  };
}


// ── Changements faits ailleurs (page Notifications) → la cloche resynchronise son badge ──
const changementListeners = new Set<() => void>();

export function emitNotificationsChangees() {
  changementListeners.forEach((l) => l());
}

export function onNotificationsChangees(listener: () => void) {
  changementListeners.add(listener);
  return () => {
    changementListeners.delete(listener);
  };
}
