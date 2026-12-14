import { describe, expect, it } from 'vitest';
import { combinerLectures, dateMrz, delivranceDeduite, extraireLignesMrz, lectureConfirmee, lireMrz, nettoyerLigne1, numeroAmbigu, nationaliteDepuisCode, typeSelonAge } from './mrz';

// Spécimen malagasy (chiffres de contrôle calculés selon l'OACI Doc 9303)
const L1 = 'P<MDGRAKOTO<<HERY<JEAN<<<<<<<<<<<<<<<<<<<<<<';
const L2 = 'MG12345670MDG9005123M3101012<<<<<<<<<<<<<<02';

describe('lireMrz', () => {
  it('lit le spécimen et remplit la fiche', () => {
    const l = lireMrz(`REPUBLIQUE\nPASSPORT\n${L1}\n${L2}\n`, new Date(2026, 11, 20));
    expect(l?.valide).toBe(true);
    expect(l?.fiche).toMatchObject({
      nom: 'RAKOTO', prenom: 'Hery Jean', numeroPasseport: 'MG1234567',
      dateNaissance: '1990-05-12', dateExpiration: '2031-01-01', typePassager: 'ADULTE', nationalite: 'Malagasy',
    });
    expect(l?.aVerifier).toEqual(['numeroPasseport', 'dateDelivrance']); // MG… : G / 6 possible ; délivrance déduite
  });

  it('tolère espaces, chevrons « « » et fin de ligne tronquée', () => {
    const bruit1 = 'P<MDGRAKOTO << HERY<JEAN<<<<<<<KK<<<';
    const bruit2 = 'MG12345670MDG9005123M3101012«<<<<<<<<<<<<<02';
    const l = lireMrz(`${bruit1}\n${bruit2}`);
    expect(l?.fiche.nom).toBe('RAKOTO');
    expect(l?.fiche.numeroPasseport).toBe('MG1234567');
    expect(l?.valide).toBe(true);
  });

  it('signale un champ dont le chiffre de contrôle est faux', () => {
    const l = lireMrz(`${L1}\n${L2.replace('MG12345670', 'MG12345671')}`);
    expect(l?.aVerifier).toContain('numeroPasseport');
    expect(l?.valide).toBe(false);
  });

  it('remplissage lu comme des lettres (« <K<K<KLLLL ») : ignoré dans les prénoms', () => {
    const l = lireMrz(`P<MDGRAKOTO<<HERY<JEAN<K<K<KLLLLLLLLLLLLKLLLLLLL\n${L2}`);
    expect(l?.fiche.prenom).toBe('Hery Jean');
    const l2 = lireMrz(`P<MDGRAKOTO<<HERY<JEAN<<<<<LLLLLLLLLLLLLLLLLL\n${L2}`);
    expect(l2?.fiche.prenom).toBe('Hery Jean');
  });

  it('chevrons lus « K » dans le séparateur et le numéro personnel (texte réel de l’OCR)', () => {
    const l = lireMrz('P<MDGRAKOTO<K<HERY<JEAN<<K<LLLLLLLLLLLLLLLLLLLL\nMG12345670MDG9005123M3101012<<<<<<<K<K<K<K<<K<K02');
    expect(l?.valide).toBe(true);
    expect(l?.fiche).toMatchObject({ nom: 'RAKOTO', prenom: 'Hery Jean', numeroPasseport: 'MG1234567' });
    const l2 = lireMrz('P<MDGRAKOTO<K<HERY<KJEAN<K<K<LLLLLLLLLLLLLLLLLLLL\nMG12345670MDG9005123M3101012<<<<<K<K<K<K<L<L<L<L<<02');
    expect(l2?.valide).toBe(true);
    expect(l2?.fiche.nom).toBe('RAKOTO');
  });

  it('caractère parasite en début de ligne 2', () => {
    const l = lireMrz(`${L1}\nI${L2}`);
    expect(l?.valide).toBe(true);
    expect(l?.fiche.numeroPasseport).toBe('MG1234567');
  });

  it('garde les noms composés et les prénoms en L, K, E', () => {
    expect(nettoyerLigne1('P<FRADE<LA<CROIX<<MICHEL<ELLE<<<<<<<<<<<<<<<<<<<<')).toBe(
      'P<FRADE<LA<CROIX<<MICHEL<ELLE'.padEnd(44, '<'));
  });

  it('rien de lisible : null', () => {
    expect(lireMrz('photo floue\nsans bande')).toBeNull();
    expect(extraireLignesMrz('')).toBeNull();
  });
});

