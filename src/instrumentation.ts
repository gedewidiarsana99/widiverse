/** Runs once when a server instance starts: validates production configuration. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  if (process.env.CMS_SKIP_ENV_CHECK === "1") return;
  const { assertProductionEnv } = await import("@/lib/env-check");
  assertProductionEnv();
}
