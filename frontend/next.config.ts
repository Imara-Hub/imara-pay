import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Security headers for every page.
 * A full Content-Security-Policy is added in step 6, once Turnstile and the
 * Supabase upload host are known (they must be allow-listed).
 */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

// Where the API runs. The admin pages call it through this site (/api/admin/* → API /admin/*),
// so the login cookie belongs to the website and stays SameSite=Strict.
const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Shared Zod contracts are TypeScript source inside the backend workspace.
  transpilePackages: ['@imara/backend'],
  experimental: {
    // Only ship the Chakra components we actually use (lighter pages on slow phones).
    optimizePackageImports: ['@chakra-ui/react'],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      // the admin app's QR scanner needs the camera (on our own pages only)
      { source: '/admin/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' }] },
      {
        source: '/admin-sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          // always check for a new version of the service worker
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
        ],
      },
      { source: '/admin.webmanifest', headers: [{ key: 'Content-Type', value: 'application/manifest+json' }] },
    ];
  },
  async rewrites() {
    return [{ source: '/api/admin/:path*', destination: `${API_URL}/admin/:path*` }];
  },
};

export default withNextIntl(nextConfig);
