import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { isLocalEnvironment } from 'src/common/environment';
import { IdDto } from 'src/common/id.dto';
import { assertSameOrigin } from 'src/common/same-origin';
import {
  AUTH_THROTTLE,
  MAIL_THROTTLE,
  OTP_THROTTLE,
  REFRESH_THROTTLE,
} from 'src/common/throttle';
import { AuthGuard } from 'src/guard/auth.guard';
import { BotCheckGuard } from 'src/main/bot-check/bot-check.guard';
import sendResponse from 'src/utils/sendResponse';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  RequestOtpDto,
  ResetPasswordDto,
  TotpCodeDto,
  TotpDisableDto,
  VerifyOtpDto,
} from './auth.dto';
import { AuthService, type RequestMeta } from './auth.service';
import { IsIn, IsString, Length } from 'class-validator';

export const REFRESH_COOKIE = 'nasch_rt';
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

/**
 * HttpOnly (script cannot read it), `SameSite=Lax` (withheld from cross-site
 * POSTs), `Secure` everywhere but a developer's machine (an unset NODE_ENV is
 * *not* local, so it fails closed). Path `/`: the browser reaches the API on
 * the storefront's own origin through a proxy, and a narrower path would have
 * to match the proxy's prefix.
 */
export function refreshCookieOptions(
  env: NodeJS.ProcessEnv = process.env,
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: !isLocalEnvironment(env.NODE_ENV),
    path: '/',
    maxAge: THIRTY_DAYS,
  };
}

class VerifyChannelDto {
  @IsIn(['phone', 'email']) channel: 'phone' | 'email';
}
class ConfirmChannelDto extends VerifyChannelDto {
  @IsString()
  @Length(6, 6)
  code: string;
}

