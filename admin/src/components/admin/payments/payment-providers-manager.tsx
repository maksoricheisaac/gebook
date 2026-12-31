"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  CircleAlert,
  PlugZap,
  Power,
  PowerOff,
  Settings,
  Star,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
import { DataTableActionMenu } from "@/src/components/admin/shell/data-table-action-menu";
import { Badge } from "@gebook/shared/ui/badge";
import { Button } from "@gebook/shared/ui/button";
import { ConfirmDialog } from "@gebook/shared/ui/confirm-dialog";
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
import {
  type AdminPaymentProvider,
  capabilitiesOf,
  type CapabilitiesState,
  type ConnectionTestResponse,
} from "./payment-providers.types";
import { usePaymentProviders } from "./use-payment-providers";

/**
 * Superadmin → Paramètres → Paiements.
 *
 * Les identifiants (URL d'API, clés, jetons) se saisissent désormais depuis
 * cette page — chiffrés en base (`EncryptionService`, AES-256-GCM) — plutôt
 * que dans `.env` du serveur : plus besoin d'un redéploiement pour faire
 * pivoter une clé. `credentialFields` ne porte jamais la valeur réelle, que
 * ce champ soit renseigné ou non (`hasValue`) : le formulaire « Configurer »
 * n'affiche donc jamais un identifiant existant, seulement s'il est présent —
 * un champ laissé vide à l'enregistrement conserve la valeur déjà en place.
 *
 * `status` (actif/inactif) reste immédiat, sans passer par le formulaire :
 * `PaymentsService#resolveProvider` relit cette colonne à chaque paiement.
 */
