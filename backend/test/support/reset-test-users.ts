import type { PrismaService } from '../../src/prisma/prisma.service';
import { adminDb } from './admin-db';

/**
 * Supprime les comptes d'une suite e2e, et d'abord tout ce qui les retient.
 *
 * Remplace le `prisma.user.deleteMany({ where: { email: { endsWith: ... } } })`
 * que chaque suite écrivait dans son `beforeAll`/`afterAll`. Ce nettoyage
 * direct n'était pas rejouable : trois tables référencent `users` en
 * `onDelete: Restrict`, et ces trois contraintes sont des choix volontaires,
 * pas des oublis — on ne perd pas une trace légale ou financière en supprimant
 * un compte :
 *
 *   - `tenant_terms_acceptances` (`fk_terms_acceptance_user`) : quelle version
 *     des conditions de distribution a été acceptée, et par qui ;
 *   - `orders` (`fk_orders_user`) : la commande ;
 *   - `payouts` (`fk_payouts_requester`) : qui a demandé un reversement.
 *
 * Conséquence pour les tests : dès qu'une suite avait créé une commande ou
 * fait accepter des conditions, son propre `beforeAll` ne pouvait plus
 * supprimer ses comptes au tour suivant — la suite échouait sur
 * `fk_terms_acceptance_user` ou `fk_orders_user`.
 *
 * Invisible en intégration continue, qui repart d'un conteneur PostgreSQL neuf
 * à chaque pipeline. Visible immédiatement pour un développeur qui lance
 * `pnpm test:e2e` deux fois de suite sur la même base — c'est-à-dire la
 * situation normale en local.
 *
 * Passe par `adminDb` (contexte RLS platform_admin) plutôt que par `prisma`
 * nu : ces tables sont protégées par des policies RLS, une suppression sans
 * contexte n'y verrait aucune ligne et laisserait les contraintes bloquer la
 * suppression des comptes.
 */
export async function resetTestUsers(
  prisma: PrismaService,
  emailDomain: string,
): Promise<void> {
  await adminDb(prisma, async (tx) => {
    const users = await tx.user.findMany({
      where: { email: { endsWith: emailDomain } },
      select: { id: true },
    });

    if (users.length === 0) {
      return;
    }

    const userIds = users.map((user) => user.id);

    const orders = await tx.order.findMany({
      where: { userId: { in: userIds } },
      select: { id: true },
    });
    const orderIds = orders.map((order) => order.id);

    const orderItems =
      orderIds.length === 0
        ? []
        : await tx.orderItem.findMany({
            where: { orderId: { in: orderIds } },
            select: { id: true },
          });
    const orderItemIds = orderItems.map((item) => item.id);

    // L'ordre est la raison d'être de ce helper, et il suit la chaîne réelle
    // des contraintes `Restrict` relevée dans le schéma :
    //   reader_library / sale_distributions → order_items
    //   payments                            → orders
    //   orders / payouts / acceptations     → users
    if (orderItemIds.length > 0) {
      await tx.readerLibrary.deleteMany({
        where: { orderItemId: { in: orderItemIds } },
      });
      await tx.saleDistribution.deleteMany({
        where: { orderItemId: { in: orderItemIds } },
      });
    }

    if (orderIds.length > 0) {
      await tx.payment.deleteMany({ where: { orderId: { in: orderIds } } });
      await tx.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
      await tx.order.deleteMany({ where: { id: { in: orderIds } } });
    }

    await tx.payout.deleteMany({ where: { requestedBy: { in: userIds } } });
    await tx.tenantTermsAcceptance.deleteMany({
      where: { userId: { in: userIds } },
    });

    await tx.user.deleteMany({ where: { id: { in: userIds } } });
  });
}
