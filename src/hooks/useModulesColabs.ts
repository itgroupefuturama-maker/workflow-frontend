// Modules actifs (dérivés des profils) avec leurs utilisateurs, et responsable suggéré par module
// pour un client facturé (`/prestations/:moduleId/clientFact/:clientFactureId`).
// Partagé par DossierCommunForm.tsx et la création rapide du panneau Fiche client.
import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../app/store';
import axiosInstance from '../service/Axios';
import type { ModuleAttribution, UserAttribution } from '../app/back_office/profilesSlice';
import { peutEtreResponsable } from '../utils/responsableDossier';

export interface ModuleDisponible {
  id: string;
  module: ModuleAttribution['module'];
  users: ({ userId: string } & UserAttribution['user'])[];
}

export function useModulesColabs(clientFactureId: string | null) {
  const { data: profiles } = useSelector((state: RootState) => state.profiles);
  // Agent connecté (celui qui crée le dossier)
  const moi = useSelector((state: RootState) => state.auth.user?.id ?? null);

  const modules = useMemo<ModuleDisponible[]>(() => {
    const map = new Map<string, { module: ModuleAttribution['module']; users: Map<string, UserAttribution['user']> }>();
    profiles.forEach((prof) => {
      prof.modules?.forEach((m) => {
        if (m.module?.status?.toUpperCase() !== 'ACTIF') return; // modules inactifs masqués
        if (!map.has(m.module.id)) map.set(m.module.id, { module: m.module, users: new Map() });
        // Comptes exclus des responsables (case décochée dans Utilisateurs) : jamais proposés
        prof.users?.forEach((u) => { if (peutEtreResponsable(u.user)) map.get(m.module.id)!.users.set(u.user.id, u.user); });
      });
    });
    return Array.from(map.entries()).map(([id, d]) => ({
      id,
      module: d.module,
      users: Array.from(d.users.entries()).map(([userId, user]) => ({ userId, ...user })),
    }));
  }, [profiles]);

  // Suggestions (moduleId -> userId) mémorisées pour le client qui les a produites
  const [suggestionState, setSuggestionState] = useState<{ clientId: string; map: Record<string, string> } | null>(null);

  useEffect(() => {
    if (!clientFactureId) return;
    let cancelled = false;
    Promise.all(
      modules.map(async ({ id: moduleId }) => {
        try {
          const res = await axiosInstance.get(`/prestations/${moduleId}/clientFact/${clientFactureId}`);
          const colabId = res.data?.success ? res.data.data?.collaboratorId : null;
          return colabId ? ([moduleId, colabId] as const) : null;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      results.forEach((r) => { if (r) next[r[0]] = r[1]; });
      setSuggestionState({ clientId: clientFactureId, map: next });
    });
    return () => { cancelled = true; };
  }, [clientFactureId, modules]);

  const suggestions: Record<string, string> =
    suggestionState && suggestionState.clientId === clientFactureId ? suggestionState.map : {};
  // Sans client (dossier « Client à définir ») : aucune suggestion à attendre
  const suggestionsChargees = !clientFactureId || (!!suggestionState && suggestionState.clientId === clientFactureId);

  // Responsable par défaut d'un module :
  //  1. l'agent qui crée le dossier, s'il a un profil de ce module et peut être responsable ;
  //  2. sinon la suggestion du serveur si elle fait partie des utilisateurs du module ;
  //  3. sinon le premier utilisateur.
  // `agentEnPremier: false` : on ne propose pas l'agent connecté (ex. demande d'hôtel, adressée à l'agent hôtel).
  const responsableParDefaut = (moduleId: string, { agentEnPremier = true }: { agentEnPremier?: boolean } = {}) => {
    const m = modules.find((x) => x.id === moduleId);
    if (agentEnPremier && moi && m?.users.some((u) => u.userId === moi)) return moi;
    const suggested = suggestions[moduleId];
    return suggested && m?.users.some((u) => u.userId === suggested) ? suggested : m?.users[0]?.userId ?? '';
  };

  return { modules, suggestions, suggestionsChargees, responsableParDefaut, moi };
}
