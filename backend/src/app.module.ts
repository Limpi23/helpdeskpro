import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { RemoteModule } from './modules/remote/remote.module';
import { User } from './entities/user.entity';
import { Ticket } from './entities/ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { RemoteSession } from './entities/remote-session.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const isProd = configService.get('NODE_ENV') === 'production';
        // DATABASE_URL (e.g. Railway: ${{MySQL.MYSQL_URL}}) takes precedence over DB_* vars.
        const url = configService.get<string>('DATABASE_URL');
        const sync = configService.get<string>('DB_SYNC');
        return {
          type: 'mysql' as const,
          ...(url
            ? { url }
            : {
                host: configService.get<string>('DB_HOST', 'localhost'),
                port: Number(configService.get('DB_PORT', 3306)),
                username: configService.get<string>('DB_USERNAME', 'root'),
                password: configService.get<string>('DB_PASSWORD', ''),
                database: configService.get<string>('DB_DATABASE', 'helpdesktauri'),
              }),
          entities: [User, Ticket, TicketMessage, RemoteSession],
          // Schema auto-sync: on by default in dev; in production only when DB_SYNC=true.
          synchronize: sync !== undefined ? sync === 'true' : !isProd,
          logging: configService.get('NODE_ENV') === 'development',
        };
      },
      inject: [ConfigService],
    }),
    AuthModule,
    UsersModule,
    TicketsModule,
    RemoteModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
