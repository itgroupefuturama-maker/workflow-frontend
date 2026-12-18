// Paramètres de l'agence, stockés en base et communs à tous les postes
// (réponse backend 2026-12-02_PARAMETRES_AGENCE_REPONSE.md).
// - Lecture : GET /parametres-agence (tout utilisateur connecté), chargée au démarrage des layouts.
// - Modification : PUT /parametres-agence + routes logo / cachet (ADMIN).
// - Temps réel : socket « parametres-agence:maj » → `appliquerParametresAgence`.
// Les générateurs PDF et les exports Excel ne sont pas des composants React : ils lisent la valeur courante
// avec `agence()` / `imagesAgence()`. Les composants utilisent `useParametresAgence()`.
// Tant que le serveur n'a pas répondu, on utilise les valeurs initiales confirmées par l'agence.
import { useSyncExternalStore } from 'react';
import axiosInstance from '../service/Axios';
import { urlFichier } from '../service/env';
import { configurerToasts, type PositionToast } from '../components/Toast/toastStore';

export type PositionNotification = 'HAUT_DROITE' | 'HAUT_GAUCHE' | 'HAUT_CENTRE' | 'BAS_DROITE' | 'BAS_GAUCHE' | 'BAS_CENTRE';

export const POSITIONS_NOTIFICATION: { value: PositionNotification; label: string }[] = [
  { value: 'HAUT_DROITE', label: 'En haut à droite' },
  { value: 'HAUT_CENTRE', label: 'En haut au centre' },
  { value: 'HAUT_GAUCHE', label: 'En haut à gauche' },
  { value: 'BAS_DROITE', label: 'En bas à droite' },
  { value: 'BAS_CENTRE', label: 'En bas au centre' },
  { value: 'BAS_GAUCHE', label: 'En bas à gauche' },
];

export type ModeleDevisTicketing = 'simple' | 'detaillee' | 'moderne';
export const MODELES_DEVIS_TICKETING: { id: ModeleDevisTicketing; libelle: string; aide: string }[] = [
  { id: 'simple', libelle: 'Simple', aide: 'Format de l’agence : vols, puis une ligne par prix « conditions = prix MGA TTC »' },
  { id: 'detaillee', libelle: 'Détaillée', aide: 'Itinéraire complet, tableaux, conditions et signatures' },
  { id: 'moderne', libelle: 'Moderne', aide: 'Style facture : tableau Qté / désignation / prix, total à droite' },
];
// Champ serveur `modeleDevisTicketing` livré le 18/12 (98ecc29). Avant, le modèle était rangé quelques minutes dans
// `modelePdfParDefaut` (« classique|ticketing=moderne ») : encore relu tant que l'agence n'a pas réenregistré.
const SEP_TICKETING = '|ticketing=';
const estModele = (v: unknown): v is ModeleDevisTicketing => MODELES_DEVIS_TICKETING.some((m) => m.id === v);
/** Design PDF seul (« classique »…), sans le modèle de devis ticketing */
export const designPdfDe = (v: string | null | undefined): string | null => (v ?? '').split(SEP_TICKETING)[0] || null;
/** Modèle de devis ticketing par défaut (paramètre de l'agence, « simple » s'il n'est pas défini) */
export const modeleDevisTicketingParDefaut = (p: ParametresAgence = agence()): ModeleDevisTicketing => {
  if (estModele(p.modeleDevisTicketing)) return p.modeleDevisTicketing;
  const enregistre = (p.modelePdfParDefaut ?? '').split(SEP_TICKETING)[1];
  return estModele(enregistre) ? enregistre : 'simple';
};

