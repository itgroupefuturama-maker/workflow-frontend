// Taux de change par défaut, paramétré par devise (2026-12-14_TAUX_CHANGE_PAR_DEFAUT).
// Il initialise seulement le champ « taux de change » des saisies : l'agent peut toujours le modifier, et le
// taux saisi reste enregistré sur la ligne. Un seul taux par devise, sans historique.
import type { Devise } from '../parametre-global/deviseSlice';

/** Devises proposées tant que le paramètre n'est pas chargé ou vide */
export const DEVISES_SECOURS = ['EUR', 'USD', 'MGA'] as const;
/** Taux utilisés avant le paramétrage (anciennes valeurs écrites en dur) : 4 900 partout, 4 850 à l'émission */
export const TAUX_SECOURS = 4900;

const code = (d?: string | null) => (d ?? '').trim().toUpperCase();

/** Taux paramétré d'une devise (Ar pour 1 unité) ; MGA vaut 1 ; null si rien n'est paramétré */
export function tauxParametre(devises: Devise[], devise?: string | null): number | null {
  const c = code(devise);
  if (!c) return null;
  if (c === 'MGA') return 1;
  const t = Number(devises.find((d) => code(d.devise) === c)?.tauxParDefaut);
  return t > 0 ? t : null;
}

/** Taux à proposer : paramètre, sinon l'ancienne valeur par défaut */
export const tauxPropose = (devises: Devise[], devise?: string | null, secours = TAUX_SECOURS) =>
  tauxParametre(devises, devise) ?? secours;

/** Devises actives du paramètre (codes), dans l'ordre EUR, USD, puis les autres, MGA en dernier */
export function codesDevises(devises: Devise[]): string[] {
  const actives = devises.filter((d) => (d.status ?? 'ACTIF').toUpperCase() !== 'INACTIF').map((d) => code(d.devise)).filter(Boolean);
  if (!actives.length) return [...DEVISES_SECOURS];
  const uniques = [...new Set(actives)];
  if (!uniques.includes('MGA')) uniques.push('MGA');
  const rang = (c: string) => (c === 'EUR' ? 0 : c === 'USD' ? 1 : c === 'MGA' ? 3 : 2);
  return uniques.sort((a, b) => rang(a) - rang(b) || a.localeCompare(b));
}

/** Infos du taux paramétré, pour l'aide sous le champ (« Taux du jour : 4 950 Ar, 14/12 ») */
export function infoTaux(devises: Devise[], devise?: string | null) {
  const c = code(devise);
  const d = devises.find((x) => code(x.devise) === c);
  const taux = tauxParametre(devises, c);
  if (taux == null || c === 'MGA') return null;
  return { taux, le: d?.tauxMisAJourLe ?? null };
}
