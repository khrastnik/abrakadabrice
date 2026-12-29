import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Prompti se berejo z diska v strežniških funkcijah.
  outputFileTracingIncludes: { "/**": ["./prompts/**"] },
  // Metapodatki vedno v <head>: sicer jih Next lahko pošlje v <body>, tam pa Chrome manifesta
  // ne upošteva in namestitve aplikacije ne ponudi.
  htmlLimitedBots: /.*/,
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
