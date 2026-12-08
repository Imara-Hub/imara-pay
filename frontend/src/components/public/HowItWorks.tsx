import { Box, Button, Container, Grid, Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { ArrowRight, CircleCheck, ImageUp, MousePointerClick, ShieldCheck, Wallet, type LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { Arc, Triangle } from './Motifs';
import { PAYMENT_METHODS, PaymentLogo } from './PaymentLogo';

type StepKey = 'choose' | 'pay' | 'send' | 'activate';
const STEPS: { key: StepKey; icon: LucideIcon }[] = [
  { key: 'choose', icon: MousePointerClick },
  { key: 'pay', icon: Wallet },
  { key: 'send', icon: ImageUp },
  { key: 'activate', icon: CircleCheck },
];

/**
 * "How it works": dark teal band. Left = title, promise and CTA (sticky on desktop);
 * right = a vertical timeline of the 4 real steps, each with a small visual.
 */
export async function HowItWorks() {
  const t = await getTranslations('how');

  const visuals: Record<StepKey, ReactNode> = {
    choose: (
      <HStack gap={2} flexWrap="wrap">
        {(['p1', 'p2', 'p3'] as const).map((k, i) => (
          <Text key={k} fontSize="xs" fontWeight="semibold" px={3} py={1} rounded="full" bg={i === 1 ? 'accent.500' : 'whiteAlpha.100'} color={i === 1 ? 'brand.950' : 'whiteAlpha.800'} borderWidth="1px" borderColor={i === 1 ? 'accent.500' : 'whiteAlpha.200'}>
            {t(`visual.${k}`)}
          </Text>
        ))}
      </HStack>
    ),
    pay: (
      <HStack gap={2}>
        {PAYMENT_METHODS.map((m) => (
          <HStack key={m.key} gap={2} fontSize="xs" fontWeight="semibold" pl={1} pr={3} py={1} rounded="full" bg="whiteAlpha.200" color="whiteAlpha.900">
            <PaymentLogo method={m.key} size={22} rounded="full" />
            <Text>{m.name}</Text>
          </HStack>
        ))}
      </HStack>
    ),
    send: (
      <HStack alignSelf="flex-start" gap={2.5} px={3} py={2} rounded="xl" roundedBottomRight="sm" bg="#1f7a5a" color="white" fontSize="xs" boxShadow="0 10px 20px -12px rgba(0,0,0,0.6)">
        <ImageUp size={15} />
        <Text fontWeight="semibold">{t('visual.screenshot')}</Text>
        <Text color="whiteAlpha.700">✓✓</Text>
      </HStack>
    ),
    activate: (
      <HStack alignSelf="flex-start" gap={2} px={3} py={1.5} rounded="full" bg="accent.500" color="brand.950" fontSize="xs" fontWeight="bold">
        <CircleCheck size={14} />
        <Text>{t('visual.active')}</Text>
      </HStack>
    ),
  };

  return (
    <Box as="section" id="how" position="relative" overflow="hidden" py={{ base: 16, md: 28 }} color="white" bgGradient="to-br" gradientFrom="brand.900" gradientTo="brand.950">
      <Arc position="absolute" bottom="-60px" left="-10%" w="120%" h="260px" color="whiteAlpha.50" />
      <Box position="absolute" left="-160px" top="-120px" w="460px" h="460px" rounded="full" bg="brand.500" opacity={0.18} filter="blur(100px)" />

      <Container maxW="6xl" position="relative">
        <Grid templateColumns={{ base: '1fr', lg: '5fr 7fr' }} gap={{ base: 12, lg: 16 }} alignItems="start">
          {/* ── Left: title + promise ───────────────────────── */}
          <Stack gap={6} position={{ lg: 'sticky' }} top={{ lg: '120px' }}>
            <HStack gap={2} color="accent.400" fontSize="sm" fontWeight="bold" letterSpacing="0.12em" textTransform="uppercase">
              <Triangle size={11} />
              <Text>{t('eyebrow')}</Text>
            </HStack>
            <Heading as="h2" fontSize={{ base: '3xl', md: '5xl' }} lineHeight="1.08" letterSpacing="-0.035em" fontWeight="extrabold">
              {t('title')}
            </Heading>
            <Text color="whiteAlpha.800" fontSize={{ base: 'md', md: 'lg' }} lineHeight="tall" maxW="md">
              {t('subtitle')}
            </Text>

            <HStack gap={3} p={4} rounded="lg" bg="whiteAlpha.100" maxW="md" align="flex-start">
              <Box color="accent.400" mt={0.5}>
                <ShieldCheck size={22} />
              </Box>
              <Text fontSize="sm" color="whiteAlpha.900" lineHeight="tall">
                {t('promise')}
              </Text>
            </HStack>

            <Box>
              <Button asChild size="xl" colorPalette="accent" rounded="full" px={7} fontWeight="bold" boxShadow="0 14px 30px -12px rgba(247,147,30,0.7)">
                <Link href="/services">
                  {t('cta')} <ArrowRight size={18} />
                </Link>
              </Button>
            </Box>
          </Stack>

          {/* ── Right: timeline ─────────────────────────────── */}
          <Stack as="ol" gap={0} listStyleType="none" position="relative">
            {STEPS.map(({ key, icon: Icon }, i) => {
              const last = i === STEPS.length - 1;
              return (
                <Box as="li" key={key} position="relative" display="flex" gap={{ base: 4, md: 6 }} pb={last ? 0 : { base: 5, md: 6 }}>
                  {/* rail */}
                  <Stack align="center" gap={0} flexShrink={0}>
                    <Box
                      w={{ base: 12, md: 14 }}
                      h={{ base: 12, md: 14 }}
                      rounded="lg"
                      display="grid"
                      placeItems="center"
                      bg={last ? 'accent.500' : 'white'}
                      color={last ? 'brand.950' : 'brand.700'}
                      fontWeight="extrabold"
                      fontSize="lg"
                      boxShadow={last ? '0 0 0 6px rgba(247,147,30,0.18)' : '0 0 0 6px rgba(255,255,255,0.06)'}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </Box>
                    {!last && <Box flex="1" w="2px" mt={3} bgGradient="to-b" gradientFrom="whiteAlpha.400" gradientTo="whiteAlpha.100" />}
                  </Stack>

                  {/* card */}
                  <Stack
                    flex="1"
                    gap={3}
                    p={{ base: 5, md: 6 }}
                    rounded="lg"
                    bg={last ? 'accent.500/15' : 'whiteAlpha.100'}
                    transition="background .25s, transform .25s"
                    _hover={{ bg: last ? 'accent.500/20' : 'whiteAlpha.200', transform: 'translateX(4px)' }}
                  >
                    <HStack gap={3}>
                      <Box color="accent.400">
                        <Icon size={22} />
                      </Box>
                      <Text fontWeight="extrabold" fontSize={{ base: 'lg', md: 'xl' }} letterSpacing="-0.02em">
                        {t(`steps.${key}.title`)}
                      </Text>
                    </HStack>
                    <Text color="whiteAlpha.800" fontSize={{ base: 'sm', md: 'md' }} lineHeight="tall">
                      {t(`steps.${key}.desc`)}
                    </Text>
                    {visuals[key]}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        </Grid>
      </Container>
    </Box>
  );
}
