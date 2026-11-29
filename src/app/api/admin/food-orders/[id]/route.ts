import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, foodOrders } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

const patchFoodOrderSchema = z.object({
  orderStatus: z
    .enum(["PENDING", "PREPARING", "DELIVERED", "CANCELLED"])
    .optional(),
  paymentStatus: z
    .enum(["UNPAID", "WAITING_VERIFICATION", "PAID", "REJECTED", "REFUNDED"])
    .optional(),
  promoVerificationStatus: z
    .enum(["NONE", "AUTO_APPLIED", "PENDING_REVIEW", "APPROVED", "REJECTED"])
    .optional(),
  adminNote: z.string().trim().max(400).optional().nullable(),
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
    const parsed = patchFoodOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data pembaruan pesanan makan tidak valid." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(foodOrders)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(foodOrders.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Pesanan makan tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ order: updated });
  } catch (error) {
    console.error("PATCH /api/admin/food-orders/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui pesanan makan." },
      { status: 500 }
    );
  }
}
