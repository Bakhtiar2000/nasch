import { Injectable } from '@nestjs/common';
import { AccountStatus, Prisma, UserRole } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const memberSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  lastActiveAt: true,
  createdAt: true,
  totpEnabledAt: true,
  teamRoleId: true,
  teamRole: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class TeamRepository {
  constructor(private readonly prisma: PrismaService) {}

  listMembers() {
    return this.prisma.user.findMany({
      where: { role: { in: [UserRole.OWNER, UserRole.STAFF] } },
      select: memberSelect,
      orderBy: [{ role: 'desc' }, { fullName: 'asc' }],
    });
  }
  findMember(id: string) {
    return this.prisma.user.findFirst({
      where: { id, role: { in: [UserRole.OWNER, UserRole.STAFF] } },
      select: {
        ...memberSelect,
        teamRole: { select: { id: true, name: true, permissions: true } },
      },
    });
  }
  /**
   * A member lost their authenticator: two-factor off (they set it up again at
   * their next sign-in) and every session ended, access tokens included, in
   * case the phone is in someone else's hands.
   */
  async resetTwoFactor(id: string) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
          totpEnabledAt: null,
          totpSecretSealed: null,
          totpLastStep: null,
          sessionsRevokedAt: now,
        },
      }),
      this.prisma.twoFactorRecoveryCode.deleteMany({ where: { userId: id } }),
      this.prisma.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
  }
  updateMember(id: string, data: Prisma.UserUncheckedUpdateInput) {
    return this.prisma.user.update({
      where: { id },
      data,
      select: memberSelect,
    });
  }
  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      select: { id: true, status: true, role: true },
    });
  }

  // ---- roles -----------------------------------------------------------
  listRoles() {
    return this.prisma.teamRole.findMany({
      include: { _count: { select: { members: true } } },
      orderBy: { name: 'asc' },
    });
  }
  findRole(id: string) {
    return this.prisma.teamRole.findUnique({
      where: { id },
      include: { _count: { select: { members: true } } },
    });
  }
  findRoleByName(name: string) {
    return this.prisma.teamRole.findUnique({ where: { name } });
  }
  createRole(data: {
    name: string;
    description?: string;
    permissions: string[];
  }) {
    return this.prisma.teamRole.create({ data });
  }
  updateRole(
    id: string,
    data: { name?: string; description?: string; permissions?: string[] },
  ) {
    return this.prisma.teamRole.update({ where: { id }, data });
  }
  deleteRole(id: string) {
    return this.prisma.teamRole.delete({ where: { id } });
  }

  // ---- invites ---------------------------------------------------------
  /** Create the invited account and its invite together. */
  createInvitedMember(args: {
    fullName: string;
    email: string;
    roleId: string;
    invitedById: string;
    tokenHash: string;
    expiresAt: Date;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: args.fullName,
          email: args.email,
          role: UserRole.STAFF,
          status: AccountStatus.INVITED,
          teamRoleId: args.roleId,
        },
        select: { id: true },
      });
      await tx.staffInvite.create({
        data: {
          email: args.email,
          fullName: args.fullName,
          roleId: args.roleId,
          invitedById: args.invitedById,
          tokenHash: args.tokenHash,
          expiresAt: args.expiresAt,
        },
      });
      return user;
    });
  }
  replaceInvite(args: {
    email: string;
    fullName: string;
    roleId: string;
    invitedById: string;
    tokenHash: string;
    expiresAt: Date;
  }) {
    return this.prisma.$transaction([
      this.prisma.staffInvite.deleteMany({
        where: { email: args.email, acceptedAt: null },
      }),
      this.prisma.staffInvite.create({ data: args }),
    ]);
  }
  findInviteByHash(tokenHash: string) {
    return this.prisma.staffInvite.findUnique({ where: { tokenHash } });
  }
  /** Spend an invite once: true only for the request that wins. */
  async acceptInvite(args: {
    inviteId: string;
    email: string;
    passwordHash: string;
    phone?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.staffInvite.updateMany({
        where: { id: args.inviteId, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (count !== 1) return null;
      return tx.user.update({
        where: { email: args.email },
        data: {
          passwordHash: args.passwordHash,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
          ...(args.phone ? { phone: args.phone } : {}),
        },
        select: { id: true },
      });
    });
  }
}
