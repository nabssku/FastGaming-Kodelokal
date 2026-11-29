import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Portal Pengelola",
  description: "Dashboard operasional & manajemen Fast Gaming Malang.",
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
