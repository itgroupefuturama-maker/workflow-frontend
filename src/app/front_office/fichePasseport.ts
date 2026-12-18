// Fiche passager saisie avec un passeport au devis (2026-12-11_PASSAGERS_DEVIS_ET_PRIX_ACHAT_REPONSE §1).
// Rangée sur la pièce passeport de la ligne, pas sur un bénéficiaire : possible même sur « Client à définir ».
// À la confirmation, la fiche est liée à l'identité du passager par `passeportPieceId`.
import type { PiecePasseport } from './prospectionsLignesSlice';

export const TYPES_PASSAGER_FICHE = ['ADULTE', 'ENFANT', 'BEBE', 'JEUNE', 'CONJOINT'] as const;
/** Document joint au devis : passeport (lecture automatique), CIN ou laissez-passer */
export const TYPES_DOCUMENT_FICHE = [
  { value: 'PASSEPORT', label: 'Passeport' }, { value: 'CIN', label: 'CIN' }, { value: 'LAISSE_PASSER', label: 'Laissez-passer' },
] as const;
export const libelleTypeDocument = (t?: string | null) => TYPES_DOCUMENT_FICHE.find((x) => x.value === t)?.label ?? 'Passeport';
/** Sexe tel qu'écrit sur le passeport : M, F, ou X (non précisé) */
export const SEXES_FICHE = [{ code: 'M', libelle: 'Masculin' }, { code: 'F', libelle: 'Féminin' }, { code: 'X', libelle: 'Non précisé' }] as const;

/** Saisie dans un formulaire : dates au format AAAA-MM-JJ, '' = vide */
export interface FichePasseportSaisie {
  nom: string;
  prenom: string;
  numeroPasseport: string;
  dateNaissance: string;
  dateExpiration: string;
  nationalite: string;
  typePassager: string;
  sexe: string;
  dateDelivrance: string;
  /** PASSEPORT (défaut), CIN ou LAISSE_PASSER */
  typeDocument: string;
}

export type FichePasseportPayload = { [K in keyof FichePasseportSaisie]?: string | null };

export const ficheVide = (): FichePasseportSaisie => ({
  nom: '', prenom: '', numeroPasseport: '', dateNaissance: '', dateExpiration: '', nationalite: '', typePassager: '',
  sexe: '', dateDelivrance: '', typeDocument: 'PASSEPORT',
});

const jour = (d?: string | null) => (d ? d.slice(0, 10) : '');

export const ficheDePiece = (p: PiecePasseport): FichePasseportSaisie => ({
  nom: p.nom ?? '',
  prenom: p.prenom ?? '',
  numeroPasseport: p.numeroPasseport ?? '',
  dateNaissance: jour(p.dateNaissance),
  dateExpiration: jour(p.dateExpiration),
  nationalite: p.nationalite ?? '',
  typePassager: p.typePassager ?? '',
  sexe: p.sexe ?? '',
  dateDelivrance: jour(p.dateDelivrance),
  typeDocument: p.typeDocument || 'PASSEPORT',
});

export const ficheEstVide = (f: FichePasseportSaisie) =>
  (Object.keys(f) as (keyof FichePasseportSaisie)[]).every((k) => k === 'typeDocument' || !f[k].trim());

/** Payload : champs vides envoyés à null (efface côté serveur en PATCH) */
export const versPayloadFiche = (f: FichePasseportSaisie): FichePasseportPayload => {
  const out: FichePasseportPayload = {};
  (Object.keys(f) as (keyof FichePasseportSaisie)[]).forEach((k) => {
    const v = f[k].trim();
    // Type de document (2026-12-18_DOCUMENTS_CIN_ET_LAISSEZ_PASSER_REPONSE) : PASSEPORT, CIN ou LAISSE_PASSER
    if (k === 'typeDocument') { out.typeDocument = v || 'PASSEPORT'; return; }
    out[k] = k === 'nom' && v ? v.toUpperCase() : v || null;
  });
  return out;
};

/** La pièce porte une fiche (au moins le nom ou le n° de passeport) */
export const pieceAFiche = (p: Partial<PiecePasseport>) => !!(p.nom || p.prenom || p.numeroPasseport);

export const nomFiche = (p: Partial<PiecePasseport>) =>
  [p.prenom, p.nom].filter(Boolean).join(' ') || p.numeroPasseport || p.nomOriginal || 'Passeport';

const norm = (s?: string | null) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

/**
 * Identité du bénéficiaire qui correspond à la fiche : même n° de document d'abord, sinon même nom et prénom.
 */
export function identiteCorrespondante<T extends { id: string; referenceDoc?: string | null; nom?: string | null; prenom?: string | null }>(
  piece: PiecePasseport, infos: T[],
): T | undefined {
  const num = norm(piece.numeroPasseport);
  if (num) {
    const parNumero = infos.find((i) => norm(i.referenceDoc) === num);
    if (parNumero) return parNumero;
  }
  if (!piece.nom) return undefined;
  return infos.find((i) => norm(i.nom) === norm(piece.nom) && (!piece.prenom || norm(i.prenom) === norm(piece.prenom)));
}

/** Écarts entre la fiche du devis et l'identité choisie (libellés à afficher) */
export function ecartsFiche(
  piece: PiecePasseport,
  info: { referenceDoc?: string | null; nom?: string | null; prenom?: string | null; dateValiditeDoc?: string | null; dateNaissance?: string | null },
): string[] {
  const e: string[] = [];
  if (piece.nom && norm(piece.nom) !== norm(info.nom)) e.push('nom');
  if (piece.prenom && norm(piece.prenom) !== norm(info.prenom)) e.push('prénom');
  if (piece.numeroPasseport && norm(piece.numeroPasseport) !== norm(info.referenceDoc)) e.push('n° de passeport');
  if (piece.dateExpiration && info.dateValiditeDoc && jour(piece.dateExpiration) !== jour(info.dateValiditeDoc)) e.push('expiration');
  if (piece.dateNaissance && info.dateNaissance && jour(piece.dateNaissance) !== jour(info.dateNaissance)) e.push('naissance');
  return e;
}
