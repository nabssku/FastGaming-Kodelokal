import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { and, eq, isNull } from "drizzle-orm";
import { db, users } from "@/db";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/",
    error: "/",
  },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: {
        params: {
          prompt: "select_account",
        },
      },
    }),
    Credentials({
      id: "admin-login",
      name: "Admin Login",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : "";
        const password =
          typeof credentials?.password === "string" ? credentials.password : "";

        if (!email || !password) return null;

        const [admin] = await db
          .select()
          .from(users)
          .where(
            and(
              eq(users.email, email),
              eq(users.role, "ADMIN"),
              isNull(users.deletedAt)
            )
          )
          .limit(1);

        if (!admin || !admin.passwordHash) return null;

        const valid = await bcrypt.compare(password, admin.passwordHash);
        if (!valid) return null;

        return {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          image: admin.image,
          role: "ADMIN" as const,
          phone: admin.phone,
          createdAt: admin.createdAt.toISOString(),
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        const email = user.email?.trim().toLowerCase();
        if (!email) return false;

        const [existing] = await db
          .select()
          .from(users)
          .where(eq(users.email, email))
          .limit(1);

        // Keep strict separation: seeded ADMIN account must sign in via /admin/login
        if (existing && existing.role === "ADMIN") {
          return "/admin/login?error=UseAdminLogin";
        }

        if (!existing) {
          const [created] = await db
            .insert(users)
            .values({
              email,
              name: user.name?.trim() || email.split("@")[0],
              image: user.image ?? null,
              role: "CUSTOMER",
              googleId: account.providerAccountId,
            })
            .returning();

          user.id = created.id;
          user.role = "CUSTOMER";
          user.phone = created.phone;
          user.createdAt = created.createdAt.toISOString();
        } else {
          const [updated] = await db
            .update(users)
            .set({
              image: user.image ?? existing.image,
              googleId: account.providerAccountId,
              deletedAt: null,
              updatedAt: new Date(),
            })
            .where(eq(users.id, existing.id))
            .returning();

          user.id = updated.id;
          user.name = updated.name;
          user.role = "CUSTOMER";
          user.phone = updated.phone;
          user.createdAt = updated.createdAt.toISOString();
        }
      }
      return true;
    },
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role ?? "CUSTOMER";
        token.phone = user.phone ?? null;
        token.createdAt = user.createdAt;
      }

      if (trigger === "update" && session) {
        if (typeof session.name === "string") token.name = session.name;
        if (typeof session.phone === "string" || session.phone === null) {
          token.phone = session.phone;
        }
      }

      // Periodically sync fresh profile from DB when token has id
      if (typeof token.id === "string" && !user) {
        const [dbUser] = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            phone: users.phone,
            image: users.image,
            role: users.role,
            createdAt: users.createdAt,
            deletedAt: users.deletedAt,
          })
          .from(users)
          .where(eq(users.id, token.id))
          .limit(1);

        if (!dbUser || dbUser.deletedAt) {
          token.revoked = true;
        } else {
          token.name = dbUser.name;
          token.email = dbUser.email;
          token.phone = dbUser.phone;
          token.picture = dbUser.image;
          token.role = dbUser.role;
          token.createdAt = dbUser.createdAt.toISOString();
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (token.revoked) {
        return { ...session, user: undefined as unknown as typeof session.user };
      }

      if (session.user) {
        session.user.id = String(token.id ?? "");
        session.user.role =
          token.role === "ADMIN" ? "ADMIN" : "CUSTOMER";
        session.user.phone =
          typeof token.phone === "string" ? token.phone : null;
        session.user.createdAt =
          typeof token.createdAt === "string" ? token.createdAt : undefined;
      }
      return session;
    },
  },
});
