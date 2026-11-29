import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";

let configured = false;

function ensureCloudinaryConfigured() {
  if (configured) return;

  const rawUrl = process.env.CLOUDINARY_URL?.trim();
  if (!rawUrl) {
    throw new Error("CLOUDINARY_URL environment variable is not set.");
  }

  // Parse cloudinary://API_KEY:API_SECRET@CLOUD_NAME reliably
  const parsed = new URL(rawUrl);
  const cloudName = parsed.hostname;
  const apiKey = decodeURIComponent(parsed.username);
  const apiSecret = decodeURIComponent(parsed.password);

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Format CLOUDINARY_URL tidak valid.");
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  configured = true;
}

const FOLDER_BY_PURPOSE: Record<string, string> = {
  PAYMENT_PROOF: "fast-gaming/payment-proofs",
  PROMO_PROOF: "fast-gaming/promo-proofs",
  QRIS_STATIC: "fast-gaming/qris",
  LOGO: "fast-gaming/logo",
  OG_IMAGE: "fast-gaming/seo",
  BANNER: "fast-gaming/banners",
  MENU: "fast-gaming/menu",
  VIDEO: "fast-gaming/videos",
  FILE: "fast-gaming/files",
  GENERAL: "fast-gaming/uploads",
};

export interface CloudinaryUploadResult {
  publicId: string;
  secureUrl: string;
  resourceType: "image" | "video" | "raw";
  bytes: number;
  format?: string;
}

export async function uploadBufferToCloudinary(opts: {
  buffer: Buffer;
  filename: string;
  purpose: string;
  resourceType: "image" | "video" | "raw" | "auto";
}): Promise<CloudinaryUploadResult> {
  ensureCloudinaryConfigured();

  const folder = FOLDER_BY_PURPOSE[opts.purpose] || FOLDER_BY_PURPOSE.GENERAL;
  const baseName = opts.filename
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 60);

  const extMatch = opts.filename.match(/\.([a-zA-Z0-9]{1,8})$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : "";

  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: opts.resourceType,
        use_filename: true,
        unique_filename: true,
        filename_override:
          opts.resourceType === "raw" && ext
            ? `${baseName || "file"}.${ext}`
            : baseName || "asset",
        overwrite: false,
      },
      (error, res) => {
        if (error || !res) {
          reject(error || new Error("Cloudinary tidak mengembalikan hasil upload."));
          return;
        }
        resolve(res);
      }
    );

    uploadStream.end(opts.buffer);
  });

  const normalizedType: "image" | "video" | "raw" =
    result.resource_type === "video"
      ? "video"
      : result.resource_type === "raw"
      ? "raw"
      : "image";

  return {
    publicId: result.public_id,
    secureUrl: result.secure_url,
    resourceType: normalizedType,
    bytes: result.bytes,
    format: result.format,
  };
}

export async function deleteFromCloudinary(
  publicId: string,
  resourceType: "image" | "video" | "raw" = "image"
): Promise<void> {
  ensureCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    invalidate: true,
  });
}
