/**
 * Formes et calculs des réglages économiques.
 *
 * Aucun schéma zod ici, et c'est délibéré : l'écran n'impose volontairement
 * aucune valeur par défaut ni aucune borne côté navigateur — « un champ jamais
 * renseigné reste vide et signalé, jusqu'à ce que le fondateur tranche »
 * (brief §4). L'API reste seule juge. Le fichier garde néanmoins le suffixe
 * `.schema` du motif : il porte la forme des données et les conversions entre
 * API et formulaire, sans React ni réseau, et c'est ce qui le rend testable.
 */

export interface EconomicSettings {
  payoutMinThreshold: string | null;
  payoutDelayDays: number | null;
  payoutFeePercent: string | null;
  payoutFrequency: "manual" | "weekly" | "biweekly" | "monthly" | null;
  payoutValidationMode: "manual" | "automatic" | null;
  payoutCurrency: string | null;
  simulatorProviderFeePercent: string | null;
  /** Clés que personne n'a encore renseignées : l'écran les énumère en tête. */
  undefinedKeys: string[];
}

export interface EconomicSettingsFormValues {
  payoutMinThreshold: string;
  payoutDelayDays: string;
  payoutFeePercent: string;
  payoutFrequency: string;
  payoutValidationMode: string;
  payoutCurrency: string;
  simulatorProviderFeePercent: string;
}

/** Libellés des clés de réglage, pour nommer en français ce qui n'est pas défini. */
export const ECONOMIC_FIELD_LABELS: Record<string, string> = {
  "economic.payout_min_threshold": "Seuil minimum de retrait",
  "economic.payout_delay_days": "Délai avant disponibilité",
  "economic.payout_fee_percent": "Commission sur un retrait",
  "economic.payout_frequency": "Fréquence de traitement",
  "economic.payout_validation_mode": "Validation des retraits",
  "economic.payout_currency": "Devise",
  "economic.simulator_provider_fee_percent": "Frais de paiement estimés (simulateur)",
};

export function toEconomicSettingsFormValues(
  settings?: EconomicSettings,
): EconomicSettingsFormValues {
  return {
    payoutMinThreshold: settings?.payoutMinThreshold ?? "",
    payoutDelayDays:
      settings?.payoutDelayDays !== undefined && settings?.payoutDelayDays !== null
        ? String(settings.payoutDelayDays)
        : "",
    payoutFeePercent: settings?.payoutFeePercent ?? "",
    payoutFrequency: settings?.payoutFrequency ?? "",
    payoutValidationMode: settings?.payoutValidationMode ?? "",
    payoutCurrency: settings?.payoutCurrency ?? "",
    simulatorProviderFeePercent: settings?.simulatorProviderFeePercent ?? "",
  };
}

/**
 * Corps de la requête d'enregistrement.
 *
 * Un champ laissé vide est **omis**, jamais envoyé comme chaîne vide ou comme
 * zéro : c'est ce qui distingue « pas encore décidé » de « décidé à zéro ».
 * Envoyer `payoutMinThreshold: ""` ferait disparaître l'avertissement de
 * l'écran en donnant l'impression que le réglage est tranché, alors qu'il ne
 * l'est pas.
 */
export function buildEconomicSettingsPayload(
  values: EconomicSettingsFormValues,
): Record<string, string | number> {
  return {
    ...(values.payoutMinThreshold !== "" && {
      payoutMinThreshold: values.payoutMinThreshold,
    }),
    ...(values.payoutDelayDays !== "" && {
      payoutDelayDays: Number(values.payoutDelayDays),
    }),
    ...(values.payoutFeePercent !== "" && {
      payoutFeePercent: values.payoutFeePercent,
    }),
    ...(values.payoutFrequency !== "" && {
      payoutFrequency: values.payoutFrequency,
    }),
    ...(values.payoutValidationMode !== "" && {
      payoutValidationMode: values.payoutValidationMode,
    }),
    ...(values.payoutCurrency !== "" && {
      payoutCurrency: values.payoutCurrency,
    }),
    ...(values.simulatorProviderFeePercent !== "" && {
      simulatorProviderFeePercent: values.simulatorProviderFeePercent,
    }),
  };
}

export interface RevenueSplit {
  price: number;
  /** Frais du prestataire de paiement, prélevés sur le prix. */
  fee: number;
  /** Commission GeBook, prélevée sur ce qui reste APRÈS les frais. */
  commission: number;
  authorRevenue: number;
}

/**
 * Répartition d'une vente entre frais, commission et auteur.
 *
 * L'ordre des prélèvements est la règle, et il n'est pas commutatif : la
 * commission s'applique au **net après frais de paiement**, pas au prix brut.
 * Appliquer les deux taux au prix donnerait un revenu auteur plus faible, et
 * l'écart grandit avec chaque taux — un simulateur qui se trompe là ferait
 * fixer les prix de travers.
 *
 * Une saisie vide ou non numérique vaut zéro plutôt que `NaN` : le simulateur
 * doit rester lisible pendant la frappe, sans afficher « NaN FCFA ».
 */
export function simulateRevenueSplit(input: {
  price: string;
  feePercent: string;
  commissionPercent: string;
}): RevenueSplit {
  const price = Number(input.price) || 0;
  const fee = (price * (Number(input.feePercent) || 0)) / 100;
  const netAfterFee = Math.max(price - fee, 0);
  const commission = (netAfterFee * (Number(input.commissionPercent) || 0)) / 100;

  return {
    price,
    fee,
    commission,
    authorRevenue: Math.max(netAfterFee - commission, 0),
  };
}
