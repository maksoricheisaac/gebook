import { NotFoundScreen } from "@/src/components/layout/error-screens";

/**
 * 404 du site public : un `notFound()` levé par une page du groupe — un livre
 * retiré de la vente, un auteur dépublié, une commande qui n'appartient pas au
 * compte connecté.
 *
 * Le chrome vient de `app/(site)/layout.tsx`, qui reste monté : seul le
 * contenu du segment est remplacé, et l'en-tête garde panier et navigation.
 */
export default function SiteNotFound() {
  return <NotFoundScreen />;
}
