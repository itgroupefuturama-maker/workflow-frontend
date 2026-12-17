import type { BilletLigne, EtatOdoo, ResumeLignes } from '../../../../../../../app/front_office/billetSlice';

// Règles du backend (voir FRONTEND_PROMPT_COMPORTEMENT_STATUTS_BILLET.md) : le front masque ou désactive ce que
// le backend refuserait. Le backend garde ces contrôles (refus avec un message à afficher tel quel).
// `statut` et `etatOdoo` sont calculés par le backend : Odoo répond ligne par ligne (validation ou rejet).

type Ligne = Pick<BilletLigne, 'statut' | 'statusLigne' | 'referenceLine'> & {
  id?: string;
  emissionDirecte?: boolean;
  /** Refonte : étape calculée par le backend (A_CONFIRMER, PRETE, CONFIRMATION_EN_ATTENTE…) */
  etape?: string | null;
  /** La même ligne de prospection est déjà émise par une autre réservation */
  emiseAilleurs?: boolean;
  etatOdoo?: EtatOdoo | string | null;
  affichage?: BilletLigne['affichage'];
};
type Entete = { statut?: string; etatOdoo?: EtatOdoo | string | null } | null | undefined;

const etat = (l: Ligne) => l.etatOdoo ?? 'AUCUN';
// « À modifier » se renvoie après correction ; « rejeté » est un refus définitif (2026-12-17) : à annuler
const aEnvoyer = (l: Ligne) => etat(l) === 'AUCUN' || etat(l) === 'A_MODIFIER';
/** Refus définitif d'Odoo : ni correction ni renvoi, seulement l'annulation */
export const estRefuseeOdoo = (l: Ligne) => !estTermineeInterne(l) && (l.etape === 'CONFIRMATION_REFUSEE' || etat(l) === 'REJETE');
export const MOTIF_REFUS_DEFINITIF = 'Refusée définitivement par Odoo : annulez la ligne';

// Avancement (`statut`) : ANNULER = annulée, MODIFIER = remplacée par une modification. Les deux sont terminées.
// La nature (`statusLigne` : INITIALE / MODIFIER / ANNULATION) ne change plus (FRONTEND_PROMPT_STATUT_LIGNE_BILLET.md).
const estTermineeInterne = (l: Ligne) => l.statut === 'ANNULER' || l.statut === 'MODIFIER';
export const estTerminee = estTermineeInterne;
// Ligne de frais d'annulation (X_20) : part à Odoo avec le dossier mais reste en lecture seule
export const estLigneFrais = (l: Ligne) => l.statusLigne === 'ANNULATION';
// Envoyée à Odoo, réponse attendue : verrouillée
export const estEnAttente = (l: Ligne) => etat(l) === 'ENVOYE';

const actives = (lignes: Ligne[]) => lignes.filter((l) => !estTerminee(l));

// ─── Libellés (badges) ───

export type Ton = 'neutre' | 'info' | 'attente' | 'succes' | 'erreur';

