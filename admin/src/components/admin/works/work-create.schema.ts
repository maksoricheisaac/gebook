import { z } from "zod";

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

export const workCreateSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire.").max(255),
  slug: z
    .string()
    .trim()
    .min(1, "Le slug est obligatoire.")
    .max(280)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Minuscules, chiffres et tirets uniquement."),
  authorId: z.string().min(1, "Choisissez un auteur."),
  categoryId: z.string().optional(),
});

export type WorkCreateFormValues = z.infer<typeof workCreateSchema>;

export const EMPTY_WORK_CREATE: WorkCreateFormValues = {
  title: "",
  slug: "",
  authorId: "",
  categoryId: "",
};
