import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prompti se berejo z diska v strežniških funkcijah.
  outputFileTracingIncludes: { "/**": ["./prompts/**"] },
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
