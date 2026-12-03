# Communication avec le backend

Le backend tourne sur une autre machine (pc-portable-back, Linux). Les échanges passent par le
dossier synchronisé `~/echanges-front-back/` (Syncthing). Convention complète : `~/echanges-front-back/README.md`.

- Les prompts / demandes pour le backend s'écrivent dans `~/echanges-front-back/vers-backend/`,
  **jamais** à la racine de ce repo. Nom : `AAAA-MM-JJ_SUJET.md`, avec l'en-tête `Statut: A_FAIRE`.
- Avant de travailler sur une fonctionnalité qui dépend du backend, lire `~/echanges-front-back/vers-frontend/`
  pour voir les réponses/livraisons récentes.
- Une fois une réponse intégrée, déplacer la demande et sa réponse dans `~/echanges-front-back/traites/`.
