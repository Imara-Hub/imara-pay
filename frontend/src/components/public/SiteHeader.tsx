import { Box, Button, Container, HStack } from '@chakra-ui/react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LocaleSwitch } from './LocaleSwitch';
import { Logo } from './Logo';

/** Sticky white header (the logo is designed for light backgrounds). */
export async function SiteHeader() {
  const t = await getTranslations('nav');
  const links = [
    { href: '/', label: t('home') },
    { href: '/services', label: t('services') },
    { href: '/faq', label: t('faq') },
  ];

  return (
    <Box
      as="header"
      position="sticky"
      top={0}
      zIndex="sticky"
      bg="rgba(255,255,255,0.88)"
      backdropFilter="saturate(180%) blur(14px)"
      borderBottomWidth="1px"
      borderColor="brand.100"
    >
      <Container maxW="6xl" py={{ base: 2.5, md: 3 }}>
        <HStack justify="space-between" gap={4}>
          <Link href="/" aria-label="Imara Pay">
            <Logo eager height={38} />
          </Link>

          <HStack as="nav" gap={8} display={{ base: 'none', md: 'flex' }}>
            {links.map((l) => (
              <Box
                key={l.href}
                asChild
                color="brand.700"
                fontSize="sm"
                fontWeight="semibold"
                _hover={{ color: 'accent.600' }}
                transition="color .2s"
              >
                <Link href={l.href}>{l.label}</Link>
              </Box>
            ))}
          </HStack>

          <HStack gap={3}>
            <LocaleSwitch />
            <Button asChild display={{ base: 'none', sm: 'inline-flex' }} colorPalette="accent" color="white" rounded="full" size="sm" fontWeight="bold" px={5}>
              <Link href="/services">{t('order')}</Link>
            </Button>
          </HStack>
        </HStack>
      </Container>
    </Box>
  );
}
