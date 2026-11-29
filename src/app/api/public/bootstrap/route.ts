import { NextResponse } from "next/server";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import {
  db,
  branches,
  promoBanners,
  menuItems,
  promotions,
  roomCategories,
  roomModes,
} from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const now = new Date();

    const [
      activeBranches,
      banners,
      menus,
      activeSpecialOffers,
      categories,
      modes,
    ] = await Promise.all([
      db
        .select()
        .from(branches)
        .where(eq(branches.isActive, true))
        .orderBy(asc(branches.createdAt)),
      db
        .select()
        .from(promoBanners)
        .where(eq(promoBanners.isActive, true))
        .orderBy(asc(promoBanners.sortOrder), asc(promoBanners.createdAt)),
      db
        .select()
        .from(menuItems)
        .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt)),
      db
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
        .orderBy(asc(promotions.createdAt)),
      db
        .select()
        .from(roomCategories)
        .where(eq(roomCategories.isActive, true))
        .orderBy(asc(roomCategories.sortOrder)),
      db
        .select()
        .from(roomModes)
        .where(eq(roomModes.isActive, true))
        .orderBy(asc(roomModes.sortOrder)),
    ]);

    return NextResponse.json(
      {
        branches: activeBranches,
        banners,
        menuItems: menus,
        specialOffers: activeSpecialOffers,
        categories: categories.map((cat) => ({
          ...cat,
          modes: modes.filter((m) => m.categoryId === cat.id),
        })),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("GET /api/public/bootstrap error:", error);
    return NextResponse.json(
      { error: "Gagal memuat data awal aplikasi." },
      { status: 500 }
    );
  }
}
