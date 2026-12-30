/**
 * Le jeu de données de développement lui-même : qui, quels espaces, quels
 * auteurs, quels ouvrages. Aucune écriture ici — seulement la description.
 * `dev-data.ts` s'occupe de la poser en base.
 *
 * Tout ce que cette commande crée porte un identifiant préfixé
 * `de700000-0000-7000-8000-` (voir `devId()`). C'est ce préfixe, et lui seul,
 * qui permet à `--reset` de supprimer exactement ce qui a été créé ici sans
 * jamais toucher à une ligne saisie par une personne. Les adresses e-mail
 * sont toutes en `.test`, domaine de premier niveau réservé par la RFC 2606 :
 * aucune ne peut exister pour de vrai, aucune ne peut recevoir un message par
 * accident.
 *
 * Les ouvrages, les auteurs et les maisons d'édition sont inventés. Ils ne
 * reprennent ni le nom d'une personne réelle, ni celui d'une maison
 * existante : un catalogue de développement n'a aucune raison de prêter un
 * livre imaginaire à quelqu'un qui existe.
 */
import {
  AuthorStatus,
  DeliveryType,
  FormatType,
  TenantType,
  WorkStatus,
  WorkVisibility,
} from '@prisma-client/enums';

/** Marque d'appartenance : voir l'en-tête de ce fichier. */
export const DEV_ID_PREFIX = 'de700000-0000-7000-8000-';

export function devId(suffix: string): string {
  return `${DEV_ID_PREFIX}${suffix.padStart(12, '0')}`;
}

/**
 * Mot de passe commun à tous les comptes du jeu de données. Ce n'est pas un
 * secret : il est imprimé par la commande, il ne vaut que sur une base de
 * développement local, et la commande refuse de s'exécuter en production.
 * `DEV_DATA_PASSWORD` permet de le remplacer sans toucher au code.
 */
export const DEFAULT_DEV_PASSWORD = 'GeBookDev!2026';

export interface DevUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /**
   * Rôle global, au sens de la table `roles` du seed.
   *
   * `admin` est le rôle d'administrateur **de la plateforme** : il ouvre les
   * écrans gardés par `@Roles('admin')` — commissions, prestataires,
   * retraits, catégories, journal complet. Un seul compte le porte ici, et il
   * ne possède aucun espace : un administrateur plateforme n'est pas un
   * éditeur, et lui donner les deux casquettes masquerait les 403 que l'on
   * cherche justement à vérifier.
   */
  role: 'reader' | 'admin';
}

export interface DevTenant {
  id: string;
  slug: string;
  name: string;
  type: TenantType;
  description: string;
  /** Membre `owner` de l'espace, qui en est aussi le créateur. */
  ownerEmail: string;
}

export interface DevAuthor {
  id: string;
  slug: string;
  tenantSlug: string;
  /** `null` pour un auteur sans compte — cas que le schéma prévoit explicitement. */
  userEmail: string | null;
  penName: string;
  shortBiography: string;
  biography: string;
  country: string;
  city: string;
  status: AuthorStatus;
}

export interface DevFormat {
  id: string;
  formatType: FormatType;
  label: string;
  /** En XAF, devise par défaut de la plateforme (`default_currency`). */
  price: string;
  deliveryType: DeliveryType;
  stockQuantity: number | null;
  unlimitedStock: boolean;
  /** Nombre de pages du PDF fabriqué pour ce format, `null` pour le papier. */
  pdfPages: number | null;
}

export interface DevWork {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  authorSlug: string;
  categorySlug: string;
  shortDescription: string;
  description: string;
  pageCount: number;
  publicationYear: number;
  status: WorkStatus;
  visibility: WorkVisibility;
  /** `null` si l'ouvrage n'est pas mis en avant. */
  featuredRank: number | null;
  formats: DevFormat[];
}

export const DEV_USERS: readonly DevUser[] = [
  {
    id: devId('a0'),
    firstName: 'Équipe',
    lastName: 'GeBook',
    email: 'admin@gebook.test',
    phone: '+242 06 555 00 12',
    role: 'admin',
  },
  {
    id: devId('a1'),
    firstName: 'Naomi',
    lastName: 'Itoua',
    email: 'lectrice@gebook.test',
    phone: '+242 06 555 01 23',
    role: 'reader',
  },
  {
    id: devId('a2'),
    firstName: 'Clarisse',
    lastName: 'Mabiala',
    email: 'editrice@gebook.test',
    phone: '+242 06 555 02 34',
    role: 'reader',
  },
  {
    id: devId('a3'),
    firstName: 'Bernard',
    lastName: 'Ossebi',
    email: 'auteur@gebook.test',
    phone: '+242 06 555 03 45',
    role: 'reader',
  },
];

