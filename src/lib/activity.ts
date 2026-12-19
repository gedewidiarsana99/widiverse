import "server-only";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";

/** Writes an audit-log entry. Never throws (logging must not break the action). */
export async function logActivity(entry: {
  siteId: string | null;
  userId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  summary?: string;
  meta?: Record<string, unknown>;
}) {
  try {
    await db.insert(activityLogs).values({ ...entry, meta: entry.meta ?? {} });
  } catch (e) {
    console.error("activity log failed", e);
  }
}
