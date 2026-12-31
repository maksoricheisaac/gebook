import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { AuthLayout } from "@/src/components/auth/auth-layout";
import { TotpLoginForm } from "@/src/components/auth/totp-login-form";
import { safeRedirectPath } from "@gebook/shared/domain/auth-shared";
import { PENDING_LOGIN_COOKIE_NAME } from "@/src/lib/shared/session-cookie";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vérification en deux étapes",
  description: "Saisissez le code affiché par votre application d’authentification.",
  robots: { index: false, follow: false },
};

/**
 * Dernière étape d'une connexion protégée par TOTP : le mot de passe est
 * vérifié, mais aucune session n'existe encore — seule la validation du code
 * en ouvrira une (voir `AuthService.verifyTotp()`).
 *
 * Contrairement à `/login/code`, aucune adresse e-mail ne figure dans
 * l'URL : le compte est identifié par le cookie de l'étape intermédiaire. Rien
 * n'est donc affiché ici qui désigne le compte concerné — et rien n'en fuit
 * dans l'historique du navigateur ni dans les journaux du serveur.
 */
export default async function TotpLoginPage(props: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const { redirect: redirectTo } = await props.searchParams;

  // Cette page n'a de sens qu'après une saisie de mot de passe réussie. Sans
  // cookie d'étape intermédiaire, il n'y a rien à vérifier — et surtout, rien
  // de ce qui serait saisi ici ne pourrait aboutir.
  const pending = (await cookies()).get(PENDING_LOGIN_COOKIE_NAME);
  if (!pending) {
    redirect("/login");
  }

  return (
    <AuthLayout
      title="Vérification en deux étapes"
      description="Ouvrez votre application d’authentification et saisissez le code à 6 chiffres affiché pour GeBook."
      footer={
        <p className="text-muted-foreground text-sm">
          Ce n’est pas vous qui tentez de vous connecter ? Changez votre mot de passe
          depuis{" "}
          <a
            href="/login"
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            la page de connexion
          </a>
          .
        </p>
      }
    >
      <div className="space-y-6">
        <div className="bg-muted mx-auto flex size-16 items-center justify-center rounded-full">
          <ShieldCheck aria-hidden className="text-accent-strong size-8" />
        </div>

        <TotpLoginForm redirectTo={safeRedirectPath(redirectTo)} />
      </div>
    </AuthLayout>
  );
}
