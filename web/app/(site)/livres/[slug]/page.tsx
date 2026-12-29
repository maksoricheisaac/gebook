import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BookOpen } from "lucide-react";

import { BookCover } from "@/src/components/catalog/book-cover";
import { BookGrid } from "@/src/components/catalog/book-grid";
import { FormatSelector } from "@/src/components/catalog/format-selector";
import { Breadcrumb, Container, SectionHeader } from "@/src/components/layout/page-shell";
import { BookPreview } from "@/src/components/preview/book-preview";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { RichText } from "@gebook/shared/ui/rich-text";
import { ApiError } from "@/src/lib/server/api";
import { getCurrentUser } from "@/src/lib/server/auth";
import {
  fetchWork,
  fetchWorks,
  type WorkDetail,
  type WorkSummary,
} from "@/src/lib/server/catalog";
import { formatDate, languageLabel } from "@gebook/shared/utils/format";

/** Voir la note dans `app/(site)/page.tsx` : la CI construit sans API active. */
export const dynamic = "force-dynamic";

async function loadWork(slug: string): Promise<WorkDetail> {
  try {
    return await fetchWork(slug);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) {
      notFound();
    }
    throw error;
  }
}

export async function generateMetadata(
  props: PageProps<"/livres/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;

  try {
    const work = await fetchWork(slug);
    const description =
      work.shortDescription ??
      `${work.title}, de ${work.author.penName}. Disponible sur GeBook.`;

    return {
      title: work.title,
      description,
      alternates: { canonical: `/livres/${work.slug}` },
      openGraph: {
        type: "article",
        title: `${work.title} — ${work.author.penName}`,
        description,
      },
    };
  } catch {
    return {};
  }
}

/**
 * Fiche d'un livre.
 *
 * Disposition du document validé : couverture à gauche, identité et bloc
 * d'achat à droite ; puis « Présentation » face à « Informations » ; puis les
 * autres livres de l'auteur, puis ceux du même genre.
 *
 * Le bloc d'achat est **collant** sur grand écran. Sur une fiche longue, le
 * prix et le bouton disparaissaient dès qu'on commençait à lire le résumé, et
 * il fallait remonter pour commander.
 *
 * Deux lignes du document ne sont pas reprises, faute de donnée :
 *
 *   - « Taille du fichier » : `WorkFormatResponse` n'expose aucune taille, et
 *     c'est volontaire — tout ce qui touche au stockage reste hors de l'API
 *     publique. L'écrire reviendrait à inventer un poids de fichier.
 *   - « Total, taxes comprises » devient « Total » : le modèle ne connaît
 *     aucune taxe, donc rien ne permet d'affirmer qu'un prix en comprend. Le
 *     montant affiché est bien celui qui sera dû, ce que « Total » dit déjà.
 */
