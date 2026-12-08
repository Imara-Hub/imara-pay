/**
 * Home page. Sections are server components; the only client JS is the
 * language switch. Services + BIF prices are loaded once from the API.
 */
import { setRequestLocale } from 'next-intl/server';
import { CtaBanner } from '@/components/public/CtaBanner';
import { Faq } from '@/components/public/Faq';
import { Hero } from '@/components/public/Hero';
import { HowItWorks } from '@/components/public/HowItWorks';
import { ServicesGrid } from '@/components/public/ServicesGrid';
import { TrustSection } from '@/components/public/TrustSection';
import type { Locale } from '@/i18n/routing';
import { getServices } from '@/lib/api';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  // The [locale] layout already rejected unknown locales with notFound().
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const services = (await getServices())?.services ?? null;

  return (
    <>
      <Hero services={services} />
      <ServicesGrid services={services} />
      <HowItWorks />
      <Faq />
      <TrustSection />
      <CtaBanner />
    </>
  );
}
