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
