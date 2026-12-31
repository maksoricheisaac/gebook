"use client";

import { useRef, useState } from "react";
import { Eye, Plus, Trash2, Upload } from "lucide-react";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input, Select } from "@gebook/shared/ui/input";
import { Skeleton } from "@gebook/shared/ui/states";
import type { AdminWorkFormat as WorkFormat } from "@gebook/shared/domain/api-types";
import {
  deliveryTypeLabel,
  formatPrice,
  formatTypeLabel,
} from "@gebook/shared/utils/format";
import {
  ACCEPT_BY_FORMAT,
  EMPTY_FORMAT_DRAFT,
  FORMAT_TYPES,
  type NewWorkFormatDraft,
  useFormatManager,
} from "./use-format-manager";

/**
 * Formats d'une œuvre : prix, disponibilité et fichier.
 *
 * C'est l'écran qui traduit la règle métier centrale du projet. Il gagne ici
 * deux choses qui lui manquaient : la disponibilité est une vraie case à cocher
 * étiquetée — c'était un texte cliquable dont rien n'indiquait qu'il était
 * interactif — et la suppression passe par une confirmation nommée plutôt que
 * par `window.confirm`.
 */
export function FormatManager({ workId }: { workId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<WorkFormat | null>(null);
  const [newFormat, setNewFormat] = useState<NewWorkFormatDraft>(EMPTY_FORMAT_DRAFT);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});

  const {
    formats,
    isLoading,
    createFormat,
    updateStock,
    deleteFormat,
    toggleAvailable,
    uploadFile,
  } = useFormatManager({
    workId,
    onCreated: () => setNewFormat(EMPTY_FORMAT_DRAFT),
    onDeleted: () => setToDelete(null),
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

  return (
    <AdminPanel
      title="Formats et prix"
      description="Une œuvre peut être vendue dans plusieurs formats, chacun avec son prix et son mode de remise."
    >
      <div className="space-y-5">
        <FormError message={error ?? undefined} />

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : formats?.length === 0 ? (
          /* Le filet discontinu a quitté le système en phase 2 : une liste
             vide est une réponse, pas un emplacement vacant. */
          <p className="border-border text-muted-foreground rounded-card border px-4 py-8 text-center text-sm">
            Aucun format pour le moment. Cette œuvre ne peut pas être commandée tant
            qu’aucun format n’est ajouté.
          </p>
        ) : (
          <ul className="divide-border border-border divide-y rounded-card border">
            {formats?.map((format) => (
              <li
                key={format.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4"
              >
                <div className="min-w-40 flex-1">
                  <p className="text-secondary text-sm font-semibold">
                    {format.label ?? formatTypeLabel(format.formatType)}
                  </p>
                  <p className="type-secondary">
                    {/*
                     * Le type n'est rappelé que si le titre affiche autre
                     * chose : sans ce test, un format sans libellé propre se
                     * lisait « Numérique / Numérique · Téléchargement ».
                     */}
                    {format.label
                      ? `${formatTypeLabel(format.formatType)} · ${deliveryTypeLabel(format.deliveryType)}`
                      : deliveryTypeLabel(format.deliveryType)}
                  </p>
                </div>

                <p className="text-secondary tnum w-28 text-sm font-semibold">
                  {formatPrice(format.price)}
                </p>

                {/* Case à cocher étiquetée : l'ancien texte « Disponible »
                    cliquable n'avait aucune affordance et n'était pas
                    atteignable au clavier. */}
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={format.isAvailable}
                    disabled={toggleAvailable.isPending}
                    onChange={() => toggleAvailable.mutate(format)}
                    className="accent-primary size-4 cursor-pointer"
                  />
                  <Badge variant={format.isAvailable ? "success" : "neutral"}>
                    {format.isAvailable ? "En vente" : "Retiré"}
                  </Badge>
                </label>

                {format.deliveryType === "physical_delivery" && (
                  <div className="flex items-center gap-3 text-sm">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={format.unlimitedStock}
                        disabled={updateStock.isPending}
                        onChange={(event) =>
                          updateStock.mutate({
                            formatId: format.id,
                            unlimitedStock: event.target.checked,
                          })
                        }
                        className="accent-primary size-4 cursor-pointer"
                      />
                      Illimité
                    </label>
                    {!format.unlimitedStock && (
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        className="h-9 w-20"
                        placeholder="Stock"
                        aria-label={`Stock du format ${formatTypeLabel(format.formatType)}`}
                        value={
                          stockDrafts[format.id] ??
                          (format.stockQuantity != null
                            ? String(format.stockQuantity)
                            : "")
                        }
                        onChange={(event) =>
                          setStockDrafts((drafts) => ({
                            ...drafts,
                            [format.id]: event.target.value,
                          }))
                        }
                        onBlur={(event) => {
                          const raw = event.target.value.trim();
                          if (raw === "") return;
                          updateStock.mutate({
                            formatId: format.id,
                            stockQuantity: Number(raw),
                          });
                          setStockDrafts((drafts) => {
                            const next = { ...drafts };
                            delete next[format.id];
                            return next;
                          });
                        }}
                      />
                    )}
                  </div>
                )}

                {format.deliveryType !== "physical_delivery" && (
                  <>
                    {(() => {
                      const fullFile = format.files.find((f) => f.fileType === "full");
                      return (
                        <>
                          <input
                            ref={(el) => {
                              fileInputRefs.current[format.id] = el;
                            }}
                            type="file"
                            accept={ACCEPT_BY_FORMAT[format.formatType]}
                            className="hidden"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) {
                                uploadFile.mutate({
                                  formatId: format.id,
                                  file,
                                });
                              }
                              event.target.value = "";
                            }}
                          />

                          {uploadProgress[format.id] !== undefined ? (
                            // Progression réelle de l'envoi (`uploadWithProgress`,
                            // XMLHttpRequest) : un fichier de plusieurs dizaines de
                            // Mo peut prendre du temps, un simple spinner ne dit pas
                            // si l'envoi avance ou s'est figé.
                            <div className="w-36">
                              <div className="bg-muted h-2 overflow-hidden rounded-full">
                                <div
                                  className="bg-primary h-full rounded-full transition-[width]"
                                  style={{
                                    width: `${Math.round(uploadProgress[format.id] * 100)}%`,
                                  }}
                                />
                              </div>
                              <p className="type-secondary mt-1">
                                {Math.round(uploadProgress[format.id] * 100)}%
                              </p>
                            </div>
                          ) : (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => fileInputRefs.current[format.id]?.click()}
                              >
                                <Upload aria-hidden />
                                {fullFile ? "Remplacer" : "Fichier"}
                                <span className="sr-only">
                                  {" "}
                                  du format {formatTypeLabel(format.formatType)}
                                </span>
                              </Button>

                              {fullFile && (
                                <Button asChild variant="ghost" size="sm">
                                  <a
                                    href={`/api/admin/works/${workId}/formats/${format.id}/files/${fullFile.id}/preview`}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    <Eye aria-hidden />
                                    Aperçu
                                  </a>
                                </Button>
                              )}
                            </>
                          )}

                          {/* L'extrait/aperçu se génère automatiquement depuis ce
                              fichier complet (Book Preview Sandbox) — plus besoin
                              de téléverser un second fichier séparé. */}
                          {fullFile && <PreviewStatusBadge format={format} />}
                        </>
                      );
                    })()}
                  </>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive-muted ml-auto"
                  onClick={() => setToDelete(format)}
                >
                  <Trash2 aria-hidden />
                  <span className="sr-only">
                    Supprimer le format {formatTypeLabel(format.formatType)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            createFormat.mutate(newFormat);
          }}
          /* Encart de saisie : le fond alterné dit « zone à remplir » sans
             recourir au filet discontinu que le système a retiré. */
          className="border-border bg-surface-alt rounded-card flex flex-wrap items-end gap-4 border p-4"
        >
          <Field id="new-format-type" label="Format" className="w-40">
            <Select
              value={newFormat.formatType}
              onChange={(event) =>
                setNewFormat((current) => ({
                  ...current,
                  formatType: event.target.value as typeof current.formatType,
                }))
              }
            >
              {FORMAT_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field id="new-format-price" label="Prix (FCFA)" required className="w-40">
            <Input
              inputMode="decimal"
              placeholder="5000"
              value={newFormat.price}
              onChange={(event) =>
                setNewFormat((current) => ({
                  ...current,
                  price: event.target.value,
                }))
              }
            />
          </Field>

          {newFormat.formatType === "paper" && (
            <>
              <label className="flex h-10 cursor-pointer items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={newFormat.unlimitedStock}
                  onChange={(event) =>
                    setNewFormat((current) => ({
                      ...current,
                      unlimitedStock: event.target.checked,
                    }))
                  }
                  className="accent-primary size-4 cursor-pointer"
                />
                Stock illimité
              </label>

              {!newFormat.unlimitedStock && (
                <Field id="new-format-stock" label="Stock" className="w-28">
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={newFormat.stockQuantity}
                    onChange={(event) =>
                      setNewFormat((current) => ({
                        ...current,
                        stockQuantity: event.target.value,
                      }))
                    }
                  />
                </Field>
              )}
            </>
          )}

          <Button type="submit" isLoading={createFormat.isPending}>
            {!createFormat.isPending && <Plus aria-hidden />}
            Ajouter le format
          </Button>
        </form>
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer ce format ?"
        description={
          toDelete
            ? `Le format ${formatTypeLabel(toDelete.formatType)} à ${formatPrice(toDelete.price)} ne sera plus proposé à la vente. Les commandes déjà passées ne sont pas modifiées, et les lecteurs qui l’ont acheté gardent leur accès. Recréer un format ${formatTypeLabel(toDelete.formatType)} sur cette œuvre le remettra en vente.`
            : ""
        }
        confirmLabel="Supprimer le format"
        isPending={deleteFormat.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteFormat.mutate(toDelete.id)}
      />
    </AdminPanel>
  );
}

/** État de la génération des pages d'aperçu (Book Preview Sandbox), générées
 * automatiquement depuis le fichier complet — rien à déclencher à la main. */
function PreviewStatusBadge({ format }: { format: WorkFormat }) {
  if (format.previewStatus === "ready") {
    return (
      <Badge variant="success">
        Aperçu prêt ({format.previewPageCount ?? 0} page
        {(format.previewPageCount ?? 0) > 1 ? "s" : ""})
      </Badge>
    );
  }
  if (format.previewStatus === "pending") {
    return <Badge variant="warning">Aperçu en préparation…</Badge>;
  }
  if (format.previewStatus === "failed") {
    return <Badge variant="danger">Aperçu indisponible</Badge>;
  }
  return null;
}
