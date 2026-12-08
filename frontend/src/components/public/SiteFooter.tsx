import { Box, Container, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Logo } from './Logo';

/** Dark-teal footer with the white logo and a thin teal → orange top line. */
export async function SiteFooter() {
  const t = await getTranslations('footer');
  const nav = await getTranslations('nav');

  return (
    <Box as="footer" bg="brand.950" color="whiteAlpha.800" position="relative">
      <Box h="3px" bgGradient="to-r" gradientFrom="brand.500" gradientTo="accent.500" />
      <Container maxW="6xl" pt={14} pb={10}>
        <Flex direction={{ base: 'column', md: 'row' }} justify="space-between" gap={10}>
          <Stack gap={4} maxW="sm" align="flex-start">
            <Logo variant="white" height={44} />
            <Text fontSize="sm" lineHeight="tall">
              {t('tagline')}
            </Text>
          </Stack>
          <HStack gap={8} fontSize="sm" align="flex-start" flexWrap="wrap">
            {[
              { href: '/services', label: nav('services') },
              { href: '/#how', label: nav('how') },
              { href: '/faq', label: nav('faq') },
              { href: '/faq#contact', label: nav('contact') },
            ].map((l) => (
              <Box key={l.href} asChild _hover={{ color: 'accent.400' }} transition="color .2s">
                <Link href={l.href}>{l.label}</Link>
              </Box>
            ))}
          </HStack>
        </Flex>
        <Box mt={10} pt={6} borderTopWidth="1px" borderColor="whiteAlpha.200" fontSize="xs" color="whiteAlpha.600">
          {t('rights', { year: new Date().getFullYear() })}
        </Box>
      </Container>
    </Box>
  );
}
