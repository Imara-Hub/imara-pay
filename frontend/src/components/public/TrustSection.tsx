import { Box, Container, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { Banknote, Headset } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Arc } from './Motifs';
import { SectionHeading } from './SectionHeading';

const ITEMS = [
  { key: 'bif', icon: Banknote },
  { key: 'support', icon: Headset },
] as const;

/** Deep-teal section with the trust promises; icons in logo orange. */
export async function TrustSection() {
  const t = await getTranslations('trust');

  return (
    <Box as="section" position="relative" overflow="hidden" py={{ base: 16, md: 24 }} bg="brand.700" color="white">
      <Arc position="absolute" bottom="-60px" right="-10%" w="80%" h="260px" color="whiteAlpha.50" transform="scaleX(-1)" />
      <Container maxW="6xl" position="relative">
        <SectionHeading dark eyebrow={t('eyebrow')} title={t('title')} />
        <SimpleGrid columns={{ base: 1, sm: 2 }} gap={5} maxW="3xl" mx="auto">
          {ITEMS.map(({ key, icon: Icon }) => (
            <Stack
              key={key}
              gap={3}
              p={6}
              rounded="lg"
              bg="whiteAlpha.100"
              transition="background .25s, transform .25s"
              _hover={{ bg: 'whiteAlpha.200', transform: 'translateY(-3px)' }}
            >
              <Box w={11} h={11} rounded="xl" display="grid" placeItems="center" bg="accent.500" color="brand.950">
                <Icon size={22} />
              </Box>
              <Text fontWeight="bold">{t(`items.${key}.title`)}</Text>
              <Text fontSize="sm" color="whiteAlpha.800" lineHeight="tall">
                {t(`items.${key}.desc`)}
              </Text>
            </Stack>
          ))}
        </SimpleGrid>
      </Container>
    </Box>
  );
}
