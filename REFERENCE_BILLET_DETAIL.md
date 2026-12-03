# Billet détail : référence des modifications

> Document de travail pour les changements de la page **Billet détail** (Ticketing → Liste billets → Voir).
> Chaque modification a sa section : état actuel, nouveau comportement, travail front, travail backend, questions.
> On complète ce fichier au fur et à mesure des demandes.

**Fichiers concernés (front)**

| Fichier | Rôle |
|---|---|
| `src/pages/front_office/dossiers-communs/module.ticketing/ticketing.sous.module/Billet.tsx` | Page : en-tête, boutons, modales, handlers |
| `…/components.billet/BilletTable.tsx` | Tableau des lignes (colonne de sélection « Hôtel », actions par ligne) |
| `…/components.billet/BilletActions.tsx` | Boutons du dossier : Approuver · Émettre Billet · Émission directe |
| `…/components.billet/utils/billetStatuts.ts` | Règles d'affichage : libellés, `motifBlocageEmettre`, lignes terminées… |
| `src/app/front_office/billetSlice.ts` | Types (`BilletLigne.emissionDirecte`) et appels API |
| `src/utils/etatVenteCompagnie.ts` | État de vente : compte les émissions directes |

---

## Modification 1 : Émission directe par ligne

### 1.1 Aujourd'hui

- **Où :** bouton **« Émission directe »** (orange) dans `BilletActions`, à côté d'« Émettre Billet ».
- **Quand il est actif :** mêmes conditions qu'« Émettre Billet » (`motifBlocageEmettre`) : toutes les lignes actives en `CLOTURER` (numéros saisis), au moins un achat à envoyer, limite de crédit respectée.
- **Ce qu'il fait :** une confirmation, puis `PUT /billet/:id/emettre-directement` (thunk `emettreBilletDirectement`) :
  - **tout le billet** est émis d'un coup, sans envoyer l'achat à Odoo ;
  - le backend met `emissionDirecte = true` sur les lignes, les passe en achat `VALIDE` et le billet en `BILLET_EMIS`.
- **Le booléen** `BilletLigne.emissionDirecte` existe déjà, mais il n'est rempli **qu'au moment de l'émission**. Il sert à afficher « Émission directe » au lieu de « Émise » (`libelleLigne`), et à compter les émissions directes dans l'état de vente.

**Problème :** c'est tout ou rien. On ne peut pas émettre certaines lignes directement et envoyer les autres à Odoo.

### 1.1 bis Livré par le backend (`FRONTEND_PROMPT_EMISSION_DIRECTE_PAR_LIGNE.md`) : ce qui change par rapport à 1.2 et 1.5

- **Toutes les lignes partent à Odoo** sur « Émettre Billet », y compris les lignes marquées, avec `emission_directe: true`. **C'est Odoo qui les traite autrement.** Chez nous, le circuit ne change pas : `ENVOYE` puis `VALIDE` quand Odoo valide l'achat (`emissionDirecteAt` est rempli à ce moment-là).
- **Une ligne émise directement est payée directement : elle n'entre pas dans l'état de vente** (ni dans celui du tableau de bord). Elle reste dans l'état mensuel par destination, dans l'état d'annulation et dans le contrôle.
- `resumeLignes.aEmettreDirect` : lignes marquées pas encore émises (aussi comptées dans `aEmettre` / `achatRejete`).
- `PUT /billet/:id/emettre-directement` : obsolète, plus appelée par le front.
- Limite de crédit : contrôlée par le front seulement (inchangé).

**Front fait le 26/11/2026** : bouton à bascule « Émission directe » dans l'en-tête (à côté de « Demander un hôtel », les deux modes sont exclusifs), colonne de cases « Directe », bandeau Annuler / Enregistrer (`PATCH /billet/:id/emission-directe`, seules les lignes changées sont envoyées), libellé « À émettre (directe) » et badge « Directe », récapitulatif dans la fenêtre « Émettre le billet », ancien bouton et ancienne confirmation supprimés, lignes directes exclues de l'état de vente compagnies.

### 1.2 Nouveau comportement

