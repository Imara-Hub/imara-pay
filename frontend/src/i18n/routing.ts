import { defineRouting } from 'next-intl/routing';

/**
 * Public-site languages. French is the default and has no URL prefix
 * ("/services"); English lives under "/en/services".
 * Phase 2: add 'rn' (Kirundi) here plus messages/rn.json.
 */
export const routing = defineRouting({
  locales: ['fr', 'en'],
  defaultLocale: 'fr',
  localePrefix: 'as-needed',
});

export type Locale = (typeof routing.locales)[number];
