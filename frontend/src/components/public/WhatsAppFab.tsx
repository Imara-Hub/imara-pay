import { Box } from '@chakra-ui/react';
import { getTranslations } from 'next-intl/server';
import { whatsappUrl } from '@/lib/catalog';
import { WHATSAPP_GREEN, WhatsAppLogo } from './WhatsAppLogo';

/** Floating WhatsApp button (real logo, WhatsApp green), bottom-right, respects the iPhone safe area. */
export async function WhatsAppFab() {
  const t = await getTranslations('whatsapp');

  return (
    <Box
      asChild
      position="fixed"
      zIndex="overlay"
      right={{ base: 4, md: 6 }}
      bottom="calc(16px + env(safe-area-inset-bottom))"
      w={14}
      h={14}
      rounded="full"
      display="grid"
      placeItems="center"
      color="white"
      style={{ background: WHATSAPP_GREEN }}
      borderWidth="3px"
      borderColor="white"
      boxShadow="0 12px 30px -8px rgba(37,211,102,0.7)"
      transition="transform .2s"
      _hover={{ transform: 'scale(1.07)' }}
    >
      <a href={whatsappUrl(t('prefill'))} target="_blank" rel="noopener noreferrer" aria-label={t('label')}>
        <WhatsAppLogo size={28} />
      </a>
    </Box>
  );
}
