import Image from "next/image";
import Link from "next/link";

import { Button } from "@gebook/shared/ui/button";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";
import { authorInitials, type AuthorSummary } from "@/src/lib/server/catalog";
import { cn } from "@gebook/shared/utils/utils";

/*
 * Fiche d'auteur.
 *
 * Carte blanche surmontée d'un bandeau en dégradé de marque, avec le portrait
 * rond à cheval sur la limite des deux. Le portrait à cheval n'est pas un
 * ornement : c'est ce qui fait tenir la carte comme un objet unique au lieu de
 * deux rectangles empilés.
 *
 * **Ce que cette carte n'affiche pas, et pourquoi.** Pas de bouton « Suivre » :
 * aucune relation d'abonnement n'existe dans le modèle de données, et un bouton
 * qui ne fait rien est pire qu'un bouton absent. Pas de note ni d'étoiles :
 * aucune route n'expose d'avis, et en inventer serait un faux témoignage.
 *
 * Les seules données montrées — nom, ville, nombre d'ouvrages — viennent toutes
 * de `AuthorSummary`, et chacune disparaît si elle est absente.
 */
export function AuthorCard({
  author,
  variant = "full",
  className,
}: {
  author: AuthorSummary;
  /** `compact` retire la biographie, pour les rangées de découverte. */
  variant?: "full" | "compact";
  className?: string;
}) {
  const location = [author.city, author.country].filter(Boolean).join(", ");

  return (
    <article
      className={cn(
        "card-surface card-lift group relative flex flex-col overflow-hidden",
        className,
      )}
    >
      {/* Bandeau : hauteur fixe, parce que le portrait est positionné par
          rapport à lui et qu'un bandeau fluide ferait danser les portraits
          d'une carte à l'autre dans une même rangée. */}
      <div aria-hidden className="surface-brand-sm h-20 shrink-0" />

      {/* `relative` : le bandeau est lui-même positionné (`.surface-brand`),
          donc sans cela il passerait devant le portrait au lieu de glisser
          dessous. */}
      <div className="relative -mt-10 flex flex-1 flex-col items-center px-5 pb-5 text-center">
        <AuthorAvatar author={author} />

        <h3 className="type-card text-secondary mt-3">
          <Link
            href={`/auteurs/${author.slug}`}
            className="hover:text-primary transition-colors duration-[var(--duration-fast)] after:absolute after:inset-0 after:content-['']"
          >
            {author.penName}
          </Link>
        </h3>

        {location && <p className="type-secondary mt-1">{location}</p>}

        <p className="type-secondary mt-1">
          {author.workCount} {author.workCount > 1 ? "livres" : "livre"}
        </p>

        {variant === "full" && author.shortBiography && (
          <p className="type-secondary mt-3 line-clamp-3 text-pretty">
            {author.shortBiography}
          </p>
        )}

        {/*
         * Le bouton est décoratif au sens strict : le lien du titre couvre déjà
         * toute la carte. Il est donc `aria-hidden` et hors du parcours clavier,
         * sans quoi un lecteur d'écran entendrait deux fois la même destination.
         */}
        <div aria-hidden className="mt-auto pt-4">
          <Button variant="soft" size="sm" tabIndex={-1} asChild>
            <span>Voir le profil</span>
          </Button>
        </div>
      </div>
    </article>
  );
}

/**
 * Portrait de l'auteur, ou ses initiales.
 *
 * Interne au fichier : la page d'un auteur compose son propre portrait, à une
 * tout autre taille. Un composant paramétrable pour deux usages qui ne se
 * ressemblent pas coûterait plus qu'il ne rapporte.
 */
function AuthorAvatar({ author }: { author: AuthorSummary }) {
  /* L'anneau blanc détache le portrait du bandeau sombre : sans lui, une photo
     à fond foncé se fond dans le dégradé et le rond disparaît. */
  const ring = "rounded-pill ring-card size-20 shrink-0 ring-4";

  if (author.photoPath) {
    return (
      <Image
        src={resolveAssetUrl(author.photoPath)!}
        alt=""
        width={160}
        height={160}
        className={cn(ring, "object-cover")}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        ring,
        "bg-soft text-ink-700 font-heading grid place-items-center text-xl font-extrabold",
      )}
    >
      {authorInitials(author.penName)}
    </span>
  );
}
