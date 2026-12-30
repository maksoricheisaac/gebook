# Plan de travail — refonte GeBook sur le design validé

Ce document est le plan que je suis jusqu'à la fin de la refonte. Il dit dans
quel ordre les écrans sont traités, ce qui bloque quoi, et à quelles conditions
un lot est considéré comme terminé.

L'inventaire écran par écran reste dans [REFONTE_DESIGN_VALIDE.md](./REFONTE_DESIGN_VALIDE.md),
qui fait foi pour l'état de chaque page. Ici : l'ordre et la méthode.

Référence visuelle : `reports/GeBook-maquettes.pdf` (102 écrans).

---

## 1. Ce qui est déjà fait

| Lot | Écrans | Commit |
| --- | --- | --- |
| Coquille publique + « Publier » | en-tête, pied de page, `/publier` | `afe49f3` |
| Renommage « espaces » → « éditeurs » | `/editeurs`, redirections 308 | `7fba1e0` |
| Tri et filtre prix côté API | `GET /works` | `c197adb` |
| Accueil | `/` | `563a55b` |
| Catalogue | `/livres`, recherche, état vide | `f48302e` |
| Filtre auteurs par genre côté API | `GET /authors?category=` | `e307c7e` |
| Fiche livre et auteurs | `/livres/[slug]`, `/auteurs`, `/auteurs/[slug]` | `74c8d48` |
| FAQ et pages d'erreur | `/faq`, 404, 500 | `e706534` |
| Pages éditoriales | `/a-propos`, `/contact`, pages juridiques | `eb6b534` |
| Tunnel d'achat | `/panier`, identification, `/paiement/[n]`, confirmation | ce lot |

---

## 2. Décisions d'architecture

Elles sont prises une fois, ici, et ne sont pas rediscutées à chaque lot.

### 2.1 Un seul back-office, pas trois

Le document dessine trois espaces d'administration — auteur, éditeur,
administration GeBook — avec deux barres latérales différentes. Le dépôt a
**une** application `admin/`, dont la navigation porte déjà des drapeaux
`platformOnly` et `financeOnly` (`admin/src/components/admin/shell/admin-nav.ts`),
et dont les routes API (`admin/works`, `admin/authors`…) sont gardées par
`AuthGuard + TenantAccessGuard` : tout membre d'un espace actif y accède, RLS
tranchant le détail des droits.

L'architecture existante correspond donc déjà au document. Le travail consiste à
aligner les groupes, les libellés et les écrans sur la maquette, **pas** à créer
une seconde application. Créer un back-office auteur dans `web/` serait
exactement l'architecture parallèle que le brief interdit.

Conséquence : `web/app/(site)/auteur/tableau-de-bord` reste la porte d'entrée
côté site public, et renvoie vers `admin/`.

### 2.2 L'écriture d'œuvre existe déjà côté API

`POST /admin/works`, `POST /admin/works/:id/formats`,
`POST /admin/works/:id/formats/:formatId/file`, `POST /admin/works/:id/cover` :
tout le nécessaire est en place et scopé par tenant. Les écrans « Mes œuvres »
et « Création d'une œuvre » de l'espace auteur ne sont donc **pas** bloqués par
une absence d'API, contrairement à ce que supposait la première lecture. Ils
sont bloqués par rien.

### 2.3 Ce qui est vraiment bloqué

| Besoin | Constat | Lot concerné |
| --- | --- | --- |
| Mes téléchargements | ~~Il manque une route de lecture.~~ **Résolu** : `GET /library/downloads` livrée avec l'écran `/mes-telechargements` (B2). | Lot 3 |
| Notifications | Aucun module API. | Lot 6 |
| Meilleures ventes publiques | `authors/me/sales` est privé et par auteur ; aucun classement agrégé. | déjà documenté, hors lot |
| Citation d'autrice | Aucun champ `quote`. | déjà documenté, hors lot |
| Lettre d'information | Marquée « à confirmer » par le document. | décision produit |
| Taille de fichier | Absente de `WorkFormatResponse`. | déjà documenté, hors lot |
| Tri par prix | Le prix d'une œuvre est le minimum de ses formats : Prisma ne sait pas l'ordonner sans vue dédiée. | déjà documenté, hors lot |

Chaque blocage donne lieu à une tâche backend distincte, décrite dans le lot qui
la rencontre, et **jamais** simulée côté interface.

### 2.4 Règles que je ne contourne pas

- Une redirection vers un prestataire n'est jamais une preuve de paiement. Seul
  le webhook ouvre un accès.
- Aucun bouton décoratif, aucun filtre d'apparat, aucun chiffre inventé. Si une
  donnée n'existe pas, l'écran le dit ou le bloc disparaît.
- La protection côté interface ne remplace jamais le guard NestJS.
- Les tests ne sont pas modifiés pour faire taire un échec.
- Pas de renommage ni de déplacement d'application sans nécessité technique.

---

## 3. La boucle de travail, à chaque lot

Toujours la même, dans cet ordre :

1. **Lire la maquette** du lot (`pdftotext -layout`), relever le texte exact.
2. **Auditer le code** concerné : routes API réelles, composants existants,
   conventions du dossier. Aucune supposition tirée d'une doc ancienne.
3. **Construire**, en réutilisant le système de composants plutôt qu'en
   dupliquant. Toute règle métier affichée est vérifiée dans le code qui la
   porte.
4. **Vérifier** : `pnpm typecheck`, `pnpm lint`, `pnpm test`, `lint:arch` du
   paquet touché, `build` quand le lot touche `web` ou `admin`. Pour un lot API :
   les e2e du module.
5. **Contrôle visuel** à 1440 / 768 / 390 px, maquette à côté, et **essai réel
   des interactions** — un filtre se clique, un formulaire se soumet, un bouton
   « Réessayer » se vérifie.
