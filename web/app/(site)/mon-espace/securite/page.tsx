import { permanentRedirect } from "next/navigation";

/**
 * Ancienne page « Sécurité du compte », scindée en « Mon profil » et
 * « Paramètres » comme le demande le document validé.
 *
 * La route n'est pas supprimée mais redirigée : elle a été liée depuis la
 * navigation de l'espace lecteur pendant plusieurs semaines, et un favori ou un
 * e-mail qui la porte ne doit pas tomber sur une 404. `permanentRedirect`
 * répond 308 — les moteurs et les navigateurs retiennent la nouvelle adresse,
 * et la page n'est de toute façon pas indexable.
 */
export default function AccountSecurityRedirect(): never {
  permanentRedirect("/mon-espace/parametres");
}
