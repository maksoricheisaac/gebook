import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";

import { AuthLayout } from "@/src/components/auth/auth-layout";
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

export default async function LoginPage(props: PageProps<"/connexion">) {
  const { retour, mot_de_passe: motDePasse } = await props.searchParams;
  const retourPath = safeRedirectPath(retour);
  // Posé par `resetPasswordAction` : la réinitialisation n'ouvre aucune
  // session, il faut donc dire pourquoi on se retrouve ici à se reconnecter.
  const passwordChanged = motDePasse === "change";

  const user = await getCurrentUser();
  if (user) {
    redirect(retourPath ?? (await resolveDestination(user.roles)));
  }

  return (
    <AuthLayout
      title="Content de vous revoir."
      description="Connectez-vous pour retrouver vos commandes et poursuivre vos achats."
      footer={
        <p className="text-muted-foreground text-sm">
          Pas encore de compte ?{" "}
          <Link
            href={
              retourPath
                ? `/inscription?retour=${encodeURIComponent(retourPath)}`
                : "/inscription"
            }
            className="text-primary font-semibold underline-offset-4 hover:underline"
          >
            Créer un compte gratuit
          </Link>
        </p>
      }
    >
      {passwordChanged && (
        <div
          role="status"
          className="border-primary/30 bg-primary/5 mb-5 flex items-start gap-3 rounded-md border p-4"
        >
          <CheckCircle2 aria-hidden className="text-primary mt-0.5 size-5 shrink-0" />
          <p className="text-secondary text-sm leading-relaxed">
            Votre mot de passe a été changé. Connectez-vous avec le nouveau.
          </p>
        </div>
      )}

      <LoginForm retour={retourPath} />
    </AuthLayout>
  );
}
