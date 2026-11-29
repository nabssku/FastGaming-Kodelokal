import { NextResponse } from "next/server";
import { and, desc, eq, gt, inArray, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  branches,
  roomCategories,
  roomModes,
  units,
  bookings,
  slotHolds,
  promotions,
  foodOrders,
  users,
} from "@/db";
import { requireCustomer } from "@/lib/auth-guards";
import { evaluatePromotion } from "@/lib/promo-engine";
import {
  canCustomerCancelBooking,
  generateOrderCode,
  getCurrentWibHour,
  getTodayWibDateString,
  rangesOverlap,
} from "@/lib/format";

export const dynamic = "force-dynamic";

const createBookingSchema = z.object({
  branchId: z.string().uuid(),
  categoryId: z.string().uuid(),
  modeId: z.string().uuid(),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startHour: z.number().int().min(0).max(23),
  endHour: z.number().int().min(1).max(24),
  holdToken: z.string().max(128).optional(),
  customerName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(120),
  customerPhone: z
    .string()
    .trim()
    .min(9, "Nomor WhatsApp tidak valid")
    .max(24),
  paymentMethod: z.enum(["QRIS_STATIC", "PAY_AT_COUNTER"]),
  paymentProofUrl: z.string().max(1000).optional().nullable(),
  promotionId: z.string().uuid().optional().nullable(),
  promoCode: z.string().trim().max(64).optional().nullable(),
  promoProofUrls: z.array(z.string().max(1000)).max(3).optional(),
  notes: z.string().trim().max(400).optional().nullable(),
});

