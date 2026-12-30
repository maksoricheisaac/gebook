"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Crown, Shield, Trash2, UserPlus, Users } from "lucide-react";

import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { Button } from "@gebook/shared/ui/button";
import { IdCell } from "@gebook/shared/ui/id-cell";
import { DataRow, DataRowFull, DataTable } from "@gebook/shared/ui/data-table";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gebook/shared/ui/dialog";
import { Field, FormError } from "@gebook/shared/ui/field";
import { Input, Select } from "@gebook/shared/ui/input";
import { ErrorState, RetryRow, TableSkeleton } from "@gebook/shared/ui/states";
import { AdminApiError } from "@/src/lib/api/admin-api";
import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import { useTeamManager } from "./use-team";
import {
  EMPTY_TEAM_INVITE,
  TEAM_ROLE_LABELS,
  TEAM_ROLES,
  teamInviteSchema,
  type TeamInviteFormValues,
  type TeamMember,
} from "./team.schema";

const EMPTY_MEMBERS: TeamMember[] = [];

/**
 * Gestion de l'équipe de l'espace actif (`/admin/team`, brief §7).
 *
 * Le rôle de chaque ligne se change directement dans le tableau (un
 * `<select>` par membre) plutôt que par une page d'édition séparée — il n'y a
 * qu'un seul champ à modifier, un `select` par ligne reste plus rapide qu'une
 * modale pour ce geste précis. Seule l'invitation, qui est une vraie création
 * avec validation, vit dans une modale. L'API reste seule juge de qui peut
 * faire quoi (propriétaire, dernier propriétaire…) : toute réponse 403/409
 * s'affiche telle quelle.
 */
