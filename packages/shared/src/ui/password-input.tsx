"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { Input } from "@gebook/shared/ui/input";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Champ de mot de passe avec bascule d'affichage.
 *
 * Le bouton « afficher » réduit réellement les échecs de connexion : sur mobile
 * surtout, une saisie masquée qu'on ne peut pas relire se termine en erreur
 * d'identifiants sans que l'utilisateur comprenne d'où elle vient.
 *
 * C'est un vrai `<button>` placé après le champ dans l'ordre du DOM : il est donc
 * atteignable au clavier, et `aria-pressed` annonce l'état courant plutôt que de
 * laisser deviner ce que fait l'œil barré.
 */
export function PasswordInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type">) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={isVisible ? "text" : "password"}
        className={cn("pr-12", className)}
      />
      <button
        type="button"
        onClick={() => setIsVisible((visible) => !visible)}
        aria-label={isVisible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        aria-pressed={isVisible}
        /* `size-11` au téléphone : une pastille de 36 px dans un champ de mot
           de passe est exactement ce qu'on rate en voulant vérifier sa saisie.
           Elle reprend sa taille dès qu'il y a une souris. */
        className="text-muted-foreground hover:text-secondary absolute top-1/2 right-1 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-field transition-colors duration-[var(--duration-fast)] sm:size-9"
      >
        {isVisible ? (
          <EyeOff aria-hidden className="size-4" />
        ) : (
          <Eye aria-hidden className="size-4" />
        )}
      </button>
    </div>
  );
}
