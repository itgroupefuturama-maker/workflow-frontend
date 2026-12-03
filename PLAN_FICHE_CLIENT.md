# Fiche client : notes, panneau latéral, dossier rapide et historique

> Plan de travail. Rien n'est encore codé.
> À réaliser **étape par étape** : chaque étape doit être livrable, testée et commitée seule.

---

## 1. L'idée en une phrase

Donner à l'agent, sur n'importe quel écran, un **panneau à droite** qui affiche tout ce qu'il faut savoir sur un client (infos, notes personnalisées, préférences), qui permet de **créer un dossier en deux clics** et qui donne accès à **l'historique complet** de ce client.

---

## 2. Les 5 fonctionnalités demandées

| # | Fonctionnalité | Ce que voit l'agent |
|---|---|---|
| A | **Notes personnalisées** sur un client facturé ou bénéficiaire | Un titre + un texte libre, ex. « Personnalité : client très capricieuse » |
| B | **Panneau client à droite** | Barre de recherche client → infos (nom, numéro, adresse…) + notes + préférences |
| C | **Contexte automatique dans un dossier** | Dans un dossier, le panneau affiche directement le client facturé du dossier |
| D | **Lier / délier une note** entre clients | Une note d'un client facturé peut aussi être rattachée à un bénéficiaire (et inversement), ou retirée |
| E | **Création rapide de dossier commun** | Depuis le panneau : choisir le(s) module(s), tout le reste est prérempli |
| F | **Historique des transactions du client** | Une page dédiée : tous les dossiers, devis, billets… du client, filtrables et exploitables |
| G | **Limite de crédit (Odoo)** | Limite accordée, encours, disponible : alerte si dépassement |
| H | **Type du client facturé** | Badge SIMPLE / BRONZE / SILVER / GOLD / PLATINIUM, comme pour les bénéficiaires |
| I | **Fiche client complète** dans l'onglet Bénéficiaires du dossier | Tout le détail (notes, préférences, crédit, historique) quand le panneau est trop petit |

---

## 3. Choix recommandés (la « meilleure manière »)

### 3.1 Deux choses différentes à ne pas mélanger

1. **Les notes** : écrites **à la main** par les agents (titre + contenu). Exemple : « Personnalité : très capricieuse », « Paiement : toujours en retard ».
2. **L'historique** : généré **automatiquement** à partir de ce qui existe déjà (dossiers, devis, billets, factures…). Personne ne l'écrit.

Le « suivi complet du client » = les deux réunis dans la fiche client.

### 3.2 Une seule table de notes, pour les deux types de client

Plutôt que deux systèmes séparés (un pour les facturés, un pour les bénéficiaires), **une seule entité `ClientNote`** qui peut être rattachée à un ou plusieurs clients, quel que soit leur type. C'est ce qui rend la fonctionnalité D (lier/délier) simple.

```
ClientNote
  id
  titre            ex. "Personnalité"
  contenu          ex. "Cliente très capricieuse, toujours confirmer par écrit"
  categorie        PERSONNALITE | PREFERENCE | ALERTE | PAIEMENT | AUTRE
  epinglee         boolean  (affichée en premier, en surbrillance)
  auteurId         l'agent qui l'a créée
  createdAt / updatedAt

ClientNoteLien     (une note ↔ plusieurs clients)
  noteId
  clientType       FACTURE | BENEFICIAIRE
  clientId
```

- **Lier** une note à un autre client = ajouter une ligne `ClientNoteLien`.
- **Délier** = supprimer cette ligne (la note reste chez les autres clients).
- **Supprimer** la note = elle disparaît partout.

### 3.3 Ne pas casser l'existant

- Les **préférences actuelles** (`/service-specifique/preferences/:clientBeneficiaireId`, affichées dans `PreferencesModal.tsx`) sont calculées automatiquement par service. On les **garde telles quelles** et on les **affiche en lecture seule** dans le panneau, sous les notes.
- Le module **Profilage** (`PageProfilage.tsx`) reste tel quel. Le panneau peut contenir un lien vers lui.

### 3.4 Panneau = résumé, onglet Bénéficiaires = fiche complète

Le panneau à droite fait ~380 px : il ne peut pas tout afficher confortablement. On sépare donc :

- **Panneau (résumé rapide)** : type, crédit disponible, notes épinglées, 5 dernières transactions, boutons d'action. Il contient un lien « Voir la fiche complète ».
- **Onglet Bénéficiaires du dossier (fiche complète)** : `BeneficiaireListPageForClientFacture.tsx`, affiché dans les `PageView` de chaque module (ticketing, hôtel, visa, assurance, attestation). Aujourd'hui il est peu exploité (conditions tarifaires + liste des bénéficiaires). On le transforme en **vraie fiche client** avec sous-onglets (voir étape 10).

