import { asc, eq } from "drizzle-orm";
import { db, branches } from "@/db";

export interface SeoBranchInfo {
  name: string;
  address: string;
  phone: string;
  mapsUrl: string;
  instagramHandle: string;
  tiktokHandle: string;
  openHour: number;
  closeHour: number;
  logoUrl: string;
  ogImageUrl: string;
}

const DEFAULT_SEO_BRANCH: SeoBranchInfo = {
  name: "Fast Gaming Blimbing, Malang",
  address: "Jl. Candi Kalasan IV No. 20, Blimbing, Malang",
  phone: "0822-2525-9678",
  mapsUrl: "https://maps.app.goo.gl/QDa79otRdL3ESopm9",
  instagramHandle: "@fast_gaming.mlg",
  tiktokHandle: "@fast_gaming.mlg",
  openHour: 10,
  closeHour: 23,
  logoUrl: "/images/fast-gaming-logo.jpg",
  ogImageUrl: "/images/og-fast-gaming.jpg",
};

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }

  const authUrl = process.env.AUTH_URL?.trim();
  if (authUrl) {
    return authUrl.replace(/\/+$/, "");
  }

  return "http://localhost:3000";
}

export function toAbsoluteAssetUrl(url: string, siteUrl: string): string {
  if (!url) return `${siteUrl}/images/og-fast-gaming.jpg`;
  if (/^https?:\/\//i.test(url)) return url;
  return `${siteUrl}${url.startsWith("/") ? url : `/${url}`}`;
}

export function normalizeSocialUrl(
  platform: "instagram" | "tiktok",
  handle: string
): string | null {
  const clean = handle.trim().replace(/^@+/, "");
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  if (platform === "instagram") return `https://www.instagram.com/${clean}`;
  return `https://www.tiktok.com/@${clean}`;
}

export async function getPrimaryBranchForSeo(): Promise<SeoBranchInfo> {
  try {
    const [branch] = await db
      .select()
      .from(branches)
      .where(eq(branches.isActive, true))
      .orderBy(asc(branches.createdAt))
      .limit(1);

    if (!branch) return DEFAULT_SEO_BRANCH;

    return {
      name: branch.name || DEFAULT_SEO_BRANCH.name,
      address: branch.address || DEFAULT_SEO_BRANCH.address,
      phone: branch.phone || DEFAULT_SEO_BRANCH.phone,
      mapsUrl: branch.mapsUrl || DEFAULT_SEO_BRANCH.mapsUrl,
      instagramHandle:
        branch.instagramHandle || DEFAULT_SEO_BRANCH.instagramHandle,
      tiktokHandle: branch.tiktokHandle || DEFAULT_SEO_BRANCH.tiktokHandle,
      openHour: branch.openHour ?? DEFAULT_SEO_BRANCH.openHour,
      closeHour: branch.closeHour ?? DEFAULT_SEO_BRANCH.closeHour,
      logoUrl: branch.logoUrl || DEFAULT_SEO_BRANCH.logoUrl,
      ogImageUrl: branch.ogImageUrl || DEFAULT_SEO_BRANCH.ogImageUrl,
    };
  } catch {
    return DEFAULT_SEO_BRANCH;
  }
}
