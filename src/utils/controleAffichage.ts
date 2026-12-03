// src/utils/controleAffichage.ts
// Affichage commun des lignes de contrôle (page Contrôle + onglet Suivi « Évolution Client »)
// d'après FRONTEND_PROMPT_CONTROLE_BILLET.md.

import type { Controle } from '../app/front_office/parametre_controle/controleSlice';

/** Partenaire : champ prêt à afficher du backend, sinon ancien choix client (VENTE) / fournisseur ou consulat (ACHAT) */
export const libellePartenaire = (item: Controle): string =>
  item.partenaire?.libelle
  ?? (item.transaction === 'VENTE' ? item.clientFacture?.libelle : (item.fournisseur?.libelle ?? item.consulat?.nom))
  ?? '';

export const TYPE_PARTENAIRE: Record<string, string> = { CLIENT: 'Client', FOURNISSEUR: 'Fournisseur', CONSULAT: 'Consulat' };

/** Statut de paiement de la facture (ticketing) → libellé + couleur de badge */
export const STATUT_FC: Record<string, { label: string; color: string }> = {
  NON_PAYE: { label: 'Non payé', color: 'red' },
  PARTIEL: { label: 'Partiel', color: 'amber' },
  PAYE: { label: 'Payé', color: 'green' },
};

/** Types de pièces jointes du contrôle */
export const TYPE_PJ: Record<string, string> = {
  PASSEPORT: 'Passeport',
  PREUVE_CLIENT: 'Preuve devis',
  PREUVE_ACCEPTATION_CLIENT: 'Accept. client',
  PREUVE_RESA: 'Preuve résa',
  PREUVE_ACHAT: "Preuve d'achat",
  BILLET_PDF: 'E-billet',
};

// ─── En-têtes du tableau de contrôle (d'après Classeur1.xlsx) ───
// Clé = ancien nom de colonne ; `label` = en-tête lisible ; `vente` / `achat` (ou `aide`) = explication au survol.

export interface DefColonneControle {
  label: string;
  aide?: string;
  vente?: string;
  achat?: string;
}

export const COLONNES_CONTROLE: Record<string, DefColonneControle> = {
  'Date transaction': { label: 'Date validation BC', aide: 'Date de validation du bon de commande (BC)' },
  'Type': { label: 'Type', aide: 'Vente (prix client) ou Achat (prix compagnie)' },
  'Statut transaction': { label: 'Statut', aide: 'Initiale, Modifiée ou Annulée' },
  'Catégorie Prestation': { label: 'Catégorie', aide: 'Module : Ticketing, Assurance, Hôtel…' },
  'Bénéficiaire': { label: 'Bénéficiaires', aide: 'Passagers / bénéficiaires de la ligne' },
  'N° Billet': { label: 'N° billets', aide: 'Numéros de billet compagnie des passagers' },
  'N° Dos. commun': { label: 'N° dossier', aide: 'Numéro du dossier commun' },
  'N° Dos. prestation': { label: 'N° dossier en-tête', aide: "Numéro de l'en-tête de prestation (ex. DOSTIC_14_1)" },
  'Origine ligne': { label: 'Origine ligne', aide: 'Référence de la ligne (ex. A_10)' },
  'Prestation': { label: 'Prestation', aide: 'Itinéraire ou libellé de la prestation' },
  'Commentaire': { label: 'Commentaire', aide: 'N° de réservation (PNR) pour le ticketing' },
  'Partenaire': { label: 'Partenaire', vente: 'client facturé', achat: 'fournisseur' },
  'Prestataire': { label: 'Agent', aide: 'Agent responsable du dossier' },
  'Agent': { label: 'Agent', aide: 'Agent responsable du dossier' },
  'Taux Taxe': { label: 'Taux taxe', aide: 'Taux de taxe appliqué (%)' },
  'M Taxe Devise': { label: 'Taxe (devise)', aide: 'Montant de la taxe en devise' },
  'M Taxe Ariary': { label: 'Taxe (Ar)', aide: 'Montant de la taxe en Ariary' },

  'Com PU Devise': { label: 'BC PU vente (devise)', vente: 'prix de vente unitaire en devise', achat: '—' },
  'Com CU Devise': { label: 'BC PU achat (devise)', vente: '—', achat: "prix d'achat unitaire en devise" },
  'Com Devise': { label: 'BC devise', aide: 'Devise de la transaction au bon de commande' },
  'Com Taux change': { label: 'BC taux de change', aide: 'Taux de change au bon de commande (résa)' },
  'Com PU Ariary': { label: 'BC PU vente (Ar)', vente: 'prix de vente unitaire en Ariary', achat: '—' },
  'Com CU Ariary': { label: 'BC PU achat (Ar)', vente: '—', achat: "prix d'achat unitaire en Ariary" },
  'Com M Devise': { label: 'BC total (devise)', vente: 'montant total en devise', achat: '—' },
  'Com C Devise': { label: 'BC commission (devise)', vente: 'commission totale en devise', achat: '—' },
  'Com M Ariary': { label: 'BC total (Ar)', vente: 'montant total en Ariary', achat: '—' },
  'Com C Ariary': { label: 'BC commission (Ar)', vente: 'commission totale en Ariary', achat: '—' },

  'Fac PU Devise': { label: 'Facture PU vente (devise)', vente: 'prix unitaire en devise', achat: '—' },
  'Fac CU Devise': { label: 'Facture PU achat (devise)', vente: '—', achat: "prix d'achat en devise" },
  'Fac Devise': { label: 'Facture devise', aide: 'Devise de la transaction à la facture' },
  'Fac Taux change': { label: 'Facture taux de change', aide: "Taux de change à la facture (taux d'émission)" },
  'Fac PU Ariary': { label: 'Facture PU vente (Ar)', vente: 'prix de vente unitaire en Ariary', achat: '—' },
  'Fac CU Ariary': { label: 'Facture PU achat (Ar)', vente: '—', achat: "prix d'achat en Ariary" },
  'Fac M Devise': { label: 'Facture total (devise)', vente: 'montant total en devise', achat: 'montant total en devise' },
  'Fac C Devise': { label: 'Facture commission (devise)', vente: 'commission totale en devise', achat: '—' },
  'Fac M Ariary': { label: 'Facture total (Ar)', vente: 'montant total en Ariary', achat: 'montant total en Ariary' },
  'Fac C Ariary': { label: 'Facture commission (Ar)', vente: 'commission totale en Ariary', achat: '—' },

  'Durée': { label: 'Durée', aide: 'Durée du vol / de la prestation' },
  'Quantité': { label: 'Nb personnes', aide: 'Nombre de personnes' },
  'Date BC': { label: 'Date BC', aide: 'Date du bon de commande' },
  'Réf. BC': { label: 'Réf. BC', vente: 'BC client renvoyé par Odoo', achat: 'achat Odoo' },
  'Statut BC': { label: 'Statut BC', aide: 'Statut du bon de commande' },
  'Date FC': { label: 'Date facture', aide: 'Date de la facture client' },
  'Réf. FC': { label: 'Réf. facture', aide: 'Référence de la facture Odoo' },
  'Statut FC': { label: 'Statut facture', aide: 'Payé, Partiel ou Non payé' },
  'Date règlement': { label: 'Date règlement', aide: 'Date du règlement de la facture' },
  'Réf. règlement': { label: 'Réf. règlement', aide: 'Référence du règlement' },
  'Pièces jointes': { label: 'Pièces jointes', aide: 'Passeport, preuve de réservation, e-billet' },
};

