'use client';

/**
 * Services & prices: every service with its plans. Edit a plan's USD cost, margin and
 * minimum profit and see the customer price it gives at today's rate before saving;
 * switch services and plans on/off; mark services as featured.
 */
import { Badge, Box, Button, Flex, Grid, Heading, HStack, Input, InputGroup, Skeleton, Stack, Switch, Text } from '@chakra-ui/react';
import { ArrowRight, Check, ChevronDown, Eye, EyeOff, FileQuestion, Info, Package, Search, Star, Tag, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ServiceTile } from '@/components/public/ServiceTile';
import { adminApi, bif, errorText, usd } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

type Plan = {
  id: string;
  name: string;
  period: string;
  active: boolean;
  costUsd: number;
  marginPct: number | null;
  minProfitBif: number | null;
  priceBif: number;
  expectedCostBif: number;
  profitBif: number;
  minProfitApplied: boolean;
};
type Service = {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  category: string;
  featured: boolean;
  active: boolean;
  fieldCount: number;
  orderCount: number;
  plans: Plan[];
};
type Data = { rate: number; defaults: { marginPct: number; minProfitBif: number }; services: Service[] };
type Preview = { priceBif: number; expectedCostBif: number; profitBif: number; minProfitApplied: boolean };

const PERIOD: Record<string, string> = { MONTH: 'month', YEAR: 'year', WEEK: 'week', DAY: 'day', ONE_TIME: 'one time' };
const periodText = (p: string) => PERIOD[p] ?? p.toLowerCase().replace(/_/g, ' ');
const marginOf = (profit: number, price: number) => (price > 0 ? (profit / price) * 100 : 0);
const pctNum = (v: number) => `${+(v * 100).toFixed(2)}%`;
/** PRODUCTIVITY → Productivity (short codes like AI stay as they are) */
const catName = (c: string) => (c.length <= 2 ? c : c[0] + c.slice(1).toLowerCase().replace(/_/g, ' '));

function Panel(props: React.ComponentProps<typeof Box>) {
  return <Box bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" boxShadow="0 1px 2px rgba(4,32,30,0.04)" {...props} />;
}

