"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpenCheck,
  Coins,
  ExternalLink,
  FileText,
  ListChecks,
  Tags,
  Undo2,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { AdminPageHeader, AdminPanel } from "@/src/components/admin/shell/admin-page";
import {
  AdminTabPanel,
  AdminTabs,
  useTabsId,
  type AdminTab,
} from "@/src/components/admin/shell/admin-tabs";
import { FormatManager } from "@/src/components/admin/works/format-manager";
import { PublicationTimeline } from "@/src/components/admin/works/publication-timeline";
import { WorkFicheForm } from "@/src/components/admin/works/work-editor";
import { WorkFiles } from "@/src/components/admin/works/work-files";
import { WorkSales } from "@/src/components/admin/works/work-sales";
import { WorkReviewPanel } from "@/src/components/admin/works/work-review-panel";
import { awaitsReviewDecision } from "@/src/components/admin/works/work-review";
import { BookPreview } from "@/src/components/preview/book-preview";
import { adminSpaceKind, SPACE_LABEL } from "@/src/components/admin/shell/admin-space";
import { useTenant } from "@/src/components/providers/tenant-provider";
import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { Skeleton } from "@gebook/shared/ui/states";
import type { AdminWork } from "@gebook/shared/domain/api-types";
import { canWithdrawFromReview } from "@gebook/shared/domain/work-publication";
import { WORK_STATUS_LABELS, workStatusTone } from "@gebook/shared/domain/work-status";

type TabKey = "suivi" | "fiche" | "formats" | "fichiers" | "ventes";

const TABS: readonly AdminTab<TabKey>[] = [
  { key: "suivi", label: "Suivi", icon: ListChecks },
  { key: "fiche", label: "Fiche", icon: BookOpenCheck },
  { key: "formats", label: "Formats et prix", icon: Tags },
  { key: "fichiers", label: "Fichiers", icon: FileText },
  { key: "ventes", label: "Ventes", icon: Coins },
];

/**
 * Détail d'une œuvre, en onglets.
 *
 * La maquette découpe cet écran en cinq onglets plutôt qu'en une seule page
 * qui déroulait couverture, informations et formats à la suite. Le découpage
 * n'est pas cosmétique : « Suivi » répond à la question qu'un auteur se pose
 * d'abord — où en est mon livre — sans l'obliger à traverser un formulaire.
 *
 * Les onglets sont un état local et non des routes : tout vient d'une seule
 * requête, et changer d'onglet ne doit pas perdre une saisie en cours.
 */
