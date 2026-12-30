import type { Metadata } from "next";
import { WorkWizard } from "@/src/components/admin/works/work-wizard";

export const metadata: Metadata = {
  title: "Nouvelle œuvre",
};

export default function AdminWorkCreatePage() {
  return <WorkWizard />;
}
