// Profil client paramétrable (BACKEND_PROFIL_CLIENT_REPONSE.md, lots 1 et 2).
// Les colonnes de l'ancien Excel deviennent des « champs » paramétrés au back office ; chaque client
// (bénéficiaire ou facturé, avec des champs différents) a une valeur par champ, avec historique.
//
// Contrat backend à retenir :
// • CHOIX : la valeur enregistrée est l'ID de l'option ; le texte à afficher est `valeurLibelle` / `libelles`.
//   À l'écriture, l'id ou le libellé sont acceptés (on envoie toujours l'id).
// • OUI_NON : "true" / "false" (texte en lecture ; booléen accepté à l'écriture).
// • `null` ou "" efface une valeur.
import axiosInstance from '../../../service/Axios';
import type { TypeDocIdentite } from '../../portail_client/clientBeneficiaireInfosSlice';

export type CibleProfil = 'BENEFICIAIRE' | 'FACTURE';
export type TypeChampProfil = 'OUI_NON' | 'CHOIX' | 'TEXTE';

export const LIBELLE_CIBLE: Record<CibleProfil, string> = { BENEFICIAIRE: 'Bénéficiaires', FACTURE: 'Clients facturés' };
export const LIBELLE_TYPE_CHAMP: Record<TypeChampProfil, string> = { OUI_NON: 'Oui / Non', CHOIX: 'Liste de choix', TEXTE: 'Texte libre' };

export interface OptionChamp { id: string; libelle: string; ordre: number; actif: boolean }

export interface ChampProfil {
  id: string;
  cible: CibleProfil;
  libelle: string;
  type: TypeChampProfil;
  /** null hors CHOIX ; options actives d'abord, retirées (actif: false) à la fin */
  options: OptionChamp[] | null;
  /** Une valeur renseignée est mise en évidence (ex. Claustrophobe = Oui) */
  alerte: boolean;
  ordre: number;
  actif?: boolean;
}

export interface Auteur { id: string; nom: string; prenom: string }

export interface ValeurProfil {
  champ: ChampProfil;
  valeur: string | null;
  valeurLibelle: string | null;
  modifiePar: Auteur | null;
  updatedAt: string | null;
}

export interface HistoriqueProfil {
  id: string;
  champProfil: { id: string; libelle: string; type: TypeChampProfil };
  ancienneValeur: string | null;
  nouvelleValeur: string | null;
  modifiePar: Auteur | null;
  createdAt: string;
}

export interface DocumentTableau { reference: string; dateValidite: string | null }

/** Colonnes fixes d'un bénéficiaire (2026-12-02_TABLEAU_PROFIL_COLONNES_FIXES_REPONSE.md) — lecture seule */
export interface IdentiteTableau {
  nationalitePrincipale: string | null;
  nationaliteSecondaire: string | null;
  /** Identité active dont la validité est la plus lointaine */
  passeport: DocumentTableau | null;
  oci: DocumentTableau | null;
}

export interface LigneTableau {
  client: { id: string; code: string; libelle: string };
  /** Champ non renseigné = absent */
  valeurs: Record<string, string>;
  libelles: Record<string, string>;
  /** BENEFICIAIRE seulement */
  identite?: IdentiteTableau;
  /** BENEFICIAIRE seulement : toutes les cartes, y compris d'une compagnie sans programme */
  cartes?: { fournisseurId: string; numeroCarte: string | null }[];
}

/** Compagnie avec un programme de fidélité renseigné : une colonne du tableau */
export interface ProgrammeTableau { fournisseurId: string; programme: string; compagnie: string }

