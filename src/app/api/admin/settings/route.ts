import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, branches } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";

const updateBranchSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().min(4).max(300).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  mapsUrl: z.string().trim().max(500).optional().nullable(),
  instagramHandle: z.string().trim().max(60).optional(),
  tiktokHandle: z.string().trim().max(60).optional(),
  openHour: z.number().int().min(0).max(22).optional(),
  closeHour: z.number().int().min(1).max(24).optional(),
  minBookingHours: z.number().int().min(1).max(8).optional(),
  bookingRules: z.string().trim().min(10).max(4000).optional(),
  logoUrl: z.string().trim().min(1).max(1000).optional(),
  ogImageUrl: z.string().trim().min(1).max(1000).optional(),
  qrisImageUrl: z.string().trim().min(1).max(1000).optional(),
  qrisMerchantName: z.string().trim().min(2).max(120).optional(),
});

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const list = await db
    .select()
    .from(branches)
    .orderBy(asc(branches.createdAt));

  return NextResponse.json(
    { branches: list },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await request.json();
    const parsed = updateBranchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pengaturan tidak valid." },
        { status: 400 }
      );
    }

    const { id, ...rest } = parsed.data;
    if (
      rest.openHour !== undefined &&
      rest.closeHour !== undefined &&
      rest.closeHour <= rest.openHour
    ) {
      return NextResponse.json(
        { error: "Jam tutup harus lebih besar dari jam buka." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(branches)
      .set({ ...rest, updatedAt: new Date() })
      .where(eq(branches.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Cabang tidak ditemukan." }, { status: 404 });
    }

    // Revalidate all public and admin routes so QRIS & Logo changes reflect immediately
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/login");

    return NextResponse.json(
      { branch: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("PATCH /api/admin/settings error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan cabang." },
      { status: 500 }
    );
  }
}
