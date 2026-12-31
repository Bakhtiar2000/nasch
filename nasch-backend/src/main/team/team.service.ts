import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { AccountStatus, AuditAction } from 'src/generated/prisma';
import { MailService } from 'src/lib/mail.service';
import {
  PasswordService,
  assertPasswordAcceptable,
} from 'src/lib/password.service';
import { digest } from '../auth/auth-rules';
import { AuditService } from '../audit/audit.service';
import { isOwner } from './access';
import {
  AcceptInviteDto,
  InviteMemberDto,
  RoleDto,
  UpdateMemberDto,
} from './team.dto';
import { TeamRepository } from './team.repository';
import {
  PERMISSION_CATALOGUE,
  normalisePermissions,
  type Permission,
} from './permissions';
import {
  assertCanAssignRole,
  assertCanEditRole,
  assertCanManageMember,
  assertPrerequisites,
  type Actor,
} from './team-rules';

export const INVITE_TTL_MS = 7 * 24 * 60 * 60_000;

type Caller = Actor & { teamRoleId?: string | null };
const notFound = (what: string) =>
  new HttpException(`${what} not found`, HttpStatus.NOT_FOUND);

@Injectable()
export class TeamService {
  constructor(
    private readonly repository: TeamRepository,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  permissionCatalogue() {
    return PERMISSION_CATALOGUE;
  }

  // ------------------------------------------------------------------ members
  members() {
    return this.repository.listMembers();
  }

  async invite(actor: Caller, dto: InviteMemberDto) {
    const role = await this.repository.findRole(dto.roleId);
    if (!role) throw notFound('Role');
    assertCanAssignRole(actor, role.permissions);
    if (await this.repository.findUserByEmail(dto.email)) {
      throw new HttpException(
        'Someone already uses this email address',
        HttpStatus.CONFLICT,
      );
    }
    const token = randomBytes(32).toString('base64url');
    const user = await this.repository.createInvitedMember({
      fullName: dto.fullName,
      email: dto.email,
      roleId: role.id,
      invitedById: actor.id,
      tokenHash: digest(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    });
    await this.sendInvite(dto.email, dto.fullName, token);
    await this.audit.record({
      action: AuditAction.CREATE,
      entityType: 'User',
      entityId: user.id,
      summary: `Invited ${dto.fullName} as ${role.name}`,
      newValues: { email: dto.email, role: role.name },
    });
    return { id: user.id };
  }

  async resendInvite(actor: Caller, memberId: string) {
    const member = await this.repository.findMember(memberId);
    if (
      !member ||
      member.status !== AccountStatus.INVITED ||
      !member.email ||
      !member.teamRoleId
    ) {
      throw new HttpException(
        'This member has no pending invitation',
        HttpStatus.CONFLICT,
      );
    }
    assertCanManageMember(actor, {
      id: member.id,
      role: member.role,
      rolePermissions: member.teamRole?.permissions,
    });
    const token = randomBytes(32).toString('base64url');
    await this.repository.replaceInvite({
      email: member.email,
      fullName: member.fullName,
      roleId: member.teamRoleId,
      invitedById: actor.id,
      tokenHash: digest(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    });
    await this.sendInvite(member.email, member.fullName, token);
    return null;
  }

  /** The invitee chooses their own password; nobody ever sets one for someone else. */
  async acceptInvite(dto: AcceptInviteDto) {
    const invite = await this.repository.findInviteByHash(digest(dto.token));
    if (!invite || invite.acceptedAt || invite.expiresAt <= new Date()) {
      throw new HttpException(
        'This invitation is invalid or has expired. Ask for a new one.',
        HttpStatus.BAD_REQUEST,
      );
    }
    assertPasswordAcceptable(dto.password, [invite.email, invite.fullName]);
    const user = await this.repository.acceptInvite({
      inviteId: invite.id,
      email: invite.email,
      passwordHash: await this.passwords.hash(dto.password),
      phone: dto.phone,
    });
    if (!user)
      throw new HttpException(
        'This invitation has already been used',
        HttpStatus.CONFLICT,
      );
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: user.id,
      userId: user.id,
      summary: 'Accepted the invitation and set a password',
    });
    return null;
  }

  async updateMember(actor: Caller, id: string, dto: UpdateMemberDto) {
    const member = await this.repository.findMember(id);
    if (!member) throw notFound('Member');
    assertCanManageMember(actor, {
      id: member.id,
      role: member.role,
      rolePermissions: member.teamRole?.permissions,
    });

    const data: { teamRoleId?: string; status?: AccountStatus } = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    if (dto.roleId && dto.roleId !== member.teamRoleId) {
      const role = await this.repository.findRole(dto.roleId);
      if (!role) throw notFound('Role');
      assertCanAssignRole(actor, role.permissions);
      data.teamRoleId = role.id;
      before.role = member.teamRole?.name ?? null;
      after.role = role.name;
    }
    if (dto.status && dto.status !== member.status) {
      if (member.status === AccountStatus.INVITED) {
        throw new HttpException(
          'This member has not accepted the invitation yet',
          HttpStatus.CONFLICT,
        );
      }
      data.status = dto.status;
      before.status = member.status;
      after.status = dto.status;
    }
    if (Object.keys(data).length === 0) return this.repository.findMember(id);

    const updated = await this.repository.updateMember(id, data);
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: id,
      summary: `Team member ${member.fullName} changed`,
      oldValues: before,
      newValues: after,
    });
    return updated;
  }

  /**
   * For a member who lost their authenticator: the same rules as any other
   * change to a member (never yourself, never the owner, never someone who
   * holds more than you). Without it a lost phone locks a member out for good
   * once the team must use two-factor. The owner's own is a runbook step.
   */
  async resetTwoFactor(actor: Caller, id: string) {
    const member = await this.repository.findMember(id);
    if (!member) throw notFound('Member');
    assertCanManageMember(actor, {
      id: member.id,
      role: member.role,
      rolePermissions: member.teamRole?.permissions,
    });
    if (!member.totpEnabledAt)
      throw new HttpException(
        'This member has not turned on two-factor sign-in',
        HttpStatus.CONFLICT,
      );
    await this.repository.resetTwoFactor(id);
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: id,
      summary: `Two-factor sign-in reset for ${member.fullName}; every session signed out`,
    });
    return this.repository.findMember(id);
  }

  // -------------------------------------------------------------------- roles
  async roles() {
    const roles = await this.repository.listRoles();
    return roles.map((r) => ({
      ...r,
      permissions: normalisePermissions(r.permissions),
      memberCount: r._count.members,
      _count: undefined,
    }));
  }

  async createRole(actor: Caller, dto: RoleDto) {
    const permissions = this.checkedPermissions(actor, dto.permissions);
    if (await this.repository.findRoleByName(dto.name))
      throw new HttpException(
        'A role with this name already exists',
        HttpStatus.CONFLICT,
      );
    const role = await this.repository.createRole({
      name: dto.name,
      description: dto.description,
      permissions,
    });
    await this.audit.record({
      action: AuditAction.CREATE,
      entityType: 'TeamRole',
      entityId: role.id,
      summary: `Role "${role.name}" created`,
      newValues: { permissions },
    });
    return role;
  }

  async updateRole(actor: Caller, id: string, dto: RoleDto) {
    const role = await this.repository.findRole(id);
    if (!role) throw notFound('Role');
    const next = this.checkedPermissions(actor, dto.permissions);
    assertCanEditRole(
      { ...actor, teamRoleId: actor.teamRoleId ?? null },
      role,
      next,
    );
    const clash = await this.repository.findRoleByName(dto.name);
    if (clash && clash.id !== id)
      throw new HttpException(
        'A role with this name already exists',
        HttpStatus.CONFLICT,
      );
    const updated = await this.repository.updateRole(id, {
      name: dto.name,
      description: dto.description,
      permissions: next,
    });
    await this.audit.record({
      action: AuditAction.UPDATE,
      entityType: 'TeamRole',
      entityId: id,
      summary: `Role "${role.name}" changed`,
      oldValues: { permissions: normalisePermissions(role.permissions) },
      newValues: { permissions: next },
    });
    return updated;
  }

  async deleteRole(actor: Caller, id: string) {
    const role = await this.repository.findRole(id);
    if (!role) throw notFound('Role');
    assertCanEditRole(
      { ...actor, teamRoleId: actor.teamRoleId ?? null },
      role,
      null,
    );
    if (role._count.members > 0) {
      throw new HttpException(
        `${role._count.members} team member(s) still hold this role. Move them first.`,
        HttpStatus.CONFLICT,
      );
    }
    await this.repository.deleteRole(id);
    await this.audit.record({
      action: AuditAction.DELETE,
      entityType: 'TeamRole',
      entityId: id,
      summary: `Role "${role.name}" deleted`,
    });
    return null;
  }

  /** Known keys only, prerequisites satisfied, nothing beyond the actor's own. */
  private checkedPermissions(actor: Caller, requested: string[]): Permission[] {
    const permissions = normalisePermissions(requested);
    if (permissions.length !== new Set(requested).size) {
      throw new HttpException(
        'One or more permissions are not recognised',
        HttpStatus.BAD_REQUEST,
      );
    }
    assertPrerequisites(permissions);
    if (!isOwner(actor.role)) {
      const beyond = permissions.filter((p) => !actor.permissions.includes(p));
      if (beyond.length)
        throw new HttpException(
          `You can't grant ${beyond.join(', ')}: you don't hold it yourself`,
          HttpStatus.FORBIDDEN,
        );
    }
    return permissions;
  }

  private async sendInvite(email: string, name: string, token: string) {
    const base = (
      this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000'
    ).replace(/\/$/, '');
    const link = `${base}/admin/accept-invite?token=${encodeURIComponent(token)}`;
    // The link is a credential: it is mailed, never logged or stored (only its digest is).
    await this.mail.send(
      email,
      'You have been invited to the NASCH console',
      `Hello ${name},\n\nYou have been invited to the NASCH team console. Choose your password here (valid 7 days):\n${link}\n`,
    );
  }
}
