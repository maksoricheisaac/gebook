"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Link as LinkIcon, Share2 } from "lucide-react";

import { Button } from "@gebook/shared/ui/button";

/**
 * Bouton de partage d'une page publique (auteur, espace…) — brief §3 :
 * l'objectif est qu'un auteur puisse copier son lien GeBook et le diffuser à
 * son audience, WhatsApp en tête sur mobile.
 *
 * `navigator.share` couvre nativement WhatsApp et les autres applications
 * installées sur mobile — c'est la voie prioritaire. Un navigateur de bureau
 * qui ne l'expose pas retombe sur la copie du lien, jamais une impasse.
 */
export function ShareButton({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Partage annulé par la personne : rien à faire, pas une erreur.
        return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papiers indisponible (contexte non sécurisé, permission
      // refusée) : le lien reste visible et sélectionnable par la personne.
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleShare}>
      {copied ? <Check aria-hidden /> : <Share2 aria-hidden />}
      {copied ? "Lien copié" : "Partager"}
    </Button>
  );
}

/*
 * L'origine ne peut pas être lue pendant le rendu : le serveur ne la connaît
 * pas, et lire `window` directement produisait deux `href` différents entre le
 * HTML envoyé et l'hydratation. React signalait l'écart et conservait
 * l'attribut du serveur — soit un lien WhatsApp sans adresse.
 *
 * `useSyncExternalStore` donne exactement les deux instantanés attendus : une
 * chaîne vide côté serveur et au premier rendu client, l'origine réelle
 * ensuite. L'origine ne changeant jamais, l'abonnement ne notifie rien.
 */
const noop = () => () => {};
function useClientOrigin(): string {
  return useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
}

/** Lien direct « Partager sur WhatsApp », affiché à côté du bouton générique
 * ci-dessus — WhatsApp étant explicitement le canal prioritaire visé (brief §3). */
export function WhatsAppShareLink({ title, path }: { title: string; path: string }) {
  const origin = useClientOrigin();

  /*
   * Sans origine, le message partagé ne contiendrait qu'un chemin relatif,
   * inexploitable dans WhatsApp. Le lien n'apparaît donc qu'une fois l'adresse
   * complète connue, plutôt que d'exister sans mener nulle part.
   */
  if (origin === "") return null;

  const text = encodeURIComponent(`${title} — ${origin}${path}`);
  return (
    <Button asChild type="button" variant="ghost" size="sm">
      <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noreferrer">
        <LinkIcon aria-hidden />
        WhatsApp
      </a>
    </Button>
  );
}
