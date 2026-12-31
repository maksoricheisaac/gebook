# Prompt : refonte complète du design de GeBook

Tu es designer produit et développeur front senior. Tu as accès à toute la codebase de GeBook (monorepo pnpm : `web/`, `admin/`, `api/`, `packages/shared/`). Refais entièrement le design de GeBook dans le style de Xania (https://xania.goelway.com/), avec l'identité de GeBook.

Avant de commencer, lis `GEBOOK_DESCRIPTION.md`, les `AGENTS.md` du projet et la documentation de la version de Next.js installée (Next 16, React 19). Ses conventions diffèrent des versions plus anciennes.

---

## 1. Objectif

Le design actuel paraît ancien : titres en serif maigre, grands vides blancs, peu d'images, genres en liste de texte, espace lecteur qui ressemble à un back-office. Le nouveau doit être moderne, dense, chaleureux et centré sur les couvertures.

**À reprendre de Xania : le langage visuel.**
- Hero en dégradé sombre, coins bas très arrondis, halo de couleur chaude.
- Titres sans-serif très gras, serrés, avec une partie en couleur.
- Grande recherche blanche au centre du hero.
- Couvertures en volume et petits badges flottants.
- Cartes blanches arrondies, ombres douces, boutons en dégradé.
- Petit surtitre en capitales au-dessus de chaque titre de section.
- Carrousels de livres, cartes auteurs avec bandeau, genres illustrés par des couvertures.

**À ne pas reprendre :** son logo, ses textes, ses images, son code, son couple bleu et orange. Les textes et visuels de GeBook sont originaux. Un visiteur doit reconnaître GeBook, pas une copie de Xania.

---

## 2. Règles absolues

1. **Aucune donnée inventée.** Pas de faux avis, fausses notes, faux compteurs, faux témoignages, ni « meilleures ventes » sans données. Si l'API ne fournit pas une information, ne l'affiche pas.
2. **Ne casse aucune logique métier :**
   - les 11 états du paiement restent distincts, déduits de l'état serveur ; jamais deux règlements en vol ;
   - la politique d'aperçu reste décidée côté serveur ;
   - les fichiers privés ne sortent que par leur contrôleur ;
   - les commandes passées s'affichent depuis leurs instantanés ;
   - le cookie de session passe toujours par le relais BFF ;
   - les pages du catalogue restent en `force-dynamic` ;
   - aucun affichage ne dépend du rôle plateforme `author`, jamais attribué.
3. **Pas de modification de l'API ni de la base** sans l'expliquer et attendre mon accord.
4. **Aucune couleur, ombre, taille ou police codée en dur** dans les composants : tout passe par `packages/shared/src/styles/tokens.css`.
5. **Pas de nouvelle bibliothèque** si Radix, Tailwind v4, Lucide, GSAP ou Recharts suffisent. Seule exception prévue : la police.
6. **Interface en français**, tutoiement interdit, phrases courtes. Montants au format `4 500 FCFA`.
7. **Accessibilité AA :** contraste de 4,5:1 minimum pour le texte, focus visible, navigation au clavier, cibles tactiles de 44 px minimum.

---

## 3. Système de design

### 3.1 Couleurs

Garde les couleurs du logo et les primitives existantes (`ink`, `paper`, `leaf`, `gold`, `clay`). Change leur usage.

| Rôle | Valeur | Usage |
|---|---|---|
| Dégradé de marque | `linear-gradient(135deg, #01101f 0%, #042a56 55%, #0a4e95 100%)` | hero, pied de page, bandeaux |
| Halo chaud | `radial-gradient(900px 420px at 85% 10%, rgb(253 187 25 / 22%), transparent 60%)` | par-dessus le dégradé |
| Halo froid | `radial-gradient(700px 500px at 0% 100%, rgb(17 99 181 / 50%), transparent 60%)` | par-dessus le dégradé |
| Trame | points blancs à 5 % d'opacité, tous les 24 px | hero et pied de page |
| Action principale | `linear-gradient(135deg, #0c8143, #085c30)`, texte blanc | acheter, payer, valider, publier |
| Accent fort | `#fdbb19`, texte `#042a56` (8,4:1) | recherche du hero, badges |
| Accent sur fond sombre | dégradé de texte `#ffd76a` vers `#fdbb19` | seconde ligne du titre du hero |
| Bouton secondaire | fond `#e8eef6`, texte `#063a74` | actions secondaires |
| Fond | `#ffffff` et `#f6f8fb` en alternance | sections |
| Titres | `#042a56` | |
| Texte courant | `#252b33` | |
| Texte secondaire | `#5c6570` | |
| Surtitres | `#8a6305` | |
| Bordures | `#e2e6ea` | |
| Texte de succès sur vert pâle | `#0a6e39` sur `#e6f4ec` | |
| Erreur | `#b01318` sur `#fbe8e9` | erreurs seulement |

Interdits : texte blanc sur jaune, texte jaune sur blanc, texte `#0c8143` sur vert pâle.

### 3.2 Typographie

Remplace Instrument Serif partout par **Plus Jakarta Sans** variable, auto-hébergée (`@fontsource-variable/plus-jakarta-sans`), sans appel à Google Fonts. Utilise-la pour les titres et l'interface. Garde Geist uniquement dans les tableaux de données du back-office, avec `tabular-nums`.

| Niveau | Mobile | Bureau | Graisse | Interlettrage | Interligne |
|---|---|---|---|---|---|
| Titre du hero | 36 px | 60 px | 800 | -0,03em | 1,05 |
| Titre de page | 30 px | 44 px | 800 | -0,025em | 1,1 |
| Titre de section | 24 px | 32 px | 800 | -0,02em | 1,15 |
| Titre de carte | 15 px | 16 px | 700 | -0,01em | 1,3 |
| Introduction | 17 px | 19 px | 400 | 0 | 1,55 |
| Texte | 16 px | 16 px | 400 | 0 | 1,6 |
| Secondaire | 14 px | 14 px | 500 | 0 | 1,45 |
| Surtitre | 12 px | 12 px | 700, capitales | 0,14em | 1,2 |

Fusionne le double nommage actuel des classes typographiques et supprime les tailles arbitraires.

### 3.3 Formes, ombres, mouvement

- **Rayons :** couverture 8 px, champ 12 px, bouton 14 px, carte 18 px, bandeau 28 px, bas du hero 36 px (24 px sur mobile), pastille 999 px.
- **Ombre de carte :** `0 12px 30px -18px rgb(4 42 86 / 35%)`. Au survol : `0 24px 50px -20px rgb(4 42 86 / 40%)`.
- **Ombre de bouton vert :** `0 10px 22px -12px rgb(12 129 67 / 80%)`.
- **Boutons :** 44 px de haut, 52 px pour l'achat, texte 14 à 16 px en 700.
- **Largeur du contenu :** 1240 px maximum. Marges de 20 px (mobile), 32 px (tablette), 40 px (bureau).
- **Espace entre sections :** 56 px sur mobile, 88 px sur bureau.
- **Mouvement :** 140 à 300 ms. Survol de carte : montée de 4 px. Apparition au défilement : 12 px et 300 ms, déclenchée avant l'entrée à l'écran pour ne jamais montrer un contenu à moitié effacé.
- Respecte `prefers-reduced-motion`. Sans JavaScript, tout reste visible.

---

## 4. Composants à créer ou refaire

Mets les composants communs dans `packages/shared`. Supprime les doublons entre `web/` et `admin/` (visionneuse, éditeur de texte riche).

**En-tête du site.** Fixe, 68 px, fond blanc à 92 % avec flou, pour que les couvertures ne transparaissent pas.
- Bureau : logo, recherche, Livres, Genres, Auteurs, Publier, panier avec compteur, puis « Se connecter » et « Créer un compte », ou menu du compte.
- Mobile : logo, recherche, panier.
- Prévois une version du logo sans slogan pour les petites tailles et une version lisible sur fond sombre. Si le fichier source manque, demande-le-moi ; ne redessine pas le logo.

**Barre de navigation mobile.** Fixe en bas : Accueil, Rechercher, Bibliothèque, Compte. Respecte la zone de sécurité du téléphone. Masquée dans la liseuse et le paiement.

**`BookCover3D`.** Couverture en perspective légère avec tranche, reflet et ombre. Réservée au hero et à la fiche livre.

**`BookCard`.** Carte blanche, rayon de 18 px :
- couverture entière au ratio 2:3, jamais rognée ;
- badge de format ; badge « Gratuit » si le prix est nul ;
- titre sur 2 lignes maximum, hauteur réservée pour aligner les prix ;
- auteur sur 1 ligne ;
- prix en gras, « dès » si plusieurs formats ;
- bouton rond pour l'extrait, visible aussi sur mobile ;
- une seule carte par livre, quel que soit le nombre de formats.

**`FallbackCover`.** Pour un livre sans couverture : 6 modèles originaux à motifs géométriques, choisis de façon stable à partir du slug, avec titre et auteur lisibles. Plus d'aplat uni.

**`AuthorCard`.** Bandeau en dégradé de marque, portrait rond à cheval sur le bandeau, nom, ville, nombre de livres, bouton « Voir le profil ». Pas de bouton « Suivre » ni de note : ces données n'existent pas.

**`CategoryCard`.** Trois couvertures du genre en éventail sur fond de couleur, nom, nombre réel de livres. Masque les genres vides.

**`SectionHeader`.** Surtitre, titre, lien « Tout voir », flèches de carrousel.

**`BookCarousel`.** Défilement natif avec accroche. 5 cartes sur bureau, 3 sur tablette, 2,2 sur mobile. Utilisable au clavier, sans barre de défilement visible. Avec moins de 5 livres, centre ou élargis la rangée au lieu de laisser un vide.

**États.** Refais les états vide, erreur, chargement et refus. Ajoute des squelettes à la forme exacte du contenu.

---

## 5. Pages du site public

### 5.1 Accueil `/`

1. **Hero** en dégradé de marque, coins bas arrondis.
   - À gauche : badge « La librairie numérique du Congo » (à me faire valider), titre « Nos histoires, **toujours à portée de main.** » avec la partie en gras en jaune, une phrase d'introduction, la grande recherche blanche avec bouton jaune, puis 3 repères réels : nombre de livres, nombre d'auteurs, « Mobile Money et carte ».
   - À droite : 4 couvertures réelles en volume, décalées, et deux badges flottants : « Extrait gratuit » et « Accès dès le paiement confirmé ».
   - Mobile : texte et recherche d'abord, puis une rangée de couvertures.
   - Avec moins de 4 livres, adapte la composition sans dupliquer de couverture.
2. **Bandeau de 4 cartes** à cheval sur le bas du hero : Livres numériques, Livres brochés, Extraits gratuits, Paiement Mobile Money. Chaque carte mène à une page utile.
3. **À découvrir** : carrousel de la sélection de l'équipe.
4. **Lecture du mois** : grand bandeau avec couverture en volume, résumé, prix, « Lire un extrait » et « Voir le livre ».
5. **Genres** : cartes illustrées.
6. **Nouveautés** : grille.
7. **Auteurs** : cartes auteurs.
8. **Comment ça marche** : 3 étapes illustrées (choisir, payer, lire).
9. **Bandeau auteurs** en vert foncé : « Votre livre mérite ses lecteurs », avec « Publier mon livre » et « Inscrire une maison d'édition ».
10. **Pied de page** en dégradé sombre : logo, liens, contact, moyens de paiement, mentions légales. N'affiche que des réseaux sociaux et des numéros réels ; demande-les-moi.

### 5.2 Catalogue `/livres`

- En-tête court en dégradé avec titre et recherche. Une seule recherche dans la page : masque celle de l'en-tête du site ici.
- Pastilles de genres avec nombre réel.
- Bureau : filtres à gauche dans une carte. Mobile : bouton « Filtres » ouvrant un panneau bas, avec « Voir les N livres ».
- Filtres actifs visibles sous forme de pastilles supprimables.
- Grille de 4 colonnes sur bureau, 3 sur tablette, 2 sur mobile.
- Garde les filtres dans l'URL et les deux tris existants. N'affiche pas de tri par prix tant que l'API ne le permet pas.

### 5.3 Fiche livre `/livres/[slug]`

- À gauche : couverture en volume sur un fond doux, bouton « Lire un extrait ».
- À droite : genre, titre, sous-titre, auteur avec portrait et lien, résumé court.
- **Carte d'achat** : choix du format, prix en très grand, « Acheter maintenant », « Ajouter au panier », puis 3 garanties vraies (accès dès la confirmation du paiement, Mobile Money ou carte, livre conservé dans la bibliothèque).
- Écris « Acheter le PDF » ou « Acheter le livre broché », jamais « Acheter en pdf ».
- Mobile : barre d'achat fixe en bas avec format, prix et bouton. Libellés de format sur 2 lignes maximum.
- Ensuite : Présentation, Sommaire, Informations (éditeur, parution, langue, pages, ISBN), carte de l'auteur, Autres livres de l'auteur, Dans le même genre.
- Boutons de partage, dont WhatsApp.
- Si l'utilisateur possède déjà le livre, remplace l'achat par « Lire » et « Télécharger ».

### 5.4 Auteurs, éditeurs, pages éditoriales

- Annuaires : en-tête en dégradé, recherche, grille de cartes.
- Profils : grand bandeau, portrait à cheval, biographie, partage, livres en grille.
- FAQ, contact, à propos et pages légales : même en-tête, texte de 70 caractères de large maximum.

### 5.5 Publier `/publier`

- Hero dédié : « Publiez votre livre. Gardez la main. »
- Deux parcours : « Je suis auteur » et « Je représente une maison d'édition ».
- 4 étapes illustrées, puis questions fréquentes.
- Commission : affiche le taux seulement si une route existante le fournit. Sinon, propose-moi une route publique en lecture seule et n'affiche aucun taux en attendant.
- Ne promets pas de relecture par l'équipe GeBook : le code ne la fait pas aujourd'hui. Signale-moi ce point.
- Le bouton principal mène directement à l'étape utile selon le compte : inscription, création d'espace ou assistant de publication.

### 5.6 Inscription et connexion

- Écran partagé en deux : à gauche, dégradé de marque avec couvertures et 3 avantages ; à droite, formulaire. Mobile : formulaire seul avec un petit bandeau.
- Garde les champs et la sécurité actuels. Code de vérification en 6 cases, avec collage et remplissage automatique.
- N'affiche pas de connexion Google : elle n'existe pas.
- Après connexion, ramène l'utilisateur là où il était, panier compris.

### 5.7 Panier et paiement

- Étapes sur une seule ligne, même sur mobile : numéros, et libellé de l'étape active seulement.
- Récapitulatif dans une carte fixe sur bureau, en bas de l'écran sur mobile.
- Moyens de paiement : grandes cartes à choisir. Leur nombre et leurs noms viennent du prestataire, zéro compris. N'écris aucun opérateur en dur.
- Refais l'apparence des 11 états, avec pour chacun une icône, un titre clair, une phrase et une seule action principale. Ne fusionne aucun état.
- Confirmation : couverture du livre, message de succès, bouton « Lire maintenant » pour un livre numérique.

### 5.8 Espace lecteur

Il doit ressembler à une bibliothèque personnelle, pas à une administration.

- Remplace la barre latérale bleue par une navigation claire et légère. Mobile : liste dans « Compte », sans onglets à barre de défilement.
- Accueil de l'espace : dernier livre acquis en grand avec « Lire », puis les autres livres.
- Bibliothèque : grille de couvertures avec « Lire » en action principale et « Télécharger » en action secondaire.
- Commandes et paiements : cartes sur mobile, tableau simple sur bureau. Retire l'identifiant technique tronqué ; garde la référence de commande.

### 5.9 Liseuse

La visionneuse d'aperçu donne déjà toutes les pages à l'acheteur. Sers-t'en pour la première version du bouton « Lire ».

- Plein écran sur mobile et sur bureau, fond neutre, barre d'outils discrète.
- Zoom, pincement, numéro de page réel, retour, plein écran.
- Chargement progressif des pages avec squelettes.
- Fin d'extrait : carte « Vous avez aimé ? » avec prix et bouton d'achat.
- Filigrane « EXTRAIT » plutôt que « PREVIEW ».
- **À vérifier avant :** le plafond de pages rendues au téléversement. S'il limite les livres achetés, explique-moi le problème et propose une solution. N'affiche jamais « Lire » sur un livre incomplet.
- La reprise à la dernière page demande un modèle et une route : propose le plan, n'y touche pas sans accord.

---

## 6. Back-office `admin/`

Même marque, plus sobre : c'est un outil de travail.

- Fond `#f6f8fb`, cartes blanches de 18 px de rayon, Plus Jakarta Sans pour les titres et les montants.
- Barre latérale bleu nuit conservée, allégée, avec entrée active bien visible. Garde les trois menus selon le type d'espace.
- Vue d'ensemble de l'auteur : bouton principal « Publier un livre », solde disponible en évidence, graphique, derniers livres.
- Tableaux : couverture miniature à côté du titre, statut coloré avec texte, identifiant technique déplacé dans le détail. Sous 768 px, transforme-les vraiment en cartes empilées.
- Assistant de publication : 9 étapes regroupées visuellement en 4 (Le livre, Présentation, Fichiers et prix, Vérification), avec les mêmes champs, contrôles et enregistrements. Aperçu en direct de la fiche livre sur bureau.
- N'affiche une étape en rouge qu'après une tentative de validation.
- Remboursement : masque le bouton si le prestataire annonce `supportsRefund: false`, avec une phrase d'explication.

---

## 7. Performance et partage

- Ajoute `loading.tsx` et `<Suspense>` sur toutes les pages qui lisent l'API. Lance en parallèle les requêtes indépendantes de la fiche livre.
- Images avec `next/image` : tailles déclarées, priorité seulement pour le hero et la couverture principale.
- Objectifs mobiles sur les pages publiques : LCP sous 2,5 s, CLS sous 0,1, en 4G simulée.
- Ajoute une image Open Graph par livre et par auteur, `sitemap.ts` et `robots.ts`, compatibles avec une construction sans backend.

---

## 8. Méthode de travail

Travaille sur une branche dédiée. Avance par phases, avec un commit par phase. **Arrête-toi à la fin de chaque phase**, montre-moi les captures à 390, 768 et 1440 px, et attends ma validation.

1. **Audit** : liste des fichiers touchés, risques, questions. Aucun code.
2. **Fondations** : jetons, police, boutons, champs, cartes, états, page de démonstration interne des composants.
3. **Accueil**, en-tête, pied de page, navigation mobile.
4. **Catalogue et fiche livre.**
5. **Auteurs, éditeurs, publier, connexion, pages éditoriales.**
6. **Panier et paiement.**
7. **Espace lecteur et liseuse.**
8. **Back-office.**
9. **Finitions** : performance, accessibilité, partage, suppression du code mort.

À chaque phase :
- lance le typage, le lint, les tests et la construction ; corrige avant de me montrer ;
- vérifie avec 0, 1, 3 et 20 livres, des titres très longs et des images absentes ;
- vérifie les états de chargement, vide et erreur ;
- vérifie au clavier et à 390 px, sans aucun défilement horizontal de la page.

## 9. Terminé quand

- Plus aucune trace d'Instrument Serif ni de couleur codée en dur.
- Toutes les pages du site public et du back-office utilisent le nouveau système.
- Aucune régression sur l'achat, le paiement, le téléchargement, la publication et les retraits.
- Aucune information affichée n'est inventée.
- Les tests et la construction passent.

Commence par la phase 1. Donne-moi l'audit et tes questions, sans écrire de code.
