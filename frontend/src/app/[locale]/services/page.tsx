/**
 * /services: every service we offer, each plan with its BIF price, searchable and filterable
 * by category (?q= and ?cat= also work as links, e.g. from the home page search).
 */
import { Box, Container, Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@imara/backend/contracts';
import { Clock } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Arc, Triangle } from '@/components/public/Motifs';
import { PricesUpdated } from '@/components/public/PricesUpdated';
import { ServiceCatalog } from '@/components/public/ServiceCatalog';
import type { Locale } from '@/i18n/routing';
import { getServices } from '@/lib/api';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ cat?: string | string[]; q?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: 'servicesPage' });
  return { title: t('metaTitle'), description: t('subtitle') };
}

export default async function ServicesPage({ params, searchParams }: Props) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations('servicesPage');
  const ts = await getTranslations('services');
  const to = await getTranslations('order');

  const { cat, q } = await searchParams;
  const active = SERVICE_CATEGORIES.includes(cat as ServiceCategory) ? (cat as ServiceCategory) : null;

  const data = await getServices();
  const all = data?.services ?? [];

  return (
    <>
      {/* Header band */}
      <Box position="relative" overflow="hidden" bgGradient="to-br" gradientFrom="brand.600" gradientTo="brand.900" color="white" pt={{ base: 12, md: 16 }} pb={{ base: 20, md: 24 }}>
        <Arc position="absolute" top="-30px" left="-5%" w="110%" h="220px" color="whiteAlpha.100" />
        <Container maxW="4xl" position="relative">
          <Stack gap={4} align="center" textAlign="center">
            <HStack gap={2} color="accent.300" fontSize="sm" fontWeight="bold" letterSpacing="0.12em" textTransform="uppercase">
              <Triangle size={11} />
              <Text>{t('eyebrow')}</Text>
            </HStack>
            <Heading as="h1" fontSize={{ base: '4xl', md: '5xl' }} letterSpacing="-0.035em" fontWeight="extrabold">
              {t('title')}
            </Heading>
            <Text color="whiteAlpha.800" fontSize={{ base: 'md', md: 'lg' }} maxW="2xl">
              {t('subtitle')}
            </Text>
            {data && (
              <HStack gap={2} fontSize="sm" color="whiteAlpha.800">
                <Clock size={15} />
                <PricesUpdated iso={data.pricesUpdatedAt} />
              </HStack>
            )}
          </Stack>
        </Container>
      </Box>

      <Container maxW="6xl" mt={{ base: -10, md: -12 }} pb={{ base: 16, md: 24 }} position="relative">
        {!data ? (
          <Box p={8} rounded="lg" bg="white" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)" textAlign="center" color="brand.800">
            {ts('unavailable')}
          </Box>
        ) : (
          <ServiceCatalog
            services={all}
            locale={locale}
            initialQuery={typeof q === 'string' ? q.slice(0, 80) : ''}
            initialCategory={active}
            labels={{
              searchPlaceholder: t('searchPlaceholder'),
              searchLabel: t('searchLabel'),
              clear: t('clear'),
              all: t('all'),
              filterLabel: t('filterLabel'),
              order: t('order'),
              quote: ts('quote'),
              otherName: ts('otherName'),
              results: t('results', { count: '{count}' }),
              noneTitle: t('noneTitle', { q: '{q}' }),
              noneText: t('noneText'),
              noneCta: t('noneCta'),
              categories: Object.fromEntries(SERVICE_CATEGORIES.map((c) => [c, t(`categories.${c}`)])) as Record<ServiceCategory, string>,
              period: { MONTH: to('period.MONTH'), YEAR: to('period.YEAR'), ONE_TIME: to('period.ONE_TIME') },
            }}
          />
        )}
      </Container>
    </>
  );
}

