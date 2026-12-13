import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { TwoFactorManager } from "@/src/components/admin/settings/two-factor-manager";
import { Button } from "@/src/components/ui/button";
import { requireUser } from "@/src/lib/server/auth";
import { getTwoFactorStatus } from "@/src/lib/server/two-factor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sécurité du compte · Administration GeBook",
};

/**
 * Parcours de configuration de la double authentification.
 *
 * Passe par `requireUser()` et non `requireAdminAccess()`, délibérément : c'est
 * ici que le layout `(admin)` renvoie un administrateur qui n'a pas encore
 * activé sa 2FA. Exiger l'accès complet au back-office reviendrait à exiger la
 * condition que cette page sert justement à remplir.
 */
export default async function AdminSecurityPage() {
  const [user, status] = await Promise.all([
    requireUser("/admin/securite"),
    getTwoFactorStatus(),
  ]);

  return (
    <>
      <AdminPageHeader
        title="Sécurité du compte"
        description={
          status.required
            ? "La double authentification est obligatoire pour accéder à l’administration."
            : "Renforcez l’accès à votre compte avec un second facteur."
        }
      />

      {/* `key` sur l'identifiant du compte : si une autre personne se connecte
          dans le même onglet, l'état local du composant (QR Code, codes de
          récupération affichés) ne doit surtout pas lui survivre. */}
      <TwoFactorManager key={user.id} status={status} />

      {!status.required && (
        <div className="mt-8 flex justify-end">
          <Button asChild variant="outline">
            <Link href="/admin">
              Retour à l’administration
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      )}
    </>
  );
}
