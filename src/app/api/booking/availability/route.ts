import { NextResponse } from "next/server";
import { and, asc, eq, gt, inArray, lte, ne } from "drizzle-orm";
import {
  db,
  branches,
  roomCategories,
  roomModes,
  units,
  bookings,
  slotHolds,
} from "@/db";
import {
  formatHour,
  getCurrentWibHour,
  getTodayWibDateString,
  rangesOverlap,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get("branchId");
    const date = searchParams.get("date");
    const startHourParam = searchParams.get("startHour");
    const endHourParam = searchParams.get("endHour");
    const holdToken = searchParams.get("holdToken") || "";

    if (!branchId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Parameter branchId dan date (YYYY-MM-DD) wajib diisi." },
        { status: 400 }
      );
    }

    const now = new Date();
    const todayWib = getTodayWibDateString(now);

    if (date < todayWib) {
      return NextResponse.json(
        { error: "Tidak dapat memilih tanggal yang sudah lewat." },
        { status: 400 }
      );
    }

    // Clean expired holds proactively
    await db.delete(slotHolds).where(lte(slotHolds.expiresAt, now));

    const [branch] = await db
      .select()
      .from(branches)
      .where(and(eq(branches.id, branchId), eq(branches.isActive, true)))
      .limit(1);

    if (!branch) {
      return NextResponse.json(
        { error: "Cabang tidak ditemukan." },
        { status: 404 }
      );
    }

    const [activeCategories, activeModes, activeUnits, dayBookings, activeHolds] =
      await Promise.all([
        db
          .select()
          .from(roomCategories)
          .where(
            and(
              eq(roomCategories.branchId, branch.id),
              eq(roomCategories.isActive, true)
            )
          )
          .orderBy(asc(roomCategories.sortOrder)),
        db
          .select()
          .from(roomModes)
          .where(eq(roomModes.isActive, true))
          .orderBy(asc(roomModes.sortOrder)),
        db
          .select()
          .from(units)
          .where(and(eq(units.branchId, branch.id), eq(units.status, "ACTIVE"))),
        db
          .select({
            unitId: bookings.unitId,
            startHour: bookings.startHour,
            endHour: bookings.endHour,
          })
          .from(bookings)
          .where(
            and(
              eq(bookings.branchId, branch.id),
              eq(bookings.bookingDate, date),
              inArray(bookings.bookingStatus, [
                "PENDING",
                "CONFIRMED",
                "CHECKED_IN",
              ])
            )
          ),
        db
          .select({
            unitId: slotHolds.unitId,
            startHour: slotHolds.startHour,
            endHour: slotHolds.endHour,
            holdToken: slotHolds.holdToken,
          })
          .from(slotHolds)
          .where(
            and(
              eq(slotHolds.branchId, branch.id),
              eq(slotHolds.bookingDate, date),
              gt(slotHolds.expiresAt, now),
              holdToken ? ne(slotHolds.holdToken, holdToken) : undefined
            )
          ),
      ]);

    const activeCategoryIds = new Set(activeCategories.map((c) => c.id));
    const eligibleUnits = activeUnits.filter((u) =>
      activeCategoryIds.has(u.categoryId)
    );

    const blocksByUnit = new Map<string, Array<{ start: number; end: number }>>();
    for (const b of dayBookings) {
      const list = blocksByUnit.get(b.unitId) ?? [];
      list.push({ start: b.startHour, end: b.endHour });
      blocksByUnit.set(b.unitId, list);
    }
    for (const h of activeHolds) {
      const list = blocksByUnit.get(h.unitId) ?? [];
      list.push({ start: h.startHour, end: h.endHour });
      blocksByUnit.set(h.unitId, list);
    }

    const isUnitFree = (unitId: string, start: number, end: number) => {
      const blocks = blocksByUnit.get(unitId);
      if (!blocks || blocks.length === 0) return true;
      return !blocks.some((blk) => rangesOverlap(start, end, blk.start, blk.end));
    };

    const currentWibHour = getCurrentWibHour(now);
    const earliestHour =
      date === todayWib
        ? Math.max(branch.openHour, currentWibHour + 1)
        : branch.openHour;

    const minDur = Math.max(1, branch.minBookingHours);

    const startSlots: Array<{
      hour: number;
      label: string;
      availableCount: number;
      isFullBook: boolean;
    }> = [];

    for (let h = earliestHour; h <= branch.closeHour - minDur; h++) {
      const freeCount = eligibleUnits.filter((u) =>
        isUnitFree(u.id, h, h + minDur)
      ).length;
      startSlots.push({
        hour: h,
        label: formatHour(h),
        availableCount: freeCount,
        isFullBook: freeCount === 0,
      });
    }

    const parsedStart =
      startHourParam !== null ? Number.parseInt(startHourParam, 10) : NaN;
    const parsedEnd =
      endHourParam !== null ? Number.parseInt(endHourParam, 10) : NaN;

    const endSlots: Array<{
      hour: number;
      label: string;
      durationHours: number;
      availableCount: number;
      isFullBook: boolean;
    }> = [];

    if (!Number.isNaN(parsedStart)) {
      for (let endH = parsedStart + minDur; endH <= branch.closeHour; endH++) {
        const freeCount = eligibleUnits.filter((u) =>
          isUnitFree(u.id, parsedStart, endH)
        ).length;
        endSlots.push({
          hour: endH,
          label: formatHour(endH),
          durationHours: endH - parsedStart,
          availableCount: freeCount,
          isFullBook: freeCount === 0,
        });
      }
    }

    const categoriesWithAvailability =
      !Number.isNaN(parsedStart) &&
      !Number.isNaN(parsedEnd) &&
      parsedEnd >= parsedStart + minDur
        ? activeCategories.map((cat) => {
            const catUnits = eligibleUnits.filter((u) => u.categoryId === cat.id);
            const freeUnits = catUnits.filter((u) =>
              isUnitFree(u.id, parsedStart, parsedEnd)
            );
            const modes = activeModes
              .filter((m) => m.categoryId === cat.id)
              .map((m) => ({
                id: m.id,
                slug: m.slug,
                name: m.name,
                description: m.description,
                pricePerHour: m.pricePerHour,
              }));

            return {
              id: cat.id,
              slug: cat.slug,
              name: cat.name,
              description: cat.description,
              consoleType: cat.consoleType,
              totalUnits: catUnits.length,
              availableCount: freeUnits.length,
              isFullBook: freeUnits.length === 0,
              modes,
            };
          })
        : [];

    return NextResponse.json({
      branch: {
        id: branch.id,
        name: branch.name,
        openHour: branch.openHour,
        closeHour: branch.closeHour,
        minBookingHours: branch.minBookingHours,
      },
      date,
      todayWib,
      serverTimeIso: now.toISOString(),
      startSlots,
      endSlots,
      categories: categoriesWithAvailability,
    });
  } catch (error) {
    console.error("GET /api/booking/availability error:", error);
    return NextResponse.json(
      { error: "Gagal memeriksa ketersediaan ruangan." },
      { status: 500 }
    );
  }
}
