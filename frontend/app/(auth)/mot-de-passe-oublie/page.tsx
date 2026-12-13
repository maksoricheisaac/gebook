import Link from "next/link";
import type { Metadata } from "next";

import { AuthLayout } from "@/src/components/auth/auth-layout";
import { ForgotPasswordForm } from "@/src/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié",
  description: "Recevez un lien pour choisir un nouveau mot de passe GeBook.",
  robots: { index: false, follow: false },
};

/**
 * Demande d'un lien de réinitialisation.
 *
 * Pas de redirection si quelqu'un est déjà connecté, contrairement à
 * `/connexion` : une personne connectée sur un appareil peut parfaitement
 * avoir oublié son mot de passe, et la renvoyer vers son tableau de bord
 * l'enverrait dans un mur. Le changement depuis un compte connecté, lui, vit
 * dans « Mon espace → Sécurité » et exige le mot de passe actuel.
 */
export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Mot de passe oublié ?"
      description="Indiquez l’adresse de votre compte : nous vous enverrons un lien pour en choisir un nouveau."
      footer={
        <p className="text-muted-foreground text-sm">
          Vous vous en souvenez ?{" "}
          <Link
            href="/connexion"
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            Retour à la connexion
          </Link>
        </p>
      }
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
