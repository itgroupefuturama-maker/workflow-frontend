// src/pages/front_office/dossiers-communs/module.ticketing/prospection/datesVol.ts
//
// Contrôle « date d'arrivée » / « date de départ » d'un vol (heures LOCALES de chaque pays).
//
// Une arrivée avant le départ est normalement une erreur de saisie. Seule exception réelle : un vol vers l'est
// qui traverse la ligne de changement de date (ex. Tokyo → Honolulu, Auckland → Los Angeles) arrive, en heure
// locale, la veille de son départ. L'écart ne dépasse jamais 24 h.
//  - arrivée ≥ départ             → OK
//  - arrivée < départ, écart ≤ 24 h → ALERTE : l'agent doit confirmer
//  - arrivée < départ − 24 h        → ERREUR : bloqué

export type NiveauDatesVol = 'ok' | 'alerte' | 'erreur';

const ECART_MAX_MS = 24 * 60 * 60 * 1000;

const lire = (v?: string | null) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function controlerDatesVol(depart?: string | null, arrivee?: string | null): { niveau: NiveauDatesVol; message: string } {
  const d = lire(depart);
  const a = lire(arrivee);
  if (!d || !a || a.getTime() >= d.getTime()) return { niveau: 'ok', message: '' };
  if (d.getTime() - a.getTime() > ECART_MAX_MS) {
    return { niveau: 'erreur', message: "La date d'arrivée ne peut pas être avant la date de départ." };
  }
  return {
    niveau: 'alerte',
    message: "Arrivée avant le départ (heures locales) : possible seulement si le vol traverse la ligne de changement de date (ex. Tokyo → Honolulu). Vérifiez la date.",
  };
}

/** Valeur `min` d'un champ datetime-local d'arrivée : départ − 24 h (au format « AAAA-MM-JJTHH:mm », heure locale) */
export function minArrivee(depart?: string | null): string | undefined {
  const d = lire(depart);
  if (!d) return undefined;
  const m = new Date(d.getTime() - ECART_MAX_MS);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}T${p(m.getHours())}:${p(m.getMinutes())}`;
}

/**
 * À appeler avant l'enregistrement : `true` si on peut continuer.
 * Erreur → message bloquant ; alerte → demande de confirmation à l'agent.
 */
export function validerDatesVol(depart: string | null | undefined, arrivee: string | null | undefined, afficherErreur: (m: string) => void): boolean {
  const c = controlerDatesVol(depart, arrivee);
  if (c.niveau === 'erreur') { afficherErreur(c.message); return false; }
  if (c.niveau === 'alerte') {
    return window.confirm(`${c.message}\n\nConfirmez-vous cette date d'arrivée ?`);
  }
  return true;
}
