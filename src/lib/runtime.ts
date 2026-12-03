/** Runtime-only namespacing; production keeps the historical names. */
const appEnv = process.env.APP_ENV;
export const isQaRuntime = appEnv === "qa" || appEnv === "full-qa";
export const isFullQaRuntime = appEnv === "full-qa";

export function runtimeCookieName(base: string): string {
  if (isFullQaRuntime) return `${base}_full_qa`;
  return appEnv === "qa" ? `${base}_qa` : base;
}
