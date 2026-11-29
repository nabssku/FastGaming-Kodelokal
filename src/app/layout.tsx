import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/Providers";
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

export const metadata: Metadata = {
  title: "Fast Gaming Malang — Booking PS 3, PS 4, PS 5, Switch & VIP Room",
  description:
    "Booking online konsol PS 3, PS 4, VIP Room PS 4/PS 5 + Nintendo Switch + Netflix 4K TV serta pesan makan & minum di Fast Gaming Malang (Jl. Candi Kalasan IV No. 20, Blimbing).",
  keywords: [
    "Fast Gaming Malang",
    "rental PS Malang",
    "booking PS5 Malang",
    "VIP room PS4 PS5 Netflix Malang",
    "Blimbing Malang",
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070B14",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
