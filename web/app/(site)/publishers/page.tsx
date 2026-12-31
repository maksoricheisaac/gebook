import Link from "next/link";
import type { Metadata } from "next";

import { BannerSearch } from "@/src/components/catalog/banner-search";
import { TenantDirectoryCard } from "@/src/components/catalog/tenant-directory-card";
import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { Reveal } from "@/src/components/motion/reveal";
import { Button } from "@gebook/shared/ui/button";
import { Pagination } from "@/src/components/catalog/pagination";
import { EmptyState } from "@gebook/shared/ui/states";
import { fetchTenantsPublic } from "@/src/lib/server/tenant-public";

/** Voir la note dans `app/(site)/page.tsx` : la CI construit sans API active. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Éditeurs",
  description:
    "Les maisons d’édition, auteurs indépendants et collectifs qui publient sur GeBook.",
  alternates: { canonical: "/publishers" },
};

/**
 * Annuaire public des éditeurs — jusqu'ici introuvable sans connaître déjà
 * l'adresse exacte d'une vitrine (`/publishers/[slug]`, qui existe depuis la
 * Phase 5 mais n'avait aucun point d'entrée : ni lien de navigation, ni
 * page de liste). Même structure que `/authors`, l'autre répertoire de
 * découverte du site.
 *
 * « Éditeur » plutôt qu'« espace », décision produit du 28 décembre 2026 : les
 * maquettes validées ne connaissent que ce mot. Un point de vigilance demeure,
 * et il est volontairement laissé visible plutôt que masqué — un locataire a
 * **quatre** types (`tenant-type.ts`) : maison d'édition, collectif,
 * organisation culturelle… et **auteur indépendant**, qui n'est pas un éditeur.
 * C'est pourquoi la carte de l'annuaire affiche toujours le type réel
 * (`TENANT_TYPE_LABELS`) sous le nom : le titre de la page emploie le mot des
 * maquettes, chaque ligne dit la vérité. Les maquettes font d'ailleurs la même
 * chose, avec une colonne « Éditeur principal » dont l'une des valeurs est
 * « Auteur indépendant ».
 */
export default async function TenantsDirectoryPage(props: PageProps<"/publishers">) {
  const searchParams = await props.searchParams;
  const qParam = searchParams.q;
  const q = (Array.isArray(qParam) ? qParam[0] : qParam) ?? "";

  const page = pageParam(searchParams.page);
  const tenants = await fetchTenantsPublic({ q: q || undefined, page });

  return (
    <>
      <PageBanner
        overline="Qui publie sur GeBook"
        title="Celles et ceux qui publient"
        description="Maisons d’édition, auteurs indépendants, collectifs et organisations culturelles. Chaque éditeur a sa propre vitrine et son propre catalogue."
        size="default"
      >
        <BannerSearch
          action="/publishers"
          label="Rechercher un éditeur"
          placeholder="Nom de l’éditeur"
          currentQuery={q}
        />
      </PageBanner>

      <Container className="mt-section-sm md:mt-section pb-20">
        {tenants.data.length === 0 ? (
          <EmptyState
            title={
              q
                ? "Aucun éditeur ne correspond à cette recherche"
                : "Aucun éditeur n’est publié pour le moment"
            }
            description={
              q
                ? "Essayez un autre mot-clé."
                : "Les premiers éditeurs arriveront avec les prochaines publications."
            }
          >
            <Button asChild variant="outline">
              <Link href={q ? "/publishers" : "/books"}>
                {q ? "Réinitialiser la recherche" : "Voir le catalogue"}
              </Link>
            </Button>
          </EmptyState>
        ) : (
          <Reveal
            as="ul"
            stagger={0.06}
            className="divide-border grid divide-y sm:grid-cols-2 sm:gap-x-12 sm:divide-y-0 lg:grid-cols-2"
          >
            {tenants.data.map((tenant) => (
              <li key={tenant.slug} className="border-border py-8 sm:border-t">
                <TenantDirectoryCard tenant={tenant} />
              </li>
            ))}
          </Reveal>
        )}

        <Pagination
          page={tenants.meta.page}
          totalPages={tenants.meta.totalPages}
          perPage={tenants.meta.perPage}
          total={tenants.meta.total}
          noun="Éditeur"
          buildHref={(targetPage) =>
            buildDirectoryHref({ q, page: targetPage === 1 ? undefined : targetPage })
          }
        />
      </Container>
    </>
  );
}

/** Première page implicite : `?page=1` n'apparaît jamais dans l'adresse. */
function pageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function buildDirectoryHref({ q, page }: { q?: string; page?: number }): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page !== undefined) params.set("page", String(page));
  const query = params.toString();
  return query === "" ? "/publishers" : `/publishers?${query}`;
}
