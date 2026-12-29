import type { Metadata } from "next";

import { ProfileManager } from "@/src/components/admin/settings/profile-manager";
import { requireAdminAccess } from "@/src/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mon profil",
};

export default async function AdminProfileSettingsPage() {
  const { user } = await requireAdminAccess();

  return <ProfileManager user={user} />;
}
