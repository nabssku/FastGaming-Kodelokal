import { NextResponse } from "next/server";
import { db, uploadedAssets } from "@/db";
import { getActiveSessionUser } from "@/lib/auth-guards";
import { uploadBufferToCloudinary } from "@/lib/cloudinary";

const ADMIN_PURPOSES = new Set(["QRIS_STATIC", "LOGO", "OG_IMAGE", "BANNER", "MENU"]);
const IMAGE_ONLY_PURPOSES = new Set(["QRIS_STATIC", "LOGO", "OG_IMAGE", "BANNER", "MENU"]);

const IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const VIDEO_MIMES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
]);
const FILE_MIMES = new Set([
  "application/pdf",
  "text/plain",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function classifyFile(
  buf: Buffer,
  declaredMime: string,
  filename: string
): {
  mime: string;
  resourceType: "image" | "video" | "raw";
  maxBytes: number;
} | null {
  // Check magic bytes for common image types first
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", resourceType: "image", maxBytes: MAX_IMAGE_BYTES };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { mime: "image/png", resourceType: "image", maxBytes: MAX_IMAGE_BYTES };
  }
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { mime: "image/webp", resourceType: "image", maxBytes: MAX_IMAGE_BYTES };
  }
  if (buf.length >= 6 && buf.toString("ascii", 0, 3) === "GIF") {
    return { mime: "image/gif", resourceType: "image", maxBytes: MAX_IMAGE_BYTES };
  }

  // PDF magic bytes (%PDF-)
  if (buf.length >= 5 && buf.toString("ascii", 0, 5) === "%PDF-") {
    return { mime: "application/pdf", resourceType: "raw", maxBytes: MAX_FILE_BYTES };
  }

  // MP4 / MOV ISO Base Media File Format (ftyp box at offset 4)
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp") {
    const mime =
      declaredMime === "video/quicktime" || filename.toLowerCase().endsWith(".mov")
        ? "video/quicktime"
        : "video/mp4";
    return { mime, resourceType: "video", maxBytes: MAX_VIDEO_BYTES };
  }

  // WebM / EBML magic bytes (1A 45 DF A3)
  if (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return { mime: "video/webm", resourceType: "video", maxBytes: MAX_VIDEO_BYTES };
  }

  // Fallback to allowed declared MIME for videos & office/text documents
  if (VIDEO_MIMES.has(declaredMime)) {
    return { mime: declaredMime, resourceType: "video", maxBytes: MAX_VIDEO_BYTES };
  }
  if (FILE_MIMES.has(declaredMime)) {
    return { mime: declaredMime, resourceType: "raw", maxBytes: MAX_FILE_BYTES };
  }
  if (IMAGE_MIMES.has(declaredMime)) {
    return { mime: declaredMime, resourceType: "image", maxBytes: MAX_IMAGE_BYTES };
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const user = await getActiveSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Silakan login terlebih dahulu untuk mengunggah file." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const purpose = String(formData.get("purpose") || "PAYMENT_PROOF").toUpperCase();

    if (ADMIN_PURPOSES.has(purpose) && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Hanya admin yang diizinkan mengunggah aset ini." },
        { status: 403 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File tidak ditemukan." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "File tidak boleh kosong." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const classified = classifyFile(buffer, file.type || "", file.name || "");

    if (!classified) {
      return NextResponse.json(
        {
          error:
            "Format tidak didukung. Gunakan JPG, PNG, WebP, GIF, MP4, WebM, MOV, PDF, atau dokumen Office/TXT.",
        },
        { status: 400 }
      );
    }

    if (IMAGE_ONLY_PURPOSES.has(purpose) && classified.resourceType !== "image") {
      return NextResponse.json(
        { error: "Untuk QRIS, Banner, atau Menu harap unggah file gambar (JPG/PNG/WebP)." },
        { status: 400 }
      );
    }

    if (buffer.length > classified.maxBytes) {
      const limitMb = Math.round(classified.maxBytes / (1024 * 1024));
      return NextResponse.json(
        { error: `Ukuran file terlalu besar. Maksimal ${limitMb} MB untuk tipe ini.` },
        { status: 400 }
      );
    }

    const safeName = (file.name || "upload")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120);

    const cloud = await uploadBufferToCloudinary({
      buffer,
      filename: safeName,
      purpose,
      resourceType: classified.resourceType,
    });

    const [asset] = await db
      .insert(uploadedAssets)
      .values({
        filename: safeName,
        mimeType: classified.mime,
        sizeBytes: cloud.bytes || buffer.length,
        cloudinaryPublicId: cloud.publicId,
        secureUrl: cloud.secureUrl,
        resourceType: cloud.resourceType,
        dataBase64: null,
        purpose,
        uploadedByUserId: user.id,
      })
      .returning({
        id: uploadedAssets.id,
        filename: uploadedAssets.filename,
        mimeType: uploadedAssets.mimeType,
        sizeBytes: uploadedAssets.sizeBytes,
        cloudinaryPublicId: uploadedAssets.cloudinaryPublicId,
        secureUrl: uploadedAssets.secureUrl,
        resourceType: uploadedAssets.resourceType,
      });

    return NextResponse.json({
      id: asset.id,
      url: asset.secureUrl,
      publicId: asset.cloudinaryPublicId,
      resourceType: asset.resourceType,
      filename: asset.filename,
      mimeType: asset.mimeType,
      sizeBytes: asset.sizeBytes,
    });
  } catch (error) {
    console.error("POST /api/assets Cloudinary error:", error);
    return NextResponse.json(
      { error: "Gagal mengunggah file ke Cloudinary." },
      { status: 500 }
    );
  }
}