export function TeamManager() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [toRemove, setToRemove] = useState<TeamMember | null>(null);
  const [page, setPage] = useState(1);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TeamInviteFormValues>({
    resolver: zodResolver(teamInviteSchema),
    defaultValues: EMPTY_TEAM_INVITE,
  });

  const {
    listQuery,
    ownerCountQuery,
    adminCountQuery,
    inviteMutation,
    updateRoleMutation,
    removeMutation,
  } = useTeamManager(page, {
    onInvited: () => {
      reset(EMPTY_TEAM_INVITE);
      setServerError(null);
      setIsInviteOpen(false);
    },
    onInviteError: setServerError,
    onRemoveSettled: () => setToRemove(null),
    removedMemberName: () => toRemove?.firstName,
  });

  const { data: response, isLoading, isError, error, refetch } = listQuery;

  /*
   * Un administrateur de la plateforme n'appartient à aucun espace : l'API
   * répond 403 avec sa raison (« Sélectionnez d'abord une maison d'édition
   * active… »). La montrer vaut mieux qu'un « réessayer » qui échouera
   * toujours — même traitement que le journal d'activité.
   */
  if (isError && error instanceof AdminApiError && error.statusCode === 403) {
    return <ErrorState title="Aucun espace sélectionné" description={error.message} />;
  }

  const members = response?.data ?? EMPTY_MEMBERS;

  return (
    <div className="space-y-6">
      <AdminStatGrid columns={3}>
        <AdminStatCard label="Membres" value={response?.meta.total ?? 0} icon={Users} />
        <AdminStatCard
          label="Propriétaires"
          value={ownerCountQuery.data ?? 0}
          icon={Crown}
        />
        <AdminStatCard
          label="Administrateurs"
          value={adminCountQuery.data ?? 0}
          icon={Shield}
        />
      </AdminStatGrid>

      <AdminTablePanel
        title="Équipe"
        description={response ? `${response.meta.total} au total.` : undefined}
        actions={
          <Button type="button" size="sm" onClick={() => setIsInviteOpen(true)}>
            <UserPlus aria-hidden />
            Inviter
          </Button>
        }
      >
        {isLoading ? (
          <TableSkeleton rows={4} columns={5} />
        ) : isError ? (
          <RetryRow onRetry={() => void refetch()} label="l'équipe" />
        ) : (
          <DataTable
            caption="Membres de l'espace actif"
            className="rounded-none border-0"
            head={
              <>
                <th scope="col">#</th>
                <th scope="col">Membre</th>
                <th scope="col">Rôle</th>
                <th scope="col">Membre depuis</th>
                <th scope="col" className="text-right!">
                  Actions
                </th>
              </>
            }
          >
            {members.length === 0 ? (
              <DataRowFull colSpan={5}>Aucun membre pour le moment.</DataRowFull>
            ) : (
              members.map((member) => (
                <DataRow key={member.id}>
                  <td>
                    <IdCell id={member.id} />
                  </td>
                  <td>
                    <span className="text-secondary flex items-center gap-2 font-medium">
                      {member.firstName} {member.lastName ?? ""}
                      {member.status === "invited" && (
                        <span className="bg-accent-muted text-accent-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                          En attente d&apos;acceptation
                        </span>
                      )}
                    </span>
                    <span className="text-muted-foreground block text-sm">
                      {member.email}
                    </span>
                  </td>
                  <td>
                    <Select
                      value={member.role}
                      disabled={updateRoleMutation.isPending}
                      onChange={(event) =>
                        updateRoleMutation.mutate({
                          id: member.id,
                          role: event.target.value,
                        })
                      }
                      className="w-auto"
                    >
                      {TEAM_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {TEAM_ROLE_LABELS[role]}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="text-muted-foreground">
                    {new Date(member.memberSince).toLocaleDateString("fr-FR")}
                  </td>
                  <td>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:bg-destructive-muted"
                        onClick={() => setToRemove(member)}
                      >
                        <Trash2 aria-hidden />
                        <span className="sr-only">
                          Retirer {member.firstName} {member.lastName ?? ""}
                        </span>
                      </Button>
                    </div>
                  </td>
                </DataRow>
              ))
            )}
          </DataTable>
        )}

        {response && (
          <AdminPagination
            page={response.meta.page}
            totalPages={response.meta.totalPages}
            perPage={response.meta.perPage}
            total={response.meta.total}
            noun="Membre"
            onPageChange={setPage}
          />
        )}
      </AdminTablePanel>

      <Dialog
        open={isInviteOpen}
        onOpenChange={(open) => {
          setIsInviteOpen(open);
          if (!open) {
            setServerError(null);
            reset(EMPTY_TEAM_INVITE);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Inviter un membre</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit((values) => inviteMutation.mutate(values))}>
            <DialogBody className="space-y-5">
              <FormError message={serverError ?? undefined} />
              <p className="text-muted-foreground text-sm">
                {
                  "La personne doit déjà avoir un compte GeBook (lecteur) pour rejoindre l'équipe."
                }
              </p>

              <Field
                id="team-invite-email"
                label="Adresse e-mail"
                required
                error={errors.email?.message}
              >
                <Input type="email" autoComplete="email" {...register("email")} />
              </Field>

              <Field id="team-invite-role" label="Rôle" required>
                <Select {...register("role")}>
                  {TEAM_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {TEAM_ROLE_LABELS[role]}
                    </option>
                  ))}
                </Select>
              </Field>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsInviteOpen(false)}
              >
                Annuler
              </Button>
              <Button type="submit" isLoading={isSubmitting || inviteMutation.isPending}>
                <UserPlus aria-hidden />
                Inviter
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toRemove !== null}
        title="Retirer ce membre ?"
        description={
          toRemove
            ? `${toRemove.firstName} ${toRemove.lastName ?? ""} perdra immédiatement l’accès à cet espace. Son appartenance reste tracée, et la réinviter lui rendra l’accès après une nouvelle acceptation de sa part.`
            : ""
        }
        confirmLabel="Retirer"
        isPending={removeMutation.isPending}
        onCancel={() => setToRemove(null)}
        onConfirm={() => toRemove && removeMutation.mutate(toRemove.id)}
      />
    </div>
  );
}
