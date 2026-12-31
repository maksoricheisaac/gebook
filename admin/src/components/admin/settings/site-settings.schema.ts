/**
 * Forme des coordonnées publiques du site.
 *
 * Ce sont les seules données de réglage que le site public lit sans
 * authentification : elles s'affichent en pied de page de chaque page. Vides
 * par défaut, et vides tant que personne ne les saisit — rien n'est inventé à
 * leur place.
 *
 * Pas de schéma zod : l'API borne déjà la longueur, et un champ de coordonnées
 * n'a pas de format que le navigateur puisse juger mieux qu'elle. Un numéro
 * congolais, un compte TikTok et une page Facebook ne s'écrivent pas de la
 * même façon d'un pays à l'autre.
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

export type SiteSettingsFormValues = SiteSettings;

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

export function toSiteSettingsFormValues(
  settings?: SiteSettings,
): SiteSettingsFormValues {
  return { ...EMPTY_SITE_SETTINGS, ...settings };
}

/**
 * Corps de la requête d'enregistrement.
 *
 * Contrairement au modèle économique, un champ vide est **envoyé** et non
 * omis : vider un champ est ici une action volontaire — retirer un numéro de
 * téléphone du pied de page — et l'omettre reviendrait à ne jamais pouvoir
 * l'effacer.
 */
export function buildSiteSettingsPayload(values: SiteSettingsFormValues): SiteSettings {
  return {
    phone: values.phone.trim(),
    whatsapp: values.whatsapp.trim(),
    email: values.email.trim(),
    address: values.address.trim(),
    facebook: values.facebook.trim(),
    instagram: values.instagram.trim(),
    x: values.x.trim(),
    linkedin: values.linkedin.trim(),
    youtube: values.youtube.trim(),
    tiktok: values.tiktok.trim(),
  };
}

/** Vrai lorsque rien n'est renseigné : l'écran le signale, parce que le pied
 * de page du site n'affiche alors aucune coordonnée. */
export function isSiteSettingsEmpty(settings: SiteSettings): boolean {
  return Object.values(settings).every((value) => value.trim() === "");
}
