import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { User } from '../../entities/user.entity';
import { AuthGuard } from '@nestjs/passport';
import { RemoteService } from './remote.service';
import { buildIceServers } from './turn-credentials';

interface AuthedRequest {
  user: User;
}

// AuthGuard('jwt') directly (not the shared JwtAuthGuard, which injects a fake
// user in development when no token is sent).
@Controller('remote')
@UseGuards(AuthGuard('jwt'))
export class RemoteController {
  constructor(
    private readonly remoteService: RemoteService,
    private readonly config: ConfigService,
  ) {}

  @Get('ice-servers')
  getIceServers(@Request() req: AuthedRequest) {
    return {
      iceServers: buildIceServers(
        {
          stunUrls: this.config.get<string>('STUN_URLS'),
          turnUrls: this.config.get<string>('TURN_URLS'),
          turnSecret: this.config.get<string>('TURN_SECRET'),
          turnTtl: this.config.get<string>('TURN_TTL'),
        },
        req.user.id,
      ),
    };
  }

  @Get('sessions')
  getSessions(
    @Request() req: AuthedRequest,
    @Query('ticketId') ticketId?: string,
  ) {
    return this.remoteService.listSessions(
      req.user,
      typeof ticketId === 'string' && ticketId.length > 0
        ? ticketId
        : undefined,
    );
  }
}
