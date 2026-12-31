import Link from "next/link";
import type { Metadata } from "next";
import { ChevronDown, HelpCircle } from "lucide-react";

import { FaqSearch } from "@/src/components/help/faq-search";
import { Container, PageBanner } from "@/src/components/layout/page-shell";
import { Button } from "@gebook/shared/ui/button";
import { EmptyState } from "@gebook/shared/ui/states";
import {
  FAQ_CATEGORIES,
  type FaqEntry,
  filterFaq,
} from "@/src/components/help/faq-entries";

export const metadata: Metadata = {
  title: "Questions fréquentes",
  description:
    "Achat et paiement, bibliothèque et lecture, compte, publication : les réponses aux questions les plus courantes sur GeBook.",
  alternates: { canonical: "/faq" },
};

/**
 * Questions fréquentes.
 *
 * Disposition du document validé : titre, recherche et rubriques à gauche, la
 * liste dépliable à droite, et l'issue de secours « Nous contacter » en bas.
 *
 * Les questions sont dépliées par `<details>` natif plutôt que par un composant
 * d'accordéon : le navigateur gère seul le clavier, le lecteur d'écran et la
 * recherche dans la page, et la FAQ reste utilisable sans JavaScript. La seule
 * part cliente est le champ de recherche, qui doit conserver la rubrique.
 *
 * Rubrique et recherche vivent dans l'URL (`?category=`, `?q=`) : une réponse
 * se partage donc par lien, et le bouton « précédent » fonctionne.
 */
export default async function FaqPage(props: PageProps<"/faq">) {
  const searchParams = await props.searchParams;

  const category = firstValue(searchParams.category) ?? "";
  const q = firstValue(searchParams.q) ?? "";

  const known = FAQ_CATEGORIES.some((item) => item.slug === category);
  const activeCategory = known ? category : "";

  const entries = filterFaq(activeCategory, q);
  const searching = q.trim() !== "";

  return (
    <>
      <PageBanner
        overline="Aide"
        title="Questions fréquentes"
        description="Achat et paiement, bibliothèque et lecture, compte, publication : les réponses aux questions les plus courantes."
        size="default"
      />

      <Container className="mt-section-sm md:mt-section pb-20">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <FaqSearch currentQuery={q} />

            <nav aria-label="Rubriques" className="mt-8">
              <ul className="space-y-1">
                <li>
                  <RubricLink href={hrefWith({ q })} active={activeCategory === ""}>
                    Toutes les rubriques
                  </RubricLink>
                </li>
                {FAQ_CATEGORIES.map((item) => (
                  <li key={item.slug}>
                    <RubricLink
                      href={hrefWith({
                        q,
                        category: activeCategory === item.slug ? undefined : item.slug,
                      })}
                      active={activeCategory === item.slug}
                    >
                      {item.label}
                    </RubricLink>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="min-w-0">
            {entries.length === 0 ? (
              <EmptyState
                title="Aucune réponse ne correspond"
                description={`Rien ne ressort pour « ${q.trim()} ». Essayez un autre mot, ou posez-nous directement la question.`}
                icon={HelpCircle}
              >
                <div className="flex flex-wrap justify-center gap-3">
                  <Button asChild variant="outline">
                    <Link href="/faq">Voir toutes les questions</Link>
                  </Button>
                  <Button asChild>
                    <Link href="/contact">Nous contacter</Link>
                  </Button>
                </div>
              </EmptyState>
            ) : (
              <>
                {searching && (
                  <p className="type-meta mb-6" aria-live="polite">
                    {entries.length} réponse{entries.length > 1 ? "s" : ""} pour &nbsp;«{" "}
                    {q.trim()} »
                  </p>
                )}

                <ul className="border-border border-t">
                  {entries.map((entry, index) => (
                    <li key={entry.id}>
                      <FaqItem
                        entry={entry}
                        /*
                         * La première réponse est ouverte, comme dans le document
                         * validé : la page ne s'ouvre jamais sur une simple liste
                         * de titres sans rien à lire.
                         */
                        defaultOpen={index === 0}
                      />
                    </li>
                  ))}
                </ul>
              </>
            )}

            <div className="card-surface mt-10 flex flex-wrap items-center justify-between gap-4 px-6 py-5">
              <p className="type-panel text-secondary">
                Vous ne trouvez pas votre réponse&nbsp;?
              </p>
              <Button asChild variant="outline">
                <Link href="/contact">Nous contacter</Link>
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </>
  );
}

function FaqItem({ entry, defaultOpen }: { entry: FaqEntry; defaultOpen: boolean }) {
  return (
    <details id={entry.id} open={defaultOpen} className="border-border group border-b">
      <summary className="hover:text-primary flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-left [&::-webkit-details-marker]:hidden">
        <span className="type-panel text-secondary">{entry.question}</span>
        <ChevronDown
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 transition-transform duration-[var(--duration-fast)] group-open:rotate-180"
        />
      </summary>
      <div className="prose-editorial text-foreground/85 max-w-prose space-y-3 pb-6">
        {entry.answer}
      </div>
    </details>
  );
}

function RubricLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      // `min-h-control` au téléphone : 35 px dans une liste serrée, c'est une
      // rubrique sur deux qu'on ouvre par erreur. Dès `sm`, la hauteur de
      // ligne d'origine revient — le sommaire y est un menu, pas une cible.
      className={
        "min-h-control sm:min-h-0 flex items-center border-l-2 py-1.5 pl-3 text-compact " +
        (active
          ? "text-primary border-current font-semibold"
          : "text-muted-foreground hover:text-secondary border-border transition-colors duration-[var(--duration-fast)]")
      }
    >
      {children}
    </Link>
  );
}

/** Construit `/faq?…` en laissant tomber les paramètres vides. */
function hrefWith(params: { q?: string; category?: string }): string {
  const search = new URLSearchParams();
  if (params.category) search.set("category", params.category);
  if (params.q?.trim()) search.set("q", params.q.trim());
  const query = search.toString();
  return query ? `/faq?${query}` : "/faq";
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
