import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Smartphone,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { formatPrice } from "@gebook/shared/utils/format";
import { cn } from "@gebook/shared/utils/utils";

/**
 * Écran d'état du paiement, tel que le document validé le dessine : une
 * pastille d'état, un titre, une phrase, le rappel de la commande, puis les
 * actions.
 *
 * Les sept états du document (initialisation, attente, vérification, confirmé,
 * échoué, annulé, statut inconnu) partagent exactement cette mise en page. Les
 * écrire sept fois aurait garanti qu'ils divergent ; ils ne diffèrent ici que
 * par ce qui doit différer — le ton, le texte et les boutons.
 *
 * Le rappel de commande ne porte **pas** la ligne « Moyen de paiement » du
 * document : l'opérateur choisi n'est conservé nulle part côté API (voir
 * `REFONTE_DESIGN_VALIDE.md`, écarts assumés du tunnel). Afficher « MTN Mobile
 * Money » parce que c'est l'exemple de la maquette serait inventer une donnée.
 */

export type StatusTone = "waiting" | "success" | "danger" | "neutral" | "unknown";

const TONE_ICONS: Record<StatusTone, LucideIcon> = {
  waiting: Loader2,
  success: CheckCircle2,
  danger: XCircle,
  neutral: AlertTriangle,
  unknown: HelpCircle,
};

/*
 * Chaque ton prend le fond pâle et la couleur de texte que `tokens.css` déclare
 * compatibles AA l'un sur l'autre (`*-muted` / `*-foreground`) : une pastille
 * d'état doit rester lisible, et la teinte ne porte jamais l'information seule —
 * le mot d'état est toujours écrit dedans.
 */
const TONE_STYLES: Record<StatusTone, { badge: string; icon: string }> = {
  waiting: { badge: "bg-paper-200 text-muted-foreground", icon: "text-primary" },
  success: { badge: "bg-success-muted text-success-foreground", icon: "text-success" },
  danger: {
    badge: "bg-destructive-muted text-destructive-on-muted",
    icon: "text-destructive",
  },
  neutral: { badge: "bg-paper-200 text-muted-foreground", icon: "text-muted-foreground" },
  unknown: {
    badge: "bg-warning-muted text-warning-foreground",
    icon: "text-warning-foreground",
  },
};

export interface PaymentRecap {
  orderNumber: string;
  /** « Les Eaux du Kouilou, EPUB » — ou le décompte, sur plusieurs articles. */
  items: string;
  totalAmount: string;
}

export function PaymentStatusScreen({
  tone,
  label,
  title,
  message,
  recap,
  actions,
  children,
  spin = false,
}: {
  tone: StatusTone;
  /** Mot d'état du document : « En attente », « Échoué », « Expiré »… */
  label: string;
  title: string;
  message: React.ReactNode;
  recap: PaymentRecap;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  /** Anime la pastille — seulement quand une opération est réellement en cours. */
  spin?: boolean;
}) {
  const Icon = tone === "waiting" && !spin ? Smartphone : TONE_ICONS[tone];
  const styles = TONE_STYLES[tone];

  return (
    <div className="mx-auto w-full max-w-xl py-14 text-center">
      <p
        className={cn(
          "type-overline inline-flex items-center gap-2 rounded-full px-3 py-1",
          styles.badge,
        )}
      >
        {label}
      </p>

      <Icon
        aria-hidden
        className={cn("mx-auto mt-8 size-10", styles.icon, spin && "animate-spin")}
      />

      <h1 className="type-page text-secondary mt-6 text-balance">{title}</h1>
      <div className="text-muted-foreground mx-auto mt-4 max-w-md text-[0.9375rem] leading-relaxed text-pretty">
        {message}
      </div>

      {/* Le filet discontinu a quitté le système en phase 2 — voir
          `states.tsx` : il annonce « zone à remplir », ce que ce rappel n'est
          pas. */}
      <dl className="card-surface mt-10 px-5 text-left text-sm sm:px-6">
        <RecapRow label="Commande" value={recap.orderNumber} mono />
        <RecapRow
          label={recap.items.includes(" · ") ? "Livres" : "Livre"}
          value={recap.items}
        />
        <RecapRow label="Montant" value={formatPrice(recap.totalAmount)} mono />
      </dl>

      {children}

      {actions && (
        <div className="mx-auto mt-8 grid w-full max-w-xs gap-3">{actions}</div>
      )}
    </div>
  );
}

function RecapRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="border-border flex items-baseline justify-between gap-6 border-b py-3.5 last:border-b-0">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd
        className={cn(
          "text-secondary text-right font-medium text-pretty",
          mono && "tnum",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
