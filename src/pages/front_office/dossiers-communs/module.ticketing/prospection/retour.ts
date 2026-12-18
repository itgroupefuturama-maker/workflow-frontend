// Billet retour (2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md) : saisie, contrôles et éligibilité d'une ligne aller.
import type { ProspectionLigne, RetourPayload } from '../../../../../app/front_office/prospectionsLignesSlice';
import { venteEnVigueur } from '../../../../../components/modals/commissionEntete';
import { useEffect, useRef } from 'react';
import { validerDatesVol } from './datesVol';
import { validerConditionsTarifaires, versPayloadConditionsTarifaires, type ConditionsTarifaires } from './conditionsTarifaires';

/** Valeurs saisies (dates au format datetime-local) */
export interface SaisieRetour {
  dateHeureDepart: string;
  dateHeureArrive: string;
  numeroVol: string;
  avion: string;
  dureeVol: string;
  dureeEscale: string;
  // Aéroports du retour : repris de l'aller inversé, modifiables (même ville, autre aéroport ou terminal)
  aeroportDepartId: string;
  aeroportDepart: string;
  terminalDepart: string;
  aeroportArriveeId: string;
  aeroportArrivee: string;
  terminalArrivee: string;
  // 2e tronçon du retour (si l'aller a un changement d'avion à l'escale)
  avionCorrespondance: string;
  numeroVolCorrespondance: string;
  // Classe et type de passager du retour : ceux de l'aller par défaut, modifiables (ex. retour en Business)
  classe: string;
  typePassager: string;
  /** Services du retour : null = identiques à l'aller (2026-12-17_SERVICES_CONDITIONS_DU_RETOUR_REPONSE) */
  services?: { serviceSpecifiqueId: string; valeur: string }[] | null;
  /** Conditions tarifaires du retour : null = identiques à l'aller */
  conditions?: ConditionsTarifaires | null;
}

export const saisieRetourVide = (): SaisieRetour => ({
  dateHeureDepart: '', dateHeureArrive: '', numeroVol: '', avion: '', dureeVol: '', dureeEscale: '',
  aeroportDepartId: '', aeroportDepart: '', terminalDepart: '', aeroportArriveeId: '', aeroportArrivee: '', terminalArrivee: '',
  avionCorrespondance: '', numeroVolCorrespondance: '', classe: '', typePassager: '',
  services: null, conditions: null,
});

/** Champs d'aéroport de l'aller (ligne ou saisie) */
export interface AeroportsAller {
  aeroportDepartId?: string | null;
  aeroportDepart?: string | null;
  terminalDepart?: string | null;
  aeroportArriveeId?: string | null;
  aeroportArrivee?: string | null;
  terminalArrivee?: string | null;
}

/** Aéroports du retour = ceux de l'aller inversés (le départ du retour est l'arrivée de l'aller) */
export const aeroportsRetourDepuisAller = (a: AeroportsAller | null | undefined) => ({
  aeroportDepartId: a?.aeroportArriveeId ?? '',
  aeroportDepart: a?.aeroportArrivee ?? '',
  terminalDepart: a?.terminalArrivee ?? '',
  aeroportArriveeId: a?.aeroportDepartId ?? '',
  aeroportArrivee: a?.aeroportDepart ?? '',
  terminalArrivee: a?.terminalDepart ?? '',
});

/** ISO → « AAAA-MM-JJTHH:mm » en heure locale (valeur d'un champ datetime-local) */
export const versSaisieLocale = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * Contrôle avant envoi ; `true` si on peut continuer.
 * `finAller` : arrivée de l'aller (sinon son départ) — le retour ne peut pas partir avant.
 */
export function validerSaisieRetour(s: SaisieRetour, finAller: string | null | undefined, erreur: (m: string) => void): boolean {
  if (!s.numeroVol.trim() || !s.avion.trim()) { erreur('Retour : renseignez le numéro de vol et l\'avion'); return false; }
  if (!s.dateHeureDepart || !s.dateHeureArrive) { erreur('Retour : renseignez les dates de départ et d\'arrivée'); return false; }
  const fin = finAller ? new Date(finAller) : null;
  if (fin && !Number.isNaN(fin.getTime()) && new Date(s.dateHeureDepart).getTime() < fin.getTime()) {
    erreur('Le retour ne peut pas partir avant l\'arrivée de l\'aller');
    return false;
  }
  if (s.conditions && !validerConditionsTarifaires(s.conditions, (m) => erreur(`Retour — ${m}`))) return false;
  return validerDatesVol(s.dateHeureDepart, s.dateHeureArrive, erreur);
}

