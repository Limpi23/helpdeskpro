import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RemoteSession } from '../../entities/remote-session.entity';
import { Ticket } from '../../entities/ticket.entity';
import { User } from '../../entities/user.entity';
import { RemoteController } from './remote.controller';
import { RemoteGateway } from './remote.gateway';
import { RemoteService } from './remote.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([RemoteSession, Ticket, User]),
    // Secret is passed explicitly at verify time (getJwtSecret()).
    JwtModule.register({}),
  ],
  controllers: [RemoteController],
  providers: [RemoteService, RemoteGateway],
  exports: [RemoteService],
})
export class RemoteModule {}