// Lecture d'une ligne : statut × etatOdoo
export const libelleLigne = (l: Ligne): { texte: string; ton: Ton } => {
  if (l.statut === 'MODIFIER') {
    const par = l.affichage?.remplaceePar?.referenceLine;
    return { texte: par ? `Remplacée par ${par}` : 'Remplacée', ton: 'neutre' };
  }
  if (l.statut === 'ANNULER') {
    const frais = l.affichage?.annuleePar?.referenceLine;
    return { texte: frais ? `Annulée (frais : ${frais})` : 'Annulée', ton: 'neutre' };
  }
  // Flux du 10/12 : l'étape calculée par le backend fait foi quand elle est présente
  if (l.etape) {
    switch (l.etape) {
      case 'A_CONFIRMER': return { texte: 'À confirmer', ton: 'neutre' };
      case 'PRETE': return { texte: 'Confirmée, à envoyer au client', ton: 'info' };
      case 'CONFIRMATION_EN_ATTENTE': return { texte: "En attente d'Odoo", ton: 'attente' };
      case 'CONFIRMATION_A_MODIFIER': return { texte: 'À modifier (Odoo), puis renvoyer', ton: 'attente' };
      case 'CONFIRMATION_REFUSEE': return { texte: 'Refusée par Odoo, à annuler', ton: 'erreur' };
      case 'ENVOYEE_CLIENT': return { texte: "Envoyée au client, attente de son accord", ton: 'attente' };
      case 'ACCEPTEE_CLIENT': return { texte: 'Acceptée par le client, à envoyer à Odoo', ton: 'info' };
      case 'VALIDEE_ODOO': return { texte: 'Validée par Odoo, à transformer en émission', ton: 'info' };
      case 'A_EMETTRE':
        return l.statut === 'CLOTURER'
          ? etat(l) === 'REJETE'
            ? { texte: 'Achat refusé par Odoo, à annuler', ton: 'erreur' }
            : etat(l) === 'A_MODIFIER'
              ? { texte: 'Achat à modifier (Odoo)', ton: 'attente' }
              : { texte: 'Billets saisis, à émettre', ton: 'info' }
          : { texte: 'À émettre (billets à saisir)', ton: 'info' };
      case 'EMISSION_EN_ATTENTE': return { texte: "Achat en attente d'Odoo", ton: 'attente' };
      case 'EMISE': return { texte: l.emissionDirecte ? 'Émission directe' : 'Émise', ton: 'succes' };
    }
  }
  const e = etat(l);
  // Refonte : réservation → confirmation (vente Odoo) → émission (2026-12-09_REFONTE_PROCESSUS_TICKETING §3.3)
  if (l.statut === 'CREER') return { texte: 'À confirmer', ton: 'neutre' };
  if (l.statut === 'FAIT') {
    if (e === 'ENVOYE') return { texte: "En attente d'Odoo", ton: 'attente' };
    if (e === 'VALIDE') return { texte: 'Validée par Odoo', ton: 'info' };
    if (e === 'A_MODIFIER') return { texte: 'À modifier (Odoo), puis renvoyer', ton: 'attente' };
    if (e === 'REJETE') return { texte: 'Refusée par Odoo, à annuler', ton: 'erreur' };
    return { texte: 'Confirmée, à envoyer à Odoo', ton: 'info' };
  }
  if (l.statut === 'CLOTURER') {
    if (e === 'ENVOYE') return { texte: "Achat en attente d'Odoo", ton: 'attente' };
    if (e === 'VALIDE') return { texte: l.emissionDirecte ? 'Émission directe' : 'Émise', ton: 'succes' };
    if (e === 'A_MODIFIER') return { texte: 'Achat à modifier (Odoo)', ton: 'attente' };
    if (e === 'REJETE') return { texte: 'Achat refusé par Odoo, à annuler', ton: 'erreur' };
    return { texte: l.emissionDirecte ? 'À émettre (directe)' : 'À émettre', ton: 'info' };
  }
  return { texte: l.statut || '—', ton: 'neutre' };
};

// Nature d'une ligne (`statusLigne`) : ne change pas après la création
export const libelleNature = (l: Ligne): string | null => {
  const origine = l.affichage?.ligneOrigine?.referenceLine;
  switch (l.statusLigne) {
    case 'INITIALE': return 'Initiale';
    case 'MODIFIER': return origine ? `Modification · remplace ${origine}` : 'Modification';
    case 'ANNULATION': return origine ? `Frais d'annulation · annule ${origine}` : "Frais d'annulation";
    default: return null; // anciennes valeurs (ex. ANNULER) : rien à afficher
  }
};

// Libellés des filtres (nature / avancement) pour les listes de lignes
export const LIBELLE_NATURE: Record<string, string> = {
  INITIALE: 'Initiale', MODIFIER: 'Modification', ANNULATION: "Frais d'annulation",
};

