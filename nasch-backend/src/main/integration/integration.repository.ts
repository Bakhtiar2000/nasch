import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class IntegrationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.integration.findMany();
  }

  find(key: string) {
    return this.prisma.integration.findUnique({ where: { key } });
  }

  upsert(
    key: string,
    data: {
      config: Record<string, string>;
      secretSealed: string | null;
      enabled: boolean;
      updatedBy: string;
    },
  ) {
    return this.prisma.integration.upsert({
      where: { key },
      create: { key, ...data },
      update: data,
    });
  }
}
