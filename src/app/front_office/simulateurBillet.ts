// Simulateur de prix billet (widget du ticketing) — 2026-12-22_SIMULATEUR_BILLET.md (échanges front ↔ back).
// POST /simulateur/billet : même calcul que le devis (commission proposée par la grille, taxe, service, pénalité,
// arrondis). Rien n'est enregistré : on rappelle la route à chaque saisie. Tous les agents connectés.
import axios from '../../service/Axios';
import { commeErreurApi, messageErreurApi } from './packageTypes';

export const MAX_LIGNES_SIMULATION = 20;

/** Saisie d'une ligne (texte brut des champs) */
export interface SaisieLigneSimulation {
  cle: string;
  typePassager: string;
  nombre: string;
  typeVol: string;
  classe: string;
  puBillet: string;
  puService: string;
  puPenalite: string;
  tauxTaxe: string;
  /** Vide = la proposée par la grille */
  commission: string;
}

export interface SaisieSimulation {
  clientFactureId: string | null;
  deviseId: string;
  tauxEchange: string;
  /** Vide = crédit par défaut du client, sinon au comptant */
  credit: string;
  lignes: SaisieLigneSimulation[];
}

export interface MontantCompagnieClient { compagnieDevise: number; compagnieAriary: number; clientDevise: number; clientAriary: number }

export interface LigneSimulee {
  index: number;
  typeVol: string;
  typePassager: string;
  classe: string;
  credit: string;
  nombre: number;
  tauxEchange: number;
  tauxTaxe: number;
  commissionPropose: number | null;
  commissionProposeMotif: string | null;
  regle: { id: string; produit: string; delaiPaiement: string } | null;
  commissionAppliquer: number;
  commissionModifiee: boolean;
  pu: { billet: MontantCompagnieClient; service: MontantCompagnieClient; penalite: MontantCompagnieClient };
  montant: { billet: MontantCompagnieClient; service: MontantCompagnieClient; penalite: MontantCompagnieClient };
  taxe: { devise: number; ariary: number };
  commission: { devise: number; ariary: number };
  total: MontantCompagnieClient;
}

export interface ResultatSimulation {
  clientFacture: { id: string; code: string; libelle: string; creditParDefaut: string | null } | null;
  devise: { id: string; devise: string; tauxParDefaut: number | null } | null;
  lignes: LigneSimulee[];
  totaux: {
    nombrePassagers: number;
    compagnieDevise: number;
    compagnieAriary: number;
    clientDevise: number;
    clientAriary: number;
    taxeDevise: number;
    taxeAriary: number;
    commissionDevise: number;
    commissionAriary: number;
  };
}

/** Erreur du serveur, avec le champ en cause (`lignes[1].typeVol`…) quand il le donne */
export class ErreurSimulation extends Error {
  constructor(message: string, public code?: string, public champ?: string) { super(message); }
}

const nombre = (v: string): number | null => {
  const t = v.trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/** Index des lignes dont le prix compagnie n'est pas encore saisi (la route le refuserait) */
export const lignesIncompletes = (s: SaisieSimulation): number[] =>
  s.lignes.flatMap((l, i) => ((nombre(l.puBillet) ?? 0) > 0 && l.typeVol && l.classe && l.typePassager ? [] : [i]));

export interface LignePayloadSimulation {
  typeVol: string; typePassager: string; classe: string; puBilletCompagnieDevise: number;
  puServiceCompagnieDevise?: number; puPenaliteCompagnieDevise?: number; nombre?: number; tauxTaxe?: number; commissionAppliquer?: number;
}
export interface PayloadSimulation {
  clientFactureId?: string; deviseId?: string; credit?: string; tauxEchange?: number; lignes: LignePayloadSimulation[];
}

/** Corps de POST /simulateur/billet : seuls les champs saisis partent (le serveur applique ses défauts) */
export function versPayloadSimulation(s: SaisieSimulation): PayloadSimulation {
  const opt = (k: string, v: number | string | null | undefined) => (v === null || v === undefined || v === '' ? {} : { [k]: v });
  return {
    ...opt('clientFactureId', s.clientFactureId),
    ...opt('deviseId', s.deviseId),
    ...opt('credit', s.credit),
    ...opt('tauxEchange', nombre(s.tauxEchange)),
    lignes: s.lignes.map((l) => ({
      typeVol: l.typeVol,
      typePassager: l.typePassager,
      classe: l.classe,
      puBilletCompagnieDevise: nombre(l.puBillet) ?? 0,
      ...opt('puServiceCompagnieDevise', nombre(l.puService)),
      ...opt('puPenaliteCompagnieDevise', nombre(l.puPenalite)),
      ...opt('nombre', nombre(l.nombre)),
      ...opt('tauxTaxe', nombre(l.tauxTaxe)),
      ...opt('commissionAppliquer', nombre(l.commission)),
    })),
  };
}

/** Index de ligne d'un champ en erreur : « lignes[1].typeVol » → 1 */
export const indexLigneChamp = (champ?: string): number | null => {
  const m = champ?.match(/^lignes\[(\d+)\]/);
  return m ? Number(m[1]) : null;
};

export async function simulerBillet(s: SaisieSimulation, signal?: AbortSignal): Promise<ResultatSimulation> {
  try {
    const res = await axios.post('/simulateur/billet', versPayloadSimulation(s), { signal });
    return res.data.data as ResultatSimulation;
  } catch (err) {
    const e = commeErreurApi(err);
    const data = e.response?.data?.data as { champ?: string } | undefined;
    throw new ErreurSimulation(messageErreurApi(err, 'Simulation impossible'), e.response?.data?.code, data?.champ);
  }
}
