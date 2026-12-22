import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['@libsql/client', '@aws-sdk/client-s3'],
  async rewrites() {
    return [{source:'/lojas',destination:'/lojas.html'}];
  },
  webpack(config) {
    config.module.rules.push({resourceQuery:/raw/,type:'asset/source'});
    return config;
  },
};

export default nextConfig;