export function PaymentProvidersManager() {
  const [testResults, setTestResults] = useState<Record<string, ConnectionTestResponse>>(
    {},
  );
  const [configuring, setConfiguring] = useState<AdminPaymentProvider | null>(null);
  const [credentialValues, setCredentialValues] = useState<Record<string, string>>({});
  const [capabilities, setCapabilities] = useState<CapabilitiesState | null>(null);
  const [configError, setConfigError] = useState<string | undefined>();
  const [toDelete, setToDelete] = useState<AdminPaymentProvider | null>(null);

  const {
    providersQuery,
    statusMutation,
    testMutation,
    configurationMutation,
    defaultMutation,
    deleteMutation,
  } = usePaymentProviders({
    configuringCode: configuring?.code,
    onTested: (result) =>
      setTestResults((current) => ({ ...current, [result.code]: result })),
    onConfigured: () => {
      setConfiguring(null);
      setConfigError(undefined);
    },
    onConfigureError: setConfigError,
    onDeleted: () => setToDelete(null),
  });
  const { data, isLoading, isError, refetch } = providersQuery;

  const openConfigure = (provider: AdminPaymentProvider): void => {
    setConfiguring(provider);
    setCredentialValues({});
    setCapabilities(capabilitiesOf(provider));
    setConfigError(undefined);
  };

  const submitConfiguration = (): void => {
    if (!configuring || !capabilities) return;
    const credentials = Object.fromEntries(
      Object.entries(credentialValues).filter(([, value]) => value.trim().length > 0),
    );
    configurationMutation.mutate({
      ...(Object.keys(credentials).length > 0 ? { credentials } : {}),
      ...capabilities,
    });
  };

  const providers = data?.data ?? [];
  const activeCount = providers.filter((p) => p.status === "active").length;
  const configuredCount = providers.filter((p) => p.configured).length;
  const productionCount = providers.filter((p) => p.environment === "production").length;
  /*
   * Les trois décomptes ci-dessus portent sur la page reçue. Elle contient la
   * totalité des prestataires tant qu'il y en a moins de cent (le plafond
   * demandé) ; au-delà, l'écran le dit au lieu de présenter un total faux.
   */
  const partial = (data?.meta.total ?? 0) > providers.length;

  return (
    <div className="space-y-6">
      <AdminStatGrid columns={4}>
        <AdminStatCard
          label="Prestataires"
          value={data?.meta.total ?? 0}
          hint={partial ? `${providers.length} affichés` : undefined}
          icon={Wallet}
        />
        <AdminStatCard label="Actifs" value={activeCount} icon={CheckCircle2} />
        <AdminStatCard
          label="Configurés"
          value={configuredCount}
          hint={
            providers.length - configuredCount > 0
              ? `${providers.length - configuredCount} sans identifiants`
              : undefined
          }
          icon={PlugZap}
        />
        <AdminStatCard
          label="En production"
          value={productionCount}
          hint={
            productionCount === 0
              ? "Tout est en sandbox"
              : "Vérifiez avant toute activation"
          }
          icon={CircleAlert}
        />
      </AdminStatGrid>

      <AdminTablePanel
        title="Prestataires de paiement et de reversement"
        description="Le pay-in (encaissement) et le payout (reversement) sont deux capacités indépendantes : un même prestataire peut n'offrir que l'une des deux."
      >
        {isLoading && <TableSkeleton rows={4} columns={7} />}
        {isError && <RetryRow onRetry={() => void refetch()} label="prestataires" />}

        {!isLoading && !isError && (
          <DataTable
            caption="Prestataires de paiement"
            className="rounded-none border-0"
            head={
              <>
                <th scope="col">#</th>
                <th scope="col">Prestataire</th>
                <th scope="col">Environnement</th>
                <th scope="col">Statut</th>
                <th scope="col">Pay-in</th>
                <th scope="col">Payout</th>
                <th scope="col">Configuration</th>
                <th scope="col" className="text-right!">
                  Actions
                </th>
              </>
            }
          >
            {providers.length === 0 ? (
              <DataRowFull colSpan={8}>Aucun prestataire enregistré.</DataRowFull>
            ) : (
              providers.map((provider) => {
                const result = testResults[provider.code];
                return (
                  <DataRow key={provider.code}>
                    <td>
                      {/* Le prestataire n'a pas d'UUID exposé : son code est sa clé. */}
                      <IdCell id={provider.code} />
                    </td>
                    <td>
                      <span className="text-secondary flex items-center gap-1.5 font-medium">
                        {provider.name}
                        {provider.isDefault && (
                          <Star
                            aria-label="Prestataire par défaut"
                            className="text-gold-500 size-3.5 fill-current"
                          />
                        )}
                      </span>
                      <span className="type-secondary block">{provider.code}</span>
                    </td>
                    <td>
                      <Badge
                        variant={
                          provider.environment === "production" ? "danger" : "info"
                        }
                      >
                        {provider.environment === "production" ? "PRODUCTION" : "SANDBOX"}
                      </Badge>
                    </td>
                    <td>
                      <Badge
                        variant={provider.status === "active" ? "success" : "neutral"}
                      >
                        {provider.status === "active" ? "Actif" : "Inactif"}
                      </Badge>
                    </td>
                    <td>
                      <DriverBadge
                        installed={provider.payinDriverInstalled}
                        icon={ArrowDownToLine}
                      />
                    </td>
                    <td>
                      {provider.supportsPayout ? (
                        <DriverBadge
                          installed={provider.payoutDriverInstalled}
                          icon={ArrowUpFromLine}
                        />
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          Non applicable
                        </span>
                      )}
                    </td>
                    <td>
                      {provider.configured ? (
                        <Badge variant="success">Configuré</Badge>
                      ) : (
                        <Badge variant="warning">Incomplet</Badge>
                      )}
                      {result && (
                        <div className="mt-1.5 max-w-48">
                          <p
                            className={
                              result.payin?.ok
                                ? "text-success text-xs"
                                : "text-destructive text-xs"
                            }
                          >
                            Pay-in : {result.payin?.detail}
                          </p>
                          {result.payout && (
                            <p
                              className={
                                result.payout.ok
                                  ? "text-success text-xs"
                                  : "text-destructive text-xs"
                              }
                            >
                              Payout : {result.payout.detail}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end">
                        <DataTableActionMenu
                          triggerLabel={`Actions — ${provider.name}`}
                          actions={[
                            {
                              label: "Configurer",
                              icon: Settings,
                              onSelect: () => openConfigure(provider),
                            },
                            {
                              label: "Voir ce qui manque",
                              icon: AlertCircle,
                              hidden: provider.configured,
                              onSelect: () =>
                                toast.warning(
                                  `${provider.name} — identifiants manquants : ${provider.missingFields.join(", ")}.`,
                                ),
                            },
                            {
                              label:
                                provider.status === "active" ? "Désactiver" : "Activer",
                              icon: provider.status === "active" ? PowerOff : Power,
                              onSelect: () =>
                                statusMutation.mutate({
                                  code: provider.code,
                                  status:
                                    provider.status === "active" ? "inactive" : "active",
                                }),
                            },
                            {
                              label: "Définir par défaut",
                              icon: Star,
                              disabled: provider.isDefault,
                              onSelect: () => defaultMutation.mutate(provider.code),
                            },
                            {
                              label: "Tester la connexion",
                              icon: PlugZap,
                              onSelect: () => testMutation.mutate(provider.code),
                            },
                            { type: "separator" },
                            {
                              label: "Supprimer",
                              icon: Trash2,
                              destructive: true,
                              disabled: provider.isDefault,
                              onSelect: () => setToDelete(provider),
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </DataRow>
                );
              })
            )}
          </DataTable>
        )}
      </AdminTablePanel>

      <p className="type-secondary max-w-2xl">
        Les identifiants (URL d’API, clés, jetons) sont chiffrés en base et modifiables à
        tout moment depuis « Configurer », sans redéploiement — une variable
        d’environnement du serveur reste un repli tant qu’aucune valeur n’a été
        enregistrée ici.
      </p>

      <Dialog
        open={configuring !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfiguring(null);
            setConfigError(undefined);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {configuring ? `Configurer ${configuring.name}` : "Configurer"}
            </DialogTitle>
          </DialogHeader>

          {configuring && capabilities && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitConfiguration();
              }}
            >
              <DialogBody className="grid gap-5">
                <FormError message={configError} />

                {configuring.credentialFields.length > 0 && (
                  <div className="grid gap-4">
                    <h3 className="text-secondary text-sm font-semibold">Identifiants</h3>
                    {configuring.credentialFields.map((field) => (
                      <Field
                        key={field.key}
                        id={`cred-${field.key}`}
                        label={field.label}
                        required={field.required}
                        hint={
                          field.hasValue
                            ? "Une valeur est déjà enregistrée — laissez vide pour la conserver."
                            : undefined
                        }
                      >
                        <Input
                          type={field.secret ? "password" : "text"}
                          autoComplete="off"
                          placeholder={field.hasValue ? "•••••••• (inchangé)" : undefined}
                          value={credentialValues[field.key] ?? ""}
                          onChange={(event) =>
                            setCredentialValues((current) => ({
                              ...current,
                              [field.key]: event.target.value,
                            }))
                          }
                        />
                      </Field>
                    ))}
                  </div>
                )}

                <div className="grid gap-3">
                  <h3 className="text-secondary text-sm font-semibold">Environnement</h3>
                  <div className="border-border rounded-field flex flex-wrap items-center gap-2.5 border px-3 py-2">
                    <Badge
                      variant={
                        capabilities.environment === "production" ? "danger" : "info"
                      }
                    >
                      {capabilities.environment === "production"
                        ? "PRODUCTION"
                        : "SANDBOX"}
                    </Badge>
                    <span className="type-secondary">
                      {capabilities.environment === "production"
                        ? "Les paiements de ce prestataire sont réels."
                        : "Aucun paiement réel n’est encaissé par ce prestataire."}
                    </span>
                  </div>
                  <p className="type-secondary">
                    La bascule entre bac à sable et production ne se fait pas depuis cette
                    page : elle est indissociable des identifiants, qui diffèrent entre
                    les deux environnements. Un clic de travers encaisserait de vrais
                    paiements avec des clés de test, ou l’inverse.
                  </p>
                </div>

                <div className="grid gap-3">
                  <h3 className="text-secondary text-sm font-semibold">Disponibilité</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <CapabilityCheckbox
                      label="Mobile money"
                      checked={capabilities.supportsMobileMoney}
                      onChange={(checked) =>
                        setCapabilities((current) =>
                          current
                            ? { ...current, supportsMobileMoney: checked }
                            : current,
                        )
                      }
                    />
                    <CapabilityCheckbox
                      label="Carte bancaire"
                      checked={capabilities.supportsCard}
                      onChange={(checked) =>
                        setCapabilities((current) =>
                          current ? { ...current, supportsCard: checked } : current,
                        )
                      }
                    />
                    <CapabilityCheckbox
                      label="Remboursement"
                      checked={capabilities.supportsRefund}
                      onChange={(checked) =>
                        setCapabilities((current) =>
                          current ? { ...current, supportsRefund: checked } : current,
                        )
                      }
                    />
                    <CapabilityCheckbox
                      label="Reversement (payout)"
                      checked={capabilities.supportsPayout}
                      onChange={(checked) =>
                        setCapabilities((current) =>
                          current ? { ...current, supportsPayout: checked } : current,
                        )
                      }
                    />
                  </div>

                  <Field
                    id="cfg-priority"
                    label="Priorité"
                    hint="Plus la valeur est basse, plus le prestataire est prioritaire."
                  >
                    <Input
                      type="number"
                      min={1}
                      value={capabilities.priority}
                      onChange={(event) =>
                        setCapabilities((current) =>
                          current
                            ? {
                                ...current,
                                priority: Number(event.target.value) || 1,
                              }
                            : current,
                        )
                      }
                    />
                  </Field>
                </div>
              </DialogBody>

              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfiguring(null)}
                >
                  Annuler
                </Button>
                <Button type="submit" isLoading={configurationMutation.isPending}>
                  Enregistrer
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer ce prestataire ?"
        description={
          toDelete
            ? `« ${toDelete.name} » disparaîtra de cette liste et ne pourra plus être sélectionné pour un nouveau paiement. Les paiements et reversements déjà passés par ce prestataire restent intacts, avec tout leur historique — rien n'est perdu.`
            : ""
        }
        confirmLabel="Supprimer le prestataire"
        isPending={deleteMutation.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </div>
  );
}

function DriverBadge({
  installed,
  icon: Icon,
}: {
  installed: boolean;
  icon: typeof ArrowDownToLine;
}) {
  return (
    <Badge variant={installed ? "success" : "neutral"} className="gap-1">
      <Icon aria-hidden className="size-3" />
      {installed ? "Installé" : "Non installé"}
    </Badge>
  );
}

function CapabilityCheckbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-primary size-4 cursor-pointer"
      />
      {label}
    </label>
  );
}
