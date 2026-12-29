import { redirect } from "next/navigation";

/**
 * Ancienne adresse du profil.
 *
 * Le profil est devenu un onglet des paramètres. La route est conservée en
 * redirection : elle a été liée depuis la barre supérieure et depuis l'espace
 * lecteur, et un lien d'hier ne doit pas tomber sur une page introuvable.
 */
export default function AdminProfileRedirect() {
  redirect("/parametres/profil");
}
