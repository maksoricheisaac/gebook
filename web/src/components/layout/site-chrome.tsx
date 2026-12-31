import { QueryProvider } from "@/src/components/providers/query-provider";
import { MobileBottomNav } from "@/src/components/layout/mobile-bottom-nav";
import { SiteFooter } from "@/src/components/layout/site-footer";
import { SiteHeader } from "@/src/components/layout/site-header";
import { Toaster } from "@gebook/shared/ui/sonner";

/**
 * En-tête, pied de page et fournisseurs du site public.
 *
 * Le panier, lui, est monté dans `app/layout.tsx` : le tunnel d'achat traverse
 * les groupes de routes — l'identification vit dans `(auth)`, qui n'a pas ce
 * chrome — et le récapitulatif de commande doit y rester lisible.
 *
 * Extrait de `app/(site)/layout.tsx` parce que la page 404 de la racine en a
 * besoin elle aussi : une URL inconnue n'entre dans aucun groupe de routes, et
 * le document validé montre pourtant cet écran avec le chrome habituel. Sans
 * cette extraction, il faudrait recopier l'arbre — et le laisser diverger.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <SiteHeader />
      <main id="contenu" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter />
      <MobileBottomNav />
      {/*
       * Réserve de fin de page, sur mobile uniquement : la barre basse est
       * `fixed`, donc elle ne pousse rien. Sans ce cale, elle recouvrirait les
       * dernières lignes du pied de page et les liens juridiques seraient
       * inatteignables au doigt. La hauteur suit la zone de sécurité du
       * téléphone, comme la barre elle-même.
       */}
      <div
        aria-hidden
        className="md:hidden"
        style={{ height: "calc(3.5rem + env(safe-area-inset-bottom))" }}
      />
      <Toaster position="top-right" richColors closeButton />
    </QueryProvider>
  );
}