export interface ParametresAgence {
  id?: string;
  nomCommercial: string;
  raisonSociale: string | null;
  slogan: string | null;
  /** Plusieurs lignes possibles (\n) */
  adresse: string | null;
  ville: string | null;
  pays: string | null;
  telephones: string[];
  email: string | null;
  siteWeb: string | null;
  numeroIata: string | null;
  codeAgence: string | null;
  nif: string | null;
  stat: string | null;
  rcs: string | null;
  mentionsLegales: string | null;
  validiteDevisJours: number;
  /** Chemins relatifs (uploads/agence/…) → lien /api/<chemin> */
  logoUrl: string | null;
  cachetUrl: string | null;
  /** Design PDF par défaut (classique, moderne…) ; null = classique */
  modelePdfParDefaut: string | null;
  /** Modèle de devis ticketing proposé par défaut à l'envoi au client (2026-12-18_MODELE_DEVIS_TICKETING) ; null = simple */
  modeleDevisTicketing?: ModeleDevisTicketing | null;
  notificationDureeMs: number;
  notificationPosition: PositionNotification;
  modifiePar?: { id: string; nom: string | null; prenom: string | null } | null;
  updatedAt?: string;
}

/** Valeurs initiales (confirmées par l'agence) : utilisées jusqu'à la réponse du serveur */
export const AGENCE_PAR_DEFAUT: ParametresAgence = {
  nomCommercial: 'AL BOURAQ TRAVEL',
  raisonSociale: null,
  slogan: 'Notre réactivité à votre service!',
  adresse: 'Bâtiment MATURA, RDC ex-village des jeux\nAndranamahery Ankorondrano',
  ville: 'Antananarivo',
  pays: 'Madagascar',
  telephones: ['+261 38 01 637 17', '+261 32 03 637 17'],
  email: 'albouraqtravel@gmail.com',
  siteWeb: null,
  numeroIata: '48210540',
  codeAgence: 'MD 0614',
  nif: null,
  stat: null,
  rcs: null,
  mentionsLegales: null,
  validiteDevisJours: 30,
  logoUrl: null,
  cachetUrl: null,
  modelePdfParDefaut: null,
  notificationDureeMs: 5000,
  notificationPosition: 'HAUT_DROITE',
};

/** Logo et cachet convertis en data URL : jsPDF ne sait pas charger une image depuis une URL */
export interface ImagesAgence { logo?: string; cachet?: string }

interface Etat { parametres: ParametresAgence; images: ImagesAgence; charge: boolean }

let etat: Etat = { parametres: AGENCE_PAR_DEFAUT, images: {}, charge: false };
const abonnes = new Set<() => void>();
const publier = (suivant: Etat) => { etat = suivant; abonnes.forEach((f) => f()); };

/** Valeur courante (hors React : PDF, exports) */
export const agence = (): ParametresAgence => etat.parametres;
export const imagesAgence = (): ImagesAgence => etat.images;

