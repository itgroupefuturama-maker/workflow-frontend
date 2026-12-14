// Rappel rapide (« Rappels et Tâches ») créé depuis une ligne : onglet Devis, modal de confirmation de la réservation.
// Même système que l'onglet Suivi (POST /todolists), avec la ligne en plus (prospectionLigneId, 2026-12-12).
import type { AppDispatch } from '../../app/store';
import { createTodo } from '../../app/front_office/todosSlice';

export type TypeRappel = 'NORMAL' | 'URGENT';

export interface SaisieRappel {
  objet: string;
  /** Valeur d'un <input type="datetime-local"> (heure locale, « AAAA-MM-JJTHH:mm ») */
  moment: string;
  type: TypeRappel;
}

const deux = (n: number) => String(n).padStart(2, '0');

/** Date → valeur datetime-local (heure locale) */
export function versDatetimeLocal(d: Date): string {
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

/** Rappel d'une échéance : la veille à 9 h, ou dans une heure si la veille est déjà passée (jamais après l'échéance) */
export function momentAvantEcheance(echeance: string | Date, maintenant = new Date()): string {
  const e = new Date(echeance);
  if (Number.isNaN(e.getTime())) return '';
  const veille = new Date(e);
  veille.setDate(veille.getDate() - 1);
  veille.setHours(9, 0, 0, 0);
  if (veille > maintenant) return versDatetimeLocal(veille);
  const bientot = new Date(maintenant.getTime() + 60 * 60 * 1000);
  return versDatetimeLocal(bientot < e ? bientot : e);
}

export const rappelValide = (r: SaisieRappel) => !!r.objet.trim() && !!r.moment && !Number.isNaN(new Date(r.moment).getTime());

/**
 * Crée le rappel. Si le serveur ne connaît pas encore `prospectionLigneId` (400), il est recréé sans la ligne :
 * l'objet pré-rempli nomme déjà le vol.
 */
export async function creerRappel(dispatch: AppDispatch, params: {
  prestationId: string;
  saisie: SaisieRappel;
  prospectionLigneId?: string;
  googleAccountId?: string;
}) {
  const { prestationId, saisie, prospectionLigneId, googleAccountId } = params;
  const base = {
    prestationId,
    objet: saisie.objet.trim(),
    moment: new Date(saisie.moment).toISOString(),
    type: saisie.type,
    googleAccountId: saisie.type === 'URGENT' ? googleAccountId : undefined,
  };
  try {
    return await dispatch(createTodo({ ...base, prospectionLigneId })).unwrap();
  } catch (err) {
    if (!prospectionLigneId) throw err;
    return await dispatch(createTodo(base)).unwrap();
  }
}
