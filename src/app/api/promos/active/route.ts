import { NextResponse } from "next/server";
import { and, asc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { db, promotions, bookings, foodOrders } from "@/db";
import { getActiveSessionUser } from "@/lib/auth-guards";
import { evaluatePromotion } from "@/lib/promo-engine";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const context =
      searchParams.get("context") === "FOOD" ? "FOOD" : "BOOKING";
    const subtotal = Math.max(
      0,
      Number.parseInt(searchParams.get("subtotal") || "0", 10) || 0
    );
    const durationHours = Math.max(
      0,
      Number.parseInt(searchParams.get("durationHours") || "0", 10) || 0
    );
    const categoryId = searchParams.get("categoryId") || undefined;

    const now = new Date();
    const user = await getActiveSessionUser();

    const activeOffers = await db
      .select()
      .from(promotions)
      .where(
        and(
          eq(promotions.type, "SPECIAL_OFFER"),
          eq(promotions.isActive, true),
          lte(promotions.startsAt, now),
          gte(promotions.endsAt, now)
        )
      )
      .orderBy(asc(promotions.createdAt));

    const filteredOffers = activeOffers.filter(
      (p) => p.applicableTo === "BOTH" || p.applicableTo === context
    );

    const results = await Promise.all(
      filteredOffers.map(async (promo) => {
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
          subtotalAmount: subtotal,
          durationHours,
          categoryId,
          userUsageCount,
          now,
        });

        return {
          ...promo,
          evaluation,
        };
      })
    );

    return NextResponse.json({ offers: results });
  } catch (error) {
    console.error("GET /api/promos/active error:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar Special Offer." },
      { status: 500 }
    );
  }
}
