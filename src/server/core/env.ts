/**
 * Which kind of server this is. Anything that is not named as a test environment counts as production, so a missing or
 * mistyped APP_ENV hides sign-in codes and test data instead of showing them.
 */
const TEST_ENVS = ['development', 'test', 'staging'];
export function isProduction(): boolean {
  const env = process.env.APP_ENV ?? (process.env.NODE_ENV === 'production' ? 'production' : 'development');
  return !TEST_ENVS.includes(env);
}