// Lecture du dossier : statut × etatOdoo
export const libelleDossier = (entete: Entete): { texte: string; ton: Ton } => {
  const e = entete?.etatOdoo ?? 'AUCUN';
  switch (entete?.statut) {
    case 'ANNULER':
      return { texte: 'Annulé', ton: 'neutre' };
    case 'CREER':
      if (e === 'ENVOYE') return { texte: "Vente en attente d'Odoo", ton: 'attente' };
      if (e === 'REJETE') return { texte: 'Vente refusée par Odoo, à annuler', ton: 'erreur' };
      if (e === 'A_MODIFIER') return { texte: 'Vente à modifier (Odoo)', ton: 'attente' };
      return { texte: 'En cours', ton: 'info' };
    case 'BC_CLIENT_A_APPROUVER':
      if (e === 'ENVOYE') return { texte: "Achat en attente d'Odoo", ton: 'attente' };
      if (e === 'VALIDE') return { texte: 'Vente validée', ton: 'succes' };
      if (e === 'REJETE') return { texte: 'Achat refusé par Odoo, à annuler', ton: 'erreur' };
      if (e === 'A_MODIFIER') return { texte: 'Achat à modifier (Odoo)', ton: 'attente' };
      return { texte: 'Numéros à saisir ou à émettre', ton: 'info' };
    case 'BILLET_EMIS':
      return { texte: 'Billet émis', ton: 'succes' };
    case 'FACTURE_EMISE':
      return { texte: 'Facture émise', ton: 'succes' };
    case 'FACTURE_REGLEE':
      return { texte: 'Facture réglée', ton: 'succes' };
    default:
      return { texte: entete?.statut || '—', ton: 'neutre' };
  }
};

// « 1 vente rejetée · 1 vente en attente d'Odoo · 1 émise » : compteurs non nuls seulement
const LIBELLES_RESUME: [keyof ResumeLignes, string, string][] = [
  ['venteRejetee', 'vente refusée par Odoo, à annuler', 'ventes refusées par Odoo, à annuler'],
  ['achatRejete', 'achat refusé par Odoo, à annuler', 'achats refusés par Odoo, à annuler'],
  ['venteAModifier', 'vente à modifier (Odoo)', 'ventes à modifier (Odoo)'],
  ['achatAModifier', 'achat à modifier (Odoo)', 'achats à modifier (Odoo)'],
  ['aReserver', 'à réserver', 'à réserver'],
  ['aApprouver', 'à confirmer', 'à confirmer'],
  ['venteEnAttente', "vente en attente d'Odoo", "ventes en attente d'Odoo"],
  ['aSaisir', 'numéros à saisir', 'numéros à saisir'],
  ['aEmettre', 'à émettre', 'à émettre'],
  ['achatEnAttente', "achat en attente d'Odoo", "achats en attente d'Odoo"],
  ['emises', 'émise', 'émises'],
  ['annulees', 'annulée', 'annulées'],
  ['remplacees', 'remplacée', 'remplacées'],
];

export const texteResumeLignes = (resume?: ResumeLignes | null): string =>
  resume
    ? LIBELLES_RESUME.filter(([cle]) => (resume[cle] ?? 0) > 0)
        .map(([cle, un, plusieurs]) => `${resume[cle]} ${(resume[cle] ?? 0) > 1 ? plusieurs : un}`)
        .join(' · ')
    : '';

// « A_10 (à réserver), B_10 (à réserver) »
const listeLignes = (lignes: Ligne[]) =>
  lignes.map((l) => `${l.referenceLine || '?'} (${libelleLigne(l).texte.toLowerCase()})`).join(', ');

// ─── Dossier ───

// Confirmer (envoi des ventes des lignes cochées) : au moins une ligne réservée prête, ou refusée à reconfirmer.
// Confirmation partielle : les autres lignes peuvent rester à réserver (refonte §4.1).
export const motifBlocageApprouver = (entete: Entete, lignes: Ligne[]): string | null => {
  if (entete?.statut === 'ANNULER') return 'Le dossier est annulé';
  const a = actives(lignes);
  if (!a.some((l) => motifRefusConfirmation(entete, l) === null)) {
    if (a.some((l) => l.etape === 'ENVOYEE_CLIENT')) return "En attente de l'accord du client (bouton « Accord du client » de la réservation)";
    if (a.some((l) => l.etape === 'PRETE')) return "Envoyez d'abord les lignes au client (bouton « Envoyer au client » de la réservation)";
    if (a.some((l) => l.statut === 'FAIT' && estEnAttente(l))) return "Confirmation en attente de la réponse d'Odoo";
    if (a.some((l) => l.statut === 'CREER')) return "Confirmez d'abord une ligne (bouton « Confirmer » de la ligne)";
    if (a.some(estRefuseeOdoo)) return 'Lignes refusées définitivement par Odoo : annulez-les';
    return 'Aucune ligne à confirmer';
  }
  return null;
};

