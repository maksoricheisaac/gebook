"use client";

import { useState } from "react";
import { CheckCircle2, Send, Wallet, XCircle } from "lucide-react";

import {
  AdminStatCard,
  AdminStatGrid,
  AdminTablePanel,
} from "@/src/components/admin/shell/admin-page";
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
import {
  EMPTY_PAYOUT_REQUEST,
  formatPayoutAmount,
  type Payout,
  PAYOUT_STATUS_LABELS,
  PAYOUT_STATUS_TONES,
} from "./payouts.types";
import { AdminPagination } from "@/src/components/admin/shell/admin-pagination";
import { usePlatformPayouts, useTenantPayouts } from "./use-payouts";

/**
 * Retraits — deux vues dans un seul écran (brief §1/§4) :
 * - un membre finance/owner/admin d'un espace y demande le retrait de son
 *   solde disponible ;
 * - un administrateur plateforme y approuve, refuse (avec motif) ou marque
 *   un retrait comme payé — mode manuel uniquement pour cette V1.
 */
export function PayoutsManager({ isPlatformAdmin }: { isPlatformAdmin: boolean }) {
  return isPlatformAdmin ? <PlatformPayoutsView /> : <TenantPayoutsView />;
}

function TenantPayoutsView() {
  const [requestOpen, setRequestOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(EMPTY_PAYOUT_REQUEST);
  const [error, setError] = useState<string | null>(null);

  const {
    balanceQuery,
    payoutsQuery,
    requestMutation: request,
  } = useTenantPayouts(page, {
    onRequested: () => {
      setRequestOpen(false);
      setForm(EMPTY_PAYOUT_REQUEST);
      setError(null);
    },
    onError: setError,
  });
  const balance = balanceQuery.data;
  const balanceLoading = balanceQuery.isLoading;
  const { data: response, isLoading, isError, refetch } = payoutsQuery;
  const payouts = response?.data;

  return (
    <div className="space-y-6">
      <AdminStatGrid columns={2}>
        <AdminStatCard
          icon={Wallet}
          label="Solde disponible"
          value={
            balanceLoading
              ? "…"
              : formatPayoutAmount({
                  amount: balance?.availableBalance ?? "0",
                  currency: balance?.currency ?? "XAF",
                })
          }
        />
      </AdminStatGrid>

      <AdminTablePanel
        title="Mes retraits"
        actions={
          <Button
            type="button"
            size="sm"
            disabled={
              !balance || Number(balance.availableBalance) <= 0 || balance.belowThreshold
            }
            onClick={() => setRequestOpen(true)}
          >
            <Send aria-hidden />
            Demander un retrait
          </Button>
        }
      >
        {balance?.belowThreshold && (
          <p className="type-secondary text-warning px-5 pt-4 pb-1">
            Le solde disponible est sous le seuil minimum de retrait (
            {formatPayoutAmount({
              amount: balance.minThreshold ?? "0",
              currency: balance.currency,
            })}
            ).
          </p>
        )}

        {isLoading && <TableSkeleton rows={3} columns={4} />}
        {isError && <RetryRow onRetry={() => refetch()} label="retraits" />}

        {!isLoading && !isError && (
          <DataTable
            caption="Mes demandes de retrait"
            className="rounded-none border-0"
            head={
              <>
                <th scope="col">#</th>
                <th scope="col">Montant</th>
                <th scope="col">Statut</th>
                <th scope="col">Demandé le</th>
                <th scope="col">Motif</th>
              </>
            }
          >
            {payouts?.length === 0 ? (
              <DataRowFull colSpan={5}>
                Aucune demande de retrait pour le moment.
              </DataRowFull>
            ) : (
              payouts?.map((payout) => (
                <DataRow key={payout.id}>
                  <td>
                    <IdCell id={payout.id} />
                  </td>
                  <td className="tnum text-secondary font-medium">
                    {formatPayoutAmount(payout)}
                  </td>
                  <td>
                    <Badge variant={PAYOUT_STATUS_TONES[payout.status]}>
                      {PAYOUT_STATUS_LABELS[payout.status]}
                    </Badge>
                  </td>
                  <td className="text-muted-foreground">
                    {new Date(payout.requestedAt).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="text-muted-foreground">{payout.failureReason ?? "—"}</td>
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
            noun="Demande"
            feminine
            onPageChange={setPage}
          />
        )}
      </AdminTablePanel>

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Demander un retrait</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              request.mutate(form);
            }}
          >
            <DialogBody className="space-y-4">
              <FormError message={error ?? undefined} />
              <p className="text-muted-foreground text-sm">
                L’intégralité du solde disponible (
                {formatPayoutAmount({
                  amount: balance?.availableBalance ?? "0",
                  currency: balance?.currency ?? "XAF",
                })}
                ) sera demandée.
              </p>
              <Field id="beneficiary-name" label="Nom du bénéficiaire" required>
                <Input
                  value={form.beneficiaryName}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, beneficiaryName: e.target.value }))
                  }
                  required
                />
              </Field>
              <Field id="beneficiary-country" label="Pays" required>
                <Input
                  value={form.beneficiaryCountry}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      beneficiaryCountry: e.target.value,
                    }))
                  }
                  required
                />
              </Field>
              <Field
                id="beneficiary-method"
                label="Moyen de retrait"
                required
                hint="Ex. Mobile Money, virement bancaire."
              >
                <Input
                  value={form.method}
                  onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
                  required
                />
              </Field>
              <Field id="beneficiary-account" label="Numéro / coordonnées" required>
                <Input
                  value={form.beneficiaryAccount}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      beneficiaryAccount: e.target.value,
                    }))
                  }
                  required
                />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setRequestOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" isLoading={request.isPending}>
                Envoyer la demande
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlatformPayoutsView() {
  const [toReject, setToReject] = useState<Payout | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [page, setPage] = useState(1);

  const {
    payoutsQuery,
    pendingCountQuery,
    approveMutation: approve,
    markPaidMutation: markPaid,
    rejectMutation: reject,
  } = usePlatformPayouts(page, () => {
    setToReject(null);
    setRejectReason("");
  });
  const { data: response, isLoading, isError, refetch } = payoutsQuery;
  const payouts = response?.data;

  return (
    <div className="space-y-6">
      <AdminStatGrid columns={2}>
        <AdminStatCard
          icon={Wallet}
          label="Demandes en attente"
          value={pendingCountQuery.isLoading ? "…" : String(pendingCountQuery.data ?? 0)}
        />
      </AdminStatGrid>

      <AdminTablePanel title="Toutes les demandes de retrait">
        {isLoading && <TableSkeleton rows={4} columns={6} />}
        {isError && <RetryRow onRetry={() => refetch()} label="retraits" />}

        {!isLoading && !isError && (
          <DataTable
            caption="Demandes de retrait"
            className="rounded-none border-0"
            head={
              <>
                <th scope="col">#</th>
                <th scope="col">Espace</th>
                <th scope="col">Montant</th>
                <th scope="col">Bénéficiaire</th>
                <th scope="col">Statut</th>
                <th scope="col">Demandé le</th>
                <th scope="col" className="text-right!">
                  Actions
                </th>
              </>
            }
          >
            {payouts?.length === 0 ? (
              <DataRowFull colSpan={7}>Aucune demande de retrait.</DataRowFull>
            ) : (
              payouts?.map((payout) => (
                <DataRow key={payout.id}>
                  <td>
                    <IdCell id={payout.id} />
                  </td>
                  <td className="text-secondary font-medium">{payout.tenantName}</td>
                  <td className="tnum text-secondary">{formatPayoutAmount(payout)}</td>
                  <td className="text-muted-foreground">
                    {payout.beneficiaryName} · {payout.beneficiaryCountry}
                  </td>
                  <td>
                    <Badge variant={PAYOUT_STATUS_TONES[payout.status]}>
                      {PAYOUT_STATUS_LABELS[payout.status]}
                    </Badge>
                  </td>
                  <td className="text-muted-foreground">
                    {new Date(payout.requestedAt).toLocaleDateString("fr-FR")}
                  </td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-2">
                      {payout.status === "pending" && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            isLoading={approve.isPending}
                            onClick={() => approve.mutate(payout.id)}
                          >
                            <CheckCircle2 aria-hidden />
                            Approuver
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setToReject(payout)}
                          >
                            <XCircle aria-hidden />
                            Refuser
                          </Button>
                        </>
                      )}
                      {payout.status === "approved" && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            isLoading={markPaid.isPending}
                            onClick={() => markPaid.mutate(payout.id)}
                          >
                            Marquer payé
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setToReject(payout)}
                          >
                            <XCircle aria-hidden />
                            Refuser
                          </Button>
                        </>
                      )}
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
            noun="Demande"
            feminine
            onPageChange={setPage}
          />
        )}
      </AdminTablePanel>

      <Dialog
        open={toReject !== null}
        onOpenChange={(open) => {
          if (!open) {
            setToReject(null);
            setRejectReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refuser ce retrait ?</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (toReject) reject.mutate({ id: toReject.id, reason: rejectReason });
            }}
          >
            <DialogBody className="space-y-4">
              <p className="text-muted-foreground text-sm">
                {toReject &&
                  `Le retrait de ${formatPayoutAmount(toReject)} demandé par « ${toReject.tenantName} » sera refusé. Les ventes concernées redeviennent disponibles pour une prochaine demande.`}
              </p>
              <Field id="reject-reason" label="Motif du refus" required>
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  required
                />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setToReject(null);
                  setRejectReason("");
                }}
              >
                Annuler
              </Button>
              <Button type="submit" variant="destructive" isLoading={reject.isPending}>
                Refuser le retrait
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