export function WorkDetail({
  workId,
  isPlatformAdmin,
}: {
  workId: string;
  isPlatformAdmin: boolean;
}) {
  const [tab, setTab] = useState<TabKey>("suivi");
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const tabsId = useTabsId();
  const queryClient = useQueryClient();
  const { role, activeTenant } = useTenant();
  /*
   * `isPlatformAdmin` vient du serveur (`requireAdminAccess`) : il n'est pas
   * dans le contexte client, et sans lui un administrateur plateforme était
   * pris pour un éditeur — le titre de l'onglet annonçait « Éditeur GeBook ».
   * Il ne change pas l'agrégation de ventes interrogée : un administrateur
   * plateforme lit les ventes de l'espace actif, comme un éditeur.
   */
  const space = adminSpaceKind(isPlatformAdmin, role, activeTenant?.tenantType ?? null);
  const isAuthorSpace = space === "author";

  const workQuery = useQuery({
    queryKey: ["admin", "works", workId],
    queryFn: () => adminFetch<AdminWork>(`/works/${workId}`),
  });
  const work = workQuery.data;

  const withdraw = useMutation({
    mutationFn: () =>
      adminFetch<AdminWork>(`/works/${workId}`, {
        method: "PATCH",
        body: { status: "draft" },
      }),
    onSuccess: async () => {
      setConfirmWithdraw(false);
      toast.success("Œuvre retirée de la relecture — elle est redevenue un brouillon.");
      await queryClient.invalidateQueries({ queryKey: ["admin", "works", workId] });
    },
    onError: (error: unknown) => toast.error(adminErrorMessage(error)),
  });

  useEffect(() => {
    if (work?.title && typeof document !== "undefined") {
      document.title = `${work.title} · ${SPACE_LABEL[space]} GeBook`;
    }
  }, [work?.title, space]);

  if (workQuery.isLoading || !work) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/oeuvres"
        className="text-muted-foreground hover:text-secondary inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {isAuthorSpace ? "Mes œuvres" : "Toutes les œuvres"}
      </Link>

      <AdminPageHeader
        title={work.title}
        description={`/livres/${work.slug}`}
        actions={
          <>
            <Badge variant={workStatusTone(work.status)}>
              {WORK_STATUS_LABELS[work.status]}
            </Badge>
            <BookPreview
              slug={work.slug}
              trigger={
                <Button type="button" variant="outline" size="sm">
                  <BookOpenCheck aria-hidden />
                  Prévisualiser
                </Button>
              }
            />
            {work.status === "published" && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/livres/${work.slug}`} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden />
                  Voir en ligne
                </Link>
              </Button>
            )}
          </>
        }
      />

      <AdminTabs
        tabs={TABS}
        active={tab}
        onChange={setTab}
        label="Sections de l’œuvre"
        idPrefix={tabsId}
      />

      {tab === "suivi" && (
        <AdminTabPanel tabKey="suivi" idPrefix={tabsId}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] lg:items-start">
            <AdminPanel
              title="Suivi de publication"
              description="Où en est cette œuvre, et ce qu’elle attend."
            >
              <PublicationTimeline
                status={work.status}
                createdAt={work.createdAt}
                publishedAt={work.publishedAt}
              />

              {/*
               * Pour l'administration, « Demander des corrections » du panneau de
               * décision fait déjà ce retrait, et le dit mieux. Deux boutons pour
               * la même transition laisseraient croire à deux effets.
               */}
              {!isPlatformAdmin && canWithdrawFromReview(work.status) && (
                <div className="border-border mt-6 border-t pt-5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmWithdraw(true)}
                  >
                    <Undo2 aria-hidden />
                    Retirer de la relecture
                  </Button>
                  <p className="type-secondary mt-2">
                    L’œuvre redevient un brouillon : vous pourrez la corriger, puis la
                    soumettre à nouveau.
                  </p>
                </div>
              )}
            </AdminPanel>

            <div className="space-y-6">
              {isPlatformAdmin && awaitsReviewDecision(work.status) && (
                <WorkReviewPanel work={work} />
              )}

              <AdminPanel title="Fiche">
                <dl className="space-y-3 text-sm">
                  <WorkFact label="Langue" value={work.language} />
                  <WorkFact
                    label="Pages"
                    value={work.pageCount === null ? null : String(work.pageCount)}
                  />
                  <WorkFact
                    label="Année"
                    value={
                      work.publicationYear === null ? null : String(work.publicationYear)
                    }
                  />
                  <WorkFact label="ISBN" value={work.isbn} />
                  <WorkFact label="Édition" value={work.edition} />
                </dl>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-4 -ml-2"
                  onClick={() => setTab("fiche")}
                >
                  Modifier la fiche
                </Button>
              </AdminPanel>
            </div>
          </div>
        </AdminTabPanel>
      )}

      {tab === "fiche" && (
        <AdminTabPanel tabKey="fiche" idPrefix={tabsId}>
          <WorkFicheForm workId={workId} />
        </AdminTabPanel>
      )}

      {tab === "formats" && (
        <AdminTabPanel tabKey="formats" idPrefix={tabsId}>
          <FormatManager workId={workId} />
        </AdminTabPanel>
      )}

      {tab === "fichiers" && (
        <AdminTabPanel tabKey="fichiers" idPrefix={tabsId}>
          <WorkFiles workId={workId} />
        </AdminTabPanel>
      )}

      {tab === "ventes" && (
        <AdminTabPanel tabKey="ventes" idPrefix={tabsId}>
          <WorkSales workId={workId} isAuthorSpace={isAuthorSpace} />
        </AdminTabPanel>
      )}

      <ConfirmDialog
        open={confirmWithdraw}
        onCancel={() => setConfirmWithdraw(false)}
        title="Retirer cette œuvre de la relecture ?"
        description="Elle redeviendra un brouillon et ne sera plus dans la file de relecture de GeBook. Vous pourrez la soumettre à nouveau."
        confirmLabel="Retirer de la relecture"
        isPending={withdraw.isPending}
        onConfirm={() => withdraw.mutate()}
      />
    </div>
  );
}

/** Une ligne du bloc « Fiche » — muette plutôt que vide quand rien n'est saisi. */
function WorkFact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={value ? "type-field text-right" : "type-secondary text-right"}>
        {value ?? "Non renseigné"}
      </dd>
    </div>
  );
}
