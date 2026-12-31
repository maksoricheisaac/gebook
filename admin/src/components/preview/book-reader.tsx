"use client";

import Link from "next/link";
import { Expand, Hourglass, Lock } from "lucide-react";

import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import type { PreviewResponse } from "@/src/lib/api/preview";
import { previewPageUrl } from "@/src/lib/api/preview";

const MODE_LABELS: Record<PreviewResponse["preview"]["mode"], string> = {
  admin: "Aperçu administrateur",
  author: "Aperçu auteur",
  owned: "Livre acheté",
  reader: "Aperçu lecteur",
  public: "Aperçu visiteur",
};

/**
 * Lecteur de la Book Preview Sandbox — pur affichage de ce que le backend a
 * déjà décidé de transmettre (brief §5) : aucune logique d'autorisation ici,
 * `pages` EST la liste des pages que ce visiteur a le droit de voir. Le
 * « mur » de fin d'aperçu n'est pas une restriction supplémentaire, c'est
 * l'affichage honnête du fait qu'il n'y a rien de plus à montrer.
 */
export function BookReader({
  preview,
  bookSlug,
  onFullscreen,
  isFullscreen = false,
}: {
  preview: PreviewResponse;
  bookSlug: string;
  onFullscreen?: () => void;
  isFullscreen?: boolean;
}) {
  const { book, preview: policy, pages } = preview;
  const reachedLimit = policy.totalPages > pages.length;

  if (policy.status !== "ready" || pages.length === 0) {
    return (
      <div className="bg-workspace flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
        <span className="bg-soft text-ink-700 grid size-12 place-items-center rounded-full">
          {policy.status === "pending" ? (
            <Hourglass aria-hidden className="size-5" />
          ) : (
            <Lock aria-hidden className="size-5" />
          )}
        </span>
        <p className="text-secondary font-medium">
          {policy.status === "pending"
            ? "L’aperçu est en cours de préparation."
            : "Cette œuvre ne peut pas être prévisualisée pour le moment."}
        </p>
        {policy.status === "pending" && (
          <p className="text-muted-foreground text-sm">Revenez dans quelques instants.</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Jamais imprimé : une page d'aperçu ne s'exporte pas. */}
      <style>{`@media print { .preview-pages { display: none !important; } }`}</style>
      <div className="border-border bg-surface-alt flex items-center justify-between gap-3 border-b px-5 py-3 pr-14">
        <div className="min-w-0">
          <p className="text-secondary truncate text-sm font-semibold">{book.title}</p>
          {/*
           * Le décompte vient de l'API, jamais d'un calcul d'affichage :
           * `pages` est ce que ce visiteur a le droit de voir, `totalPages` ce
           * qui existe. Les deux nombres ne se confondent que sur un ouvrage
           * entièrement consultable — et c'est justement ce que la ligne dit.
           */}
          <p className="type-meta tnum">
            {pages.length === policy.totalPages
              ? `${pages.length} page${pages.length > 1 ? "s" : ""}`
              : `${pages.length} page${pages.length > 1 ? "s" : ""} sur ${policy.totalPages}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="neutral">{MODE_LABELS[policy.mode]}</Badge>
          {policy.canFullscreen && onFullscreen && (
            <Button type="button" variant="ghost" size="icon" onClick={onFullscreen}>
              <Expand aria-hidden className="size-4" />
              <span className="sr-only">
                {isFullscreen ? "Quitter le plein écran" : "Plein écran"}
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* Toutes les pages autorisées, l'une sous l'autre : on lit en faisant
          défiler. Le nombre de pages est déjà limité par le backend. */}
      <div className="preview-pages bg-workspace flex min-h-0 flex-1 flex-col items-center gap-6 overflow-y-auto p-4 sm:p-8">
        {pages.map((p) => (
          <figure
            key={p.page}
            className="relative w-full max-w-xl select-none"
            onContextMenu={(event) => event.preventDefault()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- image protégée, servie par un contrôleur */}
            <img
              src={previewPageUrl(p.url)}
              alt={`${book.title} — page ${p.page}`}
              loading={p.page <= 2 ? "eager" : "lazy"}
              draggable={false}
              className="shadow-card rounded-cover pointer-events-none w-full bg-white select-none"
            />
            {policy.watermark && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                {/* En français, comme toute l'interface (brief §6) : le
                    lecteur à qui l'on montre un extrait n'a pas à lire un mot
                    anglais en travers de sa page. */}
                <span className="text-ink-900/15 -rotate-[30deg] text-5xl font-black tracking-[0.2em] whitespace-nowrap select-none sm:text-7xl">
                  EXTRAIT
                </span>
              </div>
            )}
            <figcaption className="text-muted-foreground tnum mt-2 text-center text-xs">
              Page {p.page}
            </figcaption>
          </figure>
        ))}

        {reachedLimit && <PreviewWall policy={policy} bookSlug={bookSlug} />}
      </div>
    </div>
  );
}

/**
 * Fin de ce qui est consultable.
 *
 * Trois situations différentes se cachent derrière « il n'y a pas de page
 * suivante », et les confondre fait dire à l'écran quelque chose de faux :
 *
 * 1. un visiteur anonyme gagnerait des pages en se connectant ;
 * 2. un lecteur a vu son extrait et doit acheter pour lire la suite ;
 * 3. un lecteur qui possède déjà l'ouvrage — ou son équipe éditoriale —
 *    attend simplement la fin du rendu. Depuis que l'aperçu s'étend par
 *    tranches pour ces modes-là (voir `PreviewGenerationService.extend`), ce
 *    cas se produit vraiment, et lui proposer d'acheter un livre qu'il a payé
 *    serait la pire des réponses.
 */
function PreviewWall({
  policy,
  bookSlug,
}: {
  policy: PreviewResponse["preview"];
  bookSlug: string;
}) {
  const showLogin = policy.mode === "public" && policy.requiresAuth;
  const isRendering =
    policy.mode === "owned" || policy.mode === "author" || policy.mode === "admin";

  if (isRendering) {
    return (
      <div className="card-surface mx-auto flex max-w-sm flex-col items-center gap-4 p-8 text-center">
        <span className="bg-soft text-ink-700 grid size-12 place-items-center rounded-full">
          <Hourglass aria-hidden className="size-5" />
        </span>
        <div>
          <p className="text-secondary font-semibold">La suite est en préparation.</p>
          <p className="text-muted-foreground mt-1 text-sm text-pretty">
            Les pages suivantes sont en cours de rendu. Revenez dans un moment, ou
            téléchargez le fichier complet depuis votre bibliothèque.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/library">Ouvrir ma bibliothèque</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="card-surface mx-auto flex max-w-sm flex-col items-center gap-4 p-8 text-center">
      <span className="bg-soft text-ink-700 grid size-12 place-items-center rounded-full">
        <Lock aria-hidden className="size-5" />
      </span>
      <div>
        <p className="text-secondary font-semibold">Vous avez atteint l’aperçu.</p>
        <p className="text-muted-foreground mt-1 text-sm text-pretty">
          {showLogin
            ? "Connectez-vous pour lire davantage de pages gratuitement."
            : "Achetez ce livre pour continuer votre lecture."}
        </p>
      </div>
      <Button asChild>
        {showLogin ? (
          <Link href={`/login?redirect=${encodeURIComponent(`/books/${bookSlug}`)}`}>
            Se connecter pour continuer
          </Link>
        ) : (
          <Link href={`/books/${bookSlug}`}>Acheter le livre</Link>
        )}
      </Button>
    </div>
  );
}
