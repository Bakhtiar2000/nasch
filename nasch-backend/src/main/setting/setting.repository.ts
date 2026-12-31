import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class SettingRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.setting.findMany({
      select: { key: true, value: true, updatedAt: true },
    });
  }

  upsert(key: string, value: Prisma.InputJsonValue, userId: string) {
    return this.prisma.setting.upsert({
      where: { key },
      update: { value, updatedBy: userId },
      create: { key, value, updatedBy: userId },
    });
  }

  remove(key: string) {
    return this.prisma.setting.deleteMany({ where: { key } });
  }

  async hasTwoFactor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { totpEnabledAt: true },
    });
    return !!user?.totpEnabledAt;
  }
}