/** Raison pour laquelle une ligne ne peut pas être cochée pour la confirmation (null = possible) */
export const motifRefusConfirmation = (entete: Entete, l: Ligne): string | null => {
  if (entete?.statut === 'ANNULER') return 'Le dossier est annulé';
  if (estTerminee(l)) return 'Ligne annulée ou remplacée';
  if (l.emiseAilleurs) return 'Déjà émise par une autre réservation';
  if (l.etape) {
    // Ordre du 2026-12-11 : Odoo seulement après l'accord du client (ou renvoi d'une vente refusée)
    if (l.etape === 'ACCEPTEE_CLIENT' || l.etape === 'CONFIRMATION_A_MODIFIER') return null;
    if (l.etape === 'CONFIRMATION_REFUSEE') return MOTIF_REFUS_DEFINITIF;
    if (l.etape === 'A_CONFIRMER') return "Cliquez d'abord sur « Confirmer » dans la ligne";
    if (l.etape === 'PRETE') return "Envoyez d'abord la ligne au client";
    if (l.etape === 'ENVOYEE_CLIENT') return "En attente de l'accord du client";
    if (l.etape === 'CONFIRMATION_EN_ATTENTE') return "Confirmation en attente d'Odoo";
    return 'Déjà envoyée à Odoo';
  }
  if (l.statut === 'CREER') return "Cliquez d'abord sur « Confirmer » dans la ligne";
  if (etat(l) === 'REJETE') return MOTIF_REFUS_DEFINITIF;
  if (l.statut === 'FAIT' && aEnvoyer(l)) return null;
  if (l.statut === 'FAIT' && estEnAttente(l)) return "Confirmation en attente d'Odoo";
  return 'Déjà confirmée';
};

// Émettre (envoi des achats) : émission PARTIELLE (refonte §4.3) — partent les lignes confirmées dont les
// numéros sont saisis (CLOTURER) et pas encore validées ; les autres sont ignorées.
export const motifBlocageEmettre = (entete: Entete, lignes: Ligne[]): string | null => {
  if (entete?.statut === 'ANNULER') return 'Le dossier est annulé';
  const a = actives(lignes);
  if (a.length === 0) return 'Le dossier ne contient aucune ligne active';
  const cloturees = a.filter((l) => l.statut === 'CLOTURER');
  if (cloturees.some(aEnvoyer)) return null;
  if (cloturees.some(estEnAttente)) return "Achat en attente de la réponse d'Odoo";
  if (cloturees.some(estRefuseeOdoo)) return "Achat refusé définitivement par Odoo : annulez la ligne";
  const aSaisir = a.filter((l) => l.statut === 'FAIT' && etat(l) === 'VALIDE' && (!l.etape || l.etape === 'A_EMETTRE'));
  if (aSaisir.length) return `Saisissez les numéros de billet des lignes confirmées : ${listeLignes(aSaisir)}`;
  return 'Aucune ligne à émettre (transformez en émission et saisissez les billets d’abord)';
};

// Message de confirmation avant une modification ou une annulation (null : dossier CREER, rien à dire)
export const messageRenvoiOdoo = (entete: Entete): string | null =>
  !entete?.statut || entete.statut === 'CREER'
    ? null
    : 'Après cette modification, la ligne repart à « Confirmée » : renvoyez-la au client, notez son accord, puis envoyez-la à Odoo.';

// ─── Ligne ───

// Dossier annulé, ligne annulée ou remplacée, ligne de frais, ou ligne en attente d'Odoo : aucun bouton
export const estLectureSeule = (entete: Entete, l: Ligne) =>
  entete?.statut === 'ANNULER' || estTerminee(l) || estLigneFrais(l) || estEnAttente(l);

// Réserver (CREER) ou mettre à jour la réservation (FAIT, y compris « à modifier » ou déjà validée ;
// jamais une ligne refusée définitivement, qui ne peut plus qu'être annulée)
export const peutReserver = (entete: Entete, l: Ligne) =>
  !estLectureSeule(entete, l) && !estRefuseeOdoo(l) && (l.statut === 'CREER' || l.statut === 'FAIT');