L'émission directe devient un **choix par ligne**, fait **avant** l'émission. L'émission elle-même reste sur « Émettre Billet ».

1. **Bouton « Émission directe »** : il fonctionne comme **« Demander un hôtel »**. C'est un bouton à bascule dans l'en-tête, qui **n'émet rien**.
2. **Mode sélection :** au clic, une colonne de **cases à cocher** apparaît dans le tableau des lignes (plusieurs lignes possibles), avec un bandeau d'explication (*« Cochez les lignes à émettre directement, sans passer par Odoo »*) et deux boutons, **Annuler** et **Enregistrer**.
3. **Lignes sélectionnables :** seulement les lignes **avec leurs numéros de billet saisis et pas encore émises** (voir 1.3). Les autres ont la case grisée, avec la raison au survol.
4. **Sélection initiale :** les lignes déjà marquées (`emissionDirecte = true`) sont cochées. Décocher une ligne la remet en émission normale (via Odoo).
5. **Enregistrer** : met à jour le booléen `emissionDirecte` des lignes en base. **Rien n'est envoyé à Odoo.** On recharge le billet et on quitte le mode sélection.
6. **Dans le tableau, hors mode sélection :** une ligne marquée et pas encore émise affiche un petit badge **« Directe »**, pour que l'agent voie le choix.
7. **Circuit inchangé pour toutes les lignes** *(voir 1.1 bis : les lignes marquées partent aussi à Odoo, avec `emission_directe: true`)* : réservation → Approuver (vente envoyée à Odoo) → numéros de billet → Émettre Billet. Le booléen est seulement un attribut de plus sur la ligne.
8. **« Émettre Billet »** (même fenêtre, **référence BC client obligatoire comme d'habitude**) : le backend traite chaque ligne selon son booléen :
   - `emissionDirecte = true` → émise **sans Odoo** (achat `VALIDE` tout de suite, `emissionDirecteAt` rempli) ;
   - `emissionDirecte = false` → achat **envoyé à Odoo**, comme aujourd'hui.
9. **Après émission :** « Émission directe » (ligne émise sans Odoo) ou « Émise » (validée par Odoo), comme aujourd'hui.

### 1.3 Ligne sélectionnable (numéros saisis, pas encore émise)

Décision Q2 : on ne marque une ligne **qu'une fois ses numéros de billet saisis**. Une ligne est **sélectionnable** si **toutes** ces conditions sont vraies (règles de `billetStatuts.ts`) :

| Condition | Règle |
|---|---|
| Dossier non annulé | `billet.statut !== 'ANNULER'` |
| Ligne active (ni annulée, ni remplacée) | `!estTerminee(l)` |
| Pas une ligne de frais d'annulation | `!estLigneFrais(l)` |
| Numéros de billet saisis | `l.statut === 'CLOTURER'` |
| Pas en attente d'Odoo | `!estEnAttente(l)` (`etatOdoo !== 'ENVOYE'`) |
| Achat pas encore validé | `etatOdoo !== 'VALIDE'` |

Concrètement : lignes **« À émettre »** (`CLOTURER`, pas d'état d'achat) et **« Achat rejeté »** (`CLOTURER` + `REJETE`).

Raison affichée au survol d'une case grisée : *« Saisissez d'abord les numéros de billet »*, *« Ligne déjà émise »*, *« Achat en attente d'Odoo »*, *« Ligne annulée ou remplacée »*, *« Ligne de frais d'annulation »*.

### 1.4 Travail front

**`Billet.tsx`**
- États : `choixDirecte: boolean`, `lignesDirectes: Set<string>` (initialisé avec les lignes `emissionDirecte === true` à l'ouverture), `enregistrementDirecte`.
- Bouton à bascule « Émission directe » dans `actions` de `EnTeteDossier`, **à côté de « Demander un hôtel »**, même style (orange quand actif). Les deux modes sont **exclusifs** : ouvrir l'un ferme l'autre.
- Bandeau orange (même structure que celui de l'hôtel), avec compteur *« 2 lignes sélectionnées »* et boutons **Annuler / Enregistrer**. « Enregistrer » est désactivé si rien n'a changé.
- `handleEnregistrerDirecte` : appel du nouvel endpoint (1.5), toast de succès, `fetchBilletById`, sortie du mode.
- Supprimer `confirmEmissionDirecte`, son `ConfirmDialog` et `handleEmissionDirecte`.

**`BilletActions.tsx`**
- Retirer le bouton « Émission directe » (il passe dans l'en-tête de la page), et la prop `onEmissionDirecte`.
- `BilletTable.tsx` : retirer le relais `onEmissionDirecte`.

**`BilletTable.tsx`**
- Nouvelle prop `selectionDirecte?: { ligneIds: Set<string>; onBasculer: (ligneId: string) => void }`.
- Nouvelle colonne **« Directe »** affichée seulement en mode sélection, sur le modèle de la colonne « Hôtel », mais avec des **cases à cocher** (plusieurs lignes possibles). Cases grisées avec la raison au survol pour les lignes non sélectionnables (1.3).
- Badge « Directe » sur les lignes marquées et pas encore émises.

**`billetStatuts.ts`**
- Nouvelle fonction `peutChoisirEmissionDirecte(entete, ligne): string | null`, qui renvoie la raison du refus ou `null` (règles du 1.3).
- `libelleLigne` : pour `CLOTURER` sans état Odoo et marquée → *« À émettre (directe) »*.
- `motifBlocageEmettre` : aujourd'hui, il bloque avec *« Aucun achat à envoyer à Odoo »* s'il n'y a rien à envoyer. Une ligne marquée directe, pas encore émise, doit compter comme « à émettre ».

**`billetSlice.ts`**
- Nouveau thunk `definirEmissionDirecte({ billetId, lignes })` (1.5).
- `emettreBilletDirectement` : à supprimer une fois le backend livré.

**`EmissionBilletModal`** (ouverte par « Émettre Billet ») : référence BC client **toujours obligatoire** (Q4). Ajouter seulement un récapitulatif *« 2 lignes émises directement, 1 ligne envoyée à Odoo »*.

**Droits (Q5)** : responsable du dossier ou ADMIN, comme « Émettre Billet ». Le front n'a pas l'info « responsable » sur cette page aujourd'hui : le bouton reste visible et le refus du backend (`403`, message affiché tel quel) fait foi.

### 1.5 Travail backend (à demander)

**a) Nouvel endpoint : marquer les lignes** (sans Odoo, sans changer de statut)

```http
PATCH /billet/:id/emission-directe
{ "lignes": [ { "ligneId": "…", "emissionDirecte": true }, { "ligneId": "…", "emissionDirecte": false } ] }
```

- Refus `400`, avec un message à afficher tel quel, si une ligne n'appartient pas au billet ou n'est pas modifiable (règles du 1.3 : numéros pas saisis, déjà émise, annulée, remplacée, frais, en attente d'Odoo, dossier annulé).
- Refus `403` si l'agent n'est ni **responsable du dossier** ni **ADMIN** (mêmes droits qu'Émettre).
- Réponse : le billet à jour (même format que `GET /billet/entete/:id/devis`).
- `emissionDirecteParId` : l'agent qui a fait le choix. `emissionDirecteAt` : rempli **seulement à l'émission**.

**b) `PUT /billet/:id/emettre` : traiter les lignes selon le booléen**
- Lignes `emissionDirecte = true` : achat `VALIDE` tout de suite, **pas d'envoi à Odoo**, `emissionDirecteAt = now`.
- Autres lignes : envoi de l'achat à Odoo, comme aujourd'hui.
- Si **toutes** les lignes sont directes : billet en `BILLET_EMIS` tout de suite, aucun envoi Odoo.
- Garder les contrôles actuels (numéros de billet saisis, limite de crédit, **référence BC client obligatoire**, droits).
- Mêmes effets que l'émission directe actuelle pour les lignes directes : état de vente, miles, rappels.

**c) `PUT /billet/:id/emettre-directement`** : à supprimer, ou à garder temporairement le temps de la migration du front.

**d) Modification / reprogrammation (Q6)** : la nouvelle ligne qui remplace une ligne **reprend son `emissionDirecte`**. L'agent peut ensuite le changer, une fois les numéros de la nouvelle ligne saisis.

**e) Lecture** : `GET /billet/entete/:id/devis` renvoie `emissionDirecte` sur chaque ligne (c'est déjà le cas). `resumeLignes` : ajouter `aEmettreDirect`, si possible.

### 1.6 Décisions (validées le 26/11/2026)

| # | Question | Décision |
|---|---|---|
| Q1 | Radio ou cases à cocher ? | **Cases à cocher** : plusieurs lignes d'un coup. |
| Q2 | À partir de quand peut-on marquer une ligne ? | **Une fois les numéros de billet saisis** (`CLOTURER`), tant qu'elle n'est pas émise. |
| Q3 | Une ligne directe passe-t-elle par Approuver ? | **Oui** : même circuit pour toutes les lignes, seul l'attribut `emissionDirecte` s'ajoute. |
| Q4 | Référence BC client si toutes les lignes sont directes ? | **Obligatoire**, comme pour les autres lignes. |
| Q5 | Qui peut marquer une ligne ? | **Responsable du dossier et ADMIN**, comme d'habitude. |
| Q6 | La ligne issue d'une modification reprend-elle le choix ? | **Oui** : elle hérite de l'`emissionDirecte` de la ligne d'origine. |

### 1.7 Vérifications après livraison

- [ ] Le bouton ouvre ou ferme le mode, et ferme le mode « Demander un hôtel » s'il était ouvert.
- [ ] Seules les lignes avec numéros saisis et non émises sont cochables, avec la raison au survol pour les autres.
- [ ] Un agent qui n'est ni responsable ni ADMIN reçoit le message de refus du backend.
- [ ] Enregistrer : le booléen change, **aucun envoi Odoo** dans les envois du billet.
- [ ] Badge « Directe » visible hors mode sélection.
- [ ] Émettre Billet avec un mélange : les lignes directes sont émises sans Odoo, les autres sont envoyées à Odoo.
- [ ] Émettre Billet avec uniquement des lignes directes : le billet passe en `BILLET_EMIS`.
- [ ] Référence BC client demandée même si toutes les lignes sont directes.
- [ ] Modification d'une ligne marquée : la nouvelle ligne est aussi marquée « Directe ».
- [ ] État de vente : les lignes directes n'y apparaissent **pas** (payées directement).
- [ ] Émettre Billet : les lignes marquées partent bien à Odoo avec `emission_directe: true`.

---

## Modification 2 : Consolider la facture du dossier

> Demande backend : `BACKEND_CONSOLIDATION_FACTURE.md`.

### 2.1 Besoin

Dans un dossier, onglet **Liste billets**, un bouton dans l'en-tête de la liste envoie **en une fois** à une API de consolidation toutes les lignes **émises** du dossier, **sauf celles en émission directe**. Rien de l'existant ne change. Chaque ligne reçoit un nouvel état : **envoyée pour consolidation** ou non.

### 2.2 Décisions (26/11/2026)

| Question | Décision |
|---|---|
| Quelles lignes ? | Émises (`CLOTURER` + `VALIDE`) **sauf** `emissionDirecte = true`. |
| Renvoi d'une ligne déjà consolidée ? | **Non** : chaque clic n'envoie que les nouvelles lignes émises. Bouton désactivé s'il n'y en a aucune. |
| Effet sur l'existant | Aucun : statuts, `etatOdoo`, Approuver / Émettre, état de vente inchangés. |
| Frais d'annulation émis | **Inclus** (l'annulation est toujours facturée). |
| Ligne consolidée puis modifiée | **Autorisé** : elle repasse « pas consolidée » et part au prochain clic. Une nouvelle ligne (reprogrammation) démarre « pas consolidée ». |
| Suivi | **Historique** de chaque envoi (réussi ou refusé). |
| API destinataire | **À préciser par le backend.** |

### 2.2 bis Livré par le backend (`FRONTEND_PROMPT_CONSOLIDATION_FACTURE.md`)

- **API de consolidation : Odoo** (`/api/invoice/consolidate`). Le backend attend la décision d'Odoo. Tant qu'Odoo n'a pas livré sa route, le bouton répond `502`.
- ⚠️ **Les lignes en émission directe sont aussi consolidées**, avec `emission_directe: true` (c'est Odoo qui les traite autrement). Elles comptent dans `consolidation.aEnvoyer`. Remplace la décision « sauf directes » du 2.2.
- `reference` : numéro de la facture consolidée renvoyé par Odoo (réponse et suivi).
- Suivi : statuts `ENVOYE`, `ERREUR`, `EN_COURS`.
- Droits : responsable du **module ticketing** du dossier, ou ADMIN.

**Front fait le 26/11/2026** :
- `src/app/front_office/consolidationFacture.ts` : appels `consolider-facture` et `consolidations`, types.
- `SousMenuPrestation/ConsolidationFacture.tsx` : bouton « Consolider la facture (n) » avec confirmation, et panneau « Suivi des consolidations » (date, statut, nombre de lignes, montant, n° de facture, agent, message d'erreur, détail des lignes au clic).
- `PageView.tsx` (Liste billets) : bouton dans l'en-tête (actif si la somme des `aEnvoyer` > 0), colonne « Consolidation » (*3 consolidées · 2 à consolider*), suivi sous le tableau, rechargement après chaque envoi (réussi ou non).
- `BilletTable.tsx` (détail) : badge « Consolidée » avec *le … par …* au survol.

### 2.3 Travail front (prévu avant livraison, voir 2.2 bis pour ce qui est fait)

**`SousMenuPrestation/PageView.tsx`** (onglet Liste billets) :
- Bouton **« Consolider la facture »** dans l'en-tête, à côté de « Plus récent » / « Actualiser », avec un compteur : *« Consolider (2) »*.
- Désactivé si rien à envoyer (`consolidation.aEnvoyer === 0` sur tous les billets), avec la raison au survol.
- Clic → confirmation (*« 2 lignes émises seront envoyées pour la consolidation de la facture. Les lignes en émission directe ne sont pas concernées. »*) → `POST /billet/dossier-commun/:id/consolider-facture` → toast, rechargement de la liste.
- Bouton verrouillé pendant l'envoi (double clic → `409`). Erreurs affichées telles quelles.
- Colonne ou pastille par billet : *« 3 consolidées · 2 à consolider »*.

- Panneau **« Suivi des consolidations »** sous la liste : date, agent, nombre de lignes, statut (envoyé / erreur + message), référence renvoyée par l'API (`GET /billet/dossier-commun/:id/consolidations`).

**`components.billet/BilletTable.tsx`** (détail du billet) :
- Badge par ligne : **« Consolidée »**, avec *« le … par … »* au survol. Une ligne corrigée après consolidation perd le badge (elle sera renvoyée).

**`billetSlice.ts`** :
- Types : `consolidationEnvoyee`, `consolidationEnvoyeeAt`, `consolidationEnvoyeeParId` sur `BilletLigne` ; `consolidation?: { aEnvoyer: number; envoyees: number }` sur `BilletEntete`.
- Thunk `consoliderFactureDossier(dossierCommunId)`.

**Droits :** responsable du dossier ou ADMIN (refus `403` du backend affiché tel quel).

### 2.4 Vérifications après livraison

- [ ] Le bouton envoie toutes les lignes émises pas encore consolidées, **y compris** les lignes en émission directe (2.2 bis).
- [ ] 2ᵉ clic : rien à envoyer, le bouton est désactivé.
- [ ] Badge « Consolidée » sur les lignes envoyées.
- [ ] Statuts des billets et des lignes inchangés après l'envoi.
- [ ] Refus de l'API : message affiché, aucune ligne marquée, envoi visible en erreur dans le suivi.
- [ ] Frais d'annulation émis : envoyés.
- [ ] Correction d'une ligne consolidée : le badge disparaît, la ligne est renvoyée au clic suivant.

