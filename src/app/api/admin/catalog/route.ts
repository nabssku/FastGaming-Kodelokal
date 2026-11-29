import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, branches, roomCategories, roomModes, units } from "@/db";
import { requireAdmin } from "@/lib/auth-guards";

export const dynamic = "force-dynamic";

const catalogActionSchema = z.discriminatedUnion("entity", [
  z.object({
    entity: z.literal("category"),
    action: z.enum(["create", "update", "delete"]),
    id: z.string().uuid().optional(),
    branchId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(300).optional(),
    consoleType: z.string().trim().min(2).max(40).optional(),
    sortOrder: z.number().int().optional(),
    isActive: z.boolean().optional(),
  }),
  z.object({
    entity: z.literal("mode"),
    action: z.enum(["create", "update", "delete"]),
    id: z.string().uuid().optional(),
    categoryId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(300).optional(),
    pricePerHour: z.number().int().min(1000).max(5000000).optional(),
    sortOrder: z.number().int().optional(),
    isActive: z.boolean().optional(),
  }),
  z.object({
    entity: z.literal("unit"),
    action: z.enum(["create", "update", "delete"]),
    id: z.string().uuid().optional(),
    branchId: z.string().uuid().optional(),
    categoryId: z.string().uuid().optional(),
    code: z.string().trim().min(2).max(30).optional(),
    name: z.string().trim().min(2).max(100).optional(),
    isSmoking: z.boolean().optional(),
    status: z.enum(["ACTIVE", "MAINTENANCE"]).optional(),
  }),
]);

function toSlug(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") +
    "-" +
    Math.random().toString(36).slice(2, 6)
  );
}

export async function GET() {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const [allBranches, allCategories, allModes, allUnits] = await Promise.all([
      db.select().from(branches).orderBy(asc(branches.createdAt)),
      db.select().from(roomCategories).orderBy(asc(roomCategories.sortOrder)),
      db.select().from(roomModes).orderBy(asc(roomModes.sortOrder)),
      db.select().from(units).orderBy(asc(units.code)),
    ]);

    return NextResponse.json(
      {
        branches: allBranches,
        categories: allCategories.map((cat) => ({
          ...cat,
          modes: allModes.filter((m) => m.categoryId === cat.id),
          units: allUnits.filter((u) => u.categoryId === cat.id),
        })),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("GET /api/admin/catalog error:", error);
    return NextResponse.json(
      { error: "Gagal memuat katalog ruangan & harga." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.error) return guard.error;

    const body = await request.json();
    const parsed = catalogActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data katalog tidak valid." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const now = new Date();

    if (data.entity === "category") {
      if (data.action === "create") {
        if (!data.branchId || !data.name) {
          return NextResponse.json(
            { error: "branchId dan nama kategori wajib diisi." },
            { status: 400 }
          );
        }
        const [created] = await db
          .insert(roomCategories)
          .values({
            branchId: data.branchId,
            slug: toSlug(data.name),
            name: data.name,
            description: data.description || "",
            consoleType: data.consoleType || "CUSTOM",
            sortOrder: data.sortOrder ?? 10,
            isActive: data.isActive ?? true,
          })
          .returning();
        revalidatePath("/");
        return NextResponse.json({ category: created }, { status: 201 });
      }
      if (data.action === "update" && data.id) {
        const [updated] = await db
          .update(roomCategories)
          .set({
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.description !== undefined
              ? { description: data.description }
              : {}),
            ...(data.consoleType !== undefined
              ? { consoleType: data.consoleType }
              : {}),
            ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
            ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
            updatedAt: now,
          })
          .where(eq(roomCategories.id, data.id))
          .returning();
        revalidatePath("/");
        return NextResponse.json({ category: updated });
      }
      if (data.action === "delete" && data.id) {
        await db
          .update(roomCategories)
          .set({ isActive: false, updatedAt: now })
          .where(eq(roomCategories.id, data.id));
        revalidatePath("/");
        return NextResponse.json({ deleted: true });
      }
    }

    if (data.entity === "mode") {
      if (data.action === "create") {
        if (!data.categoryId || !data.name || !data.pricePerHour) {
          return NextResponse.json(
            { error: "Kategori, nama mode, dan harga per jam wajib diisi." },
            { status: 400 }
          );
        }
        const [created] = await db
          .insert(roomModes)
          .values({
            categoryId: data.categoryId,
            slug: toSlug(data.name),
            name: data.name,
            description: data.description || "",
            pricePerHour: data.pricePerHour,
            sortOrder: data.sortOrder ?? 10,
            isActive: data.isActive ?? true,
          })
          .returning();
        revalidatePath("/");
        return NextResponse.json({ mode: created }, { status: 201 });
      }
      if (data.action === "update" && data.id) {
        const [updated] = await db
          .update(roomModes)
          .set({
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.description !== undefined
              ? { description: data.description }
              : {}),
            ...(data.pricePerHour !== undefined
              ? { pricePerHour: data.pricePerHour }
              : {}),
            ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
            ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
            updatedAt: now,
          })
          .where(eq(roomModes.id, data.id))
          .returning();
        revalidatePath("/");
        return NextResponse.json({ mode: updated });
      }
      if (data.action === "delete" && data.id) {
        await db
          .update(roomModes)
          .set({ isActive: false, updatedAt: now })
          .where(eq(roomModes.id, data.id));
        revalidatePath("/");
        return NextResponse.json({ deleted: true });
      }
    }

    if (data.entity === "unit") {
      if (data.action === "create") {
        if (!data.branchId || !data.categoryId || !data.code || !data.name) {
          return NextResponse.json(
            { error: "Cabang, kategori, kode unit, dan nama unit wajib diisi." },
            { status: 400 }
          );
        }
        const [created] = await db
          .insert(units)
          .values({
            branchId: data.branchId,
            categoryId: data.categoryId,
            code: data.code.toUpperCase(),
            name: data.name,
            isSmoking: data.isSmoking ?? false,
            status: data.status ?? "ACTIVE",
          })
          .returning();
        revalidatePath("/");
        return NextResponse.json({ unit: created }, { status: 201 });
      }
      if (data.action === "update" && data.id) {
        const [updated] = await db
          .update(units)
          .set({
            ...(data.code !== undefined ? { code: data.code.toUpperCase() } : {}),
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.isSmoking !== undefined ? { isSmoking: data.isSmoking } : {}),
            ...(data.status !== undefined ? { status: data.status } : {}),
            updatedAt: now,
          })
          .where(eq(units.id, data.id))
          .returning();
        revalidatePath("/");
        return NextResponse.json({ unit: updated });
      }
      if (data.action === "delete" && data.id) {
        await db
          .update(units)
          .set({ status: "MAINTENANCE", updatedAt: now })
          .where(eq(units.id, data.id));
        revalidatePath("/");
        return NextResponse.json({ deleted: true });
      }
    }

    return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/admin/catalog error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan perubahan katalog." },
      { status: 500 }
    );
  }
}
