import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, users } from "@/db";
import { requireCustomer } from "@/lib/auth-guards";

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120).optional(),
  phone: z
    .string()
    .trim()
    .max(24)
    .optional()
    .nullable(),
});

export async function GET() {
  const authResult = await requireCustomer();
  if (authResult.error) return authResult.error;
  const { user } = authResult;

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      image: user.image,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
  });
}

export async function PATCH(request: Request) {
  try {
    const authResult = await requireCustomer();
    if (authResult.error) return authResult.error;
    const { user } = authResult;

    const body = await request.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data profil tidak valid." },
        { status: 400 }
      );
    }

    const updates: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.name !== undefined) {
      updates.name = parsed.data.name;
    }
    if (parsed.data.phone !== undefined) {
      updates.phone = parsed.data.phone?.trim() || null;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, user.id))
      .returning();

    return NextResponse.json({
      user: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        phone: updated.phone,
        image: updated.image,
        role: updated.role,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("PATCH /api/profile error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui profil." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const authResult = await requireCustomer();
    if (authResult.error) return authResult.error;
    const { user } = authResult;

    if (user.role === "ADMIN") {
      return NextResponse.json(
        { error: "Akun pengelola tidak dapat dihapus." },
        { status: 403 }
      );
    }

    const now = new Date();
    await db
      .update(users)
      .set({
        email: `deleted_${user.id}@deleted.local`,
        name: "Akun Dihapus",
        phone: null,
        image: null,
        googleId: null,
        deletedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/profile error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus akun." },
      { status: 500 }
    );
  }
}