/** Texte de l'info-bulle d'une colonne */
export const aideColonneControle = (col: string): string => {
  const d = COLONNES_CONTROLE[col];
  if (!d) return col;
  const lignes = [d.label];
  if (d.aide) lignes.push(d.aide);
  if (d.vente) lignes.push(`Vente : ${d.vente}`);
  if (d.achat) lignes.push(`Achat : ${d.achat}`);
  return lignes.join('\n');
};

// ─── Bénéficiaires et n° de billet de LA ligne contrôlée ───
// Le backend renvoie `passagers` (passagers de la ligne contrôlée + n° de billet, sur VENTE et ACHAT).
// Secours pour un ancien backend sans ce champ : filtre des billets par billetLigneId et reprise des
// passagers de l'ACHAT pour la VENTE (si l'ACHAT est sur la même page).

const sourceBeneficiaires = (item: Controle, liste: Controle[]) => {
  if (item.clientBeneficiaire?.length) return item.clientBeneficiaire;
  if (!item.ligneId) return [];
  return liste.find((c) => c.ligneId === item.ligneId && c.clientBeneficiaire?.length)?.clientBeneficiaire ?? [];
};

const infosDeLaLigne = (item: Controle, liste: Controle[]) =>
  sourceBeneficiaires(item, liste)
    .flatMap((cb) => cb.clientbeneficiaireInfo ?? [])
    .filter((info) => !item.ligneId || !info.billet?.length || info.billet.some((b) => !b.billetLigneId || b.billetLigneId === item.ligneId));

const nomPassager = (p: { nom: string | null; prenom: string | null }) => `${p.prenom ?? ''} ${p.nom ?? ''}`.trim();

/** Passagers de la ligne : champ `passagers` du backend ; sinon (ancien backend) contournement ci-dessous */
export const beneficiairesDeLigne = (item: Controle, liste: Controle[]): string =>
  item.passagers ? [...new Set(item.passagers.map(nomPassager).filter(Boolean))].join(', ') : beneficiairesSecours(item, liste);

const beneficiairesSecours = (item: Controle, liste: Controle[]): string =>
  [...new Set(infosDeLaLigne(item, liste).map((i) => `${i.prenom ?? ''} ${i.nom ?? ''}`.trim()).filter(Boolean))].join(', ');

export const numerosBilletDeLigne = (item: Controle, liste: Controle[]): string =>
  item.passagers
    ? [...new Set(item.passagers.map((p) => p.numeroBillet).filter(Boolean) as string[])].join(', ')
    : numerosBilletSecours(item, liste);

const numerosBilletSecours = (item: Controle, liste: Controle[]): string =>
  [...new Set(
    infosDeLaLigne(item, liste)
      .flatMap((i) => i.billet ?? [])
      .filter((b) => !item.ligneId || !b.billetLigneId || b.billetLigneId === item.ligneId)
      .map((b) => b.numeroBillet)
      .filter(Boolean) as string[],
  )].join(', ');
