import { Check, ShieldCheck } from "lucide-react";

import { Container } from "@/src/components/layout/page-shell";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Fil conducteur du tunnel d'achat.
 *
 * Le document validé place cette barre en tête de chacun des huit écrans
 * d'achat, avec la mention « Paiement protégé » à droite. Les étapes franchies
 * perdent leur numéro au profit d'une coche — c'est ce qui distingue, d'un coup
 * d'œil, ce qui est derrière soi de ce qui reste à faire.
 *
 * Composant serveur : l'étape courante est connue de la page, jamais de l'état
 * du navigateur. Une barre qui avancerait côté client pourrait annoncer
 * « Confirmation » sur une commande qui n'est pas réglée.
 *
 * Elle porte sa propre bande, pleine largeur et sur le fond alterné : c'est le
 * cadre du tunnel. Jusqu'ici elle était posée dans trois coquilles différentes
 * — le conteneur du panier, celui du paiement et le gabarit
 * d'authentification — avec trois gouttières différentes, si bien qu'elle se
 * décalait d'un écran à l'autre. Un tunnel d'achat est précisément l'endroit où
 * rien ne doit bouger : le lecteur vérifie à chaque étape qu'il est toujours au
 * même endroit.
 *
 * Le fond alterné, et non l'aplat de marque des pages de catalogue : quatre
 * écrans successifs coiffés d'un bandeau bleu nuit écraseraient le seul geste
 * qui compte ici, et le vert de l'action doit rester la couleur la plus forte
 * de l'écran.
 */

export const CHECKOUT_STEPS = [
  "Récapitulatif",
  "Identification",
  "Paiement",
  "Confirmation",
] as const;

export type CheckoutStep = (typeof CHECKOUT_STEPS)[number];

export function CheckoutSteps({ current }: { current: CheckoutStep }) {
  const currentIndex = CHECKOUT_STEPS.indexOf(current);

  return (
    <section className="bg-surface-alt border-border border-b">
      <Container
        size="wide"
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4"
      >
        <ol className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {CHECKOUT_STEPS.map((step, index) => {
            const isDone = index < currentIndex;
            const isCurrent = index === currentIndex;

            return (
              <li key={step} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={cn(
                    "tnum grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold",
                    isDone && "bg-success/12 text-success",
                    isCurrent && "bg-primary text-white",
                    // `--paper-300` à 70 % ne laissait au chiffre que 4,24:1 ;
                    // `--paper-200` le remonte à 4,66:1 sans que la pastille
                    // disparaisse du bandeau `--surface-alt`.
                    !isDone && !isCurrent && "bg-paper-200 text-muted-foreground",
                  )}
                >
                  {isDone ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
                </span>
                <span
                  className={cn(
                    "text-sm whitespace-nowrap",
                    isCurrent ? "text-secondary font-semibold" : "text-muted-foreground",
                  )}
                >
                  {step}
                  {/* L'état de l'étape ne doit pas reposer sur la seule couleur. */}
                  {isCurrent && <span className="sr-only"> — étape en cours</span>}
                  {isDone && <span className="sr-only"> — étape franchie</span>}
                </span>
              </li>
            );
          })}
        </ol>

        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <ShieldCheck aria-hidden className="text-success size-4 shrink-0" />
          Paiement protégé
        </p>
      </Container>
    </section>
  );
}
