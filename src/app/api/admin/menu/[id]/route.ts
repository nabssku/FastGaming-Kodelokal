import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, menuItems } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

const updateMenuSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.enum(["MAKANAN", "MINUMAN", "SNACK", "PAKET"]).optional(),
  description: z.string().trim().max(300).optional(),
  price: z.number().int().min(1000).max(5000000).optional(),
  imageUrl: z.string().trim().min(1).max(1000).optional(),
  isAvailable: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateMenuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data update menu tidak valid." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(menuItems)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(menuItems.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Menu tidak ditemukan." }, { status: 404 });
    }

    revalidatePath("/");
    return NextResponse.json({ menuItem: updated });
  } catch (error) {
    console.error("PATCH /api/admin/menu/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui menu." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { id } = await context.params;
  await db.delete(menuItems).where(eq(menuItems.id, id));
  revalidatePath("/");
  return NextResponse.json({ deleted: true });
}
