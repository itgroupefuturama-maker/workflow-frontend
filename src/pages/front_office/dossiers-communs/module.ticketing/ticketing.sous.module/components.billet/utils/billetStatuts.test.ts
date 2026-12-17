import { describe, expect, it } from 'vitest';
import {
  estLectureSeule,
  libelleDossier,
  libelleFacture,
  libelleLigne,
  messageRenvoiOdoo,
  motifBlocageApprouver,
  motifBlocageEmettre,
  motifRefusConfirmation,
  peutAnnuler,
  peutMettreAJourResa,
  peutReprogrammer,
  peutReserver,
  peutSaisirNumeros,
  texteResumeLignes,
} from './billetStatuts';

const ligne = (referenceLine: string, statut: string, etatOdoo = 'AUCUN', statusLigne = 'INITIALE') =>
  ({ referenceLine, statut, etatOdoo, statusLigne });

const creer = { statut: 'CREER' };

describe('Confirmer (ex-Approuver)', () => {
  it('confirmation partielle : actif dès qu\'une ligne réservée est prête, même si une autre est à réserver', () => {
    expect(motifBlocageApprouver(creer, [ligne('A_10', 'CREER'), ligne('B_10', 'FAIT')])).toBeNull();
    expect(motifBlocageApprouver(creer, [ligne('A_10', 'CREER')])).toBe("Confirmez d'abord une ligne (bouton « Confirmer » de la ligne)");
  });

  it('étape du backend : seules ACCEPTEE_CLIENT et CONFIRMATION_A_MODIFIER se cochent', () => {
    expect(motifRefusConfirmation(creer, { ...ligne('A_10', 'FAIT'), etape: 'ACCEPTEE_CLIENT' })).toBeNull();
    expect(motifRefusConfirmation(creer, { ...ligne('A_10', 'FAIT'), etape: 'PRETE' })).toBe("Envoyez d'abord la ligne au client");
    expect(motifRefusConfirmation(creer, { ...ligne('A_10', 'FAIT'), etape: 'ENVOYEE_CLIENT' })).toBe("En attente de l'accord du client");
    expect(motifRefusConfirmation(creer, { ...ligne('A_10', 'FAIT', 'A_MODIFIER'), etape: 'CONFIRMATION_A_MODIFIER' })).toBeNull();
    // Refus définitif d'Odoo (2026-12-17) : plus de renvoi
    expect(motifRefusConfirmation(creer, { ...ligne('A_10', 'FAIT', 'REJETE'), etape: 'CONFIRMATION_REFUSEE' })).toBe('Refusée définitivement par Odoo : annulez la ligne');
    expect(motifRefusConfirmation(creer, { ...ligne('A_10', 'CREER'), etape: 'A_CONFIRMER' })).not.toBeNull();
    expect(motifRefusConfirmation(creer, { ...ligne('A_10', 'FAIT'), etape: 'ACCEPTEE_CLIENT', emiseAilleurs: true })).toBe('Déjà émise par une autre réservation');
  });

  it('ignore les lignes annulées ou remplacées', () => {
    const lignes = [ligne('A_10', 'ANNULER'), ligne('A_30', 'FAIT', 'AUCUN', 'MODIFIER'), ligne('B_10', 'CLOTURER', 'VALIDE')];
    expect(motifBlocageApprouver(creer, lignes)).toBeNull();
  });

  it('actif pour renvoyer une vente à modifier, quel que soit le statut du dossier', () => {
    expect(motifBlocageApprouver({ statut: 'BC_CLIENT_A_APPROUVER' }, [ligne('A_10', 'FAIT', 'A_MODIFIER')])).toBeNull();
  });

  it('bloqué quand la seule ligne est refusée définitivement : à annuler', () => {
    expect(motifBlocageApprouver(creer, [ligne('A_10', 'FAIT', 'REJETE')])).toBe('Lignes refusées définitivement par Odoo : annulez-les');
  });

  it("bloqué quand toutes les ventes attendent Odoo ou sont validées", () => {
    expect(motifBlocageApprouver(creer, [ligne('A_10', 'FAIT', 'ENVOYE')])).toBe("Confirmation en attente de la réponse d'Odoo");
    expect(motifBlocageApprouver(creer, [ligne('A_10', 'FAIT', 'VALIDE')])).toBe('Aucune ligne à confirmer');
  });

  it('bloqué sur un dossier annulé', () => {
    expect(motifBlocageApprouver({ statut: 'ANNULER' }, [ligne('A_10', 'FAIT')])).not.toBeNull();
  });
});

