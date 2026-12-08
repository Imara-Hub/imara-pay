/**
 * Type-safe translations: t('home.heroTitle') is checked against fr.json
 * (the default locale is the source of truth; en.json must have the same keys).
 */
import type { routing } from '@/i18n/routing';
import type messages from '../messages/fr.json';

declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
