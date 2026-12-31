import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

import { AuthLayout } from "@/src/components/auth/auth-layout";
import { LoginForm } from "@/src/components/auth/login-form";
import { getCurrentUser } from "@/src/lib/server/auth";
import { safeRedirectPath } from "@gebook/shared/domain/auth-shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Accès réservé à l'administration de la plateforme GeBook.",
  robots: { index: false, follow: false },
};

/**
 * Connexion au back-office — page propre à `admin.gebook.org`.
 *
 * Trois différences assumées avec la connexion du site public :
 *
 * 1. Aucun lien d'inscription. On ne devient pas administrateur en s'inscrivant :
 *    le premier compte vient du seed, les suivants d'une invitation depuis
 *    l'équipe (`/team`).
 * 2. La session ouverte ici est cloisonnée à cet hôte — cookie
 *    `gebook_admin_session`, distinct de celui du site public (voir
 *    `src/lib/shared/session-cookie.ts`). Se connecter ici ne connecte donc
 *    pas au site public, et réciproquement.
 * 3. Un compte sans droit d'administration peut s'authentifier ici — c'est le
 *    même annuaire d'utilisateurs — mais n'ira pas plus loin :
 *    `requireAdminAccess()` dans `(dashboard)/layout.tsx` le renverra, et
 *    l'API refusera chacun de ses appels. Le message reste volontairement
 *    neutre : il ne révèle pas si l'adresse existe ni si elle est administratrice.
 */
export default async function AdminLoginPage(props: PageProps<"/login">) {
  const { redirectTo, password: passwordNotice } = await props.searchParams;
  const redirectPath = safeRedirectPath(redirectTo);
  // Posé par `resetPasswordAction` : la réinitialisation n'ouvre aucune session.
  const passwordChanged = passwordNotice === "changed";

  // Déjà connecté : inutile de redemander. Le tableau de bord vérifiera les
  // droits réels — cette redirection n'est qu'un confort, jamais un contrôle.
  const user = await getCurrentUser();
  if (user) {
    redirect(redirectPath ?? "/");
  }

  return (
    <AuthLayout
      title="Administration GeBook"
      description="Cet espace est réservé à l'équipe de la plateforme. Connectez-vous avec votre compte administrateur."
      footer={
        <p className="text-muted-foreground text-sm">
          Vous cherchez votre bibliothèque ou vos commandes ?{" "}
          <Link
            href="https://gebook.org"
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            Retour sur gebook.org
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

      <LoginForm redirectTo={redirectPath} />
    </AuthLayout>
  );
}
