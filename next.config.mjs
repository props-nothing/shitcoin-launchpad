/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep the Meteora/Anchor SDKs out of the bundler; they only run in API routes.
  serverExternalPackages: ["@meteora-ag/dynamic-bonding-curve-sdk", "@meteora-ag/cp-amm-sdk", "@coral-xyz/anchor"],
  // Never ship wallet keys, env files or local data inside a serverless function.
  outputFileTracingExcludes: { "*": ["keeper/.keys/**", ".env*", "data/**"] },
};
export default nextConfig;
