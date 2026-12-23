import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Na demonstração, o selo do Next cobre o menu do celular.
  ...(process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? { devIndicators: false as const } : {}),
};

export default nextConfig;
