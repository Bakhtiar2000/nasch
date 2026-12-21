import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma';
import { PrismaService } from 'src/prisma/prisma.service';

const addressSelect = {
  id: true,
  label: true,
  recipientName: true,
  phone: true,
  thanaId: true,
  area: true,
  line1: true,
  landmark: true,
  postalCode: true,
  isDefault: true,
  createdAt: true,
  thana: {
    select: {
      id: true,
      name: true,
      nameBn: true,
      district: {
        select: {
          id: true,
          name: true,
          nameBn: true,
          division: { select: { id: true, name: true, nameBn: true } },
        },
      },
    },
  },
} satisfies Prisma.AddressSelect;

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findProfile(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      include: { teamRole: { select: { permissions: true } } },
    });
  }
  updateProfile(id: string, data: Prisma.UserUpdateInput) {
    return this.prisma.user.update({
      where: { id },
      data,
      include: { teamRole: { select: { permissions: true } } },
    });
  }

  listAddresses(userId: string) {
    return this.prisma.address.findMany({
      where: { userId, archivedAt: null },
      select: addressSelect,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }
  /** The caller's own live address, in the query, never fetched-then-checked. */
  findOwnAddress(userId: string, id: string) {
    return this.prisma.address.findFirst({
      where: { id, userId, archivedAt: null },
    });
  }
  countLive(userId: string) {
    return this.prisma.address.count({ where: { userId, archivedAt: null } });
  }

  /** Create (and optionally archive the one it replaces) in one transaction. */
  saveAddress(
    userId: string,
    data: Omit<Prisma.AddressUncheckedCreateInput, 'userId'>,
    replacesId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true, archivedAt: null },
          data: { isDefault: false },
        });
      }
      if (replacesId) {
        await tx.address.updateMany({
          where: { id: replacesId, userId },
          data: { archivedAt: new Date(), isDefault: false },
        });
      }
      return tx.address.create({
        data: { ...data, userId },
        select: addressSelect,
      });
    });
  }

  async archiveAddress(userId: string, id: string) {
    const { count } = await this.prisma.address.updateMany({
      where: { id, userId, archivedAt: null },
      data: { archivedAt: new Date(), isDefault: false },
    });
    return count === 1;
  }
}
