"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { AdminPanel } from "@/src/components/admin/shell/admin-page";
import { CoverCropperDialog } from "@/src/components/admin/works/cover-cropper-dialog";
import {
  blockingSteps,
  canSubmitForReview,
  DESCRIPTION_MAX_ADVISED,
  DESCRIPTION_MIN_ADVISED,
  WIZARD_STEPS,
  wizardIssues,
} from "@/src/components/admin/works/work-wizard.schema";
import {
  useWorkWizard,
  type WizardInfos,
  type WizardTexts,
} from "@/src/components/admin/works/use-work-wizard";
import { RichTextEditor } from "@/src/components/ui/rich-text-editor";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input, Select, Textarea } from "@gebook/shared/ui/input";
import { resolveAssetUrl } from "@gebook/shared/utils/assets";
import { formatFileSize, formatTypeLabel } from "@gebook/shared/utils/format";
import { slugify } from "@gebook/shared/utils/slugify";
import { cn } from "@gebook/shared/utils/utils";

const EMPTY_INFOS: WizardInfos = {
  title: "",
  subtitle: "",
  pageCount: "",
  isbn: "",
  publicationYear: "",
};

const EMPTY_TEXTS: WizardTexts = { shortDescription: "", description: "" };

const FORMAT_CHOICES = [
  { formatType: "pdf", deliveryType: "digital_download" },
  { formatType: "paper", deliveryType: "physical_delivery" },
] as const;

const TIME = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

/**
 * Assistant de création d'une œuvre, en neuf étapes.
 *
 * Le brouillon n'est créé en base qu'une fois le titre et l'auteur connus —
 * `CreateWorkDto` exige `authorId`, que le document demande à la troisième
 * étape. Jusque-là l'assistant annonce franchement que rien n'est encore
 * enregistré, plutôt que d'afficher l'heure d'une sauvegarde imaginaire.
 *
 * Chaque étape écrit pour de bon : « Continuer » déclenche l'appel
 * correspondant, et l'heure affichée est celle de la dernière réponse reçue.
 */
