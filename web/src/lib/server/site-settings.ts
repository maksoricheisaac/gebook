import { apiFetch } from "@/src/lib/server/api";

/*
 * Coordonnées publiques du site, telles qu'un administrateur de la plateforme
 * les a saisies dans `/parametres`.
 *
 * Tout champ vide reste vide : le pied de page n'affiche que ce qui existe.
 * Rien ici n'a de valeur de repli inventée.
 */
export interface SiteSettings {
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  facebook: string;
  instagram: string;
  x: string;
  linkedin: string;
  youtube: string;
  tiktok: string;
}

export const EMPTY_SITE_SETTINGS: SiteSettings = {
  phone: "",
  whatsapp: "",
  email: "",
  address: "",
  facebook: "",
  instagram: "",
  x: "",
  linkedin: "",
  youtube: "",
  tiktok: "",
};

/** Une heure : ces valeurs changent quelques fois par an, et elles sont lues
 * en pied de page de chaque page du site. */
const SITE_SETTINGS_REVALIDATE = 3600;

/**
 * Lit les coordonnées du site, et ne lève jamais.
 *
 * Le pied de page est rendu sur **toutes** les pages publiques. Si l'API est
 * injoignable, un appel qui échoue ferait tomber l'accueil, le catalogue et la
 * fiche livre d'un coup, pour un numéro de téléphone. En cas d'échec, les
 * coordonnées sont simplement absentes et le reste de la page s'affiche.
 */
export async function fetchSiteSettings(): Promise<SiteSettings> {
  try {
    return await apiFetch<SiteSettings>("/site-settings", {
      revalidate: SITE_SETTINGS_REVALIDATE,
    });
  } catch {
    return EMPTY_SITE_SETTINGS;
  }
}
