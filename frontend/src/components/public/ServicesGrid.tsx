import { Box, Button, Container, HStack, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import type { PublicService } from '@imara/backend/contracts';
import { formatBif } from '@imara/backend/contracts/helpers';
import { ArrowRight, CircleCheck, MessageCircleQuestion, Nfc, Search } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { tileFor } from '@/lib/catalog';
import { MoreServicesStrip } from './MoreServicesStrip';
import { PaymentLogo } from './PaymentLogo';
import { Triangle } from './Motifs';
import { SectionHeading } from './SectionHeading';
import { ServiceTile } from './ServiceTile';

/** Glow color per featured brand (the tile color is often black, so it can't be used). */
const GLOW: Record<string, string> = { chatgpt: '#10A37F', claude: '#D97757', netflix: '#E50914', spotify: '#1ED760' };

/**
 * Home services section:
 * featured services as rich cards (logo, plans, live "from X BIF / month", order button),
 * then "other service" + BIF promise cards, the scrolling strip of other services, and "see all".
 */
export async function ServicesGrid({ services }: { services: PublicService[] | null }) {
  const t = await getTranslations('services');
  const tc = await getTranslations('servicesPage');
  const to = await getTranslations('order');
  const locale = (await getLocale()) === 'en' ? 'en' : 'fr';

  const featured = (services ?? []).filter((s) => s.featured && s.plans.length);
  const other = services?.find((s) => s.slug === 'other');
  const rest = (services ?? []).filter((s) => !s.featured);

  // Receipt example: ChatGPT Plus (or the first featured plan), with today's live price.
  const exService = featured.find((s) => s.slug === 'chatgpt') ?? featured[0];
  const exPlan = exService?.plans.find((p) => p.name === 'Plus') ?? exService?.plans[0];
  const example = exService && exPlan ? { service: exService, plan: exPlan } : null;

  return (
    <Box as="section" id="services" position="relative" py={{ base: 16, md: 24 }} bg="brand.50" overflow="hidden">
      {/* soft dotted texture */}
      <Box
        position="absolute"
        inset={0}
        opacity={0.5}
        pointerEvents="none"
        css={{
          backgroundImage: 'radial-gradient(rgba(12,88,86,0.12) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          maskImage: 'linear-gradient(180deg, black, transparent 70%)',
        }}
      />

      <Container maxW="6xl" position="relative">
        <SectionHeading eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} />

        {/* Search: opens /services with the results (plain form, works without JavaScript) */}
        {services && (
          <Box asChild maxW="xl" mx="auto" mb={{ base: 8, md: 10 }}>
            <form role="search" action={locale === 'en' ? '/en/services' : '/services'}>
              <HStack gap={0} p={1.5} pl={5} rounded="full" bg="white" borderWidth="1px" borderColor="brand.100" boxShadow="0 10px 24px -14px rgba(12,88,86,0.35)" _focusWithin={{ borderColor: 'brand.500' }}>
                <Box color="brand.600" display="flex" flexShrink={0}>
                  <Search size={20} />
                </Box>
                <Box asChild flex="1" minW={0} h={11} px={3} bg="transparent" fontSize="md" outline="none" css={{ '&::-webkit-search-cancel-button': { display: 'none' } }}>
                  <input type="search" name="q" required placeholder={t('searchPlaceholder')} aria-label={tc('searchLabel')} autoComplete="off" enterKeyHint="search" />
                </Box>
                <Box asChild flexShrink={0} h={11} px={{ base: 4, sm: 6 }} rounded="full" bg="accent.500" color="white" fontWeight="bold" fontSize="sm" cursor="pointer" _hover={{ bg: 'accent.600' }}>
                  <button type="submit">{t('searchButton')}</button>
                </Box>
              </HStack>
            </form>
          </Box>
        )}

        {!services && (
          <Text textAlign="center" color="gray.600" mb={8}>
            {t('unavailable')}
          </Text>
        )}

        {/* ── Featured services: 2 × 2 grid of wide cards ───── */}
        <SimpleGrid columns={{ base: 1, md: 2 }} gap={6}>
          {featured.map((s) => {
            const glow = GLOW[s.slug] ?? tileFor(s.brand).fg;
            const cheapest = Math.min(...s.plans.map((p) => p.priceBif));
            return (
              <Box
                key={s.slug}
                asChild
                className="group"
                position="relative"
                display="flex"
                flexDirection="column"
                overflow="hidden"
                rounded="xl"
                bg="white"
                p={{ base: 6, md: 8 }}
                boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)"
                transition="transform .25s ease, box-shadow .25s ease"
                _hover={{ transform: 'translateY(-3px)', boxShadow: '0 12px 26px -14px rgba(12,88,86,0.35)' }}
              >
                <Link href={`/services/${s.slug}`}>
                  {/* Brand-colored glow */}
                  <Box
                    position="absolute"
                    top="-90px"
                    left="-60px"
                    w="320px"
                    h="220px"
                    rounded="full"
                    filter="blur(50px)"
                    opacity={0.2}
                    transition="opacity .3s"
                    _groupHover={{ opacity: 0.35 }}
                    style={{ background: glow }}
                  />

                  {/* Header: logo, name, category, arrow */}
                  <HStack position="relative" gap={{ base: 4, md: 5 }} align="center">
                    <ServiceTile brand={s.brand} size={68} transition="transform .3s" _groupHover={{ transform: 'scale(1.06) rotate(-4deg)' }} />
                    <Stack gap={1.5} flex="1" minW={0}>
                      <Text fontSize="2xs" fontWeight="bold" letterSpacing="0.1em" textTransform="uppercase" color="accent.700">
                        {tc(`categories.${s.category}`)}
                      </Text>
                      <Text fontWeight="extrabold" fontSize={{ base: '2xl', md: '3xl' }} letterSpacing="-0.03em" color="brand.800" lineHeight="1">
                        {s.name}
                      </Text>
                    </Stack>
                    <Box
                      flexShrink={0}
                      w={12}
                      h={12}
                      rounded="full"
                      display="grid"
                      placeItems="center"
                      bg="brand.600"
                      color="white"
                      transition="background .2s, transform .2s"
                      _groupHover={{ bg: 'accent.500', color: 'brand.950', transform: 'rotate(-45deg)' }}
                      aria-hidden
                    >
                      <ArrowRight size={20} />
                    </Box>
                  </HStack>

                  <Text position="relative" mt={4} color="gray.600" fontSize={{ base: 'sm', md: 'md' }} lineHeight="tall">
                    {s.description[locale]}
                  </Text>

                  {/* Every plan with its own BIF price */}
                  <SimpleGrid position="relative" mt="auto" pt={6} columns={{ base: s.plans.length > 2 ? 2 : s.plans.length, sm: Math.min(s.plans.length, 3) }} gap={3}>
                    {s.plans.map((p) => {
                      const best = s.plans.length > 1 && p.priceBif === cheapest;
                      return (
                        <Box key={p.id} position="relative" px={4} py={3.5} rounded="lg" bg={best ? 'accent.50' : 'brand.50'}>
                          <Text fontSize="sm" fontWeight="semibold" color="brand.700" lineHeight="short">
                            {p.name}
                          </Text>
                          <Text mt={1} fontSize={{ base: 'md', md: 'lg' }} fontWeight="extrabold" color="brand.800" letterSpacing="-0.02em" whiteSpace="nowrap">
                            {formatBif(p.priceBif, locale)}
                          </Text>
                          <Text fontSize="xs" color="gray.500">
                            {to(`period.${p.period}`)}
                          </Text>
                        </Box>
                      );
                    })}
                  </SimpleGrid>
                </Link>
              </Box>
            );
          })}
        </SimpleGrid>

        {/* ── BIF promise: big banner with an example receipt ── */}
        <Box
          mt={6}
          position="relative"
          overflow="hidden"
          rounded="xl"
          color="white"
          px={{ base: 6, md: 12 }}
          py={{ base: 10, md: 14 }}
          bg="brand.600"
          boxShadow="0 8px 20px -14px rgba(12,88,86,0.3)"
        >
          <Triangle size={320} color="whiteAlpha.100" position="absolute" right="-60px" bottom="-90px" />
          <Box position="absolute" left="-80px" top="-80px" w="280px" h="280px" rounded="full" bg="whiteAlpha.100" filter="blur(40px)" />

          <SimpleGrid position="relative" columns={{ base: 1, lg: 2 }} gap={{ base: 10, lg: 14 }} alignItems="center">
            <Stack gap={5}>
              <Text fontSize={{ base: '7xl', md: '8xl' }} fontWeight="extrabold" letterSpacing="-0.06em" lineHeight="0.9" color="white">
                BIF
              </Text>
              <Text fontSize={{ base: '2xl', md: '4xl' }} fontWeight="extrabold" letterSpacing="-0.03em" lineHeight="1.1">
                {t('bifCard.title')}
              </Text>
              <Text fontSize={{ base: 'md', md: 'lg' }} color="whiteAlpha.900" lineHeight="tall" maxW="lg">
                {t('bifCard.desc')}
              </Text>
              <HStack gap={3} flexWrap="wrap">
                {(['p1', 'p2', 'p3'] as const).map((k) => (
                  <HStack key={k} gap={2} px={3.5} py={2} rounded="full" bg="whiteAlpha.200" borderWidth="1px" borderColor="whiteAlpha.300" fontSize="sm" fontWeight="semibold">
                    <CircleCheck size={16} />
                    <Text>{t(`bifCard.${k}`)}</Text>
                  </HStack>
                ))}
              </HStack>
            </Stack>

            {/* Example receipt, with a live price */}
            {example && (
              <Box justifySelf={{ lg: 'end' }} position="relative" w="full" maxW="420px" mx={{ base: 'auto', lg: 0 }} pt={{ base: 24, md: 32 }} pr={{ base: 8, md: 12 }}>
                {/* Back: virtual card */}
                <Box
                  aria-hidden
                  position="absolute"
                  top={0}
                  right={0}
                  w="88%"
                  aspectRatio={1.586}
                  rounded="lg"
                  p={{ base: 4, md: 5 }}
                  color="white"
                  transform="rotate(6deg)"
                  transformOrigin="bottom left"
                  boxShadow="0 8px 20px -12px rgba(0,0,0,0.4)"
                  overflow="hidden"
                  style={{ background: 'linear-gradient(135deg, #0b2f2e 0%, #0c5856 55%, #f7931e 140%)' }}
                >
                  <Box position="absolute" right="-40px" top="-40px" w="160px" h="160px" rounded="full" bg="whiteAlpha.100" />
                  <Stack position="relative" h="full" justify="space-between">
                    <HStack justify="space-between">
                      <Text fontWeight="extrabold" letterSpacing="-0.02em">
                        Imara Pay
                      </Text>
                      <Nfc size={22} />
                    </HStack>
                    <Box w={10} h={7} rounded="sm" style={{ background: 'linear-gradient(135deg, #f5d98a, #c9a24a)' }} />
                    <HStack justify="space-between" align="flex-end">
                      <Text fontFamily="mono" fontSize={{ base: 'sm', md: 'md' }} letterSpacing="0.12em">
                        •••• •••• •••• 2026
                      </Text>
                      <Text fontWeight="extrabold" fontSize="lg">
                        BIF
                      </Text>
                    </HStack>
                  </Stack>
                </Box>

                {/* Front: receipt */}
                <Box position="relative" rounded="lg" bg="white" color="brand.950" boxShadow="0 10px 24px -12px rgba(0,0,0,0.4)" overflow="hidden" transform={{ lg: 'rotate(-2deg)' }}>
                <HStack px={6} py={4} justify="space-between" bg="brand.600" color="white">
                  <Text fontWeight="bold">{t('bifCard.receipt')}</Text>
                  <HStack gap={1.5}>
                    <PaymentLogo method="LUMICASH" size={24} />
                    <PaymentLogo method="ECOCASH" size={24} />
                  </HStack>
                </HStack>
                <Stack px={6} py={5} gap={3.5}>
                  <HStack justify="space-between" gap={4}>
                    <HStack gap={3}>
                      <ServiceTile brand={example.service.brand} size={36} />
                      <Text fontWeight="semibold">
                        {example.service.name} {example.plan.name}
                      </Text>
                    </HStack>
                    <Text fontWeight="semibold" whiteSpace="nowrap">
                      {formatBif(example.plan.priceBif, locale)}
                    </Text>
                  </HStack>
                  <HStack justify="space-between" fontSize="sm" color="gray.600">
                    <Text>{t('bifCard.fees')}</Text>
                    <Text whiteSpace="nowrap">{formatBif(0, locale)}</Text>
                  </HStack>
                  <HStack justify="space-between" fontSize="sm" color="gray.600">
                    <Text>{t('bifCard.card')}</Text>
                    <Text>{t('bifCard.cardValue')}</Text>
                  </HStack>
                  <Box borderTopWidth="2px" borderStyle="dashed" borderColor="brand.100" />
                  <HStack justify="space-between" align="baseline">
                    <Text fontWeight="bold" color="brand.700">
                      {t('bifCard.total')}
                    </Text>
                    <Text fontSize="2xl" fontWeight="extrabold" color="brand.700" letterSpacing="-0.02em" whiteSpace="nowrap">
                      {formatBif(example.plan.priceBif, locale)}
                    </Text>
                  </HStack>
                </Stack>
                </Box>
              </Box>
            )}
          </SimpleGrid>
        </Box>
      </Container>

      {/* ── Another service: full-width band with a clear button ── */}
      {other && (
        <Box
          asChild
          className="group"
          display="block"
          mt={{ base: 12, md: 16 }}
          position="relative"
          overflow="hidden"
          color="white"
          py={{ base: 10, md: 14 }}
          bgGradient="to-r"
          gradientFrom="brand.800"
          gradientTo="brand.950"
        >
          <Link href="/services/other">
            <Triangle size={260} color="whiteAlpha.50" position="absolute" left="35%" bottom="-100px" />
            <Container maxW="6xl" position="relative">
              <Stack direction={{ base: 'column', md: 'row' }} gap={{ base: 6, md: 10 }} align={{ base: 'flex-start', md: 'center' }} justify="space-between">
                <HStack gap={{ base: 4, md: 6 }} align="center">
                  <Box flexShrink={0} w={{ base: 14, md: 20 }} h={{ base: 14, md: 20 }} rounded="lg" display="grid" placeItems="center" bg="accent.500" color="brand.950" boxShadow="0 16px 34px -14px rgba(247,147,30,0.8)">
                    <MessageCircleQuestion size={36} />
                  </Box>
                  <Stack gap={1.5}>
                    <Text fontWeight="extrabold" fontSize={{ base: 'xl', md: '3xl' }} letterSpacing="-0.03em">
                      {t('otherTitle')}
                    </Text>
                    <Text fontSize={{ base: 'sm', md: 'md' }} color="whiteAlpha.800" lineHeight="tall" maxW="xl">
                      {other.description[locale]}
                    </Text>
                  </Stack>
                </HStack>
                <HStack
                  flexShrink={0}
                  gap={2}
                  px={7}
                  py={3.5}
                  rounded="full"
                  bg="white"
                  color="brand.800"
                  fontWeight="bold"
                  transition="background .2s, color .2s"
                  _groupHover={{ bg: 'accent.500', color: 'brand.950' }}
                >
                  <Text>{t('otherCta')}</Text>
                  <Box transition="transform .2s" _groupHover={{ transform: 'translateX(4px)' }}>
                    <ArrowRight size={18} />
                  </Box>
                </HStack>
              </Stack>
            </Container>
          </Link>
        </Box>
      )}

      {rest.length > 0 && <MoreServicesStrip services={rest.filter((s) => s.slug !== 'other')} />}

      <Container maxW="6xl" position="relative">
        <HStack justify="center" mt={10}>
          <Button asChild colorPalette="brand" rounded="full" size="lg" px={7} fontWeight="bold">
            <Link href="/services">
              {t('seeAll')} <ArrowRight size={18} />
            </Link>
          </Button>
        </HStack>
      </Container>
    </Box>
  );
}
