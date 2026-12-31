/**
 * Cloudflare Turnstile on the public forms (M-60, D-93). The API decides
 * whether a check is needed (GET /bot-check gives the site key, or null while
 * the owner has not connected Turnstile); a form sends the token it got in
 * the `x-bot-check` header. Tokens are single use, so a form resets the
 * widget after every submit.
 */
export const BOT_CHECK_HEADER = "x-bot-check";
export const TURNSTILE_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** A mutation argument that may carry a bot-check token. */
export type WithBotCheck<T> = T & { botCheck?: string | null };

/** The header to send, or none when there is no token. */
export function botCheckHeaders(
  token: string | null | undefined,
): Record<string, string> | undefined {
  return token ? { [BOT_CHECK_HEADER]: token } : undefined;
}

/** Splits a mutation argument into its body and its bot-check header. */
export function withoutBotCheck<T extends object>(
  arg: WithBotCheck<T>,
): { body: T; headers: Record<string, string> | undefined } {
  const { botCheck, ...body } = arg;
  return { body: body as T, headers: botCheckHeaders(botCheck) };
}
