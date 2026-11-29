import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { asc } from "drizzle-orm";
import { z } from "zod";
import { db, promoBanners } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";

const createBannerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(240).default(""),
  badgeText: z.string().trim().max(40).default("PROMO"),
  imageUrl: z.string().trim().min(1).max(1000),
  sortOrder: z.number().int().default(10),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const banners = await db
    .select()
    .from(promoBanners)
    .orderBy(asc(promoBanners.sortOrder), asc(promoBanners.createdAt));

  return NextResponse.json(
    { banners },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await request.json();
    const parsed = createBannerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data banner tidak valid." },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(promoBanners)
      .values(parsed.data)
      .returning();

    revalidatePath("/");
    return NextResponse.json({ banner: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/banners error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan banner." },
      { status: 500 }
    );
  }
}
