/**
 * Auth.js (NextAuth v5) configuration: credentials login, JWT sessions,
 * bcrypt password hashes, login rate limiting.
 */
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { loginPath } from "@/lib/admin-path";

declare module "next-auth" {
  interface Session {
    user: { id: string; name: string; email: string; image?: string | null };
  }
}

class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

const loginSchema = z.object({ email: z.string().min(1).max(200), password: z.string().min(1).max(200) });

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: loginPath() },
  trustHost: true,
  providers: [
    Credentials({
      credentials: { email: { label: "Email" }, password: { label: "Password", type: "password" } },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const ip = request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
        const login = parsed.data.email.toLowerCase().trim();
        if (!(await rateLimit(`login:${ip}:${login}`, 8, 15 * 60_000)).ok) throw new RateLimited();

        const [user] = await db
          .select()
          .from(users)
          .where(and(or(eq(users.email, login), eq(users.username, login)), isNull(users.deletedAt)))
          .limit(1);
        // Always run bcrypt to keep timing similar for unknown users.
        const hash = user?.passwordHash ?? "$2a$12$CwTycUXWue0Thq9StjUM0uJ8.7k5m1b1Yt3Jt1Y5y5y5y5y5y5y5y";
        const valid = await bcrypt.compare(parsed.data.password, hash);
        if (!user || !valid) return null;
        await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
        return { id: user.id, name: user.name, email: user.email, image: user.avatarUrl };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid as string;
      return session;
    },
  },
});