describe('Émettre', () => {
  it('émission partielle : actif dès qu\'une ligne a ses numéros, même si une autre est à saisir', () => {
    expect(motifBlocageEmettre(creer, [ligne('A_10', 'CLOTURER'), ligne('A_30', 'FAIT', 'VALIDE')])).toBeNull();
    expect(motifBlocageEmettre(creer, [ligne('A_30', 'FAIT', 'VALIDE')])).toContain('numéros de billet des lignes confirmées : A_30');
  });

  it('actif quand toutes les lignes actives sont CLOTURER et une est à envoyer (ou à modifier)', () => {
    const lignes = [ligne('A_10', 'ANNULER'), ligne('A_20', 'CLOTURER', 'AUCUN', 'ANNULATION'), ligne('B_10', 'CLOTURER', 'VALIDE')];
    expect(motifBlocageEmettre({ statut: 'BC_CLIENT_A_APPROUVER' }, lignes)).toBeNull();
    expect(motifBlocageEmettre({ statut: 'BC_CLIENT_A_APPROUVER' }, [ligne('B_10', 'CLOTURER', 'A_MODIFIER')])).toBeNull();
    expect(motifBlocageEmettre({ statut: 'BC_CLIENT_A_APPROUVER' }, [ligne('B_10', 'CLOTURER', 'REJETE')])).toBe('Achat refusé définitivement par Odoo : annulez la ligne');
  });

  it('bloqué quand tous les achats attendent Odoo', () => {
    expect(motifBlocageEmettre(creer, [ligne('A_10', 'CLOTURER', 'ENVOYE')])).toBe("Achat en attente de la réponse d'Odoo");
  });
});

describe('Boutons de ligne', () => {
  const dossier = { statut: 'BC_CLIENT_A_APPROUVER' };
  const boutons = (l: ReturnType<typeof ligne>) => [
    peutReserver(dossier, l),
    peutSaisirNumeros(dossier, l),
    peutReprogrammer(dossier, l),
    peutAnnuler(dossier, l),
  ];

  it('CREER : Réserver, Modifier avec conditions, Annuler', () => {
    expect(boutons(ligne('A_10', 'CREER'))).toEqual([true, false, true, true]);
  });

  it('FAIT / AUCUN ou A_MODIFIER : pas de saisie des numéros avant validation de la vente', () => {
    expect(boutons(ligne('A_10', 'FAIT'))).toEqual([true, false, true, true]);
    expect(boutons(ligne('A_10', 'FAIT', 'A_MODIFIER'))).toEqual([true, false, true, true]);
  });

  it('REJETE (refus définitif) : seulement Annuler', () => {
    expect(boutons(ligne('A_10', 'FAIT', 'REJETE'))).toEqual([false, false, false, true]);
    expect(boutons(ligne('A_10', 'CLOTURER', 'REJETE'))).toEqual([false, false, false, true]);
    expect(peutMettreAJourResa(dossier, { ...ligne('A_10', 'FAIT', 'REJETE'), etape: 'CONFIRMATION_REFUSEE' })).toBe(false);
    expect(peutMettreAJourResa(dossier, { ...ligne('A_10', 'FAIT', 'A_MODIFIER'), etape: 'CONFIRMATION_A_MODIFIER' })).toBe(true);
  });

  it('FAIT / VALIDE : tout est possible', () => {
    expect(boutons(ligne('A_10', 'FAIT', 'VALIDE'))).toEqual([true, true, true, true]);
  });

  it('CLOTURER : correction des numéros tant que l\'achat n\'est pas validé', () => {
    expect(boutons(ligne('A_10', 'CLOTURER'))).toEqual([false, true, true, true]);
    expect(boutons(ligne('A_10', 'CLOTURER', 'A_MODIFIER'))).toEqual([false, true, true, true]);
    expect(boutons(ligne('A_10', 'CLOTURER', 'VALIDE'))).toEqual([false, false, true, true]);
    expect(peutMettreAJourResa(dossier, ligne('A_10', 'CLOTURER'))).toBe(false);
  });

  it("ligne en attente d'Odoo : verrouillée", () => {
    expect(boutons(ligne('A_10', 'FAIT', 'ENVOYE'))).toEqual([false, false, false, false]);
    expect(boutons(ligne('A_10', 'CLOTURER', 'ENVOYE'))).toEqual([false, false, false, false]);
  });

  it('lignes annulées, remplacées, de frais, ou dossier annulé : lecture seule', () => {
    expect(estLectureSeule(dossier, ligne('A_10', 'ANNULER'))).toBe(true);
    expect(estLectureSeule(dossier, ligne('A_10', 'MODIFIER'))).toBe(true);
    expect(estLectureSeule(dossier, ligne('A_20', 'FAIT', 'AUCUN', 'ANNULATION'))).toBe(true);
    expect(estLectureSeule({ statut: 'ANNULER' }, ligne('A_10', 'FAIT'))).toBe(true);
  });
});

