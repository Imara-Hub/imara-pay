/**
 * /services — every service we offer with its BIF price, filterable by category.
 * Category filter = plain links (?cat=AI), so the page needs no client JavaScript.
 */
import { Box, Container, Heading, HStack, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@imara/backend/contracts';
import { formatBif } from '@imara/backend/contracts/helpers';
import { ArrowRight, Clock } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Arc, Triangle } from '@/components/public/Motifs';
import { PricesUpdated } from '@/components/public/PricesUpdated';
import { ServiceTile } from '@/components/public/ServiceTile';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { fromPrice, getServices } from '@/lib/api';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ cat?: string }> };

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

  const { cat } = await searchParams;
  const active = SERVICE_CATEGORIES.includes(cat as ServiceCategory) ? (cat as ServiceCategory) : null;

  const data = await getServices();
  const all = data?.services ?? [];
  // only show category pills that have services
  // "Other" has no filter button: the quote card is still shown under "All".
  const categories = SERVICE_CATEGORIES.filter((c) => c !== 'OTHER' && all.some((s) => s.category === c));
  const list = active ? all.filter((s) => s.category === active) : all;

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
        {/* Category pills */}
        {categories.length > 1 && (
          <HStack
            as="nav"
            aria-label={t('filterLabel')}
            gap={2}
            p={2}
            mb={8}
            rounded="full"
            bg="white"
            boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)"
            overflowX="auto"
            css={{ scrollbarWidth: 'none' }}
            mx="auto"
            w="fit-content"
            maxW="full"
          >
            <CategoryPill href="/services" label={t('all')} active={!active} />
            {categories.map((c) => (
              <CategoryPill key={c} href={`/services?cat=${c}`} label={t(`categories.${c}`)} active={active === c} />
            ))}
          </HStack>
        )}

        {!data && (
          <Box p={8} rounded="lg" bg="white" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)" textAlign="center" color="brand.800">
            {ts('unavailable')}
          </Box>
        )}

        <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap={5}>
          {list.map((s) => {
            const price = fromPrice(s.plans);
            return (
              <Box
                key={s.slug}
                asChild
                className="group"
                display="flex"
                flexDirection="column"
                gap={4}
                p={5}
                rounded="lg"
                bg="white"
                transition="transform .25s, box-shadow .25s, border-color .25s"
                _hover={{ transform: 'translateY(-3px)', boxShadow: '0 12px 26px -14px rgba(12,88,86,0.35)' }}
              >
                <Link href={`/services/${s.slug}`}>
                  <HStack gap={4} align="flex-start">
                    <ServiceTile brand={s.brand} size={52} />
                    <Stack gap={1} flex="1" minW={0}>
                      <Text fontWeight="bold" fontSize="lg" color="brand.700" lineClamp={1}>
                        {s.slug === 'other' ? ts('otherName') : s.name}
                      </Text>
                      <Text fontSize="xs" fontWeight="semibold" color="accent.700" textTransform="uppercase" letterSpacing="0.06em">
                        {t(`categories.${s.category}`)}
                      </Text>
                    </Stack>
                  </HStack>
                  <Text color="gray.600" fontSize="sm" lineHeight="tall" flex="1">
                    {s.description[locale]}
                  </Text>
                  {s.plans.length > 1 && (
                    <HStack gap={1.5} flexWrap="wrap">
                      {s.plans.map((p) => (
                        <Box key={p.id} px={2.5} py={1} rounded="full" bg="brand.50" color="brand.700" fontSize="xs" fontWeight="semibold">
                          {p.name}
                        </Box>
                      ))}
                    </HStack>
                  )}
                  <HStack justify="space-between" pt={3} borderTopWidth="1px" borderColor="brand.50">
                    <Text fontSize="sm" color="gray.500">
                      {price ? (
                        <>
                          {s.plans.length > 1 ? `${ts('from')} ` : ''}
                          <Box as="span" fontWeight="extrabold" fontSize="lg" color="brand.700">
                            {formatBif(price, locale)}
                          </Box>
                        </>
                      ) : (
                        <Box as="span" fontWeight="bold" color="accent.700">
                          {ts('quote')}
                        </Box>
                      )}
                    </Text>
                    <HStack gap={1} fontSize="sm" fontWeight="bold" color="accent.700" _groupHover={{ gap: 2 }} transition="gap .2s">
                      <Text>{t('order')}</Text>
                      <ArrowRight size={16} />
                    </HStack>
                  </HStack>
                </Link>
              </Box>
            );
          })}
        </SimpleGrid>
      </Container>
    </>
  );
}

function CategoryPill({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Box
      asChild
      flexShrink={0}
      px={4}
      py={2}
      rounded="full"
      fontSize="sm"
      fontWeight="bold"
      whiteSpace="nowrap"
      bg={active ? 'brand.600' : 'transparent'}
      color={active ? 'white' : 'brand.700'}
      _hover={active ? undefined : { bg: 'brand.50' }}
      transition="background .2s"
    >
      <Link href={href} aria-current={active ? 'page' : undefined} scroll={false}>
        {label}
      </Link>
    </Box>
  );
}
