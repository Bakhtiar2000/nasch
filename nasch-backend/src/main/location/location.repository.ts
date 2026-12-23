import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

const placeSelect = { id: true, name: true, nameBn: true } as const;

@Injectable()
export class LocationRepository {
  constructor(private readonly prisma: PrismaService) {}

  divisions(countryCode: string) {
    return this.prisma.division.findMany({
      where: { isActive: true, country: { code: countryCode, isActive: true } },
      select: placeSelect,
      orderBy: { name: 'asc' },
    });
  }
  districts(divisionId: string) {
    return this.prisma.district.findMany({
      where: { divisionId, isActive: true, division: { isActive: true } },
      select: placeSelect,
      orderBy: { name: 'asc' },
    });
  }
  thanas(districtId: string) {
    return this.prisma.thana.findMany({
      where: {
        districtId,
        isActive: true,
        district: { isActive: true, division: { isActive: true } },
      },
      select: placeSelect,
      orderBy: { name: 'asc' },
    });
  }
  /** The thana with its whole chain, for the deliverable check. */
  thanaChain(id: string) {
    return this.prisma.thana.findUnique({
      where: { id },
      select: {
        id: true,
        isActive: true,
        district: {
          select: {
            isActive: true,
            division: {
              select: {
                isActive: true,
                country: { select: { isActive: true } },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Every district with its division, switched off or not: the console
   * filters orders by where they went, and an old order may have gone to a
   * district since switched off (D-59).
   */
  allDistricts() {
    return this.prisma.district.findMany({
      select: {
        id: true,
        name: true,
        nameBn: true,
        isActive: true,
        division: { select: { name: true } },
      },
      orderBy: [{ division: { name: 'asc' } }, { name: 'asc' }],
    });
  }

  // Admin: switch a place on or off.
  setActive(
    level: 'division' | 'district' | 'thana',
    id: string,
    isActive: boolean,
  ) {
    const data = { isActive };
    switch (level) {
      case 'division':
        return this.prisma.division.updateMany({ where: { id }, data });
      case 'district':
        return this.prisma.district.updateMany({ where: { id }, data });
      case 'thana':
        return this.prisma.thana.updateMany({ where: { id }, data });
    }
  }
}
