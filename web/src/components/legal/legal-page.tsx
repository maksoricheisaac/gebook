import { Container, PageBanner } from "@/src/components/layout/page-shell";

/**
 * Gabarit des pages juridiques — « Sommaire » à gauche, texte à droite.
 *
 * Le sommaire et le corps sont rendus depuis le *même* tableau : une section
 * ajoutée apparaît dans les deux, et aucun lien d'ancre ne peut pointer vers
 * un titre qui n'existe plus. C'est la seule raison pour laquelle les sections
 * sont des données plutôt que du JSX écrit à la suite.
 *
 * La numérotation est calculée ici, pas écrite dans les titres : réordonner
 * deux sections ne doit pas obliger à renuméroter la page à la main.
 */

export interface LegalSection {
  /** Ancre de l'URL, stable : elle circule dans des liens et des courriels. */
  id: string;
  title: string;
  content: React.ReactNode;
}

export function LegalPage({
  title,
  effectiveDate,
  sections,
}: {
  title: string;
  /** Date d'entrée en vigueur, ou le marqueur à compléter avant mise en ligne. */
  effectiveDate: string;
  sections: LegalSection[];
}) {
  return (
    <>
      <PageBanner overline="Informations légales" title={title} />

      <Container size="wide" className="mt-section-sm md:mt-section pb-20">
        {/*
         * La date et l'avertissement viennent avant le sommaire dans le DOM —
         * donc avant lui sur mobile, où tout s'empile. Un sommaire de sept
         * entrées placé en premier repousserait le document lui-même sous la
         * ligne de flottaison. Les placements explicites de colonne et de
         * rangée rétablissent la disposition du document validé à partir de
         * `lg` : sommaire à gauche, sur toute la hauteur, texte à droite.
         */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
          <header className="min-w-0 max-w-prose lg:col-start-2 lg:row-start-1">
            <p className="type-meta">
              Date d&rsquo;entrée en vigueur&nbsp;: {effectiveDate}
            </p>

            {/*
             * Avertissement repris du document validé. Il reste affiché tant
             * que le texte n'a pas été fourni et relu : une page de contrat qui
             * se présente comme définitive alors qu'elle ne l'est pas engage
             * GeBook bien au-delà d'un détail de maquette.
             */}
            <aside
              role="note"
              className="border-accent bg-accent-muted/40 rounded-card mt-6 border-l-2 px-5 py-4"
            >
              <p className="type-panel text-secondary">Gabarit de mise en page</p>
              <p className="text-muted-foreground mt-1.5 text-compact leading-relaxed text-pretty">
                Le texte juridique doit être fourni et validé par GeBook avant la mise en
                ligne.
              </p>
            </aside>
          </header>

          <nav
            aria-label="Sommaire"
            className="lg:sticky lg:top-24 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start"
          >
            <h2 className="type-overline rule-accent text-muted-foreground">Sommaire</h2>
            <ol className="mt-5 space-y-1">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    // Voir `faq/page.tsx` : 44 px au téléphone, la hauteur
                    // de ligne d'origine dès `sm`.
                    className="text-muted-foreground hover:text-secondary border-border min-h-control sm:min-h-0 flex items-center border-l-2 py-1.5 pl-3 text-compact transition-colors duration-[var(--duration-fast)] sm:block"
                  >
                    <span className="tnum mr-2 tabular-nums">{index + 1}.</span>
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="min-w-0 max-w-prose lg:col-start-2 lg:row-start-2">
            <div className="prose-editorial text-foreground/85 space-y-10">
              {sections.map((section, index) => (
                <section key={section.id} id={section.id} className="scroll-mt-28">
                  <h2 className="type-section text-secondary">
                    <span className="tnum mr-2 tabular-nums">{index + 1}.</span>
                    {section.title}
                  </h2>
                  <div className="mt-3 space-y-3">{section.content}</div>
                </section>
              ))}
            </div>
          </div>
        </div>
      </Container>
    </>
  );
}

/** Lien interne dans un texte juridique, au même style partout. */
export function LegalLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      className="text-primary font-medium underline-offset-4 hover:underline"
    >
      {children}
    </a>
  );
}

/**
 * Marqueur de ce qui reste à fournir par GeBook.
 *
 * Visible, et volontairement : un numéro ou une adresse inventés pour « faire
 * fini » seraient repris par de vraies personnes.
 */
export function ToProvide({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-muted-foreground bg-muted rounded-field px-1.5 py-0.5 text-compact">
      [{children}]
    </span>
  );
}
