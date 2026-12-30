/** Editorial workflow helpers: co-authors, reviewers and post participants. */
import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { permissions, postAuthors, posts, rolePermissions, roles, siteMembers, users } from "@/db/schema";

export async function isCoAuthor(postId: string, userId: string) {
  const [row] = await db.select({ u: postAuthors.userId }).from(postAuthors).where(and(eq(postAuthors.postId, postId), eq(postAuthors.userId, userId)));
  return !!row;
}

export async function coAuthorsOf(postId: string) {
  return db
    .select({ id: users.id, name: users.name, username: users.username })
    .from(postAuthors)
    .innerJoin(users, eq(users.id, postAuthors.userId))
    .where(eq(postAuthors.postId, postId))
    .orderBy(asc(postAuthors.position));
}

/** Site members who can open and publish anyone's post, i.e. can be asked to review. */
export async function listReviewers(siteId: string) {
  return db
    .selectDistinct({ id: users.id, name: users.name })
    .from(siteMembers)
    .innerJoin(users, eq(users.id, siteMembers.userId))
    .innerJoin(roles, eq(roles.id, siteMembers.roleId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(and(eq(siteMembers.siteId, siteId), eq(permissions.key, "posts.edit_any"), isNull(users.deletedAt)))
    .orderBy(asc(users.name));
}

/** Keeps only ids of active members of the site. */
export async function siteMemberIds(siteId: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: siteMembers.userId })
    .from(siteMembers)
    .innerJoin(users, eq(users.id, siteMembers.userId))
    .where(and(eq(siteMembers.siteId, siteId), inArray(siteMembers.userId, ids), isNull(users.deletedAt)));
  const ok = new Set(rows.map((r) => r.id));
  return ids.filter((id) => ok.has(id));
}

/** Author, co-authors and reviewer of a post. */
export async function postParticipants(postId: string) {
  const [p] = await db.select({ authorId: posts.authorId, assigneeId: posts.assigneeId }).from(posts).where(eq(posts.id, postId));
  if (!p) return [];
  const co = await db.select({ id: postAuthors.userId }).from(postAuthors).where(eq(postAuthors.postId, postId));
  return [...new Set([p.authorId, p.assigneeId, ...co.map((c) => c.id)].filter((x): x is string => !!x))];
}
