import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, promotions, bookings, foodOrders } from "@/db";
import { getActiveSessionUser } from "@/lib/auth-guards";
import { evaluatePromotion } from "@/lib/promo-engine";

const validateSchema = z.object({
  code: z.string().trim().min(1).max(64).optional(),
  promotionId: z.string().uuid().optional(),
  context: z.enum(["BOOKING", "FOOD"]).default("BOOKING"),
  subtotalAmount: z.number().int().min(0),
  durationHours: z.number().int().min(0).optional(),
  categoryId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = validateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Parameter validasi promo tidak valid." },
        { status: 400 }
      );
    }

    const { code, promotionId, context, subtotalAmount, durationHours, categoryId } =
      parsed.data;

    if (!code && !promotionId) {
      return NextResponse.json(
        { error: "Masukkan kode promo atau pilih Special Offer." },
        { status: 400 }
      );
    }

    const [promo] = promotionId
      ? await db
          .select()
          .from(promotions)
          .where(eq(promotions.id, promotionId))
          .limit(1)
      : await db
          .select()
          .from(promotions)
          .where(eq(promotions.code, code!.toUpperCase()))
          .limit(1);

    if (!promo) {
      return NextResponse.json(
        { error: "Kode promo tidak ditemukan." },
        { status: 404 }
      );
    }

    const user = await getActiveSessionUser();
    let userUsageCount = 0;

    if (user) {
      const [bCount, fCount] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(bookings)
          .where(
            and(
              eq(bookings.userId, user.id),
              eq(bookings.promotionId, promo.id),
              ne(bookings.bookingStatus, "CANCELLED")
            )
          ),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(foodOrders)
          .where(
            and(
              eq(foodOrders.userId, user.id),
              eq(foodOrders.promotionId, promo.id),
              ne(foodOrders.orderStatus, "CANCELLED")
            )
          ),
      ]);
      userUsageCount = (bCount[0]?.count ?? 0) + (fCount[0]?.count ?? 0);
    }

    const evaluation = evaluatePromotion({
      promo,
      context,
      subtotalAmount,
      durationHours,
      categoryId,
      userUsageCount,
    });

    if (!evaluation.eligible) {
      return NextResponse.json(
        {
          valid: false,
          error: evaluation.reason,
          promo,
          evaluation,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      valid: true,
      promo,
      evaluation,
    });
  } catch (error) {
    console.error("POST /api/promos/validate error:", error);
    return NextResponse.json(
      { error: "Gagal memvalidasi promo." },
      { status: 500 }
    );
  }
}
