import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import { ExecutionContext, Injectable } from '@nestjs/common';

const MINUTE = 60_000;

/**
 * Rate limits, in one place.
 *
 * There is a **single named throttler** (`default`). `@nestjs/throttler` applies
 * *every* named throttler to *every* route, so declaring `auth` and `mail`
 * globally would impose the mail limit on product browsing. Handlers override
 * the one throttler instead — `@Throttle({ default: AUTH_THROTTLE })` — which
 * keeps the limit readable at the handler it protects.
 */
export const DEFAULT_THROTTLE = { name: 'default', ttl: MINUTE, limit: 300 };

/**
 * Credential endpoints: login, Google login, refresh.
 *
 * Ten attempts a minute is far above what a person does and far below what
 * credential stuffing needs. `blockDuration` is the part that bites: exceeding
 * it locks the caller out for five minutes rather than letting them resume at
 * the top of the next window, so the sustainable rate is 10 per 5 minutes, not
 * 10 per minute.
 */
export const AUTH_THROTTLE = {
  ttl: MINUTE,
  limit: 10,
  blockDuration: 5 * MINUTE,
};

/**
 * `POST /auth/refresh-token` — its own limit, not the credential one.
 *
 * It shared `AUTH_THROTTLE`, and the access token lives in memory only (F-14),
 * so **every hard page load spends one refresh**. Ten page loads in a minute —
 * an admin opening orders in new tabs — tripped the limit, and the five-minute
 * block then refused every refresh from that address: the admin was signed
 * out, and so was everyone else behind the same office NAT
 * (docs/qa/FINDINGS.md Q40).
 *
 * Tight throttling buys nothing here. A refresh presents a signed, httpOnly
 * JWT, not a guessable secret — there is nothing to stuff. The limit is what
 * stops a runaway client (see Q32) without punishing someone browsing, and
 * there is deliberately no block: a burst waits out the window and carries on.
 */
export const REFRESH_THROTTLE = { ttl: MINUTE, limit: 60 };

/**
 * Endpoints that send mail to an address the caller chooses.
 *
 * `POST /auth/forgot-password` answers identically for known and unknown
 * accounts — deliberately, so it cannot be used to enumerate accounts. The cost
 * of that decision is that it will send mail for *any* address given to it, so
 * without a limit it is an open relay for the project's SMTP reputation:
 * someone else's inbox fills up, and the sending domain is what gets blocked.
 */
export const MAIL_THROTTLE = { ttl: 15 * MINUTE, limit: 3 };

/**
 * The Email tab's "send a test email". It only ever mails the signed-in
 * admin's own address, so it is not a relay. The limit is looser than
 * `MAIL_THROTTLE` because someone fixing a mail server tries several times.
 * It is still a limit, because each try is a login attempt against that server.
 */
/**
 * `POST /notification/unsubscribe` (D-47): public, and each call checks a
 * signature. Nobody unsubscribes thirty times a minute, and a guesser should
 * not get to try more than that.
 */
/**
 * `POST /product/:id/view` (Module 07): public, and it moves a number the
 * landing page sorts by. A shopper opens a few pages a minute; a script
 * pushing one product up the "most viewed" rail gets no further than this.
 */
export const VIEW_THROTTLE = { ttl: MINUTE, limit: 30 };

/**
 * Guest checkout: placing an order, starting its payment, looking it up (F-65).
 *
 * A guest order claims stock the moment it is placed, and choosing cash on
 * delivery mails a confirmation to whatever address was typed. At the global
 * 300 a minute, one script could empty the catalogue or use the shop's mail
 * server against strangers. Ten in ten minutes covers a person who retries a
 * failed payment several times. It is not tighter because Bangladeshi mobile
 * carriers put many customers behind one address (CGNAT), and those customers
 * share this bucket. The unpaid-order sweep does the rest: stock a script
 * does reserve comes back within two hours.
 */
/**
 * Opening a support ticket (D-30). Each one mails the platform's support
 * inbox and the shop's own address, and claims a support promise; ten an
 * hour is far beyond a shop with a real problem and well short of a script
 * filling the queue. Replies are looser: a conversation is quick, and they
 * mail only the assignee or the inbox.
 */
/**
 * How long to wait, in words, from the seconds the limiter reports.
 *
 * The message used to say "wait a minute" on every route, while the credential
 * routes block for five: someone who waited the minute they were told to was
 * refused again, with no hint why (docs/qa/FINDINGS.md Q30). The figure now
 * comes from the same number the `Retry-After` header carries.
 */
export function retryAfterMessage(seconds: number): string {
  const wait = Math.max(1, Math.ceil(seconds));
  const when =
    wait < 60
      ? `${wait} second${wait === 1 ? '' : 's'}`
      : `${Math.ceil(wait / 60)} minute${Math.ceil(wait / 60) === 1 ? '' : 's'}`;
  return `Too many requests. Please try again in ${when}.`;
}

/**
 * The stock guard, with a message that does not name a Java-style exception
 * class at the customer and says how long the wait really is.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  /**
   * The e2e suite makes hundreds of requests from one address, which is exactly
   * what the limiter exists to stop. It may switch itself off **only** under
   * NODE_ENV=test (never in production, whatever the variable says), and the
   * throttling test switches it back on.
   */
  protected shouldSkip(_context: ExecutionContext): Promise<boolean> {
    return Promise.resolve(
      process.env.NODE_ENV === 'test' &&
        process.env.THROTTLE_DISABLED === 'true',
    );
  }

  protected getErrorMessage(
    _context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<string> {
    return Promise.resolve(retryAfterMessage(detail.timeToBlockExpire));
  }
}

/** An OTP request: SMS costs money and is a pumping target. */
export const OTP_THROTTLE = { ttl: 10 * MINUTE, limit: 5 };
/** Public order tracking: order number + phone, so guessing must be slow. */
export const TRACK_THROTTLE = { ttl: 10 * MINUTE, limit: 15 };
/** Public forms: contact, newsletter, leads, inquiries. */
export const FORM_THROTTLE = { ttl: 10 * MINUTE, limit: 10 };
