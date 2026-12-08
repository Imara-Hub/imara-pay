import { Box, Container, HStack, Stack, Text } from '@chakra-ui/react';
import { ChevronDown } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { SectionHeading } from './SectionHeading';

export const FAQ_KEYS = ['order', 'time', 'methods', 'other', 'account', 'card', 'fees', 'duration', 'help', 'language'] as const;
export type FaqKey = (typeof FAQ_KEYS)[number];

/** FAQ using native <details>: accessible and works with zero JavaScript. */
export async function Faq({
  keys = FAQ_KEYS.slice(0, 4),
  showHeading = true,
  id = 'faq',
}: {
  keys?: readonly FaqKey[];
  showHeading?: boolean;
  id?: string;
}) {
  const t = await getTranslations('faq');

  return (
    <Box as="section" id={id} py={showHeading ? { base: 16, md: 24 } : 0} bg={showHeading ? 'brand.50' : undefined}>
      <Container maxW="3xl" px={showHeading ? undefined : 0}>
        {showHeading && <SectionHeading eyebrow={t('eyebrow')} title={t('title')} />}
        <Stack gap={3}>
          {keys.map((q) => (
            <Box
              key={q}
              as="details"
              rounded="lg"
              bg="white"
              boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)"
              transition="box-shadow .2s"
              css={{
                '&[open]': { boxShadow: '0 12px 26px -14px rgba(12,88,86,0.35)' },
                '& summary::-webkit-details-marker': { display: 'none' },
                '&[open] .faq-chevron': { transform: 'rotate(180deg)', background: 'var(--chakra-colors-accent-500)', color: 'var(--chakra-colors-brand-950)' },
              }}
            >
              <HStack as="summary" justify="space-between" gap={4} px={5} py={4} cursor="pointer" listStyleType="none" fontWeight="semibold" color="brand.700">
                <Text>{t(`items.${q}.q`)}</Text>
                <Box className="faq-chevron" w={7} h={7} rounded="full" display="grid" placeItems="center" bg="brand.50" color="brand.600" transition="transform .2s, background .2s" flexShrink={0}>
                  <ChevronDown size={18} />
                </Box>
              </HStack>
              <Text px={5} pb={5} color="gray.600" lineHeight="tall">
                {t(`items.${q}.a`)}
              </Text>
            </Box>
          ))}
        </Stack>
      </Container>
    </Box>
  );
}
