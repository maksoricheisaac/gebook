import { apiBaseUrl } from "@/src/lib/server/api";

/**
 * Liste des catégories du catalogue, pour les menus du back-office.
 *
 * `GET /admin/categories` est réservé au rôle `admin` de la plateforme
 * (`@Roles('admin')`) : tout membre d'un espace — un auteur comme le
 * propriétaire d'une maison d'édition — recevait un 403 et se retrouvait
 * devant un menu « Domaine » vide, sans pouvoir classer son œuvre.
 *
 * `GET /categories` du catalogue public rend exactement ce qu'il faut à un
 * menu — identifiant et nom — sans authentification. Ce relais s'y adresse
 * plutôt que d'élargir les droits de la route d'administration, qui sert à
 * créer et supprimer des catégories et n'a aucune raison de s'ouvrir.
 *
 * Aucune donnée de session n'est transmise : la ressource est publique.
 */
export async function GET(): Promise<Response> {
  const response = await fetch(`${apiBaseUrl()}/categories`, {
    headers: { accept: "application/json" },
    // Référentiel qui bouge rarement, mais jamais figé plus d'une minute :
    // une catégorie ajoutée doit apparaître sans redémarrer le back-office.
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    return Response.json(
      { message: "Les catégories n’ont pas pu être chargées." },
      { status: response.status },
    );
  }

  return Response.json(await response.json());
}
