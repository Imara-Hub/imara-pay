/**
 * Root layout of the admin (separate from the public site: no locale, no header/footer).
 * Pages are protected by the API itself: without a valid session it returns nothing.
 */
import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppInstall } from '@/components/admin/AppInstall';
import { Provider } from '@/components/ui/provider';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-jakarta', weight: ['400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: 'Imara Pay — Admin',
  robots: { index: false, follow: false },
  // installable app (Android / computers: "Install"; iPhone: Share → Add to Home Screen)
  manifest: '/admin.webmanifest',
  applicationName: 'Imara Pay Admin',
  appleWebApp: { capable: true, title: 'Imara Admin', statusBarStyle: 'default' },
  icons: { apple: '/admin-app/apple-touch-icon.png' },
};

export const viewport: Viewport = { themeColor: '#0C5856', width: 'device-width', initialScale: 1 };

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <body>
        <Provider>
          <AppInstall />
          {children}
        </Provider>
      </body>
    </html>
  );
}
