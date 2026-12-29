export interface RevenueTimeseriesPoint {
  date: string;
  revenueCollected: string;
}

export interface PlatformStatisticsResponse {
  publishedWorks: number;
  activeAuthors: number;
  paidOrders: number;
  readers: number;
  /** Chiffre d'affaires encaissé, somme des paiements réellement confirmés. */
  revenueCollected: string;
  commissionTotal: string;
  authorNetTotal: string;
  pendingPayout: string;
  /** Part disponible pour un reversement, tous auteurs confondus (Phase 7). */
  availableBalance: string;
}

export interface TenantStatisticsResponse {
  publishedWorks: number;
  activeAuthors: number;
  /** Nombre de lignes vendues (une `SaleDistribution` par ligne de commande), pas de commandes. */
  salesCount: number;
  /** Commandes distinctes contenant au moins une ligne de ce tenant, sur la période. */
  ordersCount: number;
  /** Lecteurs distincts ayant acheté au moins une ligne de ce tenant, sur la période. */
  readersCount: number;
  revenueCollected: string;
  commissionTotal: string;
  authorNetTotal: string;
  pendingPayout: string;
  /** Part disponible pour un reversement, pour ce tenant (Phase 7). */
  availableBalance: string;
}

export interface AuthorSaleResponse {
  id: string;
  orderNumber: string;
  workTitle: string;
  formatType: string;
  quantity: number;
  grossAmount: string;
  providerFee: string;
  gebookCommissionAmount: string;
  authorNetAmount: string;
  payoutStatus: string;
  soldAt: string;
}

export interface AuthorRevenueResponse {
  salesCount: number;
  grossTotal: string;
  commissionTotal: string;
  netTotal: string;
  /**
   * Part encore au statut `pending` (Phase 7 : ne s'y trouve plus qu'un très
   * bref instant, une vente devenant `available` dès son figeage — vaut donc
   * `0` en pratique tant qu'aucun mécanisme de reversement réel n'introduit
   * un vrai délai de rétention).
   */
  pendingPayout: string;
  /** Part disponible pour un reversement, aucun n'ayant encore réellement eu lieu. */
  availableBalance: string;
}

/**
 * Ventes agrégées par œuvre, pour un espace (tâche B12b).
 *
 * Les libellés viennent des instantanés de `order_items` — le titre et la
 * signature tels qu'ils étaient au moment de l'achat, jamais le catalogue
 * d'aujourd'hui (règle n° 6).
 */
export interface TenantWorkSalesResponse {
  workId: string;
  workTitle: string;
  authorName: string;
  /** Exemplaires, pas lignes de commande : somme des quantités. */
  unitsSold: number;
  grossTotal: string;
  /** Frais du prestataire de paiement, retranchés du brut avant la commission.
   * Exposé pour que le tableau se referme : brut = frais + commission + net. */
  providerFeeTotal: string;
  commissionTotal: string;
  netTotal: string;
}

/** Répartition des exemplaires vendus par format (B12b). */
export interface TenantFormatSalesResponse {
  formatType: string;
  unitsSold: number;
  grossTotal: string;
}

/** Ventes agrégées par auteur d'un espace (B12b). */
export interface TenantAuthorSalesResponse {
  authorId: string;
  authorName: string;
  unitsSold: number;
  grossTotal: string;
}

/** Exemplaires vendus jour par jour, pour le graphe « Performances ». */
export interface SalesTimeseriesPoint {
  date: string;
  unitsSold: number;
}
