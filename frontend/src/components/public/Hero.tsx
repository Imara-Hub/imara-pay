import { Box, Button, Container, Heading, HStack, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import type { PublicService } from '@imara/backend/contracts';
import { formatBif } from '@imara/backend/contracts/helpers';
import { ArrowRight, CircleCheck, ShieldCheck } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { fromPrice } from '@/lib/api';
import { BrandLogo } from './BrandLogo';
import { Arc, Triangle } from './Motifs';
import { PAYMENT_METHODS, PaymentLogo } from './PaymentLogo';
import { ServiceTile } from './ServiceTile';

/**
 * Hero: "Your everyday payment assistant".
 * Left: headline, main button and the LIVE services with their BIF prices (from the API).
 * Right: the order-tracking card (example order, with the live ChatGPT Plus price).
 */
export async function Hero({ services }: { services: PublicService[] | null }) {
  const t = await getTranslations('hero');
  const locale = await getLocale();
  const live = (services ?? []).filter((s) => s.featured && s.plans.length).slice(0, 4);

  // Price shown on the example card: ChatGPT Plus if available.
  const chatgpt = services?.find((s) => s.slug === 'chatgpt');
  const cardPlan = chatgpt?.plans.find((p) => p.name === 'Plus') ?? chatgpt?.plans[0];

  return (
    <Box
      as="section"
      position="relative"
      overflow="hidden"
      color="white"
      pt={{ base: 14, md: 20 }}
      pb={{ base: 16, md: 24 }}
      bgGradient="to-br"
      gradientFrom="brand.600"
      gradientVia="brand.800"
      gradientTo="brand.950"
    >
      {/* Logo swoosh, large and faint */}
      <Arc position="absolute" top={{ base: '-20px', md: '-10px' }} left="-5%" w="110%" h={{ base: '220px', md: '340px' }} color="whiteAlpha.100" animate />
      {/* Orange glow, like the bottom of the PAY badge */}
      <Box position="absolute" right="-120px" bottom="-160px" w="480px" h="480px" rounded="full" bg="accent.500" opacity={0.22} filter="blur(90px)" />

      <Container maxW="6xl" position="relative">
        <SimpleGrid templateColumns={{ base: '1fr', lg: '1.25fr 0.75fr' }} gap={{ base: 12, lg: 10 }} alignItems="center">
          <Stack gap={7} animation="fadeUp .7s ease-out both">
            <HStack
              alignSelf="flex-start"
              gap={2}
              px={3}
              py={1.5}
              rounded="full"
              bg="whiteAlpha.100"
              borderWidth="1px"
              borderColor="whiteAlpha.200"
              fontSize="xs"
              fontWeight="semibold"
              color="accent.300"
            >
              <Triangle size={10} />
              {t('eyebrow')}
            </HStack>

            <Heading as="h1" fontSize={{ base: '4xl', sm: '5xl', md: '6xl' }} lineHeight="1.05" letterSpacing="-0.035em" fontWeight="extrabold">
              {t('titleLine1')}{' '}
              {/* kept on one line: "tout-en-un" must not break at its hyphens */}
              <Box as="span" color="accent.500" fontStyle="italic" whiteSpace="nowrap">
                {t('titleLine2')}
              </Box>
            </Heading>

            <Text fontSize={{ base: 'md', md: 'lg' }} color="whiteAlpha.800" maxW="xl" lineHeight="tall">
              {t('subtitle')}
            </Text>

            <Box>
              <Button asChild size="xl" colorPalette="accent" color="white" rounded="full" px={7} fontWeight="bold" boxShadow="0 12px 30px -10px rgba(247,147,30,0.7)">
                <Link href="/services">
                  {t('ctaPrimary')} <ArrowRight size={18} />
                </Link>
              </Button>
            </Box>

            {/* Live services with their current BIF price */}
            {live.length > 0 && (
              <Stack gap={3}>
                <HStack gap={2} fontSize="xs" fontWeight="bold" letterSpacing="0.08em" textTransform="uppercase" color="whiteAlpha.700">
                  <Box w={2} h={2} rounded="full" bg="accent.500" animation="pulseRing 1.6s infinite" />
                  {t('liveTitle')}
                </HStack>
                <SimpleGrid columns={{ base: 2, md: 4 }} gap={2.5} maxW="2xl">
                  {live.map((s) => (
                    <Box
                      key={s.slug}
                      asChild
                      display="flex"
                      alignItems="center"
                      gap={2.5}
                      p={2.5}
                      rounded="lg"
                      bg="white"
                      color="brand.900"
                      boxShadow="0 6px 18px -10px rgba(0,0,0,0.4)"
                      transition="box-shadow .2s, transform .2s"
                      _hover={{ transform: 'translateY(-2px)', boxShadow: '0 12px 24px -12px rgba(0,0,0,0.5)' }}
                    >
                      <Link href={`/services/${s.slug}`}>
                        <ServiceTile brand={s.brand} size={34} />
                        <Box minW={0}>
                          <Text fontSize="sm" fontWeight="bold" lineClamp={1}>
                            {s.name}
                          </Text>
                          <Text fontSize="xs" color="accent.600" fontWeight="semibold" whiteSpace="nowrap">
                            {formatBif(fromPrice(s.plans)!, locale)}
                          </Text>
                        </Box>
                      </Link>
                    </Box>
                  ))}
                </SimpleGrid>
              </Stack>
            )}

            <HStack gap={3} flexWrap="wrap" color="whiteAlpha.700" fontSize="sm">
              <Text>{t('payWith')}</Text>
              {PAYMENT_METHODS.map((m) => (
                <HStack key={m.key} gap={2} pl={1} pr={3.5} py={1} rounded="full" bg="white" color="brand.900" fontWeight="semibold">
                  <PaymentLogo method={m.key} size={26} rounded="full" />
                  <Text>{m.name}</Text>
                </HStack>
              ))}
            </HStack>
          </Stack>

          <OrderMockCard
            price={cardPlan ? `${formatBif(cardPlan.priceBif, locale)} ${t('mock.perMonth')}` : null}
            labels={{
              service: t('mock.service'),
              paid: t('mock.paid'),
              activating: t('mock.activating'),
              activated: t('mock.activated'),
              footer: t('mock.footer'),
            }}
          />
        </SimpleGrid>
      </Container>
    </Box>
  );
}

type MockLabels = Record<'service' | 'paid' | 'activating' | 'activated' | 'footer', string>;

/** Example order-tracking card. The price is the live ChatGPT Plus price when the API is up. */
function OrderMockCard({ labels, price }: { labels: MockLabels; price: string | null }) {
  const steps = [labels.paid, labels.activating, labels.activated];

  return (
    <Box position="relative" maxW="400px" mx="auto" w="full" animation="fadeUp .9s .15s ease-out both">
      <Box position="relative" animation="float 6s ease-in-out infinite" rounded="xl" bg="white" color="brand.950" boxShadow="0 12px 28px -16px rgba(0,0,0,0.35)" overflow="hidden">
        {/* Top band in the signature teal → orange gradient */}
        <Box h="6px" bgGradient="to-r" gradientFrom="brand.600" gradientTo="accent.500" />

        <Box p={6}>
          <HStack justify="space-between" mb={price ? 4 : 6}>
            <HStack gap={3}>
              <Box w={11} h={11} rounded="xl" display="grid" placeItems="center" bg="black" color="white">
                <BrandLogo brand="chatgpt" size={24} />
              </Box>
              <Text fontWeight="bold">{labels.service}</Text>
            </HStack>
          </HStack>

          {price && (
            <Box mb={5} px={4} py={3} rounded="xl" bg="brand.50">
              <Text fontSize="xl" fontWeight="extrabold" color="brand.700" letterSpacing="-0.02em">
                {price}
              </Text>
            </Box>
          )}

          <Stack gap={0}>
            {steps.map((label, i) => {
              const last = i === steps.length - 1;
              return (
                <HStack key={label} align="stretch" gap={4}>
                  <Stack align="center" gap={0}>
                    <Box color={last ? 'accent.500' : 'brand.600'} rounded="full" animation={last ? 'pulseRing 1.8s infinite' : undefined}>
                      <CircleCheck size={22} />
                    </Box>
                    {!last && <Box w="2px" flex="1" minH={6} bgGradient="to-b" gradientFrom="brand.600" gradientTo="brand.200" />}
                  </Stack>
                  <Text pb={5} fontWeight={last ? 'bold' : 'medium'} color={last ? 'brand.950' : 'gray.600'}>
                    {label}
                  </Text>
                </HStack>
              );
            })}
          </Stack>

          <HStack p={3} rounded="xl" bg="brand.50" fontSize="sm" color="brand.700" gap={2}>
            <ShieldCheck size={18} />
            <Text>{labels.footer}</Text>
          </HStack>
        </Box>
      </Box>
    </Box>
  );
}
