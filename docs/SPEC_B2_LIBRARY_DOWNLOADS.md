# B2 — `GET /library/downloads` : historique des téléchargements du lecteur

**État : validée et livrée (lot 3).** Le contrat ci-dessous est celui qui a été
implémenté, sans écart.

- Route : `LibraryController.listDownloads()`, `api/src/modules/library/library.controller.ts`
- Service : `LibraryService.listDownloadsForUser()`, `api/src/modules/library/library.service.ts`
- Requête : `api/src/modules/library/dto/list-downloads.query.ts`
- Réponse : `LibraryDownloadResponse`, `api/src/modules/library/dto/library.response.ts`
- Tests : `api/test/library.e2e-spec.ts`, bloc « Historique des téléchargements » (7 cas, les 6 exigés au §5 plus la protection de l'ordre des routes)
- Écran : `web/app/(site)/mes-telechargements/page.tsx`, entrée de navigation dans `web/src/components/account/account-nav.tsx`

Écran concerné : « Mes téléchargements » de l'espace lecteur (document validé,
section « Espace lecteur »). Conformément au §6, l'écran, son entrée de
navigation et la route ont été livrés dans un seul et même changement.

---

## 1. Pourquoi cette route

Le document validé montre un tableau à quatre colonnes :

| Livre | Format | Taille | Dernier téléchargement | Action |
| --- | --- | --- | --- | --- |
| Les Eaux du Kouilou — Mireille Okemba | EPUB | 2,4 Mo | Jamais téléchargé | Télécharger |
| Tisser la nuit — Aïcha Diallo | PDF | 38 Mo | 22 déc. 2026 | Télécharger |

Trois de ces colonnes n'ont aujourd'hui **aucune source de lecture** :

- **Taille** — `WorkFile.fileSize` existe en base (`Int?`, en octets, plafonné
  par le réglage `max_pdf_size_mb`), mais n'apparaît dans aucun DTO de réponse.
- **Dernier téléchargement** — `Download.downloadedAt` existe en base, avec un
  index `idx_downloads_date`, et `LibraryService.download()` écrit bien une
  ligne à chaque remise de fichier. Aucune route ne la relit.
- **« Jamais téléchargé »** — se déduit de l'absence de ligne `Download`, donc
  de la même donnée.

`GET /library` ne porte que `downloadCount` et `downloadLimit` : un compteur,
pas un historique. Reconstituer l'écran à partir de lui obligerait à inventer
une date, ce que la mission interdit.

---

## 2. Contrat proposé

### Route

```
GET /library/downloads
```

- Montée dans `LibraryController` (`@Controller('library')`), déjà protégé par
  `@UseGuards(AuthGuard)`.
- **Déclarée avant** `@Get(':id/download')` dans le contrôleur : sans cela,
  Nest ferait correspondre `downloads` au paramètre `:id`, et `ParseUUIDPipe`
  répondrait 400 au lieu de servir la liste.

### Requête

`ListDownloadsQuery`, calquée sur `ListLibraryQuery` :

| Paramètre | Type | Défaut | Borne |
| --- | --- | --- | --- |
| `page` | entier | `1` | ≥ 1 |
| `perPage` | entier | `20` | ≤ 50 |

Aucun filtre, aucun tri paramétrable dans cette première version : l'écran du
document n'en montre pas, et chaque paramètre ouvert est une surface à défendre.

### Réponse

```ts
interface LibraryDownloadResponse {
  /** Entrée de bibliothèque — même identifiant que `GET /library`. */
  libraryId: string;
  workTitle: string;
  workSlug: string;
  authorName: string;
  coverPath: string | null;
  formatType: FormatType;
  /** Taille du fichier actif, en octets. `null` si elle n'a pas été renseignée. */
  fileSize: number | null;
  /** Dernier téléchargement, ou `null` pour « Jamais téléchargé ». */
  lastDownloadedAt: string | null;
  downloadCount: number;
  downloadLimit: number | null;
  /** Le lecteur peut-il obtenir le fichier maintenant ? */
  isDownloadable: boolean;
}

// { data: LibraryDownloadResponse[], meta: { page, perPage, total, totalPages } }
```

Ce que la réponse **ne porte pas**, et ne doit pas porter :

- `storagePath`, `storedName` — un emplacement de fichier privé n'a rien à faire
  dans un navigateur (règle n° 19, audit §71) ;