export default function ServicesPage() {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(true);
  const [expandAll, setExpandAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminApi<Data>('/services')
        .then(setData)
        .catch((e) => setError(errorText(e))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => [...new Set(data?.services.map((s) => s.category) ?? [])].sort(), [data]);
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (
      data?.services.filter(
        (s) =>
          (!f || s.name.toLowerCase().includes(f) || s.plans.some((p) => p.name.toLowerCase().includes(f))) &&
          (!category || s.category === category) &&
          (showHidden || s.active),
      ) ?? []
    );
  }, [data, filter, category, showHidden]);

  if (error && !data) return <Text color="red.600">{error}</Text>;
  if (!data) return <Loading />;

  const all = data.services;
  const plans = all.flatMap((s) => (s.active ? s.plans.filter((p) => p.active) : []));
  const avgMargin = plans.length ? plans.reduce((t, p) => t + marginOf(p.profitBif, p.priceBif), 0) / plans.length : 0;

  return (
    <Box maxW="1150px">
      <Flex justify="space-between" align={{ base: 'start', md: 'end' }} mb="5" gap="3" direction={{ base: 'column', md: 'row' }}>
        <Box>
          <Heading size="2xl" fontWeight="800">
            Services & prices
          </Heading>
          <Text color="gray.600" fontSize="sm">
            Change a plan&apos;s cost or margin and see the new customer price before saving.
          </Text>
        </Box>
        <HStack gap="2" fontSize="xs" color="gray.600" wrap="wrap">
          <Chip>
            Rate today <b>{data.rate.toLocaleString('en-US', { maximumFractionDigits: 2 })} BIF/USD</b>
          </Chip>
          <Chip>
            Default margin <b>{pctNum(data.defaults.marginPct)}</b> · min profit <b>{bif(data.defaults.minProfitBif)}</b>
          </Chip>
          <Link href="/admin/settings" style={{ color: BRAND_TEAL, fontWeight: 600 }}>
            Change defaults
          </Link>
        </HStack>
      </Flex>

      <Grid
        templateColumns={{ base: 'none', md: 'repeat(4, 1fr)' }}
        gridAutoFlow={{ base: 'column', md: 'row' }}
        gridAutoColumns={{ base: '150px', md: 'auto' }}
        overflowX={{ base: 'auto', md: 'visible' }}
        pb={{ base: '1', md: '0' }}
        css={{ scrollbarWidth: 'none', scrollSnapType: 'x proximity', '& > *': { scrollSnapAlign: 'start' } }}
        gap={{ base: '3', md: '4' }}
        mb="5"
      >
        <Stat icon={Package} label="Services on the site" value={`${all.filter((s) => s.active).length}`} sub={`of ${all.length}`} />
        <Stat icon={Tag} label="Plans for sale" value={`${plans.length}`} sub={(() => {
            const q = all.filter((s) => s.plans.length === 0).length;
            return `${q} service${q === 1 ? '' : 's'} by quote`;
          })()} />
        <Stat icon={Star} label="Featured" value={`${all.filter((s) => s.featured).length}`} sub="shown first on the site" />
        <Stat icon={Check} label="Average margin" value={`${avgMargin.toFixed(1)}%`} sub="of the customer price" />
      </Grid>

      {/* toolbar */}
      <Flex gap="3" mb="4" align={{ base: 'stretch', md: 'center' }} direction={{ base: 'column', md: 'row' }}>
        <InputGroup startElement={<Search size={15} />} w={{ base: 'full', md: '280px' }}>
          <Input bg="white" placeholder="Search a service or plan" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </InputGroup>
        <HStack gap="1.5" flex="1" wrap="wrap">
          {[null, ...categories].map((c) => {
            const on = category === c;
            return (
              <Box
                as="button"
                key={c ?? 'all'}
                onClick={() => setCategory(c)}
                px="3"
                py="1.5"
                rounded="full"
                fontSize="sm"
                fontWeight="600"
                whiteSpace="nowrap"
                borderWidth="1px"
                borderColor={on ? BRAND_TEAL : 'gray.200'}
                bg={on ? BRAND_TEAL : 'white'}
                color={on ? 'white' : 'gray.700'}
                cursor="pointer"
              >
                {c ? catName(c) : 'All'}
              </Box>
            );
          })}
        </HStack>
        <HStack gap="1" flexShrink={0} justify={{ base: 'space-between', md: 'end' }}>
        <Button size="sm" variant="ghost" color="gray.600" onClick={() => setExpandAll(!expandAll)}>
          {expandAll ? 'Fold all' : 'Open all'}
        </Button>
        <Button size="sm" variant="ghost" color="gray.600" onClick={() => setShowHidden(!showHidden)}>
          {showHidden ? <EyeOff size={15} /> : <Eye size={15} />} {showHidden ? 'Hide hidden services' : 'Show hidden services'}
        </Button>
        </HStack>
      </Flex>

      {error && (
        <Box mb="4" px="4" py="3" rounded="lg" bg="red.50" color="red.700" fontSize="sm" role="alert">
          {error}
        </Box>
      )}

      <Stack gap="4">
        {shown.map((s) => (
          <ServiceCard key={s.id} service={s} defaults={data.defaults} onChanged={load} onError={setError} forceOpen={expandAll || filter.trim() !== ''} />
        ))}
        {shown.length === 0 && (
          <Panel p="8" textAlign="center" color="gray.500" fontSize="sm">
            No service matches.
          </Panel>
        )}
      </Stack>
    </Box>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <Box px="2.5" py="1" rounded="full" bg="white" borderWidth="1px" borderColor="gray.200" whiteSpace="nowrap">
      {children}
    </Box>
  );
}

