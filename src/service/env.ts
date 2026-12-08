export const API_URL = import.meta.env.VITE_API_URL;
/** Ancien serveur du portail client (workflow-pc-backend). Vide en production : voir `appelsPortail` ci-dessous. */
export const API_URL_PORTAIL: string | undefined = import.meta.env.VITE_API_URL_PORTAIL || undefined;

// Base utilisée pour les appels API authentifiés (axios). En dev, quand le backend tourne sur une
// autre machine (ex. via Tailscale), un appel direct à VITE_API_URL est cross-site du point de vue
// du navigateur : les cookies SameSite=Lax ne sont alors jamais attachés aux requêtes XHR/fetch
// (seulement posés au login) — voir PRODUCTION_CHECKLIST.md, "Sécurité des tokens d'auth". On passe
// donc par le proxy Vite dev (vite.config.ts, /api → VITE_API_URL) qui rend la requête same-origin
// du point de vue du navigateur — activé en définissant VITE_API_PROXY_URL=/api dans .env.local.
// Par défaut (rien défini, notamment en prod où le proxy Vite dev n'existe pas), on retombe sur
// API_URL, comportement inchangé.
export const API_PROXY_URL = import.meta.env.VITE_API_PROXY_URL || API_URL;

/**
 * Lien vers un fichier du backend (`uploads/...`, PDF générés) pour `<img src>`, `<a href>`, `window.open`.
 * Depuis la mise en ligne, `/uploads` exige la connexion (cookie access_token, 2026-12-04_FICHIERS_PROTEGES_MISE_EN_LIGNE.md).
 * En dev, un lien direct vers VITE_API_URL est cross-site : le cookie SameSite=Lax ne part pas → 401, image vide.
 * On passe donc par la même base que les appels API (proxy /api en dev, /api en prod).
 */
export const urlFichier = (chemin: string): string =>
  /^(https?:|data:|blob:)/.test(chemin) ? chemin : `${API_PROXY_URL}/${chemin.replace(/^\//, '')}`;

// Socket.io. En local, VITE_API_URL est une URL complète (http://pc-portable-back:5050) : on s'y connecte
// directement, comme avant. En production, l'API est servie sur le même domaine que le front, derrière
// nginx (VITE_API_URL=/api) : on se connecte alors au domaine courant (`undefined`) et nginx relaie
// /socket.io/ vers le backend (voir nginx/default.conf.template). VITE_SOCKET_URL permet de forcer une URL.
export const SOCKET_URL: string | undefined =
  import.meta.env.VITE_SOCKET_URL || (API_URL && !API_URL.startsWith('/') ? API_URL : undefined);

// Écrans agents du portail client (formulaires visa / assurance, documents des passagers).
// Le nouveau backend reprend ces routes sous /portail-client/... avec la connexion agent habituelle
// (réponse 2026-12-02_PREPARATION_MISE_EN_LIGNE §6). Tant que VITE_API_URL_PORTAIL est défini (tests en local),
// on garde l'ancien serveur du portail ; sans lui (production), on passe par l'API : /api/portail-client/...
export const PORTAIL_VIA_API = !API_URL_PORTAIL;

/** Lien vers un fichier du portail (`doc.pj`) */
export const urlFichierPortail = (chemin: string): string =>
  /^https?:\/\//.test(chemin) ? chemin
    : PORTAIL_VIA_API ? urlFichier(chemin)
    : `${API_URL_PORTAIL}${chemin}`;
