import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import type { DemandeHotelResume } from './demandeHotel';
import axios from '../../service/Axios';
import type { ModePaiement } from './prospectionsLignesSlice';
import type { Devis } from './devisSlice';
import { commeErreurApi, messageErreurApi, type ChampsPackageEntete, type ChampsPackageLigne } from './packageTypes';

// Payload de POST /billet/:id/annuler : une ligne par appel, avant comme après émission
export type TypeAnnulation = 'SIMPLE' | 'COM' | 'PEN' | 'COM_PEN';

export interface AnnulationBilletPayload {
  id: string;                          // billetLigneId à annuler
  rasionAnnulationId: string;          // (sic) nom attendu par le back
  conditionAnnul: string;              // texte saisi par l'agent
  type: TypeAnnulation;
  tauxChange: number;
  resaCommissionEnDevise?: number;     // total : commission gagnée (COM, COM_PEN) + commission sur pénalité (PEN, COM_PEN)
  resaCommissionEnAriary?: number;
  commissionLigneEnDevise?: number;    // détail : commission gagnée sur la ligne annulée (conservée)
  commissionPenaliteEnDevise?: number; // détail : % de l'en-tête × pénalité totale
  puResaPenaliteCompagnieDevise?: number;        // PEN / COM_PEN
  puResaMontantPenaliteCompagnieDevise?: number;
}

export interface ServiceSpecifique {
  id: string;
  code: string;
  libelle: string;
  type: 'SERVICE' | 'SPECIFIQUE' | null;  // ← null possible (ex: SP-12)
  typeService: string;                     // ← champ manquant !
  createdAt: string;
  updatedAt: string;
}

// ────────────────────────────────────────────────
// Interfaces
// ────────────────────────────────────────────────
export interface ReservationPayload {
  /** Vol modifié avant l'envoi à Odoo (2026-12-18_MODIFIER_LIGNE_RESERVEE_AVANT_ODOO_REPONSE) : champs changés seulement */
  vol?: Record<string, string>;
  /** Idem pour le retour (aller d'un aller-retour), envoyé en texte JSON */
  volRetour?: Record<string, string>;
  /** Échéance de la réservation : ISO, '' = effacer, absente = inchangée */
  dateEcheanceReservation?: string;
  passagers: Array<{
    clientbeneficiaireInfoId: string;
    clientBeneficiaireId: string;
    servicePreferenceIds: string[];
    /** Flux 10/12 §3 : facultatif, jamais bloquant ; true = date + agent enregistrés, false = effacés */
    passeportVerifie?: boolean;
    /** Passeport de la ligne qui correspond au passager (null = retiré) */
    passeportPieceId?: string | null;
  }>;
  nombre: number;
  reservation: string;
  puResaBilletCompagnieDevise: number;
  puResaServiceCompagnieDevise: number;
  puResaPenaliteCompagnieDevise: number;
  devise: string;
  resaTauxEchange: number;
  // Calculés par le backend (FRONTEND_PROMPT_CALCUL_PRIX_BACKEND.md) : ignorés s'ils sont envoyés
  puResaMontantBilletCompagnieDevise?: number;
  puResaMontantServiceCompagnieDevise?: number;
  puResaMontantPenaliteCompagnieDevise?: number;
  conditionModif?: string | null;
  conditionAnnul?: string | null;
  /** Capture du n° de réservation sur la plateforme de la compagnie */
  preuveResa?: File | null;
  /** Preuve que le client a accepté la réservation */
  preuveAcceptationClient?: File | null;
  /** Motif obligatoire quand on corrige une réservation déjà faite */
  motifCorrection?: string;
  /** Refonte §4.1 : 0 à 10 passeports (PNG, JPG, WEBP ou PDF, 5 Mo), ajoutés à ceux de la ligne de prospection */
  passeports?: File[];
}

export interface CompteursReservation {
  aConfirmer: number;
  pretes: number;
  confirmationEnAttente: number;
  // Ordre du 2026-12-11 : confirmée → envoyée au client → acceptée par le client → Odoo → émission
  /** Envoyées au client, en attente de son accord */
  envoyeesClient?: number;
  /** Acceptées par le client, à envoyer à Odoo */
  accepteesClient?: number;
  /** Refusées définitivement par Odoo (CONFIRMATION_REFUSEE), à annuler */
  refuseesOdoo?: number;
  /** Vente validée par Odoo, à transformer en émission */
  valideesOdoo?: number;
  aEmettre: number;
  emises: number;
  annulees: number;
}