/** Étapes où « Modifier » met à jour la ligne sur place (flux 10/12 §3) ; elle repart à « Confirmée » */
const ETAPES_MODIFIABLES = ['PRETE', 'CONFIRMATION_A_MODIFIER', 'VALIDEE_ODOO', 'ENVOYEE_CLIENT', 'ACCEPTEE_CLIENT'];
export const peutMettreAJourResa = (entete: Entete, l: Ligne) => {
  if (estLectureSeule(entete, l) || estRefuseeOdoo(l)) return false;
  if (l.etape) return ETAPES_MODIFIABLES.includes(l.etape) || (l.etape === 'A_EMETTRE' && l.statut === 'FAIT');
  return l.statut === 'FAIT';
};
// Saisie des numéros de billet : après validation de la vente de la ligne, ou pour corriger un achat pas validé
export const peutSaisirNumeros = (entete: Entete, l: Ligne) =>
  !estLectureSeule(entete, l) && !estRefuseeOdoo(l) &&
  // Flux 10/12 §7 : seulement après « Transformer en émission » (sinon 409 LIGNE_NON_A_EMETTRE)
  (l.etape ? l.etape === 'A_EMETTRE' : true) &&
  ((l.statut === 'FAIT' && etat(l) === 'VALIDE') || (l.statut === 'CLOTURER' && etat(l) !== 'VALIDE'));
// Émission directe (FRONTEND_PROMPT_EMISSION_DIRECTE_PAR_LIGNE.md §1) : numéros saisis et achat pas encore
// envoyé ni validé. Renvoie la raison du refus, ou null si la ligne peut être (dé)marquée.
export const motifRefusEmissionDirecte = (entete: Entete, l: Ligne): string | null => {
  if (entete?.statut === 'ANNULER') return 'Le dossier est annulé';
  if (estTerminee(l)) return 'Ligne annulée ou remplacée';
  if (estLigneFrais(l)) return "Ligne de frais d'annulation";
  if (l.statut !== 'CLOTURER') return "Saisissez d'abord les numéros de billet";
  if (estEnAttente(l)) return "Achat en attente d'Odoo";
  if (estRefuseeOdoo(l)) return MOTIF_REFUS_DEFINITIF;
  if (etat(l) === 'VALIDE') return 'Ligne déjà émise';
  return null;
};

// Reprogrammation (lignes A_30 et frais) : seulement un billet émis (flux 10/12 §8, sinon 409 LIGNE_NON_EMISE)
export const peutReprogrammer = (entete: Entete, l: Ligne) =>
  !estLectureSeule(entete, l) && !estRefuseeOdoo(l) && (l.etape ? l.etape === 'EMISE' : true);
export const peutAnnuler = (entete: Entete, l: Ligne) => !estLectureSeule(entete, l);

/** Statut d'une facture ou d'un avoir Odoo (2026-12-10_FACTURE_PAR_EMISSION_REPONSE §2) */
export const libelleFacture = (f: { type?: string; statut?: string } | null | undefined): { texte: string; ton: Ton } | null => {
  if (!f) return null;
  const nom = f.type === 'AVOIR' ? 'Avoir' : 'Facture';
  switch (f.statut) {
    case 'EMISE': return { texte: `${nom} émis${f.type === 'AVOIR' ? '' : 'e'}`, ton: 'info' };
    case 'PARTIELLEMENT_REGLEE': return { texte: `${nom} partiellement réglé${f.type === 'AVOIR' ? '' : 'e'}`, ton: 'attente' };
    case 'REGLEE': return { texte: `${nom} réglé${f.type === 'AVOIR' ? '' : 'e'}`, ton: 'succes' };
    default: return { texte: `${nom} ${f.statut ?? ''}`.trim(), ton: 'neutre' };
  }
};

export const CLASSES_TON: Record<Ton, string> = {
  neutre: 'bg-slate-100 text-slate-600 border-slate-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  attente: 'bg-amber-50 text-amber-700 border-amber-200',
  succes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  erreur: 'bg-red-50 text-red-700 border-red-200',
};
