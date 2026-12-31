import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";

import { AuthLayout } from "@/src/components/auth/auth-layout";
import { CheckoutSteps } from "@/src/components/checkout/checkout-steps";
import { CartSummaryCard } from "@/src/components/checkout/cart-summary-card";
import { isCheckoutReturn } from "@/src/components/checkout/checkout-return";
import { LoginForm } from "@/src/components/auth/login-form";
import { getCurrentUser, resolveDestination } from "@/src/lib/server/auth";
import { safeRedirectPath } from "@gebook/shared/domain/auth-shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Accédez à vos commandes et à votre bibliothèque GeBook.",
  // Une page de connexion n'a rien à faire dans un index de recherche.
  robots: { index: false, follow: true },
};

export default async function LoginPage(props: PageProps<"/login">) {
  const { redirect: redirectTo, password: passwordNotice } = await props.searchParams;
  const redirectPath = safeRedirectPath(redirectTo);
  // Posé par `resetPasswordAction` : la réinitialisation n'ouvre aucune
  // session, il faut donc dire pourquoi on se retrouve ici à se reconnecter.
  const passwordChanged = passwordNotice === "changed";
  /*
   * Étape 2 du tunnel d'achat. La page de connexion est la même, mais elle
   * change de contexte : l'indicateur d'étapes et le récapitulatif de commande
   * remplacent les arguments génériques du compte, pour qu'on sache qu'un achat
   * est en cours et lequel.
   */
  const inCheckout = isCheckoutReturn(redirectPath);

  const user = await getCurrentUser();
  if (user) {
    redirect(redirectPath ?? (await resolveDestination(user.roles)));
  }

  return (
    <AuthLayout
      title={inCheckout ? "Connectez-vous" : "Content de vous revoir."}
      description={
        inCheckout
          ? "Votre livre sera rangé dans votre bibliothèque personnelle."
          : "Connectez-vous pour retrouver vos commandes et poursuivre vos achats."
      }
      banner={inCheckout ? <CheckoutSteps current="Identification" /> : undefined}
      asideContent={inCheckout ? <CartSummaryCard /> : undefined}
      footer={
        <p className="text-muted-foreground text-sm">
          {inCheckout ? "Première visite ?" : "Pas encore de compte ?"}{" "}
          <Link
            href={
              redirectPath
                ? `/register?redirect=${encodeURIComponent(redirectPath)}`
                : "/register"
            }
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            {inCheckout ? "Créer un compte" : "Créer un compte gratuit"}
          </Link>
        </p>
      }
    >
      {passwordChanged && (
        <div
          role="status"
          className="border-primary/30 bg-primary/5 mb-5 flex items-start gap-3 rounded-card border p-4"
        >
          <CheckCircle2 aria-hidden className="text-primary mt-0.5 size-5 shrink-0" />
          <p className="text-secondary text-sm leading-relaxed">
            Votre mot de passe a été changé. Connectez-vous avec le nouveau.
          </p>
        </div>
      )}

      <LoginForm redirectTo={redirectPath} inCheckout={inCheckout} />
    </AuthLayout>
  );
}
