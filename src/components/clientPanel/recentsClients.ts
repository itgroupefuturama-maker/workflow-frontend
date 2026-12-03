// Historique des clients consultés par l'agent dans la recherche de la fiche client.
// Gardé dans le navigateur, par agent et par type de client : affichage instantané, sans appel serveur.
// Si le stockage est indisponible (navigation privée…), l'historique est simplement vide.
import { useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../../app/store';
import type { ClientType } from './notes/clientNotes';

export const MAX_RECENTS = 8;

export interface ClientRecent {
  id: string;
  code: string;
  libelle: string;
  statut: string;
  typeClient?: string | null;
  /** Horodatage de la dernière consultation (ms) */
  consulteLe: number;
}

const cle = (userId: string, type: ClientType) => `ficheClient.recents.${userId}.${type}`;

function lire(userId: string, type: ClientType): ClientRecent[] {
  try {
    const brut = localStorage.getItem(cle(userId, type));
    const liste = brut ? (JSON.parse(brut) as ClientRecent[]) : [];
    return Array.isArray(liste) ? liste.filter((c) => c && c.id && c.libelle).slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

function ecrire(userId: string, type: ClientType, liste: ClientRecent[]) {
  try {
    localStorage.setItem(cle(userId, type), JSON.stringify(liste));
  } catch { /* stockage indisponible : historique non mémorisé */ }
}

export function useClientsRecents(type: ClientType) {
  const userId = useSelector((s: RootState) => s.auth.user?.id) ?? 'anonyme';
  const [etat, setEtat] = useState(() => ({ cle: `${userId}|${type}`, recents: lire(userId, type) }));
  // Changement d'agent ou de type : on relit l'historique correspondant
  const courant = etat.cle === `${userId}|${type}` ? etat.recents : lire(userId, type);

  const maj = useCallback((f: (l: ClientRecent[]) => ClientRecent[]) => {
    const suivant = f(lire(userId, type)).slice(0, MAX_RECENTS);
    ecrire(userId, type, suivant);
    setEtat({ cle: `${userId}|${type}`, recents: suivant });
  }, [userId, type]);

  const ajouter = useCallback((c: Omit<ClientRecent, 'consulteLe'>) => maj((l) => [
    { id: c.id, code: c.code, libelle: c.libelle, statut: c.statut, typeClient: c.typeClient ?? null, consulteLe: Date.now() },
    ...l.filter((x) => x.id !== c.id),
  ]), [maj]);
  const retirer = useCallback((id: string) => maj((l) => l.filter((x) => x.id !== id)), [maj]);
  const vider = useCallback(() => maj(() => []), [maj]);

  return { recents: courant, ajouter, retirer, vider };
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 4 j », sinon la date */
export function depuis(ms: number, maintenant: number): string {
  const min = Math.floor((maintenant - ms) / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.floor(h / 24);
  if (j === 1) return 'hier';
  if (j < 7) return `il y a ${j} j`;
  return new Date(ms).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}
