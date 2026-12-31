"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  AlertTriangle,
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
  AdminPanel,
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
import { Badge } from "@gebook/shared/ui/badge";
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
import { Input } from "@gebook/shared/ui/input";
import { RetryRow, TableSkeleton } from "@gebook/shared/ui/states";
import { formatDate, formatDateTime } from "@gebook/shared/utils/format";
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
import {
  commissionRuleHistory,
  type CommissionRuleLogEntry,
} from "./commission-rule-history";
import { ruleInsights, SCOPE_LABELS, type RuleInsight } from "./commission-rule-scope";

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

  const {
    rulesQuery,
    historyQuery,
    tenants,
    createMutation,
    updateMutation,
    deleteMutation,
  } = useCommissionRules({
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

  /*
   * Portée de chaque règle, et règles qui la précèdent. `selectRule()` côté
   * API arbitre déjà ; l'écran taisait le résultat, au point qu'une règle
   * saisie pouvait n'être jamais appliquée sans que personne ne le voie.
   */
  const insights = useMemo(
    () =>
      ruleInsights(
        rules,
        new Map(tenants.map((tenant) => [tenant.id, tenant.type])),
        new Date(),
      ),
    [rules, tenants],
  );
  const maskedCount = [...insights.values()].filter((i) => i.maskedBy !== null).length;

  const activeCount = rules.filter((rule) => rule.status === "active").length;
  const generalCount = rules.filter(
    (rule) => commissionRuleScopeOf(rule) === "global",
  ).length;
  const scopedCount = rules.length - generalCount;
  /*
   * L'écran charge toutes les règles en une page (voir `useCommissionRules`).
   * Si la plateforme en compte davantage que le plafond du serveur, l'analyse
   * de portée et la recherche portent sur une partie seulement : il faut le
   * dire, pas le taire.
   */
  const truncated = (data?.meta.total ?? 0) > rules.length;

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

      {truncated && (
        <div
          role="alert"
          className="border-warning/40 bg-warning-muted rounded-card border p-4"
        >
          <p className="type-field text-warning-foreground flex items-center gap-2">
            <AlertTriangle aria-hidden className="size-4" />
            Analyse partielle
          </p>
          <p className="type-secondary text-warning-foreground/80 mt-1">
            Cet écran lit {rules.length} règles sur {data?.meta.total}. La colonne «
            Portée » et la recherche ne portent que sur celles-ci : une règle absente de
            cette liste peut en masquer une autre sans que ce tableau le signale.
          </p>
        </div>
      )}

      {maskedCount > 0 && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 rounded-card border p-4"
        >
          <p className="type-field text-destructive flex items-center gap-2">
            <AlertTriangle aria-hidden className="size-4" />
            {maskedCount === 1
              ? "Une règle ne s’appliquera jamais"
              : `${maskedCount} règles ne s’appliqueront jamais`}
          </p>
          <p className="type-secondary mt-1">
            À portée égale, c’est la règle entrée en vigueur le plus récemment qui
            l’emporte. Les règles concernées sont signalées dans le tableau.
          </p>
        </div>
      )}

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
                <th scope="col">Portée</th>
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
              <DataRowFull colSpan={8}>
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
                    {insights.get(rule.id)?.maskedBy && (
                      <span className="type-secondary text-destructive mt-0.5 flex items-start gap-1.5">
                        <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                        Jamais appliquée : « {insights.get(rule.id)?.maskedBy?.name} » a
                        la même portée et est entrée en vigueur plus tard.
                      </span>
                    )}
                  </td>
                  <td>
                    <ScopeCell rule={rule} insight={insights.get(rule.id)} />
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

      <RuleHistory
        entries={historyQuery.data?.data}
        isLoading={historyQuery.isLoading}
        isError={historyQuery.isError}
        onRetry={() => void historyQuery.refetch()}
        rules={rules}
      />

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
                <div className="border-border bg-paper-100/70 type-secondary rounded-card border p-3 sm:col-span-2">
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
                      className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-field border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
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
                        className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-field border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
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
                        className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-field border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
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
                  className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-field border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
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
                  className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-field border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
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
                    className="border-border bg-card focus-visible:ring-primary/40 h-11 w-full rounded-field border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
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

/**
 * Portée d'une règle : son niveau, sa cible, et ce qui la précède.
 *
 * Le recouvrement des portées est voulu — c'est la raison d'être de la
 * hiérarchie. Ce qui ne doit pas rester muet, c'est le nombre de règles plus
 * spécifiques qui passeront avant celle-ci : sans ce chiffre, un taux saisi
 * ici semble s'appliquer partout.
 */
function ScopeCell({
  rule,
  insight,
}: {
  rule: CommissionRule;
  insight: RuleInsight | undefined;
}) {
  const scope = commissionRuleScopeOf(rule);

  return (
    <div className="min-w-0">
      <Badge variant={scope === "global" ? "neutral" : "info"}>
        {SCOPE_LABELS[scope]}
      </Badge>
      <span className="type-secondary mt-1 block">{commissionRuleScopeDetail(rule)}</span>
      {insight !== undefined && insight.moreSpecificCount > 0 && (
        <span className="type-secondary mt-0.5 block">
          {insight.moreSpecificCount === 1
            ? "1 règle plus spécifique passe avant."
            : `${insight.moreSpecificCount} règles plus spécifiques passent avant.`}
        </span>
      )}
    </div>
  );
}

/**
 * Historique des règles — panneau du document validé.
 *
 * Alimenté par le journal d'activité réel (`entityType: commission_rule`), pas
 * par une liste reconstituée : chaque ligne correspond à une écriture de
 * `AdminCommissionRulesService`. Le journal est immuable, donc l'historique
 * aussi.
 */
function RuleHistory({
  entries,
  isLoading,
  isError,
  onRetry,
  rules,
}: {
  entries: CommissionRuleLogEntry[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  rules: readonly CommissionRule[];
}) {
  const lines = commissionRuleHistory(entries ?? [], rules);

  return (
    <AdminPanel
      title="Historique des règles"
      description="Les dix dernières écritures du journal d'activité. Les entrées ne peuvent pas être modifiées."
    >
      {isLoading ? (
        <p className="type-secondary">Chargement…</p>
      ) : isError ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="type-secondary">L’historique n’a pas pu être chargé.</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Réessayer
          </Button>
        </div>
      ) : lines.length === 0 ? (
        <p className="type-secondary">
          Aucune règle n’a encore été créée, modifiée ou supprimée.
        </p>
      ) : (
        <ol className="space-y-3">
          {lines.map((line) => (
            <li key={line.id} className="border-border border-l-2 pl-3">
              <p className="text-secondary type-secondary">
                {line.text}
                {line.actor !== null && ` — par ${line.actor}`}
              </p>
              <p className="type-secondary">{formatDateTime(line.createdAt)}</p>
            </li>
          ))}
        </ol>
      )}
    </AdminPanel>
  );
}