describe('Libellés', () => {
  it('ligne : statut × etatOdoo', () => {
    expect(libelleLigne(ligne('A_10', 'FAIT', 'REJETE'))).toEqual({ texte: 'Refusée par Odoo, à annuler', ton: 'erreur' });
    expect(libelleLigne(ligne('A_10', 'FAIT', 'A_MODIFIER')).texte).toBe('À modifier (Odoo), puis renvoyer');
    expect(libelleLigne({ ...ligne('A_10', 'FAIT', 'A_MODIFIER'), etape: 'CONFIRMATION_A_MODIFIER' }).texte).toBe('À modifier (Odoo), puis renvoyer');
    expect(libelleLigne(ligne('A_10', 'CLOTURER', 'VALIDE')).texte).toBe('Émise');
    // Ligne remplacée par une modification (statut MODIFIER) : « Remplacée », plus « Annulée »
    expect(libelleLigne(ligne('A_10', 'MODIFIER')).texte).toBe('Remplacée');
  });

  it('dossier : statut × etatOdoo', () => {
    expect(libelleDossier({ statut: 'CREER', etatOdoo: 'REJETE' }).texte).toBe('Vente refusée par Odoo, à annuler');
    expect(libelleDossier({ statut: 'CREER', etatOdoo: 'A_MODIFIER' }).texte).toBe('Vente à modifier (Odoo)');
    expect(libelleDossier({ statut: 'BC_CLIENT_A_APPROUVER', etatOdoo: 'ENVOYE' }).texte).toBe("Achat en attente d'Odoo");
  });

  it('résumé : compteurs non nuls seulement', () => {
    const resume = {
      total: 4, aReserver: 0, aApprouver: 0, venteEnAttente: 1, venteRejetee: 1, aSaisir: 0,
      aEmettre: 0, achatEnAttente: 0, achatRejete: 0, emises: 2, annulees: 0, venteAModifier: 1,
    };
    expect(texteResumeLignes(resume)).toBe("1 vente refusée par Odoo, à annuler · 1 vente à modifier (Odoo) · 1 vente en attente d'Odoo · 2 émises");
  });

  it('confirmation seulement hors CREER', () => {
    expect(messageRenvoiOdoo(creer)).toBeNull();
    expect(messageRenvoiOdoo({ statut: 'FACTURE_REGLEE' })).toContain('renvoyez-la au client');
  });
});

describe('Flux du 10/12 : étapes après la validation Odoo', () => {
  const l = (etape: string, statut = 'FAIT', etatOdoo = 'VALIDE') => ({ ...ligne('A_10', statut, etatOdoo), etape });
  it('modifier sur place avant émission, reprogrammer seulement un billet émis', () => {
    expect(peutMettreAJourResa(creer, l('VALIDEE_ODOO'))).toBe(true);
    expect(peutMettreAJourResa(creer, l('ENVOYEE_CLIENT'))).toBe(true);
    expect(peutMettreAJourResa(creer, l('A_EMETTRE', 'CLOTURER', 'AUCUN'))).toBe(false);
    expect(peutReprogrammer(creer, l('ENVOYEE_CLIENT'))).toBe(false);
    expect(peutReprogrammer(creer, l('EMISE', 'CLOTURER'))).toBe(true);
  });
  it('numéros de billet seulement après « Transformer en émission »', () => {
    expect(peutSaisirNumeros(creer, l('VALIDEE_ODOO'))).toBe(false);
    expect(peutSaisirNumeros(creer, l('A_EMETTRE'))).toBe(true);
  });
  it('libellés des nouvelles étapes', () => {
    expect(libelleLigne(l('PRETE')).texte).toBe('Confirmée, à envoyer au client');
    expect(libelleLigne(l('ENVOYEE_CLIENT')).texte).toBe("Envoyée au client, attente de son accord");
    expect(libelleLigne(l('ACCEPTEE_CLIENT')).texte).toBe('Acceptée par le client, à envoyer à Odoo');
    expect(libelleLigne(l('VALIDEE_ODOO')).texte).toBe('Validée par Odoo, à transformer en émission');
  });
});

describe('Facture Odoo (une par émission)', () => {
  it('libellés facture et avoir', () => {
    expect(libelleFacture({ type: 'FACTURE', statut: 'EMISE' })).toEqual({ texte: 'Facture émise', ton: 'info' });
    expect(libelleFacture({ type: 'FACTURE', statut: 'PARTIELLEMENT_REGLEE' })?.texte).toBe('Facture partiellement réglée');
    expect(libelleFacture({ type: 'AVOIR', statut: 'REGLEE' })?.texte).toBe('Avoir réglé');
    expect(libelleFacture(null)).toBeNull();
  });
});
