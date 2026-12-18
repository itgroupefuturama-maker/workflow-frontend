// Bénéficiaires d'un client facturé et personnes externes — FRONTEND_PROMPT_PACKAGE_BILLET_LOT2.md
// Appels directs (pas de state Redux) : les listes ne vivent que le temps d'une modale de réservation.
import axios from '../../../service/Axios';
import { signalerBeneficiairesModifies } from '../../../service/notifications';
import { commeErreurApi, messageErreurApi, type QualiteResume } from '../packageTypes';

export interface IdentiteBeneficiaire {
  id: string; // = clientbeneficiaireInfoId à envoyer comme passager
  nom: string;
  prenom: string;
  nationalite: string | null;
  document: string | null;
  referenceDoc: string;
  typeDoc: string;
  dateDelivranceDoc: string | null;
  dateValiditeDoc: string | null;
  dateNaissance: string | null;
  clientType: string;
  whatsapp: string | null;
  tel: string | null;
  clientbeneficiaireId: string;
  statut: string;
}

export interface BeneficiaireClientFacture {
  id: string;
  odooId: string | null;
  /** Synchronisation vers Odoo : EN_ATTENTE tant que pas d'odooId (ECHEC à venir) */
  syncOdoo?: 'EN_ATTENTE' | 'OK' | 'ECHEC' | null;
  /** Erreur (ECHEC) ou avertissement d'Odoo (OK) — 2026-12-18_SYNCHRO_BENEFICIAIRE_ODOO */
  syncOdooMessage?: string | null;
  code: string;
  libelle: string;
  categorieAge: string | null;
  documentType: string | null;
  statut: string;
  typeClient: string;
  qualiteId: string | null;
  qualite: QualiteResume | null;
  clientbeneficiaireInfo: IdentiteBeneficiaire[];
}

export async function fetchBeneficiairesParClientFacture(
  clientFactureId: string,
  params: { qualiteId?: string; search?: string } = {}
): Promise<BeneficiaireClientFacture[]> {
  try {
    const res = await axios.get(`/client-beneficiaires/par-client-facture/${clientFactureId}`, {
      params: { qualiteId: params.qualiteId || undefined, search: params.search || undefined },
    });
    if (!res.data?.success) throw new Error(res.data?.message || 'Réponse serveur invalide');
    return (res.data.data ?? []) as BeneficiaireClientFacture[];
  } catch (err) {
    throw new Error(messageErreurApi(err, 'Erreur lors du chargement des bénéficiaires du client'));
  }
}

export interface BeneficiaireExternePayload {
  /** Facultatif avec passeportPieceId : client facturé du dossier de la fiche (2026-12-17_BENEFICIAIRE_CREE_CHEZ_NOUS_VERS_ODOO_REPONSE) */
  clientFactureId?: string;
  /** Fiche passager du devis : complète les champs absents et fournit le scan */
  passeportPieceId?: string;
  sexe?: string;
  nom: string;
  prenom: string;
  nationalite: string;
  referenceDoc: string;
  typeDoc?: 'PASSEPORT' | 'LAISSE_PASSER' | 'CIN';
  qualiteId?: string;
  dateDelivranceDoc?: string;
  dateValiditeDoc?: string;
  dateNaissance?: string;
  clientType?: string;
  tel?: string;
  whatsapp?: string;
  document?: File | null;
}

/** Erreur de création d'une personne externe ; existant rempli sur 409 BENEFICIAIRE_EXISTANT */
export class ErreurBeneficiaireExterne extends Error {
  code?: string;
  existant?: {
    clientbeneficiaireId: string; clientbeneficiaireInfoId: string;
    nom?: string; prenom?: string; referenceDoc?: string; typeDoc?: string; dateNaissance?: string | null;
    clientType?: string | null; odooId?: string | null; lieAuClientFacture?: boolean; critere?: 'DOCUMENT' | 'NOM_NAISSANCE';
  };
  /** 400 CHAMPS_OBLIGATOIRES : champs manquants */
  champs?: string[];
  constructor(message: string, code?: string, existant?: ErreurBeneficiaireExterne['existant']) {
    super(message);
    this.code = code;
    this.existant = existant;
  }
}

export async function createBeneficiaireExterne(
  payload: BeneficiaireExternePayload
): Promise<BeneficiaireClientFacture> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(payload)) {
    if (v === undefined || v === null || v === '') continue;
    fd.append(k, v instanceof File ? v : String(v));
  }
  try {
    const res = await axios.post('/client-beneficiaires/externe', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!res.data?.success) throw new ErreurBeneficiaireExterne(res.data?.message || 'Échec de la création', res.data?.code);
    const cree = res.data.data as BeneficiaireClientFacture & { factures?: { clientFactureId?: string }[] };
    signalerBeneficiairesModifies(payload.clientFactureId ?? cree.factures?.[0]?.clientFactureId);
    return cree;
  } catch (err) {
    if (err instanceof ErreurBeneficiaireExterne) throw err;
    const e = commeErreurApi(err);
    const body = e.response?.data;
    if (e.response?.status === 413) throw new ErreurBeneficiaireExterne('Le scan dépasse 5 Mo.');
    throw new ErreurBeneficiaireExterne(
      messageErreurApi(err, 'Erreur lors de la création de la personne'),
      body?.code,
      body?.code === 'BENEFICIAIRE_EXISTANT'
        ? ({ ...(body?.data as object), ...((body?.data as { existant?: object })?.existant ?? {}) } as ErreurBeneficiaireExterne['existant'])
        : undefined
    );
  }
}

/** Relance l'envoi vers Odoo d'un bénéficiaire créé chez nous (un refus d'Odoo = 200 avec syncOdoo ECHEC) */
export async function relancerSyncOdoo(clientbeneficiaireId: string): Promise<{ syncOdoo: 'OK' | 'ECHEC' | 'EN_ATTENTE'; syncOdooMessage: string | null; odooId: number | string | null }> {
  try {
    const res = await axios.post(`/client-beneficiaires/${clientbeneficiaireId}/sync-odoo`);
    return res.data?.data;
  } catch (err) {
    throw new Error(messageErreurApi(err, "Erreur lors de l'envoi vers Odoo"));
  }
}

/** Lie un bénéficiaire existant au client facturé du dossier (route existante) */
export async function lierBeneficiaireAuClientFacture(clientFactureId: string, clientbeneficiaireId: string): Promise<void> {
  try {
    await axios.patch(`/client-factures/${clientFactureId}/beneficiaires/${clientbeneficiaireId}`);
    signalerBeneficiairesModifies(clientFactureId);
  } catch (err) {
    throw new Error(messageErreurApi(err, 'Erreur lors du lien au client facturé'));
  }
}

/** Qualité d'un bénéficiaire ; null la retire */
export async function updateQualiteBeneficiaire(clientbeneficiaireId: string, qualiteId: string | null): Promise<void> {
  try {
    const res = await axios.patch(`/client-beneficiaires/${clientbeneficiaireId}`, { qualiteId });
    if (res.data && res.data.success === false) throw new Error(res.data.message || 'Échec');
  } catch (err) {
    throw new Error(messageErreurApi(err, 'Erreur lors de la modification de la qualité'));
  }
}
