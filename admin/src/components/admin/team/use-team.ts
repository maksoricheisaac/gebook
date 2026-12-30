"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { adminErrorMessage, adminFetch } from "@/src/lib/api/admin-api";
import type { Paginated } from "@gebook/shared/domain/api-types";
import {
  TEAM_ROLE_LABELS,
  type TeamInviteFormValues,
  type TeamMember,
} from "./team.schema";

/** Taille de page du tableau de l’équipe. */
export const TEAM_PER_PAGE = 20;

interface UseTeamManagerOptions {
  onInvited: () => void;
  onInviteError: (message: string) => void;
  /** Appelé après un retrait, abouti ou non : la boîte de confirmation se referme. */
  onRemoveSettled: () => void;
  /** Le nom du membre retiré, connu de l'écran seul, qui tient la ligne visée. */
  removedMemberName: () => string | undefined;
}

/**
 * Données de l'équipe de l'espace actif.
 *
 * Trois mutations pour trois gestes de nature différente : l'invitation est
 * une création validée, donc son erreur s'affiche dans la modale ; le
 * changement de rôle et le retrait se font depuis le tableau, et leur erreur
 * passe par une notification — il n'y a pas de formulaire où l'afficher.
 */
export function useTeamManager(
  page: number,
  { onInvited, onInviteError, onRemoveSettled, removedMemberName }: UseTeamManagerOptions,
) {
  const queryClient = useQueryClient();

  const listQuery = useQuery({
    queryKey: ["admin", "team", page],
    queryFn: () =>
      adminFetch<Paginated<TeamMember>>(`/team?page=${page}&perPage=${TEAM_PER_PAGE}`),
  });

  /*
   * Les cartes « Propriétaires » et « Administrateurs » comptaient les rôles
   * dans la liste reçue. Depuis que cette liste est paginée, ce calcul ne
   * compterait que la page courante : les deux chiffres viennent du serveur,
   * qui seul connaît le total. `perPage=1` — seul `meta.total` nous intéresse.
   */
  const ownerCountQuery = useQuery({
    queryKey: ["admin", "team", "count", "owner"],
    queryFn: () => adminFetch<Paginated<TeamMember>>("/team?role=owner&perPage=1"),
    select: (response) => response.meta.total,
  });

  const adminCountQuery = useQuery({
    queryKey: ["admin", "team", "count", "admin"],
    queryFn: () => adminFetch<Paginated<TeamMember>>("/team?role=admin&perPage=1"),
    select: (response) => response.meta.total,
  });

  const invalidate = (): Promise<void> =>
    queryClient.invalidateQueries({ queryKey: ["admin", "team"] });

  const inviteMutation = useMutation({
    mutationFn: (values: TeamInviteFormValues) =>
      adminFetch<TeamMember>("/team", { method: "POST", body: values }),
    onSuccess: async (member) => {
      onInvited();
      toast.success(`${member.firstName} a rejoint l'équipe.`);
      await invalidate();
    },
    onError: (error: unknown) => onInviteError(adminErrorMessage(error)),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      adminFetch<TeamMember>(`/team/${id}`, {
        method: "PATCH",
        body: { role },
      }),
    onSuccess: async (member) => {
      toast.success(
        `Rôle de ${member.firstName} mis à jour : ${TEAM_ROLE_LABELS[member.role]}.`,
      );
      await invalidate();
    },
    onError: (error: unknown) => toast.error(adminErrorMessage(error)),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => adminFetch<void>(`/team/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      // Le nom est lu AVANT la fermeture : une fois la ligne visée relâchée,
      // il n'y a plus de quoi composer le message.
      const name = removedMemberName();
      onRemoveSettled();
      toast.success(name ? `${name} a été retiré de l'équipe.` : "Membre retiré.");
      await invalidate();
    },
    onError: (error: unknown) => {
      onRemoveSettled();
      toast.error(adminErrorMessage(error));
    },
  });

  return {
    listQuery,
    ownerCountQuery,
    adminCountQuery,
    inviteMutation,
    updateRoleMutation,
    removeMutation,
  };
}
