import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { UserRole } from '../entities/user.entity';

const ctx = (role?: UserRole) =>
  ({ getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }) }) as any;

describe('RolesGuard', () => {
  const guardFor = (roles?: UserRole[]) => new RolesGuard({ getAllAndOverride: () => roles } as unknown as Reflector);
  it('allows when no roles are required', () => expect(guardFor(undefined).canActivate(ctx(UserRole.CLIENTE))).toBe(true));
  it('allows matching role', () => expect(guardFor([UserRole.ADMIN]).canActivate(ctx(UserRole.ADMIN))).toBe(true));
  it('denies other roles and anonymous', () => {
    expect(guardFor([UserRole.ADMIN]).canActivate(ctx(UserRole.OPERADOR))).toBe(false);
    expect(guardFor([UserRole.ADMIN]).canActivate(ctx())).toBe(false);
  });
});
