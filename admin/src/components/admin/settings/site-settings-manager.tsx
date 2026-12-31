"use client";

import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { Info, Save } from "lucide-react";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input } from "@gebook/shared/ui/input";
import { Skeleton } from "@gebook/shared/ui/states";
import { useSiteSettings } from "./use-site-settings";
import {
  isSiteSettingsEmpty,
  toSiteSettingsFormValues,
  type SiteSettingsFormValues,
} from "./site-settings.schema";

/*
 * Coordonnées publiques du site.
 *
 * Tout ce qui est saisi ici s'affiche en pied de page du site public, sur
 * toutes ses pages. Tout ce qui reste vide n'y apparaît pas : il n'existe
 * aucune valeur par défaut, aucun numéro d'exemple, aucune page de réseau
 * devinée à partir du nom de la plateforme.
 *
 * Un seul formulaire pour les dix champs, et un seul enregistrement : ce sont
 * des coordonnées, on les relit et on les corrige ensemble.
 */

interface FieldSpec {
  name: keyof SiteSettingsFormValues;
  label: string;
  hint?: string;
  placeholder?: string;
  type?: "text" | "tel" | "email" | "url";
}

const CONTACT_FIELDS: FieldSpec[] = [
  {
    name: "phone",
    label: "Téléphone",
    hint: "Affiché avec un lien d’appel. Indicatif pays compris.",
    placeholder: "+242 06 000 00 00",
    type: "tel",
  },
  {
    name: "whatsapp",
    label: "WhatsApp",
    hint: "Le lien est construit sur les seuls chiffres du numéro.",
    placeholder: "+242 06 000 00 00",
    type: "tel",
  },
  {
    name: "email",
    label: "Courriel",
    placeholder: "contact@exemple.cg",
    type: "email",
  },
  {
    name: "address",
    label: "Adresse",
    hint: "Une ligne, telle qu’elle doit se lire.",
    placeholder: "123 avenue de la Paix, Brazzaville",
  },
];

const SOCIAL_FIELDS: FieldSpec[] = [
  { name: "facebook", label: "Facebook", type: "url" },
  { name: "instagram", label: "Instagram", type: "url" },
  { name: "x", label: "X", type: "url" },
  { name: "linkedin", label: "LinkedIn", type: "url" },
  { name: "youtube", label: "YouTube", type: "url" },
  { name: "tiktok", label: "TikTok", type: "url" },
];

export function SiteSettingsManager() {
  const [error, setError] = useState<string | null>(null);
  const fieldPrefix = useId();

  const { settings, isLoading, saveMutation } = useSiteSettings({
    onError: setError,
  });

  const { register, handleSubmit, reset } = useForm<SiteSettingsFormValues>({
    values: toSiteSettingsFormValues(settings),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const nothingFilled = settings ? isSiteSettingsEmpty(settings) : false;

  return (
    <form
      className="space-y-6"
      onSubmit={handleSubmit((values) =>
        saveMutation.mutate(values, {
          /* Réaligne le formulaire sur ce que le serveur a enregistré : les
             valeurs y sont rognées, et le bouton doit redevenir inactif. */
          onSuccess: (updated) => reset(toSiteSettingsFormValues(updated)),
        }),
      )}
    >
      {nothingFilled && (
        <div className="border-border bg-muted text-muted-foreground flex items-start gap-2.5 rounded-card border px-4 py-3 text-sm">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            Aucune coordonnée n’est renseignée : le pied de page du site public n’en
            affiche donc aucune. C’est volontaire tant que rien n’est saisi ici — rien
            n’est inventé à la place.
          </p>
        </div>
      )}

      <AdminPanel
        title="Contact"
        description="Affiché en pied de page du site public. Chaque champ laissé vide n’apparaît pas."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          {CONTACT_FIELDS.map((spec) => (
            <SettingField
              key={spec.name}
              spec={spec}
              prefix={fieldPrefix}
              register={register}
            />
          ))}
        </div>
      </AdminPanel>

      <AdminPanel
        title="Réseaux sociaux"
        description="L’adresse complète du compte. Les réseaux sont affichés en toutes lettres, sans logo."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          {SOCIAL_FIELDS.map((spec) => (
            <SettingField
              key={spec.name}
              spec={spec}
              prefix={fieldPrefix}
              register={register}
            />
          ))}
        </div>
      </AdminPanel>

      {error && <FormError message={error} />}

      <div className="flex justify-end">
        <Button type="submit" isLoading={saveMutation.isPending}>
          <Save aria-hidden className="size-4" />
          Enregistrer
        </Button>
      </div>
    </form>
  );
}

function SettingField({
  spec,
  prefix,
  register,
}: {
  spec: FieldSpec;
  prefix: string;
  register: ReturnType<typeof useForm<SiteSettingsFormValues>>["register"];
}) {
  const id = `${prefix}-${spec.name}`;

  return (
    <Field id={id} label={spec.label} hint={spec.hint} optional>
      <Input
        type={spec.type ?? "text"}
        placeholder={spec.placeholder}
        {...register(spec.name)}
      />
    </Field>
  );
}
