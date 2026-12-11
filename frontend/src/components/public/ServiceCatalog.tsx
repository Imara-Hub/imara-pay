'use client';

/**
 * /services list: search box + category pills + one card per service with EVERY plan's price.
 * The page is rendered on the server with the full list (works without JavaScript, readable by
 * search engines); typing then filters instantly. ?q= and ?cat= keep the state in the address,
 * so a search can be shared or opened from the home page.
 */
import { Box, chakra, Container, HStack, Input, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import type { BillingPeriod, PublicService, ServiceCategory } from '@imara/backend/contracts';
import { formatBif } from '@imara/backend/contracts/helpers';
import { ArrowRight, Search, X } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { ServiceTile } from './ServiceTile';

export type CatalogLabels = {
  searchPlaceholder: string;
  searchLabel: string;
  clear: string;
  all: string;
  filterLabel: string;
  order: string;
  quote: string;
  otherName: string;
  results: string; // "{count} services"
  noneTitle: string; // "Nothing found for “{q}”"
  noneText: string;
  noneCta: string;
  categories: Record<ServiceCategory, string>;
  period: Record<BillingPeriod, string>;
};

/** lower case, no accents, no punctuation: "Créer" matches "creer", "Character.AI" matches "character ai" */
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();

export function ServiceCatalog({
  services,
  locale,
  labels,
  initialQuery,
  initialCategory,
  heading,
  decor,
}: {
  /** title block shown in the green header, above the search bar */
  heading: ReactNode;
  /** background shapes of the green header */
  decor?: ReactNode;
  services: PublicService[];
  locale: 'fr' | 'en';
  labels: CatalogLabels;
  initialQuery: string;
  initialCategory: ServiceCategory | null;
}) {
  const [q, setQ] = useState(initialQuery);
  const [cat, setCat] = useState<ServiceCategory | null>(initialCategory);
  const input = useRef<HTMLInputElement>(null);

  // what each service can be found by: name, slug, category (both languages), description, plans
  const index = useMemo(
    () =>
      new Map(
        services.map((s) => [
          s.slug,
          norm(
            [s.slug === 'other' ? labels.otherName : s.name, s.slug, labels.categories[s.category], s.category, s.description.fr, s.description.en, ...s.plans.map((p) => p.name)].join(' '),
          ),
        ]),
      ),
    [services, labels],
  );

  const categories = (Object.keys(labels.categories) as ServiceCategory[]).filter((c) => c !== 'OTHER' && services.some((s) => s.category === c));

  const words = norm(q).split(' ').filter(Boolean);
  const list = services.filter((s) => {
    if (cat && s.category !== cat) return false;
    if (!words.length) return true;
    if (s.slug === 'other') return false; // offered below when nothing matches
    const text = index.get(s.slug) ?? '';
    return words.every((w) => text.includes(w));
  });

  // keep ?q= / ?cat= in the address (shareable, back button friendly)
  useEffect(() => {
    const t = setTimeout(() => {
      const url = new URL(window.location.href);
      if (q.trim()) url.searchParams.set('q', q.trim());
      else url.searchParams.delete('q');
      if (cat) url.searchParams.set('cat', cat);
      else url.searchParams.delete('cat');
      if (url.href !== window.location.href) history.replaceState(history.state, '', url);
    }, 300);
    return () => clearTimeout(t);
  }, [q, cat]);

  return (
    <>
      {/* Green header: title, then the search bar right under it */}
      <Box position="relative" overflow="hidden" bgGradient="to-br" gradientFrom="brand.600" gradientTo="brand.900" color="white" pt={{ base: 12, md: 16 }} pb={{ base: 10, md: 14 }}>
        {decor}
        <Container maxW="4xl" position="relative">
          <Stack gap={{ base: 7, md: 9 }} align="center">
            {heading}
            <Box asChild w="full" maxW="2xl">
              <form
                role="search"
                action={locale === 'en' ? '/en/services' : '/services'}
                onSubmit={(e) => {
                  e.preventDefault();
                  input.current?.blur(); // close the phone keyboard so the results are visible
                }}
              >
                <Box position="relative">
                  <Box position="absolute" left={5} top="50%" transform="translateY(-50%)" color="brand.600" pointerEvents="none" display="flex" zIndex={1}>
                    <Search size={22} />
                  </Box>
                  <Input
                    ref={input}
                    type="search"
                    name="q"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={labels.searchPlaceholder}
                    aria-label={labels.searchLabel}
                    autoComplete="off"
                    enterKeyHint="search"
                    h={{ base: 14, md: 16 }}
                    pl={14}
                    pr={12}
                    rounded="full"
                    bg="white"
                    color="brand.900"
                    fontSize={{ base: 'md', md: 'lg' }}
                    borderWidth="0"
                    boxShadow="0 18px 40px -18px rgba(0,0,0,0.55)"
                    _placeholder={{ color: 'gray.500' }}
                    _focusVisible={{ outline: '3px solid', outlineColor: 'accent.400', outlineOffset: '2px' }}
                    css={{ '&::-webkit-search-cancel-button': { display: 'none' } }}
                  />
                  {q && (
                    <chakra.button
                      type="button"
                      aria-label={labels.clear}
                      onClick={() => {
                        setQ('');
                        input.current?.focus();
                      }}
                      position="absolute"
                      right={3}
                      top="50%"
                      transform="translateY(-50%)"
                      w={9}
                      h={9}
                      rounded="full"
                      display="grid"
                      placeItems="center"
                      color="gray.500"
                      cursor="pointer"
                      _hover={{ bg: 'brand.50', color: 'brand.700' }}
                    >
                      <X size={18} />
                    </chakra.button>
                  )}
                </Box>
              </form>
            </Box>
          </Stack>
        </Container>
      </Box>

      <Container maxW="6xl" pt={{ base: 6, md: 8 }} pb={{ base: 16, md: 24 }}>
        {/* Category bar: its own row under the header (scrolls sideways on phones) */}
        {categories.length > 1 && (
          <HStack
            as="nav"
            aria-label={labels.filterLabel}
            gap={2}
            mb={{ base: 5, md: 6 }}
            pb={1}
            overflowX="auto"
            flexWrap={{ base: 'nowrap', md: 'wrap' }}
            justify={{ base: 'flex-start', md: 'center' }}
            css={{ scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}
          >
            <Pill label={labels.all} active={!cat} onClick={() => setCat(null)} />
            {categories.map((c) => (
              <Pill key={c} label={labels.categories[c]} active={cat === c} onClick={() => setCat(c)} />
            ))}
          </HStack>
        )}

        {words.length > 0 && list.length > 0 && (
          <Text fontSize="sm" color="gray.600" role="status" mb={4} textAlign={{ base: 'left', md: 'center' }}>
            {labels.results.replace('{count}', String(list.length))}
          </Text>
        )}

      {list.length === 0 ? (
        <Stack role="status" align="center" textAlign="center" gap={3} p={{ base: 8, md: 12 }} rounded="xl" bg="white" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)">
          <Text fontWeight="bold" fontSize="lg" color="brand.700">
            {labels.noneTitle.replace('{q}', q.trim())}
          </Text>
          <Text color="gray.600" maxW="md">
            {labels.noneText}
          </Text>
          <Box asChild mt={2} px={6} py={3} rounded="full" bg="accent.500" color="white" fontWeight="bold" _hover={{ bg: 'accent.600' }}>
            <Link href="/services/other">{labels.noneCta}</Link>
          </Box>
        </Stack>
      ) : (
        <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap={5}>
          {list.map((s) => (
            <ServiceCard key={s.slug} s={s} locale={locale} labels={labels} />
          ))}
        </SimpleGrid>
      )}
      </Container>
    </>
  );
}

function ServiceCard({ s, locale, labels }: { s: PublicService; locale: 'fr' | 'en'; labels: CatalogLabels }) {
  const plans = [...s.plans].sort((a, b) => a.priceBif - b.priceBif);
  return (
    <Box
      asChild
      className="group"
      display="flex"
      flexDirection="column"
      gap={4}
      p={5}
      rounded="lg"
      bg="white"
      transition="transform .25s, box-shadow .25s"
      _hover={{ transform: 'translateY(-3px)', boxShadow: '0 12px 26px -14px rgba(12,88,86,0.35)' }}
    >
      <Link href={`/services/${s.slug}`}>
        <HStack gap={4} align="flex-start">
          <ServiceTile brand={s.brand} size={52} />
          <Stack gap={1} flex="1" minW={0}>
            <Text fontWeight="bold" fontSize="lg" color="brand.700" lineClamp={1}>
              {s.slug === 'other' ? labels.otherName : s.name}
            </Text>
            <Text fontSize="xs" fontWeight="semibold" color="accent.700" textTransform="uppercase" letterSpacing="0.06em">
              {labels.categories[s.category]}
            </Text>
          </Stack>
        </HStack>
        <Text color="gray.600" fontSize="sm" lineHeight="tall">
          {s.description[locale]}
        </Text>

        {/* every plan with its own price */}
        <Stack gap={1.5} flex="1" justify="flex-end">
          {plans.length ? (
            plans.map((p) => (
              <HStack key={p.id} justify="space-between" flexWrap="wrap" columnGap={3} rowGap={0.5} px={3} py={2} rounded="md" bg="brand.50">
                <Text fontSize="sm" fontWeight="semibold" color="brand.800">
                  {p.name}
                </Text>
                <Text fontSize="sm" color="gray.600" whiteSpace="nowrap">
                  <Box as="span" fontWeight="extrabold" color="brand.700">
                    {formatBif(p.priceBif, locale)}
                  </Box>
                  {labels.period[p.period] ? ` ${labels.period[p.period]}` : ''}
                </Text>
              </HStack>
            ))
          ) : (
            <Text fontSize="sm" fontWeight="bold" color="accent.700">
              {labels.quote}
            </Text>
          )}
        </Stack>

        <HStack justify="flex-end" pt={3} borderTopWidth="1px" borderColor="brand.50">
          <HStack gap={1} fontSize="sm" fontWeight="bold" color="accent.700" _groupHover={{ gap: 2 }} transition="gap .2s">
            <Text>{labels.order}</Text>
            <ArrowRight size={16} />
          </HStack>
        </HStack>
      </Link>
    </Box>
  );
}

function Pill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <chakra.button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      flexShrink={0}
      px={4}
      py={2}
      rounded="full"
      fontSize="sm"
      fontWeight="bold"
      whiteSpace="nowrap"
      cursor="pointer"
      borderWidth="1px"
      borderColor={active ? 'brand.600' : 'brand.100'}
      bg={active ? 'brand.600' : 'white'}
      color={active ? 'white' : 'brand.700'}
      _hover={active ? undefined : { bg: 'brand.50', borderColor: 'brand.200' }}
      transition="background .2s, border-color .2s"
    >
      {label}
    </chakra.button>
  );
}
