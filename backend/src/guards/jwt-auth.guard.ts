import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Requires a valid Bearer JWT in every environment.
 * (The previous version injected a fake user when no token was sent in
 * non-production, which let unauthenticated requests through.)
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
