import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import type { AuthenticatedUser } from '../auth.types';

function contextWithUser(
  user: AuthenticatedUser | undefined,
): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

const baseUser: AuthenticatedUser = {
  id: 'user-1',
  firstName: 'Jean',
  lastName: null,
  email: 'jean@example.com',
  roles: ['reader'],
  twoFactorEnabled: false,
};

describe('RolesGuard', () => {
  it('laisse passer une route sans @Roles()', () => {
    const reflector = {
      getAllAndOverride: () => undefined,
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(contextWithUser(baseUser))).toBe(true);
  });

  it('accepte dès qu’un seul rôle correspond (règle métier n° 23)', () => {
    const reflector = {
      getAllAndOverride: () => ['author', 'admin'],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    const user: AuthenticatedUser = {
      ...baseUser,
      roles: ['reader', 'author'],
    };

    expect(guard.canActivate(contextWithUser(user))).toBe(true);
  });

  it('refuse un utilisateur dont aucun rôle ne correspond', () => {
    const reflector = {
      getAllAndOverride: () => ['admin'],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(contextWithUser(baseUser))).toThrow(
      ForbiddenException,
    );
  });

  it('refuse une requête sans utilisateur attaché', () => {
    const reflector = {
      getAllAndOverride: () => ['admin'],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(contextWithUser(undefined))).toThrow(
      ForbiddenException,
    );
  });
});

describe('RolesGuard — obligation de double authentification des administrateurs', () => {
  const reflectorFor = (roles: string[]): Reflector =>
    ({ getAllAndOverride: () => roles }) as unknown as Reflector;

  const userWith = (
    roles: string[],
    twoFactorEnabled: boolean,
  ): AuthenticatedUser => ({ ...baseUser, roles, twoFactorEnabled });

  it('refuse une route admin à un administrateur sans second facteur', () => {
    const guard = new RolesGuard(reflectorFor(['admin']));
    const context = contextWithUser(userWith(['admin'], false));

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('expose un code stable, pour que le frontend redirige plutôt que d’afficher « accès refusé »', () => {
    const guard = new RolesGuard(reflectorFor(['admin']));
    const context = contextWithUser(userWith(['admin'], false));

    try {
      guard.canActivate(context);
      throw new Error('Le guard aurait dû refuser.');
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: 'two_factor_required',
      });
    }
  });

  it('laisse passer un administrateur dont le second facteur est actif', () => {
    const guard = new RolesGuard(reflectorFor(['admin']));
    const context = contextWithUser(userWith(['admin'], true));

    expect(guard.canActivate(context)).toBe(true);
  });

  it('n’impose rien à un auteur, pour qui la 2FA est facultative', () => {
    const guard = new RolesGuard(reflectorFor(['author']));
    const context = contextWithUser(userWith(['author'], false));

    expect(guard.canActivate(context)).toBe(true);
  });

  it('laisse passer un auteur sans 2FA sur une route ouverte à admin ET author', () => {
    // La personne n'accède pas à cette route *en tant qu'*administrateur :
    // son rôle `author` suffit, et pour lui la 2FA reste facultative.
    const guard = new RolesGuard(reflectorFor(['admin', 'author']));
    const context = contextWithUser(userWith(['author'], false));

    expect(guard.canActivate(context)).toBe(true);
  });

  it('refuse un administrateur sans 2FA même s’il cumule un rôle lecteur non requis', () => {
    const guard = new RolesGuard(reflectorFor(['admin']));
    const context = contextWithUser(userWith(['admin', 'reader'], false));

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
