import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";
import { Container } from "@/src/components/layout/page-shell";
import type { CurrentUser } from "@gebook/shared/domain/auth-shared";
import { getTenantMemberships } from "@/src/lib/server/tenant";
import { AccountNav } from "./account-nav";

/**
 * Coquille de l'espace lecteur, telle que le document validé la dessine : une
 * barre latérale groupée qui porte l'identité du compte en pied, et un contenu
 * précédé d'une ligne de retour et d'une porte vers le catalogue.
 *
 * L'identité ne vit plus dans un bandeau pleine largeur au-dessus de tout : le
 * document la place dans la colonne, et la première chose qu'on lit d'un écran
 * de compte doit être l'écran lui-même, pas son propre nom répété de page en
 * page.
 */
export async function AccountShell({
  user,
  title,
  description,
  actions,
  back,
  children,
}: {
  user: CurrentUser;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  /**
   * Fil de retour d'un écran de détail — « Mes commandes GB-2612-0482 » dans le
   * document. Absent sur les écrans de premier niveau, qui n'ont que la
   * librairie derrière eux.
   */
  back?: { href: string; label: string; context?: string };
  children: React.ReactNode;
}) {
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
  const memberships = await getTenantMemberships();
  // Un platform_admin accède à `/admin` sans jamais être membre d'un tenant
  // (RLS le laisse tout voir directement) : sans ce cas, un compte
  // administrateur pur ne verrait jamais ce lien alors qu'il vient de s'en
  // servir pour arriver ici.
  const hasTenantAccess =
    memberships.some((m) => m.status === "active") || user.roles.includes("admin");

  return (
    <Container size="wide" className="py-8 pb-20 sm:py-10">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] lg:gap-14">
        <AccountNav
          fullName={fullName}
          roleLabel={readerRoleLabel(user)}
          initial={user.firstName.trim().charAt(0).toUpperCase() || "?"}
          hasTenantAccess={hasTenantAccess}
          isAuthor={user.roles.includes("author")}
        />

        <div className="min-w-0">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <Link
              href={back?.href ?? "/livres"}
              className="text-muted-foreground hover:text-secondary inline-flex items-center gap-2 text-sm font-medium transition-colors duration-[var(--duration-fast)]"
            >
              <ArrowLeft aria-hidden className="size-4 lg:hidden" />
              {back ? (
                <>
                  {back.label}
                  {back.context && (
                    <span className="text-secondary tnum font-semibold">
                      {back.context}
                    </span>
                  )}
                </>
              ) : (
                "Retour à la librairie"
              )}
            </Link>

            <Button asChild variant="ghost" size="sm">
              <Link href="/livres">Découvrir des livres</Link>
            </Button>
          </div>

          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="type-section text-secondary text-balance">{title}</h1>
              {description && (
                <p className="text-muted-foreground mt-2 text-[0.9375rem] text-pretty">
                  {description}
                </p>
              )}
            </div>
            {actions && <div className="flex shrink-0 gap-3">{actions}</div>}
          </div>

          {children}
        </div>
      </div>
    </Container>
  );
}

/**
 * Le mot que le document met sous le nom du compte.
 *
 * Accordé au prénom ? Non : le genre d'une personne ne se devine pas à son
 * prénom, et l'API n'en conserve aucun. « Lecteur ou lectrice » serait lourd
 * répété sur dix écrans ; « Lecture » nomme l'espace plutôt que la personne, ce
 * qui reste juste dans tous les cas. Un compte auteur porte son propre mot,
 * puisqu'il vient ici pour autre chose.
 */
function readerRoleLabel(user: CurrentUser): string {
  if (user.roles.includes("admin")) return "Administration";
  if (user.roles.includes("author")) return "Publication";
  return "Lecture";
}
