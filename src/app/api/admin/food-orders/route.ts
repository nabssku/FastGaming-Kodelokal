import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { db, foodOrders, foodOrderItems, branches } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const orders = await db
      .select({
        order: foodOrders,
        branchName: branches.name,
      })
      .from(foodOrders)
      .innerJoin(branches, eq(foodOrders.branchId, branches.id))
      .orderBy(desc(foodOrders.createdAt))
      .limit(120);

    const ids = orders.map((o) => o.order.id);
    const items =
      ids.length > 0
        ? await db
            .select()
            .from(foodOrderItems)
            .where(inArray(foodOrderItems.foodOrderId, ids))
        : [];

    return NextResponse.json({
      orders: orders.map((r) => ({
        ...r.order,
        branchName: r.branchName,
        items: items.filter((it) => it.foodOrderId === r.order.id),
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/food-orders error:", error);
    return NextResponse.json(
      { error: "Gagal memuat antrian pesanan makan." },
      { status: 500 }
    );
  }
}