const meta = (req: Request): RequestMeta => ({
  ip: req.ip ?? null,
  userAgent: req.get('user-agent') ?? null,
});

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private cookies(req: Request) {
    return (req.cookies ?? {}) as Record<string, string | undefined>;
  }

  @Post('register')
  @Throttle({ default: AUTH_THROTTLE })
  @UseGuards(BotCheckGuard)
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { refreshToken, ...result } = await this.auth.register(
      dto,
      meta(req),
    );
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Account created',
      data: result,
    });
  }

  @Post('login')
  @Throttle({ default: AUTH_THROTTLE })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { refreshToken, ...result } = await this.auth.login(dto, meta(req));
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Signed in',
      data: result,
    });
  }

  @Post('otp/request')
  @Throttle({ default: OTP_THROTTLE })
  @UseGuards(BotCheckGuard)
  async requestOtp(
    @Body() dto: RequestOtpDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.requestLoginOtp(dto, meta(req));
    // Identical for known and unknown accounts.
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'If the account exists, a code has been sent',
      data: null,
    });
  }

  @Post('otp/verify')
  @Throttle({ default: AUTH_THROTTLE })
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { refreshToken, ...result } = await this.auth.verifyLoginOtp(
      dto,
      meta(req),
    );
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Signed in',
      data: result,
    });
  }

  /** Cookie-authenticated: the Origin check is the CSRF defence. */
  @Post('refresh')
  @Throttle({ default: REFRESH_THROTTLE })
  async refresh(@Req() req: Request, @Res() res: Response) {
    assertSameOrigin(req);
    const token = this.cookies(req)[REFRESH_COOKIE];
    if (!token) {
      sendResponse(res, {
        statusCode: HttpStatus.UNAUTHORIZED,
        success: false,
        message: 'Refresh token not provided',
        data: null,
      });
      return;
    }
    const { refreshToken, accessToken } = await this.auth.refresh(token);
    // The session rotated: the old cookie is spent. A racing tab gets no new one.
    if (refreshToken)
      res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Token refreshed',
      data: { accessToken },
    });
  }

  /** No guard: clearing your own cookie needs no proof, and an expired session must still be able to log out. */
  @Post('logout')
  @Throttle({ default: REFRESH_THROTTLE })
  async logout(@Req() req: Request, @Res() res: Response) {
    assertSameOrigin(req);
    await this.auth.logout(this.cookies(req)[REFRESH_COOKIE]);
    const { maxAge: _maxAge, ...options } = refreshCookieOptions();
    res.clearCookie(REFRESH_COOKIE, options);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Signed out',
      data: null,
    });
  }

  @Post('logout-all')
  @UseGuards(AuthGuard)
  async logoutAll(@Req() req: Request, @Res() res: Response) {
    await this.auth.logoutAll(req.user.id);
    const { maxAge: _maxAge, ...options } = refreshCookieOptions();
    res.clearCookie(REFRESH_COOKIE, options);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Signed out of every device',
      data: null,
    });
  }

  @Post('forgot-password')
  @Throttle({ default: MAIL_THROTTLE })
  @UseGuards(BotCheckGuard)
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.forgotPassword(dto.identifier, meta(req));
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'If the account exists, a code has been sent',
      data: null,
    });
  }

  @Post('reset-password')
  @Throttle({ default: AUTH_THROTTLE })
  async resetPassword(@Body() dto: ResetPasswordDto, @Res() res: Response) {
    await this.auth.resetPassword(dto);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Password updated. Please sign in.',
      data: null,
    });
  }

  @Post('change-password')
  @UseGuards(AuthGuard)
  // It checks the current password: a stolen access token must not get the
  // global 300 guesses a minute at it.
  @Throttle({ default: AUTH_THROTTLE })
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.changePassword(
      req.user.id,
      dto,
      this.cookies(req)[REFRESH_COOKIE],
    );
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Password changed',
      data: null,
    });
  }

  @Post('verify/request')
  @UseGuards(AuthGuard)
  @Throttle({ default: OTP_THROTTLE })
  async requestVerification(
    @Body() dto: VerifyChannelDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.requestVerification(req.user.id, dto.channel, meta(req));
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Code sent',
      data: null,
    });
  }

  @Post('verify/confirm')
  @UseGuards(AuthGuard)
  @Throttle({ default: AUTH_THROTTLE })
  async confirmVerification(
    @Body() dto: ConfirmChannelDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = await this.auth.confirmVerification(
      req.user.id,
      dto.channel,
      dto.code,
    );
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message:
        dto.channel === 'email'
          ? 'Email address verified'
          : 'Phone number verified',
      data: user,
    });
  }

  @Get('sessions')
  @UseGuards(AuthGuard)
  async sessions(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Sessions fetched',
      data: await this.auth.listSessions(req.user.id),
    });
  }

  @Delete('sessions/:id')
  @UseGuards(AuthGuard)
  async revokeSession(
    @Param() { id }: IdDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.revokeSession(req.user.id, id);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Session ended',
      data: null,
    });
  }

  @Post('2fa/begin')
  @UseGuards(AuthGuard)
  @Throttle({ default: AUTH_THROTTLE })
  async beginTotp(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Scan the code in your authenticator app, then confirm',
      data: await this.auth.beginTotp(req.user.id),
    });
  }

  @Post('2fa/confirm')
  @UseGuards(AuthGuard)
  @Throttle({ default: AUTH_THROTTLE })
  async confirmTotp(
    @Body() dto: TotpCodeDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Two-factor sign-in is on. Save your recovery codes now',
      data: await this.auth.confirmTotp(req.user.id, dto.code),
    });
  }

  @Get('2fa')
  @UseGuards(AuthGuard)
  async twoFactorStatus(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Two-factor status fetched',
      data: await this.auth.twoFactorStatus(req.user.id),
    });
  }

  @Post('2fa/recovery-codes')
  @UseGuards(AuthGuard)
  @Throttle({ default: AUTH_THROTTLE })
  async regenerateRecoveryCodes(
    @Body() dto: TotpDisableDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'New recovery codes made; the old ones no longer work',
      data: await this.auth.regenerateRecoveryCodes(
        req.user.id,
        dto.password,
        dto.code,
      ),
    });
  }

  @Post('2fa/disable')
  @UseGuards(AuthGuard)
  @Throttle({ default: AUTH_THROTTLE })
  async disableTotp(
    @Body() dto: TotpDisableDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.disableTotp(req.user.id, dto.password, dto.code);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Two-factor sign-in is off',
      data: null,
    });
  }
}
