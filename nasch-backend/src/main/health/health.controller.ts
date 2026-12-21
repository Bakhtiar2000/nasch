import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import sendResponse from 'src/utils/sendResponse';
import { HealthService } from './health.service';

/**
 * Liveness and readiness, which are **not** the same question.
 *
 * - **Liveness** — "is this process broken?" Answered without touching anything
 *   external, because the consequence of a false negative is a restart. If this
 *   reported unhealthy whenever the database blipped, a platform would restart
 *   every instance during a database incident — turning a recoverable outage
 *   into a crash loop that prolongs it.
 * - **Readiness** — "should traffic come here?" This one *does* check the
 *   database, because an instance that cannot reach it can serve almost nothing
 *   useful, and a load balancer removing it from rotation is the right answer.
 *
 * Conflating the two is the classic health-check mistake, so they are two
 * endpoints giving two different answers.
 *
 * Both skip rate limiting: a monitor polling on a fixed schedule from one
 * address is exactly the traffic shape the limiter exists to stop.
 *
 * They go through `sendResponse` like everything else. A monitor reads the
 * status code, so the envelope costs nothing, and one exception to the envelope
 * rule is how a second one gets justified later.
 */
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @SkipThrottle()
  @ApiOperation({
    summary: 'Liveness — is the process running?',
    description:
      'Never touches the database; always 200 if the process can answer at all. Point a restart policy at this one.',
  })
  liveness(@Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Alive',
      data: this.healthService.liveness(),
    });
  }

  @Get('ready')
  @SkipThrottle()
  @ApiOperation({
    summary: 'Readiness — should this instance receive traffic?',
    description:
      'Checks the database with a trivial query, and answers 503 when it cannot be reached so a load balancer takes this instance out of rotation. Point an uptime check at this one.',
  })
  async readiness(@Res() res: Response) {
    const report = await this.healthService.readiness();

    sendResponse(res, {
      statusCode: report.ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE,
      success: report.ready,
      message: report.ready ? 'Ready' : 'Not ready',
      data: report,
    });
  }
}
