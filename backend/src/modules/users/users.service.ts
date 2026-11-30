import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { User, UserRole } from '../../entities/user.entity';
import { CreateUserDto, ListUsersQueryDto, UpdateUserDto } from './dto/user-admin.dto';

export type AdminUserView = User & { ticketsCreadosCount: number; ticketsAsignadosCount: number };

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(userData: Partial<User>): Promise<User> {
    const user = this.userRepository.create(userData);
    return this.userRepository.save(user);
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
    });
  }

  // Método específico para autenticación que incluye password
  async findByEmailWithPassword(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email, isActive: true },
      select: [
        'id',
        'email', 
        'name',
        'role',
        'avatar',
        'password',
        'isActive',
        'createdAt',
        'updatedAt'
      ]
    });
  }

  async findByGoogleId(googleId: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { googleId },
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
    });
  }

  async findAll(): Promise<User[]> {
    return this.userRepository.find({
      where: { isActive: true },
    });
  }

  async findOperators(): Promise<User[]> {
    return this.userRepository.find({
      where: { 
        role: UserRole.OPERADOR,
        isActive: true 
      },
    });
  }

  async update(id: string, userData: Partial<User>): Promise<User | null> {
    await this.userRepository.update(id, userData);
    return this.findById(id);
  }

  async delete(id: string): Promise<void> {
    await this.userRepository.update(id, { isActive: false });
  }

  // ---------------------------------------------------------------------------
  // Admin user management
  // ---------------------------------------------------------------------------

  async adminList(query: ListUsersQueryDto): Promise<AdminUserView[]> {
    const qb = this.userRepository
      .createQueryBuilder('u')
      .loadRelationCountAndMap('u.ticketsCreadosCount', 'u.ticketsCreados')
      .loadRelationCountAndMap('u.ticketsAsignadosCount', 'u.ticketsAsignados')
      .orderBy('u.createdAt', 'DESC');

    const status = query.status ?? 'all';
    if (status !== 'all') qb.andWhere('u.isActive = :active', { active: status === 'active' });
    if (query.role) qb.andWhere('u.role = :role', { role: query.role });
    if (query.search) {
      const like = `%${query.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      qb.andWhere(new Brackets((w) => w.where('u.name LIKE :like', { like }).orWhere('u.email LIKE :like', { like })));
    }
    return (await qb.getMany()) as AdminUserView[];
  }

  async adminCreate(dto: CreateUserDto): Promise<User> {
    if (await this.userRepository.exist({ where: { email: dto.email } })) {
      throw new ConflictException('Ya existe un usuario con ese correo');
    }
    return this.userRepository.save(
      this.userRepository.create({ email: dto.email, name: dto.name, role: dto.role, isActive: true }),
    );
  }

  /**
   * Rules: an admin can't change their own role or deactivate themselves,
   * and the system must always keep at least one active admin.
   */
  async adminUpdate(actorId: string, id: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('Usuario no encontrado');

    const changingRole = dto.role !== undefined && dto.role !== user.role;
    const deactivating = dto.isActive === false && user.isActive;

    if (id === actorId && (changingRole || deactivating)) {
      throw new BadRequestException('No puedes cambiar tu propio rol ni desactivar tu cuenta');
    }
    if (user.role === UserRole.ADMIN && user.isActive && (changingRole || deactivating)) {
      const activeAdmins = await this.userRepository.count({ where: { role: UserRole.ADMIN, isActive: true } });
      if (activeAdmins <= 1) throw new BadRequestException('Debe quedar al menos un administrador activo');
    }

    const patch: Partial<User> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.role !== undefined) patch.role = dto.role;
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;
    if (Object.keys(patch).length) await this.userRepository.update(id, patch);
    return (await this.findById(id))!;
  }
}
