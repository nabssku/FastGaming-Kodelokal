import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { db, promotions } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";
import { getPromoScheduleStatus } from "@/lib/promo-engine";

export const dynamic = "force-dynamic";

const promoPayloadSchema = z.object({
  type: z.enum(["SPECIAL_OFFER", "PROMO_CODE"]),
  code: z.string().trim().max(40).optional().nullable(),
  title: z.string().trim().min(3, "Judul promo minimal 3 karakter").max(140),
  description: z.string().trim().max(500).default(""),
  discountType: z.enum(["FIXED", "PERCENTAGE"]),
  discountValue: z.number().int().min(1),
  maxDiscountAmount: z.number().int().min(1).optional().nullable(),
  applicableTo: z.enum(["BOOKING", "FOOD", "BOTH"]).default("BOOKING"),
  minPurchaseAmount: z.number().int().min(0).default(0),
  minDurationHours: z.number().int().min(0).max(24).default(0),
  applicableCategoryIds: z.array(z.string().uuid()).default([]),
  requirements: z.array(z.string().trim().min(1).max(200)).max(12).default([]),
  requiresProofUpload: z.boolean().default(false),
  startsAt: z.string().min(8),
  endsAt: z.string().min(8),
  usageLimit: z.number().int().min(1).optional().nullable(),
  perUserLimit: z.number().int().min(1).optional().nullable(),
  isActive: z.boolean().default(true),
});

export async function GET() {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const list = await db
      .select()
      .from(promotions)
      .orderBy(desc(promotions.createdAt));

    const now = new Date();
    return NextResponse.json(
      {
        promos: list.map((p) => ({
          ...p,
          scheduleStatus: getPromoScheduleStatus(p, now),
        })),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("GET /api/admin/promos error:", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar promo & special offer." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await request.json();
    const parsed = promoPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data promo tidak valid." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);

    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      return NextResponse.json(
        { error: "Format tanggal mulai/berakhir tidak valid." },
        { status: 400 }
      );
    }

    if (endsAt <= startsAt) {
      return NextResponse.json(
        { error: "Tanggal berakhir harus lebih besar dari tanggal mulai." },
        { status: 400 }
      );
    }

    if (input.discountType === "PERCENTAGE" && input.discountValue > 100) {
      return NextResponse.json(
        { error: "Persentase diskon maksimal 100%." },
        { status: 400 }
      );
    }

    const normalizedCode =
      input.type === "PROMO_CODE"
        ? (input.code || "").trim().toUpperCase().replace(/\s+/g, "")
        : null;

    if (input.type === "PROMO_CODE" && (!normalizedCode || normalizedCode.length < 3)) {
      return NextResponse.json(
        { error: "Kode promo wajib diisi minimal 3 karakter." },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(promotions)
      .values({
        type: input.type,
        code: normalizedCode,
        title: input.title,
        description: input.description,
        discountType: input.discountType,
        discountValue: input.discountValue,
        maxDiscountAmount:
          input.discountType === "PERCENTAGE"
            ? (input.maxDiscountAmount ?? null)
            : null,
        applicableTo: input.applicableTo,
        minPurchaseAmount: input.minPurchaseAmount,
        minDurationHours: input.minDurationHours,
        applicableCategoryIds: input.applicableCategoryIds,
        requirements: input.requirements,
        requiresProofUpload: input.requiresProofUpload,
        startsAt,
        endsAt,
        usageLimit: input.usageLimit ?? null,
        perUserLimit: input.perUserLimit ?? null,
        isActive: input.isActive,
      })
      .returning();

    revalidatePath("/");
    return NextResponse.json(
      {
        promo: {
          ...created,
          scheduleStatus: getPromoScheduleStatus(created),
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const err = error as { code?: string };
    if (err?.code === "23505") {
      return NextResponse.json(
        { error: "Kode promo tersebut sudah digunakan. Gunakan kode lain." },
        { status: 409 }
      );
    }
    console.error("POST /api/admin/promos error:", error);
    return NextResponse.json(
      { error: "Gagal membuat promo baru." },
      { status: 500 }
    );
  }
}
