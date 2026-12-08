/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep the Meteora/Anchor SDKs out of the bundler; they only run in API routes.
  serverExternalPackages: ["@meteora-ag/dynamic-bonding-curve-sdk", "@meteora-ag/cp-amm-sdk", "@coral-xyz/anchor"],
};
export default nextConfig;
