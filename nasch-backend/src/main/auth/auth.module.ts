import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthGuard } from 'src/guard/auth.guard';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { TotpService } from './totp.service';

/**
 * Global so `@UseGuards(AuthGuard)` resolves in any module without each one
 * importing this: the guard needs `JwtService`, which is exported from here.
 */
@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, AuthRepository, OtpService, TotpService, AuthGuard],
  exports: [JwtModule, AuthGuard, AuthService, OtpService],
})
export class AuthModule {}
