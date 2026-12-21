import { Injectable } from '@nestjs/common';
import { OtpPurpose, Prisma, UserRole } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const withPermissions = {
  teamRole: { select: { permissions: true } },
} satisfies Prisma.UserInclude;

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByPhone(phone: string) {
    return this.prisma.user.findUnique({
      where: { phone },
      include: withPermissions,
    });
  }
  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      include: withPermissions,
    });
  }
  findUserById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      include: withPermissions,
    });
  }

  createCustomer(data: {
    fullName: string;
    phone: string;
    email?: string;
    passwordHash: string;
    locale?: 'bn' | 'en';
  }) {
    return this.prisma.user.create({
      data: { ...data, role: UserRole.CUSTOMER },
      include: withPermissions,
    });
  }

  updateUser(id: string, data: Prisma.UserUpdateInput) {
    return this.prisma.user.update({
      where: { id },
      data,
      include: withPermissions,
    });
  }

  touchActivity(id: string) {
    return this.prisma.user.update({
      where: { id },
      data: { lastActiveAt: new Date() },
      select: { id: true },
    });
  }

  // ---- Login history ------------------------------------------------------

  recordLogin(data: {
    userId?: string | null;
    identifier: string;
    success: boolean;
    reason?: string;
    ip?: string | null;
    userAgent?: string | null;
  }) {
    return this.prisma.loginHistory.create({
      data: { ...data, userAgent: data.userAgent?.slice(0, 300) },
    });
  }

  countRecentFailures(identifier: string, since: Date) {
    return this.prisma.loginHistory.count({
      where: { identifier, success: false, createdAt: { gte: since } },
    });
  }

  // ---- Refresh sessions ---------------------------------------------------

  async createRefreshSession(data: {
    id: string;
    userId: string;
    expiresAt: Date;
    ip?: string | null;
    userAgent?: string | null;
  }) {
    await this.prisma.$transaction([
      this.prisma.refreshSession.deleteMany({
        where: { userId: data.userId, expiresAt: { lt: new Date() } },
      }),
      this.prisma.refreshSession.create({
        data: { ...data, userAgent: data.userAgent?.slice(0, 300) },
      }),
    ]);
  }
  findRefreshSession(id: string) {
    return this.prisma.refreshSession.findUnique({ where: { id } });
  }
  /** Retire a session. True only for the request that wins (compare-and-set). */
  async rotateRefreshSession(id: string, at: Date) {
    const { count } = await this.prisma.refreshSession.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: at, replacedAt: at },
    });
    return count === 1;
  }
  async revokeRefreshSession(id: string) {
    await this.prisma.refreshSession.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  async revokeSessionsForUser(userId: string, exceptId?: string) {
    const { count } = await this.prisma.refreshSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return count;
  }
  listSessions(userId: string) {
    return this.prisma.refreshSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        userAgent: true,
        ip: true,
        createdAt: true,
        lastUsedAt: true,
      },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  // ---- One-time codes -----------------------------------------------------

  recentOtps(target: string, purpose: OtpPurpose, since: Date) {
    return this.prisma.otpChallenge.findMany({
      where: { target, purpose, createdAt: { gte: since } },
      select: { createdAt: true },
    });
  }
  createOtp(data: {
    id: string;
    purpose: OtpPurpose;
    target: string;
    codeHash: string;
    expiresAt: Date;
    ip?: string | null;
  }) {
    return this.prisma.otpChallenge.create({ data });
  }
  latestOtp(target: string, purpose: OtpPurpose) {
    return this.prisma.otpChallenge.findFirst({
      where: { target, purpose },
      orderBy: { createdAt: 'desc' },
    });
  }
  bumpOtpAttempts(id: string) {
    return this.prisma.otpChallenge.update({
      where: { id },
      data: { attempts: { increment: 1 } },
      select: { id: true },
    });
  }
  /** Consume once: true only for the request that wins. */
  async consumeOtp(id: string) {
    const { count } = await this.prisma.otpChallenge.updateMany({
      where: { id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    return count === 1;
  }
}
