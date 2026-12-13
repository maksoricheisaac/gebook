import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth.types';

/** Rôle plateforme pour lequel le second facteur TOTP est obligatoire (brief §2.4). */
const ADMIN_ROLE = 'admin';

/**
 * Vérifie les rôles après `AuthGuard`. Corrige l'anomalie relevée dans l'audit (§15) :
 * un utilisateur peut cumuler plusieurs rôles, et n'importe lequel des rôles requis
 * suffit à passer (règle métier n° 23).
 *
 * Porte aussi l'obligation de double authentification des administrateurs.
 * Elle est ici, et non dans un guard séparé, pour une raison de sûreté : ce
 * guard est déjà appliqué sur les onze contrôleurs d'administration, et un
 * douzième ajouté demain le portera naturellement. Un guard distinct qu'il
 * faudrait penser à déclarer à côté serait oublié tôt ou tard, et l'oubli
 * serait silencieux — une route d'administration ouverte à un administrateur
 * sans second facteur, sans que rien ne le signale.
 *
 * Le contrôle vit côté API, et pas seulement dans la redirection frontend :
 * sans lui, « bloquer l'accès à l'administration » ne serait qu'une convention
 * d'affichage, contournable par un appel direct avec un cookie de session
 * valide. La redirection vers `/admin/securite` rend le parcours utilisable ;
 * ce guard le rend réel.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();

    const hasRole =
      request.user?.roles.some((role) => requiredRoles.includes(role)) ?? false;

    if (!hasRole) {
      throw new ForbiddenException("Vous n'avez pas accès à cette ressource.");
    }

    this.assertTwoFactorWhenAdmin(requiredRoles, request.user);

    return true;
  }

  /**
   * Refuse l'accès si la route exige `admin` et que le compte y accède bien
   * *en tant qu'*administrateur sans avoir activé son second facteur.
   *
   * Une route ouverte à `['admin', 'author']` reste accessible à un auteur sans
   * TOTP, pour qui la 2FA est facultative : c'est le rôle réellement utilisé
   * pour passer qui compte, pas la simple présence d'`admin` dans la liste.
   */
  private assertTwoFactorWhenAdmin(
    requiredRoles: string[],
    user: AuthenticatedUser | undefined,
  ): void {
    if (!requiredRoles.includes(ADMIN_ROLE) || !user) {
      return;
    }
    if (!user.roles.includes(ADMIN_ROLE) || user.twoFactorEnabled) {
      return;
    }
    if (
      requiredRoles.some(
        (role) => role !== ADMIN_ROLE && user.roles.includes(role),
      )
    ) {
      return;
    }

    throw new ForbiddenException({
      message:
        'Activez la double authentification pour accéder à l’administration.',
      // Code stable, destiné au frontend : il distingue ce refus d'un simple
      // manque de droits et déclenche la redirection vers le parcours de
      // configuration, plutôt qu'un « accès refusé » sans issue.
      code: 'two_factor_required',
    });
  }
}