### 3.5 Le panneau = un tiroir global, pas une page

- Un bouton (icône « fiche client ») dans l'**AppBar** l'ouvre et le ferme, sur tous les écrans du front office.
- Il s'ouvre **par-dessus** le contenu à droite (largeur ~380 px), sans casser la mise en page des écrans existants.
- Il est monté **une seule fois** dans `src/layouts/FrontOfficeLayout.tsx`, à côté de `<Outlet />`.
- Son état (ouvert/fermé, client sélectionné) vit dans un petit slice Redux dédié : `clientPanelSlice`.

---

## 4. Ce qu'il faut demander au backend

À envoyer **avant** de coder les étapes 3, 4, 5 et 7. Les étapes 1, 2 et 6 peuvent démarrer **sans le backend**, avec les routes qui existent déjà.

### 4.1 Notes client (nouveau)

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/client-notes?clientType=FACTURE&clientId=…` | Notes d'un client (épinglées en premier) |
| POST | `/client-notes` | Créer : `{ titre, contenu, categorie, epinglee, liens: [{clientType, clientId}] }` |
| PATCH | `/client-notes/:id` | Modifier titre / contenu / catégorie / épinglée |
| DELETE | `/client-notes/:id` | Supprimer la note partout |
| POST | `/client-notes/:id/liens` | Lier à un autre client `{ clientType, clientId }` |
| DELETE | `/client-notes/:id/liens/:clientType/:clientId` | Délier d'un client |

Format de réponse habituel : `{ success, data, message }`.

### 4.2 Coordonnées du client facturé (manquantes aujourd'hui)

L'interface `ClientFacture` (`src/app/back_office/clientFacturesSlice.ts`) n'a **ni téléphone, ni adresse, ni email, ni contact principal, ni WhatsApp**. Pour que le panneau affiche ces infos et que la création rapide les préremplisse, il faut que le backend les ajoute à `/client-factures/:id` :
`telephone`, `email`, `adresse`, `contactPrincipal`, `whatsapp`.

### 4.3 Historique du client (nouveau)

`GET /clients/:clientType/:clientId/historique?page=&limit=&module=&dateDebut=&dateFin=`

Renvoie une liste **unifiée et triée par date** :

```
{
  date,
  type:      DOSSIER | DEVIS | BILLET | FACTURE | ANNULATION | ...,
  module:    ticketing | hotel | visa | ...,
  reference: numéro du dossier ou du billet,
  libelle:   texte court,
  montant?:  nombre,
  statut,
  lien:      { dossierCommunId, enteteId? }   // pour ouvrir l'écran
}
```

Il faut aussi des **totaux** : nombre de dossiers, chiffre d'affaires, et date du dernier dossier.

### 4.4 Type du client facturé (nouveau champ)

Le bénéficiaire a déjà `typeClient` (`clientBeneficiairesSlice.ts`). Il faut **le même champ sur le client facturé** :

- `typeClient` : `SIMPLE | BRONZE | SILVER | GOLD | PLATINIUM` (mêmes valeurs que les bénéficiaires) ;
- renvoyé par `GET /client-factures` et `GET /client-factures/:id` ;
- accepté par `POST /client-factures` et `PATCH /client-factures/:id` ;
- valeur par défaut des clients existants : `SIMPLE`.

### 4.5 Limite de crédit Odoo (dès qu'Odoo fournit l'API)

**Principe :** le front n'appelle **jamais Odoo directement**. Le backend interroge Odoo et nous renvoie le résultat (comme pour les billets).

`GET /client-factures/:id/credit` renvoie :

```
{
  limiteCredit:      nombre   // limite accordée dans Odoo
  encours:           nombre   // montant déjà utilisé / non réglé
  disponible:        nombre   // limiteCredit - encours
  devise:            "MGA"
  depassement:       boolean
  dateSynchro:       date     // dernière lecture Odoo
  source:            "ODOO"
}
```

- Si Odoo ne répond pas : `success: false` avec un message clair. Le front affiche « Crédit indisponible (Odoo) » **sans bloquer** le reste de la fiche.
- À préciser avec le backend : faut-il un cache côté backend (ex. 5 min) pour ne pas interroger Odoo à chaque ouverture du panneau ?
- **En attente** : l'API Odoo n'est pas encore fournie. Cette partie se fait en dernier.

### 4.6 Droits (à décider, voir §7)

Proposition : tout agent connecté peut **lire et créer** une note ; seul l'**auteur** ou un profil **Gestion** peut **modifier ou supprimer**. Le backend renvoie 403 sinon.

> Les étapes 1, 2 et 6 peuvent démarrer **sans le backend**. Les étapes 3, 4, 5 et 7 attendent §4.1 à §4.3, l'étape 8 attend §4.4 et l'étape 9 attend §4.5 (API Odoo).

---

## 5. Plan étape par étape

> Chaque étape se termine par : `npx tsc -b` sans erreur (vider `node_modules/.tmp/*.tsbuildinfo` si on a touché `store.ts`), test manuel, commit.

### Étape 1 : Squelette du panneau (sans backend)

- Créer `src/app/front_office/clientPanelSlice.ts` : `{ open, clientType, clientId }` + actions `openPanel`, `closePanel`, `selectClient`. L'enregistrer dans `store.ts`.
- Créer `src/components/clientPanel/ClientPanel.tsx` : tiroir à droite, bouton fermer, zone de recherche vide.
- Monter `<ClientPanel />` dans `FrontOfficeLayout.tsx`.
- Ajouter le bouton d'ouverture dans l'AppBar.

**Terminé quand :** le tiroir s'ouvre et se ferme sur tous les écrans sans décaler leur contenu.

### Étape 2 : Recherche client + infos (sans backend)

- Barre de recherche dans le panneau, branchée sur l'existant : `GET /client-factures?search=…` (déjà utilisé par `fetchClientFacturesPaginated`).
- Au clic sur un résultat → `GET /client-factures/:id` → afficher :
  - code, libellé, statut, profil de risque, agent assigné ;
  - liste des **bénéficiaires** (cliquables → affiche le bénéficiaire dans le panneau) ;
  - **préférences** existantes (lecture seule, même rendu que `PreferencesModal.tsx`).
- Liens rapides : « Fiche bénéficiaire » (`dossiers-communs/client-beneficiaire/:id/infos`), « Spécification client » (`dossiers-communs/specification-client/:id`), « Profilage ».

**Terminé quand :** on retrouve n'importe quel client facturé en 3 caractères tapés et on voit ses infos.

### Étape 3 : Notes personnalisées (backend §4.1 requis)

- Créer `src/app/front_office/clientNotesSlice.ts` (fetch / create / update / delete).
- Dans le panneau, une section **Notes** :
  - notes épinglées en haut, avec un badge couleur par catégorie (ALERTE en rouge, PERSONNALITE en violet…) ;
  - bouton « + Note » → mini-formulaire : titre, catégorie, contenu, case « épingler » ;
  - modifier / supprimer (selon les droits) ;
  - auteur et date en petit sous chaque note.

**Terminé quand :** un agent ajoute « Personnalité : très capricieuse » et un autre agent la voit immédiatement en ouvrant ce client.

### Étape 4 : Contexte automatique dans un dossier

- Quand l'agent est **dans un dossier** (écrans sous `dossiers-communs/:id/gerer` et les pages modules ticketing/attestation/… qui ont un dossier courant), le panneau charge **automatiquement le client facturé de ce dossier**.
- Source : `state.dossierCommun.currentClientFactureId` (déjà rempli par `setCurrentClientFactureId` à l'ouverture d'un dossier). À vérifier sur chaque module.
- Un bandeau en haut du panneau : « Client du dossier n° XXX ». La recherche reste possible pour consulter un autre client.
- Optionnel : si le client a une note **ALERTE épinglée**, afficher un petit point rouge sur le bouton de l'AppBar pour attirer l'œil.

**Terminé quand :** en ouvrant un dossier puis le panneau, on voit directement le bon client sans rien chercher.

### Étape 5 : Lier / délier une note entre clients (backend §4.1 requis)

- Sur chaque note : menu « Lier à un autre client » → sélecteur limité aux **bénéficiaires du client facturé** (et inversement, depuis un bénéficiaire, à ses clients facturés).
- Chaque note affiche les clients auxquels elle est liée (petits badges). Une croix sur un badge = délier.
- Confirmation avant de supprimer définitivement une note liée à plusieurs clients (« Cette note est aussi liée à 2 autres clients »).

**Terminé quand :** une note créée sur le client facturé apparaît aussi sur le bénéficiaire lié, et disparaît de lui seul après « délier ».

### Étape 6 : Création rapide de dossier commun (sans backend au départ)

**Version 1 (simple, sans backend) :**
- Bouton « Créer un dossier pour ce client » dans le panneau.
- Navigue vers `dossiers-communs/nouveau` en passant `clientFactureId` dans le `state` de navigation.
- Modifier `DossierCommunForm.tsx` pour lire ce `state` et **présélectionner le client** au montage. Les suggestions de collaborateurs par module se déclenchent déjà toutes seules (appel `/prestations/:moduleId/clientFact/:clientFactureId`).

**Version 2 (vraiment rapide, après §4.2) :**
- Mini-formulaire **directement dans le panneau** : cases à cocher des modules, et c'est tout.
- Contact principal, WhatsApp, etc. préremplis depuis la fiche client ; collaborateurs = suggestions automatiques.
- Bouton « Créer » → `createDossierCommun` (thunk existant) → toast + lien « Ouvrir le dossier ».

**Terminé quand :** depuis le menu des modules, on crée un dossier ticketing pour un client en moins de 10 secondes.

### Étape 7 : Page Historique client (backend §4.3 requis)

- Nouvelle route : `dossiers-communs/client/:clientType/:clientId/historique` → `PageHistoriqueClient.tsx`.
- Accessible depuis le panneau (« Voir tout l'historique ») et depuis la liste des clients.
- Contenu :
  - en-tête : nom du client + 3 chiffres (nombre de dossiers, CA total, dernier dossier) ;
  - filtres : module, période, type de transaction ;
  - tableau paginé (même style que les autres listes, avec skeletons au chargement) ; chaque ligne ouvre l'écran concerné ;
  - export Excel/CSV (plus tard, pour l'exploitation des données).
- Dans le panneau, un aperçu : les **5 dernières transactions**.

**Terminé quand :** on voit en une page tout ce qu'un client a fait, et on peut cliquer pour ouvrir n'importe quel dossier.

### Étape 8 : Type du client facturé (backend §4.4 requis)

- Ajouter `typeClient` à l'interface `ClientFacture` (`src/app/back_office/clientFacturesSlice.ts`) et aux payloads create/update.
- Ajouter un select « Type de client » dans `src/pages/parametres/client.facture/ClientFactureForm.tsx` (mêmes options que pour le bénéficiaire).
- **Factoriser le badge** : aujourd'hui les couleurs par type sont recopiées à plusieurs endroits (`TYPE_STYLE` dans `PageProfilage.tsx`, `typeClientConfig` dans `HotelReservationModal.tsx` et `ReservationModal`, cartes dans `BeneficiaireListPageForClientFacture.tsx`). Créer un seul composant `src/components/TypeClientBadge.tsx` et l'utiliser pour les deux types de clients.
- Afficher le badge : dans le panneau (à côté du nom), dans la liste des clients facturés et dans la fiche complète.

**Terminé quand :** on peut mettre un client facturé en GOLD dans le paramétrage et le badge apparaît partout avec les mêmes couleurs que pour un bénéficiaire GOLD.

### Étape 9 : Limite de crédit Odoo (backend §4.5 + API Odoo requis, à faire en dernier)

- Thunk `fetchClientCredit(clientFactureId)` dans `clientFacturesSlice.ts` (ou dans un petit slice dédié).
- Dans le panneau : un bloc **Crédit** avec :
  - une jauge « encours / limite » (vert < 80 %, orange 80–100 %, rouge si dépassement) ;
  - le montant disponible en gros ;
  - « Mis à jour il y a X min (Odoo) » ;
  - si erreur : « Crédit indisponible » en gris, sans bloquer le reste.
- Dans la **création rapide de dossier** (étape 6) : si `depassement = true`, afficher un avertissement orange « Limite de crédit dépassée ». **Ne pas bloquer** la création, sauf si la direction décide le contraire (§7).
- Ne pas confondre avec les **conditions de crédit** déjà affichées (Crédit 15 j / 30 j / 60 j / 90 j dans `BeneficiaireListPageForClientFacture.tsx`) : celles-là sont des **taux**, la limite Odoo est un **montant**.

**Terminé quand :** en ouvrant un client, on voit son crédit disponible lu dans Odoo, et un client en dépassement est signalé en rouge.

### Étape 10 : Fiche client complète dans l'onglet Bénéficiaires

`BeneficiaireListPageForClientFacture.tsx` est déjà affiché dans chaque dossier (ticketing, hôtel, visa, assurance, attestation) avec le `clientFactureId` du dossier. On le transforme en **fiche client complète** avec des sous-onglets :

| Sous-onglet | Contenu | Dépend de |
|---|---|---|
| **Infos & conditions** | Nom, type (badge), coordonnées, agent assigné + conditions tarifaires déjà affichées (taux, crédit 15/30/60/90 j) | §4.2, §4.4 |
| **Crédit** | Bloc crédit Odoo en grand + détail | §4.5 |
| **Bénéficiaires** | La liste actuelle (tableau / cartes) : inchangée | — |
| **Notes** | Gestion complète des notes (filtrer par catégorie, rechercher, lier/délier) : même composants que le panneau, en pleine largeur | §4.1 |
| **Préférences** | Préférences par service (rendu de `PreferencesModal.tsx`), pour le facturé et chaque bénéficiaire | — |
| **Historique** | Le tableau de l'étape 7 intégré, filtré sur ce client | §4.3 |

Règles :

- **Réutiliser** les composants du panneau (`src/components/clientPanel/*`) : on ne code pas deux fois la même chose.
- Le lien « Voir la fiche complète » du panneau ouvre le dossier sur cet onglet, via `location.state.targetTab` (déjà géré dans `PageView.tsx`).
- Les sous-onglets qui attendent le backend sont simplement **masqués** tant que l'API n'existe pas.
- Vérifier sur chaque module l'accès à cet onglet : dans `ticketing/…/SousMenuPrestation/PageView.tsx`, l'entrée `beneficiaire` du tableau `tabs` est **commentée**. Il faut confirmer comment l'agent y accède aujourd'hui et le rendre visible (renommer l'onglet en « Fiche client »).

**Terminé quand :** dans n'importe quel dossier, l'onglet « Fiche client » montre tout sur le client facturé, sans avoir besoin du panneau.

---

## 6. Ordre conseillé pour lundi

1. **Envoyer le prompt backend** (§4.1 à §4.4) en premier, puisqu'il faut de toute façon attendre sa réponse. Garder §4.5 (Odoo) pour quand Odoo aura fourni l'API.
2. Pendant ce temps : **étapes 1 → 2 → 6 (version 1)**, puis le **squelette de l'étape 10** (sous-onglets Infos, Bénéficiaires, Préférences, qui existent déjà). Tout cela marche sans backend.
3. Dès que le backend répond : **8 (type client)** → **3 → 4 → 5** → **6 (version 2)** → **7**, en complétant les sous-onglets de l'étape 10 au fur et à mesure.
4. Quand l'API Odoo est disponible : **étape 9 (crédit)**.

---

## 7. Questions à trancher avant de coder

1. **Droits sur les notes** : la proposition du §4.4 vous convient-elle ?
2. **Catégories** : PERSONNALITE / PREFERENCE / ALERTE / PAIEMENT / AUTRE suffisent-elles, ou faut-il une liste paramétrable dans le back-office ?
3. **Visibilité** : une note est-elle visible par **tous** les agents, ou seulement par ceux qui gèrent ce client ?
4. **Historique** : quelles transactions comptent ? (dossiers, devis, billets, factures, annulations, SAV, visa, hôtel… lesquelles en priorité ?)
5. **Client portail** : les notes ne doivent **jamais** être visibles côté portail client. À confirmer au backend.
6. **Crédit dépassé** : simple avertissement, ou faut-il **bloquer** la création d'un dossier ?
7. **Type client facturé** : saisi à la main dans le paramétrage, ou calculé automatiquement (comme le profilage des bénéficiaires) ?

---

## 8. Fichiers concernés (repère)

| Fichier | Rôle |
|---|---|
| `src/layouts/FrontOfficeLayout.tsx` | Monter le panneau |
| AppBar (composant importé par le layout) | Bouton d'ouverture |
| `src/app/store.ts` | Enregistrer les nouveaux slices |
| `src/app/front_office/clientPanelSlice.ts` | **nouveau** : état du panneau |
| `src/app/front_office/clientNotesSlice.ts` | **nouveau** : CRUD des notes |
| `src/components/clientPanel/*` | **nouveau** : panneau, section notes, recherche, création rapide |
| `src/app/back_office/clientFacturesSlice.ts` | Réutilisé : recherche, détail, préférences |
| `src/app/front_office/dossierCommunSlice.ts` | Réutilisé : `createDossierCommun`, `currentClientFactureId` |
| `src/pages/front_office/dossiers-communs/module.dossier.commun/DossierCommunForm.tsx` | Préremplissage via le `state` de navigation |
| `src/pages/front_office/dossiers-communs/module.client.beneficiaire/PreferencesModal.tsx` | Rendu des préférences à réutiliser |
| `src/routes/FrontOffice.routes.tsx` | Nouvelle route historique |
| `PageHistoriqueClient.tsx` | **nouveau** : page historique |
