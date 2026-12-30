import type { WorkStatus } from "@gebook/shared/domain/work-status";

export interface WorkListItem {
  id: string;
  title: string;
  slug: string;
  status: WorkStatus;
  authorId: string;
  categoryId: string | null;
  pageCount: number | null;
  publishedAt: string | null;
}

export interface WorkStats {
  total: number;
  published: number;
  submitted: number;
  draft: number;
}

export interface WorkCategoryOption {
  id: string;
  name: string;
}
