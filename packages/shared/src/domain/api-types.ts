import type { WorkStatus } from "./work-status";

/**
 * Contrats de réponse partagés entre lecteurs serveur, clients navigateur et
 * composants d'administration. Centralise les formes autrefois recopiées
 * localement (`Paginated<T>`, entités du catalogue, commandes, espace…).
 */

export interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface WorkFormat {
  id: string;
  formatType: string;
  label: string | null;
  /** Chaîne décimale : aucun arrondi flottant entre la base et l'écran. */
  price: string;
  currency: string;
  deliveryType: string;
  isAvailable: boolean;
  /** Un extrait gratuit est disponible pour ce format — affiche « Lire un extrait ». */
  hasSample: boolean;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  workCount: number;
}

export interface AuthorOption {
  id: string;
  penName: string;
}

export interface AuthorTranslation {
  locale: "fr" | "en";
  biography: string | null;
  shortBiography: string | null;
}

export type AuthorStatus = "draft" | "active" | "inactive";

export interface AdminAuthor {
  id: string;
  penName: string;
  slug: string;
  photoPath: string | null;
  country: string | null;
  city: string | null;
  status: AuthorStatus;
  payoutMethod?: string | null;
  payoutPhone?: string | null;
  socialLinks?: Record<string, string> | null;
  translations: AuthorTranslation[];
  _count: { works: number };
}

export interface CategoryTranslation {
  locale: "fr" | "en";
  name: string;
  description: string | null;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  status: "active" | "inactive";
  translations: CategoryTranslation[];
  _count: { works: number };
}

export interface WorkFileSummary {
  id: string;
  fileType: "full" | "sample" | "cover" | "supplement";
  originalName: string | null;
  /** Déjà renvoyés par `WorkFileSummary` côté API (voir `admin/dto/work.response.ts`), simplement non déclarés ici. */
  mimeType: string | null;
  fileSize: number | null;
  createdAt: string;
}

export interface AdminWorkFormat {
  id: string;
  formatType: "pdf" | "paper";
  label: string | null;
  price: string;
  deliveryType: "digital_download" | "physical_delivery" | "pickup";
  isAvailable: boolean;
  stockQuantity: number | null;
  unlimitedStock: boolean;
  files: WorkFileSummary[];
  previewStatus: "none" | "pending" | "ready" | "failed";
  previewPageCount: number | null;
}

export interface WorkTranslation {
  locale: "fr" | "en";
  title: string;
  subtitle: string | null;
  shortDescription: string | null;
  description: string | null;
}

export interface AdminWork {
  id: string;
  title: string;
  subtitle: string | null;
  slug: string;
  coverPath: string | null;
  authorId: string;
  categoryId: string | null;
  status: WorkStatus;
  visibility: "private" | "tenant_only" | "public";
  pageCount: number | null;
  /**
   * Champs renvoyés depuis toujours par `GET /admin/works/:id` — la route
   * sérialise la ligne `Work` entière — mais que cette interface ne
   * déclarait pas. Les ajouter ne change aucun contrat d'API : cela rend
   * lisible, côté TypeScript, ce qui arrivait déjà dans la réponse.
   */
  isbn: string | null;
  language: string;
  publicationYear: number | null;
  edition: string | null;
  createdAt: string;
  publishedAt: string | null;
  translations: WorkTranslation[];
}

export interface OrderItem {
  id: string;
  workId: string;
  workFormatId?: string;
  authorId?: string;
  workTitle: string;
  authorName: string;
  formatType: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

export interface AdminOrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  totalAmount: string;
  createdAt: string;
  user: { email: string; firstName: string; lastName: string | null };
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string;
  deliveryFee: string;
  discountAmount: string;
  totalAmount: string;
  currency: string;
  recipientName: string | null;
  deliveryPhone: string | null;
  deliveryCountry: string | null;
  deliveryCity: string | null;
  deliveryDistrict: string | null;
  deliveryAddress: string | null;
  deliveryLandmark: string | null;
  paidAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  items: OrderItem[];
  user: { id: string; email: string; firstName: string; lastName: string | null };
}

export interface AdminTenantProfile {
  id: string;
  slug: string;
  name: string;
  type: string;
  description: string | null;
  logoPath: string | null;
  coverPath: string | null;
  website: string | null;
  socialLinks: Record<string, string> | null;
  status: string;
}

export interface PlatformStatistics {
  publishedWorks: number;
  activeAuthors: number;
  paidOrders: number;
  readers: number;
  revenueCollected: string;
  commissionTotal: string;
  authorNetTotal: string;
  pendingPayout: string;
  availableBalance: string;
}

export interface TenantStatistics {
  publishedWorks: number;
  activeAuthors: number;
  salesCount: number;
  ordersCount: number;
  readersCount: number;
  revenueCollected: string;
  commissionTotal: string;
  authorNetTotal: string;
  pendingPayout: string;
  availableBalance: string;
}

export interface RevenueTimeseriesPoint {
  date: string;
  revenueCollected: string;
}

/** Totaux de toujours d’un auteur — `GET /authors/me/revenue`. */
export interface AuthorRevenue {
  salesCount: number;
  grossTotal: string;
  commissionTotal: string;
  netTotal: string;
  pendingPayout: string;
  availableBalance: string;
}

/** Une vente de l’auteur connecté — `GET /authors/me/sales`. */
export interface AuthorSale {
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

/** Exemplaires vendus jour par jour (B12b) — graphe « Performances ». */
export interface SalesTimeseriesPoint {
  date: string;
  unitsSold: number;
}

/** Ventes agrégées par œuvre pour un espace (B12b). */
export interface TenantWorkSales {
  workId: string;
  workTitle: string;
  authorName: string;
  unitsSold: number;
  grossTotal: string;
  providerFeeTotal: string;
  commissionTotal: string;
  netTotal: string;
}

/** Exemplaires et brut par format (B12b). */
export interface TenantFormatSales {
  formatType: string;
  unitsSold: number;
  grossTotal: string;
}

/** Exemplaires et brut par auteur de l’espace (B12b). */
export interface TenantAuthorSales {
  authorId: string;
  authorName: string;
  unitsSold: number;
  grossTotal: string;
}

export interface DistributionTerms {
  id: string;
  tenantType: string;
  version: number;
  title: string;
  content: string;
  isActive: boolean;
  publishedAt: string;
}
