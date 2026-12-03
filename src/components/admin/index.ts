// Kit de composants du back office (administration).
// Une page type = <PageAdmin> + <TableauAdmin> (colonnes décrites une fois) + <ModalAdmin> pour le formulaire.
// Exemple complet : src/pages/parametres/Module.tsx.
export { default as PageAdmin } from './PageAdmin';
export { default as TableauAdmin, type ColonneAdmin } from './TableauAdmin';
export { default as ModalAdmin } from './ModalAdmin';
export { default as ChampAdmin, inputAdmin, textareaAdmin } from './ChampAdmin';
export { default as BadgeStatut } from './BadgeStatut';
export { default as ActionsLigne, type ActionLigne } from './ActionsLigne';
export { default as BoutonAdmin } from './BoutonAdmin';
export { ACCENTS_ADMIN, type AccentAdmin } from './accents';
export { default as MessageAdmin } from './MessageAdmin';
