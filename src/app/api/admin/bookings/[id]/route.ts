import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, bookings, promotions } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

const adminPatchBookingSchema = z.object({
  bookingStatus: z
    .enum(["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED", "CANCELLED"])
    .optional(),
  paymentStatus: z
    .enum(["UNPAID", "WAITING_VERIFICATION", "PAID", "REJECTED", "REFUNDED"])
    .optional(),
  promoVerificationStatus: z
    .enum(["NONE", "AUTO_APPLIED", "PENDING_REVIEW", "APPROVED", "REJECTED"])
    .optional(),
  revertDiscount: z.boolean().optional(),
  adminNote: z.string().trim().max(500).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = adminPatchBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data update tidak valid." },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Booking tidak ditemukan." },
        { status: 404 }
      );
    }

    const input = parsed.data;
    const updates: Partial<typeof bookings.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.bookingStatus) updates.bookingStatus = input.bookingStatus;
    if (input.paymentStatus) updates.paymentStatus = input.paymentStatus;
    if (input.promoVerificationStatus) {
      updates.promoVerificationStatus = input.promoVerificationStatus;
    }
    if (input.adminNote !== undefined) {
      updates.adminNote = input.adminNote;
    }

    // If admin rejects an invalid promo proof and chooses to revert discount
    if (input.promoVerificationStatus === "REJECTED" && input.revertDiscount) {
      updates.discountAmount = 0;
      updates.totalAmount = existing.subtotalAmount;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(bookings)
        .set(updates)
        .where(eq(bookings.id, existing.id))
        .returning();

      // Release promo usage quota if booking transitions to CANCELLED
      if (
        existing.bookingStatus !== "CANCELLED" &&
        input.bookingStatus === "CANCELLED" &&
        existing.promotionId
      ) {
        await tx
          .update(promotions)
          .set({
            usageCount: sql`GREATEST(0, ${promotions.usageCount} - 1)`,
            updatedAt: new Date(),
          })
          .where(eq(promotions.id, existing.promotionId));
      }

      return row;
    });

    return NextResponse.json({ booking: updated });
  } catch (error) {
    console.error("PATCH /api/admin/bookings/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui booking." },
      { status: 500 }
    );
  }
}
