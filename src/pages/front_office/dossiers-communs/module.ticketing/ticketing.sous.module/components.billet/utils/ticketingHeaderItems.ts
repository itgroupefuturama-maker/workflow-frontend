// utils/ticketingHeaderItems.ts
import type { BreadcrumbItem } from "../../../../../../../components/ui/FilEtapes";

const TICKETING_BASE = `/dossiers-communs/ticketing/pages`;

/** Liste des billets (badge jaune simple) */
export const billetListeItems = (): BreadcrumbItem[] => [
  { label: "Liste des billets", isCurrent: true },
];

/** Liste des prospections (badge jaune simple) */
export const prospectionListeItems = (): BreadcrumbItem[] => [
  { label: "Liste des prospections", isCurrent: true },
];

/** Détail d'un billet */
export const billetDetailItems = (numeroBillet: string | number): BreadcrumbItem[] => [
  {
    label: "Liste des billets",
    path: TICKETING_BASE,
    state: { targetTab: "billet" },
  },
  { label: `Billet n° ${numeroBillet}`, isCurrent: true },
];

/** Détail d'une prospection */
export const prospectionDetailItems = (_enteteId: string | number): BreadcrumbItem[] => [
  {
    label: "Liste des prospections",
    path: TICKETING_BASE,
    state: { targetTab: "prospection" },
  },
  { label: "Détail de la prospection", isCurrent: true },
];

/** Liste des devis d'une prospection */
export const devisListeItems = (enteteId: string | number): BreadcrumbItem[] => [
  {
    label: "Liste des prospections",
    path: TICKETING_BASE,
    state: { targetTab: "prospection" },
  },
  {
    label: "Détail de la prospection",
    path: `${TICKETING_BASE}/prospection/${enteteId}`,
  },
  { label: "Liste Devis", isCurrent: true },
];