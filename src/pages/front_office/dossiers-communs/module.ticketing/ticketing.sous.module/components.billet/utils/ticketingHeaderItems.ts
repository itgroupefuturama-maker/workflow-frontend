// utils/ticketingHeaderItems.ts
import type { BreadcrumbItem } from "../../../../../../../components/ui/FilEtapes";

const TICKETING_BASE = `/dossiers-communs/ticketing/pages`;

/** Onglet Prospection du dossier (badge jaune simple) */
export const prospectionListeItems = (): BreadcrumbItem[] => [
  { label: "Prospection", isCurrent: true },
];

/** Onglets Devis / Réservation / Émission du dossier (refonte ticketing) */
export const ongletTicketingItems = (label: string): BreadcrumbItem[] => [
  { label, isCurrent: true },
];

/** Détail d'une réservation (ancien « billet ») */
export const billetDetailItems = (numeroBillet: string | number): BreadcrumbItem[] => [
  {
    label: "Réservations",
    path: TICKETING_BASE,
    state: { targetTab: "reservation" },
  },
  { label: `Réservation ${numeroBillet}`, isCurrent: true },
];