/**
 * Deux espaces, délibérément de types différents : une maison d'édition qui
 * publie plusieurs auteurs dont certains n'ont pas de compte, et un auteur
 * indépendant seul dans le sien. C'est la distinction que l'espace éditeur
 * et l'espace auteur doivent savoir montrer — un jeu de données qui ne
 * contiendrait qu'un seul type ne permettrait pas de la contrôler.
 */
export const DEV_TENANTS: readonly DevTenant[] = [
  {
    id: devId('b1'),
    slug: 'editions-du-fleuve',
    name: 'Éditions du Fleuve',
    type: TenantType.publishing_house,
    description:
      'Maison d’édition généraliste de développement : littérature, musique et sciences humaines.',
    ownerEmail: 'editrice@gebook.test',
  },
  {
    id: devId('b2'),
    slug: 'bernard-ossebi',
    name: 'Bernard Ossebi',
    type: TenantType.independent_author,
    description:
      'Espace d’un auteur indépendant de développement, qui publie et vend lui-même ses titres.',
    ownerEmail: 'auteur@gebook.test',
  },
];

export const DEV_AUTHORS: readonly DevAuthor[] = [
  {
    id: devId('c1'),
    slug: 'clarisse-mabiala',
    tenantSlug: 'editions-du-fleuve',
    userEmail: 'editrice@gebook.test',
    penName: 'Clarisse Mabiala',
    shortBiography:
      'Autrice et éditrice, elle dirige les Éditions du Fleuve depuis leur création.',
    biography:
      'Clarisse Mabiala écrit depuis vingt ans des récits qui prennent le fleuve pour fil conducteur. ' +
      'Elle a fondé les Éditions du Fleuve pour publier les textes que les grandes maisons laissaient de côté, ' +
      'et partage aujourd’hui son temps entre l’écriture et le travail éditorial.',
    country: 'Congo',
    city: 'Brazzaville',
    status: AuthorStatus.active,
  },
  {
    id: devId('c2'),
    slug: 'joseph-nkouka',
    tenantSlug: 'editions-du-fleuve',
    // Sans compte : un auteur peut être publié sans jamais ouvrir de session.
    userEmail: null,
    penName: 'Joseph Nkouka',
    shortBiography:
      'Musicologue, il consacre ses travaux aux musiques urbaines d’Afrique centrale.',
    biography:
      'Joseph Nkouka a passé trente ans à collecter les enregistrements, les partitions et les témoignages ' +
      'des orchestres qui ont fait la rumba. Son travail documentaire sert aujourd’hui de référence aux ' +
      'chercheurs comme aux musiciens.',
    country: 'Congo',
    city: 'Pointe-Noire',
    status: AuthorStatus.active,
  },
  {
    id: devId('c3'),
    slug: 'aline-bemba',
    tenantSlug: 'editions-du-fleuve',
    userEmail: null,
    penName: 'Aline Bemba',
    shortBiography:
      'Géographe, elle travaille sur la fabrique des villes d’Afrique centrale.',
    biography:
      'Aline Bemba enseigne la géographie urbaine et enquête depuis quinze ans sur la manière dont les ' +
      'habitants transforment leur quartier avant que les plans ne les rattrapent.',
    country: 'Congo',
    city: 'Brazzaville',
    status: AuthorStatus.active,
  },
  {
    id: devId('c4'),
    slug: 'bernard-ossebi',
    tenantSlug: 'bernard-ossebi',
    userEmail: 'auteur@gebook.test',
    penName: 'Bernard Ossebi',
    shortBiography:
      'Instituteur devenu romancier, il publie et vend ses livres lui-même.',
    biography:
      'Bernard Ossebi a enseigné vingt-huit ans avant de publier son premier roman. Il écrit des récits ' +
      'courts, ancrés dans les quartiers où il a vécu, et a choisi de les distribuer sans passer par une maison.',
    country: 'Congo',
    city: 'Brazzaville',
    status: AuthorStatus.active,
  },
];

