import type { NextConfig } from 'next';

const PICTURES = ['node_modules/sharp/**', 'node_modules/@img/**', 'node_modules/@next/safe-image-optimization*/**'];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Only for the image: a folder with all it needs to run (Dockerfile).
  output: process.env.STANDALONE ? 'standalone' : undefined,
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
  // The app resizes no pictures. Without the parts of Next.js that do, the image has no compiled code, and is the
  // same for every processor. The pages and Next.js's own server have a list of files each.
  images: { unoptimized: true },
  outputFileTracingExcludes: { '/*': PICTURES, 'next-server': PICTURES },
  async headers() {
    return [
      {
        // No other site may show these pages in a frame.
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Robots-Tag', value: 'noindex' },
        ],
      },
      {
        // A guest's own page, whose address is all it takes to answer for them.
        source: '/r/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};

export default nextConfig;
