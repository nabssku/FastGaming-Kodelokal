import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import { db, users, type UserRecord } from "@/db";

export async function getActiveSessionUser(): Promise<UserRecord | null> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  return user ?? null;
}

export async function requireCustomer(): Promise<
  { user: UserRecord; error: null } | { user: null; error: NextResponse }
> {
  const user = await getActiveSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Silakan masuk dengan Google terlebih dahulu." },
        { status: 401 }
      ),
    };
  }
  return { user, error: null };
}

export async function requireAdmin(): Promise<
  { user: UserRecord; error: null } | { user: null; error: NextResponse }
> {
  const user = await getActiveSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Sesi admin tidak ditemukan. Silakan login kembali." },
        { status: 401 }
      ),
    };
  }
  if (user.role !== "ADMIN") {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Akses ditolak. Hanya akun pengelola yang diizinkan." },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}
