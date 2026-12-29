/**
 * Reconnaît une destination de retour qui appartient au tunnel d'achat.
 *
 * L'identification est l'étape 2 du tunnel : quand on y arrive depuis un achat
 * en cours, la page de connexion doit le montrer — l'indicateur d'étapes et le
 * récapitulatif de commande — plutôt que d'afficher la page de connexion
 * générique, qui donne l'impression d'avoir perdu son panier.
 *
 * La valeur reçue a déjà été filtrée par `safeRedirectPath()` : elle est
 * relative. Ne restent à reconnaître que les deux routes du tunnel.
 */
export function isCheckoutReturn(path: string | null | undefined): boolean {
  if (!path) return false;
  return path === "/panier" || path.startsWith("/paiement/");
}
