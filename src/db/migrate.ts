/** Applies SQL migrations in ./drizzle. Run: `npm run db:migrate` */
import "./load-env";
import { db } from "./index";

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (url.startsWith("pglite:")) {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, { migrationsFolder: "./drizzle" });
  } else {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(db, { migrationsFolder: "./drizzle" });
  }
  console.log("✔ migrations applied");
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
