import { z } from "zod";

import {
  normalizePhoneDigits,
  orderNumberSchema,
} from "@/src/lib/actions/form-validation";

/**
 * Schémas d'entrée des Server Actions de paiement — même motif `*.schema.ts`
 * que les formulaires d'administration, appliqué au `FormData` d'une action.
 *
 * Ce que ces schémas vérifient se limite à la **forme** de la saisie. Le
 * montant, la propriété de la commande, l'existence du réseau chez le
 * prestataire et les bornes de montant restent tranchés par l'API : voir
 * `form-validation.ts` pour le raisonnement complet.
 */

export const startPaymentSchema = z.object({
  orderNumber: orderNumberSchema,

  /**
   * Facultatif : vide, l'API applique le numéro enregistré sur le compte du
   * lecteur. La borne est large à dessein — c'est le prestataire qui connaît le
   * format exact de chaque opérateur, et le refuse lui-même le cas échéant.
   */
  customerPhone: z
    .string()
    .trim()
    .transform(normalizePhoneDigits)
    .refine((value) => value === "" || /^\d{8,15}$/.test(value), {
      message: "Entrez le numéro au format international, par exemple +242 06 660 00 00.",
    })
    .optional(),

  /**
   * Code de réseau (`mtn_cg`…). Seule la forme est vérifiée : savoir si ce
   * réseau existe et est actif appartient au prestataire, via
   * `GET /payments/channels`.
   */
  providerChannel: z
    .string()
    .trim()
    .refine((value) => value === "" || /^[a-z0-9_]{1,50}$/.test(value), {
      message: "Choisissez un opérateur dans la liste.",
    })
    .optional(),

  /**
   * Code obtenu par le lecteur sur son téléphone avant le paiement, exigé par
   * certains réseaux seulement (`otpRequired`). Savoir si ce code est requis
   * appartient au prestataire : le formulaire ne le rend donc jamais
   * obligatoire, il se contente d'en vérifier la forme.
   */
  otp: z
    .string()
    .trim()
    .refine((value) => value === "" || /^[A-Za-z0-9]{4,20}$/.test(value), {
      message: "Le code de confirmation ne contient que des chiffres ou des lettres.",
    })
    .optional(),
});

export const simulatePaymentSchema = z.object({
  orderNumber: orderNumberSchema,
  paymentId: z
    .string("Simulation impossible : informations manquantes.")
    .trim()
    .uuid("Simulation impossible : informations manquantes."),
  /**
   * Les deux seules issues que le pilote de simulation sait produire : une
   * valeur libre partirait vers l'API pour être refusée là-bas.
   */
  outcome: z.enum(["successful", "failed"], {
    message: "Simulation impossible : issue inconnue.",
  }),
});

export const verifyPaymentSchema = z.object({
  orderNumber: orderNumberSchema,
  paymentId: z
    .string("Vérification impossible : informations manquantes.")
    .trim()
    .uuid("Vérification impossible : informations manquantes."),
});

export const cancelOrderSchema = z.object({ orderNumber: orderNumberSchema });

export type StartPaymentInput = z.infer<typeof startPaymentSchema>;
