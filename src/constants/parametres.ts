import {
  FiSliders,
  FiUsers, FiUser, FiShield, FiSettings, FiFileText, FiDollarSign,
  FiHash, FiLayers, FiRepeat, FiTag, FiPackage, FiBox,
  FiCreditCard, FiBriefcase, FiSend, FiTrendingUp,
} from "react-icons/fi";
import type { IconType } from "react-icons";

export interface ParametreItem {
  label: string;
  path: string;
  icon: IconType;
  /** Une ligne affichée sous le libellé dans la console d'administration */
  desc?: string;
}

export interface ParametreCategory {
  key: string;
  label: string;
  desc: string;
  /** Teinte de la catégorie (icônes, liseré) : voir ACCENTS dans ListeParametre.tsx */
  accent: 'marine' | 'ciel' | 'emeraude' | 'ambre' | 'orange';
  items: ParametreItem[];
}

export const PARAMETRES_CATEGORIES: ParametreCategory[] = [
  {
    key: 'acces',
    accent: 'marine',
    label: 'Accès & Sécurité',
    desc: 'Utilisateurs, performance des agents, profils, privilèges et autorisations.',
    items: [
      { label: 'Privilège',     path: 'privilege',    icon: FiShield,   desc: 'Actions autorisées par module' },
      { label: 'Utilisateur',   path: 'utilisateur',  icon: FiUsers,    desc: 'Comptes des agents' },
      { label: 'Performance des agents', path: 'performance-agents', icon: FiTrendingUp, desc: 'Ventes, commissions et remises par agent' },
      { label: 'Profil',        path: 'profil',       icon: FiUser,     desc: 'Ensembles de droits attribués' },
      { label: 'Autorisation',  path: 'autorisation', icon: FiSettings, desc: 'Droits accordés par profil et module' },
    ],
  },
  {
    key: 'transactions',
    accent: 'ciel',
    label: 'Transactions',
    desc: 'Types de transactions et transactions.',
    items: [
      { label: 'Type transaction', path: 'type-transaction', icon: FiRepeat,   desc: 'Catégories de transactions' },
      { label: 'Transaction',      path: 'transaction',      icon: FiFileText, desc: 'Transactions disponibles' },
    ],
  },
  {
    key: 'exploitation',
    accent: 'ambre',
    label: 'Exploitation',
    desc: 'Modules, commissions, numérotation, modèles, miles et pièces.',
    items: [
      { label: 'Module',       path: 'module',       icon: FiPackage,    desc: 'Modules de l’application' },
      { label: 'Commission',   path: 'commission',   icon: FiDollarSign, desc: 'Commissions par module' },
      { label: 'Numérotation', path: 'numerotation', icon: FiHash,       desc: 'Numéros des dossiers' },
      { label: 'Modèle',       path: 'modele',       icon: FiLayers,     desc: 'Modèles de documents PDF' },
      { label: 'Miles',        path: 'miles',        icon: FiTag,        desc: 'Taux de miles par module' },
      { label: 'Pièces',       path: 'piece',        icon: FiBox,        desc: 'Pièces justificatives' },
    ],
  },
  {
    key: 'commercial',
    accent: 'emeraude',
    label: 'Commercial & Facturation',
    desc: 'Circuit de facturation, clients, articles et fournisseurs.',
    items: [
      { label: 'Devis transaction',     path: 'devis-transaction',   icon: FiCreditCard, desc: 'Devis, bons de commande et facturation par module' },
      { label: 'Client facturé',        path: 'client-facture',      icon: FiUser,       desc: 'Clients qui reçoivent les factures' },
      { label: 'Client bénéficiaire',   path: 'client-beneficiaire', icon: FiUsers,      desc: 'Voyageurs et bénéficiaires' },
      { label: 'Profil client',         path: 'champs-profil',       icon: FiSliders,    desc: 'Champs du profil des clients' },
      { label: 'Famille article',       path: 'categorie',           icon: FiLayers,     desc: 'Regroupement des articles' },
      { label: 'Article',               path: 'article',             icon: FiBox,        desc: 'Articles facturables' },
      { label: 'Fournisseurs',          path: 'fournisseur',         icon: FiBriefcase,  desc: 'Compagnies et prestataires' },
    ],
  },
  {
    key: 'modules',
    accent: 'orange',
    label: 'Paramètres des modules',
    desc: 'Listes et règles propres à chaque module métier.',
    items: [
      { label: 'Ticketing', path: 'module-ticketing', icon: FiSend, desc: 'Annulations, services, exigences, itinéraires, packages' },
    ],
  },
];

// Rétrocompatibilité — si d'autres fichiers importent encore PARAMETRES à plat
export const PARAMETRES: ParametreItem[] = PARAMETRES_CATEGORIES.flatMap(c => c.items);
