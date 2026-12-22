"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  CheckCircle2,
  Filter,
  Percent,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserSquare2,
} from "lucide-react";

import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { ConfirmDialog } from "@/src/components/ui/confirm-dialog";
import { IdCell } from "@/src/components/admin/shell/id-cell";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { DataRow, DataRowFull, DataTable } from "@/src/components/ui/data-table";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Field, FormError } from "@/src/components/ui/field";
import { Input } from "@/src/components/ui/input";
import { RetryRow, TableSkeleton } from "@/src/components/ui/states";
import { formatDate } from "@gebook/shared/utils/format";
import {
  BASE_LABELS,
  type CommissionRule,
  type CommissionRuleFormValues,
  commissionRuleSchema,
  commissionRuleScopeDetail,
  commissionRuleScopeOf,
  EMPTY_COMMISSION_RULE,
  TENANT_TYPE_LABELS,
} from "./commission-rule.schema";
import { useCommissionRules } from "./use-commission-rules";

const EMPTY_RULES: CommissionRule[] = [];

/**
 * Administration des règles de commission.
 *
 * La modification et la suppression n'affectent **que les ventes futures** :
 * les répartitions déjà figées conservent leurs montants (règles n° 13 et 14).
 * L'interface le dit explicitement, parce que c'est exactement le point sur
 * lequel un administrateur peut se tromper — croire qu'il corrige le passé.
 */
