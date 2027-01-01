import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { IdDto } from 'src/common/id.dto';
import { AUTH_THROTTLE } from 'src/common/throttle';
import { AuthGuard } from 'src/guard/auth.guard';
import { Can } from 'src/guard/permission.guard';
import sendResponse from 'src/utils/sendResponse';
import {
  AcceptInviteDto,
  InviteMemberDto,
  RoleDto,
  UpdateMemberDto,
} from './team.dto';
import { TeamService } from './team.service';

const actorOf = (req: Request) => ({
  id: req.user.id,
  role: req.user.role,
  permissions: req.user.permissions ?? [],
  teamRoleId: req.user.teamRoleId ?? null,
});

/** What a change to a member did, in words, for its notice (D-110). */
function memberMessage(
  m: { fullName: string; teamRole?: { name: string } | null } | null,
  dto: UpdateMemberDto,
): string {
  if (!m) return 'Team member updated';
  if (dto.status === 'INACTIVE') return `${m.fullName} is switched off`;
  if (dto.status === 'ACTIVE') return `${m.fullName} is switched back on`;
  if (dto.roleId && m.teamRole)
    return `${m.fullName} is now ${m.teamRole.name}`;
  return 'Team member updated';
}

@Controller('team')
export class TeamController {
  constructor(private readonly team: TeamService) {}

  /** The invitee has no account yet, so no guard: the token is the credential. */
  @Post('accept-invite')
  @Throttle({ default: AUTH_THROTTLE })
  async accept(@Body() dto: AcceptInviteDto, @Res() res: Response) {
    await this.team.acceptInvite(dto);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Password set. You can sign in now.',
      data: null,
    });
  }

  @Get('permissions')
  @UseGuards(AuthGuard, Can('staff.manage'))
  permissions(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Permissions fetched',
      data: this.team.permissionCatalogue(),
    });
  }

  @Get('members')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async members(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Team fetched',
      data: await this.team.members(),
    });
  }

  @Post('invite')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async invite(
    @Body() dto: InviteMemberDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Invitation sent',
      data: await this.team.invite(actorOf(req), dto),
    });
  }

  @Post('members/:id/resend-invite')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async resend(
    @Param() { id }: IdDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.team.resendInvite(actorOf(req), id);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Invitation sent again',
      data: null,
    });
  }

  @Post('members/:id/reset-two-factor')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async resetTwoFactor(
    @Param() { id }: IdDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Two-factor sign-in reset; the member sets it up again',
      data: await this.team.resetTwoFactor(actorOf(req), id),
    });
  }

  @Patch('members/:id')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async updateMember(
    @Param() { id }: IdDto,
    @Body() dto: UpdateMemberDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const m = await this.team.updateMember(actorOf(req), id, dto);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: memberMessage(m, dto),
      data: m,
    });
  }

  @Get('roles')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async roles(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Roles fetched',
      data: await this.team.roles(),
    });
  }

  @Post('roles')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async createRole(
    @Body() dto: RoleDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Role created',
      data: await this.team.createRole(actorOf(req), dto),
    });
  }

  @Put('roles/:id')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async updateRole(
    @Param() { id }: IdDto,
    @Body() dto: RoleDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Role saved',
      data: await this.team.updateRole(actorOf(req), id, dto),
    });
  }

  @Delete('roles/:id')
  @UseGuards(AuthGuard, Can('staff.manage'))
  async deleteRole(
    @Param() { id }: IdDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.team.deleteRole(actorOf(req), id);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Role deleted',
      data: null,
    });
  }
}
