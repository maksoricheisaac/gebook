import type { Metadata } from "next";

import { LegalPage, type LegalSection } from "@/src/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Politique de cookies",
  description: "Cookies déposés par GeBook, leur finalité et leur durée de conservation.",
  alternates: { canonical: "/cookies" },
};

/**
 * Reflète ce que le code pose réellement aujourd’hui (cookie de session
 * httpOnly, cookie de tenant actif) — pas une liste générique. Le panier
 * utilise `localStorage`, pas un cookie (voir `cart-provider.tsx`). Aucun
 * bandeau de consentement n’existe encore : cette page reste informative tant
 * qu’aucun cookie non essentiel (mesure d’audience, marketing) n’est posé.
 * Le widget Turnstile, une fois câblé, pose un cookie technique tiers
 * (Cloudflare) au moment de l’inscription ou de la connexion — à ajouter au
 * tableau ci-dessous s’il change.
 *
 * Absente du document validé, cette page reprend son gabarit juridique pour
 * rester cohérente avec ses voisines du pied de page.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "ce-que-nous-utilisons",
    title: "Ce que nous utilisons aujourd’hui",
    content: (
      <>
        <p>
          GeBook n’utilise aucun cookie de mesure d’audience ni de publicité. Seuls des
          cookies strictement nécessaires au fonctionnement du service sont déposés :
        </p>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-border border-b text-left">
              <th scope="col" className="py-2 pr-4">
                Cookie
              </th>
              <th scope="col" className="py-2 pr-4">
                Finalité
              </th>
              <th scope="col" className="py-2">
                Durée
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-border border-b">
              <td className="py-2 pr-4 font-mono text-xs">gebook_session</td>
              <td className="py-2 pr-4">
                Maintient votre connexion. Strictement nécessaire : sans lui, impossible
                de rester connecté d’une page à l’autre.
              </td>
              <td className="py-2">30 jours</td>
            </tr>
            <tr className="border-border border-b">
              <td className="py-2 pr-4 font-mono text-xs">gebook_active_tenant</td>
              <td className="py-2 pr-4">
                Retient l’espace éditorial actif lorsque vous gérez plusieurs espaces
                depuis le même compte.
              </td>
              <td className="py-2">Session</td>
            </tr>
          </tbody>
        </table>
      </>
    ),
  },
  {
    id: "le-panier",
    title: "Le panier",
    content: (
      <p>
        Le contenu de votre panier n’est pas stocké dans un cookie : il reste dans la
        mémoire locale de votre navigateur («&nbsp;localStorage&nbsp;»), propre à cet
        appareil, et n’est jamais transmis à nos serveurs avant la validation de la
        commande.
      </p>
    ),
  },
  {
    id: "cookies-tiers",
    title: "Cookies tiers",
    content: (
      <p>
        La protection anti-robot (Cloudflare Turnstile), affichée à l’inscription et à la
        connexion, peut déposer un cookie technique tiers le temps de la vérification.
        Elle ne sert à aucune finalité publicitaire.
      </p>
    ),
  },
  {
    id: "gestion",
    title: "Gestion",
    content: (
      <p>
        Les cookies strictement nécessaires ci-dessus ne peuvent pas être désactivés sans
        empêcher la connexion au service. Vous pouvez à tout moment les supprimer depuis
        les réglages de votre navigateur ; vous devrez alors vous reconnecter.
      </p>
    ),
  },
];

export default function CookiesPage() {
  return (
    <LegalPage
      title="Politique de cookies"
      effectiveDate="[date à renseigner]"
      sections={SECTIONS}
    />
  );
}
