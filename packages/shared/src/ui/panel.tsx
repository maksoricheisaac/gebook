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
    /* Rayon de carte et ombre douce, sans filet : une bordure PLUS une ombre
       dessinent deux fois le même bord, et le résultat paraît sale. L'ombre
       seule suffit à poser la carte sur un fond gris bleuté comme sur du
       blanc. */
    <section className={cn("card-surface", className)}>
      {title && (
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 md:px-6">
          <div>
            <h2 className="type-panel text-secondary">{title}</h2>
            {description && <p className="type-secondary mt-0.5">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="p-5 md:p-6">{children}</div>
    </section>
  );
}
