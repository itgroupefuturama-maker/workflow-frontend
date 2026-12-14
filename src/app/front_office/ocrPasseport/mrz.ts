// Bande MRZ d'un passeport (2 lignes de 44 caractères, format TD3) → fiche passager du devis.
// Le texte vient de l'OCR (lirePasseport.ts) ; les chiffres de contrôle de la bande disent quels champs sont sûrs.
import { parse, states, type FieldName, type ParseResult } from 'mrz';
import type { FichePasseportSaisie } from '../fichePasseport';

type ChampFiche = keyof FichePasseportSaisie;

export interface LectureMrz {
  /** Champs lus (les autres restent à saisir) */
  fiche: Partial<FichePasseportSaisie>;
  /** Champs à vérifier par l'agent (contrôle faux, ou confusion G / 6 possible sur le n°) */
  aVerifier: ChampFiche[];
  /** Champs dont le chiffre de contrôle est faux (sert au vote entre lectures) */
  controlesFaux?: ChampFiche[];
  /** Ligne 1 lue sans rien à corriger (noms sûrs) : avec une ligne 2 cohérente, la lecture suffit */
  propre?: boolean;
  /** Toute la bande est cohérente (tous les chiffres de contrôle justes) */
  valide: boolean;
  lignes: [string, string];
}

const LONGUEUR = 44;

