"use client";

import { Check } from "lucide-react";

import { cn } from "@gebook/shared/utils/utils";

/**
 * Règles de composition du mot de passe, cochées pendant la frappe.
 *
 * Elles existent pour une raison précise : sans elles, la personne découvre
 * qu'il manquait un chiffre après l'envoi du formulaire — c'est-à-dire au pire
 * moment, un champ masqué déjà vidé.
 *
 * **C'est un confort, pas une validation.** L'API reste seule juge et ses
 * messages s'affichent normalement sous le champ ; rien ici n'empêche l'envoi.
 * Les schémas zod ne reproduisent pas non plus cette règle, et pour la même
 * raison : une politique écrite à deux endroits finit par diverger. Ici, seul
 * le *libellé* est dupliqué — pas la décision.
 *
 * Partagé par l'inscription, la création du premier superadministrateur et la
 * réinitialisation : trois formulaires qui annonçaient la même chose en trois
 * copies, dont rien ne garantissait qu'elles resteraient d'accord.
 */
const PASSWORD_RULES = [
  { label: "8 caractères minimum", test: (value: string) => value.length >= 8 },
  { label: "une majuscule", test: (value: string) => /[A-ZÀ-Þ]/.test(value) },
  { label: "une minuscule", test: (value: string) => /[a-zß-ÿ]/.test(value) },
  { label: "un chiffre", test: (value: string) => /\d/.test(value) },
];

export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="-mt-1 flex flex-wrap gap-x-4 gap-y-1.5">
      {PASSWORD_RULES.map((rule) => {
        const satisfied = rule.test(password);

        return (
          <li
            key={rule.label}
            className={cn(
              "flex items-center gap-1.5 text-xs transition-colors duration-[var(--duration-fast)]",
              satisfied ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Check
              aria-hidden
              className={cn("size-3.5 shrink-0", !satisfied && "opacity-35")}
              strokeWidth={3}
            />
            {rule.label}
            {/* La coche est décorative : l'état réel est dit en toutes lettres. */}
            <span className="sr-only">{satisfied ? " — validé" : " — manquant"}</span>
          </li>
        );
      })}
    </ul>
  );
}
