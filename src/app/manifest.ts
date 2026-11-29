import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fast Gaming Malang — Booking PS3, PS4, PS5 & VIP Room",
    short_name: "Fast Gaming",
    description:
      "Booking online PS 3, PS 4, PS 5, Nintendo Switch, VIP Room Netflix & pesan makan/minum di Fast Gaming Blimbing, Malang.",
    start_url: "/",
    display: "standalone",
    background_color: "#070B14",
    theme_color: "#070B14",
    lang: "id",
    icons: [
      {
        src: "/images/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/images/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
