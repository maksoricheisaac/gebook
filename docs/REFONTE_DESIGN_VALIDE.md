# Refonte GeBook — correspondance maquettes / code

Document de travail de la refonte sur les **maquettes haute fidélité validées**
(`reports/GeBook-maquettes.pdf`, 102 écrans, 28 décembre 2026).

Il répond à trois questions, et à elles seules :

1. quel écran du document correspond à quelle route du dépôt ;
2. ce que l'API sait déjà faire, et ce qu'elle ne sait pas encore faire ;
3. les écarts entre le modèle métier dessiné et le modèle métier codé, qui
   demandent une décision produit avant toute ligne de code.

> Les livres, auteurs, portraits, prix et chiffres du document sont des
> exemples. Aucun ne doit être recopié dans le produit.

---

## 1. Ce que contient réellement le dépôt

Audit du 28 décembre 2026, sur la branche `develop`.

| Application | Rôle | Pile |
| --- | --- | --- |
| `web/` | Site public, espace lecteur, espace auteur | Next.js 16.4.6, React 19.2, Tailwind v4 |
| `admin/` | Back-office | Next.js 16.4.6, React 19.2, Tailwind v4 |
| `api/` | API métier, **projet pnpm indépendant** | NestJS, Prisma, PostgreSQL |
| `packages/shared` | Domaine, utilitaires, **design system et primitives d'interface** | TypeScript, CSS |

`web/` et `admin/` sont deux applications Next.js distinctes depuis la
séparation de décembre 2026 (voir [`ADMIN_SEPARATION.md`](ADMIN_SEPARATION.md)).
Il n'existe **pas** d'application « éditeur » : l'espace éditeur du document est
entièrement à construire, et le document le signale lui-même comme une
proposition.

Modules de l'API, dans l'ordre du dossier : `activity-log`, `auth`, `catalog`,
`commissions`, `contact`, `files`, `health`, `library`, `mail`, `orders`,
`payments`, `payouts`, `preview`, `settings`, `setup`, `system`, `tenants`.

---

## 2. Trois écarts de modèle métier — tranchés le 28 décembre 2026

Ces trois points ne sont pas des questions de mise en forme : ils changent le
produit. Ils ont été soumis au porteur du projet, et voici ses décisions.

| Écart | Décision |
| --- | --- |
| §2.1 Panier | **Conservé.** Le produit reste multi-article ; l'écran panier, absent des maquettes, est à construire par extrapolation du design system. |
| §2.2 Espaces / éditeurs | **Un seul concept.** L'« espace » du code *est* l'« éditeur » de la maquette : renommage de l'interface et refonte des écrans, sans changement du modèle de données. |
| §2.3 Écriture auteur | **Ouverte.** Un périmètre `authors/me/works` est à livrer côté API, en tâche backend distincte. L'espace auteur dessiné devient implémentable en entier. |

Le détail de chaque écart est conservé ci-dessous : il documente *pourquoi* la
question se posait, et ce que la décision engage.

### 2.1 Le panier n'existe pas dans les maquettes

Le dépôt a un panier complet : route `/panier`, `cart-provider.tsx`,
`cart-client.tsx`, `cart-shared.ts` dans le domaine partagé, `cart-link.tsx`
dans l'en-tête.

Les 102 écrans du document n'en montrent **aucune trace**. L'en-tête y porte
« Ma bibliothèque » et « Se connecter », et rien d'autre. Le parcours d'achat
dessiné est mono-article :

> Fiche livre → choix du format → **1 Récapitulatif → 2 Identification →
> 3 Paiement → 4 Confirmation**

Le fil d'Ariane à quatre étapes est affiché sur chacun des onze écrans d'achat,
et le récapitulatif ne liste qu'un livre, un format, un prix et des frais.

**Décidé : le panier est conservé.** Le parcours d'achat garde donc son entrée
multi-article. Les onze écrans dessinés restent la référence pour les étapes 2
à 4 et pour les sept états de paiement ; l'écran panier et l'étape 1
« Récapitulatif » doivent accueillir plusieurs lignes, ce que la maquette ne
montre pas — ils sont à construire en respectant strictement le design system.

### 2.2 « Espaces » (locataires) et « éditeurs » ne se recouvrent pas

Le dépôt est multi-locataire : `/editeurs` (ex-`/espaces`), `/editeurs/[slug]`,
`/creer-un-espace`, `/mon-espace`, `tenant-switcher.tsx`, module `tenants` côté
API, avec invitations et équipe.

Le document parle d'**éditeurs** : « Éditions Rive Haute », avec catalogue,
auteurs associés, performances commerciales et finances. Il range lui-même
l'espace éditeur dans ses « propositions à valider » :

> L'espace éditeur entier est une proposition : il suppose que l'éditeur est une
> entité avec son propre accès. Invitation d'auteurs et droits sur leurs
> œuvres : à définir. Accès aux données financières par l'éditeur : à autoriser.

**Décidé : une seule notion.** L'« espace » du code est l'« éditeur » de la
maquette. Le modèle de données ne bouge pas ; c'est le vocabulaire de
l'interface et la composition des écrans qui changent. Aucune permission ni
relation métier n'est créée pour l'occasion, conformément au brief.

### 2.3 L'espace auteur est en lecture seule

Le relais `web/app/api/author/[...path]/route.ts` n'expose que `GET`, et son
commentaire l'assume : « l'espace auteur ne consomme que des statistiques et
listes ». Côté API, `authors/me` offre trois routes, toutes en lecture :
`GET sales`, `GET revenue`, `GET sales/timeseries`.

Or le document consacre à l'auteur un assistant de création d'œuvre **en neuf
étapes** (informations, description, auteurs, catégorie, couverture, formats,
fichiers, prix, vérification), avec enregistrement automatique du brouillon,
dépôt de fichiers, prix par format et soumission à relecture.

Aujourd'hui, la création et la modification d'une œuvre n'existent que sous
`/admin/works`, réservé à l'administration.

**Correction (audit du lot 4).** Ce constat était faux, et il faut le dire
franchement : il ne regardait que `authors/me` et le relais `web/`. L'écriture
d'une œuvre par un auteur **existe déjà**, sous `/admin/works`, et le back-office
est l'application que le document donne à l'espace auteur.

`AdminWorksController` n'est pas gardé par `@Roles('admin')` mais par
`TenantAccessGuard`, qui laisse passer tout membre d'un espace et confie le
détail des droits à PostgreSQL. Et la politique RLS `works_insert` prévoit
explicitement le cas de l'auteur :

```sql
app_is_tenant_member(tenant_id, ARRAY['owner','admin','editor'])
OR (
  app_is_tenant_member(tenant_id, ARRAY['author'])
  AND EXISTS (SELECT 1 FROM authors a
              WHERE a.id = works.author_id AND a.user_id = app_current_user_id())
)
```

Un membre de rôle `author` crée donc une œuvre **pour son propre profil
d'auteur**, et pour lui seul. `api/test/admin-works-tenant.e2e-spec.ts` le
vérifie déjà, ligne à ligne : « un membre "author" crée une œuvre pour SON
PROPRE profil auteur », « … NE PEUT PAS créer une œuvre pour un AUTRE auteur du
même tenant », « … peut soumettre sa propre œuvre à la relecture, mais pas la
publier lui-même ». Le circuit de relecture que le document supposait existe
lui aussi.

**Décidé : aucune route n'est à créer pour ouvrir l'écriture.** L'assistant en
neuf étapes se construit sur `POST /admin/works`, `POST /admin/works/:id/cover`,
`POST /admin/works/:id/formats`, `POST /admin/works/:id/formats/:formatId/file`
et `PATCH /admin/works/:id`. Le relais `web/app/api/author/[...path]` reste en
lecture seule : il sert le tableau de bord de `web/`, pas l'espace auteur.