export default async function WorkPage(props: PageProps<"/livres/[slug]">) {
  const { slug } = await props.params;
  const searchParams = await props.searchParams;
  const format = searchParams.format;
  const defaultFormatId = Array.isArray(format) ? format[0] : format;

  const [work, currentUser] = await Promise.all([loadWork(slug), getCurrentUser()]);
  const [sameAuthor, sameCategory] = await Promise.all([
    loadSameAuthorWorks(work),
    loadSameCategoryWorks(work),
  ]);

  const hasPreviewableFormat = work.formats.some((wf) => wf.formatType === "pdf");
  const isAvailable = work.formats.some((wf) => wf.isAvailable);
  const publication = work.publicationDate
    ? formatDate(work.publicationDate)
    : work.publicationYear
      ? String(work.publicationYear)
      : null;

  return (
    <>
      {/*
       * `JSON-LD` : sans lui, une fiche produit reste un texte quelconque pour un
       * moteur de recherche. Les données viennent uniquement de l'API — aucun
       * avis ni aucune note ne sont inventés, contrairement à ce que font la
       * plupart des balisages de ce type.
       */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildJsonLd(work)) }}
      />

      <Container size="wide" className="pb-20">
        <div className="pt-8">
          <Breadcrumb
            items={[
              { href: "/livres", label: "Livres" },
              ...(work.category
                ? [
                    {
                      href: `/livres?category=${work.category.slug}`,
                      label: work.category.name,
                    },
                  ]
                : []),
              { label: work.title },
            ]}
          />
        </div>

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-16">
          {/* -------------------------------------------------------- Couverture */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="mx-auto w-56 sm:w-72 lg:mx-0 lg:w-full">
              <BookCover
                title={work.title}
                authorName={work.author.penName}
                coverPath={work.coverPath}
                priority
                sizes="(max-width: 640px) 224px, (max-width: 1024px) 288px, 384px"
              />
            </div>

            {hasPreviewableFormat && (
              <div className="mx-auto mt-6 w-56 sm:w-72 lg:mx-0 lg:w-full">
                <BookPreview
                  slug={work.slug}
                  trigger={
                    <Button type="button" variant="outline" className="w-full">
                      <BookOpen aria-hidden />
                      Lire un extrait
                    </Button>
                  }
                />
              </div>
            )}
          </div>

          {/* ------------------------------------------------- Identité et achat */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {work.category && (
                <Badge asChild variant="neutral">
                  <Link href={`/livres?category=${work.category.slug}`}>
                    {work.category.name}
                  </Link>
                </Badge>
              )}
              {/* L'étiquette dit l'état réel des formats, pas une promesse :
                  une œuvre publiée dont aucun format n'est ouvert à la vente
                  n'est pas « disponible ». */}
              <Badge variant={isAvailable ? "success" : "neutral"}>
                {isAvailable ? "Disponible" : "Bientôt disponible"}
              </Badge>
            </div>

            <h1 className="type-h1 text-secondary mt-4 text-balance">{work.title}</h1>

            {work.subtitle && (
              <p className="type-introduction text-muted-foreground mt-2">
                {work.subtitle}
              </p>
            )}

            <p className="mt-3">
              <Link
                href={`/auteurs/${work.author.slug}`}
                className="text-secondary text-lg underline-offset-4 hover:underline"
              >
                {work.author.penName}
              </Link>
            </p>

            {work.shortDescription && (
              <p className="text-foreground/85 mt-6 leading-relaxed text-pretty">
                {work.shortDescription}
              </p>
            )}

            <div className="mt-8">
              <FormatSelector
                formats={work.formats}
                workSlug={work.slug}
                workTitle={work.title}
                authorName={work.author.penName}
                coverPath={work.coverPath}
                tenantSlug={work.tenant.slug}
                tenantName={work.tenant.name}
                isAuthenticated={currentUser !== null}
                defaultFormatId={defaultFormatId}
                pageCount={work.pageCount}
              />
            </div>
          </div>
        </div>

        {/* ------------------------------------- Présentation et informations */}
        <div className="border-border mt-20 grid grid-cols-[minmax(0,1fr)] gap-12 border-t pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-16">
          <section>
            <h2 className="type-titre-2 text-secondary">Présentation</h2>

            {work.description ? (
              <RichText html={work.description} className="text-foreground/85 mt-5" />
            ) : (
              <p className="text-muted-foreground mt-5">
                {work.shortDescription ??
                  "La présentation de ce livre n’a pas encore été rédigée."}
              </p>
            )}

            {work.tableOfContents && (
              <>
                <h3 className="type-titre-3 text-secondary mt-10">Sommaire</h3>
                <div className="prose-editorial text-muted-foreground mt-4 whitespace-pre-line">
                  {work.tableOfContents}
                </div>
              </>
            )}
          </section>

          <section>
            <h2 className="type-titre-2 text-secondary">Informations</h2>

            <dl className="mt-5">
              <Information label="Éditeur">
                <Link
                  href={`/editeurs/${work.tenant.slug}`}
                  className="underline-offset-4 hover:underline"
                >
                  {work.tenant.name}
                </Link>
              </Information>
              {publication && <Information label="Parution">{publication}</Information>}
              <Information label="Langue">{languageLabel(work.language)}</Information>
              {work.pageCount && (
                <Information label="Pages">{work.pageCount}</Information>
              )}
              {work.edition && <Information label="Édition">{work.edition}</Information>}
              {work.isbn && <Information label="ISBN">{work.isbn}</Information>}
            </dl>
          </section>
        </div>

        {sameAuthor.length > 0 && (
          <section className="mt-20">
            <SectionHeader
              title={`Autres livres de ${work.author.penName}`}
              href={`/auteurs/${work.author.slug}`}
              linkLabel="Voir le profil"
            />
            <BookGrid works={sameAuthor} className="lg:grid-cols-4 xl:grid-cols-6" />
          </section>
        )}

        {sameCategory.length > 0 && (
          <section className="mt-16">
            <SectionHeader
              title="Dans le même courant"
              href={work.category ? `/livres?category=${work.category.slug}` : "/livres"}
              linkLabel="Voir plus"
            />
            <BookGrid works={sameCategory} className="lg:grid-cols-4 xl:grid-cols-6" />
          </section>
        )}
      </Container>
    </>
  );
}

/** Une ligne du tableau d'informations : libellé à gauche, valeur à droite. */
function Information({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-border flex items-baseline justify-between gap-6 border-b py-3 first:border-t">
      <dt className="type-petit text-muted-foreground shrink-0">{label}</dt>
      <dd className="type-petit text-secondary min-w-0 text-right font-medium">
        {children}
      </dd>
    </div>
  );
}

/** Les autres livres du même auteur, celui-ci exclu. */
async function loadSameAuthorWorks(work: WorkDetail): Promise<WorkSummary[]> {
  const { data } = await fetchWorks({ author: work.author.slug, perPage: 7 });
  return data.filter((candidate) => candidate.slug !== work.slug).slice(0, 6);
}

/**
 * Les livres du même genre — sans ceux du même auteur, déjà montrés juste
 * au-dessus : les voir deux fois de suite donne l'impression d'un catalogue
 * plus pauvre qu'il n'est.
 */
async function loadSameCategoryWorks(work: WorkDetail): Promise<WorkSummary[]> {
  if (!work.category) return [];

  const { data } = await fetchWorks({ category: work.category.slug, perPage: 12 });

  return data
    .filter(
      (candidate) =>
        candidate.slug !== work.slug && candidate.author.slug !== work.author.slug,
    )
    .slice(0, 6);
}

/** Balisage `schema.org/Book`, strictement limité aux données réelles. */
function buildJsonLd(work: WorkDetail) {
  const availableFormats = work.formats.filter((format) => format.isAvailable);

  return {
    "@context": "https://schema.org",
    "@type": "Book",
    name: work.title,
    ...(work.subtitle ? { alternateName: work.subtitle } : {}),
    ...(work.shortDescription ? { description: work.shortDescription } : {}),
    ...(work.isbn ? { isbn: work.isbn } : {}),
    inLanguage: work.language,
    ...(work.pageCount ? { numberOfPages: work.pageCount } : {}),
    author: { "@type": "Person", name: work.author.penName },
    publisher: { "@type": "Organization", name: work.tenant.name },
    ...(availableFormats.length > 0
      ? {
          offers: availableFormats.map((format) => ({
            "@type": "Offer",
            price: format.price,
            priceCurrency: format.currency,
            availability: "https://schema.org/InStock",
          })),
        }
      : {}),
  };
}