export function CommissionRuleManager() {
  const [editing, setEditing] = useState<CommissionRule | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<CommissionRule | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CommissionRuleFormValues>({
    resolver: zodResolver(commissionRuleSchema),
    defaultValues: EMPTY_COMMISSION_RULE,
  });

  const { rulesQuery, tenants, createMutation, updateMutation, deleteMutation } =
    useCommissionRules({
      editing,
      onSaved: () => {
        setEditing(null);
        reset(EMPTY_COMMISSION_RULE);
        setServerError(null);
        setIsFormOpen(false);
      },
      onDeleteReset: (clearServerError) => {
        setToDelete(null);
        if (clearServerError) {
          setServerError(null);
        }
      },
      onServerError: setServerError,
    });
  const { data, isLoading, isError, refetch } = rulesQuery;

  // `useWatch` plutôt que le `watch()` rendu par `useForm()` : ce dernier est
  // une fonction que le React Compiler ne sait pas mémoïser (`react-hooks/incompatible-library`).
  const selectedScope = useWatch({ control, name: "scope" });
  const isEditingAuthorRule = editing !== null && editing.authorId !== null;

  const startCreate = (): void => {
    setEditing(null);
    setServerError(null);
    reset(EMPTY_COMMISSION_RULE);
    setIsFormOpen(true);
  };

  const startEdit = (rule: CommissionRule): void => {
    setEditing(rule);
    setServerError(null);
    reset({
      name: rule.name,
      // `author` n'est pas une portée sélectionnable ici (voir
      // `CREATABLE_SCOPES`) : affichée comme « générale » dans le formulaire,
      // mais `editing.authorId` (conservé) empêche le sélecteur de portée de
      // s'afficher et empêche la mutation de toucher tenantId/tenantType.
      scope: rule.tenantId ? "tenant" : rule.tenantType ? "tenant_type" : "global",
      tenantId: rule.tenantId ?? undefined,
      tenantType: rule.tenantType ?? undefined,
      commissionType: rule.commissionType,
      commissionValue: rule.commissionValue,
      calculationBase: rule.calculationBase,
      effectiveFrom: rule.effectiveFrom.slice(0, 10),
      status: rule.status,
    });
    setIsFormOpen(true);
  };

  const rules = data?.data ?? EMPTY_RULES;
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rules;
    return rules.filter((rule) => rule.name.toLowerCase().includes(query));
  }, [rules, search]);

  const activeCount = rules.filter((rule) => rule.status === "active").length;
  const generalCount = rules.filter(
    (rule) => commissionRuleScopeOf(rule) === "global",
  ).length;
  const scopedCount = rules.length - generalCount;

  return (
    <div className="space-y-6">
      <AdminStatGrid>
        <AdminStatCard
          label="Règles"
          value={data?.meta.total ?? rules.length}
          icon={Percent}
        />
        <AdminStatCard label="Actives" value={activeCount} icon={CheckCircle2} />
        <AdminStatCard label="Générales" value={generalCount} icon={UserSquare2} />
        <AdminStatCard
          label="À portée réduite"
          value={scopedCount}
          hint="Limitées à un espace ou un type d’espace"
          icon={Filter}
        />
      </AdminStatGrid>

      <AdminTablePanel
        title="Règles en place"
        description="Modifier ou supprimer une règle ne change aucune vente déjà conclue : les montants sont figés au moment du paiement."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:flex-none">
              <Search
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                placeholder="Rechercher…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-9 w-full pl-8 sm:w-48"
                aria-label="Rechercher une règle"
              />
            </div>
            <Button type="button" size="sm" onClick={startCreate}>
              <Plus aria-hidden />
              Nouvelle règle
            </Button>
          </div>
        }
      >
        {isLoading && <TableSkeleton rows={3} columns={6} />}
        {isError && <RetryRow onRetry={() => void refetch()} label="règles" />}

        {!isLoading && !isError && (
          <DataTable
            caption="Règles de commission"
            className="rounded-none border-0"
            head={
              <>
                <th scope="col">#</th>
                <th scope="col">Règle</th>
                <th scope="col">Taux</th>
                <th scope="col">Base de calcul</th>
                <th scope="col">En vigueur</th>
                <th scope="col">Statut</th>
                <th scope="col" className="text-right!">
                  Actions
                </th>
              </>
            }
          >
            {filtered.length === 0 ? (
              <DataRowFull colSpan={7}>
                {search
                  ? "Aucune règle ne correspond à cette recherche."
                  : "Aucune règle de commission pour le moment."}
              </DataRowFull>
            ) : (
              filtered.map((rule) => (
                <DataRow key={rule.id}>
                  <td>
                    <IdCell id={rule.id} />
                  </td>
                  <td>
                    <span className="text-secondary font-medium">{rule.name}</span>
                    <span className="type-caption block">
                      {commissionRuleScopeDetail(rule)}
                    </span>
                  </td>
                  <td className="tnum text-secondary">
                    {rule.commissionType === "percentage"
                      ? `${Number(rule.commissionValue)} %`
                      : `${Number(rule.commissionValue)} FCFA / ex.`}
                  </td>
                  <td className="text-muted-foreground">
                    {BASE_LABELS[rule.calculationBase]}
                  </td>
                  <td className="text-muted-foreground">
                    {formatDate(rule.effectiveFrom)}
                  </td>
                  <td>
                    <Badge variant={rule.status === "active" ? "success" : "neutral"}>
                      {rule.status === "active" ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td>
                    <div className="flex justify-end">
                      <DataTableActionMenu
                        triggerLabel={`Actions — règle ${rule.name}`}
                        actions={[
                          {
                            label: "Modifier",
                            icon: Pencil,
                            onSelect: () => startEdit(rule),
                          },
                          { type: "separator" },
                          {
                            label: "Supprimer",
                            icon: Trash2,
                            destructive: true,
                            onSelect: () => setToDelete(rule),
                          },
                        ]}
                      />
                    </div>
                  </td>
                </DataRow>
              ))
            )}
          </DataTable>
        )}
      </AdminTablePanel>

      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) {
            setEditing(null);
            setServerError(null);
            reset(EMPTY_COMMISSION_RULE);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? `Modifier « ${editing.name} »` : "Nouvelle règle"}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={handleSubmit((values) =>
              editing
                ? updateMutation.mutate({ ...values, id: editing.id })
                : createMutation.mutate(values),
            )}
          >
            <DialogBody className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormError message={serverError ?? undefined} />
              </div>

              <Field
                id="rule-name"
                label="Nom"
                required
                error={errors.name?.message}
                className="sm:col-span-2"
              >
                <Input {...register("name")} placeholder="Commission générale 2026" />
              </Field>

              {isEditingAuthorRule ? (
                <div className="border-border bg-paper-100/70 type-caption rounded-md border p-3 sm:col-span-2">
                  Portée : propre à {editing?.author?.penName ?? "un auteur"} — non
                  modifiable depuis cette page (aucun sélecteur d’auteur global ici).
                </div>
              ) : (
                <>
                  <Field
                    id="rule-scope"
                    label="Portée"
                    required
                    error={errors.scope?.message}
                    className="sm:col-span-2"
                  >
                    <select
                      {...register("scope")}
                      className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <option value="global">Générale (tous les tenants)</option>
                      <option value="tenant">Un tenant précis</option>
                      <option value="tenant_type">Un type de tenant</option>
                    </select>
                  </Field>

                  {selectedScope === "tenant" && (
                    <Field
                      id="rule-tenant"
                      label="Tenant"
                      required
                      error={errors.tenantId?.message}
                      className="sm:col-span-2"
                    >
                      <select
                        {...register("tenantId")}
                        className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <option value="">— Choisir —</option>
                        {tenants.map((tenant) => (
                          <option key={tenant.id} value={tenant.id}>
                            {tenant.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}

                  {selectedScope === "tenant_type" && (
                    <Field
                      id="rule-tenant-type"
                      label="Type de tenant"
                      required
                      error={errors.tenantType?.message}
                      className="sm:col-span-2"
                    >
                      <select
                        {...register("tenantType")}
                        className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <option value="">— Choisir —</option>
                        {Object.entries(TENANT_TYPE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                </>
              )}

              <Field
                id="rule-type"
                label="Type"
                required
                error={errors.commissionType?.message}
              >
                <select
                  {...register("commissionType")}
                  className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                >
                  <option value="percentage">Pourcentage</option>
                  <option value="fixed">Montant fixe (par exemplaire)</option>
                </select>
              </Field>

              <Field
                id="rule-value"
                label="Valeur"
                required
                error={errors.commissionValue?.message}
              >
                <Input {...register("commissionValue")} inputMode="decimal" />
              </Field>

              <Field
                id="rule-base"
                label="Base de calcul"
                required
                error={errors.calculationBase?.message}
              >
                <select
                  {...register("calculationBase")}
                  className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                >
                  <option value="after_provider_fee">
                    Net après frais du prestataire
                  </option>
                  <option value="gross_amount">Montant brut</option>
                </select>
              </Field>

              <Field
                id="rule-from"
                label="En vigueur à partir du"
                required
                error={errors.effectiveFrom?.message}
              >
                <Input type="date" {...register("effectiveFrom")} />
              </Field>

              {editing && (
                <Field
                  id="rule-status"
                  label="Statut"
                  required
                  error={errors.status?.message}
                >
                  <select
                    {...register("status")}
                    className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-md border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </Field>
              )}
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsFormOpen(false)}>
                Annuler
              </Button>
              <Button
                type="submit"
                isLoading={
                  isSubmitting || createMutation.isPending || updateMutation.isPending
                }
              >
                {!editing && <Plus aria-hidden />}
                {editing ? "Enregistrer les modifications" : "Créer la règle"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer cette règle ?"
        description={`« ${toDelete?.name ?? ""} » ne s’appliquera plus aux prochaines ventes. Les répartitions déjà calculées conservent leurs montants.`}
        confirmLabel="Supprimer"
        isPending={deleteMutation.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </div>
  );
}
