import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, promotions } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";
import { getPromoScheduleStatus } from "@/lib/promo-engine";

const updatePromoSchema = z.object({
  type: z.enum(["SPECIAL_OFFER", "PROMO_CODE"]).optional(),
  code: z.string().trim().max(40).optional().nullable(),
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().max(500).optional(),
  discountType: z.enum(["FIXED", "PERCENTAGE"]).optional(),
  discountValue: z.number().int().min(1).optional(),
  maxDiscountAmount: z.number().int().min(1).optional().nullable(),
  applicableTo: z.enum(["BOOKING", "FOOD", "BOTH"]).optional(),
  minPurchaseAmount: z.number().int().min(0).optional(),
  minDurationHours: z.number().int().min(0).max(24).optional(),
  applicableCategoryIds: z.array(z.string().uuid()).optional(),
  requirements: z.array(z.string().trim().min(1).max(200)).max(12).optional(),
  requiresProofUpload: z.boolean().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  usageLimit: z.number().int().min(1).optional().nullable(),
  perUserLimit: z.number().int().min(1).optional().nullable(),
  isActive: z.boolean().optional(),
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
    const parsed = updatePromoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data update promo tidak valid." },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select()
      .from(promotions)
      .where(eq(promotions.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Promo tidak ditemukan." },
        { status: 404 }
      );
    }

    const input = parsed.data;
    const nextType = input.type ?? existing.type;
    const nextStartsAt = input.startsAt
      ? new Date(input.startsAt)
      : existing.startsAt;
    const nextEndsAt = input.endsAt ? new Date(input.endsAt) : existing.endsAt;

    if (nextEndsAt <= nextStartsAt) {
      return NextResponse.json(
        { error: "Tanggal berakhir harus lebih besar dari tanggal mulai." },
        { status: 400 }
      );
    }

    const nextCode =
      nextType === "PROMO_CODE"
        ? (input.code !== undefined ? input.code : existing.code)
            ?.trim()
            .toUpperCase()
            .replace(/\s+/g, "") || null
        : null;

    if (nextType === "PROMO_CODE" && (!nextCode || nextCode.length < 3)) {
      return NextResponse.json(
        { error: "Kode promo minimal 3 karakter." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(promotions)
      .set({
        type: nextType,
        code: nextCode,
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.discountType !== undefined
          ? { discountType: input.discountType }
          : {}),
        ...(input.discountValue !== undefined
          ? { discountValue: input.discountValue }
          : {}),
        ...(input.maxDiscountAmount !== undefined
          ? { maxDiscountAmount: input.maxDiscountAmount }
          : {}),
        ...(input.applicableTo !== undefined
          ? { applicableTo: input.applicableTo }
          : {}),
        ...(input.minPurchaseAmount !== undefined
          ? { minPurchaseAmount: input.minPurchaseAmount }
          : {}),
        ...(input.minDurationHours !== undefined
          ? { minDurationHours: input.minDurationHours }
          : {}),
        ...(input.applicableCategoryIds !== undefined
          ? { applicableCategoryIds: input.applicableCategoryIds }
          : {}),
        ...(input.requirements !== undefined
          ? { requirements: input.requirements }
          : {}),
        ...(input.requiresProofUpload !== undefined
          ? { requiresProofUpload: input.requiresProofUpload }
          : {}),
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        ...(input.usageLimit !== undefined ? { usageLimit: input.usageLimit } : {}),
        ...(input.perUserLimit !== undefined
          ? { perUserLimit: input.perUserLimit }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(promotions.id, id))
      .returning();

    revalidatePath("/");
    return NextResponse.json({
      promo: {
        ...updated,
        scheduleStatus: getPromoScheduleStatus(updated),
      },
    });
  } catch (error: unknown) {
    const err = error as { code?: string };
    if (err?.code === "23505") {
      return NextResponse.json(
        { error: "Kode promo sudah digunakan." },
        { status: 409 }
      );
    }
    console.error("PATCH /api/admin/promos/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui promo." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const { id } = await context.params;
    await db.delete(promotions).where(eq(promotions.id, id));
    revalidatePath("/");
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/admin/promos/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus promo." },
      { status: 500 }
    );
  }
}
