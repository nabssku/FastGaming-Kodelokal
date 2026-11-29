import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, promoBanners } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

const updateBannerSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  subtitle: z.string().trim().max(240).optional(),
  badgeText: z.string().trim().max(40).optional(),
  imageUrl: z.string().trim().min(1).max(1000).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = updateBannerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data update banner tidak valid." },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(promoBanners)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(promoBanners.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Banner tidak ditemukan." }, { status: 404 });
  }

  revalidatePath("/");
  return NextResponse.json({ banner: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const { id } = await context.params;
  await db.delete(promoBanners).where(eq(promoBanners.id, id));
  revalidatePath("/");
  return NextResponse.json({ deleted: true });
}
