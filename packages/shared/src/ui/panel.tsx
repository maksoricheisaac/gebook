import { cn } from "../utils/utils";

/**
 * Carte de contenu : un titre, une description facultative, des actions, un
 * corps.
 *
 * Reprise de `AdminPanel` (`components/admin/shell/admin-page.tsx`) lors du
 * retrait du back-office hérité du site public. Elle n'y avait plus qu'un seul
 * consommateur côté site public — la carte « Sécurité du compte » —, et rien
 * dans sa mise en forme ne tenait à l'administration : c'est une primitive de
 * présentation, et elle est désormais rangée comme telle.
 */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    /* 10 px, et aucune ombre : le document n'accorde d'ombre qu'aux couvertures
       et aux superpositions — « les panneaux n'en ont pas ». Un panneau se
       détache par son filet, pas par son élévation. */
    <section className={cn("border-border bg-card rounded-panel border", className)}>
      {title && (
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 className="type-h3 text-secondary">{title}</h2>
            {description && <p className="type-caption mt-0.5">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}
