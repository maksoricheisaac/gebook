import { logoutAction } from "@/src/lib/actions/auth-actions";
import { Button } from "@/src/components/ui/button";

/**
 * Bouton de déconnexion autonome, pour les pages servies hors de la coquille
 * d'administration (`/acces-refuse`, `/securite`) où la barre supérieure — et
 * donc son menu de compte — n'est pas montée.
 *
 * Un `<form>` et une Server Action plutôt qu'un `onClick` : la déconnexion doit
 * fonctionner sans JavaScript, et c'est le serveur qui détient le cookie
 * `httpOnly` à effacer.
 */
export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="outline">
        Se déconnecter
      </Button>
    </form>
  );
}
