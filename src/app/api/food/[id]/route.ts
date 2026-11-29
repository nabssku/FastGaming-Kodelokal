import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, foodOrders } from "@/db";
import { requireCustomer } from "@/lib/auth-guards";

const patchFoodSchema = z.object({
  action: z.literal("upload_payment_proof"),
  paymentProofUrl: z.string().min(5).max(1000),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireCustomer();
    if (authResult.error) return authResult.error;
    const { user } = authResult;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchFoodSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Bukti pembayaran tidak valid." },
        { status: 400 }
      );
    }

    const [order] = await db
      .select()
      .from(foodOrders)
      .where(and(eq(foodOrders.id, id), eq(foodOrders.userId, user.id)))
      .limit(1);

    if (!order) {
      return NextResponse.json(
        { error: "Pesanan makan tidak ditemukan." },
        { status: 404 }
      );
    }

    const [updated] = await db
      .update(foodOrders)
      .set({
        paymentMethod: "QRIS_STATIC",
        paymentProofUrl: parsed.data.paymentProofUrl,
        paymentStatus: "WAITING_VERIFICATION",
        updatedAt: new Date(),
      })
      .where(eq(foodOrders.id, order.id))
      .returning();

    return NextResponse.json({ order: updated });
  } catch (error) {
    console.error("PATCH /api/food/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal mengunggah bukti pembayaran." },
      { status: 500 }
    );
  }
}
