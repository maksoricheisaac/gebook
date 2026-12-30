import type { Metadata } from "next";
import { WorkDetail } from "@/src/components/admin/works/work-detail";

export const metadata: Metadata = {
  title: "Œuvre",
};

export default async function AdminWorkDetailPage(props: PageProps<"/oeuvres/[id]">) {
  const { id } = await props.params;

  return <WorkDetail workId={id} />;
}
