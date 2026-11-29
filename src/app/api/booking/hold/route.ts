import { NextResponse } from "next/server";
import { and, eq, gt, inArray, lte, ne } from "drizzle-orm";
import { z } from "zod";
import { db, branches, units, bookings, slotHolds } from "@/db";
import { getActiveSessionUser } from "@/lib/auth-guards";
import { getTodayWibDateString, rangesOverlap } from "@/lib/format";

const HOLD_TTL_MS = 5 * 60 * 1000; // 5 minutes

const holdSchema = z.object({
  branchId: z.string().uuid(),
  categoryId: z.string().uuid(),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  holdToken: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = holdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data penahanan slot tidak valid." },
        { status: 400 }
      );
    }

    const { branchId, categoryId, bookingDate, startHour, endHour, holdToken } =
      parsed.data;

    if (endHour <= startHour) {
      return NextResponse.json(
        { error: "Jam selesai harus lebih besar dari jam mulai." },
        { status: 400 }
      );
    }

    const now = new Date();
    if (bookingDate < getTodayWibDateString(now)) {
      return NextResponse.json(
        { error: "Tanggal booking sudah lewat." },
        { status: 400 }
      );
    }

    const user = await getActiveSessionUser();

    const result = await db.transaction(async (tx) => {
      const [branch] = await tx
        .select()
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.isActive, true)))
        .limit(1);

      if (!branch) {
        return { error: "Cabang tidak ditemukan.", status: 404 as const };
      }

      if (endHour - startHour < branch.minBookingHours) {
        return {
          error: `Minimal booking ${branch.minBookingHours} jam untuk cabang ini.`,
          status: 400 as const,
        };
      }

      // Remove expired holds & caller's previous hold
      await tx.delete(slotHolds).where(lte(slotHolds.expiresAt, now));
      await tx.delete(slotHolds).where(eq(slotHolds.holdToken, holdToken));

      const candidateUnits = await tx
        .select()
        .from(units)
        .where(
          and(
            eq(units.branchId, branchId),
            eq(units.categoryId, categoryId),
            eq(units.status, "ACTIVE")
          )
        );

      if (candidateUnits.length === 0) {
        return {
          error: "Tidak ada unit aktif untuk kategori ruangan ini.",
          status: 409 as const,
        };
      }

      const unitIds = candidateUnits.map((u) => u.id);

      const [blockingBookings, blockingHolds] = await Promise.all([
        tx
          .select({
            unitId: bookings.unitId,
            startHour: bookings.startHour,
            endHour: bookings.endHour,
          })
          .from(bookings)
          .where(
            and(
              inArray(bookings.unitId, unitIds),
              eq(bookings.bookingDate, bookingDate),
              inArray(bookings.bookingStatus, [
                "PENDING",
                "CONFIRMED",
                "CHECKED_IN",
              ])
            )
          ),
        tx
          .select({
            unitId: slotHolds.unitId,
            startHour: slotHolds.startHour,
            endHour: slotHolds.endHour,
          })
          .from(slotHolds)
          .where(
            and(
              inArray(slotHolds.unitId, unitIds),
              eq(slotHolds.bookingDate, bookingDate),
              gt(slotHolds.expiresAt, now),
              ne(slotHolds.holdToken, holdToken)
            )
          ),
      ]);

      const availableUnit = candidateUnits.find((unit) => {
        const hasBookingOverlap = blockingBookings.some(
          (b) =>
            b.unitId === unit.id &&
            rangesOverlap(startHour, endHour, b.startHour, b.endHour)
        );
        if (hasBookingOverlap) return false;

        const hasHoldOverlap = blockingHolds.some(
          (h) =>
            h.unitId === unit.id &&
            rangesOverlap(startHour, endHour, h.startHour, h.endHour)
        );
        return !hasHoldOverlap;
      });

      if (!availableUnit) {
        return {
          error:
            "Maaf, semua ruangan di kategori ini sedang dipesan atau ditahan pelanggan lain.",
          status: 409 as const,
        };
      }

      const expiresAt = new Date(now.getTime() + HOLD_TTL_MS);

      const [hold] = await tx
        .insert(slotHolds)
        .values({
          branchId,
          categoryId,
          unitId: availableUnit.id,
          userId: user?.id ?? null,
          holdToken,
          bookingDate,
          startHour,
          endHour,
          expiresAt,
        })
        .returning();

      return {
        hold,
        unit: availableUnit,
        status: 200 as const,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({
      holdId: result.hold.id,
      unitId: result.unit.id,
      unitCode: result.unit.code,
      unitName: result.unit.name,
      expiresAt: result.hold.expiresAt.toISOString(),
      ttlSeconds: Math.floor(HOLD_TTL_MS / 1000),
    });
  } catch (error) {
    console.error("POST /api/booking/hold error:", error);
    return NextResponse.json(
      { error: "Gagal menahan slot ruangan." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const holdToken = searchParams.get("holdToken");
    if (!holdToken) {
      return NextResponse.json({ released: false });
    }
    await db.delete(slotHolds).where(eq(slotHolds.holdToken, holdToken));
    return NextResponse.json({ released: true });
  } catch (error) {
    console.error("DELETE /api/booking/hold error:", error);
    return NextResponse.json(
      { error: "Gagal melepas penahanan ruangan." },
      { status: 500 }
    );
  }
}
