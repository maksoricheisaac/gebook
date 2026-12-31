import { z } from "zod";

/**
 * Schémas d'entrée des Server Actions de commande.
 *
 * **Aucune règle métier ici.** Ce n'est pas ce fichier qui décide si une adresse
 * de livraison est requise : cela dépend du mode de remise du format commandé,
 * que seule l'API connaît (`OrdersService`). Les prix, les stocks et les droits
 * d'accès lui appartiennent tout autant — le montant d'une commande ne vient
 * jamais du client.
 */

function optionalDeliveryField(max: number): z.ZodType<string | undefined> {
  return z
    .string()
    .trim()
    .max(max, "Cette information est trop longue.")
    .transform((value) => (value === "" ? undefined : value))
    .optional();
}

/**
 * Champs de remise acceptés par `POST /orders`, aux bornes de `CreateOrderDto`.
 *
 * Chacun est facultatif et vaut `undefined` quand il est vide : envoyer `""`
 * ferait rejeter une commande purement numérique, pour laquelle l'API n'attend
 * aucune adresse.
 */
const deliveryFields = {
  recipientName: optionalDeliveryField(150),
  deliveryPhone: optionalDeliveryField(30),
  deliveryCountry: optionalDeliveryField(100),
  deliveryCity: optionalDeliveryField(100),
  deliveryDistrict: optionalDeliveryField(100),
  // Sans borne côté API : celle-ci est volontairement large, pour ne pas
  // refuser une adresse que l'API accepterait.
  deliveryAddress: optionalDeliveryField(2000),
  deliveryLandmark: optionalDeliveryField(255),
};

/** Les noms de ces champs, pour n'envoyer à l'API que ceux qui sont remplis. */
export const DELIVERY_FIELDS = Object.keys(deliveryFields) as [
  keyof typeof deliveryFields,
  ...(keyof typeof deliveryFields)[],
];

/**
 * Achat immédiat d'un format depuis la fiche d'un livre.
 *
 * `workSlug` n'est pas transmis à l'API : il sert à reconstruire le lien de
 * retour quand la session a expiré entre l'affichage de la page et le clic.
 */
export const purchaseSchema = z.object({
  workFormatId: z
    .string("Veuillez choisir un format.")
    .trim()
    .uuid("Veuillez choisir un format."),

  /**
   * Facultatif et borné : il finit encodé dans une URL de redirectTo, jamais dans
   * une requête vers l'API.
   */
  workSlug: z
    .string()
    .trim()
    .max(200)
    .refine((value) => value === "" || /^[a-z0-9-]+$/.test(value), {
      message: "Lien de retour invalide.",
    })
    .transform((value) => (value === "" ? undefined : value))
    .optional(),

  ...deliveryFields,
});

/** Une ligne de panier, aux bornes de `CreateOrderItemDto`. */
const cartItemSchema = z.object({
  workFormatId: z.string("Votre panier contient un article invalide.").uuid(),
  quantity: z.number("Votre panier contient une quantité invalide.").int().min(1).max(50),
});

/**
 * Checkout du panier. Les articles arrivent en argument depuis le composant
 * client — le panier vit en `localStorage` — et non dans un `FormData` : ils
 * n'en sont pas moins falsifiables, et sont donc validés de la même façon.
 */
export const checkoutCartSchema = z.object({
  items: z
    .array(cartItemSchema)
    .min(1, "Votre panier est vide.")
    .max(50, "Votre panier contient trop d’articles."),
  delivery: z.object(deliveryFields),
});

/**
 * Les deux seuls champs nécessaires pour reconstruire le lien de retour quand
 * la session a expiré : la vérification de session passe **avant** celle du
 * formulaire, et ce lien doit pouvoir être formé sans valider le reste.
 */
export const purchaseReturnSchema = purchaseSchema.pick({
  workFormatId: true,
  workSlug: true,
});
