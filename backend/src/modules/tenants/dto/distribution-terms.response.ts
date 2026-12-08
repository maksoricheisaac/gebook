import type { DistributionTerms } from '@prisma-client/client';
import type { TenantType } from '@prisma-client/enums';

export interface DistributionTermsResponse {
  id: string;
  tenantType: TenantType;
  version: number;
  title: string;
  content: string;
  isActive: boolean;
  publishedAt: string;
  createdAt: string;
}

export function toDistributionTermsResponse(
  terms: DistributionTerms,
): DistributionTermsResponse {
  return {
    id: terms.id,
    tenantType: terms.tenantType,
    version: terms.version,
    title: terms.title,
    content: terms.content,
    isActive: terms.isActive,
    publishedAt: terms.publishedAt.toISOString(),
    createdAt: terms.createdAt.toISOString(),
  };
}
