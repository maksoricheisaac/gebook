import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Link2 } from "lucide-react";

import { ShareButton, WhatsAppShareLink } from "@/src/components/catalog/share-button";
import { Breadcrumb, Container } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";
import { EmptyState } from "@gebook/shared/ui/states";
import { RichText } from "@gebook/shared/ui/rich-text";
import { ApiError } from "@/src/lib/server/api";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";
import {
  authorInitials,
  fetchAuthor,
  fetchWorks,
  type AuthorDetail,
  type WorkSummary,
} from "@/src/lib/server/catalog";
import { formatPrice, formatTypeLabel } from "@gebook/shared/utils/format";

/** Voir la note dans `app/(site)/page.tsx` : la CI construit sans API active. */
export const dynamic = "force-dynamic";

async function loadAuthor(slug: string): Promise<AuthorDetail> {
  try {
    return await fetchAuthor(slug);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) {
      notFound();
    }
    throw error;
  }
}

export async function generateMetadata(
  props: PageProps<"/authors/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;

  try {
    const author = await fetchAuthor(slug);
    const description =
      author.shortBiography ?? `Les livres de ${author.penName} publiés sur GeBook.`;

    return {
      title: author.penName,
      description,
      alternates: { canonical: `/authors/${author.slug}` },
      openGraph: { type: "profile", title: author.penName, description },
    };
  } catch {
    return {};
  }
}

/**
 * Profil d'un auteur.
 *
 * Portrait et présentation en tête, trois chiffres, puis les livres
 * disponibles, puis la biographie longue face à la bibliographie — la
 * disposition du document validé.
 *
 * La page alterne blanc et gris bleuté d'une bande à l'autre, comme la fiche
 * livre : l'identité sur blanc, les ouvrages sur le fond alterné, le texte
 * long de nouveau sur blanc. Sans ce rythme, un profil long se lit comme un
 * seul bloc où rien ne commence ni ne finit — et c'est ce qui remplace les
 * filets horizontaux de la version précédente.
 *
 * Les trois chiffres sont **calculés à partir des livres réellement visibles**,
 * pas stockés : le nombre de livres vient du décompte de l'API, les genres et
 * l'éditeur sont déduits de la bibliographie. Aucun n'est une valeur
 * d'exemple.
 */
export default async function AuthorPage(props: PageProps<"/authors/[slug]">) {
  const { slug } = await props.params;
  const author = await loadAuthor(slug);
  const works = await fetchWorks({ author: slug, perPage: 48 });

  const location = [author.city, author.country].filter(Boolean).join(", ");
  const socialEntries = Object.entries(author.socialLinks ?? {}).filter(([, href]) =>
    href?.trim(),
  );

  const genres = new Set(
    works.data.map((work) => work.category?.slug).filter(Boolean) as string[],
  );
  const publishers = new Map(
    works.data.map((work) => [work.tenant.slug, work.tenant.name]),
  );
  const solePublisher = publishers.size === 1 ? [...publishers.values()][0] : null;

  return (
    <>
      <Container size="wide">
        <div className="pt-8">
          <Breadcrumb
            items={[{ href: "/authors", label: "Auteurs" }, { label: author.penName }]}
          />
        </div>

        <section className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 pb-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-12">
          <AuthorPortrait author={author} />

          <div className="min-w-0">
            {location && <p className="type-field text-muted-foreground">{location}</p>}

            <h1 className="type-page text-secondary mt-1">{author.penName}</h1>

            {author.shortBiography && (
              <p className="type-lead text-muted-foreground mt-4 max-w-2xl text-pretty">
                {author.shortBiography}
              </p>
            )}

            <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-5">
              <Figure
                value={author.workCount}
                label={author.workCount > 1 ? "livres" : "livre"}
              />
              {genres.size > 0 && (
                <Figure
                  value={genres.size}
                  label={genres.size > 1 ? "genres" : "genre"}
                />
              )}
              {solePublisher ? (
                <Figure value={solePublisher} label="éditeur" />
              ) : (
                publishers.size > 1 && <Figure value={publishers.size} label="éditeurs" />
              )}
            </dl>

            <div className="mt-8 flex flex-wrap items-center gap-2">
              <ShareButton title={author.penName} path={`/authors/${author.slug}`} />
              <WhatsAppShareLink
                title={author.penName}
                path={`/authors/${author.slug}`}
              />
              {socialEntries.map(([network, href]) => (
                <a
                  key={network}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="border-border text-secondary hover:border-primary/40 hover:text-primary rounded-field inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-sm transition-colors"
                >
                  <Link2 aria-hidden className="size-3.5" />
                  {network[0].toUpperCase() + network.slice(1)}
                </a>
              ))}
            </div>
          </div>
        </section>
      </Container>

      <section className="bg-surface-alt mt-section-sm md:mt-section">
        <Container size="wide" className="py-section-sm md:py-section">
          <h2 className="type-section text-secondary">Livres disponibles</h2>

          {works.data.length === 0 ? (
            <div className="mt-8">
              <EmptyState
                title="Aucun livre publié pour le moment"
                description="Les publications de cet auteur apparaîtront ici dès leur mise en ligne."
              >
                <Button asChild variant="outline">
                  <Link href="/books">Voir le catalogue</Link>
                </Button>
              </EmptyState>
            </div>
          ) : (
            <Reveal
              as="ul"
              stagger={0.05}
              className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2 lg:grid-cols-3"
            >
              {works.data.map((work) => (
                <li key={work.id}>
                  <WorkPanel work={work} />
                </li>
              ))}
            </Reveal>
          )}
        </Container>
      </section>

      {(author.biography || works.data.length > 0) && (
        <Container
          size="wide"
          className="py-section-sm md:py-section grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-16"
        >
          {author.biography && (
            <section>
              <h2 className="type-panel text-secondary">Biographie</h2>
              <RichText html={author.biography} className="text-foreground/85 mt-5" />
            </section>
          )}

          {works.data.length > 0 && (
            <section className="card-surface h-fit p-5 sm:p-6">
              <h2 className="type-panel text-secondary">Bibliographie</h2>

              {/*
               * Année à gauche, titre à droite, du plus récent au plus ancien.
               * Les œuvres sans année de parution ferment la liste plutôt que
               * de porter une date inventée.
               */}
              <ol className="mt-4">
                {[...works.data]
                  .sort(
                    (a, b) =>
                      (b.publicationYear ?? 0) - (a.publicationYear ?? 0) ||
                      a.title.localeCompare(b.title, "fr"),
                  )
                  .map((work) => (
                    <li
                      key={work.id}
                      /* `last:border-b-0` : dans un panneau, le dernier filet
                         doublait le bord de la carte. */
                      /* « items-center » et non « items-baseline » : le titre
                         doit pouvoir occuper les 44 px de la ligne au doigt, ce
                         qu'un alignement sur la ligne de base interdit. */
                      className="border-border flex items-center justify-between gap-6 border-b py-3 last:border-b-0"
                    >
                      <span className="type-secondary text-muted-foreground tnum shrink-0">
                        {work.publicationYear ?? "—"}
                      </span>
                      <Link
                        href={`/books/${work.slug}`}
                        className="type-secondary text-secondary hover:text-primary min-h-control sm:min-h-0 inline-flex min-w-0 items-center justify-end text-right font-medium transition-colors duration-[var(--duration-fast)]"
                      >
                        {work.title}
                      </Link>
                    </li>
                  ))}
              </ol>
            </section>
          )}
        </Container>
      )}
    </>
  );
}

