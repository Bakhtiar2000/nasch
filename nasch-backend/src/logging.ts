import { ConsoleLogger } from '@nestjs/common';

/**
 * Human-readable lines locally, one JSON object per line in production.
 *
 * The colours and aligned columns that make a log readable in a terminal are
 * exactly what stops a log shipper parsing it: a stack trace becomes twelve
 * unrelated entries, and "find every 500 in the last hour" becomes a substring
 * search. Structured output is what makes logs queryable, and queryable logs
 * are the difference between monitoring and hoping.
 *
 * `LOG_FORMAT` overrides the default in either direction — `json` to check the
 * shipped shape locally, `pretty` to read production output by eye during an
 * incident.
 */
export function useJsonLogs(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.LOG_FORMAT === 'json') return true;
  if (env.LOG_FORMAT === 'pretty') return false;
  return env.NODE_ENV === 'production';
}

export function createLogger(env: NodeJS.ProcessEnv = process.env) {
  return new ConsoleLogger({
    json: useJsonLogs(env),
    // Colour codes in a shipped log are noise that every consumer has to strip.
    colors: !useJsonLogs(env),
  });
}
