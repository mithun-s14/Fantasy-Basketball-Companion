import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Roster screenshot uploads; the default is 1mb and Vercel caps requests at 4.5mb
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