export interface Fournisseur {
  id: string;
  code: string;
  libelle: string;
  dateApplication: string;
  status: string;
  dateActivation: string;
  dateDesactivation: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Prestation {
  id: string;
  numeroDos: string;
  status: string;
  dossierCommunColabId: string;
  dossierId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProspectionEntete {
  id: string;
  prestationId: string;
  numeroEntete: string;
  fournisseurId: string;
  credit: string;
  typeVol: string;
  commissionPropose: number;
  commissionAppliquer: number;
  preuveClient: string | null;
  createdAt: string;
  updatedAt: string;
  prestation: Prestation;
  fournisseur: Fournisseur;
}

export interface ProspectionLigne extends ChampsPackageLigne {
  /** Escale avec changement d'avion (2026-12-16_ESCALE_CHANGEMENT_AVION) */
  changementAvion?: boolean | null;
  avionCorrespondance?: string | null;
  numeroVolCorrespondance?: string | null;
  id: string;
  /** Aller-retour : SIMPLE, ALLER_RETOUR ou RETOUR (prix compris dans l'aller) */
  typeTrajet?: 'SIMPLE' | 'ALLER_RETOUR' | 'RETOUR';
  numeroDosRef: string;
  numeroVol: string | null;
  prospectionEnteteId?: string;
  // Refonte : compagnie et commission sur la ligne
  fournisseurId?: string;
  fournisseur?: Fournisseur | null;
  typeVol?: string;
  credit?: string;
  commissionPropose?: number | null;
  commissionAppliquer?: number | null;
  status: string;
  avion: string;
  itineraire: string;
  departId: string;
  nombre: number;
  destinationId: string;
  classe: string;
  typePassager: string;
  dateHeureDepart: string;
  dateHeureArrive: string;
  aeroportDepart: string;
  aeroportArrivee: string;
  dureeVol: string;
  dureeEscale: string;
  conditionModif: string | null;
  conditionAnnul: string | null;
  puBilletCompagnieDevise: number;
  puServiceCompagnieDevise: number;
  puPenaliteCompagnieDevise: number;
  devise: string;
  tauxEchange: number;
  puBilletCompagnieAriary: number;
  puServiceCompagnieAriary: number;
  puPenaliteCompagnieAriary: number;
  montantBilletCompagnieDevise: number;
  montantServiceCompagnieDevise: number;
  montantPenaliteCompagnieDevise: number;
  montantBilletCompagnieAriary: number;
  montantServiceCompagnieAriary: number;
  montantPenaliteCompagnieAriary: number;
  montantBilletClientDevise: number;
  montantServiceClientDevise: number;
  montantPenaliteClientDevise: number;
  montantBilletClientAriary: number;
  montantServiceClientAriary: number;
  montantPenaliteClientAriary: number;
  commissionEnDevise: number;
  commissionEnAriary: number;
  dateDevis: string;
  devisId: string;
  createdAt: string;
  updatedAt: string;
  modePaiement: ModePaiement;
  tauxTaxe: number;
  montantTaxeDevise: number;
  montantTaxeAriary: number;
  serviceProspectionLigne: ServiceProspectionLigne[];
  // Relation incluse par l'API (même shape que côté module Devis/Attestation)
  destinationVoyage?: {
    ville: string;
    pays: {
      pays: string;
      paysVoyage?: {
        exigenceVoyage: {
          id: string;
          type: string;
          description: string;
          perimetre: string;
        };
      }[];
    };
  };
}

export interface ServiceProspectionLigne {
  id: string;
  prospectionLigneId: string;
  serviceSpecifiqueId: string;
  valeur: string;
  createdAt: string;
  updatedAt: string;
  serviceSpecifique: ServiceSpecifique;   // ← plus optionnel, toujours présent
}

// Réponse d'Odoo à l'étape en cours de la ligne (vente si FAIT, achat si CLOTURER) ; repart à AUCUN
// quand le statut change. Sur l'entête : agrégat des lignes. Calculé par le backend, jamais écrit par le front.
// A_MODIFIER : Odoo demande une correction (la ligne se corrige puis se renvoie) ; REJETE : refus définitif,
// la ligne ne se corrige ni ne se renvoie plus, il faut l'annuler (2026-12-17_ODOO_A_MODIFIER_REFUS_DEFINITIF).
export type EtatOdoo = 'AUCUN' | 'ENVOYE' | 'VALIDE' | 'A_MODIFIER' | 'REJETE';

// Compteurs par état de ligne (statut × etatOdoo), renvoyés avec l'entête
export interface ResumeLignes {
  total: number;
  aReserver: number;
  aApprouver: number;
  venteEnAttente: number;
  /** Refus définitifs d'Odoo seulement (à annuler) */
  venteRejetee: number;
  /** Odoo demande une correction de la vente */
  venteAModifier?: number;
  aSaisir: number;
  aEmettre: number;
  achatEnAttente: number;
  /** Refus définitifs d'Odoo seulement (à annuler) */
  achatRejete: number;
  /** Odoo demande une correction de l'achat */
  achatAModifier?: number;
  emises: number;
  /** Lignes annulées (statut ANNULER) */
  annulees: number;
  /** Lignes remplacées par une modification (statut MODIFIER) */
  remplacees?: number;
  /** Lignes marquées « émission directe », pas encore émises (aussi comptées dans aEmettre / achatRejete) */
  aEmettreDirect?: number;
}

export interface DemandeCorrection {
  id: string;
  type: 'RESERVATION' | 'NUMEROS_BILLET';
  statut: 'EN_ATTENTE' | 'APPROUVEE' | 'REFUSEE' | 'UTILISEE' | 'EXPIREE';
  motif: string;
  changementsDemandes: string;
  demandeePar?: { nom: string; prenom: string } | null;
  createdAt: string;
  traiteePar?: { nom: string; prenom: string } | null;
  commentaireAdmin?: string | null;
  traiteeAt?: string | null;
}

/** Facture Odoo (2026-12-10_FACTURE_PAR_EMISSION_REPONSE) : une par clic « Émettre » ; avoir = même forme */
export type StatutFacture = 'EMISE' | 'PARTIELLEMENT_REGLEE' | 'REGLEE';
export interface FactureResume {
  id: string;
  numero: string;
  type: 'FACTURE' | 'AVOIR';
  statut: StatutFacture | string;
  emiseAt?: string | null;
  regleeAt?: string | null;
}
export interface Facture extends FactureResume {
  odooInvoiceReference?: string | null;
  montantTotal?: number | null;
  montantRegle?: number | null;
  devise?: string | null;
  /** Chemin backend : à ouvrir par urlFichier (proxy /api) */
  urlPdf?: string | null;
  referenceBcClient?: string | null;
  emissionId?: string | null;
  billetEnteteId?: string | null;
  numeroBillet?: string | null;
  /** Lignes couvertes (pour un avoir : les lignes de l'avoir) */
  billetLigneIds: string[];
}

/** Étape d'une ligne dans le nouveau processus (refonte §3.3) */
export type EtapeLigne =
  | 'A_CONFIRMER' | 'PRETE' | 'CONFIRMATION_EN_ATTENTE' | 'CONFIRMATION_A_MODIFIER' | 'CONFIRMATION_REFUSEE'
  | 'VALIDEE_ODOO' | 'ENVOYEE_CLIENT' | 'ACCEPTEE_CLIENT'
  | 'A_EMETTRE' | 'EMISSION_EN_ATTENTE' | 'EMISE' | 'ANNULEE' | 'REMPLACEE';

export interface BilletLigne {
  id: string;
  /** Refonte §3.3 : étape calculée par le backend (badges, cases à cocher de la confirmation) */
  etape?: EtapeLigne | string | null;
  confirmeeAt?: string | null;
  confirmeePar?: { id: string; nom: string | null; prenom: string | null } | null;
  /** La même ligne de prospection est déjà émise par une autre réservation : case désactivée */
  emiseAilleurs?: boolean;
  /** Facture Odoo de la ligne (null tant qu'elle n'est pas émise) ; avoir si Odoo en fait un */
  facture?: FactureResume | null;
  avoir?: FactureResume | null;
  envoyeeClientAt?: string | null;
  envoyeeClientPar?: { id: string; nom: string | null; prenom: string | null } | null;
  transformeeEmissionAt?: string | null;
  transformeeEmissionPar?: { id: string; nom: string | null; prenom: string | null } | null;
  /** Accord du client (2026-12-11_ORDRE_CLIENT_AVANT_ODOO_REPONSE) : effacé si la ligne est modifiée */
  accepteeClientAt?: string | null;
  accepteeClientPar?: { id: string; nom: string | null; prenom: string | null } | null;
  passeports?: { id: string; type: string; chemin: string; nomOriginal: string; tailleOctets: number; createdAt: string }[];
  /** Demande d'hôtel en cours la plus récente, sinon la dernière (FRONTEND_PROMPT_DEMANDE_HOTEL.md §8) */
  demandeHotel?: DemandeHotelResume | null;
  statut: string;
  statusLigne: string;
  origineLine: string | null;
  etatOdoo?: EtatOdoo;
  /** Marquée « émission directe » (FRONTEND_PROMPT_EMISSION_DIRECTE_PAR_LIGNE.md) : part à Odoo avec
   *  emission_directe: true, Odoo la traite autrement. emissionDirecteAt = validation de l'achat par Odoo. */
  emissionDirecte?: boolean;
  emissionDirecteAt?: string | null;
  emissionDirecteParId?: string | null;
  // Dernière réponse « à modifier » ou « rejeté » d'Odoo
  motifRejet?: string | null;
  rejeteAt?: string | null;
  odooSaleId?: string | null;
  odooPurchaseId?: string | null;
  referenceLine: string;
  /** Aller-retour (2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md §5) : sur le retour, la ligne billet de l'aller */
  billetLigneAllerId?: string | null;
  /** Sur l'aller, la ligne billet du retour */
  billetLigneRetourId?: string | null;
  /** N° Dos Ref de la ligne de prospection (à plat, renvoyé par le backend) */
  numeroDosRef?: string | null;
  prospectionLigneId: string;
  billetEnteteId: string;
  nombre: number;
  reservation: string | null;
  /** Date limite d'émission fixée par la compagnie (2026-12-12_EBILLET_LIEN_ET_RAPPELS_LIGNE) */
  dateEcheanceReservation?: string | null;
  puResaBilletCompagnieDevise?: number;
  puResaServiceCompagnieDevise?: number;
  puResaPenaliteCompagnieDevise?: number;
  devise?: string;
  resaTauxEchange?: number;
  puResaBilletCompagnieAriary?: number;
  puResaServiceCompagnieAriary?: number;
  puResaPenaliteCompagnieAriary?: number;
  puResaBilletClientDevise?: number;
  puResaServiceClientDevise?: number;
  puResaPenaliteClientDevise?: number;
  puResaBilletClientAriary?: number;
  puResaServiceClientAriary?: number;
  puResaPenaliteClientAriary?: number;
  conditionModif?: string | null;
  conditionAnnul?: string | null;
  raisonAnnul?: string | null;
  puResaMontantBilletCompagnieDevise?: number;
  puResaMontantServiceCompagnieDevise?: number;
  puResaMontantPenaliteCompagnieDevise?: number;
  puResaMontantBilletCompagnieAriary?: number;
  puResaMontantServiceCompagnieAriary?: number;
  puResaMontantPenaliteCompagnieAriary?: number;
  puResaMontantBilletClientDevise?: number;
  puResaMontantServiceClientDevise?: number;
  puResaMontantPenaliteClientDevise?: number;
  puResaMontantBilletClientAriary?: number;
  puResaMontantServiceClientAriary?: number;
  puResaMontantPenaliteClientAriary?: number;
  resaCommissionEnDevise?: number;
  resaCommissionEnAriary?: number;
  // Commission par billet / par service (calculée par le backend, FRONTEND_PROMPT_COMMISSION_BILLET_SERVICE.md)
  resaCommissionBilletEnDevise?: number;
  resaCommissionBilletEnAriary?: number;
  resaCommissionServiceEnDevise?: number;
  resaCommissionServiceEnAriary?: number;
  emissionTauxChange?: number;
  /** Prix d'achat unitaires saisis à l'émission (vente figée, 2026-12-11_PASSAGERS_DEVIS_ET_PRIX_ACHAT_REPONSE §2) */
  puEmissionBilletCompagnieDevise?: number | null;
  puEmissionServiceCompagnieDevise?: number | null;
  puEmissionPenaliteCompagnieDevise?: number | null;
  puEmissionBilletCompagnieAriary?: number;
  puEmissionServiceCompagnieAriary?: number;
  puEmissionPenaliteCompagnieAriary?: number;
  puEmissionBilletClientAriary?: number;
  puEmissionServiceClientAriary?: number;
  puEmissionPenaliteClientAriary?: number;
  emissionMontantBilletCompagnieAriary?: number;
  emissionMontantServiceCompagnieAriary?: number;
  emissionMontantPenaliteCompagnieAriary?: number;
  emissionMontantBilletClientAriary?: number;
  emissionMontantServiceClientAriary?: number;
  emissionMontantPenaliteClientAriary?: number;
  emissionCommissionEnDevise?: number;
  emissionCommissionEnAriary?: number;
  emissionCommissionBilletEnDevise?: number;
  emissionCommissionBilletEnAriary?: number;
  emissionCommissionServiceEnDevise?: number;
  emissionCommissionServiceEnAriary?: number;
  preuveResa: string;
  /** Preuve d'acceptation de la réservation par le client (null sur les anciennes lignes) */
  preuveAcceptationClient?: string | null;
  /** Tous les fichiers de l'accord / de l'achat (2026-12-17_PREUVES_MULTIPLES_REPONSE) ; `preuve…` = le premier */
  preuvesAcceptationClient?: string[];
  preuvesAchat?: string[];
  /** Document (PDF ou image) envoyé au client à « Envoyer au client », joint à la vente Odoo ; effacé si la ligne
   *  confirmée est modifiée (2026-12-17_DOCUMENT_CLIENT_VERS_ODOO_REPONSE). Ouvrir par urlFichier. */
  documentEnvoyeClient?: string | null;
  /** Justificatif du paiement à la compagnie, joint à l'achat (null tant que la ligne n'est pas achetée) */
  preuveAchat?: string | null;
  // Restriction des corrections (BACKEND_RESTRICTION_CORRECTIONS.md)
  /** 1re réservation de la ligne */
  resaSaisieAt?: string | null;
  /** 1re saisie des numéros de billet */
  achatSaisieAt?: string | null;
  /** Fenêtre d'1 h ouverte par l'approbation d'une demande de correction */
  correctionAutoriseeJusquA?: string | null;
  demandeCorrection?: DemandeCorrection | null;
  prospectionLigne: ProspectionLigne;
  createdAt: string;
  updatedAt: string;
  billet: Array<{
    id: string;
    clientbeneficiaireInfoId: string;
    billetLigneId: string;
    pjBillet: string | null;
    servicePreference: string[];
    statut: string;
    numeroBillet: string | null;
    passeportVerifie?: boolean;
    passeportVerifieAt?: string | null;
    passeportVerifiePar?: { id: string; nom: string | null; prenom: string | null } | null;
    passeportPieceId?: string | null;
    passeportPiece?: { id: string; nomOriginal: string; chemin: string; actif: boolean } | null;
    createdAt: string;
    updatedAt: string;
    clientbeneficiaireInfo: {
      id: string;
      nom: string;
      prenom: string;
      nationalite: string;
      document: string;
      referenceDoc: string;
      typeDoc: string;
      dateDelivranceDoc: string;
      dateValiditeDoc: string | null;
      referenceCin: string;
      cin: string | null;
      dateDelivranceCin: string | null;
      dateValiditeCin: string | null;
      clientType: string;
      whatsapp: string;
      tel: string;
      clientbeneficiaireId: string;
      statut: string;
      createdAt: string;
      updatedAt: string;
    };
  }> | [];
  // Historique des reprogrammations ayant produit cette ligne (plus récentes d'abord)
  reprogrammations?: BilletLigneReprogrammation[];
  /** Ce qu'il faut afficher pour la ligne (prix complet ou frais seuls) */
  affichage?: AffichageLigne | null;
}

// ─── Reprogrammation : frais et prise en charge ───────────────
// Voir FRONTEND_PROMPT_REPROGRAMMATION_FRAIS.md. Les Decimal sont renvoyés en chaîne par l'API :
// toujours passer par Number(...) avant affichage ou calcul.
// COMMISSION : plus saisi (calculé par le backend) ; reste pour les anciennes données
export type TypeFraisReprogrammation = 'HAUSSE_BILLET' | 'SURCLASSEMENT' | 'SERVICE' | 'PENALITE' | 'COMMISSION';
export type ALaChargeDe = 'CLIENT' | 'AGENCE';

export interface FraisReprogrammationPayload {
  typeFrais: TypeFraisReprogrammation;
  /** Prix d'ACHAT en devise (FRONTEND_PROMPT_FRAIS_MODIFICATION_ACHAT_VENTE.md) */
  montantDevise: number;
  /** Plus envoyé (calculé par le backend) */
  montantAriary?: number;
  aLaChargeDe: ALaChargeDe;
}

export interface BilletLigneReprogrammationFrais {
  id: string;
  typeFrais: TypeFraisReprogrammation;
  montantDevise: string;
  montantAriary: string;
  aLaChargeDe: ALaChargeDe;
  createdAt: string;
  updatedAt: string;
}

// ─── Affichage d'une ligne (FRONTEND_PROMPT_LIGNE_MODIFIEE_FRAIS.md) ───
// INITIALE : prix complet ; MODIFICATION / ANNULATION : seulement les frais (le prix du billet reste celui de ligneOrigine)
export type TypeAffichageLigne = 'INITIALE' | 'MODIFICATION' | 'ANNULATION';

export interface FraisAffichage {
  typeFrais: TypeFraisReprogrammation;
  /** Libellé fourni par le backend (ex. « Commission gagnée », « Commission sur la pénalité ») */
  libelle?: string | null;
  aLaChargeDe: ALaChargeDe;
  /** = prix de vente (compatibilité) */
  montantDevise: number;
  montantAriary: number;
  /** Au taux d'émission ; null/absent tant que la ligne n'est pas émise */
  montantAriaryEmission?: number | null;
  /** % de commission appliqué (null pour une ligne d'annulation) */
  tauxCommission?: number | null;
  montantAchatDevise?: number;
  montantAchatAriary?: number;
  montantAchatAriaryEmission?: number | null;
  montantCommissionDevise?: number;
  montantCommissionAriary?: number;
  montantCommissionAriaryEmission?: number | null;
  montantVenteDevise?: number;
  montantVenteAriary?: number;
  montantVenteAriaryEmission?: number | null;
}

export interface TotalAffichage { devise: number; ariary: number; ariaryEmission?: number | null }

export interface AffichageLigne {
  type: TypeAffichageLigne;
  ligneOrigine: { id: string; referenceLine: string } | null;
  /** statut MODIFIER : ligne qui remplace celle-ci (FRONTEND_PROMPT_STATUT_LIGNE_BILLET.md) */
  remplaceePar?: { id: string; referenceLine: string } | null;
  /** statut ANNULER : ligne de frais d'annulation (X_20) */
  annuleePar?: { id: string; referenceLine: string } | null;
  devise: string;
  /** Taux des frais (vente) */
  tauxEchange: number;
  tauxEchangeEmission: number | null;
  frais: FraisAffichage[];
  /** Frais à la charge du client (prix de vente) */
  totalClient: TotalAffichage;
  /** Coût compagnie (prix d'achat) */
  totalAchat?: TotalAffichage | null;
  /** Commission des frais */
  totalCommission?: TotalAffichage | null;
}

export interface BilletLigneReprogrammation {
  id: string;
  billetLigneId: string;
  ancienneBilletLigneId: string;
  raisonAnnulationId: string | null;
  raisonAnnulation?: { id: string; libelle: string } | null;
  tauxEchange: string;
  devise: string;
  ancienneClasse: string;
  nouvelleClasse: string;
  ancienneDateHeureDepart: string | null;
  nouvelleDateHeureDepart: string | null;
  ancienneDateHeureArrive: string | null;
  nouvelleDateHeureArrive: string | null;
  createdById: string;
  createdBy?: { id: string; nom: string; prenom: string; email: string };
  createdAt: string;
  updatedAt: string;
  frais: BilletLigneReprogrammationFrais[];
}

export interface ReprogrammationPayload {
  id: string;
  conditionModif: string;
  raisonAnnulationId: string | null;
  /** Taux des frais (taux du jour de la modification) ; la ligne garde le taux de la ligne remplacée */
  resaTauxEchange: number;
  /** Plus envoyé : repris de la ligne remplacée (FRONTEND_PROMPT_LIGNE_MODIFIEE_FRAIS.md) */
  devise?: string;
  classe: string;
  dateHeureDepart?: string;
  dateHeureArrive?: string;
  passagers: Array<{
    clientbeneficiaireInfoId: string;
    clientBeneficiaireId: string;
    servicePreferenceIds: string[];
  }>;
  services: Array<{ serviceSpecifiqueId: string; valeur: string }>;
  /** Champs du vol modifiables (2026-12-17_MODIFICATION_BILLET_EMIS_ALLER_RETOUR_REPONSE) ; absents = repris */
  typePassager?: string;
  numeroVol?: string;
  avion?: string;
  /** Aller d'un aller-retour : retour modifié dans la même transaction ; absent = relié au nouvel aller */
  retour?: {
    dateHeureDepart?: string; dateHeureArrive?: string; classe?: string; typePassager?: string;
    numeroVol?: string; avion?: string; services?: Array<{ serviceSpecifiqueId: string; valeur: string }>;
  };
  /** Plus envoyés : une autre valeur que celle de la ligne remplacée → 400 PRIX_LIGNE_MODIFIEE */
  puResaBilletCompagnieDevise?: number;
  puResaServiceCompagnieDevise?: number;
  // Calculés par le backend : ignorés s'ils sont envoyés
  puResaMontantBilletCompagnieDevise?: number;
  puResaMontantServiceCompagnieDevise?: number;
  frais: FraisReprogrammationPayload[];
}

export interface BilletEntete extends ChampsPackageEntete {
  id: string;
  numeroBillet: string;
  devisId: string;
  /** Ancien modèle : absent depuis la refonte */
  prospectionEnteteId?: string;
  statut: string;
  // Le total de la compagnie peut être 0
  totalCompagnie: number;
  /** Ancien modèle : la commission est maintenant sur chaque ligne */
  commissionPropose?: number;
  commissionAppliquer?: number;
  totalCommission: number;
  raisonAnnul: string | null;
  createdAt: string;
  updatedAt: string;
  /** Ancien modèle : absent depuis la refonte */
  prospectionEntete?: ProspectionEntete;
  billetLigne: BilletLigne[];
  // ─── Refonte (§3.2) ───
  numeroDos?: string;
  compteurs?: CompteursReservation;
  /** Factures et avoirs de ce billet (plus ancien d'abord) */
  factures?: Facture[];
  /** Lignes billet groupées par compagnie */
  compagnies?: { fournisseur: Fournisseur; billetLigneIds: string[] }[];
  passager: any[]; // à typer plus tard si besoin
  // Relation devis incluse par l'API (même pattern que prospectionEntete ci-dessus)
  devis?: Devis;
  /** Lignes à consolider au prochain clic / déjà consolidées (GET /billet/dossier-commun/:id) */
  consolidation?: { aEnvoyer: number; envoyees: number };
  // 10 derniers envois à Odoo, du plus récent au plus ancien
  odooEnvois?: OdooEnvoi[];
  etatOdoo?: EtatOdoo;
  resumeLignes?: ResumeLignes;
  /** N° Dos Ref des lignes du billet (GET /billet/dossier-commun/:id), sans doublon */
  numerosDosRef?: string[];
}

export interface EmissionPayload {
  emissionTauxChange: number;
  numeroBillet: string;                  // ← NOUVEAU
  pjBillet?: File;                       // ← Fichier PDF optionnel (selon besoin)
  puEmissionBilletCompagnieAriary?: number;
  puEmissionServiceCompagnieAriary?: number;
  puEmissionPenaliteCompagnieAriary?: number;
  puEmissionBilletClientAriary?: number;
  puEmissionServiceClientAriary?: number;
  puEmissionPenaliteClientAriary?: number;
  emissionMontantBilletCompagnieAriary?: number;
  emissionMontantServiceCompagnieAriary?: number;
  emissionMontantPenaliteCompagnieAriary?: number;
  emissionMontantBilletClientAriary?: number;
  emissionMontantServiceClientAriary?: number;
  emissionMontantPenaliteClientAriary?: number;
}

interface BilletState {
  current: BilletEntete | null;
  list: BilletEntete[];               // ← NOUVEAU : liste des billets du dossier
  loadingList: boolean;               // ← séparé du loading du current
  errorList: string | null;
  /** Dossier auquel appartient `list` (évite d'afficher les billets d'un autre dossier). */
  listDossierId: string | null;
  /** Horodatage (ms) du dernier chargement réussi de `list`, pour savoir si elle est récente. */
  listFetchedAt: number | null;
  loading: boolean;
  error: string | null;
}

const initialState: BilletState = {
  current: null,
  list: [],
  loadingList: false,
  errorList: null,
  listDossierId: null,
  listFetchedAt: null,
  loading: false,
  error: null,
};

// ────────────────────────────────────────────────
// Thunk : Récupérer un billet par ID
// ────────────────────────────────────────────────

// billetSlice.ts

export const fetchBilletById = createAsyncThunk(
  'billet/fetchById',
  async (id: string, { rejectWithValue }) => {
    try {
      // Refonte : id = réservation (billet entête) ; même objet que GET /billet/reservations
      const response = await axios.get(`/billet/entete/${id}`);

      // Extraction ultra-sécurisée
      // On cherche l'ID soit dans response.data.data.id, soit dans response.data.id
      const billetData = response.data?.data?.id ? response.data.data :
                         response.data?.id ? response.data : null;

      if (!billetData || !billetData.id) {
        console.error("Format de données invalide. Contenu de response.data:", response.data);
        throw new Error('Aucun billet trouvé dans la réponse du serveur');
      }

      return billetData as BilletEntete;
    } catch (err: any) {
      console.error('Erreur capturée dans fetchBilletById:', err);
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

// Thunk : Ajouter/réserver une ligne
export const addReservationToLigne = createAsyncThunk(
  'billet/addReservationToLigne',
  async (
    { ligneId, payload }: { ligneId: string; payload: ReservationPayload },
    { rejectWithValue }
  ) => {
    try {
      const formData = new FormData();

      // Champs JSON sérialisés
      formData.append('passagers', JSON.stringify(payload.passagers));
      formData.append('nombre', payload.nombre.toString());
      formData.append('reservation', payload.reservation);
      formData.append('puResaBilletCompagnieDevise', payload.puResaBilletCompagnieDevise.toString());
      formData.append('puResaServiceCompagnieDevise', payload.puResaServiceCompagnieDevise.toString());
      formData.append('puResaPenaliteCompagnieDevise', payload.puResaPenaliteCompagnieDevise.toString());
      formData.append('devise', payload.devise);
      formData.append('resaTauxEchange', payload.resaTauxEchange.toString());
      // puResaMontant… : calculés par le backend, plus envoyés
      if (payload.conditionModif != null) formData.append('conditionModif', payload.conditionModif);
      if (payload.conditionAnnul != null) formData.append('conditionAnnul', payload.conditionAnnul);
      // Échéance de la réservation (2026-12-12) : ISO, '' = effacer, absente = inchangée
      if (payload.dateEcheanceReservation !== undefined) formData.append('dateEcheanceReservation', payload.dateEcheanceReservation);

      // Fichier image optionnel
      if (payload.motifCorrection) {
        formData.append('motifCorrection', payload.motifCorrection);
      }
      if (payload.preuveAcceptationClient) {
        formData.append('preuveAcceptationClient', payload.preuveAcceptationClient);
      }
      if (payload.preuveResa) {
        formData.append('preuveResa', payload.preuveResa);
      }
      (payload.passeports ?? []).forEach((f) => formData.append('passeports', f));
      // Vol (champs à plat) et retour (JSON) : seulement ce qui change
      Object.entries(payload.vol ?? {}).forEach(([k, v]) => formData.append(k, v));
      if (payload.volRetour && Object.keys(payload.volRetour).length) formData.append('retour', JSON.stringify(payload.volRetour));

      const response = await axios.put(
        `/billet/ligne/${ligneId}/addreservation`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      if (!response.data?.success) {
        // Ex. « La preuve d'acceptation du client est obligatoire » : message à afficher tel quel
        throw new Error(response.data?.message || 'Échec de la réservation');
      }
      return response.data;
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || err.message || "Erreur lors de l'ajout de la réservation"
      );
    }
  }
);

// ────────────────────────────────────────────────
// Envois à Odoo : le front ne change plus le statut du billet, il soumet le dossier
// et Odoo fait avancer le statut plus tard (voir FRONTEND_PROMPT_ODOO_BILLET_V2.md).
// Le backend n'attend que l'accusé de réception d'Odoo (≈ 10 s max) ; 502 = non reçu, à renvoyer.
// ────────────────────────────────────────────────
export type OdooEventType = 'TICKET_SALE_ORDER_SUBMITTED' | 'TICKET_PURCHASE_ORDER_SUBMITTED';
export type OdooEnvoiStatut = 'EN_COURS' | 'RECU' | 'ECHEC';

export interface OdooEnvoi {
  id: string;
  eventType: OdooEventType;
  eventId?: string;
  sequence: number;
  statut: OdooEnvoiStatut;
  httpStatus: number | null;
  erreur: string | null;
  nombreTentatives: number;
  referenceBcClient?: string | null;
  valideAt?: string | null;
  odooReference?: string | null;
  commentaireOdoo?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OdooSoumissionResponse {
  envoi: OdooEnvoi;
  // Un clic peut produire plusieurs envois (création, modification, annulation de lignes)
  envois?: OdooEnvoi[];
  billet: BilletEntete;
}

const odooErrorMessage = (err: any, fallback: string): string =>
  err.response?.data?.message || err.message || fallback;

// « Approuver » : envoie la vente à Odoo (PUT /billet/:id/a-approuver), le statut reste CREER
export const soumettreVenteOdoo = createAsyncThunk<
  OdooSoumissionResponse,
  { enteteId: string },
  { rejectValue: string }
>('billet/soumettreVenteOdoo', async ({ enteteId }, { rejectWithValue }) => {
  try {
    const response = await axios.put(`/billet/${enteteId}/a-approuver`);
    if (response.data?.success === false) throw new Error(response.data?.message || 'Échec de l\'envoi à Odoo');
    return (response.data?.data ?? response.data) as OdooSoumissionResponse;
  } catch (err: any) {
    return rejectWithValue(odooErrorMessage(err, 'Erreur lors de l\'envoi de la vente à Odoo'));
  }
});

/** Erreur de la confirmation : message + code + ids des lignes en cause (409) */
export interface ErreurConfirmation { message: string; code?: string; lignes?: string[] }

// « Confirmer » (refonte §4.2) : vente à Odoo des lignes cochées, un envoi par compagnie ; limite de crédit contrôlée
export const confirmerLignes = createAsyncThunk<
  { envois: OdooEnvoi[]; billet: BilletEntete },
  { billetId: string; billetLigneIds: string[] },
  { rejectValue: ErreurConfirmation }
>('billet/confirmerLignes', async ({ billetId, billetLigneIds }, { rejectWithValue }) => {
  try {
    const response = await axios.post(`/billet/${billetId}/confirmer`, { billetLigneIds });
    if (response.data?.success === false) throw new Error(response.data?.message || 'La confirmation a échoué');
    return (response.data?.data ?? response.data) as { envois: OdooEnvoi[]; billet: BilletEntete };
  } catch (err: any) {
    const corps = err?.response?.data;
    const lignes = corps?.data?.lignes;
    return rejectWithValue({
      message: odooErrorMessage(err, 'La confirmation a échoué'),
      code: corps?.code,
      lignes: Array.isArray(lignes) ? lignes.map((l: string | { id: string }) => (typeof l === 'string' ? l : l.id)) : undefined,
    });
  }
});

/** Erreur 409 des étapes « Envoyer au client » / « Transformer en émission » (data.lignes = ids en cause) */
const erreurEtape = (err: any, defaut: string): ErreurConfirmation => {
  const corps = err?.response?.data;
  const lignes = corps?.data?.lignes;
  return {
    message: corps?.message || err?.message || defaut,
    code: corps?.code,
    lignes: Array.isArray(lignes) ? lignes.map((l: string | { id: string }) => (typeof l === 'string' ? l : l.id)) : undefined,
  };
};

/** « Envoyer au client » (ordre du 2026-12-11) : lignes PRETE → ENVOYEE_CLIENT (renvoi possible). Sans liste : toutes. */
export const envoyerReservationClient = createAsyncThunk<
  BilletEntete,
  /** documentClient : PDF ou image envoyé au client (5 Mo max), gardé sur les lignes et joint à la vente Odoo */
  { billetId: string; billetLigneIds?: string[]; documentClient?: File | null },
  { rejectValue: ErreurConfirmation }
>('billet/envoyerClient', async ({ billetId, billetLigneIds, documentClient }, { rejectWithValue }) => {
  try {
    let response;
    if (documentClient) {
      const fd = new FormData();
      if (billetLigneIds?.length) fd.append('billetLigneIds', JSON.stringify(billetLigneIds));
      fd.append('documentClient', documentClient);
      response = await axios.put(`/billet/${billetId}/envoyer-client`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    } else {
      response = await axios.put(`/billet/${billetId}/envoyer-client`, billetLigneIds?.length ? { billetLigneIds } : {});
    }
    if (response.data?.success === false) throw new Error(response.data?.message || "L'envoi au client n'a pas été enregistré");
    return (response.data?.data ?? response.data) as BilletEntete;
  } catch (err: any) {
    return rejectWithValue(erreurEtape(err, "L'envoi au client n'a pas été enregistré"));
  }
});

/** « Accord du client » (2026-12-11) : lignes ENVOYEE_CLIENT → ACCEPTEE_CLIENT, preuve facultative (capture, e-mail) */
export const accorderClient = createAsyncThunk<
  BilletEntete,
  { billetId: string; billetLigneIds: string[]; preuve?: File | null; preuves?: File[] },
  { rejectValue: ErreurConfirmation }
>('billet/accordClient', async ({ billetId, billetLigneIds, preuve, preuves }, { rejectWithValue }) => {
  try {
    const fd = new FormData();
    fd.append('billetLigneIds', JSON.stringify(billetLigneIds));
    if (preuve) fd.append('preuveAcceptationClient', preuve);
    // Plusieurs fichiers (2026-12-17_PREUVES_MULTIPLES_REPONSE) : champ répété, remplacent la preuve actuelle
    (preuves ?? []).forEach((f) => fd.append('preuvesAcceptationClient', f));
    const response = await axios.put(`/billet/${billetId}/accord-client`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    if (response.data?.success === false) throw new Error(response.data?.message || "L'accord du client n'a pas été enregistré");
    return (response.data?.data ?? response.data) as BilletEntete;
  } catch (err: any) {
    return rejectWithValue(erreurEtape(err, "L'accord du client n'a pas été enregistré"));
  }
});

/** « Transformer en émission » (ordre du 2026-12-11) : lignes VALIDEE_ODOO → A_EMETTRE (ou EMISE si rien à acheter) */
export const transformerEnEmission = createAsyncThunk<
  BilletEntete,
  { billetId: string; billetLigneIds?: string[] },
  { rejectValue: ErreurConfirmation }
>('billet/transformerEmission', async ({ billetId, billetLigneIds }, { rejectWithValue }) => {
  try {
    const response = await axios.put(`/billet/${billetId}/transformer-emission`, billetLigneIds?.length ? { billetLigneIds } : {});
    if (response.data?.success === false) throw new Error(response.data?.message || 'La transformation en émission a échoué');
    return (response.data?.data ?? response.data) as BilletEntete;
  } catch (err: any) {
    return rejectWithValue(erreurEtape(err, 'La transformation en émission a échoué'));
  }
});

/** Lien public de téléchargement d'un e-billet (envoi WhatsApp, 2026-12-12_EBILLET_LIEN_ET_RAPPELS_LIGNE) */
export interface LienEbillet {
  billetId: string;
  numeroBillet?: string | null;
  /** URL publique complète, composée par le front (le serveur ne connaît pas l'adresse publique du site) */
  url?: string | null;
  jeton?: string | null;
  /** « /public/e-billet/<jeton> », sans le préfixe /api */
  chemin?: string | null;
  passager?: string | null;
  expireLe?: string | null;
}

/** Liens des e-billets d'une ligne (un par passager avec e-billet) ; le serveur renvoie ceux encore valables */
export const creerLiensEbillet = async (billetLigneId: string): Promise<LienEbillet[]> => {
  const res = await axios.post(`/billet/ligne/${billetLigneId}/liens-ebillet`);
  if (res.data?.success === false) throw new Error(res.data?.message || "Les liens de l'e-billet n'ont pas été créés");
  const d = res.data?.data ?? res.data;
  const liens: LienEbillet[] = Array.isArray(d) ? d : [];
  // url = origine du site + /api + chemin (2026-12-12_EBILLET_LIEN_ET_RAPPELS_LIGNE_REPONSE §1)
  return liens.map((l) => ({
    ...l,
    url: l.url || (l.chemin ? `${window.location.origin}/api${l.chemin}`
      : l.jeton ? `${window.location.origin}/api/public/e-billet/${l.jeton}` : null),
  }));
};

/**
 * Échéance seule (2026-12-12_EBILLET_LIEN_ET_RAPPELS_LIGNE_REPONSE §2) : ne fait pas reculer l'étape, contrairement
 * à addreservation. ISO, ou '' pour effacer. Sur un aller-retour, passer l'aller (reportée sur le retour).
 */
export const modifierEcheanceLigne = async (billetLigneId: string, dateEcheanceReservation: string): Promise<BilletLigne> => {
  const res = await axios.patch(`/billet/ligne/${billetLigneId}/echeance`, { dateEcheanceReservation });
  if (res.data?.success === false) throw new Error(res.data?.message || "L'échéance n'a pas été enregistrée");
  return (res.data?.data ?? res.data) as BilletLigne;
};

/** Réservations du dossier, la plus récente d'abord (refonte §3.2) */
export const chargerReservationsDossier = async (dossierCommunId: string): Promise<BilletEntete[]> => {
  const res = await axios.get('/billet/reservations', { params: { dossierCommunId } });
  const d = res.data?.data ?? res.data;
  return Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
};

export interface LigneEmise extends BilletLigne {
  billetEntete: { id: string; numeroBillet: string };
  actions?: { saisirNumeros?: boolean; modifier: boolean; annuler: boolean; parPackage: boolean };
}

/** Lignes émises du dossier, toutes réservations confondues (refonte §4.4) */
export const chargerLignesEmises = async (dossierCommunId: string): Promise<{
  lignes: LigneEmise[];
  compagnies: { fournisseur: Fournisseur; billetLigneIds: string[] }[];
  /** Factures et avoirs du dossier, du plus ancien au plus récent */
  factures: Facture[];
}> => {
  const res = await axios.get('/billet/lignes-emises', { params: { dossierCommunId } });
  const d = res.data?.data ?? res.data;
  return {
    lignes: Array.isArray(d?.lignes) ? d.lignes : [],
    compagnies: Array.isArray(d?.compagnies) ? d.compagnies : [],
    factures: Array.isArray(d?.factures) ? d.factures : [],
  };
};

// « Émettre » : envoie l'achat à Odoo (PUT /billet/:id/emettre), le statut reste BC_CLIENT_A_APPROUVER
export const soumettreAchatOdoo = createAsyncThunk<
  OdooSoumissionResponse,
  { billetId: string; referenceBcClient: string },
  { rejectValue: string }
>('billet/soumettreAchatOdoo', async ({ billetId, referenceBcClient }, { rejectWithValue }) => {
  try {
    const response = await axios.put(`/billet/${billetId}/emettre`, { referenceBcClient });
    if (response.data?.success === false) throw new Error(response.data?.message || 'Échec de l\'envoi à Odoo');
    return (response.data?.data ?? response.data) as OdooSoumissionResponse;
  } catch (err: any) {
    return rejectWithValue(odooErrorMessage(err, 'Erreur lors de l\'envoi de l\'achat à Odoo'));
  }
});

// « Émission directe » par ligne (FRONTEND_PROMPT_EMISSION_DIRECTE_PAR_LIGNE.md §1) : marque / démarque des lignes.
// Seul le booléen change : aucun envoi à Odoo. Les lignes partent à Odoo avec les autres sur « Émettre Billet ».
// Tout ou rien ; refus 400 / 403 avec un message à afficher tel quel (motifs séparés par « ; »).
// (PUT /billet/:id/emettre-directement est obsolète : ne plus l'appeler.)
export const definirEmissionDirecte = createAsyncThunk<
  BilletEntete,
  { billetId: string; lignes: { ligneId: string; emissionDirecte: boolean }[] },
  { rejectValue: string }
>('billet/definirEmissionDirecte', async ({ billetId, lignes }, { rejectWithValue }) => {
  try {
    const response = await axios.patch(`/billet/${billetId}/emission-directe`, { lignes });
    if (response.data?.success === false) throw new Error(response.data?.message || "L'émission directe n'a pas pu être enregistrée");
    return (response.data?.data ?? response.data) as BilletEntete;
  } catch (err) {
    const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
    const m = e.response?.data?.message;
    return rejectWithValue((Array.isArray(m) ? m.join(' ; ') : m) || e.message || "Erreur lors de l'enregistrement de l'émission directe");
  }
});

// Thunk pour émettre une ligne
export const emitBilletLigne = createAsyncThunk<
  any,
  { ligneId: string; payload: any },
  { rejectValue: string }
>(
  'billet/emitLigne',
  async ({ ligneId, payload }, { rejectWithValue }) => {
    try {
      const formData = new FormData();

      // Taux commun
      formData.append('emissionTauxChange', payload.emissionTauxChange.toString());

      // Tableau JSON des billets
      formData.append('billets', JSON.stringify(payload.billets));

      // Prix d'achat saisis (vente figée, la commission absorbe l'écart) ; perte confirmée explicitement
      (['puEmissionBilletCompagnieDevise', 'puEmissionServiceCompagnieDevise', 'puEmissionPenaliteCompagnieDevise'] as const)
        .forEach((k) => {
          if (payload[k] !== undefined && payload[k] !== null) formData.append(k, String(payload[k]));
        });
      if (payload.achatAPerteConfirme) formData.append('achatAPerteConfirme', 'true');

      // Motif obligatoire pour corriger des numéros déjà saisis
      if (payload.motifCorrection) {
        formData.append('motifCorrection', payload.motifCorrection);
      }

      // Preuve d'achat de la ligne (obligatoire à la 1re émission, facultative en correction)
      if (payload.preuveAchat) {
        formData.append('preuveAchat', payload.preuveAchat);
      }
      // Plusieurs preuves : ajoutées aux existantes ; retraits par chemin (2026-12-17_PREUVES_MULTIPLES_REPONSE)
      (payload.preuvesAchat ?? []).forEach((f: File) => formData.append('preuvesAchat', f));
      if (payload.preuvesAchatRetirees?.length) formData.append('preuvesAchatRetirees', JSON.stringify(payload.preuvesAchatRetirees));

      // E-billets : un fichier par passager marqué nouveauPjBillet, dans le même ordre que `billets`
      payload.pjBillets.forEach((file: File) => {
        if (file) {
          formData.append('pjBillets', file);
        }
      });

      const response = await axios.put(`/billet/ligne/${ligneId}/achat`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (!response.data?.success) {
        throw new Error(response.data?.message || 'Échec de l\'émission');
      }

      return response.data;
    } catch (err: any) {
      // Messages du backend affichés tels quels (ex. « La preuve d'achat est obligatoire »)
      return rejectWithValue(
        err.response?.data?.message || err.message || 'Erreur lors de l\'émission du billet'
      );
    }
  }
);

// THUNK : Récupérer tous les billets d'un dossier commun
export const fetchBilletsByDossierCommun = createAsyncThunk<
  BilletEntete[],
  string,  // dossierCommunId
  { rejectValue: string }
>(
  'billet/fetchByDossierCommun',
  async (dossierCommunId, { rejectWithValue }) => {
    try {
      const response = await axios.get(`/billet/dossier-commun/${dossierCommunId}`);
      
      if (!response.data?.success || !Array.isArray(response.data?.data)) {
        throw new Error('Format de réponse invalide pour les billets');
      }

      return response.data.data as BilletEntete[];
    } catch (err: any) {
      console.error('Erreur fetchBilletsByDossierCommun:', err);
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors du chargement des billets'
      );
    }
  }
);

// Thunk annulation d'une ligne, avant ou après émission (même route : POST /billet/:id/annuler)
export const annulerBillet = createAsyncThunk(
  'billet/annuler',
  async (
    { billetId, payload }: { billetId: string; payload: AnnulationBilletPayload },
    { rejectWithValue }
  ) => {
    try {
      // On renomme le champ pour matcher l'API
      // const apiPayload = {
      //   ...payload,
      //   rasionAnnulationId: payload.raisonAnnulationId,   // ← le nom attendu par le back
      // };

      const res = await axios.post(`/billet/${billetId}/annuler`, payload);
      
      if (!res.data?.success) {
        throw new Error(res.data?.message || 'Échec annulation billet');
      }
      
      return res.data;
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.message || 'Erreur lors de l\'annulation du billet'
      );
    }
  }
);

export const reprogrammerLigne = createAsyncThunk(
  'billet/reprogrammer',
  async ({ billetId, payload }: { billetId: string; payload: ReprogrammationPayload }, { rejectWithValue }) => {
    try {
      const res = await axios.patch(`/billet/${billetId}/reprogrammer`, payload);
      if (!res.data?.success) throw new Error('Échec reprogrammation');
      return res.data;
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.message || 'Erreur reprogrammation');
    }
  }
);

// ─── Packages : annulation et modification en bloc (FRONTEND_PROMPT_PACKAGE_BILLET_LOT5.md) ───

/** Mêmes champs que l'annulation d'une ligne, sans id et avec packageGroupeId */
export type AnnulationPackagePayload = Omit<AnnulationBilletPayload, 'id'> & { packageGroupeId: string };

export interface ReprogrammationPackageLigne {
  billetLigneId: string;
  classe?: string;
  passagers?: ReprogrammationPayload['passagers'];
  services?: ReprogrammationPayload['services'];
}

export interface ReprogrammationPackagePayload {
  packageGroupeId: string;
  conditionModif: string;
  raisonAnnulationId: string | null;
  /** Vol commun, facultatif : appliqué à toutes les lignes billet du package */
  dateHeureDepart?: string;
  dateHeureArrive?: string;
  aeroportDepart?: string;
  aeroportArrivee?: string;
  /** Taux des frais */
  resaTauxEchange: number;
  /** Saisis une fois, rattachés à la ligne du bénéficiaire */
  frais: FraisReprogrammationPayload[];
  /** Seulement les lignes dont la classe, les passagers ou les services changent */
  lignes?: ReprogrammationPackageLigne[];
}

/** Erreur métier d'une action sur un package : message + code + data (ex. commissionPackage) */
export interface ErreurActionPackage {
  message: string;
  code?: string;
  data?: { commissionPackage?: number; erreurs?: unknown; [k: string]: unknown };
}

const erreurActionPackage = (err: unknown, fallback: string): ErreurActionPackage => {
  const body = commeErreurApi(err).response?.data;
  return {
    message: messageErreurApi(err, fallback),
    code: body?.code,
    data: body?.data as ErreurActionPackage['data'],
  };
};

export const annulerPackage = createAsyncThunk<unknown, { billetId: string; payload: AnnulationPackagePayload }, { rejectValue: ErreurActionPackage }>(
  'billet/annulerPackage',
  async ({ billetId, payload }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`/billet/${billetId}/annuler-package`, payload);
      if (!res.data?.success) throw new Error(res.data?.message || "Échec de l'annulation du package");
      return res.data.data;
    } catch (err) {
      return rejectWithValue(erreurActionPackage(err, "Erreur lors de l'annulation du package"));
    }
  }
);

export const reprogrammerPackage = createAsyncThunk<unknown, { billetId: string; payload: ReprogrammationPackagePayload }, { rejectValue: ErreurActionPackage }>(
  'billet/reprogrammerPackage',
  async ({ billetId, payload }, { rejectWithValue }) => {
    try {
      const res = await axios.patch(`/billet/${billetId}/reprogrammer-package`, payload);
      if (!res.data?.success) throw new Error(res.data?.message || 'Échec de la modification du package');
      return res.data.data;
    } catch (err) {
      return rejectWithValue(erreurActionPackage(err, 'Erreur lors de la modification du package'));
    }
  }
);

export const reporterLigne = createAsyncThunk(
  'billet/reporter',
  async (billetId: string, { rejectWithValue }) => {
    try {
      const res = await axios.patch(`/billet/${billetId}/reporter`);
      if (!res.data?.success) throw new Error('Échec report');
      return res.data;
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.message || 'Erreur report');
    }
  }
);

const billetSlice = createSlice({
  name: 'billet',
  initialState,
  reducers: {
    // Tu pourras ajouter des reducers synchrones plus tard (ex: clearCurrent)
    clearCurrent: (state) => {
      state.current = null;
      state.error = null;
    },
    // Événement temps réel (socket 'billet:statut') : on met à jour la ligne concernée sans recharger.
    majStatutBilletListe: (state, action: { payload: { billetEnteteId: string; nouveauStatut: string } }) => {
      const b = state.list.find((x) => x.id === action.payload.billetEnteteId);
      if (b) b.statut = action.payload.nouveauStatut;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchBilletById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchBilletById.fulfilled, (state, action) => {
        state.loading = false;
        state.current = action.payload;
        // Garde la liste cohérente avec le détail (ex. après une émission ou une approbation)
        const enListe = state.list.find((x) => x.id === action.payload?.id);
        if (enListe && action.payload?.statut) enListe.statut = action.payload.statut;
      })
      .addCase(fetchBilletById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(addReservationToLigne.pending, (state) => {
      state.loading = true;
      state.error = null;
    })
    .addCase(addReservationToLigne.fulfilled, (state) => {
      state.loading = false;
      // On ne met pas à jour manuellement → on re-fetch après
    })
    .addCase(addReservationToLigne.rejected, (state, action) => {
      state.loading = false;
      state.error = action.payload as string;
    })

    .addCase(emitBilletLigne.pending, (state) => {
      state.loading = true;
      state.error = null;
    })
    .addCase(emitBilletLigne.fulfilled, (state, action) => {
      state.loading = false;
      // Option 1 : mise à jour manuelle (si tu préfères éviter re-fetch)
      if (state.current && action.payload) {
        const ligneIndex = state.current.billetLigne.findIndex(l => l.id === action.payload.ligneId);
        if (ligneIndex !== -1) {
          state.current.billetLigne[ligneIndex] = {
            ...state.current.billetLigne[ligneIndex],
            ...action.payload.updatedData,
          };
        }
      }
    })
    .addCase(emitBilletLigne.rejected, (state, action) => {
      state.loading = false;
      state.error = action.payload as string;
    })
    // fetchBilletsByDossierCommun
    .addCase(fetchBilletsByDossierCommun.pending, (state, action) => {
      state.loadingList = true;
      state.errorList = null;
      // Autre dossier : on vide pour ne pas montrer les billets du précédent
      if (state.listDossierId !== action.meta.arg) {
        state.list = [];
        state.listDossierId = null;
        state.listFetchedAt = null;
      }
    })
    .addCase(fetchBilletsByDossierCommun.fulfilled, (state, action) => {
      state.loadingList = false;
      state.list = action.payload;
      state.listDossierId = action.meta.arg;
      state.listFetchedAt = Date.now();
    })
    .addCase(fetchBilletsByDossierCommun.rejected, (state, action) => {
      state.loadingList = false;
      state.errorList = action.payload as string;
      // Échec d'une mise à jour en arrière-plan : on garde la liste déjà affichée
      if (state.listDossierId !== action.meta.arg) state.list = [];
    })
    // ────────────────────────────────────────────────
    // Annulation de la réservation (avant émission)
    // ────────────────────────────────────────────────
    .addCase(annulerBillet.pending, (state) => {
      state.loading = true;
      state.error = null;
    })
    .addCase(annulerBillet.fulfilled, (state) => {
      state.loading = false;
      state.error = null;

      // Pas de mise à jour manuelle ici → on recharge via fetchBilletById
    })
    .addCase(annulerBillet.rejected, (state, action) => {
      state.loading = false;
      state.error = action.payload as string;
    })

    .addCase(reporterLigne.pending, (state) => {
      state.loading = true;
      state.error = null;
    })
    .addCase(reporterLigne.fulfilled, (state) => {
      state.loading = false;
    })
    .addCase(reporterLigne.rejected, (state, action) => {
      state.loading = false;
      state.error = action.payload as string;
    });
  },
});

export const { clearCurrent, majStatutBilletListe } = billetSlice.actions;
export default billetSlice.reducer;