import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { User, UserRole } from '../../entities/user.entity';

const mk = (over: Partial<User>): User => ({ id: 'u1', email: 'a@x.com', name: 'A', role: UserRole.CLIENTE, isActive: true, ...over }) as User;

function setup(users: User[]) {
  const store = new Map(users.map((u) => [u.id, { ...u }]));
  const repo = {
    findOne: jest.fn(async ({ where }: any) => store.get(where.id) ?? null),
    update: jest.fn(async (id: string, patch: Partial<User>) => store.set(id, { ...store.get(id)!, ...patch })),
    count: jest.fn(async ({ where }: any) => [...store.values()].filter((u) => u.role === where.role && u.isActive === where.isActive).length),
    exist: jest.fn(async ({ where }: any) => [...store.values()].some((u) => u.email === where.email)),
    create: jest.fn((d: Partial<User>) => d),
    save: jest.fn(async (d: Partial<User>) => ({ id: 'new', ...d })),
  };
  return { service: new UsersService(repo as any), store };
}

describe('UsersService admin rules', () => {
  const admin = mk({ id: 'admin1', role: UserRole.ADMIN });

  it('promotes a client to operator', async () => {
    const { service } = setup([admin, mk({ id: 'c1' })]);
    await expect(service.adminUpdate('admin1', 'c1', { role: UserRole.OPERADOR })).resolves.toMatchObject({ role: UserRole.OPERADOR });
  });

  it('blocks changing your own role or deactivating yourself', async () => {
    const { service } = setup([admin, mk({ id: 'admin2', role: UserRole.ADMIN })]);
    await expect(service.adminUpdate('admin1', 'admin1', { role: UserRole.CLIENTE })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.adminUpdate('admin1', 'admin1', { isActive: false })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.adminUpdate('admin1', 'admin1', { name: 'Nuevo' })).resolves.toMatchObject({ name: 'Nuevo' });
  });

  it('keeps at least one active admin', async () => {
    const { service } = setup([admin, mk({ id: 'admin2', role: UserRole.ADMIN, isActive: false })]);
    // only admin1 is active; another admin acting on it would remove the last one
    await expect(service.adminUpdate('admin2', 'admin1', { isActive: false })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows demoting an admin when another active admin exists', async () => {
    const { service } = setup([admin, mk({ id: 'admin2', role: UserRole.ADMIN })]);
    await expect(service.adminUpdate('admin1', 'admin2', { role: UserRole.OPERADOR })).resolves.toMatchObject({ role: UserRole.OPERADOR });
  });

  it('404s on unknown user and 409s on duplicate email', async () => {
    const { service } = setup([admin]);
    await expect(service.adminUpdate('admin1', 'nope', { name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.adminCreate({ email: 'a@x.com', name: 'Dup', role: UserRole.CLIENTE })).rejects.toBeInstanceOf(ConflictException);
  });
});
