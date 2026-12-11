import { Box, HStack, Text } from '@chakra-ui/react';
import type { PublicService } from '@imara/backend/contracts';
import { formatBif } from '@imara/backend/contracts/helpers';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { isBrandKey } from '@/lib/catalog';
import { BrandLogo, brandColor } from './BrandLogo';
import { Triangle } from './Motifs';

/**
 * "And many more": endlessly scrolling row of the other services with their price (from the API),
 * each chip links to its order page. CSS-only animation; the duplicate row that
 * makes the loop seamless is hidden from screen readers and keyboard focus.
 */
export async function MoreServicesStrip({ services }: { services: PublicService[] }) {
  const t = await getTranslations('services');
  const locale = (await getLocale()) === 'en' ? 'en' : 'fr';
  if (!services.length) return null;

  const row = (hidden: boolean) => (
    <HStack as="ul" gap={3} pr={3} flexShrink={0} aria-hidden={hidden || undefined} listStyleType="none">
      {services.map((s) => (
        <li key={s.slug}>
          <Box
            asChild
            display="flex"
            alignItems="center"
            gap={2.5}
            px={4}
            py={2.5}
            rounded="full"
            bg="white"
            boxShadow="0 2px 8px -4px rgba(12,88,86,0.2)"
            whiteSpace="nowrap"
            fontSize="sm"
            fontWeight="semibold"
            color="brand.800"
            transition="color .2s"
            _hover={{ color: 'accent.600' }}
          >
            <Link href={`/services/${s.slug}`} tabIndex={hidden ? -1 : undefined}>
              {isBrandKey(s.brand) && <BrandLogo brand={s.brand} size={18} color={brandColor(s.brand)} />}
              {s.name}
              {s.plans.length > 0 && (
                <Box as="span" fontWeight="bold" color="accent.700">
                  {s.plans.length > 1 ? `${t('from')} ` : ''}
                  {formatBif(Math.min(...s.plans.map((p) => p.priceBif)), locale)}
                </Box>
              )}
            </Link>
          </Box>
        </li>
      ))}
    </HStack>
  );

  return (
    <Box mt={{ base: 12, md: 16 }}>
      <HStack justify="center" gap={2} mb={5}>
        <Triangle size={10} />
        <Text fontWeight="bold" color="brand.700">
          {t('moreTitle')}
        </Text>
      </HStack>

      <Box
        overflow="hidden"
        bg="brand.100/60"
        py={5}
        css={{
          maskImage: 'linear-gradient(90deg, transparent, black 4%, black 96%, transparent)',
          '&:hover .marquee-track': { animationPlayState: 'paused' },
        }}
      >
        <Box className="marquee-track" display="flex" w="max-content" animation={`marquee ${Math.max(50, services.length * 2.2)}s linear infinite`}>
          {row(false)}
          {row(true)}
        </Box>
      </Box>
    </Box>
  );
}
