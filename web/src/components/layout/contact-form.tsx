"use client";

import { useActionState, useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input, Select, Textarea } from "@gebook/shared/ui/input";
import {
  submitContactAction,
  type ContactFormState,
} from "@/src/lib/actions/contact-actions";
import { CONTACT_SUBJECTS } from "@/src/lib/actions/contact.schema";

const initialState: ContactFormState = {};

/**
 * Formulaire de contact.
 *
 * Passe par `submitContactAction` (Server Action) plutôt que par un `fetch`
 * client direct — même raisonnement que les formulaires d'authentification :
 * `OriginGuard` (backend) exige un en-tête `Origin` sur toute écriture, et un
 * appel serveur à serveur le garantit toujours.
 *
 * La confirmation est double, comme demandé : un toast immédiat côté client
 * (`sonner`, déjà monté dans `(site)/layout.tsx`), et un accusé de réception
 * envoyé par e-mail par l'API (`ContactService`, backend).
 *
 * Les champs suivent le document validé : prénom et nom séparés, référence de
 * commande facultative. L'API n'a ni l'un ni l'autre sous cette forme —
 * `toContactPayload()` recompose ce qu'elle attend, et le libellé de la
 * référence annonce ce qu'il en advient.
 */
export function ContactForm() {
  const [state, formAction, pending] = useActionState(submitContactAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.submittedAt) {
      toast.success("Message envoyé. Un e-mail de confirmation vous a été envoyé.");
      formRef.current?.reset();
    }
  }, [state.submittedAt]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="border-border bg-card grid gap-5 rounded-card border p-6 sm:p-8"
    >
      <FormError message={state.error} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="contact_first_name"
          label="Prénom"
          required
          error={state.fieldErrors?.firstName?.[0]}
        >
          <Input name="firstName" autoComplete="given-name" />
        </Field>

        <Field
          id="contact_last_name"
          label="Nom"
          required
          error={state.fieldErrors?.lastName?.[0]}
        >
          <Input name="lastName" autoComplete="family-name" />
        </Field>
      </div>

      <Field
        id="contact_email"
        label="Adresse e-mail"
        required
        error={state.fieldErrors?.email?.[0]}
      >
        <Input name="email" type="email" autoComplete="email" />
      </Field>

      <Field id="subject" label="Sujet" error={state.fieldErrors?.subject?.[0]}>
        <Select name="subject" defaultValue={CONTACT_SUBJECTS[0]}>
          {CONTACT_SUBJECTS.map((subject) => (
            <option key={subject}>{subject}</option>
          ))}
        </Select>
      </Field>

      <Field
        id="contact_order_number"
        label="Référence de commande (facultatif)"
        hint="Elle commence par GB. Renseignée, elle est ajoutée en tête de votre message."
        error={state.fieldErrors?.orderNumber?.[0]}
      >
        <Input name="orderNumber" placeholder="GB-0000-0000" />
      </Field>

      <Field
        id="message"
        label="Message"
        required
        error={state.fieldErrors?.message?.[0]}
      >
        <Textarea name="message" rows={6} placeholder="Décrivez votre demande" />
      </Field>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" isLoading={pending}>
          {!pending && <Send aria-hidden />}
          {pending ? "Envoi en cours…" : "Envoyer le message"}
        </Button>
        <p className="type-secondary max-w-xs">
          Nous répondons habituellement sous deux jours ouvrés.
        </p>
      </div>
    </form>
  );
}
