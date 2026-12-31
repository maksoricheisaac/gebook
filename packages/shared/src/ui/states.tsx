import { AlertTriangle, BookOpen, Lock, type LucideIcon } from "lucide-react";

import { cn } from "../utils/utils";
import { Skeleton } from "./skeleton";

/*
 * Les états qu'une page peut afficher à la place de son contenu : vide, erreur,
 * refus, chargement.
 *
 * Rassemblés dans un seul fichier parce qu'ils partagent la même mise en page :
 * une carte, une icône, un titre, une explication, et — le point qui manquait
 * partout — une action pour s'en sortir.
 *
 * Le filet discontinu de la version précédente a disparu. Il disait « zone à
 * remplir », ce qui est juste dans un éditeur et faux sur un site : une liste
 * vide n'est pas un emplacement vacant, c'est une réponse. Elle prend donc la
 * même carte blanche que le contenu qu'elle remplace.
 */

function StateFrame({
  icon: Icon,
  tone = "neutral",
  title,
  titleAs: Title = "h3",
  description,
  children,
  className,
}: {
  icon: LucideIcon;
  tone?: "neutral" | "danger";
  title: string;
  titleAs?: "h1" | "h2" | "h3";
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "card-surface flex flex-col items-center gap-3 px-6 py-14 text-center",
        tone === "danger" && "bg-destructive-muted/40",
        className,
      )}
    >
      {/* La pastille donne à l'icône la taille d'une cible visuelle : seule,
          elle flottait au-dessus du titre sans s'y rattacher. */}
      <span
        className={cn(
          "rounded-pill mb-1 grid size-12 place-items-center",
          tone === "danger" ? "bg-destructive-muted" : "bg-soft",
        )}
      >
        <Icon
          aria-hidden
          className={cn(
            "size-6",
            tone === "danger" ? "text-destructive" : "text-ink-700",
          )}
        />
      </span>
      {/* Le niveau suit la place de l'état dans la page : `h3` dans une section,
          `h1` quand l'état remplace le contenu entier et qu'il devient donc le
          seul titre — une page sans `h1` laisse un lecteur d'écran sans repère. */}
      <Title className="type-panel text-secondary">{title}</Title>
      {description && (
        <p className="type-secondary max-w-sm text-pretty">{description}</p>
      )}
      {children && (
        <div className="mt-2 flex flex-wrap justify-center gap-3">{children}</div>
      )}
    </div>
  );
}

/** Rien à afficher, mais tout fonctionne. Doit toujours proposer une suite. */
export function EmptyState({
  title,
  titleAs,
  description,
  icon = BookOpen,
  children,
  className,
}: {
  title: string;
  titleAs?: "h1" | "h2" | "h3";
  description?: string;
  icon?: LucideIcon;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <StateFrame
      icon={icon}
      title={title}
      titleAs={titleAs}
      description={description}
      className={className}
    >
      {children}
    </StateFrame>
  );
}

/** Quelque chose a échoué. Doit toujours proposer une reprise. */
export function ErrorState({
  title = "Le contenu n’a pas pu être chargé",
  description,
  children,
  className,
}: {
  title?: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <StateFrame
      icon={AlertTriangle}
      tone="danger"
      title={title}
      description={description}
      className={className}
    >
      {children}
    </StateFrame>
  );
}

/**
 * Accès refusé.
 *
 * Distinct de l'erreur, et c'est tout le propos : rien n'a échoué, la demande
 * est simplement hors du périmètre de cet utilisateur. Le ton reste neutre —
 * un refus affiché en rouge se lit comme une panne, et l'utilisateur réessaie.
 *
 * Ce composant n'explique jamais POURQUOI l'accès est refusé au-delà de ce que
 * l'appelant lui passe : sur un contenu privé, dire « cette œuvre existe mais
 * ne vous est pas accessible » en révèle déjà l'existence.
 */
export function DeniedState({
  title = "Cette page ne vous est pas accessible",
  description,
  children,
  className,
}: {
  title?: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <StateFrame icon={Lock} title={title} description={description} className={className}>
      {children}
    </StateFrame>
  );
}

export { Skeleton };

/**
 * Gabarit d'attente d'une grille de livres.
 *
 * Sa forme est celle de `BookCard`, cran par cran : carte, couverture au ratio
 * 2:3, titre sur deux lignes, auteur, prix. C'est la condition pour que rien ne
 * saute à l'arrivée des données — un squelette approximatif déplace la mise en
 * page au lieu de la réserver, et coûte alors plus qu'il ne rapporte.
 *
 * Le conteneur porte `aria-busy` et un texte masqué : un lecteur d'écran entend
 * « Chargement des livres » plutôt que rien du tout.
 */
export function BookGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
    >
      <span className="sr-only">Chargement des livres…</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="card-surface flex flex-col gap-3 p-3">
          <Skeleton className="rounded-cover aspect-2/3 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3 w-2/5" />
          <Skeleton className="mt-1 h-5 w-24" />
        </div>
      ))}
    </div>
  );
}

/**
 * Échec de chargement à l'intérieur d'un panneau de tableau.
 *
 * Une erreur doit toujours proposer une reprise : les listes du back-office
 * affichaient auparavant un tableau vide, impossible à distinguer d'une absence
 * réelle de données.
 */
export function RetryRow({
  onRetry,
  label,
}: {
  onRetry: () => void;
  /** Ce qui n'a pas pu être chargé, au pluriel : « commandes », « auteurs »… */
  label: string;
}) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="type-secondary">Les {label} n’ont pas pu être chargées.</p>
      <button
        type="button"
        onClick={onRetry}
        className="text-primary mt-2 cursor-pointer text-sm font-bold hover:underline"
      >
        Réessayer
      </button>
    </div>
  );
}

/** Gabarit d'attente d'un tableau d'administration. */
export function TableSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div aria-busy="true" className="divide-border divide-y">
      <span className="sr-only">Chargement des données…</span>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-4 px-4 py-4">
          {Array.from({ length: columns }, (_, column) => (
            <Skeleton
              key={column}
              className={cn("h-4", column === 0 ? "w-40" : "flex-1")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