export interface TableauProfil {
  /** BENEFICIAIRE seulement ; ne dépend ni de la page ni des filtres */
  programmes?: ProgrammeTableau[];
  champs: ChampProfil[];
  lignes: LigneTableau[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface FiltreProfil { champProfilId: string; valeur: string | null }
/** Filtres du tableau : champ de profil, ou (BENEFICIAIRE seulement) carte chez une compagnie / type de document */
export type FiltreTableau = FiltreProfil | { carteFournisseurId: string } | { documentType: TypeDocIdentite };

export const estFiltreChamp = (f: FiltreTableau): f is FiltreProfil => 'champProfilId' in f;
/** Clé unique d'un filtre (un filtre par champ, par compagnie ou par type de document) */
export const cleFiltre = (f: FiltreTableau) =>
  'champProfilId' in f ? `champ:${f.champProfilId}` : 'carteFournisseurId' in f ? `carte:${f.carteFournisseurId}` : `doc:${f.documentType}`;

// ─── Erreurs ───────────────────────────────────────────────────────────────

/** Message lisible : erreur métier `{ message, code }` ou validation 400 (`message` = liste de textes). */
export function messageErreurProfil(err: unknown, defaut: string): string {
  const message = (err as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
  if (Array.isArray(message)) return message.join(' · ') || defaut;
  return message || (err instanceof Error && err.message) || defaut;
}

export const codeErreurProfil = (err: unknown) =>
  (err as { response?: { data?: { code?: string } } }).response?.data?.code;

function donnees<T>(res: { data: { success: boolean; data?: T; message?: string } }, defaut: string): T {
  if (!res.data?.success) throw { response: { data: { message: res.data?.message || defaut } } };
  return res.data.data as T;
}

// ─── Paramétrage des champs (back office) ──────────────────────────────────

export const listerChamps = async (cible?: CibleProfil, actif?: boolean) =>
  donnees<ChampProfil[]>(await axiosInstance.get('/champs-profil', { params: { cible, actif } }), 'Champs indisponibles');

export interface NouveauChamp { cible: CibleProfil; libelle: string; type: TypeChampProfil; options?: string[]; alerte?: boolean }
export const creerChamp = async (body: NouveauChamp) =>
  donnees<ChampProfil>(await axiosInstance.post('/champs-profil', body), 'Création impossible');

/** `options` = la nouvelle liste COMPLÈTE dans l'ordre ; une option existante absente est retirée. */
export interface ModifChamp {
  libelle?: string;
  type?: TypeChampProfil;
  alerte?: boolean;
  options?: { id?: string; libelle: string }[];
}
export const modifierChamp = async (id: string, body: ModifChamp) =>
  donnees<ChampProfil>(await axiosInstance.patch(`/champs-profil/${id}`, body), 'Modification impossible');

export const activerChamp = async (id: string, actif: boolean) =>
  donnees<ChampProfil>(await axiosInstance.patch(`/champs-profil/${id}/${actif ? 'activer' : 'desactiver'}`), 'Changement impossible');

/** `champIds` = TOUS les champs de la cible (actifs ou non), une fois chacun. */
export const ordonnerChamps = async (cible: CibleProfil, champIds: string[]) =>
  donnees<ChampProfil[]>(await axiosInstance.put('/champs-profil/ordre', { cible, champIds }), 'Réordonnancement impossible');

// ─── Valeurs d'un client ───────────────────────────────────────────────────

export const lireProfil = async (cible: CibleProfil, clientId: string) =>
  donnees<ValeurProfil[]>(await axiosInstance.get(`/profils/${cible}/${clientId}`), 'Profil indisponible');

/** Seuls les champs envoyés changent ; une valeur invalide et rien n'est enregistré. */
export const enregistrerProfil = async (
  cible: CibleProfil, clientId: string, valeurs: { champProfilId: string; valeur: string | boolean | null }[],
) => donnees<ValeurProfil[]>(await axiosInstance.put(`/profils/${cible}/${clientId}`, { valeurs }), 'Enregistrement impossible');

export const lireHistoriqueProfil = async (cible: CibleProfil, clientId: string, champProfilId?: string) =>
  donnees<HistoriqueProfil[]>(
    await axiosInstance.get(`/profils/${cible}/${clientId}/historique`, { params: { champProfilId } }),
    'Historique indisponible',
  );

// ─── Vue tableau (lot 2) ───────────────────────────────────────────────────

export interface ParamsTableau {
  page: number;
  limit: number;
  search?: string;
  /** BENEFICIAIRE seulement */
  clientFactureId?: string;
  filtres?: FiltreTableau[];
}
export const lireTableau = async (cible: CibleProfil, p: ParamsTableau) =>
  donnees<TableauProfil>(
    await axiosInstance.get(`/profils/tableau/${cible}`, {
      params: {
        page: p.page,
        limit: Math.min(p.limit, 100),
        search: p.search || undefined,
        clientFactureId: cible === 'BENEFICIAIRE' ? p.clientFactureId || undefined : undefined,
        // axios encode le paramètre dans l'URL
        filtres: (() => {
          // Les formes carte / document sont refusées avec FACTURE (400 FILTRES_INVALIDES)
          const f = (p.filtres ?? []).filter((x) => cible === 'BENEFICIAIRE' || estFiltreChamp(x));
          return f.length ? JSON.stringify(f) : undefined;
        })(),
      },
    }),
    'Tableau indisponible',
  );

// ─── Affichage ─────────────────────────────────────────────────────────────

/** Options proposables (actives), dans l'ordre */
export const optionsActives = (champ: ChampProfil) =>
  (champ.options ?? []).filter((o) => o.actif).sort((a, b) => a.ordre - b.ordre);

/** Valeur « en alerte » : champ marqué alerte, valeur renseignée, et pas « Non » pour un Oui/Non */
export const estEnAlerte = (champ: ChampProfil, valeur: string | null | undefined) =>
  champ.alerte && valeur != null && valeur !== '' && !(champ.type === 'OUI_NON' && valeur === 'false');

export const nomAuteur = (a: Auteur | null) => (a ? `${a.prenom} ${a.nom}`.trim() : null);
