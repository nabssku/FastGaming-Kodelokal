import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["ws", "bcryptjs", "cloudinary"],
};

export default nextConfig;