Deux manques subsistent, réels ceux-là, et aucun ne bloque l'écriture :
`AdminListWorksQuery` n'a pas de filtre `status` (onglets « Publiées / En
relecture / Brouillons »), et aucune route n'agrège les ventes par œuvre ni par
auteur (« Ventes par œuvre », « Les plus vendus », tableau « Finances »). Ils
sont ouverts en **B12** au §4.

---

## 3. Correspondance écran par écran

Légende : **✅** la route existe et couvre le besoin · **🔁** la route existe,
l'écran est à refondre · **🆕** route à créer · **⛔** bloqué par un écart du §2
ou par une API manquante.

### 3.1 Site public — `web/app/(site)/`

| Écran du document | Route | État |
| --- | --- | --- |
| Accueil | `/` | ✅ fait |
| Catalogue | `/livres` | ✅ fait |
| Recherche — résultats | `/livres?q=` | ✅ fait |
| Catalogue — aucun résultat | `/livres` (état vide) | ✅ fait |
| Fiche livre | `/livres/[slug]` | ✅ fait |
| Auteurs | `/auteurs` | ✅ fait |
| Profil auteur | `/auteurs/[slug]` | ✅ fait |
| Publier sur GeBook | `/publier` | ✅ fait |
| À propos | `/a-propos` | ✅ fait |
| Contact | `/contact` | ✅ fait |
| Questions fréquentes | `/faq` | ✅ fait |
| Conditions générales | `/cgu`, `/cgv` | ✅ fait |
| Politique de confidentialité | `/confidentialite` | ✅ fait |
| Erreur 404 | `app/not-found.tsx`, `app/(site)/not-found.tsx` | ✅ fait |
| Erreur 500 | `app/error.tsx`, `app/(site)/error.tsx` | ✅ fait |

Routes existantes **absentes du document** : `/editeurs`, `/editeurs/[slug]`,
`/creer-un-espace`, `/cookies`, `/mentions-legales`, `/panier`. Les trois
premières relèvent du §2.2, la dernière du §2.1.

#### Pages éditoriales

Les trois pages juridiques du document partagent un gabarit,
`web/src/components/legal/legal-page.tsx` : «&nbsp;Sommaire&nbsp;» ancré à gauche,
texte numéroté à droite, et l'avertissement «&nbsp;Gabarit de mise en page&nbsp;»
que le document affiche tant que le texte n'a pas été fourni et relu. Le
sommaire et le corps sont rendus depuis le même tableau de sections : aucune
ancre ne peut pointer vers un titre disparu, et la numérotation est calculée,
jamais écrite dans les titres.

`/mentions-legales` et `/cookies`, absentes du document, reprennent le même
gabarit : elles voisinent avec les trois autres dans le pied de page et
détonnaient sur l'ancienne mise en page.

Sous `lg`, le titre passe avant le sommaire — sept entrées en tête d'écran
repousseraient le document sous la ligne de flottaison. La disposition du
document validé revient telle quelle à partir de `lg`.

| Point | Décision | Raison |
| --- | --- | --- |
| Coordonnées de contact | Remplacées par les marqueurs du document («&nbsp;[adresse de contact à fournir]&nbsp;»…) | La page affichait `contact@gebook.com`, un numéro et une ville qui n'existent pas. Des lecteurs auraient écrit dans le vide. Même correction dans la confidentialité et les mentions légales. |
| «&nbsp;Prénom&nbsp;» et «&nbsp;Nom&nbsp;» séparés | Saisis séparément, réunis par `toContactPayload()` | `CreateContactMessageDto` n'a qu'un champ `name`. Les deux bornes additionnées tiennent dans ses 120 caractères, ce qu'un test garde. |
| «&nbsp;Référence de commande (facultatif)&nbsp;» | Préfixée au message, ce que le libellé annonce | Le DTO n'a pas de champ pour elle. Elle arrive donc au support sans contrat d'API modifié au passage. |
| Ancienne page «&nbsp;À propos&nbsp;» | Remplacée, pas complétée | Elle restreignait GeBook aux «&nbsp;voix africaines&nbsp;», là où le document pose une plateforme ouverte à tous les livres ; et son bloc «&nbsp;Ce que nous construisons&nbsp;» annonçait le paiement en ligne «&nbsp;en cours&nbsp;» et la bibliothèque «&nbsp;à venir&nbsp;», alors que l'un et l'autre sont en service. |

#### Questions fréquentes et pages d'erreur

Les réponses sont écrites dans `web/src/components/help/faq-entries.tsx`, pas
chargées depuis l'API : aucune route n'expose de FAQ, et ce texte est éditorial
au même titre que « À propos ». Chaque réponse décrit ce que le code fait
vraiment — entrée en bibliothèque par le webhook, commande encore réglable en
`pending`/`awaiting_payment`/`failed`, limite de téléchargement réglée par la
plateforme. **Une évolution de ces règles doit être répercutée dans ce
fichier.**

Les questions se déplient par `<details>` natif : clavier, lecteur d'écran et
recherche dans la page sont gérés par le navigateur, et la FAQ reste utilisable
sans JavaScript. Rubrique et recherche vivent dans l'URL, donc une réponse se
partage par lien.

| Élément du document | Pourquoi | Suite |
| --- | --- | --- |
| « Sur quels appareils puis-je lire un EPUB ? » → « … un livre numérique ? » | L'API ne connaît que `pdf` et `paper`. Répondre sur l'EPUB décrirait un format que GeBook ne vend pas. | Tâche backend si l'EPUB devient un format à part entière. |
| « Moyens de paiement » (pied de page) → `/faq?categorie=achat-et-paiement` | Aucune page ne leur est consacrée, et les moyens réellement offerts dépendent du prestataire configuré et du pays. | Page dédiée si GeBook veut en faire un argument public. |
| « Comment modifier mon adresse e-mail ? » renvoie au formulaire de contact | Aucun point d'entrée API ne change l'adresse d'un compte. La réponse le dit plutôt que de décrire un parcours inexistant. | Tâche backend : changement d'adresse avec vérification de la nouvelle. |

Les deux écrans d'erreur existent en double, à la racine et dans `(site)` :
une URL inconnue n'entre dans aucun groupe de routes et ne verrait sinon ni
en-tête ni pied de page, alors que le document les montre. Le texte est partagé
par `web/src/components/layout/error-screens.tsx`, et le chrome par
`SiteChrome`, pour qu'ils ne divergent pas.

#### Écarts assumés sur la fiche livre et les auteurs

| Élément du document | Pourquoi | Suite |
| --- | --- | --- |
| « Taille du fichier » dans le bloc *Informations* | `WorkFormatResponse` ne porte aucune taille : ni la base ni la route publique ne l'exposent. Afficher « 2,4 Mo » serait un chiffre inventé sur une page d'achat. | Tâche backend : remonter la taille du fichier déposé sur le format numérique. |
| « Total, taxes comprises » → « Total » | Le modèle ne connaît aucune taxe : rien n'est ajouté au prix du format. Écrire « taxes comprises » affirmerait un calcul qui n'existe pas. | À revoir si une TVA est introduite dans la tarification. |
| « EPUB » et « PDF » comme deux lignes distinctes | L'API ne connaît que `pdf` et `paper`. | Tâche backend si l'EPUB devient un format à part entière. |
| « 212 pages, 14 × 21 cm » | Le nombre de pages est bien affiché ; les dimensions ne sont dans aucun champ. | Tâche backend si le format imprimé doit décrire son façonnage. |
| « De la même autrice » → « Autres livres de {nom} » | Le genre grammatical de l'auteur n'est pas une donnée du modèle, et ne doit pas être deviné à partir du nom. | — |

Sur le profil auteur, le compte de livres affiché est celui que renvoie l'API
(`workCount`), pas le nombre de cartes de la grille : les deux diffèrent dès
qu'une œuvre n'est pas visible publiquement, et c'est bien le total de l'auteur
que la maquette annonce.

#### Écarts assumés sur l'accueil et le catalogue

Trois blocs de la maquette d'accueil ne sont pas implémentés, et ne le seront
pas sans évolution backend :

