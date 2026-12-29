import { Check, Loader2, X } from "lucide-react";

import type { StepState, TimelineStep } from "@gebook/shared/domain/order-timeline";
import { formatDateTime } from "@gebook/shared/utils/format";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Le « Suivi » du document validé : une colonne de pastilles reliées par un
 * filet, une étape par ligne, la date réelle sous le libellé.
 *
 * Les étapes et leur état viennent de `orderTimeline()` — fonction pure et
 * testée. Ce composant ne décide rien : il met en forme. C'est volontaire,
 * puisque c'est la décision (« le paiement est-il confirmé ? ») qui doit être
 * vérifiable, pas sa mise en page.
 *
 * La couleur ne porte jamais l'information seule : chaque pastille porte aussi
 * une forme distincte, et l'état est écrit dans le texte alternatif.
 */
const DOT_STYLES: Record<StepState, string> = {
  done: "border-success bg-success text-success-foreground",
  current: "border-primary bg-card text-primary",
  pending: "border-border-strong bg-card text-muted-foreground",
  failed: "border-destructive bg-destructive text-destructive-foreground",
  cancelled: "border-border-strong bg-paper-200 text-muted-foreground",
};

const STATE_WORDS: Record<StepState, string> = {
  done: "Étape franchie",
  current: "Étape en cours",
  pending: "Étape à venir",
  failed: "Étape en échec",
  cancelled: "Étape abandonnée",
};

export function OrderTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="space-y-0">
      {steps.map((step, index) => {
        const last = index === steps.length - 1;

        return (
          <li key={step.key} className="flex gap-4">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border",
                  DOT_STYLES[step.state],
                )}
              >
                <span className="sr-only">{STATE_WORDS[step.state]}</span>
                {step.state === "done" && <Check aria-hidden className="size-3.5" />}
                {step.state === "current" && (
                  <Loader2 aria-hidden className="size-3.5 animate-spin" />
                )}
                {step.state === "failed" && <X aria-hidden className="size-3.5" />}
                {(step.state === "pending" || step.state === "cancelled") && (
                  <span aria-hidden className="bg-ink-300 size-1.5 rounded-full" />
                )}
              </span>
              {!last && (
                <span
                  aria-hidden
                  className={cn(
                    "w-px flex-1",
                    step.state === "done" ? "bg-success/40" : "bg-border",
                  )}
                />
              )}
            </div>

            <div className={cn("min-w-0", last ? "pb-0" : "pb-6")}>
              <p
                className={cn(
                  "text-sm leading-snug font-semibold",
                  step.state === "pending" ? "text-muted-foreground" : "text-secondary",
                )}
              >
                {step.label}
              </p>
              <p className="type-meta mt-0.5">
                {step.at ? formatDateTime(step.at) : (step.note ?? "—")}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