6. **Documenter** dans `REFONTE_DESIGN_VALIDE.md` : état des écrans, et tableau
   des écarts assumés avec leur raison et leur suite.
7. **Commit et push**, message en français, fichiers relus, aucun secret.

Un lot n'est annoncé terminé que si les sept étapes sont passées. « Non testé »
se dit ; cela ne se tait pas.

### Jeu de données pour le contrôle visuel

La base de développement est vide, et `api/prisma/seed.ts` refuse délibérément
de semer tenants, auteurs et œuvres. Le contrôle visuel passe donc par un faux
backend jetable, hors dépôt, qui sert les exemples du document lui-même. Rien
n'est écrit en base. Pour les écrans qui demandent un compte authentifié
(tunnel d'achat, espaces), ce faux backend ne suffira pas : le lot 4 ouvre sur
la mise en place d'un jeu de données de développement, décrite en 4.4.

---

## 4. Les lots, dans l'ordre

### Lot 1 — Pages éditoriales restantes *(court)*

`/a-propos`, `/contact`, `/cgu`, `/cgv`, `/confidentialite`.

Le texte juridique existe déjà et décrit le fonctionnement réel ; ce qui manque
est la mise en page du document : colonne « Sommaire » ancrée à gauche, titres
numérotés à droite. Le formulaire de contact existe (`POST /contact`) et doit
rester fonctionnel.

Au passage : le motif de grille sans colonne explicite sous `lg`, qui fait
déborder la grille, traîne encore dans `a-propos`, `contact`, l'accueil et
`paiement/[orderNumber]`. Corrigé ici pour les deux premiers.

*Terminé quand* : les cinq pages suivent la maquette, le sommaire ancre
réellement, le formulaire de contact envoie et affiche l'échec comme la
réussite.

### Lot 2 — Tunnel d'achat *(le plus gros, le plus sensible)*

Huit écrans plus quatre états d'échec : récapitulatif et format, identification
(connexion et création de compte insérées dans le tunnel), moyen de paiement,
initialisation, paiement en attente, vérification en cours, paiement réussi,
confirmation de commande ; échoué, annulé, expiré, prestataire injoignable.

Fil conducteur de la maquette : un indicateur à quatre étapes — Récapitulatif,
Identification, Paiement, Confirmation — et la mention « Paiement protégé ».

Points durs :

- Le panier est **multi-article** et la maquette décrit un récapitulatif à un
  article. L'écran doit tenir les deux sans mentir sur le total.
- Les états 4 à 7 sont des états *serveur*, pas des pages distinctes : ils se
  lisent sur `GET /orders/:orderNumber` et `GET /orders/:orderNumber/payments`.
  Aucun d'eux ne doit être atteignable autrement que par l'état réel.
- « Paiement réussi » ne s'affiche que sur confirmation serveur. Revenir d'une
  page prestataire n'est pas une preuve.
- Les durées d'expiration et de vérification sont marquées « à fixer » par le
  document : je ne les invente pas, je lis ce que l'API renvoie.

Je **ne touche pas** aux webhooks, au calcul des commissions ni aux
autorisations d'accès : si le tunnel révèle un manque, il devient une tâche
backend séparée, soumise avant d'être écrite.

*Terminé quand* : une commande se règle de bout en bout contre un prestataire
en mode test, chaque état d'échec est atteint pour de vrai et affiché, et
aucun accès n'est ouvert sans webhook.

**État au 29 décembre 2026 : fait, avec une réserve nommée.** Les onze écrans
atteignables sont construits et chacun a été atteint pour de vrai en
navigateur, par l'état serveur qui le justifie : choix du moyen de paiement,
ouverture d'une tentative, attente, vérification, confirmation, échec,
annulation, statut inconnu (un vrai 503 de
`POST /payments/:id/status`), commande sans suite, et le passage complet
achat → notification de règlement → confirmation. La page de confirmation
refuse une commande impayée (redirection 307 vérifiée).

~~La réserve : ce parcours a été joué contre un **faux backend**.~~ **Levée le
29 décembre 2026** : voir « Recette du lot 2 » ci-dessous.

### Recette du lot 2 contre l'API réelle

**Faite le 29 décembre 2026, contre NestJS, PostgreSQL, le pilote de paiement
factice et un collecteur de courrier local** (Mailpit, la connexion exigeant un
code à usage unique par e-mail qui n'est contourné nulle part). Jeu de données :
celui de la tâche B1.

Ce qui a été joué, du catalogue à la bibliothèque : ajout au panier, connexion
par mot de passe puis code e-mail, création de commande réelle
(`GB-20261229-9JSQP3`), ouverture d'une tentative chez le prestataire,
règlement notifié, confirmation, bibliothèque, téléchargement.

Les invariants, vérifiés en base et non à l'écran :

- avant le règlement : commande `awaiting_payment`, **bibliothèque vide**,
  aucune répartition de vente ;
- après la notification : commande `paid`, paiement `successful` au montant
  attendu, **une ligne de bibliothèque `active`**, **une répartition de vente** —
  le tout dans la transaction du webhook ;
- après un **échec** notifié sur une seconde commande : commande `failed`,
  **bibliothèque inchangée** ;
- après annulation : commande `cancelled`, toujours aucun accès ouvert.

Contrôles d'accès : le fichier acheté se télécharge (`application/pdf`,
3 372 octets, le PDF du jeu de données) pour son acheteuse ; **404** pour un
autre compte connecté, **401** sans session, **404** sur la commande d'autrui,
et la page de confirmation d'une commande impayée redirige. Quatre e-mails
transactionnels sont réellement partis, dont la notification de vente à
l'éditrice.

**Quatre défauts trouvés et corrigés**, tous de mon fait au lot 2 sauf le
premier, qui préexistait :

1. **La clé Turnstile de développement était une clé secrète, pas une clé
   site.** Le widget anti-robot ne se chargeait donc jamais : connexion et
   inscription étaient impossibles sur tout poste sans compte Cloudflare.
2. **L'écran de paiement bloquait quand le prestataire ne propose aucun
   opérateur**, alors que `listChannels()` est facultative, que
   `providerChannel` est optionnel sur `POST /payments`, et que
   `PaymentsService.listChannels()` décrit noir sur blanc le comportement
   attendu. Aucun règlement n'était possible avec le prestataire de simulation.
3. **Une commande annulée annonçait « Votre paiement est en cours »** :
   `paymentStage()` regardait la tentative en vol avant le statut de la
   commande, et `cancel` ne touche pas à la tentative ouverte chez le
   prestataire.
4. **Trois énoncés faux** : un e-mail de refus attribué à l'opérateur alors que
   GeBook l'envoie, un message annoncé « sur votre téléphone » sans qu'aucun
   opérateur ait été choisi (icône de téléphone comprise), et un titre qui
   demandait « Comment souhaitez-vous payer ? » sans rien offrir à choisir.

Deux tests ont changé de contenu : celui qui figeait le blocage du point 2
affirmait l'inverse du contrat d'API, il affirme désormais ce que le contrat
dit. Trois tests ont été ajoutés sur les points 3 et 4.

Quatre manques backend relevés en construisant ce lot sont décrits dans
`REFONTE_DESIGN_VALIDE.md` (B4 à B7) et repris au §5 ci-dessous. Aucun n'a été
contourné : l'écran dit moins, plutôt que de dire faux.

### B1 — Jeu de données de développement

**État au 29 décembre 2026 : fait.** `api/src/commands/dev-data.ts`, lancée par
`pnpm db:dev-data`, pose en base locale ce que `seed.ts` n'a pas le droit de
poser : 4 comptes vérifiés, 2 espaces de types différents, 4 auteurs dont deux
sans compte, 9 œuvres avec leurs formats, leurs prix en XAF, leurs couvertures,
leurs portraits et leurs fichiers PDF. Sept œuvres sont au catalogue public, une
est `tenant_only` et une en brouillon — pas par décoration : sans elles, rien ne
prouve que les règles de visibilité tiennent.

Un quatrième compte s'y est ajouté le 30 décembre 2026 : `admin@gebook.test`,
seul porteur du rôle global `admin`, sans espace. Sans lui, les écrans gardés
par `@Roles('admin')` — commissions, prestataires, retraits, catégories,
journal complet — n'étaient vérifiables qu'avec le compte du propriétaire du
dépôt. Il ne possède aucun espace volontairement : un administrateur plateforme
n'est pas un éditeur, et lui donner les deux casquettes masquerait les 403 que
l'on cherche justement à vérifier.

Vérifié contre l'API réelle : 7 œuvres au catalogue agrégé, l'œuvre
`tenant_only` accessible par lien direct mais absente de l'agrégat, le brouillon
en 404, la recherche plein texte qui répond (elle passe par les traductions, pas
par `works.title` — sans ligne `fr`, elle n'aurait rien trouvé), le filtre par
catégorie, et une couverture réellement servie en `image/webp` par
`/public/...`. Le cycle complet migrations → seed → `db:dev-data` → `--reset` a
été rejoué sur une base jetable, créée puis supprimée : après `--reset`, zéro
œuvre, zéro auteur, zéro espace, zéro compte, et les données de référence
intactes.

La commande ne crée **ni commande, ni paiement, ni ligne de bibliothèque** :
c'est le parcours d'achat qui doit les produire, sinon la recette du lot 2 ne
démontrerait rien. Elle ne crée pas non plus de superadmin — `POST /setup` est
le chemin réel.

**Incident à connaître.** La première exécution s'est faite avec le `.env` du
dépôt, où `STORAGE_DRIVER=r2` : les 21 fichiers fabriqués (9 couvertures, 4
portraits, 8 PDF) sont partis dans le bucket Cloudflare configuré, et le pilote
R2 n'expose aucune suppression.

Ces objets sont restés : ils ne coûtent que ~300 Ko, ils ne sont pas exposés
(bucket privé, `PublicFilesController` seul chemin de sortie, PDF sous
`private/` derrière le droit d'accès de la bibliothèque), et ce sont eux que
l'API locale sert. La commande les annonce désormais au lieu de les empêcher :
un poste de développement qui écrit dans un stockage distant est un choix
légitime — l'API locale lit alors le même stockage — mais elle dit où les
fichiers partent et que ni `--reset` ni le pilote ne les en retireront. Le seul
refus reste `NODE_ENV=production`.

**Suite donnée :** la recette du tunnel d'achat contre NestJS a été jouée sur
ce jeu de données le jour même — voir « Recette du lot 2 » plus haut. Au
passage, le générateur d'aperçus (Book Preview Sandbox) a rasterisé pour de
vrai les PDF fabriqués par cette commande : « Lire un extrait » fonctionne,
filigrane compris.

### Lot 3 — Espace lecteur

À reprendre : `/bibliotheque` (et son état vide « Votre première étagère vous
attend »), `/mes-commandes`, `/mon-espace`, `/mon-espace/securite` à scinder en
« Mon profil » et « Paramètres ».

À créer, routes API disponibles : vue d'ensemble, détail de commande
(`GET /orders/:orderNumber`), mes paiements et détail de paiement
(`GET /orders/:orderNumber/payments`).

**Tâche backend du lot** : « Mes téléchargements » n'avait pas de route de
lecture. Spécification écrite, **validée, puis livrée** :
[`SPEC_B2_LIBRARY_DOWNLOADS.md`](./SPEC_B2_LIBRARY_DOWNLOADS.md) —
`GET /library/downloads`, paginée, triée par `downloadedAt` décroissant
(`NULLS LAST`), limitée au lecteur courant. L'écran, son entrée de navigation
et la route sont arrivés dans le même changement, jamais l'un avant l'autre.

*Terminé quand* : chaque écran lit une vraie route, l'état vide est traité, et
« Mes téléchargements » est soit livré sur une route réelle, soit absent et
documenté.

### Recette de « Mes téléchargements » (B2) contre l'API réelle

Écran ouvert sur l'API de développement (port 3011) avec le compte lecteur
`lectrice@gebook.test`, connexion complète (mot de passe + code à six chiffres
reçu par e-mail) :

| Vérifié | Résultat |
| --- | --- |
| État vide (compte `editrice@gebook.test`, bibliothèque vide) | « Aucun fichier à télécharger » et le bouton vers le catalogue |
| Liste garnie | « Les Eaux du Kouilou », format « Numérique », taille **3,4 Ko** lue sur `WorkFile.fileSize`, dernier téléchargement **29 décembre 2026** lu sur `downloads.downloaded_at` |
| Entrée de navigation | « Mes téléchargements » entre « Ma bibliothèque » et le groupe « Achats », allumée sur la page |

Deux corrections sont nées de cette lecture : l'en-tête « Dernier
téléchargement » tenait sur deux lignes (colonne élargie), et sous `lg` la
taille se retrouvait seule sur une ligne, sans en-tête au-dessus d'elle pour
dire ce qu'elle était — elle rejoint le format, et la date reçoit son libellé.

« Jamais téléchargé » et l'accès révoqué ne sont pas vérifiables sur ce jeu de
données : les deux cas sont couverts par `api/test/library.e2e-spec.ts`.

Le passage à 768 et 390 px n'a toujours pas pu être fait : Chrome refuse de
redimensionner sa fenêtre sur cette machine (elle reste à 1296×736). Reporté au
lot 6, comme pour le reste de l'espace lecteur.

### Lot 3 — livré

Neuf écrans, tous sur des routes réelles :

| Écran | Route | Lecture |
| --- | --- | --- |
| Vue d'ensemble | `/mon-espace` | `/orders/me`, `/library`, `/tenants/me`, `/orders/:n/payments` (commandes en attente seulement) |
| Ma bibliothèque (+ état vide) | `/bibliotheque` | `/library`, `/works` pour « Pour commencer » |
| Mes commandes | `/mes-commandes` | `/orders/me` |
| Commande — détail / en attente | `/mes-commandes/[orderNumber]` | `/orders/:n`, `/orders/:n/payments`, `/library` |
| Mes paiements | `/mes-paiements` | `/orders/me` + `/orders/:n/payments` |
| Paiement — détail | `/mes-paiements/[orderNumber]/[paymentId]` | idem |
| Mon profil | `/mon-espace/profil` | `/auth/me`, écriture `PATCH /auth/me` |
| Paramètres | `/mon-espace/parametres` | `/auth/me/2fa`, écritures `POST /auth/me/password`, 2FA, déconnexion |

Deux fonctions pures nouvelles, testées : `orderTimeline()` et
`paymentTimeline()` (suivi d'une commande et d'une tentative),
`paymentTotals()` (les trois totaux de « Mes paiements », additionnés en
centimes entiers). Vingt-deux cas de test.

Quatre nouvelles tâches backend ouvertes par ce lot, documentées dans
`REFONTE_DESIGN_VALIDE.md` §4 : **B8** confirmation d'un changement d'adresse,
**B9** téléphone dans le profil, **B10** `GET /payments/me`, **B11** filtres et
recherche sur `/orders/me` et `/library`.

### Recette du lot 3 contre l'API réelle

Les huit écrans ont été parcourus dans un navigateur, contre l'API NestJS et la
base de développement — jamais contre des données en dur. Deux comptes : la
lectrice (une commande réglée, une annulée, un ouvrage en bibliothèque) et
l'éditrice (aucune commande), pour voir les écrans garnis et les états vides.

Ce qui a été vérifié :

- le suivi d'une commande réglée affiche les quatre étapes aux heures réelles,
  jusqu'à « Livre ajouté à la bibliothèque » ;
- la commande annulée s'arrête à « Commande annulée », et son fichier n'est pas
  proposé ;
- « Mes paiements » totalise 4 500 FCFA réglés et 15 000 FCFA non aboutis, soit
  exactement les quatre tentatives de la base ;
- le formulaire de profil enregistre réellement : le nom change dans la base et
  dans la barre latérale au même instant ;
- `/mon-espace/securite` redirige bien vers `/mon-espace/parametres` ;
- les états vides de la bibliothèque, des commandes et des paiements
  s'affichent, « Pour commencer » listant de vrais ouvrages du catalogue.

**Un défaut réel trouvé et corrigé.** La commande annulée annonçait « En attente
de règlement » et proposait « Vérifier maintenant » : une tentative restée
`pending` faute de réponse du prestataire était lue comme encore en vol, alors
que la commande n'attendait plus rien. C'est le même raisonnement que le défaut
de `paymentStage()` relevé au lot 2, à un autre endroit. Corrigé par
`effectivePaymentStatus()` — fonction pure, trois cas de test — appliquée aux
trois écrans concernés : détail de commande, liste et détail de paiement.

Quatre points de forme corrigés dans la foulée : « Retour à la librairie »
s'affichait deux fois, les colonnes « Référence » et « Date » se coupaient en
deux, « 1 livre, classés » n'était pas accordé, et le format était écrit deux
fois sous « Votre dernier livre ».

**Non vérifié** : le rendu à 768 et 390 px. Chrome a refusé de redimensionner sa
fenêtre, maximisée sur cet écran. Les grilles sont écrites pour s'empiler, mais
cela n'a pas été constaté — c'est l'objet du lot 6, qui porte précisément sur le
responsive.

### Lot 4 — Espace auteur et éditeur, dans `admin/`

Les deux familles partagent l'application et diffèrent par la navigation, comme
le montrent les deux barres latérales du document.

Éditeur : vue d'ensemble, œuvres, publications, auteurs associés, performances,
finances, paramètres du compte.
Auteur : tableau de bord, mes œuvres, création d'une œuvre (9 étapes), œuvre —
détail et suivi (onglets Suivi / Fiche / Formats et prix / Fichiers), ventes et
revenus.

Tout s'appuie sur des routes existantes : `admin/works` et ses sous-routes,
`tenants/me`, `tenants/statistics`, `commissions/sales`, `revenue`,
`sales/timeseries`, `payouts/balance`.

Les notifications restent dehors : aucun module API (voir 2.3). L'entrée de
navigation n'est pas créée tant que la route n'existe pas.

La commission de 20 %, le circuit de relecture et la notion de co-auteur sont
marqués « à valider » par le document : aucun chiffre n'est écrit en dur,
chacun vient du réglage que l'API expose.

#### Audit d'ouverture du lot 4

L'écriture d'une œuvre par un auteur **n'est pas bloquée** : le §2.3 du document
d'analyse se trompait, et la correction y est écrite. `/admin/works` est gardé
par `TenantAccessGuard`, pas par `@Roles('admin')`, et la policy RLS
`works_insert` autorise nommément un membre de rôle `author` à créer une œuvre
pour son propre profil d'auteur — ce que `admin-works-tenant.e2e-spec.ts`
vérifie déjà. Rien n'est à livrer côté API pour ouvrir l'assistant en neuf
étapes.

Deux manques réels, ouverts en **B12** :

- `AdminListWorksQuery` n'a pas de filtre `status` — les onglets « Publiées /
  En relecture / Brouillons » des deux espaces en dépendent. `GET /admin/works/stats`
  donne déjà les compteurs, mais pas la liste filtrée.
- aucune route n'agrège les ventes par œuvre ni par auteur : « Ventes par
  œuvre » (auteur), « Les plus vendus » (éditeur), le tableau « Finances » et la
  colonne « Ventes 2026 » des listes d'œuvres n'ont pas de source. Les totaux,
  eux, existent (`/admin/tenant/statistics`, `/authors/me/revenue`).

Tant que B12 n'est pas livrée, ces colonnes et ces blocs ne sont pas construits
— aucun chiffre n'est inventé, aucune moyenne n'est présentée pour un total.

#### Ordre de construction

| Étape | Contenu |
| --- | --- |
| 4a | Coquille et navigation : trois barres latérales (plateforme, éditeur, auteur) issues d'une seule liste, selon le rôle dans l'espace actif |
| 4b | Éditeur — vue d'ensemble, œuvres, suivi des publications |
| 4c | Éditeur — auteurs associés, performances, finances, paramètres |
| 4d | Auteur — tableau de bord, mes œuvres, ventes et revenus |
| 4e | Auteur — assistant de création en neuf étapes, œuvre : détail et suivi |

#### Passe de design des espaces de compte (intercalée après 4b)

Demandée en cours de lot : la couleur des barres, le placement des liens, des
cartes et des tableaux, et les paginations.

- Barres de navigation au marine dominant (`--sidebar` sur `--ink-900`), barre
  supérieure blanche, zone de travail sur l'ivoire ; l'entrée courante porte un
  filet or. L'espace lecteur reçoit le même traitement à partir de `lg`, où sa
  navigation est une colonne.
- Pagination unifiée dans `@gebook/shared/domain/pagination` : numéros
  condensés, et la ligne de repère du document — « Œuvres 1 à 3 sur 7 ». Les six
  listes du back-office et les quatre listes du site la portent.
- Rayons de panneau corrigés (`rounded-lg` → `rounded-panel`), tuiles de chiffres
  alignées, colonne d'identifiants tronqués retirée des tableaux.

Reste : la passe 768 / 390 px, qui attend toujours que le navigateur accepte de
se redimensionner (lot 6).

#### Étape 4c livrée

- **B12b d'abord** : sans agrégation des ventes, « Performances » et
  « Finances » n'auraient été que des titres. Quatre routes livrées côté API
  (voir `REFONTE_DESIGN_VALIDE.md` §4).
- **Performances commerciales** : exemplaires vendus jour par jour (en barres —
  un exemplaire est une unité entière), répartition par œuvre et par format.
- **Finances** : ventes brutes, commissions, revenus nets, et le tableau par
  œuvre du document. Une colonne « Frais » s'y ajoute : le prestataire de
  paiement prélève sa part avant la commission, et sans elle la ligne ne se
  referme pas. Export CSV construit depuis les lignes affichées.
- **Auteurs associés** : colonne « Ventes » (exemplaires de l'année), visible
  seulement pour les rôles que la policy RLS laisse lire les ventes.
- **Vue d'ensemble** : le bloc « Les plus vendus » du document, enfin fondé sur
  un vrai classement.
- **Paramètres éditeur** : déjà livrés avant ce lot, et plus complets que le
  document (logo, couverture, réseaux). Le bloc « Notifications » de la maquette
  reste absent : aucun module API ne le porte (tâche B3).

#### Étape 4d livrée

- **Un espace auteur dans le back-office**. L'auteur indépendant possède son
  propre tenant (`independent_author`) : jusqu'ici `adminSpaceKind` le rangeait
  parmi les éditeurs, puisqu'il en est le `owner`. Il reconnaît désormais le
  type du tenant, et l'espace auteur passe avant la branche financière.
- **Vue d'ensemble** : « Bonjour {prénom} », quatre tuiles (œuvres, exemplaires
  vendus, revenus nets, commissions), exemplaires jour par jour, et « Ventes par
  œuvre ». Sans fiche d'auteur rattachée au compte, un état vide l'explique au
  lieu d'afficher des zéros trompeurs.
- **Ventes et revenus** (`/ventes`) : ventes brutes, commissions, revenus nets,
  solde disponible, courbe des revenus, et l'historique vente par vente —
  date, œuvre, commande, format, prix, commission, part de l'auteur, état du
  reversement. Export CSV des lignes affichées, le nom du fichier portant la
  page puisque l'API pagine.
- **Le solde n'est pas un virement**. Aucun reversement automatique n'existe
  côté API : la tuile le dit en toutes lettres plutôt que de laisser croire à
  un versement effectué.
- **Un relais `/api/auteur`** : `adminFetch` préfixe `/api/admin`, réservé aux
  routes `admin/*` gardées par `TenantAccessGuard`. Les routes `authors/me/*`
  sont gardées autrement ; elles passent par un relais distinct, en lecture
  seule (GET), plutôt que d'élargir le relais d'administration.
- **Deux agrégations API** (B12b, suite) : `GET /authors/me/sales/works` et
  `/sales/units-timeseries`, calculées sur `sale_distributions` et bornées à
  l'`author_id` du demandeur.
- **Recette réelle** : un achat complet depuis le site public (commande
  `GB-20261230-LM8TU7`, PDF à 2 500 FCFA, paiement confirmé par le prestataire
  de simulation) fait apparaître la vente dans les deux écrans — 2 500 bruts,
  250 de commission, 2 250 nets — et dans l'export CSV. Les chiffres ne sont
  vérifiés qu'une fois produits par le vrai tunnel d'achat.

**Recouvrement assumé** : `web/app/(site)/auteur/tableau-de-bord/page.tsx`
subsiste. Il sert les auteurs qui n'appartiennent à aucun tenant — une fiche
d'auteur peut exister sans espace — et que le back-office ne laisse donc pas
entrer. Le supprimer leur retirerait tout accès à leurs ventes. Il reste le
repli, l'espace auteur du back-office étant la voie principale.

#### Étape 4e (1/2) livrée — fiche d'œuvre en onglets

- **Cinq onglets**, comme la maquette : Suivi, Fiche, Formats et prix,
  Fichiers, Ventes. L'écran déroulait auparavant couverture, informations et
  formats à la suite. Le découpage n'est pas cosmétique : « Suivi » répond
  d'abord à la question qu'un auteur se pose — où en est mon livre — sans lui
  faire traverser un formulaire.
- **Frise de publication** sur les quatre jalons du document, dérivée du
  statut réel et des deux seules dates stockées. Le jalon « Soumise à
  relecture » affiche son état et non une date : `works` n'horodate pas la
  soumission (tâche B17), et en fabriquer une ferait mentir la frise
  précisément là où l'auteur vient chercher une réponse. Onze tests couvrent
  la table des états.
- **« Retirer de la relecture »** n'apparaît que depuis le statut `submitted`,
  seul retour que `assertAllowedStatus` autorise à un auteur. Le bouton ne
  promet rien que le backend refuserait, et le backend revalide quand même.
- **Onglet Ventes** : la ligne de cette œuvre, extraite des agrégations déjà
  livrées. Aucune route nouvelle — la donnée est filtrée, jamais recalculée.
- **Limite de téléversement** : l'écran annonce 200 Mo, la valeur réellement
  appliquée par `MAX_WORK_FILE_UPLOAD_BYTES`. La maquette dit 50 Mo ; afficher
  ce chiffre ferait refuser à l'écran des fichiers que le serveur accepte.

**Deux défauts préexistants corrigés au passage**, tous deux dans l'éditeur
d'œuvre et visibles aussi dans l'espace éditeur :

- Le menu « Domaine » était **toujours vide** : il lisait
  `GET /admin/categories`, réservée au rôle `admin` de la plateforme, et tout
  membre d'un espace recevait un 403. Il lit désormais le catalogue public,
  qui expose les mêmes identifiants et noms sans authentification — plutôt que
  d'ouvrir une route qui sert aussi à créer et supprimer des catégories.
- Le menu était monté **avant** l'arrivée des options : un `<select>` dont la
  valeur ne figure pas parmi ses options retombe sur la première, si bien
  qu'une œuvre classée s'affichait « Aucun » — et qu'enregistrer la fiche
  aurait effacé sa catégorie sans rien demander.

Les libellés de format n'exposent plus l'énumération brute (« PAPER ») mais
« Numérique » et « Broché », comme le site public.


#### Étape 4e (2/2) livrée — assistant de création en neuf étapes

- **Les neuf étapes du document**, dans son ordre : informations générales,
  description, auteur, catégorie, couverture, formats, fichiers, prix,
  vérification. Remplace la boîte de dialogue à quatre champs, désormais
  supprimée — deux portes vers la même création auraient divergé.
- **Le brouillon n'est créé qu'une fois le titre et l'auteur connus** :
  `CreateWorkDto` exige `authorId`, que le document demande à la troisième
  étape. Avant cela l'assistant annonce que rien n'est enregistré, plutôt que
  d'afficher l'heure d'une sauvegarde imaginaire. Ensuite seulement il écrit
  « Brouillon, enregistré automatiquement à HH:MM », avec l'heure de la
  dernière réponse réellement reçue.
- **L'identifiant du brouillon passe dans l'URL** (`?brouillon=…`). Sans cela,
  un rafraîchissement laissait en base une œuvre que l'assistant ne retrouvait
  plus : l'auteur repartait de zéro et abandonnait un brouillon orphelin.
- **Ce qui bloque la soumission est ce que le backend exige**, ou ce qui rend
  l'œuvre invendable : titre, auteur, au moins un format, un prix par format,
  un fichier par format numérique. La couverture, le domaine et la longueur de
  la présentation sont signalés sans jamais barrer la route — en faire des
  obligations inventerait une règle métier. Dix-huit tests couvrent cette
  distinction.
- **Les formats sont créés indisponibles** (`isAvailable: false`) et ne passent
  à la vente qu'à la soumission : un brouillon inachevé ne doit jamais
  apparaître au catalogue.
- **« Langue » est en lecture seule**. `works.language` existe, mais ni
  `CreateWorkDto` ni `UpdateWorkDto` ne l'exposent (tâche B18) : un menu
  déroulant n'enregistrerait rien.
- **« Ajouter un co-auteur » n'est pas construit** et l'écran le dit :
  `Work.authorId` désigne un auteur unique (tâche B16).
- **Aucun « Vous recevez X FCFA par vente »** à la saisie du prix : le taux de
  commission applicable n'est lisible par aucune route ouverte à l'auteur
  (tâche B15). Le chiffre serait inventé.

**Recette réelle, de bout en bout** : création de « Carnets du fleuve »,
reprise du brouillon après rafraîchissement, ajout d'un format, dépôt d'un
PDF, prix, soumission à relecture, puis retrait de la relecture — chaque
étape vérifiée contre l'API. Le dépôt de fichier a d'abord été refusé par
l'API, faute de service d'analyse antivirus : l'écran a correctement affiché
l'échec au lieu d'annoncer une réussite.

#### 4.4 Jeu de données de développement

Ce lot et le précédent ne se contrôlent pas visuellement avec un faux backend :
ils supposent un compte, un tenant, des œuvres et des commandes. Avant le lot 3,
j'ouvre une tâche distincte : un script de développement — hors `seed.ts`, qui
refuse à raison de semer des organisations réelles — créant un jeu complet en
base locale. Il est proposé avant d'être écrit.

*Terminé quand* : un auteur dépose réellement une œuvre, ses formats et ses
fichiers depuis l'interface, et la voit apparaître dans le catalogue public
après validation.

### Lot 5 — Administration GeBook

Quinze écrans. À reprendre : tableau de bord, auteurs et éditeurs, œuvres et
relecture, catégories, commandes, paiements, commissions, journal d'activité,
paramètres. À créer : utilisateurs et détail utilisateur, détail de paiement et
ses événements, prestataires extraits en page propre.

Le socle existe entièrement ; l'essentiel est de mettre la barre latérale, les
tableaux, les filtres et les états sur la maquette — groupes « Catalogue »,
« Ventes », « Plateforme », pastille d'identité en pied de barre.

Les quatre points marqués « à confirmer » par le document ont été tranchés le
30 décembre 2026 (décisions détaillées dans `REFONTE_DESIGN_VALIDE.md` §3.6) :

- **Règles de commission multiples** : recouvrement autorisé, portée affichée,
  avertissement quand une règle plus spécifique en neutralise une autre.
- **Bac à sable par prestataire** : environnement affiché, jamais modifiable
  depuis l'interface.
- **Paiement en échec à la main** : ouvert mais encadré — tâche B13.
- **Suppression d'une catégorie** : refusée sans catégorie de destination —
  tâche B14.

Les deux premiers sont livrés ; les deux derniers passent par leur tâche
backend, spécifiée avant écriture.

*Terminé quand* : chaque tableau filtre et pagine pour de vrai, chaque action
sensible passe par son guard, et aucune statistique n'est codée en dur.

#### Lot 5 livré — administration GeBook

Audit d'abord : les onze écrans d'administration du document ont été comparés
un par un aux routes existantes. **Dix existent déjà** ; deux n'ont aucune API
et ne sont donc pas construits.

**Barre latérale remise sur le document.** Trois groupes et non quatre —
« Catalogue » (Œuvres, Catégories, Auteurs, Mise en avant), « Ventes »
(Commandes, Commissions, Prestataires, Retraits, Modèle économique),
« Plateforme » (Journal d'activité, Équipe). Le découpage « Finance » /
« Espace » introduit à l'étape 4b était une proposition : il cède la place.
L'entrée qui menait à `/paiements` s'appelle désormais « Prestataires », parce
que c'est tout ce que cette page porte — la liste des paiements du document n'a
pas d'API.

**Commissions.** Colonne « Portée » (Auteur, Espace, Type d'espace, Globale)
avec sa cible et le nombre de règles plus spécifiques qui passent avant ;
avertissement rouge sur toute règle qu'une règle de même portée, entrée en
vigueur plus tard, neutralise définitivement, avec un rappel en tête de page.
Le calcul vit dans `commission-rule-scope.ts` (onze tests) et réutilise
l'arbitrage de `selectRule()` sans le dupliquer. Panneau « Historique des
règles » du document, alimenté par le journal d'activité réel
(`GET /admin/logs?entityType=commission_rule`, six tests) : le taux qu'affiche
la maquette dans chaque ligne n'est pas repris, `activity_logs` ne le conserve
pas et le reconstituer afficherait la valeur d'aujourd'hui sous une date
d'hier.

**Prestataires.** L'environnement (bac à sable / production) passe en lecture
seule, avec sa raison : la bascule est indissociable des identifiants, qui
diffèrent d'un environnement à l'autre.

**Tableau de bord.** Bandeau « N œuvres en relecture » avec son bouton
« Relire », qui ouvre la liste filtrée — `/oeuvres?statut=en-relecture`, le
filtre de statut devient adressable. Panneaux « Dernières commandes » et
« Activité récente ». Tout vient de routes existantes ; le bandeau
« 3 paiements à vérifier » du document n'est pas construit, faute d'API.

**Catégories.** La confirmation de suppression annonce le nombre exact
d'œuvres rattachées — la même valeur que la colonne « Livres » — et ce qu'il
leur arrive. Le menu « Déplacer les œuvres vers » n'est pas construit : l'API
décatégorise (`onDelete: SetNull`), proposer une destination qui ne serait pas
respectée serait un faux (B14).

**Quatre promesses du document délibérément non tenues**, chacune dite à
l'écran ou documentée plutôt que simulée : liste et détail des utilisateurs
(B19), liste et détail des paiements avec son journal d'événements (B20),
réordonnancement des catégories (B21), réattribution des œuvres à la
suppression d'une catégorie (B14).

**Écran de relecture.** Le document donne un panneau « Décision » sur l'œuvre
soumise : les quatre points de contrôle, « Publier l'œuvre », « Demander des
corrections », « Refuser » et le message à l'auteur. Les trois décisions sont
distinctes dans le modèle, pas seulement à l'écran — `published`, `draft`,
`rejected` avec son `statusReason`, que `sendWorkRejected` transmet par
e-mail. Les quatre points ne sont enregistrés nulle part : ils retiennent le
bouton « Publier » tant qu'ils ne sont pas faits, et l'écran le dit.

*Vérifications* : `pnpm -r test` — shared 108, admin 136, web 126, api 308 ;
`pnpm -r lint` et `pnpm lint` (api) ; `pnpm -r typecheck` et `tsc --noEmit`
(api) ; `pnpm -r lint:arch` ; `pnpm build` dans `admin`.

**Contrôle visuel fait**, en session administrateur de la plateforme
(`admin@gebook.test`, second facteur activé — l'administration l'exige) :
tableau de bord et ses deux nouveaux panneaux, commissions (règle d'essai
créée puis supprimée : l'avertissement de neutralisation apparaît et
disparaît, l'historique se rafraîchit), prestataires et son environnement en
lecture seule, `/oeuvres?statut=en-relecture`, relecture complète d'une œuvre
— refus avec motif (courriel reçu par l'auteur, motif au journal) puis
publication —, catégories et son avertissement chiffré, journal d'activité,
retraits, modèle économique, auteurs, commandes, mise en avant, équipe.

Quatre défauts trouvés à l'écran et corrigés dans la foulée :

1. la fiche d'œuvre annonçait « Éditeur GeBook » à un administrateur de la
   plateforme — `isPlatformAdmin` n'était pas transmis au composant ;
2. dix-huit codes d'action s'affichaient en clair dans le journal
   (« auth.2fa.enabled ») faute de libellé ;
3. « Équipe » répondait « n'ont pas pu être chargées » à un administrateur
   sans espace, alors que l'API renvoie un 403 explicite — désormais affiché ;
4. la confirmation de publication promettait un e-mail à l'auteur que l'API
   n'envoie pas (tâche B23) — texte corrigé.

### Lot 6 — Responsive et recette finale

Passe complète à 1440 / 768 / 390 px sur l'ensemble des écrans livrés, y
compris ceux des lots précédents. Vérification des états — chargement, vide,
erreur, sans droit — et du parcours clavier. Relecture de la cohérence
typographique et des composants métier du document (carte livre, carte auteur,
sélecteur de format, bloc de prix, carte statistique, lignes de tableau,
alertes, superpositions).

*Terminé quand* : aucun débordement, aucun texte coupé, aucune interaction
inatteignable au clavier, et la documentation des écarts est à jour.

**Livré le 30 décembre 2026.** Les trois largeurs ont été mesurées écran par
écran, et non regardées : le détail de la méthode, le périmètre, les sept
défauts corrigés et les trois signalements écartés sont dans
, section 10.

---

## 5. Tâches backend ouvertes par ce plan

Chacune sera proposée séparément, avec sa spécification, avant toute écriture.

| # | Tâche | Bloque | Lot |
| --- | --- | --- | --- |
| B1 | Jeu de données de développement (hors `seed.ts`) | le contrôle visuel des espaces | ✅ fait — `pnpm db:dev-data` |
| B2 | `GET /library/downloads` | « Mes téléchargements » | **livrée** (lot 3) |
| B3 | Module de notifications | notifications auteur et éditeur | lot 4 |
| B4 | Mémoriser et exposer le moyen de paiement retenu | la ligne « Moyen de paiement » des écrans d'état, et « Réessayer » à l'identique | ouverte par le lot 2 |
| B5 | Statut de paiement `expired` | l'état « Transaction expirée » du document | ouverte par le lot 2 |
| B6 | Nature du canal (carte / Mobile Money) sur `PaymentChannel` | la description de chaque moyen de paiement | ouverte par le lot 2 |
| B7 | `workSlug` sur `OrderItemResponse` | « Revenir au livre » depuis un écran d'état | ouverte par le lot 2 |
| B13 | Marquer un paiement en échec à la main, encadré | l'action du détail de paiement | ouverte par la décision du lot 5 |
| B14 | Garde-fou à la suppression d'une catégorie | l'écran « Catégories » | ouverte par la décision du lot 5 |

Et, déjà documentées, sans lot assigné : classement public des ventes, champ
`quote` sur l'auteur, inscription à la lettre d'information, taille de fichier
sur `WorkFormatResponse`, tri par prix du catalogue.

---

## 6. Ordre d'exécution

```
Lot 1  Pages éditoriales          ✅ fait
Lot 2  Tunnel d'achat             ✅ fait
B1     Jeu de données de dev      ✅ fait — `pnpm db:dev-data`
Recette du lot 2 contre NestJS    ✅ faite — 4 défauts corrigés
Lot 3  Espace lecteur             ✅ fait — recette OK, 1 défaut corrigé ; B2 livrée
Lot 4  Espaces auteur et éditeur  long
Lot 5  Administration GeBook      long
Lot 6  Responsive et recette      ✅ fait — 7 défauts corrigés, 52 écrans mesurés
```

Le tunnel d'achat passe avant les espaces parce qu'il produit les données dont
la bibliothèque, les commandes et les ventes ont besoin pour être regardées
autrement qu'à vide.

Chaque lot se termine par un commit poussé. Je continue d'un lot au suivant sans
attendre, sauf aux trois points où le plan dit explicitement que j'attends : les
tâches backend B1, B2 (depuis livrée) et B3, et les quatre points « à
confirmer » du lot 5.