| Bloc | Pourquoi | Suite |
| --- | --- | --- |
| Meilleures ventes | Aucune route publique n'expose de classement de ventes : `authors/me/sales` est privé et propre à un auteur. Le document demande lui-même de n'afficher ce bloc « que si les données existent ». | Tâche backend : un classement public agrégé, anonymisé, avec une fenêtre temporelle à décider. |
| Citation d'autrice | `AuthorDetailResponse` n'a pas de champ « citation ». Écrire une phrase ici reviendrait à l'attribuer à une personne réelle qui ne l'a pas dite. | Tâche backend : champ `quote` sur l'auteur, saisi par l'auteur lui-même. |
| Lettre d'information | Le document la marque « fonctionnalité à confirmer » et aucun point d'entrée ne la reçoit. | Décision produit, puis module d'inscription côté API. |

Le tri par prix manque lui aussi : le prix d'une œuvre est le minimum de ses
formats disponibles, que Prisma ne sait pas ordonner sans vue dédiée. Le
sélecteur de tri n'offre donc que « Nouveautés » et « Notre sélection », les
deux ordres réellement appliqués par l'API.

Sur le catalogue, les décomptes de genre et d'auteur sont les totaux publiés
que l'API renvoie ; ils disparaissent dès qu'un autre filtre restreint la
liste, faute de quoi ils annonceraient un nombre que le clic ne tiendrait pas.
Les décomptes de format, eux, sont recalculés à chaque recherche.

Le document laisse par ailleurs trois contenus à fournir par GeBook :
coordonnées de contact, horaires, et l'intégralité du texte juridique (les
pages CGU et confidentialité n'y sont que des gabarits de mise en page).

### 3.2 Achat — onze écrans

| Écran | Route | État |
| --- | --- | --- |
| 1 Récapitulatif et format | `/panier` | ✅ fait |
| 2 Connexion / 2 bis Création de compte | `/connexion?retour=`, `/inscription?retour=` | ✅ fait |
| 3 Moyen de paiement | `/paiement/[orderNumber]` | ✅ fait |
| 4 Initialisation | idem | ✅ fait |
| 5 Paiement en attente | idem | ✅ fait |
| 6 Vérification en cours | idem | ✅ fait |
| 7 Paiement réussi | idem | ✅ fait |
| État échoué | idem | ✅ fait |
| État annulé | idem | ✅ fait |
| État prestataire injoignable | idem | ✅ fait |
| État transaction expirée | — | ❌ inatteignable (voir écarts) |
| 8 Confirmation de commande | `/paiement/[orderNumber]/confirmation` | ✅ fait |

Les écrans 3 à 7 et les états d'échec ne sont **pas** des pages : ce sont des
lectures de l'état serveur. `paymentStage()`
(`packages/shared/src/domain/checkout-state.ts`) est le seul endroit qui décide
lequel s'affiche, à partir du statut de la commande et de ses tentatives de
paiement. Aucun n'est atteignable autrement.

Deux écrans font exception et c'est volontaire : « Initialisation » est le temps
que dure la demande d'ouverture de paiement, « Vérification en cours » celui que
dure l'interrogation du prestataire. Les tirer d'un statut serveur supposerait
un statut que l'API ne connaît pas.

