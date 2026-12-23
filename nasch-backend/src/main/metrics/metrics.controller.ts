import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { MetricsTokenGuard } from './metrics-token.guard';
import { MetricsService } from './metrics.service';

/**
 * Prometheus scrape endpoint. The one route that does not answer with the
 * `sendResponse` envelope (D-52): Prometheus reads its own text format and
 * nothing else. Not in the API docs, not rate-limited (a scraper polls on a
 * fixed schedule from one address), and guarded by a token, not a session.
 * Served at `/metrics`, outside the API prefix (`app.setup.ts`).
 */
@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  @SkipThrottle()
  @UseGuards(MetricsTokenGuard)
  async scrape(@Res() res: Response) {
    const { contentType, body } = await this.metrics.scrape();
    res.setHeader('Cache-Control', 'no-store');
    res.type(contentType).send(body);
  }
}