- `ipAddress`, `userAgent`, `downloadTokenHash` de la table `downloads` — ce sont
  des traces d'audit, pas des informations de lecture ;
- l'historique détaillé (une ligne par téléchargement). L'écran montre **le
  dernier**, pas la liste : rendre les vingt derniers par ouvrage multiplierait
  la charge pour une colonne.

### Tri

`lastDownloadedAt` décroissant, les « jamais téléchargé » **en dernier** — un
ouvrage jamais ouvert ne doit pas occuper la tête de liste au motif que sa date
est nulle. En SQL : `ORDER BY last_downloaded_at DESC NULLS LAST`.

### Périmètre

Strictement le lecteur courant : `where: { userId: user.id }` sur
`reader_library`, comme `LibraryService.listForUser()`. Aucun paramètre
d'utilisateur n'est accepté — ni dans l'URL, ni dans le corps.

---

## 3. Lecture en base

Une seule requête, sur `reader_library` plutôt que sur `downloads` : l'écran
liste **les ouvrages possédés**, dont certains n'ont jamais été téléchargés, et
partir de `downloads` les ferait disparaître.

```
reader_library (userId = courant)
  ├─ work           → title, slug, coverPath
  ├─ orderItem      → authorName
  ├─ workFormat     → formatType
  ├─ work_files (workFormatId, fileType = 'full', isActive) → fileSize
  └─ downloads (libraryId) → max(downloadedAt)
```

Les trois premières sources sont celles que `LibraryService.listForUser()`
emploie déjà, à l'identique : le titre vient de `work.title`, le nom d'auteur de
`orderItem.authorName` — figé à l'achat, donc exact pour une commande ancienne
même si le nom de plume a changé depuis.

Deux lectures s'ajoutent, et **aucune ne doit être faite par ouvrage** : une
requête par ligne sur une page de cinquante serait inacceptable.

- `work_files` : même requête groupée que `listForUser()`
  (`workFormatId: { in: [...] }`), à laquelle il suffit d'ajouter `fileSize` au
  `select`. Cette table est sous `FORCE ROW LEVEL SECURITY` : la lecture passe
  obligatoirement par `prisma.withRlsContext(ctx, …)`, comme l'existante.
- `max(downloadedAt)` : un `groupBy` unique sur `downloads`, filtré par
  `libraryId: { in: [...] }` et servi par `idx_downloads_library`.

`isDownloadable` reprend exactement le calcul de `listForUser()` — présence d'un
fichier `full` actif. C'est une valeur dérivée, jamais une colonne ; la calculer
autrement créerait deux vérités.

---

## 4. Ce que la route ne change pas

- **Aucun droit d'accès n'est accordé ni élargi.** Elle lit ; le téléchargement
  reste `GET /library/:id/download`, seul endroit où un fichier sort, après
  contrôle de propriété, de statut et de quota.
- **Aucune règle métier, aucun contrat existant n'est modifié.**
  `GET /library` garde sa forme : y ajouter `fileSize` et `lastDownloadedAt`
  alourdirait une réponse servie à chaque ouverture de la bibliothèque, pour
  deux colonnes d'un seul écran.
- **RLS inchangée.** `reader_library` n'est pas sous `FORCE ROW LEVEL SECURITY`,
  et le filtrage par `userId` reste la garantie — la même que celle de la route
  existante.

---

## 5. Tests exigés avant livraison

`api/test/library.e2e-spec.ts`, dans l'esprit des cas déjà présents :

1. un lecteur ne voit que **ses** entrées ;
2. un ouvrage jamais téléchargé apparaît avec `lastDownloadedAt: null` et se
   classe après ceux qui l'ont été ;
3. après un appel à `GET /library/:id/download`, la date du jour apparaît ;
4. un accès `revoked` ou `expired` reste listé mais avec `isDownloadable: false`
   — le lecteur doit comprendre pourquoi le bouton a disparu ;
5. sans session : 401 ;
6. `perPage=999` : refusé (borne à 50).

---

## 6. Écran, une fois la route livrée

Route `/mes-telechargements`, dans l'espace lecteur, entre « Ma bibliothèque »
et « Mes commandes » — la place que lui donne la barre latérale du document.
Colonnes du document, à l'identique, la taille formatée en Mo. L'entrée de
navigation et la page sont ajoutées **dans le même changement** que la route :
pas avant.