export function WorkWizard() {
  const router = useRouter();
  /*
   * Le brouillon créé est inscrit dans l'URL. Sans cela, un rafraîchissement
   * de page laissait en base une œuvre que l'assistant ne retrouvait plus :
   * l'auteur repartait de zéro et abandonnait un brouillon orphelin.
   */
  const resumedWorkId = useSearchParams().get("brouillon");
  const [index, setIndex] = useState(0);
  const [hydrated, setHydrated] = useState(resumedWorkId === null);
  const [infos, setInfos] = useState<WizardInfos>(EMPTY_INFOS);
  const [texts, setTexts] = useState<WizardTexts>(EMPTY_TEXTS);
  const [authorId, setAuthorId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [rightsAccepted, setRightsAccepted] = useState(false);
  const [coverSourceUrl, setCoverSourceUrl] = useState<string | null>(null);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const coverInputRef = useRef<HTMLInputElement>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const wizard = useWorkWizard(resumedWorkId);
  const step = WIZARD_STEPS[index];

  const work = wizard.work;
  /*
   * Reprise d'un brouillon : les champs sont remplis pendant le rendu, et non
   * dans un effet. React admet cet ajustement d'état en cours de rendu, et il
   * évite le passage visible où l'assistant afficherait des champs vides
   * au-dessus d'un titre déjà connu. Une seule fois, gardée par `hydrated`.
   */
  if (!hydrated && work) {
    const fr = work.translations.find((translation) => translation.locale === "fr");
    setInfos({
      title: fr?.title ?? work.title,
      subtitle: fr?.subtitle ?? work.subtitle ?? "",
      pageCount: work.pageCount === null ? "" : String(work.pageCount),
      isbn: work.isbn ?? "",
      publicationYear: work.publicationYear === null ? "" : String(work.publicationYear),
    });
    setTexts({
      shortDescription: fr?.shortDescription ?? "",
      description: fr?.description ?? "",
    });
    setAuthorId(work.authorId);
    setCategoryId(work.categoryId ?? "");
    setHydrated(true);
  }

  const workId = wizard.workId;
  useEffect(() => {
    if (workId !== null && resumedWorkId !== workId) {
      router.replace(`/oeuvres/nouvelle?brouillon=${workId}`);
    }
  }, [workId, resumedWorkId, router]);

  const issues = wizardIssues({
    title: infos.title,
    authorId,
    categoryId,
    shortDescription: texts.shortDescription,
    description: texts.description,
    coverPath: wizard.work?.coverPath ?? null,
    formats: wizard.formats.map((format) => ({
      id: format.id,
      formatType: formatTypeLabel(format.formatType),
      price: format.price,
      isDigital: format.deliveryType === "digital_download",
      hasFile: format.files.some((file) => file.fileType === "full"),
    })),
  });
  const blocking = blockingSteps(issues);
  const blockingIssues = issues.filter((issue) => issue.blocking);

  const closeCoverCropper = (): void => {
    if (coverSourceUrl) {
      URL.revokeObjectURL(coverSourceUrl);
    }
    setCoverSourceUrl(null);
  };

  const persist = (): Promise<unknown> =>
    wizard.save.mutateAsync({
      infos,
      texts,
      authorId,
      categoryId,
      slug: slugify(infos.title) || "oeuvre-sans-titre",
    });

  const goNext = async (): Promise<void> => {
    await persist().catch(() => undefined);
    setIndex((current) => Math.min(current + 1, WIZARD_STEPS.length - 1));
  };

  const submit = async (): Promise<void> => {
    await wizard.submitForReview.mutateAsync(wizard.formats.map((f) => f.id));
    toast.success("Œuvre soumise à la relecture de GeBook.");
    router.push(wizard.workId ? `/oeuvres/${wizard.workId}` : "/oeuvres");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/oeuvres"
            className="text-muted-foreground hover:text-secondary inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Quitter
          </Link>
          <h1 className="type-section mt-2 truncate">
            {infos.title || "Nouvelle œuvre"}
          </h1>
          <p className="type-secondary mt-1">
            {wizard.savedAt
              ? `Brouillon, enregistré automatiquement à ${TIME.format(wizard.savedAt)}`
              : wizard.workId !== null
                ? "Brouillon enregistré — reprenez où vous en étiez."
                : "Brouillon non encore enregistré — il le sera dès que le titre et l’auteur seront connus."}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          isLoading={wizard.save.isPending}
          onClick={() => void persist()}
        >
          Enregistrer le brouillon
        </Button>
      </div>

      <FormError
        message={
          wizard.error ??
          (wizard.loadError ? "Ce brouillon n’a pas pu être chargé." : undefined)
        }
      />

      {blockingIssues.length > 0 && index === WIZARD_STEPS.length - 1 && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 rounded-card border p-4"
        >
          <p className="type-field text-destructive flex items-center gap-2">
            <AlertTriangle aria-hidden className="size-4" />
            {blockingIssues.length === 1
              ? "Un élément à corriger avant de soumettre"
              : `${blockingIssues.length} éléments à corriger avant de soumettre`}
          </p>
          <ul className="type-secondary mt-2 list-disc space-y-1 pl-5">
            {blockingIssues.map((issue) => (
              <li key={`${issue.step}-${issue.message}`}>{issue.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Étapes de la création" className="lg:sticky lg:top-24">
          <ol className="space-y-0.5">
            {WIZARD_STEPS.map((candidate, candidateIndex) => {
              const isCurrent = candidateIndex === index;
              const needsFix = blocking.has(candidate.key);
              /*
               * Une étape franchie mais laissée incomplète — sans couverture,
               * sans domaine — garde son numéro plutôt qu'une coche : la coche
               * dirait « fait » d'une étape simplement sautée.
               */
              const hasAdvice = issues.some((issue) => issue.step === candidate.key);
              const isPast = candidateIndex < index;

              return (
                <li key={candidate.key}>
                  <button
                    type="button"
                    onClick={() => setIndex(candidateIndex)}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(
                      "rounded-field flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-sm",
                      "transition-colors duration-[var(--duration-fast)]",
                      isCurrent
                        ? "bg-paper-200 text-secondary font-semibold"
                        : "text-muted-foreground hover:text-secondary hover:bg-paper-100",
                    )}
                  >
                    <span
                      className={cn(
                        "tnum grid size-5 shrink-0 place-items-center rounded-full text-[0.6875rem] font-semibold",
                        needsFix
                          ? "bg-destructive/10 text-destructive"
                          : isPast && !hasAdvice
                            ? "bg-leaf-600 text-white"
                            : "bg-paper-200 text-muted-foreground",
                      )}
                    >
                      {needsFix ? (
                        "!"
                      ) : isPast && !hasAdvice ? (
                        <Check aria-hidden className="size-3" />
                      ) : (
                        candidateIndex + 1
                      )}
                    </span>
                    <span className="truncate">{candidate.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="space-y-6">
          {step.key === "infos" && (
            <AdminPanel
              title="Informations générales"
              description="Ces informations apparaissent sur la fiche du livre."
            >
              <div className="space-y-5">
                <Field id="wizard-title" label="Titre" required>
                  <Input
                    value={infos.title}
                    onChange={(event) =>
                      setInfos({ ...infos, title: event.target.value })
                    }
                    placeholder="Le titre de votre œuvre"
                  />
                </Field>

                <Field id="wizard-subtitle" label="Sous-titre" optional>
                  <Input
                    value={infos.subtitle}
                    onChange={(event) =>
                      setInfos({ ...infos, subtitle: event.target.value })
                    }
                  />
                </Field>

                <div className="grid gap-5 md:grid-cols-3">
                  <Field
                    id="wizard-language"
                    label="Langue"
                    hint="Toutes les œuvres sont publiées en français pour l’instant."
                  >
                    {/*
                     * En lecture seule, et non un menu : ni `CreateWorkDto` ni
                     * `UpdateWorkDto` n'exposent `language`, que le schéma fixe
                     * à « Français ». Un menu déroulant ici n'enregistrerait
                     * rien (tâche B18).
                     */}
                    <Input value="Français" readOnly disabled />
                  </Field>

                  <Field id="wizard-pages" label="Nombre de pages" optional>
                    <Input
                      type="number"
                      min={1}
                      value={infos.pageCount}
                      onChange={(event) =>
                        setInfos({ ...infos, pageCount: event.target.value })
                      }
                    />
                  </Field>

                  <Field id="wizard-isbn" label="ISBN" optional>
                    <Input
                      value={infos.isbn}
                      onChange={(event) =>
                        setInfos({ ...infos, isbn: event.target.value })
                      }
                    />
                  </Field>
                </div>
              </div>
            </AdminPanel>
          )}

          {step.key === "description" && (
            <AdminPanel
              title="Description"
              description="La présentation que liront vos futurs lecteurs."
            >
              <div className="space-y-5">
                <Field
                  id="wizard-short"
                  label="Accroche"
                  hint="Une phrase, affichée sous le titre dans le catalogue."
                  optional
                >
                  <Textarea
                    rows={2}
                    value={texts.shortDescription}
                    onChange={(event) =>
                      setTexts({ ...texts, shortDescription: event.target.value })
                    }
                  />
                </Field>

                <Field id="wizard-description" label="Présentation" optional>
                  <RichTextEditor
                    value={texts.description}
                    onChange={(value) => setTexts({ ...texts, description: value })}
                    placeholder="Le livre, en quelques paragraphes…"
                  />
                </Field>

                <p className="type-secondary">
                  {texts.description.trim().length} caractères. Visez entre{" "}
                  {DESCRIPTION_MIN_ADVISED} et {DESCRIPTION_MAX_ADVISED} pour une fiche
                  convaincante.
                </p>
              </div>
            </AdminPanel>
          )}

          {step.key === "auteur" && (
            <AdminPanel
              title="Auteur"
              description="L’œuvre est publiée sous ce nom d’auteur."
            >
              <Field id="wizard-author" label="Auteur" required>
                <Select
                  value={authorId}
                  onChange={(event) => setAuthorId(event.target.value)}
                >
                  <option value="">Choisissez un auteur</option>
                  {wizard.authors.map((author) => (
                    <option key={author.id} value={author.id}>
                      {author.penName}
                    </option>
                  ))}
                </Select>
              </Field>

              <p className="type-secondary mt-4">
                Les co-auteurs ne sont pas encore gérés : une œuvre est rattachée à un
                auteur unique dans le modèle de données.
              </p>
            </AdminPanel>
          )}

          {step.key === "categorie" && (
            <AdminPanel
              title="Catégorie"
              description="Choisissez le domaine principal de l’œuvre."
            >
              {wizard.categories === undefined ? (
                <p className="type-secondary">Chargement des domaines…</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {wizard.categories.map((category) => {
                    const selected = category.id === categoryId;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setCategoryId(selected ? "" : category.id)}
                        className={cn(
                          "rounded-field border px-3 py-1.5 text-sm",
                          "transition-colors duration-[var(--duration-fast)]",
                          selected
                            ? "border-secondary bg-secondary font-semibold text-white"
                            : "border-border text-muted-foreground hover:border-secondary hover:text-secondary",
                        )}
                      >
                        {category.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </AdminPanel>
          )}

          {step.key === "couverture" && (
            <AdminPanel title="Couverture" description="JPG, PNG ou WebP, 5 Mo maximum.">
              {wizard.workId === null ? (
                <p className="type-secondary">
                  La couverture se dépose une fois le brouillon créé : renseignez le titre
                  et l’auteur, puis revenez à cette étape.
                </p>
              ) : (
                <div className="flex flex-wrap items-start gap-6">
                  <div className="bg-paper-200 ring-ink-900/10 relative aspect-2/3 w-40 overflow-hidden rounded-sm ring-1">
                    {wizard.work?.coverPath ? (
                      // eslint-disable-next-line @next/next/no-img-element -- aperçu d'administration
                      <img
                        src={resolveAssetUrl(wizard.work.coverPath)!}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-ink-300 grid h-full w-full place-items-center px-2 text-center text-sm">
                        Aucune couverture
                      </span>
                    )}
                  </div>

                  <div>
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          setCoverSourceUrl(URL.createObjectURL(file));
                        }
                        event.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => coverInputRef.current?.click()}
                    >
                      <ImagePlus aria-hidden />
                      {wizard.work?.coverPath ? "Remplacer" : "Choisir un fichier"}
                    </Button>
                  </div>
                </div>
              )}

              <CoverCropperDialog
                imageSrc={coverSourceUrl}
                isSaving={wizard.uploadCover.isPending}
                onCancel={closeCoverCropper}
                onCropped={(file) =>
                  wizard.uploadCover.mutate(file, { onSuccess: closeCoverCropper })
                }
              />
            </AdminPanel>
          )}

          {step.key === "formats" && (
            <AdminPanel
              title="Formats disponibles"
              description="Un format par manière de vendre l’œuvre."
            >
              {wizard.workId === null ? (
                <p className="type-secondary">
                  Les formats s’ajoutent une fois le brouillon créé : renseignez le titre
                  et l’auteur, puis revenez à cette étape.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {FORMAT_CHOICES.map((choice) => {
                      const existing = wizard.formats.find(
                        (format) => format.formatType === choice.formatType,
                      );
                      return (
                        <Button
                          key={choice.formatType}
                          type="button"
                          variant={existing ? "ghost" : "outline"}
                          disabled={wizard.addFormat.isPending}
                          onClick={() =>
                            existing
                              ? wizard.removeFormat.mutate(existing.id)
                              : wizard.addFormat.mutate(choice)
                          }
                        >
                          {existing ? <Trash2 aria-hidden /> : <Plus aria-hidden />}
                          {formatTypeLabel(choice.formatType)}
                        </Button>
                      );
                    })}
                  </div>

                  {wizard.formats.length === 0 ? (
                    <p className="type-secondary">
                      Aucun format : l’œuvre ne pourrait pas être vendue.
                    </p>
                  ) : (
                    <ul className="type-secondary space-y-1">
                      {wizard.formats.map((format) => (
                        <li key={format.id}>
                          {formatTypeLabel(format.formatType)} — ajouté. Le prix se
                          renseigne à l’étape « Prix ».
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </AdminPanel>
          )}

          {step.key === "fichiers" && (
            <AdminPanel
              title="Fichiers"
              description="Un fichier par format numérique, 200 Mo maximum."
            >
              {wizard.formats.filter((f) => f.deliveryType === "digital_download")
                .length === 0 ? (
                <p className="type-secondary">
                  Aucun format numérique : il n’y a pas de fichier à déposer.
                </p>
              ) : (
                <ul className="divide-border divide-y">
                  {wizard.formats
                    .filter((format) => format.deliveryType === "digital_download")
                    .map((format) => {
                      const file = format.files.find((f) => f.fileType === "full");
                      const progress = wizard.uploadProgress[format.id];

                      return (
                        <li
                          key={format.id}
                          className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                        >
                          <div>
                            <p className="type-field">
                              {formatTypeLabel(format.formatType)}
                            </p>
                            <p
                              className={cn(
                                "type-secondary mt-0.5",
                                !file && "text-destructive",
                              )}
                            >
                              {file
                                ? `${file.originalName ?? "Fichier"} · ${formatFileSize(file.fileSize)}`
                                : "Aucun fichier déposé."}
                            </p>
                            {progress !== undefined && (
                              <p className="type-secondary mt-1">
                                Envoi… {Math.round(progress * 100)} %
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {file && <Badge variant="success">Déposé</Badge>}
                            <input
                              ref={(el) => {
                                fileInputRefs.current[format.id] = el;
                              }}
                              type="file"
                              accept="application/pdf"
                              className="hidden"
                              onChange={(event) => {
                                const picked = event.target.files?.[0];
                                if (picked) {
                                  wizard.uploadFile.mutate({
                                    formatId: format.id,
                                    file: picked,
                                  });
                                }
                                event.target.value = "";
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={progress !== undefined}
                              onClick={() => fileInputRefs.current[format.id]?.click()}
                            >
                              <Upload aria-hidden />
                              {file ? "Remplacer" : "Déposer"}
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                </ul>
              )}
            </AdminPanel>
          )}

          {step.key === "prix" && (
            <AdminPanel title="Prix" description="En FCFA, taxes comprises.">
              {wizard.formats.length === 0 ? (
                <p className="type-secondary">
                  Ajoutez d’abord un format : un prix se fixe sur un format.
                </p>
              ) : (
                <div className="space-y-5">
                  {wizard.formats.map((format) => {
                    const value = priceDrafts[format.id] ?? format.price;
                    const missing = !(Number(value) > 0);

                    return (
                      <Field
                        key={format.id}
                        id={`wizard-price-${format.id}`}
                        label={formatTypeLabel(format.formatType)}
                        error={missing ? "Indiquez un prix pour ce format." : undefined}
                      >
                        <div className="flex gap-2">
                          <Input
                            inputMode="decimal"
                            value={value}
                            onChange={(event) =>
                              setPriceDrafts({
                                ...priceDrafts,
                                [format.id]: event.target.value,
                              })
                            }
                            placeholder="Saisir un prix"
                            className="max-w-48"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            isLoading={wizard.setPrice.isPending}
                            onClick={() =>
                              wizard.setPrice.mutate({
                                formatId: format.id,
                                price: Number(value).toFixed(2),
                              })
                            }
                          >
                            Enregistrer
                          </Button>
                        </div>
                      </Field>
                    );
                  })}

                  <p className="type-secondary">
                    La part qui vous revient dépend de la règle de commission appliquée à
                    votre espace ; elle apparaît dans « Ventes et revenus » dès la
                    première vente.
                  </p>
                </div>
              )}
            </AdminPanel>
          )}

          {step.key === "verification" && (
            <AdminPanel
              title="Vérification et soumission"
              description="L’équipe GeBook relit chaque fiche avant la mise en vente."
            >
              <ul className="space-y-2">
                {WIZARD_STEPS.slice(0, -1).map((candidate) => {
                  const stepIssues = issues.filter(
                    (issue) => issue.step === candidate.key,
                  );
                  const hasBlocking = stepIssues.some((issue) => issue.blocking);

                  return (
                    <li key={candidate.key} className="flex items-start gap-2.5 text-sm">
                      <span
                        className={cn(
                          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
                          hasBlocking
                            ? "bg-destructive/10 text-destructive"
                            : stepIssues.length > 0
                              ? "bg-gold-500/20 text-ink-900"
                              : "bg-leaf-600 text-white",
                        )}
                      >
                        {hasBlocking ? "!" : <Check aria-hidden className="size-3" />}
                      </span>
                      <span className="min-w-0">
                        <span className="type-field">{candidate.label}</span>
                        {stepIssues.length > 0 && (
                          <span className="type-secondary block">
                            {stepIssues.map((issue) => issue.message).join(" ")}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <label className="border-border mt-6 flex items-start gap-3 border-t pt-5 text-sm">
                <input
                  type="checkbox"
                  checked={rightsAccepted}
                  onChange={(event) => setRightsAccepted(event.target.checked)}
                  className="accent-secondary mt-0.5 size-4"
                />
                Je certifie détenir les droits de publication de cette œuvre.
              </label>

              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Button
                  type="button"
                  isLoading={wizard.submitForReview.isPending}
                  disabled={!canSubmitForReview(issues, rightsAccepted)}
                  onClick={() => void submit()}
                >
                  Soumettre à relecture
                </Button>
                {!canSubmitForReview(issues, rightsAccepted) && (
                  <p className="type-secondary">
                    {blockingIssues.length > 0
                      ? "Corrigez les éléments signalés pour activer la soumission."
                      : "Certifiez détenir les droits pour activer la soumission."}
                  </p>
                )}
              </div>
            </AdminPanel>
          )}

          <div className="flex items-center justify-between gap-4">
            <Button
              type="button"
              variant="ghost"
              disabled={index === 0}
              onClick={() => setIndex((current) => Math.max(current - 1, 0))}
            >
              <ArrowLeft aria-hidden />
              Retour
            </Button>

            {index < WIZARD_STEPS.length - 1 && (
              <Button type="button" onClick={() => void goNext()}>
                {wizard.save.isPending ? (
                  <Loader2 aria-hidden className="animate-spin" />
                ) : null}
                Continuer
                <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
