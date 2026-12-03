// Notes client (FRONTEND_PROMPT_FICHE_CLIENT_LOT2.md §1) : types, appels API et hook.
// État local au composant (pas de slice Redux) : le même hook sert dans le panneau et,
// plus tard, dans la fiche complète (étape 10). Pas de socket : on recharge après chaque action.
import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../../../service/Axios';

export type ClientType = 'FACTURE' | 'BENEFICIAIRE';
export type NoteCategorie = 'PERSONNALITE' | 'PREFERENCE' | 'ALERTE' | 'PAIEMENT' | 'AUTRE';

export const CATEGORIES: { value: NoteCategorie; label: string; badge: string }[] = [
  { value: 'ALERTE',       label: 'Alerte',       badge: 'bg-red-50 text-red-700 border-red-200' },
  { value: 'PERSONNALITE', label: 'Personnalité', badge: 'bg-violet-50 text-violet-700 border-violet-200' },
  { value: 'PREFERENCE',   label: 'Préférence',   badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'PAIEMENT',     label: 'Paiement',     badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'AUTRE',        label: 'Autre',        badge: 'bg-slate-100 text-slate-600 border-slate-200' },
];

// Portée (FRONTEND_PROMPT_NOTES_CLIENTS_GLOBALES.md §1, §4) : partout, ou seulement dans certains modules.
export type NotePortee = 'GLOBALE' | 'MODULES';
export type ModuleNote = 'ticketing' | 'hotel' | 'visa' | 'assurance' | 'attestation';

export const MODULES_NOTE: { value: ModuleNote; label: string }[] = [
  { value: 'ticketing',   label: 'Ticketing' },
  { value: 'hotel',       label: 'Hôtel' },
  { value: 'visa',        label: 'Visa' },
  { value: 'assurance',   label: 'Assurance' },
  { value: 'attestation', label: 'Attestation' },
];
export const labelModule = (m: string) => MODULES_NOTE.find((x) => x.value === m)?.label ?? m;

export const TITRE_MAX = 120;
export const CONTENU_MAX = 5000;

export interface ClientRef {
  clientType: ClientType;
  clientId: string;
  code: string;
  libelle: string;
}

export interface ClientNote {
  id: string;
  titre: string;
  contenu: string;
  categorie: NoteCategorie;
  epinglee: boolean;
  auteur: { id: string; nom: string | null; prenom: string | null; pseudo: string | null; email: string };
  createdAt: string;
  updatedAt: string;
  peutModifier: boolean;
  liens: ClientRef[];
  /** Absents avant la mise à jour backend : traiter comme GLOBALE. */
  portee?: NotePortee;
  modules?: ModuleNote[];
}

export interface NoteInput {
  titre: string;
  contenu: string;
  categorie: NoteCategorie;
  epinglee: boolean;
  portee: NotePortee;
  /** [] si GLOBALE. */
  modules: ModuleNote[];
}

/** Valeurs initiales du formulaire de modification. */
export const noteInputDe = (n: ClientNote): NoteInput => ({
  titre: n.titre,
  contenu: n.contenu,
  categorie: n.categorie,
  epinglee: n.epinglee,
  portee: n.portee ?? 'GLOBALE',
  modules: n.modules ?? [],
});

export const messageErreur = (err: unknown, defaut: string) =>
  (err as { response?: { data?: { message?: string } } }).response?.data?.message || defaut;

const verifier = <T,>(res: { data: { success: boolean; data?: T; message?: string } }, defaut: string): T => {
  if (!res.data.success) throw { response: { data: { message: res.data.message || defaut } } };
  return res.data.data as T;
};

/**
 * `module` : dans un dossier, ne charger que les notes globales + celles de ce module (§5).
 * Sans `module` : toutes les notes du client.
 */
export function useClientNotes(clientType: ClientType, clientId: string, module?: ModuleNote | null) {
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = module ? { clientType, clientId, module } : { clientType, clientId };
      const res = await axiosInstance.get('/client-notes', { params });
      setNotes(verifier<ClientNote[]>(res, 'Notes indisponibles') ?? []);
    } catch (err) {
      setError(messageErreur(err, 'Notes indisponibles'));
    } finally {
      setLoading(false);
    }
  }, [clientType, clientId, module]);

  useEffect(() => { reload(); }, [reload]);

  // Chaque action lève une erreur avec le message du backend ; l'appelant l'affiche.
  const create = async (input: NoteInput, autresLiens: { clientType: ClientType; clientId: string }[] = []) => {
    const res = await axiosInstance.post('/client-notes', {
      ...input,
      liens: [{ clientType, clientId }, ...autresLiens],
    });
    verifier(res, "La note n'a pas pu être créée");
    await reload();
  };

  const update = async (id: string, input: Partial<NoteInput>) => {
    verifier(await axiosInstance.patch(`/client-notes/${id}`, input), "La note n'a pas pu être modifiée");
    await reload();
  };

  const remove = async (id: string) => {
    verifier(await axiosInstance.delete(`/client-notes/${id}`), "La note n'a pas pu être supprimée");
    await reload();
  };

  const link = async (id: string, cible: { clientType: ClientType; clientId: string }) => {
    verifier(await axiosInstance.post(`/client-notes/${id}/liens`, cible), "La note n'a pas pu être liée");
    await reload();
  };

  const unlink = async (id: string, cible: { clientType: ClientType; clientId: string }) => {
    verifier(
      await axiosInstance.delete(`/client-notes/${id}/liens/${cible.clientType}/${cible.clientId}`),
      "La note n'a pas pu être déliée",
    );
    await reload();
  };

  return { notes, loading, error, reload, create, update, remove, link, unlink };
}