export const versPayloadRetour = (s: SaisieRetour): RetourPayload => ({
  dateHeureDepart: new Date(s.dateHeureDepart).toISOString(),
  dateHeureArrive: new Date(s.dateHeureArrive).toISOString(),
  numeroVol: s.numeroVol.trim(),
  avion: s.avion.trim(),
  dureeVol: s.dureeVol.trim(),
  dureeEscale: s.dureeEscale.trim(),
  // Aéroports : envoyés s'ils sont renseignés (absents = le serveur inverse ceux de l'aller)
  ...(s.aeroportDepartId || s.aeroportDepart.trim() || s.terminalDepart.trim() ? {
    aeroportDepartId: s.aeroportDepartId || null, aeroportDepart: s.aeroportDepart.trim() || null, terminalDepart: s.terminalDepart.trim() || null,
  } : {}),
  ...(s.aeroportArriveeId || s.aeroportArrivee.trim() || s.terminalArrivee.trim() ? {
    aeroportArriveeId: s.aeroportArriveeId || null, aeroportArrivee: s.aeroportArrivee.trim() || null, terminalArrivee: s.terminalArrivee.trim() || null,
  } : {}),
  // 2e tronçon (ignoré par le serveur si l'aller n'a pas de changement d'avion)
  ...(s.avionCorrespondance.trim() ? { avionCorrespondance: s.avionCorrespondance.trim() } : {}),
  ...(s.numeroVolCorrespondance.trim() ? { numeroVolCorrespondance: s.numeroVolCorrespondance.trim() } : {}),
  // Classe / passager du retour (absents = ceux de l'aller côté serveur)
  ...(s.classe ? { classe: s.classe } : {}),
  ...(s.typePassager ? { typePassager: s.typePassager } : {}),
  // Services / conditions propres au retour (absents = ceux de l'aller côté serveur)
  ...(s.services ? { services: s.services.filter((x) => x.valeur !== '') } : {}),
  ...(s.conditions ? versPayloadConditionsTarifaires(s.conditions) : {}),
});

/** Raison pour laquelle une ligne ne peut pas recevoir de retour (null = possible) */
export function raisonSansRetour(l: ProspectionLigne): string | null {
  if (l.typeTrajet === 'RETOUR' || l.ligneAllerId) return 'C\'est déjà un retour';
  if (l.typeTrajet === 'ALLER_RETOUR' || l.ligneRetour) return 'A déjà un retour';
  if (l.status === 'SUPPRIMER') return 'Ligne supprimée';
  if (l.packageGroupeId) return 'Ligne de package';
  if (venteEnVigueur(l.billetLignes)) return 'Déjà vendue';
  return null;
}


/**
 * Durées, aéroports, classe et type de passager du retour repris de l'aller (même trajet en sens inverse) : chaque champ suit l'aller tant
 * que l'agent ne l'a pas changé sur le retour (champ vide ou égal à la dernière valeur reprise).
 */
export function useDureesRetourSuiventAller(
  aller: ({ dureeVol?: string | null; dureeEscale?: string | null; classe?: string | null; typePassager?: string | null } & AeroportsAller) | null | undefined,
  retour: SaisieRetour | null | undefined,
  setRetour: (maj: (r: SaisieRetour) => SaisieRetour) => void,
) {
  type ChampTexte = Exclude<keyof SaisieRetour, 'services' | 'conditions'>;
  const valeurs: Partial<Record<ChampTexte, string>> = {
    dureeVol: aller?.dureeVol ?? '',
    dureeEscale: aller?.dureeEscale ?? '',
    classe: aller?.classe ?? '',
    typePassager: aller?.typePassager ?? '',
    ...aeroportsRetourDepuisAller(aller),
  };
  const reprises = useRef<Partial<Record<ChampTexte, string>>>({});
  const cle = JSON.stringify(valeurs);
  useEffect(() => {
    if (!retour) return;
    const maj: Partial<SaisieRetour> = {};
    (Object.keys(valeurs) as ChampTexte[]).forEach((champ) => {
      const valeurAller = valeurs[champ] ?? '';
      const actuelle = retour[champ] ?? '';
      if ((actuelle === '' || actuelle === (reprises.current[champ] ?? '')) && actuelle !== valeurAller) maj[champ] = valeurAller;
      reprises.current[champ] = valeurAller;
    });
    if (Object.keys(maj).length) setRetour((r) => ({ ...r, ...maj }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, !!retour]);
}