function Stat({ icon: Icon, label, value, sub }: { icon: typeof Package; label: string; value: string; sub: string }) {
  return (
    <Panel p="4">
      <Flex justify="space-between" align="center" mb="2">
        <Text fontSize="sm" color="gray.600" fontWeight="500">
          {label}
        </Text>
        <Flex w="7" h="7" rounded="lg" align="center" justify="center" bg="teal.50" color={BRAND_TEAL}>
          <Icon size={14} />
        </Flex>
      </Flex>
      <Text fontSize="2xl" fontWeight="800" lineHeight="1.1">
        {value}
      </Text>
      <Text fontSize="xs" color="gray.500" mt="1">
        {sub}
      </Text>
    </Panel>
  );
}

/* ── One service ────────────────────────────────────────────────────────── */

function ServiceCard({
  service: s,
  defaults,
  onChanged,
  onError,
  forceOpen,
}: {
  service: Service;
  defaults: Data['defaults'];
  onChanged: () => void;
  onError: (e: string | null) => void;
  forceOpen: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(forceOpen);
  // "Open all" / a search opens every card; going back folds them again
  useEffect(() => setOpen(forceOpen), [forceOpen]);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    onError(null);
    try {
      await adminApi(`/services/${s.id}`, { method: 'PATCH', body });
      onChanged();
    } catch (e) {
      onError(`${s.name}: ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  }

  const from = s.plans.filter((p) => p.active).sort((a, b) => a.priceBif - b.priceBif)[0];

  return (
    <Panel overflow="hidden" opacity={s.active ? 1 : 0.75}>
      <Flex align="center" gap={{ base: '2', md: '4' }} px={{ base: '3', md: '5' }} py={{ base: '3', md: '4' }} wrap={{ base: 'nowrap', md: 'wrap' }} bg={s.active ? 'white' : 'gray.50'}>
        <Flex as="button" align="center" gap="3" flex="1" minW={{ base: '0', md: '220px' }} textAlign="start" onClick={() => setOpen(!open)} cursor="pointer" aria-expanded={open}>
          <ServiceTile brand={s.brand} size={40} />
          <Box minW="0">
            <HStack gap="2" wrap="wrap">
              <Text fontWeight="800" fontSize="md" lineClamp={1}>
                {s.name}
              </Text>
              <Badge variant="subtle" size="sm" display={{ base: 'none', md: 'inline-flex' }}>
                {catName(s.category)}
              </Badge>
              {!s.active && (
                <Badge colorPalette="gray" variant="solid" size="sm">
                  hidden from the site
                </Badge>
              )}
            </HStack>
            <Text fontSize="xs" color="gray.500" mt="0.5" lineClamp={{ base: 1, md: 'none' }}>
              {s.plans.length ? `${s.plans.length} plan${s.plans.length > 1 ? 's' : ''}` : 'Price on request (quote)'}
              {from ? ` · from ${bif(from.priceBif)}` : ''}
              <Box as="span" display={{ base: 'none', md: 'inline' }}>
                {' '}
                · {s.orderCount} order{s.orderCount === 1 ? '' : 's'} · {s.fieldCount} question{s.fieldCount === 1 ? '' : 's'} in the form
              </Box>
            </Text>
          </Box>
          <Box color="gray.400" transform={open ? 'rotate(180deg)' : undefined} transition="transform 0.15s" ms="auto">
            <ChevronDown size={18} />
          </Box>
        </Flex>
        <HStack gap={{ base: '1', md: '4' }} flexShrink={0}>
          <Box
            as="button"
            onClick={() => !busy && patch({ featured: !s.featured })}
            aria-pressed={s.featured}
            aria-label={s.featured ? 'Featured' : 'Feature'}
            title={s.featured ? 'Featured: shown first on the site. Click to remove.' : 'Feature it: show it first on the site'}
            display="flex"
            alignItems="center"
            gap="1.5"
            px="2.5"
            py="1.5"
            minH="9"
            rounded="lg"
            fontSize="sm"
            fontWeight="600"
            color={s.featured ? 'orange.600' : 'gray.500'}
            bg={s.featured ? 'orange.50' : 'transparent'}
            _hover={{ bg: s.featured ? 'orange.100' : 'gray.100' }}
            cursor={busy ? 'wait' : 'pointer'}
            aria-busy={busy}
          >
            <Star size={15} fill={s.featured ? 'currentColor' : 'none'} />
            <Box as="span" display={{ base: 'none', md: 'inline' }}>
              {s.featured ? 'Featured' : 'Feature'}
            </Box>
          </Box>
          <Switch.Root checked={s.active} onCheckedChange={(e) => patch({ active: e.checked })} disabled={busy} colorPalette="teal" size="md">
            <Switch.HiddenInput />
            <Switch.Control />
            {/* on phones the words are only read out (the switch speaks for itself) */}
            <Switch.Label fontSize="sm" fontWeight="600" color="gray.700" minW={{ base: '0', md: '70px' }} css={{ '@media (max-width: 47.99em)': { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } }}>
              {s.active ? 'On the site' : 'Hidden'}
            </Switch.Label>
          </Switch.Root>
        </HStack>
      </Flex>

      {open && (
        <Box borderTopWidth="1px" borderColor="gray.100">
          {s.plans.length === 0 ? (
            <Flex align="center" gap="3" px="5" py="4" fontSize="sm" color="gray.600">
              <FileQuestion size={16} />
              No fixed plans: customers describe what they need and you answer with a price on the order.
            </Flex>
          ) : (
            <>
              <Grid
                display={{ base: 'none', lg: 'grid' }}
                templateColumns={PLAN_COLUMNS}
                gap="4"
                px="5"
                py="2"
                bg="gray.50"
                fontSize="xs"
                fontWeight="600"
                color="gray.500"
                textTransform="uppercase"
                letterSpacing="0.04em"
              >
                <Text>Plan</Text>
                <Text>Our cost</Text>
                <Text>Margin</Text>
                <Text>Min. profit</Text>
                <Text textAlign="end">Customer pays</Text>
                <Text textAlign="end">We earn</Text>
                <Text textAlign="end">On sale</Text>
              </Grid>
              {s.plans.map((p) => (
                <PlanRow key={p.id} plan={p} defaults={defaults} serviceActive={s.active} onChanged={onChanged} onError={onError} />
              ))}
            </>
          )}
        </Box>
      )}
    </Panel>
  );
}

/* ── One plan: edit, live preview, save ─────────────────────────────────── */

const PLAN_COLUMNS = 'minmax(130px, 1.2fr) 120px 110px 140px minmax(130px, 1fr) minmax(120px, 1fr) 90px';

function PlanRow({
  plan: p,
  defaults,
  serviceActive,
  onChanged,
  onError,
}: {
  plan: Plan;
  defaults: Data['defaults'];
  serviceActive: boolean;
  onChanged: () => void;
  onError: (e: string | null) => void;
}) {
  const initial = useMemo(
    () => ({
      cost: String(p.costUsd),
      margin: p.marginPct === null ? '' : String(+(p.marginPct * 100).toFixed(4)),
      minProfit: p.minProfitBif === null ? '' : String(p.minProfitBif),
    }),
    [p],
  );
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setForm(initial), [initial]);

  const dirty = form.cost !== initial.cost || form.margin !== initial.margin || form.minProfit !== initial.minProfit;

  /** form → API values, or a message when something is not a valid number */
  const parsed = useMemo(() => {
    const num = (v: string) => Number(v.replace(',', '.').replace(/\s/g, ''));
    const cost = num(form.cost);
    const margin = form.margin.trim() === '' ? null : num(form.margin) / 100;
    const minProfit = form.minProfit.trim() === '' ? null : num(form.minProfit);
    if (!Number.isFinite(cost) || cost <= 0) return { error: 'The cost must be more than 0.' };
    if (margin !== null && (!Number.isFinite(margin) || margin < 0 || margin > 2)) return { error: 'The margin must be between 0 and 200%.' };
    if (minProfit !== null && (!Number.isInteger(minProfit) || minProfit < 0)) return { error: 'The minimum profit must be a whole number.' };
    return { body: { costUsd: cost, marginPct: margin, minProfitBif: minProfit } };
  }, [form]);

  // live preview while editing (waits for a pause in typing)
  const seq = useRef(0);
  useEffect(() => {
    if (!dirty) {
      setPreview(null);
      setProblem(null);
      return;
    }
    if ('error' in parsed) {
      setPreview(null);
      setProblem(parsed.error ?? null);
      return;
    }
    setProblem(null);
    const n = ++seq.current;
    const t = setTimeout(() => {
      adminApi<Preview>('/price-preview', { method: 'POST', body: parsed.body })
        .then((r) => n === seq.current && setPreview(r))
        .catch(() => n === seq.current && setPreview(null));
    }, 300);
    return () => clearTimeout(t);
  }, [dirty, parsed]);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    onError(null);
    try {
      await adminApi(`/plans/${encodeURIComponent(p.id)}`, { method: 'PATCH', body });
      onChanged();
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      onError(`${p.name}: ${errorText(e)}`);
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if ('error' in parsed) return setProblem(parsed.error ?? null);
    send(parsed.body);
  }

  const shownPrice = preview?.priceBif ?? p.priceBif;
  const shownProfit = preview?.profitBif ?? p.profitBif;
  const floor = preview ? preview.minProfitApplied : p.minProfitApplied;
  const priceChange = preview ? preview.priceBif - p.priceBif : 0;
  const onSale = p.active && serviceActive;

  const field = (key: keyof typeof form, opts: { prefix?: string; suffix?: string; placeholder?: string; label: string }) => (
    <Box>
      <Text display={{ base: 'block', lg: 'none' }} fontSize="xs" color="gray.500" mb="1">
        {opts.label}
      </Text>
      <InputGroup
        startElement={opts.prefix ? <Text fontSize="sm">{opts.prefix}</Text> : undefined}
        endElement={opts.suffix ? <Text fontSize="xs">{opts.suffix}</Text> : undefined}
      >
        <Input
          size="sm"
          bg={form[key] !== initial[key] ? 'orange.50' : 'white'}
          borderColor={form[key] !== initial[key] ? 'orange.300' : 'gray.200'}
          inputMode="decimal"
          placeholder={opts.placeholder}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && dirty) save();
            if (e.key === 'Escape') setForm(initial);
          }}
          aria-label={`${p.name}: ${opts.label}`}
        />
      </InputGroup>
    </Box>
  );

  return (
    <Box borderTopWidth="1px" borderColor="gray.100" bg={dirty ? 'orange.50/40' : undefined} opacity={p.active ? 1 : 0.6}>
      <Grid templateColumns={{ base: '1fr 1fr', md: 'repeat(3, 1fr)', lg: PLAN_COLUMNS }} gap="4" px="5" py="3" alignItems="center">
        <Box gridColumn={{ base: 'span 2', md: 'span 3', lg: 'auto' }}>
          <Text fontWeight="700" fontSize="sm">
            {p.name}
          </Text>
          <Text fontSize="xs" color="gray.500">
            per {periodText(p.period)}
          </Text>
        </Box>
        {field('cost', { prefix: '$', label: 'Our cost (USD)' })}
        {field('margin', { suffix: '%', placeholder: `${+(defaults.marginPct * 100).toFixed(2)}`, label: 'Margin' })}
        {field('minProfit', { suffix: 'BIF', placeholder: String(defaults.minProfitBif), label: 'Minimum profit' })}

        <Box textAlign={{ base: 'start', lg: 'end' }}>
          <Text display={{ base: 'block', lg: 'none' }} fontSize="xs" color="gray.500" mb="1">
            Customer pays
          </Text>
          <Text fontWeight="800" fontSize="md" fontVariantNumeric="tabular-nums" color={preview ? 'orange.700' : 'gray.900'}>
            {bif(shownPrice)}
          </Text>
          {preview && priceChange !== 0 ? (
            <Text fontSize="xs" color="gray.500" fontVariantNumeric="tabular-nums">
              <s>{bif(p.priceBif)}</s> {priceChange > 0 ? '+' : ''}
              {priceChange.toLocaleString('en-US')}
            </Text>
          ) : (
            <Text fontSize="xs" color="gray.500">
              {preview ? 'same price' : `cost ${usd(p.costUsd)} ≈ ${bif(p.expectedCostBif)}`}
            </Text>
          )}
        </Box>
        <Box textAlign={{ base: 'start', lg: 'end' }}>
          <Text display={{ base: 'block', lg: 'none' }} fontSize="xs" color="gray.500" mb="1">
            We earn
          </Text>
          <Text fontWeight="700" fontSize="sm" fontVariantNumeric="tabular-nums" color={shownProfit < 0 ? 'red.600' : 'green.700'}>
            {bif(shownProfit)}
          </Text>
          <HStack gap="1" justify={{ base: 'start', lg: 'end' }} fontSize="xs" color="gray.500">
            <Text>{marginOf(shownProfit, shownPrice).toFixed(1)}% of price</Text>
            {floor && (
              <Box title="The minimum profit is higher than the margin would give, so it sets the price." color="orange.600" display="inline-flex">
                <Info size={12} />
              </Box>
            )}
          </HStack>
        </Box>
        <Flex justify={{ base: 'start', lg: 'end' }} align="center" gap="2">
          <Switch.Root
            checked={p.active}
            onCheckedChange={(e) => send({ active: e.checked })}
            disabled={busy}
            colorPalette="teal"
            size="sm"
            title={!serviceActive ? 'The whole service is hidden from the site' : p.active ? 'For sale' : 'Not for sale'}
          >
            <Switch.HiddenInput />
            <Switch.Control />
            <Switch.Label display={{ base: 'inline', lg: 'none' }} fontSize="sm">
              {onSale ? 'For sale' : 'Off'}
            </Switch.Label>
          </Switch.Root>
        </Flex>
      </Grid>

      {(dirty || saved || problem) && (
        <Flex px="5" pb="3" gap="3" align="center" justify="space-between" wrap="wrap">
          <Text fontSize="xs" color={problem ? 'red.600' : saved ? 'green.700' : 'gray.600'}>
            {problem ??
              (saved
                ? '✓ Saved. The site uses the new price now.'
                : floor && preview
                  ? 'The minimum profit sets this price (the margin would give less). Enter to save, Esc to undo.'
                  : 'Preview at today’s rate. Enter to save, Esc to undo.')}
          </Text>
          {dirty && (
            <HStack gap="2">
              <Button size="xs" variant="ghost" onClick={() => setForm(initial)} disabled={busy}>
                <Undo2 size={13} /> Undo
              </Button>
              <Button size="xs" bg={BRAND_TEAL} color="white" loading={busy} onClick={save} disabled={!!problem}>
                Save new price <ArrowRight size={13} />
              </Button>
            </HStack>
          )}
        </Flex>
      )}
    </Box>
  );
}

function Loading() {
  return (
    <Box maxW="1150px">
      <Skeleton h="60px" mb="5" rounded="lg" />
      <Grid
        templateColumns={{ base: 'none', md: 'repeat(4, 1fr)' }}
        gridAutoFlow={{ base: 'column', md: 'row' }}
        gridAutoColumns={{ base: '150px', md: 'auto' }}
        overflowX={{ base: 'auto', md: 'visible' }}
        pb={{ base: '1', md: '0' }}
        css={{ scrollbarWidth: 'none', scrollSnapType: 'x proximity', '& > *': { scrollSnapAlign: 'start' } }}
        gap={{ base: '3', md: '4' }}
        mb="5"
      >
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} h="100px" rounded="xl" />
        ))}
      </Grid>
      <Stack gap="4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} h="160px" rounded="xl" />
        ))}
      </Stack>
    </Box>
  );
}
