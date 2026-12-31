"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Undo2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type { AdminWork } from "@gebook/shared/domain/api-types";
import { Button } from "@gebook/shared/ui/button";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { Textarea } from "@gebook/shared/ui/input";
import {
  canPublishAfterReview,
  EMPTY_REVIEW_CHECKS,
  isUsableRejectionReason,
  REVIEW_CHECKS,
  type ReviewCheckKey,
} from "./work-review";

/**
 * Décision de relecture — écran « Œuvre — relecture » du document validé.
 *
 * Réservé à l'administration de la plateforme : `assertAllowedStatus` côté API
 * refuse ces transitions à un auteur et à un éditeur. Masquer le panneau ne
 * protège rien par lui-même — c'est le guard qui protège — mais éviter de
 * montrer un bouton qui répondrait 403.
 *
 * Les trois décisions du document sont distinctes **dans le modèle**, et pas
 * seulement à l'écran :
 *
 * - publier fait passer l'œuvre en `published`, donc en visibilité publique
 *   (`resolveVisibility`). Aucun e-mail n’est envoyé : `AdminWorksService`
 *   ne notifie l’auteur que pour `submitted`, `approved` et `rejected`
 *   (tâche B23) ;
 * - demander des corrections la ramène en `draft`, où son auteur peut la
 *   reprendre ; l'API n'envoie aucun message pour ce statut, et l'écran le
 *   dit plutôt que de laisser croire à une notification ;
 * - refuser la met en `rejected` avec un motif obligatoire, que
 *   `sendWorkRejected` transmet à l'auteur par e-mail.
 */
export function WorkReviewPanel({ work }: { work: AdminWork }) {
  const queryClient = useQueryClient();
  const [checks, setChecks] = useState(EMPTY_REVIEW_CHECKS);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState<"publish" | "corrections" | null>(null);

  const decide = useMutation({
    mutationFn: (body: { status: string; statusReason?: string }) =>
      adminFetch<AdminWork>(`/works/${work.id}`, { method: "PATCH", body }),
    onSuccess: async (updated) => {
      setConfirm(null);
      toast.success(
        updated.status === "published"
          ? `« ${updated.title} » est en vente.`
          : updated.status === "rejected"
            ? "Œuvre refusée — l’auteur reçoit le motif par e-mail."
            : "Œuvre renvoyée en brouillon.",
      );
      await queryClient.invalidateQueries({ queryKey: ["admin", "works"] });
    },
    onError: (error: unknown) => {
      setConfirm(null);
      toast.error(adminErrorMessage(error));
    },
  });

  const publishable = canPublishAfterReview(checks);
  const rejectable = isUsableRejectionReason(reason);

  function toggle(key: ReviewCheckKey, checked: boolean): void {
    setChecks((previous) => ({ ...previous, [key]: checked }));
  }

  return (
    <>
      <AdminPanel
        title="Décision"
        description="Cette œuvre attend une décision de la plateforme."
      >
        <ul className="space-y-2.5">
          {REVIEW_CHECKS.map((check) => (
            <li key={check.key}>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={checks[check.key]}
                  onChange={(event) => toggle(check.key, event.target.checked)}
                  className="accent-primary size-4 cursor-pointer"
                />
                {check.label}
              </label>
            </li>
          ))}
        </ul>
        <p className="type-secondary mt-2">
          Ces quatre points ne sont enregistrés nulle part : ils ne font que retenir la
          publication tant qu’ils ne sont pas faits.
        </p>

        <div className="border-border mt-5 space-y-2.5 border-t pt-5">
          <Button
            type="button"
            className="w-full"
            disabled={!publishable || decide.isPending}
            onClick={() => setConfirm("publish")}
          >
            <CheckCircle2 aria-hidden />
            Publier l’œuvre
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={decide.isPending}
            onClick={() => setConfirm("corrections")}
          >
            <Undo2 aria-hidden />
            Demander des corrections
          </Button>
        </div>
      </AdminPanel>

      <AdminPanel
        title="Message à l’auteur"
        description="Obligatoire pour refuser : ce texte lui est envoyé par e-mail."
      >
        <Textarea
          rows={4}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Précisez les corrections attendues ou le motif du refus."
          aria-label="Motif du refus"
          maxLength={2000}
        />
        <Button
          type="button"
          variant="destructive"
          className="mt-3 w-full"
          disabled={!rejectable || decide.isPending}
          onClick={() =>
            decide.mutate({ status: "rejected", statusReason: reason.trim() })
          }
        >
          <XCircle aria-hidden />
          Refuser
        </Button>
        {!rejectable && (
          <p className="type-secondary mt-2">
            Un refus part avec son motif : écrivez-le avant d’envoyer.
          </p>
        )}
      </AdminPanel>

      <ConfirmDialog
        open={confirm === "publish"}
        title="Publier cette œuvre ?"
        description={`« ${work.title} » passera en visibilité publique et apparaîtra au catalogue. Son auteur n’en est pas averti : l’API n’envoie aucun message pour une mise en vente.`}
        confirmLabel="Publier"
        isPending={decide.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => decide.mutate({ status: "published" })}
      />

      <ConfirmDialog
        open={confirm === "corrections"}
        title="Renvoyer cette œuvre en brouillon ?"
        description="Son auteur pourra la reprendre et la soumettre à nouveau. Aucun e-mail n’est envoyé pour ce changement : pour lui écrire, utilisez le refus et son motif."
        confirmLabel="Renvoyer en brouillon"
        isPending={decide.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => decide.mutate({ status: "draft" })}
      />
    </>
  );
}
