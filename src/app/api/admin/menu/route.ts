import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { asc } from "drizzle-orm";
import { z } from "zod";
import { db, menuItems } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";

const createMenuSchema = z.object({
  branchId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  category: z.enum(["MAKANAN", "MINUMAN", "SNACK", "PAKET"]),
  description: z.string().trim().max(300).default(""),
  price: z.number().int().min(1000).max(5000000),
  imageUrl: z.string().trim().min(1).max(1000).default("/images/food-indomie.jpg"),
  isAvailable: z.boolean().default(true),
  sortOrder: z.number().int().default(10),
});

export async function GET() {
  const guard = await requireAdmin();
  if (guard.error) return guard.error;

  const list = await db
    .select()
    .from(menuItems)
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt));

  return NextResponse.json(
    { menuItems: list },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await request.json();
    const parsed = createMenuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data menu tidak valid." },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(menuItems)
      .values(parsed.data)
      .returning();

    revalidatePath("/");
    return NextResponse.json({ menuItem: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/menu error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan menu F&B." },
      { status: 500 }
    );
  }
}