describe('outils', () => {
  it('dates', () => {
    expect(dateMrz('900512', 'naissance', new Date(2026, 0, 1))).toBe('1990-05-12');
    expect(dateMrz('150512', 'naissance', new Date(2026, 0, 1))).toBe('2015-05-12');
    expect(dateMrz('310101', 'expiration')).toBe('2031-01-01');
    expect(dateMrz('991340', 'expiration')).toBe('');
  });
  it('nationalité', () => {
    expect(nationaliteDepuisCode('MDG')).toBe('Malagasy');
    expect(nationaliteDepuisCode('D<<')).toBe('Allemande');
  });
  it("type selon l'âge au vol", () => {
    const vol = new Date(2026, 11, 20);
    expect(typeSelonAge('2025-06-01', vol)).toBe('BEBE');
    expect(typeSelonAge('2016-12-21', vol)).toBe('ENFANT');
    expect(typeSelonAge('2014-12-20', vol)).toBe('ADULTE');
  });
});

describe('combinerLectures', () => {
  const bonne = lireMrz(`${L1}\n${L2}`)!;
  const numeroFaux = lireMrz(`${L1}\n${L2.replace('MG12345670', 'MG12845670')}`)!;
  const prenomFaux = lireMrz(`P<MDGRAKOTO<<HFRY<JEAN<<<<<<<<<<<<<<<<<<<<<<\n${L2}`)!;

  it('garde le n° dont le chiffre de contrôle est juste', () => {
    const c = combinerLectures([numeroFaux, bonne]);
    expect(c?.fiche.numeroPasseport).toBe('MG1234567');
    expect(c?.controlesFaux).not.toContain('numeroPasseport');
  });

  it('noms divergents : majorité, et à vérifier', () => {
    const c = combinerLectures([bonne, prenomFaux, bonne]);
    expect(c?.fiche.prenom).toBe('Hery Jean');
    expect(c?.aVerifier).toContain('prenom');
    expect(c?.valide).toBe(false);
  });

  it('lecture confirmée seulement avec deux lectures cohérentes et concordantes', () => {
    expect(lectureConfirmee([bonne])).toBe(false);
    expect(lectureConfirmee([bonne, prenomFaux])).toBe(false);
    expect(lectureConfirmee([bonne, prenomFaux, bonne])).toBe(true);
  });
});

describe('numeroAmbigu', () => {
  it('G / 6 à la jonction lettres-chiffres', () => {
    expect(numeroAmbigu('MG1234567')).toBe(true);
    expect(numeroAmbigu('M61234567')).toBe(true);
    expect(numeroAmbigu('A1234567')).toBe(false);
    expect(numeroAmbigu('12345678')).toBe(false);
    expect(numeroAmbigu('A1236567')).toBe(false);
  });
});

// Passeport malgache : type « PO », n° avec une lettre au milieu, numéro personnel (spécimen fictif)
const v = (c: string) => (c === '<' ? 0 : /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55);
const cd = (x: string) => String([...x].reduce((t, c, i) => t + v(c) * [7, 3, 1][i % 3], 0) % 10);
function ligne2(doc: string, naissance: string, sexe: string, expiration: string, perso: string) {
  const p = perso.padEnd(14, '<');
  const a = doc + cd(doc) + 'MDG' + naissance + cd(naissance) + sexe + expiration + cd(expiration) + p + cd(p);
  return a + cd(a.slice(0, 10) + a.slice(13, 20) + a.slice(21, 43));
}
const PO1 = 'POMDGRANDRIA<EP<RABE<<SOA<<<<<<<<<<<<<<<<<<<<<'.slice(0, 44);
const PO2 = ligne2('A12X34567', '650426', 'F', '270727', '00012345G');