export const urlFichierAgence = (chemin: string | null | undefined): string | null =>
  !chemin ? null : /^(https?:|data:)/.test(chemin) ? chemin : urlFichier(chemin.replace(/^\//, ''));

const POSITION_TOAST: Record<PositionNotification, PositionToast> = {
  HAUT_DROITE: 'top-right', HAUT_GAUCHE: 'top-left', HAUT_CENTRE: 'top-center',
  BAS_DROITE: 'bottom-right', BAS_GAUCHE: 'bottom-left', BAS_CENTRE: 'bottom-center',
};

// Lit une image du serveur (avec la session : même domaine) et la convertit en data URL pour jsPDF
async function versDataUrl(chemin: string | null): Promise<string | undefined> {
  if (!chemin) return undefined;
  try {
    const res = await axiosInstance.get(`/${chemin.replace(/^\//, '')}`, { responseType: 'blob' });
    return await new Promise<string | undefined>((ok) => {
      const r = new FileReader();
      r.onload = () => ok(typeof r.result === 'string' ? r.result : undefined);
      r.onerror = () => ok(undefined);
      r.readAsDataURL(res.data as Blob);
    });
  } catch {
    return undefined;
  }
}

/** Met à jour la valeur courante (réponse du serveur ou socket « parametres-agence:maj ») */
export async function appliquerParametresAgence(p: ParametresAgence): Promise<void> {
  const precedent = etat.parametres;
  const parametres: ParametresAgence = { ...AGENCE_PAR_DEFAUT, ...p, telephones: p.telephones ?? [] };
  configurerToasts({ dureeMs: parametres.notificationDureeMs, position: POSITION_TOAST[parametres.notificationPosition] ?? 'top-right' });
  // Images rechargées seulement si leur chemin change
  const memeLogo = etat.charge && precedent.logoUrl === parametres.logoUrl;
  const memeCachet = etat.charge && precedent.cachetUrl === parametres.cachetUrl;
  publier({ parametres, images: etat.images, charge: true });
  const [logo, cachet] = await Promise.all([
    memeLogo ? etat.images.logo : versDataUrl(parametres.logoUrl),
    memeCachet ? etat.images.cachet : versDataUrl(parametres.cachetUrl),
  ]);
  if (etat.parametres === parametres) publier({ ...etat, images: { logo, cachet } });
}

const extraire = (res: { data?: { success?: boolean; data?: ParametresAgence; message?: string } }): ParametresAgence => {
  if (!res.data?.success || !res.data.data) throw new Error(res.data?.message || 'Réponse inattendue du serveur');
  return res.data.data;
};

let chargement: Promise<void> | null = null;
/** Chargement au démarrage (une seule fois ; `forcer` pour relire) */
export function chargerParametresAgence(forcer = false): Promise<void> {
  if (!chargement || forcer) {
    chargement = axiosInstance.get('/parametres-agence')
      .then((res) => appliquerParametresAgence(extraire(res)))
      .catch(() => { chargement = null; /* valeurs par défaut conservées ; nouvel essai au prochain appel */ });
  }
  return chargement;
}

export type ModificationAgence = Partial<Omit<ParametresAgence, 'id' | 'logoUrl' | 'cachetUrl' | 'modifiePar' | 'updatedAt'>>;

export async function modifierParametresAgence(modif: ModificationAgence): Promise<ParametresAgence> {
  const p = extraire(await axiosInstance.put('/parametres-agence', modif));
  await appliquerParametresAgence(p);
  return p;
}

export async function envoyerImageAgence(type: 'logo' | 'cachet', fichier: File): Promise<ParametresAgence> {
  const form = new FormData();
  form.append('fichier', fichier);
  // multipart obligatoire : avec le Content-Type JSON par défaut de axiosInstance, axios transforme le FormData
  // en JSON et le fichier n'est jamais envoyé. Délai allongé : l'envoi d'une image dépasse vite les 8 s par défaut.
  const p = extraire(await axiosInstance.post(`/parametres-agence/${type}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  }));
  await appliquerParametresAgence(p);
  return p;
}

export async function retirerImageAgence(type: 'logo' | 'cachet'): Promise<ParametresAgence> {
  const p = extraire(await axiosInstance.delete(`/parametres-agence/${type}`));
  await appliquerParametresAgence(p);
  return p;
}

const sAbonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };
const lireEtat = () => etat;

/** Paramètres courants + images (re-rendu à chaque mise à jour, y compris venant d'un autre poste) */
export function useParametresAgence(): Etat {
  return useSyncExternalStore(sAbonner, lireEtat);
}

// ─── Aides de mise en forme (PDF, exports) ──────────────────────────────────

/** Lignes d'adresse (les `n` premières), ville et pays ajoutés à la dernière si absents */
export function lignesAdresse(p: ParametresAgence = agence(), n = 2): string[] {
  const lignes = (p.adresse ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, n);
  return lignes;
}

/** « Bâtiment MATURA…, Andranamahery Ankorondrano, Antananarivo » */
export const adresseUneLigne = (p: ParametresAgence = agence(), avecVille = true): string =>
  [...lignesAdresse(p), avecVille ? p.ville : null].filter(Boolean).join(', ');

/** « +261 38 01 637 17 | albouraqtravel@gmail.com » (premier téléphone par défaut) */
export const contactUneLigne = (p: ParametresAgence = agence(), nbTelephones = 1, separateur = ' | '): string =>
  [...p.telephones.slice(0, nbTelephones), p.email].filter(Boolean).join(separateur);

/** Libellé lisible d'un auteur de modification */
export const nomModifiePar = (p: ParametresAgence): string | null =>
  p.modifiePar ? [p.modifiePar.prenom, p.modifiePar.nom].filter(Boolean).join(' ') || null : null;
