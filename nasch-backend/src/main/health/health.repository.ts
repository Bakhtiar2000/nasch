import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class HealthRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The cheapest question that still proves a round trip.
   *
   * Deliberately not a `count()` on a real table: that would make the answer
   * depend on how much data there is, and a readiness probe must cost the same
   * on an empty database and a full one. `SELECT 1` proves the connection is
   * open and the server is answering, which is the whole claim being made.
   */
  async ping(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }
}
