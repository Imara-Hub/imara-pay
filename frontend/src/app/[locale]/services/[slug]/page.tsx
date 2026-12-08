/**
 * /services/[slug] — one service: plans with BIF prices, what to send, how to pay,
 * then send the payment screenshot to our WhatsApp (OrderPanel, client component).
 */
import { Box, Container, Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Arc } from '@/components/public/Motifs';
import { OrderPanel } from '@/components/public/OrderPanel';
import { ServiceTile } from '@/components/public/ServiceTile';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { getService } from '@/lib/api';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const data = await getService(slug);
  if (!data) return {};
  const t = await getTranslations({ locale: locale as Locale, namespace: 'order' });
  return { title: t('metaTitle', { service: data.service.name }), description: data.service.description[locale as Locale] };
}

export default async function ServiceOrderPage({ params }: Props) {
  const { locale: l, slug } = await params;
  const locale = l as Locale;
  setRequestLocale(locale);
  const t = await getTranslations('order');
  const ts = await getTranslations('services');

  const data = await getService(slug);
  if (data === undefined) notFound();

  // Paid services get a summary column on large screens: widen the page there.
  const width = data && data.service.plans.length > 0 ? { base: '3xl', lg: '5xl' } : '3xl';

  return (
    <>
      <Box position="relative" overflow="hidden" bgGradient="to-br" gradientFrom="brand.600" gradientTo="brand.900" color="white" pt={{ base: 8, md: 12 }} pb={{ base: 20, md: 24 }}>
        <Arc position="absolute" top="-30px" left="-5%" w="110%" h="220px" color="whiteAlpha.100" />
        <Container maxW={width} position="relative">
          <Box asChild display="inline-flex" alignItems="center" gap={2} fontSize="sm" color="whiteAlpha.800" _hover={{ color: 'white' }} mb={6}>
            <Link href="/services">
              <ArrowLeft size={16} /> {t('back')}
            </Link>
          </Box>

          {data ? (
            <HStack gap={{ base: 4, md: 6 }} align="center">
              <ServiceTile brand={data.service.brand} size={76} borderWidth="3px" borderColor="whiteAlpha.300" />
              <Stack gap={2}>
                <Heading as="h1" fontSize={{ base: '3xl', md: '5xl' }} letterSpacing="-0.035em" fontWeight="extrabold" lineHeight="1.1">
                  {data.service.slug === 'other' ? ts('otherName') : data.service.name}
                </Heading>
                <Text color="whiteAlpha.800" fontSize={{ base: 'sm', md: 'md' }} maxW="2xl">
                  {data.service.description[locale]}
                </Text>
              </Stack>
            </HStack>
          ) : (
            <Heading as="h1" fontSize="3xl">
              {ts('unavailable')}
            </Heading>
          )}
        </Container>
      </Box>

      {data && (
        <Container maxW={width} mt={{ base: -12, md: -14 }} pb={{ base: 16, md: 24 }} position="relative">
          <OrderPanel service={data.service} payTo={data.payTo} />
        </Container>
      )}
    </>
  );
}