describe('passeport malgache (PO)', () => {
  it('lit le type PO et le n° alphanumérique', () => {
    const l = lireMrz(`${PO1}\n${PO2}`);
    expect(l?.valide).toBe(true);
    expect(l?.propre).toBe(true);
    expect(l?.fiche).toMatchObject({ nom: 'RANDRIA EP RABE', prenom: 'Soa', numeroPasseport: 'A12X34567', nationalite: 'Malagasy' });
  });

  it('caractère parasite avant « PO » sur la ligne 1', () => {
    const l = lireMrz(`L ${PO1}\n${PO2}`);
    expect(l?.valide).toBe(true);
    expect(l?.fiche.nom).toBe('RANDRIA EP RABE');
  });

  it('début de ligne 2 perdu : dates gardées, n° à vérifier', () => {
    const l = lireMrz(`${PO1}\n${PO2.slice(2)}`);
    expect(l?.fiche).toMatchObject({ dateNaissance: '1965-04-26', dateExpiration: '2027-07-27' });
    expect(l?.aVerifier).toContain('numeroPasseport');
  });

  it('nationalité illisible sur la ligne 2 : reprise de l’État émetteur', () => {
    const l = lireMrz(`${PO1}\n${PO2.slice(0, 10)}M0G${PO2.slice(13)}`);
    expect(l?.fiche.nationalite).toBe('Malagasy');
    expect(l?.aVerifier).toContain('nationalite');
  });

  it('ligne 2 seule : n° et dates, sans nom ; les noms viennent d’une autre lecture', () => {
    const seule = lireMrz(`texte au-dessus\n${PO2}`);
    expect(seule?.fiche).toMatchObject({ numeroPasseport: 'A12X34567', dateNaissance: '1965-04-26' });
    expect(seule?.fiche.nom).toBeUndefined();
    const autre = lireMrz(`${PO1}\n${PO2.replace('A12X34567', 'A13X34567')}`)!;
    const c = combinerLectures([seule!, autre]);
    expect(c?.fiche).toMatchObject({ nom: 'RANDRIA EP RABE', numeroPasseport: 'A12X34567' });
  });

  it('chiffre parasite dans le code pays (« P<M1DG ») et ligne tronquée non « propre »', () => {
    const l = lireMrz(`PQM1DGRANDRIA<EP<RABE<<SOA<<<<<<<<<<<<<<<<<<<<\n${PO2}`.replace('PQ', 'PO'));
    expect(l?.fiche.nom).toBe('RANDRIA EP RABE');
    expect(lireMrz(`POMDGRANDRIA<EP<RABE<<SOA<<<<<<<<<\n${PO2}`)?.propre).toBe(false);
  });

  it('ligne 1 lue avec un espace (lettre perdue) : lecture non « propre »', () => {
    const l = lireMrz(`POMDGRANDRIA<EP<RABE<<S OA<<<<<<<<<<<<<<<<<<<<<\n${PO2}`);
    expect(l?.propre).toBe(false);
    expect(lireMrz(`L ${PO1}\n${PO2}`)?.propre).toBe(true);
  });

  it('ligne 1 corrigée (« <K< ») : lecture non « propre »', () => {
    const l = lireMrz(`POMDGRANDRIA<EP<RABE<K<SOA<<<<<<<<<<<<<<<<<<<\n${PO2}`);
    expect(l?.propre).toBe(false);
  });
});

describe('sexe et date de délivrance', () => {
  it('sexe lu dans la bande, délivrance déduite (passeport malgache), à vérifier', () => {
    const l = lireMrz(`${PO1}\n${PO2}`);
    expect(l?.fiche).toMatchObject({ sexe: 'F', dateExpiration: '2027-07-27', dateDelivrance: '2022-07-28' });
    expect(l?.aVerifier).toEqual(['dateDelivrance']);
    expect(l?.valide).toBe(true);
    const c = combinerLectures([l!, l!]);
    expect(c?.fiche.dateDelivrance).toBe('2022-07-28');
    expect(c?.valide).toBe(true);
  });

  it('règle des 5 ans moins un jour, seulement pour Madagascar', () => {
    expect(delivranceDeduite('2030-05-04', 'MDG')).toBe('2025-05-05');
    expect(delivranceDeduite('2029-12-04', 'MDG')).toBe('2024-12-05');
    expect(delivranceDeduite('2028-03-01', 'MDG')).toBe('2023-03-02');
    expect(delivranceDeduite('2030-05-04', 'FRA')).toBe('');
    expect(delivranceDeduite('2035-09-19', 'MDG', new Date(2026, 11, 14))).toBe(''); // tomberait dans le futur
  });
});