**Routes réellement appelées** : `POST /orders`, `POST /payments`,
`POST /payments/:id/status` (les boutons « J'ai validé, vérifier » et
« Vérifier à nouveau »), `GET /payments/channels`, `GET /orders/:orderNumber`,
`GET /orders/:orderNumber/payments`, `POST /orders/:orderNumber/cancel`,
`GET /library` (la confirmation vérifie l'accès au lieu de le supposer),
`GET /works/:slug` (les autres formats, à l'étape 1).

#### Écarts assumés sur le tunnel d'achat

| Maquette | Ce qui est livré | Pourquoi | Suite |
| --- | --- | --- | --- |
| Ligne « Moyen de paiement : MTN Mobile Money » sur les huit écrans d'état et sur la confirmation | Ligne absente | L'opérateur choisi n'est conservé **nulle part** : `providerChannel` part au pilote et n'est pas persisté ; `Payment.paymentMethod` ne retient qu'une famille (`mobile_money`, `simulation`) et n'est de toute façon pas exposée par `PaymentResponse`. | Tâche backend **B4** |
| « La demande expire dans 03:06 » | Absent | Aucune échéance n'est exposée. `UNREFERENCED_ATTEMPT_TTL_MS` (10 min) ne vaut que pour une tentative jamais référencée par le prestataire, et reste interne. Le document marque lui-même ces durées « à fixer ». | Décision produit, puis tâche backend |
| État « Transaction expirée » | Inatteignable | `PaymentStatus` n'a pas de valeur `expired` (initialized, pending, successful, failed, cancelled, refunded). Aucun état serveur ne le produit. | Tâche backend **B5** |
| « Une demande a été envoyée au 06 555 01 23 » | « Une demande de paiement a été envoyée sur votre téléphone. » | Le numéro saisi n'est pas renvoyé par l'API. | Couvert par **B4** |
| « Réessayer » **et** « Changer de moyen de paiement » sur l'écran d'échec | Un seul bouton, « Choisir un moyen de paiement » | Les deux mèneraient au même écran : l'opérateur n'étant pas conservé, il n'y a rien à « refaire à l'identique ». Deux boutons identiques seraient décoratifs. | Résolu par **B4** |
| « Annuler le paiement » | « Annuler la commande » | `POST /orders/:n/cancel` annule la **commande**, définitivement. Le bouton porte son effet réel ; le dialogue de confirmation le disait déjà. | — |
| « Validation par code sur votre téléphone », « Visa ou Mastercard » sous chaque moyen | Ligne affichée seulement quand le canal exige un code préalable, avec la marche à suivre du prestataire | `PaymentChannel` expose libellé, pays, devise et `otpRequired` — rien qui distingue une carte d'un Mobile Money. Écrire « validation par code sur votre téléphone » sous « Carte bancaire » serait faux. | Tâche backend **B6** |
| Ligne « Frais : 0 FCFA » | Affichée seulement si elle n'est pas nulle, et jamais avant la création de la commande | `OrdersService` pose `deliveryFee` à zéro pour toute commande ; afficher la ligne d'office laisserait croire à un barème. Le document marque la règle « à confirmer ». | Décision produit |
| « 212 pages, 14 × 21 cm » sous le broché, à l'étape 1 | Mode de remise seul | Le panier ne retient pas la pagination, et la relire pour l'afficher demanderait un second appel. La fiche livre, elle, l'affiche. | — |
| Champ « Numéro Mobile Money » imbriqué dans la carte de l'opérateur choisi | Champ placé sous la liste, intitulé au nom de l'opérateur | Un champ de saisie à l'intérieur d'un `<label>` casse l'association du libellé et le comportement du clavier. | — |
| Récapitulatif à un seul article | Un article : mise en page du document, choix du format compris. Plusieurs : même coquille, liste des lignes à la place de la liste des formats. | Le panier du dépôt est multi-article et multi-éditeur (§2.1). Le total reste exact dans les deux cas. | — |

**Ce que le tunnel ne fait jamais**, et qui a été vérifié :

- Il ne conclut pas d'un retour de navigation qu'un paiement a réussi. Seul un
  statut de commande que la notification signée fait basculer l'autorise — et le
  test `payment-flow.test.tsx` vérifie qu'une tentative `successful` sur une
  commande non basculée n'affiche rien de tel.
- La page de confirmation n'est pas atteignable sur une commande impayée : elle
  redirige vers l'écran de paiement (vérifié en HTTP : 307).
- Elle n'annonce « est dans votre bibliothèque » qu'après avoir lu `GET /library`.
- Tant qu'une tentative est en vol, aucun nouveau règlement n'est proposé.
- Un 503 de `POST /payments/:id/status` donne « Statut inconnu », jamais
  « échoué » : l'issue n'est pas connue, et reproposer un paiement risquerait un
  double débit.

Reste à faire confirmer, le document le signale lui-même : durée d'expiration et
périodicité des vérifications automatiques, règle prix HT/TTC et frais
éventuels, lecture en ligne des EPUB.

La relecture automatique de l'écran d'attente — toutes les 8 secondes, 20 fois
au plus — est une décision d'interface, pas une règle métier : le contrôleur
demande explicitement au frontend de borner ses appels. Elle sera revue quand les
durées seront fixées.

### 3.3 Espace lecteur

| Écran | Route | État |
| --- | --- | --- |
| Vue d'ensemble | `/mon-espace` | ✅ |
| Ma bibliothèque (+ état vide) | `/bibliotheque` | ✅ |
| Mes commandes | `/mes-commandes` | ✅ |
| Commande — détail / en attente | `/mes-commandes/[orderNumber]` | ✅ |
| Mes paiements | `/mes-paiements` | ✅ |
| Paiement — détail | `/mes-paiements/[orderNumber]/[paymentId]` | ✅ |
| Mon profil | `/mon-espace/profil` | ✅ |
| Paramètres | `/mon-espace/parametres` | ✅ |
| Mes téléchargements | `/mes-telechargements` | ✅ (route `GET /library/downloads` livrée avec l'écran, B2) |
| Notifications | — | ⛔ aucun module API |

`/mon-espace/securite` redirige en 308 vers `/mon-espace/parametres` : la route
a été liée pendant plusieurs semaines, un favori ne doit pas tomber sur une 404.

#### Écarts assumés sur l'espace lecteur

Ce que le document montre et qui n'est **pas** construit, faute de source :

| Élément du document | Écran | Raison |
| --- | --- | --- |
| Filtres « Toutes / Confirmées / En attente / Annulées », champ « Référence ou titre » | Mes commandes | `ListOrdersQuery` n'ouvre `status` et `q` qu'à l'administration (`AdminListOrdersQuery`). Un filtre portant sur la seule page affichée mentirait dès la deuxième. |
| Champ « Titre ou auteur », filtres « Tous / EPUB / PDF / Récents » | Ma bibliothèque | `ListLibraryQuery` n'accepte que `page` et `perPage`. Même raison. |
| Bouton « Lire » | Ma bibliothèque | Suppose un lecteur intégré, que le document marque lui-même « à confirmer ». Seul le téléchargement est proposé. |
| Flux « Activité » | Vue d'ensemble | `activity_logs` n'est lisible que par l'administration. |
| Bouton « Suivre » (un auteur) | Vue d'ensemble | Aucune relation d'abonnement dans le modèle. |
| Lignes « Moyen » et « Transaction » | Commande — détail, Paiement — détail | `PaymentResponse` écarte `paymentMethod` (B4) et, **volontairement**, `providerTransactionId`. |
| « Numéro » du payeur (06 555 •• 23) | Paiement — détail | Jamais exposé par l'API. |
| « Télécharger le reçu » | Commande — détail, Paiement — détail | Marqué « à confirmer » par le document ; aucune route. |
| Photo de profil | Mon profil | Aucune colonne dans `users`, aucune route de téléversement. L'initiale tient ce rôle. |
| Téléphone | Mon profil | `users.phone` existe mais `UpdateProfileDto` ne l'accepte pas et `AuthUserResponse` ne le rend pas (B9). |
| Lien de confirmation avant changement d'adresse | Mon profil | `AuthService.updateProfile()` remplace l'adresse immédiatement (B8). L'écran dit ce qui se passe réellement. |
| Réglages de notifications par e-mail | Paramètres | Aucun module de notifications (B3). |
| Tuile « Expiré » | Mes paiements | `PaymentStatus` n'a pas de valeur `expired` (B5). La tuile dit « Non abouti », ce que l'API sait établir. |
| « Dernière vérification à 20:40 » | Commande — en attente | Aucune date de dernière interrogation du prestataire n'est conservée. |

« Mes paiements » n'a **aucune route dédiée** : la liste est reconstituée depuis
les commandes du lecteur (`fetchMyPayments()`, jusqu'à cent requêtes). Au-delà
de cent commandes, la page le dit plutôt que de présenter un total partiel comme
un total. Une route `GET /payments/me` est proposée en B10.

L'écran « Mes téléchargements » affiche une colonne **« Dernier
téléchargement »** et une colonne **« Taille »**, qu'aucune réponse d'API ne
portait. La route `GET /library/downloads` a été spécifiée
([`SPEC_B2_LIBRARY_DOWNLOADS.md`](./SPEC_B2_LIBRARY_DOWNLOADS.md)), validée, puis
livrée **dans le même changement que l'écran et son entrée de navigation** :
`max(downloads.downloaded_at)` par entrée de bibliothèque, `WorkFile.fileSize`
du fichier `full` actif, tri `lastDownloadedAt DESC NULLS LAST`. Elle n'accorde
ni n'élargit aucun droit : le fichier ne sort toujours que par
`GET /library/:id/download`.

### 3.4 Espace auteur

Dans `admin/`, comme l'espace éditeur : le document leur donne la même
application et deux barres latérales différentes.

| Écran | Route | État |
| --- | --- | --- |
| Tableau de bord auteur | `/` (membre de rôle `author`) | 🆕 |
| Mes œuvres | `/oeuvres` | 🔁 |
| Création d'une œuvre (9 étapes) | `/oeuvres/nouvelle` | 🆕 (API : `admin/works`, voir §2.3) |
| Œuvre — détail et suivi | `/oeuvres/[id]` | 🔁 |
| Ventes et revenus | `/ventes` | 🆕 (API : `authors/me/sales`, `revenue`, `sales/timeseries`) |
| Notifications | — | ⛔ aucun module API |

`web/app/(site)/auteur/tableau-de-bord` reste en place : c'est la porte d'entrée
depuis le site public, pas un second espace auteur.

La commission de 20 %, le solde à verser, le circuit de relecture avant
publication et la notion de co-auteur sont tous signalés « à valider » par le
document lui-même.

### 3.5 Espace éditeur

Le §2.2 a tranché : l'« espace » du code **est** l'éditeur du document. Rien
n'est donc bloqué, et chaque écran lit une route qui existe.

| Écran | Route | Lecture |
| --- | --- | --- |
| Vue d'ensemble | `/` (membre owner/admin/editor/finance) | `GET /admin/tenant`, `/admin/tenant/statistics`, `/statistics/timeseries`, `/admin/works/stats` |
| Œuvres | `/oeuvres` | `GET /admin/works`, `/admin/works/stats` |
| Suivi des publications | `/publications` | `GET /admin/works`, `/admin/works/stats` |
| Auteurs associés | `/auteurs` | `GET /admin/authors`, `/admin/team` |
| Performances commerciales | `/performances` | `GET /admin/tenant/statistics`, `/statistics/timeseries` |
| Finances | `/finances` | `GET /admin/tenant/statistics`, `/admin/tenant/payouts/balance` |
| Paramètres éditeur | `/parametres` | `GET`/`PATCH /admin/tenant` |

Aucune permission ni relation métier n'est créée pour l'occasion : les routes
ci-dessus passent toutes par `TenantAccessGuard`, et RLS décide du reste.

### 3.6 Administration — `admin/app/(dashboard)/`

| Écran du document | Route | État |
| --- | --- | --- |
| Tableau de bord | `/` | 🔁 + bandeau « œuvres en relecture », « Dernières commandes », « Activité récente » (lot 5). Le bandeau « paiements à vérifier » du document reste dehors : B20. |
| Utilisateurs / détail | — | ❌ sans API (**B19**) |
| Auteurs et éditeurs / détail | `/auteurs`, `/auteurs/[id]` | 🔁 |
| Œuvres / détail / relecture | `/oeuvres`, `/oeuvres/[id]` | 🔁 + panneau « Décision » de relecture pour l'administration (lot 5) |
| Catégories (+ suppression) | `/categories`, `/categories/[id]` | 🔁 + nombre d'œuvres annoncé avant suppression (lot 5). Le réordonnancement par glisser-déposer reste dehors : B21 ; la réattribution : B14. |
| Commandes / détail / annulation | `/commandes`, `/commandes/[id]` | 🔁 |
| Paiements / détail et événements | `/paiements` | ❌ sans API (**B20**) |
| Commissions / règles / historique | `/commissions` | 🔁 + colonne « Portée » et avertissement de neutralisation (lot 5) |
| Prestataires / configuration | `/paiements` | 🔁 **page propre** : `/paiements` ne porte que les prestataires, il n’y a pas d’onglet à extraire. |
| Journal d'activité | `/logs` | 🔁 |
| Paramètres | `/parametres` | 🔁 |

Routes d'administration **absentes du document** : `/retraits`,
`/modele-economique`, `/mise-en-avant`, `/team`, `/profil`, `/securite`. Elles
sont fonctionnelles et ne doivent pas être supprimées : le document ne les
couvre simplement pas, et le brief demande de construire les écrans manquants
« en respectant strictement le design system validé ».

Le document signale comme à valider : règles de commission multiples, mode
sandbox par prestataire, permission de marquer un paiement comme échoué à la
main, réattribution des œuvres lors d'une suppression de catégorie.
**Les quatre points ont été tranchés le 30 décembre 2026** (décisions ci-dessous).

#### Les quatre points « à confirmer » du lot 5 — décisions

| Point | Décision | Portée |
| --- | --- | --- |
| **Règles de commission multiples** | Le recouvrement des portées est autorisé — c'est la raison d'être de la hiérarchie. L'écran affiche la portée de chaque règle et avertit lorsqu'une règle plus spécifique la neutralise déjà. | Interface seule : `selectRule()` arbitre déjà, de façon déterministe et testée. |
| **Mode bac à sable par prestataire** | L'environnement est **affiché, jamais modifiable depuis l'interface**. La bascule `sandbox` → `production` reste hors du back-office tant que son garde-fou n'est pas décidé — elle est indissociable des identifiants, qui diffèrent entre les deux environnements. | Interface seule, en lecture. |
| **Marquer un paiement en échec à la main** | Action ouverte, mais encadrée : réservée au rôle `admin` plateforme, motif obligatoire, tracée au journal d'activité, **refusée sur un paiement déjà `succeeded`**. Un humain peut contredire le prestataire sur un paiement resté en attente, jamais sur un paiement abouti. | Tâche backend **B13**, spécifiée avant écriture. |
| **Réattribution des œuvres à la suppression d'une catégorie** | La suppression d'une catégorie non vide est **refusée** tant qu'une catégorie de destination n'est pas fournie. L'écran annonce le nombre d'œuvres concernées avant d'agir. Le `onDelete: SetNull` actuel décatégorise en silence. | Tâche backend **B14**, spécifiée avant écriture. |

**Les deux premiers sont livrés au lot 5.** « Commissions » affiche désormais
une colonne « Portée » (Auteur, Espace, Type d'espace, Globale), le nombre de
règles plus spécifiques qui passent avant, et un avertissement rouge sur toute
règle qu'une règle de même portée, entrée en vigueur plus tard, neutralise
définitivement — avec un rappel en tête de page. Le calcul vit dans
`admin/src/components/admin/settings/commission-rule-scope.ts`, onze cas de
test, et réutilise l'arbitrage de `selectRule()` sans le dupliquer.
« Paiements » affiche l'environnement du prestataire en lecture seule, avec la
raison : la bascule est indissociable des identifiants, qui diffèrent entre bac
à sable et production.

Les deux derniers
touchent les paiements et les règles métier : chacun passe par sa tâche
backend, proposée avec sa spécification avant toute écriture, comme le brief
l'exige.

### 3.7 Expérience mobile

Le document consacre 25 écrans au mobile (390 px), dont une **barre de
navigation basse** à cinq entrées — Accueil, Catalogue, Bibliothèque,
Commandes, Compte pour le lecteur ; Accueil, Œuvres, Publier, Ventes, Compte
pour l'auteur ; Accueil, Commandes, Paiements, Œuvres, Plus pour
l'administration. Ce composant n'existe pas : `mobile-menu.tsx` est un tiroir
latéral.

---

## 4. Ce qui manque côté backend

Récapitulatif, sans contournement possible côté frontend.

| Besoin | Écrans concernés | État |
| --- | --- | --- |
| Module de notifications | Lecteur, auteur, administration | **Absent**. Aucun module, aucune table, aucun endpoint. |
| ~~Écriture d'œuvre par l'auteur~~ | Tout l'espace auteur | **Faux constat, corrigé au §2.3.** `/admin/works` est gardé par `TenantAccessGuard`, et la policy `works_insert` autorise déjà un membre de rôle `author` à écrire ses propres œuvres. |
| ~~Entité éditeur~~ | Tout l'espace éditeur | **Tranché au §2.2** : l'espace du code est l'éditeur du document. Aucune entité à créer. |
| **B2** — Route de lecture des téléchargements | « Mes téléchargements » | **Livrée**. `GET /library/downloads` (`docs/SPEC_B2_LIBRARY_DOWNLOADS.md`), sept cas e2e dans `api/test/library.e2e-spec.ts`. |
| **B12a** — Filtre `status` sur `/admin/works` | Onglets « Toutes / Publiées / En relecture / Brouillons » | **Livré**. Paramètre optionnel validé par `@IsEnum(WorkStatus)`, combiné au périmètre du tenant ; trois cas e2e dans `api/test/admin-works-tenant.e2e-spec.ts`. |
| **B12b** — Agrégation des ventes par œuvre et par auteur | « Ventes par œuvre », « Les plus vendus », « Finances » (éditeur), colonne « Ventes » des auteurs associés | **Livrée** (lot 4c). Quatre routes sous `/admin/tenant/statistics` : `works` (exemplaires, brut, frais prestataire, commission, net, avec `limit`), `formats`, `authors`, `sales-timeseries`. Mêmes rôles financiers que la policy RLS `sale_distributions_select` ; sept cas e2e dans `api/test/commissions.e2e-spec.ts`. |
| **B12c** — Agrégation des ventes d’un auteur | « Ventes par œuvre » et « Exemplaires vendus » de l’espace auteur | **Livrée** (lot 4d). `GET /authors/me/sales/works` et `/sales/units-timeseries`, bornées à l’`author_id` du demandeur ; deux cas e2e supplémentaires. |
| **B13** — Marquer un paiement en échec à la main | Action du détail de paiement | **Absente**, et ouverte par décision du 30 décembre 2026. Rôle `admin` plateforme uniquement, motif obligatoire, trace au journal d'activité, refusée sur un paiement déjà `succeeded`. |
| **B14** — Garde-fou à la suppression d'une catégorie | Écran « Catégories » | **Absent**. `onDelete: SetNull` décatégorise les œuvres en silence. Par décision du 30 décembre 2026 : refus tant qu'aucune catégorie de destination n'est fournie, et comptage des œuvres annoncé avant d'agir. |
| **B22** — Adresse du back-office dans les courriels | Tous les messages qui renvoient à l'administration | **Erronée**. `TransactionalMailService` compose `${FRONTEND_URL}/admin/...` : le back-office est une application distincte, servie ailleurs. Sept liens mènent donc à une page inexistante. Corriger demande une variable d'environnement propre (`ADMIN_URL`), donc un déploiement : hors interface. |
| **B23** — Notifier l'auteur d'une mise en vente | Panneau « Décision » de relecture | **Absente**. `AdminWorksService` ne notifie que `submitted`, `approved` et `rejected` : publier une œuvre n'envoie aucun message. L'écran le dit au lieu de promettre un e-mail. |
| **B21** — Ordre d'affichage des catégories | « Glissez les lignes pour changer l'ordre d'affichage » | **Absent du modèle**. La table `categories` n'a aucune colonne de rang, et `GET /categories` trie par nom. Les lignes ne sont pas rendues glissables : un glissement sans effet serait un faux. |
| **B19** — Liste et détail des utilisateurs | « Utilisateurs / détail » de l'administration | **Absent**. Aucun contrôleur `admin/users` : ni liste, ni détail, ni changement de rôle ou de statut. Les seuls comptes visibles depuis le back-office sont les auteurs (`/auteurs`) et les membres d'un espace (`/team`). L'écran n'est pas construit. |
| **B20** — Liste et détail des paiements | « Paiements / détail et événements » de l'administration | **Absent**. Aucun contrôleur `admin/payments`. Les paiements ne sont lisibles qu'à travers leur commande (`/admin/orders/:id`), sans journal d'événements prestataire. `/paiements` ne porte donc que la configuration des prestataires. **B13** en dépend : l'action « marquer en échec » n'a pas d'écran où vivre. |
| **B15** — Taux de commission lisible par l'auteur | « Vous recevez X FCFA par vente », étape « Prix » de l'assistant | **Absent**. `GET /admin/commission-rules` est réservé au rôle `admin` de la plateforme, et `/authors/me/revenue` ne renvoie que des totaux — nuls pour une œuvre qui n'a jamais été vendue. Le montant net n'est donc pas affiché à la saisie du prix : il serait inventé. |
| **B16** — Co-auteurs d'une œuvre | « Ajouter un co-auteur », étape « Auteur(s) » | **Absent du modèle**. `Work.authorId` désigne un auteur unique, et aucune table n'associe plusieurs auteurs à une œuvre. Le bouton de la maquette n'est pas construit. |
| **B17** — Date de soumission à la relecture | Frise « Suivi de publication » | **Absente**. `works` stocke `createdAt` et `publishedAt`, pas d'horodatage de soumission. Le jalon affiche son état, jamais une date reconstituée. |
| **B18** — Langue d'une œuvre en écriture | Étape « Informations générales » de l'assistant | **Absente des DTO**. `works.language` existe et vaut « Français » par défaut, mais ni `CreateWorkDto` ni `UpdateWorkDto` ne l'exposent. Le champ est affiché en lecture seule : un menu déroulant n'enregistrerait rien. |
| Lettre d'information | Pied de page, accueil | Signalé « fonctionnalité à confirmer » par le document. |
| Format broché : stock, livraison, retrait | Fiche livre, achat | Signalé « reste à définir » par le document. |
| **B4** — Mémoriser et exposer le moyen de paiement | Les huit écrans d'état du tunnel, la confirmation | **Absent**. Le canal choisi n'est pas persisté, et `PaymentResponse` n'expose pas `paymentMethod`. |
| **B5** — Statut de paiement expiré | État « Transaction expirée » | **Absent**. `PaymentStatus` n'a pas de valeur `expired`. |
| **B6** — Nature du canal de paiement | Écran « Comment souhaitez-vous payer ? » | **Absente**. `PaymentChannel` ne distingue pas une carte d'un Mobile Money. |
| **B7** — `workSlug` sur une ligne de commande | « Revenir au livre » depuis un écran d'état | **Absent** de `OrderItemResponse`. Le lien renvoie au catalogue. |
| **B8** — Confirmer un changement d'adresse e-mail | « Mon profil » | **Absent**. `updateProfile()` remplace l'adresse sans revérification : le document promet un lien de confirmation préalable. |
| **B9** — Téléphone dans le profil | « Mon profil » | **Absent des DTO**. La colonne `users.phone` existe et sert déjà à pré-remplir un paiement, mais ni `UpdateProfileDto` ni `AuthUserResponse` ne la portent. |
| **B10** — `GET /payments/me` | « Mes paiements » | **Absente**. La page reconstitue la liste depuis les commandes, une requête par commande. |
| **B11** — Filtre et recherche sur `/orders/me` et `/library` | « Mes commandes », « Ma bibliothèque » | **Absents**. Les filtres du document ne sont pas construits. |

Conformément au brief, aucune de ces fonctionnalités ne doit être simulée.
L'écran qui en dépend n'est pas construit tant que l'API ne le porte pas.

---

## 5. Le design system

Livré et vérifié. Source unique de vérité :

- [`packages/shared/src/styles/tokens.css`](../packages/shared/src/styles/tokens.css) —
  palette officielle, neutres, teintes dérivées, rayons, ombres, grilles,
  échelle d'espacement ;
- [`packages/shared/src/styles/base.css`](../packages/shared/src/styles/base.css) —
  échelle typographique et socle commun ;
- [`packages/shared/src/ui/`](../packages/shared/src/ui/) — 20 primitives,
  partagées par les deux applications.

### Décisions à retenir

**Les noms de jetons existants ont été conservés.** `--primary`, `ink-*`,
`paper-*`, `type-h2`… désignent désormais les valeurs validées. Les quelque 400
appels en place ont ainsi basculé sur la nouvelle palette sans être modifiés,
ce qui restyle les deux applications d'un seul tenant plutôt que page par page.

**Un seul cran typographique est dérivé.** Le document nomme le rôle « Libellé »
sans en chiffrer la taille ; il est fixé à Geist SemiBold 14 / 20, déduit du
cran « Petit » passé en SemiBold. Tous les autres crans sont ceux du document.

**Trois contrastes ont imposé une teinte hors palette.** Le vert de marque ne
tient que 4,37:1 sur le vert pâle et le jaune de marque 1,56:1 sur le jaune
pâle : les badges d'état posent donc une teinte sombre en texte
(`--success-foreground`, `--warning-foreground`, `--destructive-on-muted`), ce
qui les remonte entre 4,95:1 et 12,23:1. Le survol du bouton Accent est fixé à
`#E8A810` : assombrir jusqu'au `--gold-600` ferait retomber le bleu marine à
4,17:1.

Le gris moyen officiel `#8B929B` reste à 3,14:1 — conforme pour un contour ou
une icône, jamais pour du texte, comme le document le dit lui-même.

---

## 6. État d'avancement

| Lot | État |
| --- | --- |
| 1 — Analyse et correspondance | **Fait** (ce document) |
| 2 — Design system | **Fait et vérifié visuellement** |
| 3 — Site public | **Fait** |
| 4 — Achat | **Fait** — onze écrans sur douze ; « transaction expirée » reste inatteignable (B5) |
| 5 — Espace lecteur | **Fait** — neuf écrans sur dix ; seul « Notifications » (B3) reste dehors |
| 6 — Espaces auteur et éditeur | Auteur : en attente des routes d'écriture. Éditeur : à refondre sous ce nom. |
| 7 — Administration | À faire |
| 8 — Responsive et recette | À faire |

Le basculement du design system a restylé toutes les pages existantes des deux
applications. Aucune n'a encore été **recomposée** sur les maquettes : c'est
l'objet des lots 3 à 8.

---

## 7. Suppression douce — généralisation (30 décembre 2026)

Demande : « Mets le soft delete partout. »

### Ce que « partout » veut dire ici

La suppression douce porte sur **ce que l'application supprime pour le compte
d'une personne**. Avant ce lot, deux tables seulement l'avaient : `works` et
`payment_providers`. Les cinq autres suppressions que le produit expose
passaient par un `DELETE` réel ; elles ont basculé :

| Entité | Suppression déclenchée depuis | Effet |
| --- | --- | --- |
| `authors` | Auteurs → Supprimer | Disparaît de l'administration et du site public, ses œuvres avec elle. Ventes, traductions et règles de commission intactes. |
| `categories` | Catégories → Supprimer | Disparaît des filtres. **Les œuvres gardent leur `category_id`** : l'ancien `ON DELETE SET NULL` effaçait le classement, plus maintenant. |
| `work_formats` | Fiche d'œuvre → Formats → Supprimer | Retiré de la vente. Les lecteurs qui l'ont acheté gardent leur accès. Recréer le même `format_type` **réactive la même ligne**. |
| `commission_rules` | Modèle économique → Supprimer | Ne s'applique plus aux ventes suivantes. Les répartitions figées gardent leurs montants **et leur référence** vers la règle qui les a produites. |
| `tenant_members` | Équipe → Retirer | Accès perdu immédiatement. Réinviter la même personne réactive la ligne, en `invited` : elle doit accepter de nouveau. |

### Ce qui garde un `DELETE` réel, et pourquoi

Ce n'est pas un oubli, c'est la limite du principe :

- **Sessions, jetons et codes à usage unique** (`sessions`, `login_otp`,
  `email_verification_tokens`, `password_reset_tokens`, `pending_logins`,
  `two_factor_recovery_codes`, `user_two_factor`). Un jeton « supprimé » qui
  existe encore est une faille, pas une archive. Révoquer doit effacer.
- **Tables en ajout seul** (`activity_logs`, `payment_events`,
  `payout_events`, `login_attempts`). Personne ne les supprime depuis le
  produit ; les seules suppressions sont des purges d'exploitation.
- **`work_preview_pages`.** Les pages d'extrait sont *reconstruites* à chaque
  régénération : ce `deleteMany` est un recalcul, pas une suppression.
- **`system.service.ts`.** Remise à zéro d'exploitation, volontairement
  destructrice.
- **`users`, `tenants`, `orders`.** Aucun endpoint ne les supprime (cf. B19 pour
  les comptes). Ajouter une colonne que rien n'écrit n'apporte rien, et sur
  `users` ce serait un piège : l'authentification ne la lirait pas, donc un
  compte « supprimé » pourrait encore ouvrir une session.

### Conséquences de sécurité — le point le plus important

Retirer un membre d'équipe était un `DELETE`, c'est devenu un `UPDATE`. Trois
corrections étaient nécessaires, toutes dans
`20261230130000_tenant_member_soft_delete_rls` :

1. **`app_is_tenant_member()` exclut désormais `deleted_at IS NOT NULL`.** Cette
   fonction décide de presque tous les accès d'un espace : sans ce critère, une
   personne retirée de l'équipe aurait gardé l'intégralité de ses droits en
   base. C'est la ligne la plus importante de tout le lot.
2. **La policy `tenant_members_update` reprend le cas « quitter un espace »**,
   que `tenant_members_delete` portait et que plus personne n'emprunte.
3. **Un déclencheur borne ce qu'une personne sans droit de gestion d'équipe peut
   changer sur sa propre ligne** : accepter une invitation, ou partir. Jamais
   son rôle, jamais lever sa propre suspension. Sans lui, élargir la policy
   UPDATE aurait ouvert une escalade de privilèges.

Même logique pour les auteurs
(`20261230140000_author_soft_delete_guard`) : `authors_delete` n'autorisait que
les propriétaires et admins d'espace, là où `authors_update` accepte aussi un
éditeur. Un déclencheur rend à la base son mot à dire, pour que la défense en
profondeur ne disparaisse pas par effet de bord d'un changement de mécanique.

La résolution de règle de commission exclut elle aussi les règles supprimées :
une règle invisible qui continuerait à décider d'une commission fausserait le
montant prélevé.

### Ce que ce lot ne livre pas

**Il n'y a pas d'écran de corbeille.** Rétablir une ligne supprimée se fait en
base, pas depuis l'administration. Les textes de confirmation le disent ainsi
(« son rétablissement reste possible côté serveur ») plutôt que de promettre un
bouton qui n'existe pas. Un écran de restauration est une tâche à part, à
spécifier : qui peut rétablir quoi, et ce que devient une ligne dont l'unicité
a été reprise entre-temps.

**Les valeurs uniques ne sont pas libérées.** Un auteur ou une catégorie
supprimé garde son `slug`. Recréer une entrée avec le même slug échoue en
conflit, et le message le dit désormais explicitement.

---

## 8. Pagination serveur — généralisation (30 décembre 2026)

Demande : « Implémente complètement et totalement la pagination serveur. »

### Le socle commun

[`api/src/common/pagination/pagination.query.ts`](../api/src/common/pagination/pagination.query.ts)
porte désormais `PaginationQuery`, `PaginatedResponse<T>`, `paginationMeta()` et
`paginationSlice()`. Six DTO recopiaient les mêmes décorateurs au mot près, et
trois modules redéclaraient la même forme de réponse
(`AdminPaginatedResponse`, `PaginatedOrdersResponse`, un objet anonyme pour les
règles de commission). Le plafond `perPage` était déjà annoncé avec un message
dans trois fichiers et sans message dans trois autres : c'est exactement ainsi
qu'une règle recopiée commence à diverger.

### Ce qui a été paginé

| Route | Avant | Après |
| --- | --- | --- |
| `GET /admin/payouts` | tableau complet | `page`/`perPage` + filtre `status` typé |
| `GET /admin/tenant/payouts` | tableau complet | `page`/`perPage` |
| `GET /admin/team` | tableau complet | `page`/`perPage` + filtre `role` |
| `GET /admin/payment-providers` | tableau complet | `page`/`perPage` |
| `GET /authors` | tableau complet | `page`/`perPage` (24 par défaut) |
| `GET /tenants/public` | tableau complet | `page`/`perPage` |
| `GET /admin/tenant/statistics/works` | `limit`, plafonné à 100 | `page`/`perPage` |
| `GET /admin/tenant/statistics/authors` | plafonné à 100 | `page`/`perPage` |
| `GET /authors/me/sales/works` | `limit`, plafonné à 100 | `page`/`perPage` |

Les trois dernières méritent un mot : un plafond n'est pas une pagination. Le
tableau « Par œuvre » de l'écran Finances montrait cent lignes sans jamais dire
qu'il en existait deux cents. `meta.total` le dit maintenant, et les pages
suivantes existent.

### Ce qui reste volontairement entier, et pourquoi

Une liste n'est pas un tableau. Celles qui suivent sont bornées par
construction : les paginer n'ajouterait rien et casserait ce qu'elles servent.

- **`GET /categories`** — une taxonomie fermée, qui remplit les filtres du
  catalogue. Un filtre qui ne propose qu'une partie de ses valeurs ment.
- **`GET /authors/options`** — route **créée** pour cette raison précise. Le
  filtre « Auteur » du catalogue se nourrissait de `GET /authors` ; une fois
  celui-ci paginé, il n'aurait plus proposé que les 24 premiers auteurs sans
  que rien ne le dise. Cette route rend deux chaînes courtes et un décompte par
  auteur, et elle est mise en cache. Le jour où un menu déroulant deviendra
  illisible, ce n'est pas la pagination qu'il faudra y ajouter mais un champ de
  recherche — `GET /authors` accepte déjà `?q=`.
- **`GET /admin/tenant/statistics/formats`** — cinq types de format.
- **`GET /payments/channels`** — capacités déclarées par les pilotes.
- **`GET /tenants/me`** — les espaces d'une personne, une poignée.
- **Séries temporelles** — bornées à 366 points par `MAX_TIMESERIES_DAYS`.
- **`GET /admin/commission-rules`** côté écran : la route EST paginée, mais
  l'administration demande délibérément tout en une page. La colonne « Portée »
  répond à « cette règle s'appliquera-t-elle un jour ? », et une règle n'est
  masquée que par rapport à l'ensemble des autres : sur une page de vingt, le
  calcul dirait n'importe quoi. Au-delà de cent règles, l'écran affiche
  « Analyse partielle » plutôt que de laisser croire le contraire.

### Les totaux, là où ils se calculaient sur la liste reçue

C'est le vrai danger de la pagination, et il n'est pas visuel : plusieurs
écrans additionnaient les lignes affichées pour en tirer un total de période.
Paginer sans y toucher aurait transformé des chiffres justes en chiffres faux,
sans un seul avertissement.

- **Finances → Ventes brutes / Commissions / Revenus nets** : viennent
  maintenant de `GET /admin/tenant/statistics`, qui agrège la période entière
  en base.
- **Performances → exemplaires, ventes brutes, titres vendus** : la série
  temporelle, la répartition par format, et `meta.total` de la répartition par
  œuvre — qui est très exactement le nombre d'œuvres distinctes vendues.
- **Retraits → « Demandes en attente »** : `GET /admin/payouts?status=pending&perPage=1`,
  dont seul `meta.total` est lu.
- **Équipe → « Propriétaires » / « Administrateurs »** : d'où le filtre `role`
  ajouté à la route, interrogé deux fois en `perPage=1`.
- **Export CSV de Finances** : parcourt toutes les pages avant d'écrire le
  fichier. Un export nommé d'après une période mais ne contenant qu'une page
  serait un faux document.
- **Onglet « Ventes » d'une œuvre** : ce classement est parcouru jusqu'à
  trouver l'œuvre. Ne lire que la première page ferait dire « aucune vente sur
  la période » à une œuvre classée au-delà du vingtième rang.
- **Prestataires de paiement** : la page est demandée au plafond, les quatre
  cartes se calculent dessus, et l'écran signale le cas — théorique — où elle ne
  contiendrait pas tout.

## 9. Colonne d'identifiant — les deux espaces (30 décembre 2026)

Demande : « dans les espaces (admin & client) on doit avoir une colonne avant
les noms, soit un ID ».

Le composant vit désormais dans `packages/shared/src/ui/id-cell.tsx` plutôt que
dans `admin/src/components/admin/shell/` : les deux applications l'affichent, et
un second exemplaire aurait divergé au premier ajustement. Les quinze écrans
d'administration qui l'importaient pointent sur le paquet partagé.

**Ce sont les derniers caractères de l'identifiant qui sont montrés**, et non les
premiers. La base est en UUID v7 : les douze premiers caractères hexadécimaux
sont l'horodatage de création, et le jeu de données de développement, préfixé
`de700000-0000-…`, donne littéralement la même tête à toutes ses lignes. Une
colonne où chaque ligne affiche « de700… » n'identifie rien. L'identifiant
complet reste lisible par l'info-bulle native (`title`), sans JavaScript.

### Espace client

`web/` ne contient aucun `<table>` de données — les listes du lecteur sont des
grilles CSS avec une ligne d'en-tête `aria-hidden`, partagée avec les lignes par
une constante `COLUMNS`. La colonne a donc été ajoutée en tête de cette
constante **et** de l'en-tête, pour que les deux restent alignés :

| Écran | Identifiant affiché |
| --- | --- |
| `mes-commandes` | `order.id` — la référence lisible (`orderNumber`) garde sa propre colonne, comme dans le tableau des commandes du back-office |
| `mes-telechargements` | `entry.libraryId` — la ligne de bibliothèque, pas l'œuvre : c'est elle que l'API lit pour autoriser la remise du fichier |
| `mes-paiements` | `payment.id` — l'identifiant que le support demande quand un règlement est contesté |

`bibliotheque` reste une grille de couvertures : ce n'est pas un tableau, et un
identifiant sous une jaquette n'aiderait personne.

## 10. Lot 6 — Responsive, recette à 1440 / 768 / 390 px (30 décembre 2026)

### Comment la passe a été faite

Chrome refuse de quitter son état maximisé sur cette machine : les lots
précédents ont donc tous terminé sur un « reste la passe 768 / 390 px, qui
attend toujours que le navigateur accepte de se redimensionner ». Le contournement
tient en une phrase : **une iframe de largeur exacte dans la page**. Les requêtes
média d'une iframe répondent à la largeur de l'iframe, pas à celle de la fenêtre,
et comme la page hôte et l'iframe partagent l'origine, le DOM mesuré est lisible
depuis l'extérieur.

Chaque écran a donc été chargé à 390, 768 puis 1440 px et mesuré, plutôt que
regardé :

- **débordement** — tout élément dont le bord droit dépasse la fenêtre, ou dont
  le bord gauche passe derrière elle ;
- **texte coupé** — toute boîte dont le contenu est plus large qu'elle, sans
  ellipse ni défilement assumé ;
- **cible tactile** — à 390 px, tout bouton ou lien sans libellé de moins de
  32 px.

Un défilement horizontal volontaire (le carrousel de genres, un tableau dans son
conteneur défilant) n'est pas un débordement : ce qui en dépasse reste
atteignable. La mesure l'ignore donc explicitement, sans quoi elle aurait signalé
une trentaine de faux positifs et caché les vrais.

### Périmètre mesuré

| Espace | Écrans | Compte |
| --- | --- | --- |
| Site public | 16 (accueil, catalogue, fiche livre, auteurs, fiche auteur, éditeurs, vitrine d'éditeur, FAQ, contact, à propos, publier, panier, 4 pages légales) | visiteur |
| Espace lecteur | 5 (vue d'ensemble, bibliothèque, commandes, téléchargements, paiements) | `lectrice@gebook.test` |
| Administration plateforme | 18, dont 4 pages de détail | `admin@gebook.test` |
| Espace éditeur | 9 | `editrice@gebook.test` |
| Espace auteur | 4 | `auteur@gebook.test` |

### Les sept défauts trouvés, et ce qu'ils étaient

1. **La barre latérale du back-office à 768 px.** Le défaut le plus grave, et le
   seul qui touchait tous les écrans d'administration à la fois : une barre fixe
   de 16 rem ne laisse que 512 px de contenu sur une tablette, le document était
   poussé à 930 px et la page entière défilait latéralement, en-tête comprise. Le
   seuil d'escamotage de `use-mobile.ts` passe de 768 à 1024 px. Ce crochet ne
   sert qu'à `ui/sidebar.tsx`, et le bouton d'ouverture existait déjà dans
   l'en-tête : sous 1024 px, la navigation se replie derrière lui.
2. **« Ma bibliothèque » à 390 px.** Un bouton est `whitespace-nowrap` :
   « Télécharger » gardait sa largeur et poussait l'étiquette de format hors de
   la carte, le document défilait de 33 px. Les deux se répartissent sur deux
   lignes, format au-dessus de l'action, et reviennent sur une ligne dès `sm`.
3. **« Mes paiements » à 390 px — régression du lot précédent.** La colonne
   d'identifiant ajoutée le matin même consommait les 80 px qui manquaient : le
   titre, seul élément `min-w-0` de la rangée, tombait à 7 px, soit une colonne
   de lettres. Il prend sa propre ligne sur un téléphone.
4. **« Mes commandes » à 1440 px.** La colonne du titre recevait 62 px pendant
   que « Référence » en gardait 184. Le budget de colonnes a été refait, mesure à
   l'appui : le titre passe à 158 px et la référence tient sur une ligne. Même
   correction, plus légère, sur « Mes téléchargements ».
5. **Tri des colonnes de « Commandes » (back-office), à 390 px.** Les boutons
   d'en-tête ne faisaient que 16 px de haut, la hauteur de leur texte. Ils
   reprennent la hauteur de la cellule, sans rien changer à l'apparence.
6. **Cases « Mise en avant » et pastilles de couleur de l'éditeur de texte.**
   20 px de côté, sous le seuil de confort tactile. Les premières reprennent la
   hauteur de leur cellule, les secondes passent à 32 px sous `sm` et retrouvent
   leur taille dès qu'il y a une souris.
7. **« Paramètres » de l'éditeur à 390 px.** L'aperçu de couverture et le bouton
   « Changer la couverture » demandaient ensemble 319 px dans un panneau qui en
   offre 309. La rangée passe à la ligne.

### Ce qui a été écarté, et pourquoi

- Les **liens de texte en ligne** de moins de 32 px de haut (pied de page,
  « Réessayer » au milieu d'une phrase d'erreur) : transformer un mot d'une
  phrase en bloc tactile abîmerait la phrase. Ce sont des liens de prose, pas des
  commandes.
- Les **champs `sr-only`** d'1 px des sélecteurs de format : la cible visible est
  l'étiquette.
- Une **étiquette d'axe SVG** dépassant de 5 px sa boîte mesurée dans un
  graphique Recharts : un `<text>` SVG n'est pas rogné sans `clipPath`.

### État final

Aux trois largeurs, sur les 52 écrans mesurés : aucun débordement, aucun texte
coupé, aucune cible tactile sous le seuil.
