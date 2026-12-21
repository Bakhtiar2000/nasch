import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { assertAccountUsable } from 'src/common/account-status';
import { permissionsOf } from 'src/main/team/access';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = bearerToken(request);
    if (!token) throw new HttpException('Token Not Provided', 401);

    // Only the signature check belongs in the try: what follows throws
    // deliberate errors, and catching them would flatten a blocked account and
    // a forged token into the same 401.
    let decoded: { id?: string; iat?: number };
    try {
      decoded = await this.jwt.verifyAsync(token, {
        secret: this.config.get<string>('ACCESS_SECRET'),
      });
    } catch {
      throw new HttpException(
        'Could not Verify Token!',
        HttpStatus.UNAUTHORIZED,
      );
    }
    if (!decoded?.id) {
      throw new HttpException(
        'Could not Verify Token!',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        teamRoleId: true,
        teamRole: { select: { permissions: true } },
      },
    });
    // 401, so the storefront refreshes and then signs out, rather than 404.
    if (!user) {
      throw new HttpException(
        'This sign-in is not valid. Please sign in again.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    assertAccountUsable(user.status);

    // Who the caller is comes from the row, never the token: a demoted staff
    // member must not keep access until the token expires (Xecom F-64).
    request.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      iat: decoded.iat ?? 0,
      teamRoleId: user.teamRoleId,
      permissions: permissionsOf(user.role, user.teamRole?.permissions),
    };
    return true;
  }
}

/** `Bearer <token>` (every conformant client) or a bare token. */
export function bearerToken(request: Request): string | undefined {
  const header = request.headers.authorization;
  if (!header) return undefined;
  const [scheme, ...rest] = header.split(' ');
  if (scheme.toLowerCase() === 'bearer' && rest.length > 0) {
    return rest.join(' ').trim();
  }
  return header.trim();
}
