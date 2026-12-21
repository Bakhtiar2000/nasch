/**
 * Whether this process is someone's own machine or a test run — the only
 * places the relaxed defaults (a non-`Secure` refresh cookie, `/docs`
 * published) belong.
 *
 * Asked this way round on purpose. The question used to be "is NODE_ENV
 * `production`?", so a deployment that forgot to set it got the relaxed
 * behaviour: the refresh cookie without `Secure`, and a published map of
 * every route. Now only an explicit `development` or `test` relaxes anything;
 * unset, misspelt or `staging` all get the safe answer.
 */
export function isLocalEnvironment(nodeEnv: string | undefined): boolean {
  return nodeEnv === 'development' || nodeEnv === 'test';
}
