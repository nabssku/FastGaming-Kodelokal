import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, uploadedAssets } from "@/db";
import { getActiveSessionUser } from "@/lib/auth-guards";
import { deleteFromCloudinary } from "@/lib/cloudinary";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Invalid asset ID" }, { status: 400 });
    }

    const [asset] = await db
      .select()
      .from(uploadedAssets)
      .where(eq(uploadedAssets.id, id))
      .limit(1);

    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    // Cloudinary-backed assets redirect straight to Cloudinary CDN
    if (asset.secureUrl) {
      return NextResponse.redirect(asset.secureUrl, 302);
    }

    // Legacy fallback for any pre-migration inline records
    if (asset.dataBase64) {
      const buffer = Buffer.from(asset.dataBase64, "base64");
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": asset.mimeType,
          "Content-Length": String(buffer.length),
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    return NextResponse.json({ error: "Asset content unavailable" }, { status: 404 });
  } catch (error) {
    console.error("GET /api/assets/[id] error:", error);
    return NextResponse.json({ error: "Gagal memuat file" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getActiveSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Invalid asset ID" }, { status: 400 });
    }

    const [asset] = await db
      .select()
      .from(uploadedAssets)
      .where(eq(uploadedAssets.id, id))
      .limit(1);

    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    if (user.role !== "ADMIN" && asset.uploadedByUserId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (asset.cloudinaryPublicId) {
      const rType =
        asset.resourceType === "video"
          ? "video"
          : asset.resourceType === "raw"
          ? "raw"
          : "image";
      await deleteFromCloudinary(asset.cloudinaryPublicId, rType);
    }

    await db.delete(uploadedAssets).where(eq(uploadedAssets.id, asset.id));

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/assets/[id] error:", error);
    return NextResponse.json({ error: "Gagal menghapus aset" }, { status: 500 });
  }
}
