export interface Payout {
  id: string;
  tenantId: string;
  tenantName: string;
  amount: string;
  currency: string;
  method: string;
  status: "pending" | "approved" | "processing" | "paid" | "failed" | "cancelled";
  beneficiaryName: string;
  beneficiaryCountry: string;
  requestedAt: string;
  approvedAt: string | null;
  processedAt: string | null;
  failureReason: string | null;
}

export interface PayoutBalance {
  availableBalance: string;
  currency: string;
  minThreshold: string | null;
  delayDays: number | null;
  belowThreshold: boolean;
}

export interface PayoutRequestForm {
  beneficiaryName: string;
  beneficiaryCountry: string;
  beneficiaryAccount: string;
  method: string;
}

export const EMPTY_PAYOUT_REQUEST: PayoutRequestForm = {
  beneficiaryName: "",
  beneficiaryCountry: "",
  beneficiaryAccount: "",
  method: "",
};

export const PAYOUT_STATUS_LABELS: Record<Payout["status"], string> = {
  pending: "En attente",
  approved: "Approuvé",
  processing: "En cours",
  paid: "Payé",
  failed: "Échoué",
  cancelled: "Refusé",
};

export const PAYOUT_STATUS_TONES: Record<
  Payout["status"],
  "warning" | "success" | "neutral" | "danger"
> = {
  pending: "warning",
  approved: "neutral",
  processing: "neutral",
  paid: "success",
  failed: "danger",
  cancelled: "danger",
};

export function formatPayoutAmount(payout: { amount: string; currency: string }): string {
  return `${Number(payout.amount).toLocaleString("fr-FR")} ${payout.currency}`;
}
