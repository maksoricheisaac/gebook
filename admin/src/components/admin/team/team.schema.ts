import { z } from "zod";

/**
 * Rôles d'équipe, dans l'ordre décroissant de pouvoir.
 *
 * Cette liste sert l'affichage et la validation du formulaire : elle ne décide
 * de rien. L'API reste seule juge de qui peut attribuer quel rôle — retirer le
 * dernier propriétaire, se rétrograder soi-même — et toute réponse 403/409
 * s'affiche telle quelle.
 */
export const TEAM_ROLES = [
  "owner",
  "admin",
  "editor",
  "author",
  "marketing",
  "finance",
  "viewer",
] as const;

export type TeamRole = (typeof TEAM_ROLES)[number];

export const TEAM_ROLE_LABELS: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Administrateur",
  editor: "Éditeur",
  author: "Auteur",
  marketing: "Marketing",
  finance: "Finance",
  viewer: "Observateur",
};

export interface TeamMember {
  id: string;
  userId: string;
  firstName: string;
  lastName: string | null;
  email: string;
  role: string;
  /** `invited` tant que la personne n'a pas accepté : l'écran le signale. */
  status: string;
  memberSince: string;
}

export const teamInviteSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "L'adresse e-mail est obligatoire.")
    .email("Saisissez une adresse e-mail valide."),
  role: z.enum(TEAM_ROLES),
});

export type TeamInviteFormValues = z.infer<typeof teamInviteSchema>;

export const EMPTY_TEAM_INVITE: TeamInviteFormValues = {
  email: "",
  role: "viewer",
};