/** Ligne OCR nettoyée : majuscules, sans espaces, « « » et autres variantes du chevron ramenées à « < » */
const nettoyer = (l: string) => l.toUpperCase().replace(/[«‹([{]/g, '<').replace(/\s+/g, '').replace(/[^A-Z0-9<]/g, '');

/** Jeton qui n'est pas un nom : chevron lu comme une lettre (« K », « L »), suite « KL », « LLLL », ou lettre triplée */
const estRemplissage = (t: string) => t.length === 1 || (/^[KL]+$/.test(t) && t.length >= 2) || /(.)\1\1/.test(t);

/**
 * Ligne 1 : les noms s'arrêtent au premier jeton de remplissage. L'OCR lit souvent les chevrons de fin comme
 * « <K<K<KLLLL » ; tout ce qui suit est ramené à des chevrons.
 */
export function nettoyerLigne1(l: string): string {
  const entete = l.slice(0, 5);
  // « RAKOTO<K<HERY » : chevron du séparateur lu comme une lettre isolée
  const noms0 = l.slice(5).replace(/<[KL](?=<)/g, '<<');
  const [nom = '', ...reste] = noms0.split('<<');
  const garder = (jetons: string[]) => {
    const out: string[] = [];
    for (const t of jetons) {
      if (!t) continue;
      if (estRemplissage(t)) break;
      out.push(t);
    }
    return out;
  };
  const noms = garder(nom.split('<'));
  const prenoms = noms.length ? garder(reste.join('<<').split('<')) : [];
  const ligne = `${entete}${noms.join('<')}<<${prenoms.join('<')}`;
  return ligne.length >= LONGUEUR ? ligne.slice(0, LONGUEUR) : ligne + '<'.repeat(LONGUEUR - ligne.length);
}

const ajuster = (l: string) => (l.length >= LONGUEUR ? l.slice(0, LONGUEUR) : l + '<'.repeat(LONGUEUR - l.length));

/**
 * Ligne 2 : 28 premiers caractères (n°, nationalité, dates), numéro personnel (14), puis 2 chiffres de contrôle.
 * L'OCR ajoute ou lit de travers des chevrons dans le numéro personnel : un « K » ou « L » collé à un chevron y est
 * un chevron, et la zone est ramenée à 14 caractères.
 */
const valeurMrz = (c: string) => (c === '<' ? 0 : /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55);
const chiffreControle = (s: string) => String([...s].reduce((t, c, i) => t + valeurMrz(c) * [7, 3, 1][i % 3], 0) % 10);
/** N°, naissance et expiration de la ligne 2 cohérents avec leurs chiffres de contrôle */
const ligne2Coherente = (l: string) =>
  chiffreControle(l.slice(0, 9)) === l[9] && chiffreControle(l.slice(13, 19)) === l[19] && chiffreControle(l.slice(21, 27)) === l[27];

/** Bloc fixe de la ligne 2 : nationalité (3), naissance + contrôle (7), sexe, expiration + contrôle (7) */
const BLOC_LIGNE2 = /[A-Z<0-9]{3}\d{7}[MFX<]\d{7}/;

export function nettoyerLigne2(l: string): string {
  if (l.length < 32) return ajuster(l);
  // Début de ligne abîmé (caractères en trop, ou premiers caractères perdus) : on recale la ligne sur le bloc
  // nationalité-dates, toujours en position 10. Un n° tronqué devient « <<2X19591 » : contrôle faux, à vérifier.
  const bloc = BLOC_LIGNE2.exec(l);
  if (bloc && bloc.index !== 10 && !ligne2Coherente(l)) {
    const recalee = bloc.index > 10 ? l.slice(bloc.index - 10) : '<'.repeat(10 - bloc.index) + l;
    if (ligne2Coherente(recalee) || bloc.index < 10 || recalee.length >= 40) l = recalee;
  }
  // Caractère parasite avant la ligne (« IMG2899… ») : le bon départ est celui où les contrôles tombent juste
  for (let k = 1; k <= Math.min(3, l.length - 44); k++) {
    if (!ligne2Coherente(l) && ligne2Coherente(l.slice(k))) { l = l.slice(k); break; }
  }
  const debut = l.slice(0, 28);
  const fin = l.slice(-2);
  let perso = l.slice(28, -2);
  if ((perso.match(/</g)?.length ?? 0) >= 3) {
    perso = perso.replace(/[KL](?=<)|(?<=<)[KL]/g, '<');
    const valeur = perso.replace(/<+$/, '');
    perso = valeur.length <= 14 ? valeur.padEnd(14, '<') : perso;
  }
  if (perso.length !== 14) perso = perso.length > 14 ? perso.slice(0, 14) : perso.padEnd(14, '<');
  return debut + perso + fin;
}

/**
 * Cherche les 2 lignes de la bande dans le texte OCR. La 1re commence par « P » ; la 2de la suit.
 * Renvoie null si rien ne ressemble à une bande de passeport.
 */
export function extraireLignesMrz(texte: string): [string, string] | null {
  const lignes = texte.split(/\r?\n/).map(nettoyer).filter((l) => l.length >= 30);
  for (let i = lignes.length - 2; i >= 0; i--) {
    const l1 = lignes[i];
    const l2 = lignes[i + 1];
    // Caractère parasite avant le « P » (« LPOMDG… ») ; chiffre parasite dans le code pays (« P<M1DG… »)
    let l1b = l1.replace(/^(.{0,3}?P[A-Z<])([A-Z]{0,2})\d([A-Z]{1,3})/, (m, p, a, b) => ((states as Record<string, string>)[(a + b).slice(0, 3)] ? p + a + b : m));
    const debut = l1b.search(/P[A-Z<][A-Z<]{3}/);
    if (debut < 0 || debut > 3 || (l1b.match(/</g)?.length ?? 0) < 3) continue;
    l1b = l1b.slice(debut);
    if (l2.length < 36 || l2.length > 54 || !BLOC_LIGNE2.test(l2)) continue;
    return [nettoyerLigne1(l1b), nettoyerLigne2(l2)];
  }
  // Ligne 2 seule (ligne 1 hors de l'image ou illisible) : n°, dates et nationalité restent utiles si elle est
  // cohérente ; les noms viendront d'une autre lecture
  for (const l of lignes) {
    const l2 = nettoyerLigne2(l);
    if (l.length >= 40 && ligne2Coherente(l2)) return [LIGNE1_VIDE, l2];
  }
  return null;
}

/** Ligne 1 de remplacement quand seule la ligne 2 est lue (pas de nom) */
const LIGNE1_VIDE = 'P<' + '<'.repeat(42);

const NATIONALITES: Record<string, string> = {
  MDG: 'Malagasy', FRA: 'Française', COM: 'Comorienne', MUS: 'Mauricienne', SYC: 'Seychelloise', ZAF: 'Sud-africaine',
  MOZ: 'Mozambicaine', KEN: 'Kényane', TZA: 'Tanzanienne', ETH: 'Éthiopienne', CHN: 'Chinoise', IND: 'Indienne',
  PAK: 'Pakistanaise', JPN: 'Japonaise', THA: 'Thaïlandaise', TUR: 'Turque', ARE: 'Émirienne', LBN: 'Libanaise',
  USA: 'Américaine', CAN: 'Canadienne', GBR: 'Britannique', D: 'Allemande', ITA: 'Italienne', ESP: 'Espagnole',
  BEL: 'Belge', CHE: 'Suisse', NLD: 'Néerlandaise', PRT: 'Portugaise', SEN: 'Sénégalaise', CIV: 'Ivoirienne',
  MAR: 'Marocaine', TUN: 'Tunisienne', DZA: 'Algérienne', EGY: 'Égyptienne', RUS: 'Russe', BRA: 'Brésilienne',
};

/** Code pays de la bande (« MDG », « D<< ») → nationalité affichée */
export function nationaliteDepuisCode(code?: string | null): string {
  const c = (code ?? '').replace(/</g, '');
  if (!c) return '';
  return NATIONALITES[c] ?? (states as Record<string, string>)[c] ?? c;
}

/** AAMMJJ → AAAA-MM-JJ. Naissance : siècle passé si l'année serait dans le futur ; expiration : 20AA */
export function dateMrz(aammjj: string | null | undefined, sorte: 'naissance' | 'expiration', reference = new Date()): string {
  if (!aammjj || !/^\d{6}$/.test(aammjj)) return '';
  const aa = Number(aammjj.slice(0, 2));
  const mm = aammjj.slice(2, 4);
  const jj = aammjj.slice(4, 6);
  if (Number(mm) < 1 || Number(mm) > 12 || Number(jj) < 1 || Number(jj) > 31) return '';
  const siecle = sorte === 'expiration' ? 2000 : aa > reference.getFullYear() % 100 ? 1900 : 2000;
  return `${siecle + aa}-${mm}-${jj}`;
}

/** Type de passager selon l'âge le jour du vol : bébé < 2 ans, enfant < 12 ans, adulte ensuite */
export function typeSelonAge(dateNaissance: string, jourDuVol = new Date()): string {
  const n = new Date(`${dateNaissance}T00:00:00`);
  if (Number.isNaN(n.getTime())) return '';
  let age = jourDuVol.getFullYear() - n.getFullYear();
  const anniv = new Date(n);
  anniv.setFullYear(jourDuVol.getFullYear());
  if (jourDuVol < anniv) age -= 1;
  if (age < 0) return '';
  return age < 2 ? 'BEBE' : age < 12 ? 'ENFANT' : 'ADULTE';
}

const CHAMP_DE: Partial<Record<FieldName, ChampFiche>> = {
  lastName: 'nom', firstName: 'prenom',
  documentNumber: 'numeroPasseport', documentNumberCheckDigit: 'numeroPasseport',
  birthDate: 'dateNaissance', birthDateCheckDigit: 'dateNaissance',
  expirationDate: 'dateExpiration', expirationDateCheckDigit: 'dateExpiration',
  nationality: 'nationalite',
};

/**
 * « G » et « 6 » ont la même valeur dans le calcul du chiffre de contrôle : une confusion de l'OCR entre les deux
 * passe inaperçue. On la signale là où elle est plausible, à la jonction lettres / chiffres (« MG28… » / « M628… »).
 */
export function numeroAmbigu(numero: string): boolean {
  const prefixe = numero.match(/^[A-Z]*/)?.[0] ?? '';
  const suivant = numero.charAt(prefixe.length);
  return suivant === '6' && prefixe.length > 0 || prefixe.length >= 2 && prefixe.endsWith('G') && /\d/.test(suivant);
}

/**
 * Date de délivrance : absente de la bande. Passeport malgache : valable 5 ans, l'expiration tombe la veille du
 * 5e anniversaire de la délivrance (vérifié sur des passeports réels) → délivrance = expiration − 5 ans + 1 jour.
 * Autres pays : durée variable, rien n'est déduit. Toujours à vérifier par l'agent.
 */
export function delivranceDeduite(expiration: string, pays?: string | null, aujourdhui = new Date()): string {
  if ((pays ?? '').replace(/</g, '') !== 'MDG' || !/^\d{4}-\d{2}-\d{2}$/.test(expiration)) return '';
  const d = new Date(`${expiration}T12:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 5);
  d.setUTCDate(d.getUTCDate() + 1);
  // Délivrance dans le futur : la règle des 5 ans ne s'applique pas à ce passeport, on ne déduit rien
  if (d > aujourdhui) return '';
  return d.toISOString().slice(0, 10);
}

/** Sexe de la bande : M, F, ou X (« < » = non précisé) */
const sexeDepuisMrz = (c?: string | null) => {
  const v = (c ?? '').toLowerCase();
  return v === 'm' || v === 'male' ? 'M' : v === 'f' || v === 'female' ? 'F' : v === '<' || v === 'x' || v === 'nonspecified' ? 'X' : '';
};

const nomPropre = (s?: string | null) => (s ?? '').replace(/</g, ' ').replace(/\s+/g, ' ').trim();

/** Fiche depuis une bande déjà décodée */
export function ficheDepuisResultat(res: ParseResult, jourDuVol?: Date): Omit<LectureMrz, 'lignes'> & { controlesFaux: ChampFiche[] } {
  const f = res.fields;
  const fiche: Partial<FichePasseportSaisie> = {};
  const nom = nomPropre(f.lastName);
  const prenom = nomPropre(f.firstName);
  if (nom) fiche.nom = nom;
  if (prenom) fiche.prenom = prenom.split(' ').map((m) => m.charAt(0) + m.slice(1).toLowerCase()).join(' ');
  if (f.documentNumber) fiche.numeroPasseport = f.documentNumber.replace(/</g, '');
  const naissance = dateMrz(f.birthDate, 'naissance');
  if (naissance) fiche.dateNaissance = naissance;
  const expiration = dateMrz(f.expirationDate, 'expiration');
  if (expiration) fiche.dateExpiration = expiration;
  const codeConnu = (c?: string | null) => !!c && !!(states as Record<string, string>)[c.replace(/</g, '')];
  const nationalite = nationaliteDepuisCode(codeConnu(f.nationality) ? f.nationality : codeConnu(f.issuingState) ? f.issuingState : f.nationality);
  if (nationalite) fiche.nationalite = nationalite;
  if (naissance) {
    const type = typeSelonAge(naissance, jourDuVol);
    if (type) fiche.typePassager = type;
  }
  const sexe = sexeDepuisMrz(f.sex);
  if (sexe) fiche.sexe = sexe;
  const pays = codeConnu(f.issuingState) ? f.issuingState : f.nationality;
  const delivrance = expiration ? delivranceDeduite(expiration, pays) : '';
  if (delivrance) fiche.dateDelivrance = delivrance;
  const aVerifier = new Set<ChampFiche>();
  res.details.forEach((d) => {
    const champ = d.field ? CHAMP_DE[d.field] : undefined;
    if (champ && !d.valid && fiche[champ]) aVerifier.add(champ);
  });
  if (aVerifier.has('dateNaissance') && fiche.typePassager) aVerifier.add('typePassager');
  const controlesFaux = [...aVerifier];
  if (fiche.numeroPasseport && numeroAmbigu(fiche.numeroPasseport)) aVerifier.add('numeroPasseport');
  if (fiche.dateDelivrance) aVerifier.add('dateDelivrance'); // déduite, pas lue
  return { fiche, aVerifier: [...aVerifier], controlesFaux, valide: res.valid };
}

/** Texte OCR → fiche ; null si aucune bande lisible */
export function lireMrz(texte: string, jourDuVol?: Date): LectureMrz | null {
  const lignes = extraireLignesMrz(texte);
  if (!lignes) return null;
  let res: ParseResult;
  try {
    res = parse(lignes, { autocorrect: true });
  } catch {
    return null;
  }
  const lecture = ficheDepuisResultat(res, jourDuVol);
  if (!lecture.fiche.nom && !lecture.fiche.numeroPasseport) return null;
  if (lignes[0] === LIGNE1_VIDE) return { ...lecture, lignes, propre: false };
  // Ligne 1 « propre » : lue d'un seul tenant (un espace trahit une lettre perdue) et sans rien à corriger
  const brute = texte.split(/\r?\n/).find((x) => nettoyer(x).includes(lignes[0].replace(/<+$/, '')));
  const l1Brute = brute ? nettoyer(brute).replace(/^.{0,3}?(?=P[A-Z<][A-Z<]{3})/, '') : '';
  const propre = !!brute && !/\s/.test(brute.trim().replace(/^\S{1,3}\s+(?=P)/, ''))
    && l1Brute.length >= 43 && l1Brute.length <= 45 // une ligne de bande fait 44 caractères
    && /^P[A-Z<][A-Z<]{3}[A-Z]+(<[A-Z]+)*<<[A-Z]+(<[A-Z]+)*<*$/.test(l1Brute);
  return { ...lecture, lignes, propre };
}

const CHAMPS_CONTROLES: ChampFiche[] = ['numeroPasseport', 'dateNaissance', 'dateExpiration', 'nationalite'];

/** Valeur la plus fréquente (la première rencontrée en cas d'égalité) */
function plusFrequente(valeurs: string[]): string | undefined {
  const n = new Map<string, number>();
  valeurs.forEach((v) => n.set(v, (n.get(v) ?? 0) + 1));
  let meilleure: string | undefined, max = 0;
  n.forEach((c, v) => { if (c > max) { max = c; meilleure = v; } });
  return meilleure;
}

/**
 * Plusieurs lectures du même passeport (préparations d'image différentes) → une seule fiche, champ par champ :
 * - n°, dates, nationalité : une valeur dont le chiffre de contrôle est juste ; sinon la plus fréquente, à vérifier ;
 * - nom et prénom (sans chiffre de contrôle) : la valeur la plus fréquente, à vérifier si les lectures divergent ;
 * - type de passager : recalculé avec la date de naissance retenue.
 */
export function combinerLectures(lectures: LectureMrz[], jourDuVol?: Date): LectureMrz | null {
  if (!lectures.length) return null;
  const fiche: Partial<FichePasseportSaisie> = {};
  const aVerifier: ChampFiche[] = [];
  CHAMPS_CONTROLES.forEach((c) => {
    const sures = lectures.filter((l) => l.fiche[c] && !(l.controlesFaux ?? l.aVerifier).includes(c)).map((l) => l.fiche[c]!);
    const toutes = lectures.filter((l) => l.fiche[c]).map((l) => l.fiche[c]!);
    const v = plusFrequente(sures) ?? plusFrequente(toutes);
    if (!v) return;
    fiche[c] = v;
    if (!sures.length || (c === 'numeroPasseport' && numeroAmbigu(v))) aVerifier.push(c);
  });
  // Noms : de préférence ceux des lectures dont la ligne 2 est juste (même image bien lue)
  const fiables = lectures.filter((l) => l.valide);
  const avecNom = (t: LectureMrz[]) => t.filter((l) => l.fiche.nom);
  const sourceNoms = avecNom(fiables).length ? avecNom(fiables) : lectures;
  (['nom', 'prenom', 'sexe'] as const).forEach((c) => {
    const valeurs = sourceNoms.map((l) => l.fiche[c] ?? '').filter(Boolean);
    const v = plusFrequente(valeurs);
    if (!v) return;
    fiche[c] = v;
    if (new Set(valeurs).size > 1) aVerifier.push(c);
  });
  if (fiche.dateNaissance) {
    const type = typeSelonAge(fiche.dateNaissance, jourDuVol);
    if (type) fiche.typePassager = type;
    if (aVerifier.includes('dateNaissance') && type) aVerifier.push('typePassager');
  }
  // Délivrance déduite de l'expiration retenue (même règle que pour une lecture seule), toujours à vérifier
  const reference = fiables[0] ?? lectures[0];
  const delivrance = fiche.dateExpiration ? delivranceDeduite(fiche.dateExpiration, reference.lignes[0].slice(2, 5)) : '';
  if (delivrance) { fiche.dateDelivrance = delivrance; aVerifier.push('dateDelivrance'); }
  const controlesFaux = aVerifier.filter((c) => c !== 'dateDelivrance'
    && !(c === 'numeroPasseport' && fiche.numeroPasseport && numeroAmbigu(fiche.numeroPasseport)));
  return { fiche, aVerifier, controlesFaux, valide: controlesFaux.length === 0 && fiables.length > 0, lignes: reference.lignes };
}

/** Lecture sûre : bande cohérente, et noms confirmés par au moins deux lectures concordantes */
export function lectureConfirmee(lectures: LectureMrz[]): boolean {
  const fiables = lectures.filter((l) => l.valide);
  if (fiables.length < 2) return false;
  const cle = (l: LectureMrz) => `${l.fiche.nom}|${l.fiche.prenom}`;
  return fiables.some((a, i) => fiables.some((b, j) => i !== j && cle(a) === cle(b)));
}

/** On peut s'arrêter : une lecture sûre (ligne 2 cohérente et ligne 1 propre), ou deux lectures concordantes */
export function lectureSuffisante(lectures: LectureMrz[]): boolean {
  return lectures.some((l) => l.valide && l.propre) || lectureConfirmee(lectures);
}
