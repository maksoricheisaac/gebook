import Link from "next/link";
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

import { AuthLayout } from "@/src/components/auth/auth-layout";
import { ResetPasswordForm } from "@/src/components/auth/reset-password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nouveau mot de passe",
  description: "Choisissez un nouveau mot de passe pour votre compte GeBook.",
  robots: { index: false, follow: false },
};

/**
 * Page ouverte depuis le lien reçu par e-mail.
 *
 * Le jeton n'est pas vérifié ici : il ne sert qu'une fois, et le valider pour
 * afficher la page le consommerait avant même la saisie du nouveau mot de
 * passe. C'est l'envoi du formulaire qui tranche, et un jeton expiré s'affiche
 * alors comme une erreur au-dessus des champs.
 */
export default async function ResetPasswordPage(props: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await props.searchParams;

  if (!token) {
    return (
      <AuthLayout
        title="Lien incomplet"
        description="Ce lien ne contient pas de jeton de réinitialisation."
        footer={
          <p className="text-muted-foreground text-sm">
            <Link
              href="/mot-de-passe-oublie"
              className="text-primary font-semibold underline-offset-4 hover:underline"
            >
              Demander un nouveau lien
            </Link>
          </p>
        }
      >
        <p className="text-secondary text-sm leading-relaxed">
          Copiez le lien complet depuis votre e-mail, ou demandez-en un nouveau : ils sont
          valables une heure.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choisissez un nouveau mot de passe"
      description="Il remplacera immédiatement l’ancien sur tous vos appareils."
      footer={
        <p className="text-muted-foreground text-sm">
          Ce lien ne fonctionne plus ?{" "}
          <Link
            href="/mot-de-passe-oublie"
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            Demandez-en un nouveau
          </Link>
        </p>
      }
    >
      <div className="space-y-6">
        <div className="bg-muted mx-auto flex size-16 items-center justify-center rounded-full">
          <ShieldCheck aria-hidden className="text-accent-strong size-8" />
        </div>

        <ResetPasswordForm token={token} />
      </div>
    </AuthLayout>
  );
}
