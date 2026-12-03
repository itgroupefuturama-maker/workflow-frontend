// Catégories de client (typeClient) : présentation mise en valeur dans l'en-tête des fiches client.
// Les petits badges des listes restent dans TypeClientBadge.tsx.
import { Award, Crown, Gem, Medal, User, type LucideIcon } from 'lucide-react';

export interface StyleCategorie {
  label: string;
  icone: LucideIcon;
  /** Pastille mise en valeur (dégradé + texte) */
  pastille: string;
  /** Anneau autour de l'avatar */
  anneau: string;
  /** Liseré coloré en haut de l'en-tête */
  lisere: string;
  /** Nombre d'étoiles (rang) affichées dans la pastille, 0 = aucune */
  rang: number;
}

export const CATEGORIES_CLIENT: Record<string, StyleCategorie> = {
  SIMPLE: {
    label: 'Simple', icone: User, rang: 0,
    pastille: 'bg-gradient-to-r from-sky-50 to-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200',
    anneau: 'ring-2 ring-blue-200', lisere: 'from-sky-300 to-blue-400',
  },
  BRONZE: {
    label: 'Bronze', icone: Medal, rang: 1,
    pastille: 'bg-gradient-to-r from-orange-100 to-amber-50 text-orange-800 ring-1 ring-inset ring-orange-300',
    anneau: 'ring-2 ring-orange-300', lisere: 'from-orange-300 to-amber-500',
  },
  SILVER: {
    label: 'Silver', icone: Medal, rang: 2,
    pastille: 'bg-gradient-to-r from-slate-100 to-zinc-50 text-slate-700 ring-1 ring-inset ring-slate-300',
    anneau: 'ring-2 ring-slate-300', lisere: 'from-slate-300 to-zinc-400',
  },
  GOLD: {
    label: 'Gold', icone: Award, rang: 3,
    pastille: 'bg-gradient-to-r from-amber-200 to-yellow-100 text-amber-900 ring-1 ring-inset ring-amber-400 shadow-sm shadow-amber-200',
    anneau: 'ring-2 ring-amber-400', lisere: 'from-amber-300 to-yellow-500',
  },
  VIP: {
    label: 'VIP', icone: Crown, rang: 4,
    pastille: 'bg-gradient-to-r from-purple-600 to-fuchsia-500 text-white shadow-sm shadow-purple-300',
    anneau: 'ring-2 ring-purple-500', lisere: 'from-purple-500 to-fuchsia-500',
  },
  PLATINIUM: {
    label: 'Platinium', icone: Gem, rang: 5,
    pastille: 'bg-gradient-to-r from-slate-900 to-slate-600 text-white shadow-sm shadow-slate-400',
    anneau: 'ring-2 ring-slate-700', lisere: 'from-slate-700 to-slate-400',
  },
};

export const styleCategorie = (type?: string | null): StyleCategorie =>
  CATEGORIES_CLIENT[type || 'SIMPLE'] ?? CATEGORIES_CLIENT.SIMPLE;
