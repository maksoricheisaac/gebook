import type { Metadata } from "next";

import { TwoFactorManager } from "@/src/components/admin/settings/two-factor-manager";
import { requireAdminAccess } from "@/src/lib/server/auth";
import { getTwoFactorStatus } from "@/src/lib/server/two-factor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sécurité",
};

/**
 * Onglet « Sécurité » des paramètres.
 *
 * Distinct de `/securite`, qui vit hors de la coquille d'administration :
 * cette page-là est le passage obligé d'un administrateur qui n'a pas encore
 * activé sa double authentification, et elle doit rester atteignable sans
 * l'accès complet que cet onglet exige. Les deux montrent le même composant,
 * jamais le même parcours.
 */
export default async function AdminSecuritySettingsPage() {
  const [{ user }, status] = await Promise.all([
    requireAdminAccess(),
    getTwoFactorStatus(),
  ]);

  // `key` sur l'identifiant du compte : si une autre personne se connecte dans
  // le même onglet, l'état local du composant (QR Code, codes de récupération
  // affichés) ne doit surtout pas lui survivre.
  return <TwoFactorManager key={user.id} status={status} />;
}
