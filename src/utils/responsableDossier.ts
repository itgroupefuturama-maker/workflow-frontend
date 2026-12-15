// Comptes proposés comme responsables de dossier (2026-12-14_UTILISATEUR_RESPONSABLE_DOSSIER) : un compte dont
// `responsableDossier` vaut false (ex. administratrice) garde son profil et ses droits mais n'est plus proposé.
// Champ absent (backend pas encore à jour) = proposé, comme avant.
export const peutEtreResponsable = (u?: { responsableDossier?: boolean | null } | null) => u?.responsableDossier !== false;
