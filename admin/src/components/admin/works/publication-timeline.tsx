import { Check, CircleDashed, Loader2, X } from "lucide-react";

import {
  publicationStages,
  type PublicationStage,
} from "@gebook/shared/domain/work-publication";
import type { WorkStatus } from "@gebook/shared/domain/work-status";
import { cn } from "@gebook/shared/utils/utils";

const LONG_DATE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function formatDay(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : LONG_DATE.format(date);
}

const MARKER: Record<
  PublicationStage["state"],
  { icon: typeof Check; className: string; srLabel: string }
> = {
  done: {
    icon: Check,
    className: "bg-leaf-600 text-white ring-leaf-600/20",
    srLabel: "Étape franchie",
  },
  current: {
    icon: Loader2,
    className: "bg-gold-500 text-ink-900 ring-gold-500/25",
    srLabel: "Étape en cours",
  },
  upcoming: {
    icon: CircleDashed,
    className: "bg-paper-200 text-ink-300 ring-ink-900/5",
    srLabel: "Étape à venir",
  },
  rejected: {
    icon: X,
    className: "bg-destructive/10 text-destructive ring-destructive/20",
    srLabel: "Étape refusée",
  },
};

/**
 * Suivi de publication : les quatre jalons de la maquette.
 *
 * Deux dates seulement sont réellement connues — la création du brouillon et
 * la mise en vente. Les jalons intermédiaires affichent leur état, jamais une
 * date reconstituée : `works` ne stocke pas d'horodatage de soumission
 * (tâche B17), et en fabriquer un ferait mentir la frise exactement là où
 * l'auteur vient chercher une réponse.
 */
export function PublicationTimeline({
  status,
  createdAt,
  publishedAt,
}: {
  status: WorkStatus;
  createdAt: string;
  publishedAt: string | null;
}) {
  const stages = publicationStages(status);
  const dates: Record<string, string | null> = {
    draft: formatDay(createdAt),
    onSale: formatDay(publishedAt),
  };

  return (
    <ol className="relative space-y-6">
      {stages.map((stage, index) => {
        const marker = MARKER[stage.state];
        const Icon = marker.icon;
        const detail = dates[stage.key] ?? stage.caption;
        const isLast = index === stages.length - 1;

        return (
          <li key={stage.key} className="relative flex gap-4">
            {!isLast && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-8 left-[0.9375rem] w-px",
                  "h-[calc(100%+0.5rem)]",
                  stage.state === "done" ? "bg-leaf-600/30" : "bg-border",
                )}
              />
            )}

            <span
              className={cn(
                "relative z-[1] grid size-8 shrink-0 place-items-center rounded-full ring-4",
                marker.className,
              )}
            >
              <Icon
                aria-hidden
                className={cn("size-4", stage.state === "current" && "animate-spin")}
              />
              <span className="sr-only">{marker.srLabel}</span>
            </span>

            <div className="min-w-0 pt-1">
              <p
                className={cn(
                  "type-field",
                  stage.state === "upcoming" && "text-muted-foreground",
                )}
              >
                {stage.label}
              </p>
              {detail && <p className="type-secondary mt-0.5">{detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
