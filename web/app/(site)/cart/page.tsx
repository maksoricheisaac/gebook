import type { Metadata } from "next";

import { CartRecap } from "@/src/components/checkout/cart-recap";
import { CheckoutSteps } from "@/src/components/checkout/checkout-steps";
import { Container } from "@/src/components/layout/page-shell";
import { getCurrentUser } from "@/src/lib/server/auth";

export const metadata: Metadata = {
  title: "Vérifiez votre achat",
  robots: { index: false, follow: false },
};

/**
 * Étape 1 du tunnel d'achat — récapitulatif et format.
 *
 * Accessible sans connexion : un visiteur compose son panier avant de
 * s'identifier, et l'identification est l'étape 2 du tunnel, pas son préalable.
 */
export default async function CartPage() {
  const user = await getCurrentUser();

  return (
    <>
      <CheckoutSteps current="Récapitulatif" />
      <Container size="wide" className="pb-20">
        <CartRecap isAuthenticated={user !== null} />
      </Container>
    </>
  );
}