/** Prix en XAF, saisis en chaînes : `Decimal(12, 2)`, jamais un flottant. */
export const DEV_WORKS: readonly DevWork[] = [
  {
    id: devId('d1'),
    slug: 'les-eaux-du-kouilou',
    title: 'Les Eaux du Kouilou',
    subtitle: 'Roman',
    authorSlug: 'clarisse-mabiala',
    categorySlug: 'litterature',
    shortDescription:
      'Trois générations d’une famille de pêcheurs, racontées depuis la rive.',
    description:
      'Au bord du Kouilou, une famille de pêcheurs voit le fleuve changer en même temps que le pays. ' +
      'Le roman suit trois générations, de la pirogue au moteur hors-bord, et raconte ce que chacune ' +
      'a dû abandonner pour que la suivante reste.',
    pageCount: 284,
    publicationYear: 2024,
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    featuredRank: 1,
    formats: [
      {
        id: devId('d101'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '4500.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 4,
      },
      {
        id: devId('d102'),
        formatType: FormatType.paper,
        label: 'Broché',
        price: '9000.00',
        deliveryType: DeliveryType.physical_delivery,
        stockQuantity: 24,
        unlimitedStock: false,
        pdfPages: null,
      },
    ],
  },
  {
    id: devId('d2'),
    slug: 'rumba-memoire-vive',
    title: 'Rumba, mémoire vive',
    subtitle: 'Enquête sur un siècle d’orchestres',
    authorSlug: 'joseph-nkouka',
    categorySlug: 'musique',
    shortDescription:
      'Un siècle d’orchestres, de studios et de disques, reconstitué pas à pas.',
    description:
      'De la guitare sèche des années trente aux studios de Poto-Poto, cette enquête reconstitue la ' +
      'généalogie des orchestres qui ont porté la rumba. Elle s’appuie sur des archives sonores, des ' +
      'carnets de tournée et une centaine d’entretiens.',
    pageCount: 412,
    publicationYear: 2023,
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    featuredRank: 2,
    formats: [
      {
        id: devId('d201'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '5000.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 5,
      },
      {
        id: devId('d202'),
        formatType: FormatType.paper,
        label: 'Broché',
        price: '12000.00',
        deliveryType: DeliveryType.physical_delivery,
        stockQuantity: 8,
        unlimitedStock: false,
        pdfPages: null,
      },
    ],
  },
  {
    id: devId('d3'),
    slug: 'le-tambour-et-la-ville',
    title: 'Le Tambour et la Ville',
    subtitle: null,
    authorSlug: 'aline-bemba',
    categorySlug: 'culture-congolaise',
    shortDescription:
      'Ce que les fêtes de quartier disent de la ville qui les accueille.',
    description:
      'Les fêtes de quartier ne sont pas un folklore : ce sont des moments où la ville se réorganise, ' +
      'où les rues changent d’usage et où les voisinages se refont. Ce livre les observe comme on observe ' +
      'un plan d’urbanisme.',
    pageCount: 196,
    publicationYear: 2025,
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    featuredRank: 3,
    formats: [
      {
        id: devId('d301'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '3500.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 3,
      },
    ],
  },
  {
    id: devId('d4'),
    slug: 'grammaire-du-quotidien',
    title: 'Grammaire du quotidien',
    subtitle: 'Manuel pour la classe de cinquième',
    authorSlug: 'clarisse-mabiala',
    categorySlug: 'pedagogie',
    shortDescription:
      'Un manuel de grammaire bâti sur des phrases que les élèves entendent vraiment.',
    description:
      'Chaque règle part d’une phrase entendue dans la cour, au marché ou à la radio, avant d’être ' +
      'nommée. Les exercices suivent la même logique : comprendre d’abord, classer ensuite.',
    pageCount: 160,
    publicationYear: 2022,
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    featuredRank: null,
    formats: [
      {
        id: devId('d401'),
        formatType: FormatType.paper,
        label: 'Broché',
        price: '7500.00',
        deliveryType: DeliveryType.physical_delivery,
        stockQuantity: 120,
        unlimitedStock: false,
        pdfPages: null,
      },
    ],
  },
  {
    id: devId('d5'),
    slug: 'chants-de-la-foret',
    title: 'Chants de la forêt',
    subtitle: 'Recueil commenté',
    authorSlug: 'joseph-nkouka',
    categorySlug: 'musique',
    shortDescription:
      'Quarante chants collectés dans le nord, transcrits et commentés.',
    description:
      'Quarante chants recueillis sur dix ans, donnés avec leur transcription, leur traduction et le ' +
      'contexte dans lequel ils se chantent encore.',
    pageCount: 224,
    publicationYear: 2021,
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    featuredRank: null,
    formats: [
      {
        id: devId('d501'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '3000.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 3,
      },
    ],
  },
  {
    id: devId('d6'),
    slug: 'l-echoppe-de-poto-poto',
    title: 'L’Échoppe de Poto-Poto',
    subtitle: 'Nouvelles',
    authorSlug: 'bernard-ossebi',
    categorySlug: 'litterature',
    shortDescription: 'Douze nouvelles, douze clients, une seule boutique.',
    description:
      'Une échoppe de quartier, douze clients, douze nouvelles. Chacune tient en quelques pages et ' +
      'se lit comme une conversation entendue depuis le comptoir.',
    pageCount: 148,
    publicationYear: 2025,
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    featuredRank: 4,
    formats: [
      {
        id: devId('d601'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '2500.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 3,
      },
      {
        id: devId('d602'),
        formatType: FormatType.paper,
        label: 'Broché',
        price: '6500.00',
        deliveryType: DeliveryType.physical_delivery,
        stockQuantity: 2,
        unlimitedStock: false,
        pdfPages: null,
      },
    ],
  },
  {
    id: devId('d7'),
    slug: 'memoires-d-un-instituteur',
    title: 'Mémoires d’un instituteur',
    subtitle: null,
    authorSlug: 'bernard-ossebi',
    categorySlug: 'sciences-humaines',
    shortDescription: 'Vingt-huit ans de classe, racontés sans nostalgie.',
    description:
      'Vingt-huit années passées devant des classes de quarante élèves, racontées par celui qui les a ' +
      'tenues. Le livre décrit un métier, ses contraintes matérielles et ce qu’il faut inventer chaque matin.',
    pageCount: 312,
    publicationYear: 2024,
    status: WorkStatus.published,
    visibility: WorkVisibility.public,
    featuredRank: null,
    formats: [
      {
        id: devId('d701'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '4000.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 4,
      },
    ],
  },
  // Visible depuis la vitrine de son espace et par lien direct, jamais dans le
  // catalogue agrégé : c'est exactement ce que `tenant_only` veut dire, et ça
  // ne se vérifie qu'avec un ouvrage qui l'est pour de bon.
  {
    id: devId('d8'),
    slug: 'brazzaville-cartographie-intime',
    title: 'Brazzaville, cartographie intime',
    subtitle: 'Édition de travail',
    authorSlug: 'aline-bemba',
    categorySlug: 'sciences-humaines',
    shortDescription: 'Une cartographie des usages, quartier par quartier.',
    description:
      'Une cartographie des usages plutôt que des rues : où l’on attend, où l’on vend, où l’on se croise. ' +
      'Édition de travail réservée à l’espace de la maison d’édition.',
    pageCount: 98,
    publicationYear: 2026,
    status: WorkStatus.published,
    visibility: WorkVisibility.tenant_only,
    featuredRank: null,
    formats: [
      {
        id: devId('d801'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '6000.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 2,
      },
    ],
  },
  // Brouillon : ne doit apparaître ni au catalogue, ni par lien direct. Sans
  // lui, rien ne prouve que la condition de visibilité est bien appliquée.
  {
    id: devId('d9'),
    slug: 'le-fleuve-et-ses-rives',
    title: 'Le Fleuve et ses rives',
    subtitle: null,
    authorSlug: 'clarisse-mabiala',
    categorySlug: 'culture-congolaise',
    shortDescription: 'Manuscrit en cours de relecture.',
    description:
      'Manuscrit en cours de relecture éditoriale. Aucune date de publication arrêtée.',
    pageCount: 120,
    publicationYear: 2026,
    status: WorkStatus.draft,
    visibility: WorkVisibility.private,
    featuredRank: null,
    formats: [
      {
        id: devId('d901'),
        formatType: FormatType.pdf,
        label: 'PDF',
        price: '4000.00',
        deliveryType: DeliveryType.digital_download,
        stockQuantity: null,
        unlimitedStock: true,
        pdfPages: 2,
      },
    ],
  },
];
