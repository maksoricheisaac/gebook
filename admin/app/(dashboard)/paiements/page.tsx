import type { Metadata } from "next";

import { AdminPageHeader } from "@/src/components/admin/shell/admin-page";
import { PaymentProvidersManager } from "@/src/components/admin/payments/payment-providers-manager";
import { requireRole } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Prestataires de paiement",
};

export default async function AdminPaymentsSettingsPage() {
  await requireRole(["admin"], "/paiements");

  return (
    <>
      <AdminPageHeader
        title="Prestataires de paiement"
        description="Un prestataire désactivé disparaît aussitôt du parcours d’achat. Les secrets vivent uniquement dans la configuration serveur — cette page ne fait que refléter leur présence, jamais leur valeur."
      />
      <PaymentProvidersManager />
    </>
  );
}
