import Link from "next/link";

import { Button } from "@gebook/shared/ui/button";
import { getCurrentUser, resolveAccountLinks } from "@/src/lib/server/auth";
import { resolveActiveTenant } from "@/src/lib/server/tenant";
import { CartLink } from "./cart-link";
import { LogoLink } from "./logo";
import { MainNav } from "./main-nav";
import { SearchField } from "./search-field";
import { UserMenu } from "./user-menu";

/**
 * En-tête du site public.
 *
 * Fixe, 68 px, fond blanc à 92 % avec flou. Les 92 % ne sont pas un effet de
 * style : sous une barre entièrement transparente, les couvertures d'une grille
 * défilent derrière les libellés de navigation et les rendent illisibles par
 * intermittence. Le flou seul n'y suffit pas — il faut aussi de l'opacité.
 *
 * Composant serveur asynchrone : il lit l'utilisateur courant pour adapter son
 * état, sans qu'aucune interaction ne soit nécessaire. Seuls la recherche, le
 * panier et le marquage du lien courant sont des composants client — chacun
 * pour une raison précise, énoncée dans son fichier.
 *
 * **Sur mobile : logo, recherche, panier, et rien d'autre.** Les sections du
 * site sont atteintes par la barre de navigation basse et par le pied de page.
 * Le tiroir à hamburger a disparu : avec une barre basse permanente, il offrait
 * un second chemin vers les mêmes destinations, en demandant un geste de plus.
 */
export async function SiteHeader() {
  const user = await getCurrentUser();
  // Un seul appel à `resolveActiveTenant()` pour tout l'en-tête : le dupliquer
  // aurait fini par diverger silencieusement, comme `destinationFor()` l'avait
  // déjà fait pour un membre de tenant (voir `resolveAccountLinks`).
  const { memberships } = user ? await resolveActiveTenant() : { memberships: [] };
  const accountLinks = user ? resolveAccountLinks(user.roles, memberships) : null;

  return (
    <header className="border-border bg-background/92 sticky top-0 z-50 border-b backdrop-blur-md">
      <div className="container-site flex h-header items-center justify-between gap-4">
        {/*
         * Le logo fourni est un bloc-marque complet, avec sa baseline. Faute
         * d'une version sans slogan, il est posé tel quel et simplement réduit
         * en hauteur sous `sm` — où la baseline devient décorative plutôt que
         * lisible. Une version courte reste à fournir.
         */}
        <LogoLink priority className="h-8 sm:h-9" />

        <div className="hidden min-w-0 flex-1 items-center gap-6 lg:flex">
          <SearchField className="w-full max-w-xs" />
          <MainNav />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Sur mobile, la recherche remplace la navigation : c'est la seule
              porte d'entrée du catalogue depuis la barre haute. */}
          <SearchField className="w-40 sm:w-56 lg:hidden" />

          <CartLink />

          {user && accountLinks ? (
            <UserMenu
              user={user}
              destination={accountLinks.destination}
              worksHref={accountLinks.worksHref}
            />
          ) : (
            <div className="hidden items-center gap-2 lg:flex">
              <Button asChild variant="ghost">
                <Link href="/connexion">Se connecter</Link>
              </Button>
              <Button asChild>
                <Link href="/inscription">Créer un compte</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
