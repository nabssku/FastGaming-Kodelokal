import { NextResponse } from "next/server";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  branches,
  menuItems,
  foodOrders,
  foodOrderItems,
  bookings,
  promotions,
  units,
  users,
} from "@/db";
import { requireCustomer } from "@/lib/auth-guards";
import { evaluatePromotion } from "@/lib/promo-engine";
import { generateOrderCode, getTodayWibDateString } from "@/lib/format";

export const dynamic = "force-dynamic";

const createFoodOrderSchema = z.object({
  branchId: z.string().uuid(),
  bookingId: z.string().uuid().optional().nullable(),
  roomLabel: z
    .string()
    .trim()
    .min(2, "Isi nomor ruangan/meja tujuan pengantaran")
    .max(80),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(9).max(24),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        quantity: z.number().int().min(1).max(30),
      })
    )
    .min(1, "Keranjang pesanan masih kosong."),
  paymentMethod: z.enum(["QRIS_STATIC", "PAY_AT_COUNTER"]),
  paymentProofUrl: z.string().max(1000).optional().nullable(),
  promotionId: z.string().uuid().optional().nullable(),
  promoCode: z.string().trim().max(64).optional().nullable(),
  promoProofUrls: z.array(z.string().max(1000)).max(3).optional(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function GET() {
  try {
    const authResult = await requireCustomer();
    if (authResult.error) return authResult.error;
    const { user } = authResult;

    const orders = await db
      .select({
        order: foodOrders,
        branchName: branches.name,
        qrisImageUrl: branches.qrisImageUrl,
        qrisMerchantName: branches.qrisMerchantName,
      })
      .from(foodOrders)
      .innerJoin(branches, eq(foodOrders.branchId, branches.id))
      .where(eq(foodOrders.userId, user.id))
      .orderBy(desc(foodOrders.createdAt))
      .limit(40);

    const orderIds = orders.map((o) => o.order.id);
    const items =
      orderIds.length > 0
        ? await db
            .select()
            .from(foodOrderItems)
            .where(inArray(foodOrderItems.foodOrderId, orderIds))
        : [];

    const todayWib = getTodayWibDateString();
    const activeTodayBookings = await db
      .select({
        id: bookings.id,
        bookingCode: bookings.bookingCode,
        startHour: bookings.startHour,
        endHour: bookings.endHour,
        unitName: units.name,
        unitCode: units.code,
      })
      .from(bookings)
      .innerJoin(units, eq(bookings.unitId, units.id))
      .where(
        and(
          eq(bookings.userId, user.id),
          eq(bookings.bookingDate, todayWib),
          inArray(bookings.bookingStatus, ["PENDING", "CONFIRMED", "CHECKED_IN"])
        )
      );

    return NextResponse.json({
      orders: orders.map((row) => ({
        ...row.order,
        branchName: row.branchName,
        qrisImageUrl: row.qrisImageUrl,
        qrisMerchantName: row.qrisMerchantName,
        items: items.filter((it) => it.foodOrderId === row.order.id),
      })),
      activeTodayBookings,
    });
  } catch (error) {
    console.error("GET /api/food error:", error);
    return NextResponse.json(
      { error: "Gagal memuat riwayat pesanan makan." },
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
    const parsed = createFoodOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pesanan makan tidak valid." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const now = new Date();

    const txResult = await db.transaction(async (tx) => {
      const [branch] = await tx
        .select()
        .from(branches)
        .where(and(eq(branches.id, input.branchId), eq(branches.isActive, true)))
        .limit(1);

      if (!branch) {
        return { error: "Cabang tidak ditemukan.", status: 404 as const };
      }

      const requestedIds = input.items.map((i) => i.menuItemId);
      const dbMenus = await tx
        .select()
        .from(menuItems)
        .where(
          and(
            eq(menuItems.branchId, branch.id),
            inArray(menuItems.id, requestedIds),
            eq(menuItems.isAvailable, true)
          )
        );

      const menuMap = new Map(dbMenus.map((m) => [m.id, m]));
      const lineItems: Array<{
        menuItemId: string;
        itemName: string;
        unitPrice: number;
        quantity: number;
        subtotal: number;
      }> = [];

      let subtotalAmount = 0;
      for (const reqItem of input.items) {
        const menu = menuMap.get(reqItem.menuItemId);
        if (!menu) {
          return {
            error: "Salah satu menu sedang habis atau tidak tersedia.",
            status: 400 as const,
          };
        }
        const lineSub = menu.price * reqItem.quantity;
        subtotalAmount += lineSub;
        lineItems.push({
          menuItemId: menu.id,
          itemName: menu.name,
          unitPrice: menu.price,
          quantity: reqItem.quantity,
          subtotal: lineSub,
        });
      }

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
          context: "FOOD",
          subtotalAmount,
          userUsageCount,
          now,
        });

        if (!evaluation.eligible) {
          return {
            error: evaluation.reason || "Promo tidak memenuhi syarat.",
            status: 400 as const,
          };
        }

        const proofs = (input.promoProofUrls || []).filter(Boolean);
        if (promo.requiresProofUpload && proofs.length === 0) {
          return {
            error: "Promo ini membutuhkan upload bukti syarat terlebih dahulu.",
            status: 400 as const,
          };
        }

        discountAmount = evaluation.discountAmount;
        appliedPromoId = promo.id;
        promoCodeSnapshot = promo.code;
        promoTitleSnapshot = promo.title;
        promoProofUrls = proofs;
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
      const hasProof = Boolean(input.paymentProofUrl?.trim());
      const paymentStatus =
        input.paymentMethod === "QRIS_STATIC" && hasProof
          ? "WAITING_VERIFICATION"
          : "UNPAID";

      const [order] = await tx
        .insert(foodOrders)
        .values({
          orderCode: generateOrderCode("FNB"),
          userId: user.id,
          branchId: branch.id,
          bookingId: input.bookingId || null,
          roomLabel: input.roomLabel,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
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
          paymentProofUrl: hasProof ? input.paymentProofUrl!.trim() : null,
          orderStatus: "PENDING",
          notes: input.notes?.trim() || null,
        })
        .returning();

      await tx.insert(foodOrderItems).values(
        lineItems.map((it) => ({
          foodOrderId: order.id,
          menuItemId: it.menuItemId,
          itemName: it.itemName,
          unitPrice: it.unitPrice,
          quantity: it.quantity,
          subtotal: it.subtotal,
        }))
      );

      if (!user.phone && input.customerPhone) {
        await tx
          .update(users)
          .set({ phone: input.customerPhone, updatedAt: now })
          .where(eq(users.id, user.id));
      }

      return {
        order: { ...order, items: lineItems },
        status: 201 as const,
      };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({ order: txResult.order }, { status: 201 });
  } catch (error) {
    console.error("POST /api/food error:", error);
    return NextResponse.json(
      { error: "Gagal membuat pesanan makan." },
      { status: 500 }
    );
  }
}
