import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, bookings, promotions } from "@/db";
import { requireCustomer } from "@/lib/auth-guards";
import { canCustomerCancelBooking } from "@/lib/format";

const patchBookingSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("upload_payment_proof"),
    paymentProofUrl: z.string().min(5).max(1000),
  }),
  z.object({
    action: z.literal("cancel"),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireCustomer();
    if (authResult.error) return authResult.error;
    const { user } = authResult;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Permintaan tidak valid." },
        { status: 400 }
      );
    }

    const [booking] = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.userId, user.id)))
      .limit(1);

    if (!booking) {
      return NextResponse.json(
        { error: "Data booking tidak ditemukan." },
        { status: 404 }
      );
    }

    if (parsed.data.action === "upload_payment_proof") {
      if (booking.bookingStatus === "CANCELLED") {
        return NextResponse.json(
          { error: "Booking yang sudah dibatalkan tidak dapat diunggah bukti bayarnya." },
          { status: 400 }
        );
      }

      const [updated] = await db
        .update(bookings)
        .set({
          paymentMethod: "QRIS_STATIC",
          paymentProofUrl: parsed.data.paymentProofUrl,
          paymentStatus: "WAITING_VERIFICATION",
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id))
        .returning();

      return NextResponse.json({ booking: updated });
    }

    // Cancel action — enforce H-1 (>= 24h) policy
    if (
      booking.bookingStatus !== "PENDING" &&
      booking.bookingStatus !== "CONFIRMED"
    ) {
      return NextResponse.json(
        { error: "Status booking saat ini tidak dapat dibatalkan." },
        { status: 400 }
      );
    }

    if (!canCustomerCancelBooking(booking.bookingDate, booking.startHour)) {
      return NextResponse.json(
        {
          error:
            "Pembatalan hanya dapat dilakukan maksimal H-1 (24 jam sebelum waktu booking).",
        },
        { status: 400 }
      );
    }

    const updated = await db.transaction(async (tx) => {
      const [cancelled] = await tx
        .update(bookings)
        .set({
          bookingStatus: "CANCELLED",
          adminNote: "Dibatalkan oleh pelanggan (memenuhi batas H-1).",
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, booking.id))
        .returning();

      if (booking.promotionId) {
        await tx
          .update(promotions)
          .set({
            usageCount: sql`GREATEST(0, ${promotions.usageCount} - 1)`,
            updatedAt: new Date(),
          })
          .where(eq(promotions.id, booking.promotionId));
      }

      return cancelled;
    });

    return NextResponse.json({ booking: updated });
  } catch (error) {
    console.error("PATCH /api/booking/[id] error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui status booking." },
      { status: 500 }
    );
  }
}
