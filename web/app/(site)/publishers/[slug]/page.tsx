import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Globe, Link2 } from "lucide-react";

import { AuthorCard } from "@/src/components/catalog/author-card";
import { BookGrid } from "@/src/components/catalog/book-grid";
import { ShareButton, WhatsAppShareLink } from "@/src/components/catalog/share-button";
import { Breadcrumb, Container, SectionHeader } from "@/src/components/layout/page-shell";
import { RichText } from "@gebook/shared/ui/rich-text";
import { ApiError } from "@/src/lib/server/api";
import { stripRichText } from "@gebook/shared/utils/rich-text";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";
import { fetchAuthors, fetchWorks } from "@/src/lib/server/catalog";
import {
  fetchTenantPublicProfile,
  type TenantPublicProfile,
} from "@/src/lib/server/tenant-public";
import { TENANT_TYPE_LABELS } from "@gebook/shared/domain/tenant-type";

/** Voir la note dans `app/(site)/page.tsx` : la CI construit sans API active. */
export const dynamic = "force-dynamic";

async function loadTenant(slug: string): Promise<TenantPublicProfile> {
  try {
    return await fetchTenantPublicProfile(slug);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) {
      notFound();
    }
    throw error;
  }
}

export async function generateMetadata(
  props: PageProps<"/publishers/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;

  try {
    const tenant = await fetchTenantPublicProfile(slug);
    const description =
      stripRichText(tenant.description) ||
      `Les œuvres publiées par ${tenant.name} sur GeBook.`;

    return {
      title: tenant.name,
      description,
      alternates: { canonical: `/publishers/${tenant.slug}` },
      openGraph: { type: "website", title: tenant.name, description },
    };
  } catch {
    return {};
  }
}

/**
 * Vitrine publique d'un tenant (Phase 5).
 *
 * Même structure que la fiche d'auteur (`/authors/[slug]`) : en-tête
 * (logo, nom, description, liens) puis les listes qui en dépendent — ici
 * auteurs et œuvres de l'espace plutôt qu'une seule bibliographie. Même
 * rythme aussi : identité sur blanc, équipe éditoriale sur le fond alterné,
 * catalogue de nouveau sur blanc, à la place des filets horizontaux.
 *
 * `fetchWorks({ tenant: slug })` inclut aussi les œuvres `tenant_only` de cet
 * espace (contrairement au catalogue agrégé) : c'est très exactement ce que
 * cette visibilité est censée vouloir dire.
 */
export default async function TenantStorefrontPage(
  props: PageProps<"/publishers/[slug]">,
) {
  const { slug } = await props.params;
  const tenant = await loadTenant(slug);
  const [authors, works] = await Promise.all([
    fetchAuthors({ tenant: slug, perPage: 24 }),
    fetchWorks({ tenant: slug, perPage: 24 }),
  ]);

  const socialEntries = Object.entries(tenant.socialLinks ?? {}).filter(([, href]) =>
    href?.trim(),
  );

  return (
    <>
      <Container size="wide">
        <div className="pt-8">
          <Breadcrumb
            items={[{ href: "/publishers", label: "Éditeurs" }, { label: tenant.name }]}
          />
        </div>

        <section className="grid gap-8 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-10">
          <TenantLogo tenant={tenant} />

          <div className="min-w-0">
            <p className="type-overline rule-accent text-muted-foreground">
              {TENANT_TYPE_LABELS[tenant.type] ?? tenant.type}
            </p>
            <h1 className="type-page text-secondary">{tenant.name}</h1>

            <RichText html={tenant.description} className="text-foreground/85 mt-6" />

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <ShareButton title={tenant.name} path={`/publishers/${tenant.slug}`} />
              <WhatsAppShareLink
                title={tenant.name}
                path={`/publishers/${tenant.slug}`}
              />
            </div>

            {(tenant.website || socialEntries.length > 0) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {tenant.website && (
                  <ExternalLink href={tenant.website} label="Site web" icon={Globe} />
                )}
                {socialEntries.map(([network, href]) => (
                  <ExternalLink
                    key={network}
                    href={href}
                    label={network[0].toUpperCase() + network.slice(1)}
                    icon={Link2}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </Container>

      {authors.data.length > 0 && (
        <section className="bg-surface-alt mt-section-sm md:mt-section">
          <Container size="wide" className="py-section-sm md:py-section">
            <SectionHeader
              overline="Équipe éditoriale"
              title="Les auteurs de cet espace"
            />
            <div className="grid gap-8 sm:grid-cols-2">
              {authors.data.map((author) => (
                <AuthorCard key={author.id} author={author} variant="compact" />
              ))}
            </div>

            {/*
            La vitrine montre une page d'auteurs, pas l'annuaire entier. Quand
            l'espace en compte davantage, la page le dit au lieu de laisser
            croire que la liste est complète.
          */}
            {authors.meta.total > authors.data.length && (
              <p className="type-meta text-muted-foreground mt-8">
                {authors.data.length} des {authors.meta.total} auteurs de cet espace.
              </p>
            )}
          </Container>
        </section>
      )}

      <Container size="wide" className="py-section-sm md:py-section">
        <SectionHeader overline="Catalogue" title={`Les œuvres de ${tenant.name}`} />
        <BookGrid
          works={works.data}
          priorityCount={4}
          emptyTitle="Aucune œuvre publiée pour le moment"
          emptyDescription="Les publications de cet espace apparaîtront ici dès leur mise en ligne."
        />
      </Container>
    </>
  );
}

function TenantLogo({ tenant }: { tenant: TenantPublicProfile }) {
  if (tenant.logoPath) {
    return (
      <Image
        src={resolveAssetUrl(tenant.logoPath)!}
        alt=""
        width={320}
        height={320}
        priority
        className="ring-border bg-paper-100 size-40 shrink-0 rounded-full object-cover ring-1 sm:size-44"
      />
    );
  }

  return (
    <span
      aria-hidden
      className="bg-paper-200 text-ink-600 font-heading grid size-40 shrink-0 place-items-center rounded-full text-4xl sm:size-44"
    >
      {tenant.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

function ExternalLink({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: typeof Globe;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="border-border text-secondary hover:border-primary/40 hover:text-primary rounded-field inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-sm transition-colors"
    >
      <Icon aria-hidden className="size-3.5" />
      {label}
    </a>
  );
}
