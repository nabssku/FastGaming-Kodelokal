import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/Providers";
import {
  getPrimaryBranchForSeo,
  getSiteUrl,
  normalizeSocialUrl,
  toAbsoluteAssetUrl,
} from "@/lib/seo";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const branch = await getPrimaryBranchForSeo();
  const ogImageUrl = toAbsoluteAssetUrl(branch.ogImageUrl, siteUrl);
  const logoUrl = toAbsoluteAssetUrl(branch.logoUrl, siteUrl);

  const titleDefault =
    "Fast Gaming Malang — Booking PS 3, PS 4, PS 5, Switch & VIP Room";
  const description = `Booking online konsol PS 3 (Rp 7.000/jam), PS 4 (Rp 12.000/jam), dan VIP Room A–D (PS 4, PS 5, Nintendo Switch, Netflix 4K TV) + pesan makan & minum langsung ke unit di ${branch.name} (${branch.address}).`;

  return {
    metadataBase: new URL(siteUrl),
    applicationName: "Fast Gaming Malang",
    title: {
      default: titleDefault,
      template: "%s | Fast Gaming Malang",
    },
    description,
    keywords: [
      "Fast Gaming Malang",
      "Fast Gaming Blimbing",
      "rental PS Malang",
      "rental PS3 Malang",
      "rental PS4 Malang",
      "rental PS5 Malang",
      "booking PS5 Malang",
      "VIP room PS5 Netflix Malang",
      "rental Nintendo Switch Malang",
      "tempat main PS Blimbing Malang",
    ],
    authors: [{ name: "Fast Gaming Malang" }],
    creator: "Fast Gaming Malang",
    publisher: "Fast Gaming Malang",
    category: "entertainment",
    alternates: {
      canonical: "/",
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "any" },
        { url: "/icon.png", type: "image/png", sizes: "512x512" },
      ],
      shortcut: ["/favicon.ico"],
      apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    },
    openGraph: {
      type: "website",
      locale: "id_ID",
      url: siteUrl,
      siteName: "Fast Gaming Malang",
      title: titleDefault,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: "Fast Gaming Malang — Booking PS 3, PS 4, PS 5 & VIP Room",
        },
        {
          url: logoUrl,
          width: 1024,
          height: 1024,
          alt: "Logo Resmi Fast Gaming Malang",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: titleDefault,
      description,
      images: [ogImageUrl],
    },
    formatDetection: {
      telephone: true,
      address: true,
      email: false,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070B14",
};

function formatSchemaHour(hour: number): string {
  const clamped = Math.max(0, Math.min(24, hour));
  return `${String(clamped).padStart(2, "0")}:00`;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const siteUrl = getSiteUrl();
  const branch = await getPrimaryBranchForSeo();
  const logoUrl = toAbsoluteAssetUrl(branch.logoUrl, siteUrl);
  const ogImageUrl = toAbsoluteAssetUrl(branch.ogImageUrl, siteUrl);
  const igUrl = normalizeSocialUrl("instagram", branch.instagramHandle);
  const tiktokUrl = normalizeSocialUrl("tiktok", branch.tiktokHandle);
  const sameAs = [igUrl, tiktokUrl].filter((u): u is string => Boolean(u));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "EntertainmentBusiness",
    name: "Fast Gaming Malang",
    alternateName: branch.name,
    description:
      "PlayStation Lounge & VIP Room di Blimbing, Malang. Menyediakan rental & booking online PS 3, PS 4, PS 5, Nintendo Switch, Netflix 4K TV, serta layanan pesan makan & minum ke unit.",
    url: siteUrl,
    logo: logoUrl,
    image: [ogImageUrl, logoUrl],
    telephone: branch.phone,
    priceRange: "Rp 7.000 - Rp 60.000",
    hasMap: branch.mapsUrl,
    address: {
      "@type": "PostalAddress",
      streetAddress: branch.address,
      addressLocality: "Malang",
      addressRegion: "Jawa Timur",
      addressCountry: "ID",
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
        opens: formatSchemaHour(branch.openHour),
        closes: formatSchemaHour(branch.closeHour),
      },
    ],
    sameAs,
  };

  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
