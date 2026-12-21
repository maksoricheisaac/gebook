import { AdminApiError } from "@/src/lib/api/admin-api";

export interface CredentialFieldState {
  key: string;
  label: string;
  secret: boolean;
  required: boolean;
  hasValue: boolean;
}

export interface AdminPaymentProvider {
  code: string;
  name: string;
  environment: "sandbox" | "production";
  status: "active" | "inactive";
  supportsMobileMoney: boolean;
  supportsCard: boolean;
  supportsRefund: boolean;
  supportsPayout: boolean;
  priority: number;
  payinDriverInstalled: boolean;
  payoutDriverInstalled: boolean;
  configured: boolean;
  missingFields: string[];
  credentialFields: CredentialFieldState[];
  isDefault: boolean;
}

export interface ConnectionTestResult {
  ok: boolean;
  detail: string;
}

export interface ConnectionTestResponse {
  code: string;
  payin: ConnectionTestResult | null;
  payout: ConnectionTestResult | null;
}

export interface CapabilitiesState {
  environment: "sandbox" | "production";
  supportsMobileMoney: boolean;
  supportsCard: boolean;
  supportsRefund: boolean;
  supportsPayout: boolean;
  priority: number;
}

export function capabilitiesOf(provider: AdminPaymentProvider): CapabilitiesState {
  return {
    environment: provider.environment,
    supportsMobileMoney: provider.supportsMobileMoney,
    supportsCard: provider.supportsCard,
    supportsRefund: provider.supportsRefund,
    supportsPayout: provider.supportsPayout,
    priority: provider.priority,
  };
}

export function paymentProviderErrorMessage(error: unknown): string {
  return error instanceof AdminApiError
    ? error.message
    : "Une erreur est survenue. Veuillez réessayer.";
}
