"use client";

import { useRef, useState } from "react";
import { Eye, FileWarning, Upload } from "lucide-react";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { FormError } from "@gebook/shared/ui/field";
import { EmptyState, Skeleton } from "@gebook/shared/ui/states";
import { formatFileSize, formatTypeLabel } from "@gebook/shared/utils/format";
import { ACCEPT_BY_FORMAT, useFormatManager } from "./use-format-manager";

/**
 * Taille maximale réellement acceptée par l'API pour un fichier d'œuvre.
 *
 * `MAX_WORK_FILE_UPLOAD_BYTES` vaut 200 Mo dans `AdminWorksController`. La
 * maquette annonce 50 Mo : afficher ce chiffre ferait refuser à l'écran des
 * fichiers que le serveur accepte. C'est la limite du serveur qui fait foi,
 * et l'écart est consigné dans `REFONTE_DESIGN_VALIDE.md`.
 */
const MAX_UPLOAD_LABEL = "200 Mo";

const LONG_DATE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * Onglet « Fichiers » de la fiche d'une œuvre.
 *
 * La maquette sépare les fichiers des prix, que `FormatManager` traitait dans
 * un même tableau. Ce composant n'ouvre aucune route nouvelle : il interroge
 * les mêmes formats et réutilise le même téléversement — seul le découpage à
 * l'écran change.
 *
 * Les formats physiques n'ont pas de fichier à déposer : ils sont montrés,
 * mais sans bouton, plutôt que masqués — leur absence de la liste ferait
 * croire à un oubli.
 */
export function WorkFiles({ workId }: { workId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const { formats, isLoading, uploadFile } = useFormatManager({
    workId,
    onCreated: () => undefined,
    onDeleted: () => undefined,
    onError: setError,
    onProgress: (formatId, fraction) =>
      setUploadProgress((progress) => {
        if (fraction === null) {
          const next = { ...progress };
          delete next[formatId];
          return next;
        }
        return { ...progress, [formatId]: fraction };
      }),
  });

  if (isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  const digital = formats?.filter((format) => format.deliveryType === "digital_download");

  return (
    <AdminPanel
      title="Fichiers"
      description={`Un fichier par format numérique, ${MAX_UPLOAD_LABEL} maximum.`}
    >
      <FormError message={error ?? undefined} />

      {!formats || formats.length === 0 ? (
        <EmptyState
          icon={FileWarning}
          title="Aucun format"
          description="Ajoutez d’abord un format dans « Formats et prix » : un fichier se dépose sur un format."
        />
      ) : (
        <ul className="divide-border divide-y">
          {formats.map((format) => {
            const fullFile = format.files.find((file) => file.fileType === "full");
            const progress = uploadProgress[format.id];
            const isPhysical = format.deliveryType !== "digital_download";

            return (
              <li
                key={format.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="type-field">{formatTypeLabel(format.formatType)}</p>

                  {isPhysical ? (
                    <p className="type-secondary mt-0.5">
                      Format livré physiquement — aucun fichier à déposer.
                    </p>
                  ) : fullFile ? (
                    <p className="type-secondary mt-0.5">
                      <span className="text-ink-700">
                        {fullFile.originalName ?? "Fichier sans nom"}
                      </span>
                      {" · "}
                      {formatFileSize(fullFile.fileSize)}
                      {" · déposé le "}
                      {LONG_DATE.format(new Date(fullFile.createdAt))}
                    </p>
                  ) : (
                    <p className="type-secondary text-destructive mt-0.5">
                      Aucun fichier — ce format ne peut pas être livré.
                    </p>
                  )}

                  {progress !== undefined && (
                    <div
                      className="bg-paper-200 rounded-field mt-2 h-1 w-48 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={Math.round(progress * 100)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Progression du téléversement"
                    >
                      <div
                        className="bg-leaf-600 h-full transition-[width] duration-[var(--duration-fast)]"
                        style={{ width: `${Math.round(progress * 100)}%` }}
                      />
                    </div>
                  )}
                </div>

                {!isPhysical && (
                  <div className="flex items-center gap-2">
                    {fullFile && <Badge variant="success">Vérifié</Badge>}

                    <input
                      ref={(el) => {
                        inputRefs.current[format.id] = el;
                      }}
                      type="file"
                      accept={ACCEPT_BY_FORMAT[format.formatType] ?? undefined}
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          uploadFile.mutate({ formatId: format.id, file });
                        }
                        event.target.value = "";
                      }}
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={progress !== undefined}
                      onClick={() => inputRefs.current[format.id]?.click()}
                    >
                      <Upload aria-hidden />
                      {fullFile ? "Remplacer" : "Déposer"}
                    </Button>

                    {fullFile && (
                      <Button asChild variant="ghost" size="sm">
                        <a
                          href={`/api/admin/works/${workId}/formats/${format.id}/files/${fullFile.id}/preview`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Eye aria-hidden />
                          <span className="sr-only">
                            Ouvrir le fichier de {formatTypeLabel(format.formatType)}
                          </span>
                        </a>
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {digital && digital.length > 0 && (
        <p className="type-secondary mt-4">
          {digital.filter((f) => !f.files.some((file) => file.fileType === "full"))
            .length === 0
            ? "Tous les formats numériques ont leur fichier."
            : "Un format numérique sans fichier ne peut pas être mis en vente."}
        </p>
      )}
    </AdminPanel>
  );
}
