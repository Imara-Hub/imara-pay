'use client';

/**
 * FR / EN toggle that keeps the user on the same page, at the same scroll position.
 * The locale is the root layout segment, so the switch can re-render the whole page;
 * we remember where the visitor was and put them back there instantly (no smooth
 * scroll to the top and back).
 */
import { HStack } from '@chakra-ui/react';
import { useLocale } from 'next-intl';
import { useLayoutEffect } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

const KEY = 'imara:locale-scroll';

export function LocaleSwitch() {
  const current = useLocale();
  const pathname = usePathname();

  // After the switch, restore the saved position before the browser paints.
  useLayoutEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved === null) return;
    sessionStorage.removeItem(KEY);
    window.scrollTo({ top: Number(saved), behavior: 'instant' });
  }, [current]);

  return (
    <HStack gap={0} p={1} rounded="full" bg="brand.50" borderWidth="1px" borderColor="brand.100">
      {routing.locales.map((locale) => {
        const active = locale === current;
        return (
          <Link
            key={locale}
            href={pathname}
            locale={locale}
            scroll={false}
            onClick={() => {
              if (!active) sessionStorage.setItem(KEY, String(window.scrollY));
            }}
            aria-current={active ? 'true' : undefined}
            style={{
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              textTransform: 'uppercase',
              color: active ? '#ffffff' : '#0C5856',
              background: active ? '#0C5856' : 'transparent',
              transition: 'background .2s',
            }}
          >
            {locale}
          </Link>
        );
      })}
    </HStack>
  );
}