/** Un chiffre et ce qu'il compte. */
function Figure({ value, label }: { value: string | number; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd>
        <span className="font-heading text-secondary tnum block text-2xl">{value}</span>
        <span className="type-secondary text-muted-foreground">{label}</span>
      </dd>
    </div>
  );
}

/**
 * Un livre de l'auteur, tel que le document validé le présente ici : genre et
 * formats sur une ligne, prix, et un bouton « Consulter ». Pas la vignette du
 * catalogue — sur un profil, la couverture a déjà été vue trois fois et c'est
 * le titre qui porte l'information.
 */
function WorkPanel({ work }: { work: WorkSummary }) {
  const available = work.formats.filter((format) => format.isAvailable);
  const descriptors = [
    work.category?.name,
    ...available.map((format, index) => {
      const label = formatTypeLabel(format.formatType);
      return index === 0 && !work.category ? label : label.toLocaleLowerCase("fr-FR");
    }),
  ].filter(Boolean);

  return (
    <article className="card-surface card-lift flex h-full flex-col p-6">
      <h3 className="type-panel text-secondary text-balance">{work.title}</h3>

      {descriptors.length > 0 && (
        <p className="type-secondary text-muted-foreground mt-2">
          {descriptors.join(", ")}
        </p>
      )}

      <p className="text-secondary tnum mt-4 font-semibold">
        {work.priceFrom ? (
          <>
            {available.length > 1 && (
              <span className="text-muted-foreground font-normal">dès </span>
            )}
            {formatPrice(work.priceFrom)}
          </>
        ) : (
          <span className="type-secondary text-muted-foreground font-normal">
            Bientôt disponible
          </span>
        )}
      </p>

      <Button asChild variant="outline" className="mt-6 w-full">
        <Link href={`/books/${work.slug}`}>Consulter</Link>
      </Button>
    </article>
  );
}

function AuthorPortrait({ author }: { author: AuthorDetail }) {
  if (author.photoPath) {
    return (
      <Image
        src={resolveAssetUrl(author.photoPath)!}
        alt=""
        width={320}
        height={320}
        priority
        className="ring-border size-40 shrink-0 rounded-full object-cover ring-1 sm:size-48"
      />
    );
  }

  return (
    <span
      aria-hidden
      className="bg-paper-200 text-ink-600 font-heading grid size-40 shrink-0 place-items-center rounded-full text-4xl sm:size-48"
    >
      {authorInitials(author.penName)}
    </span>
  );
}
