/** FAQ + contact page. Static: no API calls, no client JavaScript. */
import { Box, Button, Container, Heading, HStack, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { Mail } from 'lucide-react';
import { WHATSAPP_GREEN, WhatsAppLogo } from '@/components/public/WhatsAppLogo';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Faq, FAQ_KEYS } from '@/components/public/Faq';
import { Arc, Triangle } from '@/components/public/Motifs';
import type { Locale } from '@/i18n/routing';
import { CONTACT_EMAIL, mailtoUrl, whatsappUrl } from '@/lib/catalog';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: 'faqPage' });
  return { title: t('metaTitle') };
}

export default async function FaqPage({ params }: Props) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations('faqPage');

  return (
    <>
      {/* Page header band */}
      <Box position="relative" overflow="hidden" bgGradient="to-br" gradientFrom="brand.600" gradientTo="brand.900" color="white" py={{ base: 14, md: 20 }}>
        <Arc position="absolute" top="-30px" left="-5%" w="110%" h="220px" color="whiteAlpha.100" />
        <Container maxW="3xl" position="relative">
          <Stack gap={4} align="center" textAlign="center">
            <HStack gap={2} color="accent.300" fontSize="sm" fontWeight="bold" letterSpacing="0.12em" textTransform="uppercase">
              <Triangle size={11} />
              <Text>{t('eyebrow')}</Text>
            </HStack>
            <Heading as="h1" fontSize={{ base: '4xl', md: '5xl' }} letterSpacing="-0.035em" fontWeight="extrabold">
              {t('title')}
            </Heading>
            <Text color="whiteAlpha.800" fontSize={{ base: 'md', md: 'lg' }}>
              {t('subtitle')}
            </Text>
          </Stack>
        </Container>
      </Box>

      <Box py={{ base: 12, md: 16 }}>
        <Container maxW="3xl">
          <Faq keys={FAQ_KEYS} showHeading={false} id="questions" />
        </Container>
      </Box>

      {/* Contact */}
      <Box id="contact" as="section" bg="brand.50" py={{ base: 14, md: 20 }}>
        <Container maxW="4xl">
          <Stack gap={3} textAlign="center" align="center" mb={10}>
            <Heading as="h2" fontSize={{ base: '3xl', md: '4xl' }} letterSpacing="-0.03em" fontWeight="extrabold" color="brand.700">
              {t('contactTitle')}
            </Heading>
            <Text color="gray.600">{t('contactSubtitle')}</Text>
          </Stack>

          <SimpleGrid columns={{ base: 1, md: 2 }} gap={5}>
            <Stack p={7} rounded="lg" bg="white" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)" gap={4} align="flex-start">
              <Box w={12} h={12} rounded="xl" display="grid" placeItems="center" color="white" style={{ background: WHATSAPP_GREEN }} boxShadow="0 10px 24px -12px rgba(37,211,102,0.8)">
                <WhatsAppLogo size={26} />
              </Box>
              <Text fontWeight="bold" fontSize="lg" color="brand.700">
                WhatsApp
              </Text>
              <Text color="gray.600" fontSize="sm">
                {t('whatsappDesc')}
              </Text>
              <Button asChild rounded="full" fontWeight="bold" color="white" style={{ background: WHATSAPP_GREEN }} _hover={{ opacity: 0.9 }}>
                <a href={whatsappUrl(t('whatsappText'))} target="_blank" rel="noopener noreferrer">
                  <WhatsAppLogo size={18} /> {t('whatsappButton')}
                </a>
              </Button>
            </Stack>

            <Stack p={7} rounded="lg" bg="white" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)" gap={4} align="flex-start">
              <Box w={12} h={12} rounded="xl" display="grid" placeItems="center" bg="brand.600" color="white">
                <Mail size={24} />
              </Box>
              <Text fontWeight="bold" fontSize="lg" color="brand.700">
                Email
              </Text>
              <Text color="gray.600" fontSize="sm">
                {t('emailDesc')}
              </Text>
              <Button asChild colorPalette="brand" rounded="full" fontWeight="bold" maxW="full">
                <a href={mailtoUrl(t('emailSubject'))}>
                  <Mail size={18} />
                  <Text as="span" truncate>
                    {CONTACT_EMAIL || t('emailButton')}
                  </Text>
                </a>
              </Button>
            </Stack>
          </SimpleGrid>
        </Container>
      </Box>
    </>
  );
}
