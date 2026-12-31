import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { AuthLayout } from "@/src/components/auth/auth-layout";
import { CheckoutSteps } from "@/src/components/checkout/checkout-steps";
import { CartSummaryCard } from "@/src/components/checkout/cart-summary-card";
import { isCheckoutReturn } from "@/src/components/checkout/checkout-return";
import { RegisterForm } from "@/src/components/auth/register-form";
import { getCurrentUser, resolveDestination } from "@/src/lib/server/auth";
import { safeRedirectPath } from "@gebook/shared/domain/auth-shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Créer un compte",
  description: "Créez votre compte lecteur GeBook pour commander et suivre vos ouvrages.",
  robots: { index: false, follow: true },
};

export default async function RegisterPage(props: PageProps<"/register">) {
  const { redirect: redirectTo } = await props.searchParams;
  const redirectPath = safeRedirectPath(redirectTo);
  // Étape 2 bis du tunnel d'achat — voir la page de connexion.
  const inCheckout = isCheckoutReturn(redirectPath);

  const user = await getCurrentUser();
  if (user) {
    redirect(redirectPath ?? (await resolveDestination(user.roles)));
  }

  return (
    <AuthLayout
      aside="welcome"
      title={inCheckout ? "Créez votre compte" : "Créez votre compte lecteur."}
      description={
        inCheckout
          ? "Quelques informations suffisent pour acheter."
          : "Quelques informations suffisent. Le compte est gratuit et sans engagement."
      }
      banner={inCheckout ? <CheckoutSteps current="Identification" /> : undefined}
      asideContent={inCheckout ? <CartSummaryCard /> : undefined}
      footer={
        <p className="text-muted-foreground text-sm">
          {inCheckout ? "Déjà un compte ?" : "Vous avez déjà un compte ?"}{" "}
          <Link
            href={
              redirectPath
                ? `/login?redirect=${encodeURIComponent(redirectPath)}`
                : "/login"
            }
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            Se connecter
          </Link>
        </p>
      }
    >
      <RegisterForm redirectTo={redirectPath} inCheckout={inCheckout} />
    </AuthLayout>
  );
}