export async function GET() {
  try {
    const authResult = await requireCustomer();
    if (authResult.error) return authResult.error;
    const { user } = authResult;

    const rows = await db
      .select({
        booking: bookings,
        branchName: branches.name,
        branchPhone: branches.phone,
        branchAddress: branches.address,
        qrisImageUrl: branches.qrisImageUrl,
        qrisMerchantName: branches.qrisMerchantName,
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
      .where(eq(bookings.userId, user.id))
      .orderBy(desc(bookings.createdAt))
      .limit(50);

    const now = new Date();
    const list = rows.map((r) => ({
      ...r.booking,
      branchName: r.branchName,
      branchPhone: r.branchPhone,
      branchAddress: r.branchAddress,
      qrisImageUrl: r.qrisImageUrl,
      qrisMerchantName: r.qrisMerchantName,
      categoryName: r.categoryName,
      modeName: r.modeName,
      unitCode: r.unitCode,
      unitName: r.unitName,
      canCancel:
        (r.booking.bookingStatus === "PENDING" ||
          r.booking.bookingStatus === "CONFIRMED") &&
        canCustomerCancelBooking(
          r.booking.bookingDate,
          r.booking.startHour,
          now
        ),
    }));

    return NextResponse.json({ bookings: list });
  } catch (error) {
    console.error("GET /api/booking error:", error);
    return NextResponse.json(
      { error: "Gagal memuat riwayat booking." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const authResult = await requireCustomer();
    if (authResult.error) return authResult.error;
    const { user } = authResult;

    const body = await request.json();
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data booking tidak valid." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const now = new Date();
    const todayWib = getTodayWibDateString(now);

    if (input.bookingDate < todayWib) {
      return NextResponse.json(
        { error: "Tanggal booking tidak valid atau sudah lewat." },
        { status: 400 }
      );
    }

    if (input.bookingDate === todayWib && input.startHour <= getCurrentWibHour(now)) {
      return NextResponse.json(
        { error: "Jam mulai yang dipilih sudah terlewat. Silakan pilih jam berikutnya." },
        { status: 400 }
      );
    }

    const durationHours = input.endHour - input.startHour;
    if (durationHours <= 0) {
      return NextResponse.json(
        { error: "Jam selesai harus setelah jam mulai." },
        { status: 400 }
      );
    }

    const txResult = await db.transaction(async (tx) => {
      const [branch] = await tx
        .select()
        .from(branches)
        .where(and(eq(branches.id, input.branchId), eq(branches.isActive, true)))
        .limit(1);

      if (!branch) {
        return { error: "Cabang tidak ditemukan.", status: 404 as const };
      }

      if (
        input.startHour < branch.openHour ||
        input.endHour > branch.closeHour
      ) {
        return {
          error: `Jam booking harus dalam jam operasional (${branch.openHour}:00 - ${branch.closeHour}:00).`,
          status: 400 as const,
        };
      }

      if (durationHours < branch.minBookingHours) {
        return {
          error: `Minimal durasi booking adalah ${branch.minBookingHours} jam.`,
          status: 400 as const,
        };
      }

      const [category] = await tx
        .select()
        .from(roomCategories)
        .where(
          and(
            eq(roomCategories.id, input.categoryId),
            eq(roomCategories.branchId, branch.id),
            eq(roomCategories.isActive, true)
          )
        )
        .limit(1);

      if (!category) {
        return { error: "Kategori ruangan tidak ditemukan.", status: 404 as const };
      }

      const [mode] = await tx
        .select()
        .from(roomModes)
        .where(
          and(
            eq(roomModes.id, input.modeId),
            eq(roomModes.categoryId, category.id),
            eq(roomModes.isActive, true)
          )
        )
        .limit(1);

      if (!mode) {
        return { error: "Mode/varian permainan tidak ditemukan.", status: 404 as const };
      }

      // Clean expired holds
      await tx.delete(slotHolds).where(lte(slotHolds.expiresAt, now));

      const activeCategoryUnits = await tx
        .select()
        .from(units)
        .where(
          and(
            eq(units.branchId, branch.id),
            eq(units.categoryId, category.id),
            eq(units.status, "ACTIVE")
          )
        );

      if (activeCategoryUnits.length === 0) {
        return { error: "Tidak ada unit aktif untuk kategori ini.", status: 409 as const };
      }

      const unitIds = activeCategoryUnits.map((u) => u.id);

      const [blockingBookings, blockingHolds, callerHold] = await Promise.all([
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
              eq(bookings.bookingDate, input.bookingDate),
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
              eq(slotHolds.bookingDate, input.bookingDate),
              gt(slotHolds.expiresAt, now),
              input.holdToken ? ne(slotHolds.holdToken, input.holdToken) : undefined
            )
          ),
        input.holdToken
          ? tx
              .select()
              .from(slotHolds)
              .where(
                and(
                  eq(slotHolds.holdToken, input.holdToken),
                  eq(slotHolds.branchId, branch.id),
                  eq(slotHolds.categoryId, category.id),
                  eq(slotHolds.bookingDate, input.bookingDate),
                  eq(slotHolds.startHour, input.startHour),
                  eq(slotHolds.endHour, input.endHour),
                  gt(slotHolds.expiresAt, now)
                )
              )
              .limit(1)
          : Promise.resolve([]),
      ]);

      const isUnitFree = (unitId: string) => {
        const hasBooking = blockingBookings.some(
          (b) =>
            b.unitId === unitId &&
            rangesOverlap(input.startHour, input.endHour, b.startHour, b.endHour)
        );
        if (hasBooking) return false;
        const hasHold = blockingHolds.some(
          (h) =>
            h.unitId === unitId &&
            rangesOverlap(input.startHour, input.endHour, h.startHour, h.endHour)
        );
        return !hasHold;
      };

      let assignedUnit =
        callerHold.length > 0
          ? activeCategoryUnits.find(
              (u) => u.id === callerHold[0].unitId && isUnitFree(u.id)
            )
          : undefined;

      if (!assignedUnit) {
        assignedUnit = activeCategoryUnits.find((u) => isUnitFree(u.id));
      }

      if (!assignedUnit) {
        return {
          error:
            "Maaf, ruangan untuk jadwal ini baru saja habis dipesan. Silakan pilih jam atau kategori lain.",
          status: 409 as const,
        };
      }

      // Compute price & validate promotion authoritatively
      const subtotalAmount = mode.pricePerHour * durationHours;
      let discountAmount = 0;
      let appliedPromoId: string | null = null;
      let promoCodeSnapshot: string | null = null;
      let promoTitleSnapshot: string | null = null;
      let promoProofUrls: string[] = [];
      let promoVerificationStatus:
        | "NONE"
        | "AUTO_APPLIED"
        | "PENDING_REVIEW" = "NONE";

      if (input.promotionId || input.promoCode) {
        const [promo] = input.promotionId
          ? await tx
              .select()
              .from(promotions)
              .where(eq(promotions.id, input.promotionId))
              .limit(1)
          : await tx
              .select()
              .from(promotions)
              .where(eq(promotions.code, input.promoCode!.toUpperCase()))
              .limit(1);

        if (!promo) {
          return { error: "Promo atau kode promo tidak ditemukan.", status: 400 as const };
        }

        const [bCount, fCount] = await Promise.all([
          tx
            .select({ count: sql<number>`count(*)::int` })
            .from(bookings)
            .where(
              and(
                eq(bookings.userId, user.id),
                eq(bookings.promotionId, promo.id),
                ne(bookings.bookingStatus, "CANCELLED")
              )
            ),
          tx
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

        const userUsageCount = (bCount[0]?.count ?? 0) + (fCount[0]?.count ?? 0);
        const evaluation = evaluatePromotion({
          promo,
          context: "BOOKING",
          subtotalAmount,
          durationHours,
          categoryId: category.id,
          userUsageCount,
          now,
        });

        if (!evaluation.eligible) {
          return {
            error: evaluation.reason || "Promo tidak memenuhi syarat.",
            status: 400 as const,
          };
        }

        const submittedProofs = (input.promoProofUrls || []).filter(Boolean);
        if (promo.requiresProofUpload && submittedProofs.length === 0) {
          return {
            error:
              "Special Offer ini mewajibkan upload minimal 1 screenshot bukti syarat (follow IG/TikTok/post story).",
            status: 400 as const,
          };
        }

        discountAmount = evaluation.discountAmount;
        appliedPromoId = promo.id;
        promoCodeSnapshot = promo.code;
        promoTitleSnapshot = promo.title;
        promoProofUrls = submittedProofs;
        promoVerificationStatus = promo.requiresProofUpload
          ? "PENDING_REVIEW"
          : "AUTO_APPLIED";

        await tx
          .update(promotions)
          .set({
            usageCount: sql`${promotions.usageCount} + 1`,
            updatedAt: now,
          })
          .where(eq(promotions.id, promo.id));
      }

      const totalAmount = Math.max(0, subtotalAmount - discountAmount);
      const hasPaymentProof = Boolean(input.paymentProofUrl?.trim());
      const paymentStatus =
        input.paymentMethod === "QRIS_STATIC" && hasPaymentProof
          ? "WAITING_VERIFICATION"
          : "UNPAID";

      const [created] = await tx
        .insert(bookings)
        .values({
          bookingCode: generateOrderCode("FG", input.bookingDate),
          userId: user.id,
          branchId: branch.id,
          categoryId: category.id,
          modeId: mode.id,
          unitId: assignedUnit.id,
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
          promotionId: appliedPromoId,
          promoCodeSnapshot,
          promoTitleSnapshot,
          promoProofUrls,
          promoVerificationStatus,
          paymentMethod: input.paymentMethod,
          paymentStatus,
          paymentProofUrl: hasPaymentProof ? input.paymentProofUrl!.trim() : null,
          bookingStatus: "PENDING",
          isWalkIn: false,
          notes: input.notes?.trim() || null,
        })
        .returning();

      // Release hold token
      if (input.holdToken) {
        await tx
          .delete(slotHolds)
          .where(eq(slotHolds.holdToken, input.holdToken));
      }

      // Sync customer phone & name if missing
      if (!user.phone && input.customerPhone) {
        await tx
          .update(users)
          .set({ phone: input.customerPhone, updatedAt: now })
          .where(eq(users.id, user.id));
      }

      return {
        booking: {
          ...created,
          branchName: branch.name,
          branchPhone: branch.phone,
          qrisImageUrl: branch.qrisImageUrl,
          qrisMerchantName: branch.qrisMerchantName,
          categoryName: category.name,
          modeName: mode.name,
          unitCode: assignedUnit.code,
          unitName: assignedUnit.name,
        },
        status: 201 as const,
      };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({ booking: txResult.booking }, { status: 201 });
  } catch (error) {
    console.error("POST /api/booking error:", error);
    return NextResponse.json(
      { error: "Gagal membuat booking. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
