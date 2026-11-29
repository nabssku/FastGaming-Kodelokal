import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  bookings,
  branches,
  roomCategories,
  roomModes,
  units,
} from "@/db";
import { requireAdmin } from "@/lib/auth-guards";
import { generateOrderCode, rangesOverlap } from "@/lib/format";

export const dynamic = "force-dynamic";

const walkInSchema = z.object({
  branchId: z.string().uuid(),
  categoryId: z.string().uuid(),
  modeId: z.string().uuid(),
  unitId: z.string().uuid().optional(),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(4).max(24),
  paymentMethod: z.enum(["QRIS_STATIC", "PAY_AT_COUNTER"]).default("PAY_AT_COUNTER"),
  paymentStatus: z.enum(["UNPAID", "PAID"]).default("PAID"),
  discountAmount: z.number().int().min(0).default(0),
  notes: z.string().trim().max(400).optional().nullable(),
});

export async function GET(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || "";
    const status = searchParams.get("status") || "";
    const search = (searchParams.get("q") || "").trim().toLowerCase();

    const conditions = [];
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      conditions.push(eq(bookings.bookingDate, date));
    }
    if (
      status &&
      ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED", "CANCELLED"].includes(
        status
      )
    ) {
      conditions.push(
        eq(
          bookings.bookingStatus,
          status as "PENDING" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "CANCELLED"
        )
      );
    }

    const rows = await db
      .select({
        booking: bookings,
        branchName: branches.name,
        categoryName: roomCategories.name,
        modeName: roomModes.name,
        unitCode: units.code,
        unitName: units.name,
      })
      .from(bookings)
      .innerJoin(branches, eq(bookings.branchId, branches.id))
      .innerJoin(roomCategories, eq(bookings.categoryId, roomCategories.id))
      .innerJoin(roomModes, eq(bookings.modeId, roomModes.id))
      .innerJoin(units, eq(bookings.unitId, units.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(bookings.createdAt))
      .limit(150);

    const mapped = rows
      .map((r) => ({
        ...r.booking,
        branchName: r.branchName,
        categoryName: r.categoryName,
        modeName: r.modeName,
        unitCode: r.unitCode,
        unitName: r.unitName,
      }))
      .filter((b) => {
        if (!search) return true;
        return (
          b.bookingCode.toLowerCase().includes(search) ||
          b.customerName.toLowerCase().includes(search) ||
          b.customerPhone.toLowerCase().includes(search) ||
          b.unitName.toLowerCase().includes(search)
        );
      });

    return NextResponse.json({ bookings: mapped });
  } catch (error) {
    console.error("GET /api/admin/bookings error:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar booking." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await request.json();
    const parsed = walkInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data walk-in tidak valid." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.endHour <= input.startHour) {
      return NextResponse.json(
        { error: "Jam selesai harus lebih besar dari jam mulai." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      const [mode] = await tx
        .select()
        .from(roomModes)
        .where(
          and(
            eq(roomModes.id, input.modeId),
            eq(roomModes.categoryId, input.categoryId)
          )
        )
        .limit(1);

      if (!mode) {
        return { error: "Mode/varian tidak valid untuk kategori tersebut.", status: 400 as const };
      }

      const candidateUnits = await tx
        .select()
        .from(units)
        .where(
          and(
            eq(units.branchId, input.branchId),
            eq(units.categoryId, input.categoryId),
            eq(units.status, "ACTIVE")
          )
        );

      const unitIds = candidateUnits.map((u) => u.id);
      if (unitIds.length === 0) {
        return { error: "Tidak ada unit aktif pada kategori ini.", status: 409 as const };
      }

      const existing = await tx
        .select({
          unitId: bookings.unitId,
          startHour: bookings.startHour,
          endHour: bookings.endHour,
        })
        .from(bookings)
        .where(
          and(
            inArray(bookings.unitId, unitIds),
            eq(bookings.bookingDate, input.bookingDate),
            inArray(bookings.bookingStatus, [
              "PENDING",
              "CONFIRMED",
              "CHECKED_IN",
            ])
          )
        );

      const isFree = (uid: string) =>
        !existing.some(
          (b) =>
            b.unitId === uid &&
            rangesOverlap(input.startHour, input.endHour, b.startHour, b.endHour)
        );

      const selectedUnit = input.unitId
        ? candidateUnits.find((u) => u.id === input.unitId && isFree(u.id))
        : candidateUnits.find((u) => isFree(u.id));

      if (!selectedUnit) {
        return {
          error: "Unit yang dipilih sedang dipakai pada jam tersebut.",
          status: 409 as const,
        };
      }

      const durationHours = input.endHour - input.startHour;
      const subtotalAmount = mode.pricePerHour * durationHours;
      const discountAmount = Math.min(subtotalAmount, input.discountAmount);
      const totalAmount = Math.max(0, subtotalAmount - discountAmount);

      const [created] = await tx
        .insert(bookings)
        .values({
          bookingCode: generateOrderCode("FG", input.bookingDate),
          userId: null,
          branchId: input.branchId,
          categoryId: input.categoryId,
          modeId: mode.id,
          unitId: selectedUnit.id,
          bookingDate: input.bookingDate,
          startHour: input.startHour,
          endHour: input.endHour,
          durationHours,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          pricePerHour: mode.pricePerHour,
          subtotalAmount,
          discountAmount,
          totalAmount,
          paymentMethod: input.paymentMethod,
          paymentStatus: input.paymentStatus,
          bookingStatus: input.paymentStatus === "PAID" ? "CONFIRMED" : "PENDING",
          isWalkIn: true,
          notes: input.notes || "Booking Walk-In (Kasir)",
        })
        .returning();

      return { booking: created, status: 201 as const };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json({ booking: result.booking }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/bookings error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan booking walk-in." },
      { status: 500 }
    );
  }
}
