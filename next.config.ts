import type { NextConfig } from "next";

// Fixture QA visual lokal (app/qa-fixture/*.qa.tsx) hanya dikenali sebagai
// halaman bila BC_QA_FIXTURE=1 di luar produksi; build produksi mengabaikannya.
const qaFixture = process.env.BC_QA_FIXTURE === "1" && process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  ...(qaFixture ? { devIndicators: false as const, allowedDevOrigins: ["127.0.0.1", "localhost"] } : {}),
  pageExtensions: qaFixture ? ["tsx", "ts", "jsx", "js", "qa.tsx"] : ["tsx", "ts", "jsx", "js"],
  // Production VPS containers use Next.js standalone output. Vercel ignores
  // this packaging detail, so the migration can be tested before cutover.
  output: "standalone",
  serverExternalPackages: ['pdf-parse-modern', 'mammoth', '@napi-rs/canvas'],
  outputFileTracingIncludes: {
    '/api/main-bersama/teacher/import-document': [
      './node_modules/@napi-rs/canvas/**/*',
      './node_modules/@napi-rs/canvas-linux-x64-gnu/**/*',
      './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
    ],
  },
  experimental: {
    // Next 16.2.6 leaves build caching disabled by default. Opt in only
    // for isolated staging/CI builds; preserve production configuration.
    turbopackFileSystemCacheForBuild:
      process.env.BC_BUILD_ENV === "staging" || process.env.BC_BUILD_ENV === "ci",
    serverActions: {
      allowedOrigins: ["localhost:3000", "bahasacerdas.com", "www.bahasacerdas.com", "vps.bahasacerdas.com"],
      // Server Actions carry small payloads only (forms/metadata). Large file
      // uploads go directly to Supabase Storage from the client, NOT through a
      // Server Action — so keep this tight to limit abuse.
      bodySizeLimit: "2mb",
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "www.gravatar.com" },
      { protocol: "https", hostname: "secure.gravatar.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "api.dicebear.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "img.youtube.com" },
    ],
  },
  typescript: {
    // Type errors must fail the build. Run `npm run typecheck` locally / in CI.
    ignoreBuildErrors: false,
  },
  // NOTE: redirects live in vercel.json, NOT here, when the host is Vercel.
  // When vercel.json declares a `redirects` key it REPLACES this file's
  // redirects wholesale on Vercel — rules added here would work under
  // `next dev` / the VPS Next server and then silently vanish on Vercel.
  // Production is the VPS (Next standalone behind Caddy), which reads this
  // file. Same trap applies to `headers`, `rewrites`, `cleanUrls` and
  // `trailingSlash`. vercel.json declares no `rewrites` key, so the rewrites
  // below are what the VPS serves. If a `rewrites` key is ever added to
  // vercel.json, move these rules across with it.
  //
  // Next's default (trailingSlash: false) inserts an internal 308 from
  // `/:path+/` to `/:path+` BEFORE rewrites. That would make
  // /company-profile/ a redirect instead of the HTML document. Turn the
  // automatic redirect off and restore it for every other path so only the
  // company profile answers 200 with and without the trailing slash.
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      // Same strip-slash redirect Next used to insert, except the company
      // profile document. `$` is the end of the full path, so the lookahead
      // is `company-profile/` (the trailing slash is still ahead of the
      // capture). Nested paths such as /company-profile/assets/ still redirect.
      {
        source: "/:path((?!company-profile/$).*)/",
        destination: "/:path",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      // beforeFiles: the static company profile has no Next route. Both
      // /company-profile and /company-profile/ must serve the HTML file
      // (asset URLs inside it are already absolute /company-profile/assets/...).
      beforeFiles: [
        { source: "/company-profile", destination: "/company-profile/index.html" },
        { source: "/company-profile/", destination: "/company-profile/index.html" },
      ],
      // afterFiles matches the previous array form. Digital Asset Links must
      // live at this exact path for Chrome to find it, but the payload is
      // env-driven — see app/api/assetlinks/route.ts.
      afterFiles: [
        { source: "/.well-known/assetlinks.json", destination: "/api/assetlinks" },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // HSTS: includeSubDomains enabled (per user request for SSL Labs)
          // NOTE: game.bahasacerdas.com TLS active since Jun 22, 2026 (Let's Encrypt via Certbot)
          // Do NOT add preload flag unless game subdomain is confirmed stable.
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          // camera=(self): dibutuhkan JUMPA (ruang video, docs/JUMPA_PHASE1.md). Hanya
          // origin sendiri; iframe pihak ketiga tetap tidak bisa memakai kamera/mic.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), display-capture=(self), geolocation=()" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          // CSP is set dynamically in middleware.ts with nonce support
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
        ],
      },
      {
        // Aset MediaPipe berversi di path → aman di-cache lama.
        source: "/jumpa/mediapipe/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/:path*",
        has: [{ type: "header", key: "x-vercel-id" }],
        headers: [
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
};

export default nextConfig;
