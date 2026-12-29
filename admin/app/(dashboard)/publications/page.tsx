import type { Metadata } from "next";

import { PublicationBoard } from "@/src/components/admin/works/publication-board";

export const metadata: Metadata = {
  title: "Suivi des publications",
};

/**
 * « Suivi des publications » de l'espace éditeur.
 *
 * Aucun contrôle de rôle ici : la coquille `(dashboard)` exige déjà une session
 * et un accès au back-office, et RLS décide ensuite quelles œuvres cette
 * personne voit. Un auteur qui atteindrait cette page n'y trouverait que les
 * siennes.
 */
export default function PublicationsPage() {
  return <PublicationBoard />;
}
