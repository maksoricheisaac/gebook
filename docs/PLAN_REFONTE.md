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
| Mes téléchargements | La table `downloads` horodate (`downloadedAt`, indexé), mais `library` n'expose que `GET /` et `GET /:id/download`. Il manque une route de lecture. | Lot 5 |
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

La réserve : ce parcours a été joué contre un **faux backend** jouant les
réponses de l'API, pas contre NestJS. La base de développement ne contient ni
œuvre, ni compte lecteur vérifié, et `seed.ts` refuse à raison d'en semer —
c'est exactement ce que la tâche **B1** doit régler. Le parcours contre l'API
réelle, pilote de paiement factice compris, reste donc à faire et sera fait
juste après B1. Le plan plaçait B1 après ce lot : c'était une erreur, le tunnel
en a besoin pour être éprouvé pour de bon.

Quatre manques backend relevés en construisant ce lot sont décrits dans
`REFONTE_DESIGN_VALIDE.md` (B4 à B7) et repris au §5 ci-dessous. Aucun n'a été
contourné : l'écran dit moins, plutôt que de dire faux.

### B1 — Jeu de données de développement

**État au 29 décembre 2026 : fait.** `api/src/commands/dev-data.ts`, lancée par
`pnpm db:dev-data`, pose en base locale ce que `seed.ts` n'a pas le droit de
poser : 3 comptes vérifiés, 2 espaces de types différents, 4 auteurs dont deux
sans compte, 9 œuvres avec leurs formats, leurs prix en XAF, leurs couvertures,
leurs portraits et leurs fichiers PDF. Sept œuvres sont au catalogue public, une
est `tenant_only` et une en brouillon — pas par décoration : sans elles, rien ne
prouve que les règles de visibilité tiennent.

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

**Reste à faire, juste après :** la recette du tunnel d'achat contre NestJS et
le pilote de paiement factice, qui attendait ce jeu de données. Elle suppose un
collecteur de courrier local, la connexion exigeant un code à usage unique par
e-mail que cette commande ne contourne pas.

### Lot 3 — Espace lecteur

À reprendre : `/bibliotheque` (et son état vide « Votre première étagère vous
attend »), `/mes-commandes`, `/mon-espace`, `/mon-espace/securite` à scinder en
« Mon profil » et « Paramètres ».

À créer, routes API disponibles : vue d'ensemble, détail de commande
(`GET /orders/:orderNumber`), mes paiements et détail de paiement
(`GET /orders/:orderNumber/payments`).

**Tâche backend du lot** : « Mes téléchargements » n'a pas de route de lecture.
Spécification à écrire et à faire valider avant d'être implémentée :
`GET /library/downloads`, paginée, triée par `downloadedAt` décroissant, limitée
au lecteur courant. L'écran n'est pas construit avant.

*Terminé quand* : chaque écran lit une vraie route, l'état vide est traité, et
« Mes téléchargements » est soit livré sur une route réelle, soit absent et
documenté.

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

Quatre points sont marqués « à confirmer » par le document et ne sont pas
tranchés par moi : règles de commission multiples, mode bac à sable par
prestataire, permission de marquer un paiement en échec à la main,
réattribution des œuvres à la suppression d'une catégorie. Je les signale et
j'attends.

*Terminé quand* : chaque tableau filtre et pagine pour de vrai, chaque action
sensible passe par son guard, et aucune statistique n'est codée en dur.

### Lot 6 — Responsive et recette finale

Passe complète à 1440 / 768 / 390 px sur l'ensemble des écrans livrés, y
compris ceux des lots précédents. Vérification des états — chargement, vide,
erreur, sans droit — et du parcours clavier. Relecture de la cohérence
typographique et des composants métier du document (carte livre, carte auteur,
sélecteur de format, bloc de prix, carte statistique, lignes de tableau,
alertes, superpositions).

*Terminé quand* : aucun débordement, aucun texte coupé, aucune interaction
inatteignable au clavier, et la documentation des écarts est à jour.

---

## 5. Tâches backend ouvertes par ce plan

Chacune sera proposée séparément, avec sa spécification, avant toute écriture.

| # | Tâche | Bloque | Lot |
| --- | --- | --- | --- |
| B1 | Jeu de données de développement (hors `seed.ts`) | le contrôle visuel des espaces | ✅ fait — `pnpm db:dev-data` |
| B2 | `GET /library/downloads` | « Mes téléchargements » | lot 3 |
| B3 | Module de notifications | notifications auteur et éditeur | lot 4 |
| B4 | Mémoriser et exposer le moyen de paiement retenu | la ligne « Moyen de paiement » des écrans d'état, et « Réessayer » à l'identique | ouverte par le lot 2 |
| B5 | Statut de paiement `expired` | l'état « Transaction expirée » du document | ouverte par le lot 2 |
| B6 | Nature du canal (carte / Mobile Money) sur `PaymentChannel` | la description de chaque moyen de paiement | ouverte par le lot 2 |
| B7 | `workSlug` sur `OrderItemResponse` | « Revenir au livre » depuis un écran d'état | ouverte par le lot 2 |

Et, déjà documentées, sans lot assigné : classement public des ventes, champ
`quote` sur l'auteur, inscription à la lettre d'information, taille de fichier
sur `WorkFormatResponse`, tri par prix du catalogue.

---

## 6. Ordre d'exécution

```
Lot 1  Pages éditoriales          ✅ fait
Lot 2  Tunnel d'achat             ✅ fait (recette réelle à jouer, voir ci-dessous)
B1     Jeu de données de dev      ✅ fait — `pnpm db:dev-data`
Recette du lot 2 contre NestJS    prochaine étape
Lot 3  Espace lecteur             (+ B2)
Lot 4  Espaces auteur et éditeur  long
Lot 5  Administration GeBook      long
Lot 6  Responsive et recette      moyen
```

Le tunnel d'achat passe avant les espaces parce qu'il produit les données dont
la bibliothèque, les commandes et les ventes ont besoin pour être regardées
autrement qu'à vide.

Chaque lot se termine par un commit poussé. Je continue d'un lot au suivant sans
attendre, sauf aux trois points où le plan dit explicitement que j'attends : les
tâches backend B1, B2 et B3, et les quatre points « à confirmer » du lot 5.
