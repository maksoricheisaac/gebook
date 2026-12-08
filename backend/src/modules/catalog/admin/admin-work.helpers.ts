import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma-client/client';
import type { Work } from '@prisma-client/client';
import {
  TENANT_CATALOG_WRITE_ROLES,
  type TenantContext,
} from '@modules/tenants/tenant-context';

export type WritePermission = 'editorial' | 'author-self';

/**
 * Vérifie qu'un membre de tenant peut écrire sur une œuvre d'un auteur donné
 * (aligné sur la policy RLS `works_insert`/`work_formats_insert`).
 */
export function assertCanWriteWork(
  tenant: TenantContext,
  work: { tenantId: string; authorUserId: string | null },
  callerId: string,
): WritePermission {
  if (tenant.isPlatformAdmin) {
    return 'editorial';
  }
  if (work.tenantId !== tenant.tenantId) {
    throw new ForbiddenException(
      "Cette œuvre n'appartient pas à votre espace actif.",
    );
  }
  if (tenant.role && TENANT_CATALOG_WRITE_ROLES.includes(tenant.role)) {
    return 'editorial';
  }
  if (tenant.role === 'author' && work.authorUserId === callerId) {
    return 'author-self';
  }
  throw new ForbiddenException(
    'Votre rôle ne permet pas de modifier cette œuvre.',
  );
}

export async function getWorkWithAuthorOrThrow(
  tx: Prisma.TransactionClient,
  workId: string,
  tenantId: string | null = null,
): Promise<Work & { author: { userId: string | null } }> {
  const work = await tx.work.findFirst({
    where: {
      id: workId,
      deletedAt: null,
      ...(tenantId !== null && { tenantId }),
    },
    include: { author: { select: { userId: true } } },
  });
  if (!work) {
    throw new NotFoundException("Cette œuvre n'existe pas.");
  }
  return work;
}

export function translateWorkError(error: unknown): Error {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return new ConflictException("Ce slug d'œuvre est déjà utilisé.");
    }
    if (error.code === 'P2025') {
      return new NotFoundException("Cette œuvre n'existe pas.");
    }
    if (error.code === 'P2003') {
      return new ConflictException(
        "L'auteur ou la catégorie indiqués n'existent pas.",
      );
    }
  }
  return error as Error;
}
