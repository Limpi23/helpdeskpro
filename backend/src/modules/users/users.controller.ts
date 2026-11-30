import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { Request } from 'express';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { Roles, RolesGuard } from '../../guards/roles.guard';
import { User, UserRole } from '../../entities/user.entity';
import { CreateUserDto, ListUsersQueryDto, UpdateUserDto } from './dto/user-admin.dto';

const validate = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  findAll(@Query(validate) query: ListUsersQueryDto) {
    return this.usersService.adminList(query);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body(validate) dto: CreateUserDto) {
    return this.usersService.adminCreate(dto);
  }

  @Get('operators')
  @Roles(UserRole.ADMIN, UserRole.OPERADOR)
  findOperators(): Promise<User[]> {
    return this.usersService.findOperators();
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request): Promise<User> {
    const me = req.user as User;
    if (me.role !== UserRole.ADMIN && me.id !== id) throw new ForbiddenException();
    const user = await this.usersService.findById(id);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(@Param('id', ParseUUIDPipe) id: string, @Body(validate) dto: UpdateUserDto, @Req() req: Request) {
    return this.usersService.adminUpdate((req.user as User).id, id, dto);
  }
}
