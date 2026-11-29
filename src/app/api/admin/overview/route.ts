import { NextResponse } from "next/server";
import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import {
  db,
  bookings,
  foodOrders,
  units,
  roomCategories,
  roomModes,
  promotions,
} from "@/db";
import { requireAdmin } from "@/lib/auth-guards";
import { getTodayWibDateString } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const now = new Date();
    const todayWib = getTodayWibDateString(now);
    const monthPrefix = todayWib.slice(0, 7); // YYYY-MM

    const [
      allTodayBookings,
      monthBookings,
      monthFood,
      pendingVerifications,
      pendingPromoReviews,
      allUnits,
      allCategories,
      activePromosCount,
      recentBookings,
    ] = await Promise.all([
      db
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.bookingDate, todayWib),
            ne(bookings.bookingStatus, "CANCELLED")
          )
        ),
      db
        .select({
          totalAmount: bookings.totalAmount,
          paymentStatus: bookings.paymentStatus,
          bookingStatus: bookings.bookingStatus,
          bookingDate: bookings.bookingDate,
        })
        .from(bookings)
        .where(
          and(
            sql`${bookings.bookingDate} LIKE ${monthPrefix + "%"}`,
            ne(bookings.bookingStatus, "CANCELLED")
          )
        ),
      db
        .select({
          totalAmount: foodOrders.totalAmount,
          paymentStatus: foodOrders.paymentStatus,
          orderStatus: foodOrders.orderStatus,
          createdAt: foodOrders.createdAt,
        })
        .from(foodOrders)
        .where(
          and(
            gte(foodOrders.createdAt, new Date(`${monthPrefix}-01T00:00:00+07:00`)),
            ne(foodOrders.orderStatus, "CANCELLED")
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(bookings)
        .where(
          and(
            eq(bookings.paymentStatus, "WAITING_VERIFICATION"),
            ne(bookings.bookingStatus, "CANCELLED")
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(bookings)
        .where(
          and(
            eq(bookings.promoVerificationStatus, "PENDING_REVIEW"),
            ne(bookings.bookingStatus, "CANCELLED")
          )
        ),
      db.select().from(units),
      db.select().from(roomCategories),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(promotions)
        .where(
          and(
            eq(promotions.isActive, true),
            gte(promotions.endsAt, now)
          )
        ),
      db
        .select({
          booking: bookings,
          categoryName: roomCategories.name,
          modeName: roomModes.name,
          unitCode: units.code,
          unitName: units.name,
        })
        .from(bookings)
        .innerJoin(roomCategories, eq(bookings.categoryId, roomCategories.id))
        .innerJoin(roomModes, eq(bookings.modeId, roomModes.id))
        .innerJoin(units, eq(bookings.unitId, units.id))
        .orderBy(desc(bookings.createdAt))
        .limit(8),
    ]);

    const todayBookingRevenue = allTodayBookings
      .filter((b) => b.paymentStatus === "PAID")
      .reduce((acc, b) => acc + b.totalAmount, 0);

    const todayFoodRevenue = monthFood
      .filter(
        (f) =>
          f.paymentStatus === "PAID" &&
          getTodayWibDateString(new Date(f.createdAt)) === todayWib
      )
      .reduce((acc, f) => acc + f.totalAmount, 0);

    const monthRevenue =
      monthBookings
        .filter((b) => b.paymentStatus === "PAID")
        .reduce((acc, b) => acc + b.totalAmount, 0) +
      monthFood
        .filter((f) => f.paymentStatus === "PAID")
        .reduce((acc, f) => acc + f.totalAmount, 0);

    const pendingFoodCountRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(foodOrders)
      .where(inArray(foodOrders.orderStatus, ["PENDING", "PREPARING"]));

    const categorySummary = allCategories.map((cat) => {
      const catUnits = allUnits.filter((u) => u.categoryId === cat.id);
      const activeCount = catUnits.filter((u) => u.status === "ACTIVE").length;
      const maintenanceCount = catUnits.filter(
        (u) => u.status === "MAINTENANCE"
      ).length;
      const todayCount = allTodayBookings.filter(
        (b) => b.categoryId === cat.id
      ).length;
      return {
        id: cat.id,
        name: cat.name,
        totalUnits: catUnits.length,
        activeUnits: activeCount,
        maintenanceUnits: maintenanceCount,
        todayBookings: todayCount,
      };
    });

    return NextResponse.json({
      todayWib,
      kpi: {
        todayRevenue: todayBookingRevenue + todayFoodRevenue,
        monthRevenue,
        todayBookingsCount: allTodayBookings.length,
        pendingPaymentVerifications: pendingVerifications[0]?.count ?? 0,
        pendingPromoReviews: pendingPromoReviews[0]?.count ?? 0,
        activeFoodQueue: pendingFoodCountRows[0]?.count ?? 0,
        activePromotionsCount: activePromosCount[0]?.count ?? 0,
        totalUnits: allUnits.length,
        activeUnits: allUnits.filter((u) => u.status === "ACTIVE").length,
      },
      categorySummary,
      recentBookings: recentBookings.map((r) => ({
        ...r.booking,
        categoryName: r.categoryName,
        modeName: r.modeName,
        unitCode: r.unitCode,
        unitName: r.unitName,
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/overview error:", error);
    return NextResponse.json(
      { error: "Gagal memuat ringkasan dashboard." },
      { status: 500 }
    );
  }
}
