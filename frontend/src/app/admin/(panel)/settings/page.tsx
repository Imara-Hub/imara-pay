'use client';

/**
 * Pricing settings, grouped by what they do. While editing, a worked example shows how one
 * price is built and how many plans on the site would change price, before anything is saved.
 * Percentages are typed as percents (3 = 3%) and stored as fractions (0.03).
 */
import { Box, Button, Flex, Grid, Heading, HStack, Input, InputGroup, Skeleton, Stack, Text } from '@chakra-ui/react';
import { ArrowRight, Calculator, Clock, Coins, type LucideIcon, ShieldCheck, TrendingUp, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { adminApi, bif, errorText, type Settings, when } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

type Key = 'defaultMarginPct' | 'defaultMinProfitBif' | 'feePct' | 'rateBufferPct' | 'roundingStep' | 'priceLockMinutes' | 'maxRateChangePct';
type Form = Record<Key, string>;
type Values = Record<Key, number>;

type FieldDef = { key: Key; label: string; help: string; unit: string; percent?: boolean; min: number; max: number; int?: boolean };
const GROUPS: { title: string; text: string; icon: LucideIcon; fields: FieldDef[] }[] = [
  {
    title: 'Your profit',
    text: 'Used by every plan that has no margin or minimum of its own.',
    icon: TrendingUp,
    fields: [
      { key: 'defaultMarginPct', label: 'Default margin', help: 'Profit on top of our cost.', unit: '%', percent: true, min: 0, max: 200 },
      { key: 'defaultMinProfitBif', label: 'Minimum profit per order', help: 'Used instead when the margin gives less (cheap plans).', unit: 'BIF', min: 0, max: 10_000_000, int: true },
    ],
  },
  {
    title: 'Costs and safety',
    text: 'What we add so a price still covers us when we buy.',
    icon: ShieldCheck,
    fields: [
      { key: 'feePct', label: 'Payment fees', help: 'Card / transfer fees we pay on the USD cost.', unit: '%', percent: true, min: 0, max: 50 },
      { key: 'rateBufferPct', label: 'Rate safety buffer', help: 'Extra on the exchange rate, in case it moves before we buy.', unit: '%', percent: true, min: 0, max: 50 },
      { key: 'roundingStep', label: 'Round prices up to', help: 'A multiple of this, e.g. 1000 → 38,250 becomes 39,000.', unit: 'BIF', min: 1, max: 10_000, int: true },
    ],
  },
  {
    title: 'Orders and exchange rate',
    text: 'How long prices hold and which Binance readings are trusted.',
    icon: Clock,
    fields: [
      { key: 'priceLockMinutes', label: 'Price lock', help: 'How long the price of a new order stays guaranteed.', unit: 'min', min: 5, max: 1440, int: true },
      { key: 'maxRateChangePct', label: 'Max rate jump', help: 'A Binance rate further than this from the last good one is refused (you get an alert).', unit: '%', percent: true, min: 1, max: 50 },
    ],
  },
];
const FIELDS = GROUPS.flatMap((g) => g.fields);

type Plan = { costUsd: number; marginPct: number | null; minProfitBif: number | null; active: boolean };
type ServicesData = { rate: number; services: { active: boolean; plans: Plan[] }[] };

const toPct = (n: number) => String(+(n * 100).toFixed(4));
const parseNum = (v: string) => Number(v.replace(',', '.').replace(/\s/g, ''));

/** Same rule as the backend (lib/pricing.ts computePrice). */
function priceOf(costUsd: number, marginPct: number | null, minProfitBif: number | null, rate: number, v: Values) {
  const fees = costUsd * v.feePct;
  const rateUsed = rate * (1 + v.rateBufferPct);
  const costBif = (costUsd + fees) * rateUsed;
  const margin = marginPct ?? v.defaultMarginPct;
  const minProfit = minProfitBif ?? v.defaultMinProfitBif;
  const profit = Math.max(costBif * margin, minProfit);
  const final = Math.ceil((costBif + profit) / v.roundingStep - 1e-9) * v.roundingStep;
  return { fees, rateUsed, costBif, profit, usedMin: costBif * margin < minProfit, beforeRound: costBif + profit, final };
}

function Panel(props: React.ComponentProps<typeof Box>) {
  return <Box bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" boxShadow="0 1px 2px rgba(4,32,30,0.04)" {...props} />;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [initial, setInitial] = useState<Form | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [market, setMarket] = useState<ServicesData | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function fill(s: Settings) {
    const f: Form = {
      feePct: toPct(s.pricing.feePct),
      rateBufferPct: toPct(s.pricing.rateBufferPct),
      defaultMarginPct: toPct(s.pricing.defaultMarginPct),
      maxRateChangePct: toPct(s.maxRateChangePct),
      roundingStep: String(s.pricing.roundingStep),
      defaultMinProfitBif: String(s.pricing.defaultMinProfitBif),
      priceLockMinutes: String(s.priceLockMinutes),
    };
    setSettings(s);
    setInitial(f);
    setForm(f);
  }

  useEffect(() => {
    adminApi<Settings>('/settings')
      .then(fill)
      .catch((e) => setMsg({ ok: false, text: errorText(e) }));
    adminApi<ServicesData>('/services')
      .then(setMarket)
      .catch(() => setMarket(null));
  }, []);

  /** per-field problem, and the values ready for the API (fractions for percents) */
  const check = useMemo(() => {
    if (!form) return null;
    const problems: Partial<Record<Key, string>> = {};
    const values = {} as Values;
    for (const f of FIELDS) {
      const n = parseNum(form[f.key]);
      if (form[f.key].trim() === '' || !Number.isFinite(n)) problems[f.key] = 'Enter a number.';
      else if (f.int && !Number.isInteger(n)) problems[f.key] = 'Use a whole number.';
      else if (n < f.min || n > f.max) problems[f.key] = `Between ${f.min.toLocaleString('en-US')} and ${f.max.toLocaleString('en-US')} ${f.unit}.`;
      values[f.key] = f.percent ? n / 100 : n;
    }
    return { problems, values, ok: Object.keys(problems).length === 0 };
  }, [form]);

  const savedValues = useMemo(() => {
    if (!initial) return null;
    return Object.fromEntries(FIELDS.map((f) => [f.key, f.percent ? parseNum(initial[f.key]) / 100 : parseNum(initial[f.key])])) as Values;
  }, [initial]);

  /** what the preview uses: the new value of every valid field, the saved one for a field with a problem */
  const preview = useMemo(
    () =>
      check && savedValues ? (Object.fromEntries(FIELDS.map((f) => [f.key, check.problems[f.key] ? savedValues[f.key] : check.values[f.key]])) as Values) : null,
    [check, savedValues],
  );

  const changed = form && initial ? FIELDS.filter((f) => form[f.key] !== initial[f.key]).map((f) => f.key) : [];
  const dirty = changed.length > 0;

  // don't lose unsaved changes by closing the tab
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [dirty]);

  async function save() {
    if (!check?.ok || !settings) return;
    setBusy(true);
    setMsg(null);
    try {
      fill(await adminApi<Settings>('/settings', { method: 'PUT', body: { ...check.values, rateOverrideBif: settings.rateOverrideBif } }));
      setMsg({ ok: true, text: 'Saved. Prices on the site use the new settings now.' });
      setTimeout(() => setMsg(null), 4000);
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  if (!form || !initial || !settings || !check || !savedValues || !preview)
    return msg ? <Text color="red.600">{msg.text}</Text> : <Loading />;

  return (
    <Box maxW="1150px" pb={dirty ? '24' : '0'}>
      <Flex justify="space-between" align={{ base: 'start', md: 'end' }} mb="5" gap="3" direction={{ base: 'column', md: 'row' }}>
        <Box>
          <Heading size="2xl" fontWeight="800">
            Settings
          </Heading>
          <Text color="gray.600" fontSize="sm">
            How every price on the site is calculated. Last change: {when(settings.updatedAt)}.
          </Text>
        </Box>
        <HStack gap="4" fontSize="sm" fontWeight="600">
          <Link href="/admin/services" style={{ color: BRAND_TEAL }}>
            Prices per plan →
          </Link>
          <Link href="/admin/rates" style={{ color: BRAND_TEAL }}>
            Exchange rate →
          </Link>
        </HStack>
      </Flex>

      <Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 380px' }} gap="5" alignItems="start">
        <Stack gap="5">
          {GROUPS.map((g) => (
            <Panel key={g.title} p="5">
              <Flex gap="3" align="center" mb="4">
                <Flex w="9" h="9" rounded="lg" align="center" justify="center" bg="teal.50" color={BRAND_TEAL} flexShrink={0}>
                  <g.icon size={17} />
                </Flex>
                <Box>
                  <Text fontWeight="800">{g.title}</Text>
                  <Text fontSize="xs" color="gray.500">
                    {g.text}
                  </Text>
                </Box>
              </Flex>
              <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap="5">
                {g.fields.map((f) => {
                  const isChanged = form[f.key] !== initial[f.key];
                  const problem = check.problems[f.key];
                  return (
                    <Box key={f.key}>
                      <Flex justify="space-between" align="baseline" mb="1.5">
                        <Text asChild fontSize="sm" fontWeight="600" color="gray.800">
                          <label htmlFor={`f-${f.key}`}>{f.label}</label>
                        </Text>
                        {isChanged && (
                          <Text fontSize="xs" color="orange.700">
                            was {Number(parseNum(initial[f.key])).toLocaleString('en-US')} {f.unit}
                          </Text>
                        )}
                      </Flex>
                      <InputGroup endElement={<Text fontSize="xs" color="gray.500">{f.unit}</Text>}>
                        <Input
                          id={`f-${f.key}`}
                          inputMode="decimal"
                          value={form[f.key]}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && dirty && save()}
                          bg={isChanged ? 'orange.50' : 'white'}
                          borderColor={problem ? 'red.400' : isChanged ? 'orange.300' : 'gray.200'}
                          aria-invalid={!!problem}
                        />
                      </InputGroup>
                      <Text fontSize="xs" mt="1.5" color={problem ? 'red.600' : 'gray.500'}>
                        {problem ?? f.help}
                      </Text>
                    </Box>
                  );
                })}
              </Grid>
            </Panel>
          ))}
          <Text fontSize="xs" color="gray.500">
            A plan with its own margin or minimum profit (set on Services & prices) keeps it; the defaults only fill the empty ones. The manual exchange
            rate is on the Exchange rate page.
          </Text>
        </Stack>

        <Box position={{ lg: 'sticky' }} top={{ lg: '6' }}>
          {market ? (
            <Example rate={market.rate} saved={savedValues} next={preview} dirty={dirty} />
          ) : (
            <Skeleton h="420px" rounded="xl" />
          )}
          {market && dirty && <Impact data={market} saved={savedValues} next={preview} />}
        </Box>
      </Grid>

      {/* save bar */}
      {(dirty || msg) && (
        <Box position="fixed" bottom="4" left={{ base: '4', md: 'auto' }} right="4" zIndex="10" maxW="640px" ms="auto">
          <Flex
            bg="gray.900"
            color="white"
            rounded="xl"
            px="4"
            py="3"
            gap="3"
            align="center"
            justify="space-between"
            boxShadow="0 10px 30px rgba(4,32,30,0.25)"
            wrap="wrap"
          >
            <Text fontSize="sm" color={msg ? (msg.ok ? 'green.200' : 'red.200') : 'whiteAlpha.900'}>
              {msg?.text ??
                (check.ok
                  ? `${changed.length} unsaved change${changed.length > 1 ? 's' : ''}. Prices change when you save.`
                  : 'Fix the highlighted field before saving.')}
            </Text>
            {dirty && (
              <HStack gap="2">
                <Button size="sm" variant="ghost" color="white" _hover={{ bg: 'whiteAlpha.200' }} onClick={() => setForm(initial)} disabled={busy}>
                  <Undo2 size={14} /> Discard
                </Button>
                <Button size="sm" bg="white" color="gray.900" _hover={{ bg: 'gray.100' }} onClick={save} loading={busy} disabled={!check.ok}>
                  Save settings
                </Button>
              </HStack>
            )}
          </Flex>
        </Box>
      )}
    </Box>
  );
}

/* ── Worked example: how one price is built ─────────────────────────────── */

function Example({ rate, saved, next, dirty }: { rate: number; saved: Values; next: Values; dirty: boolean }) {
  const [cost, setCost] = useState('10');
  const usd = Math.max(parseNum(cost) || 0, 0);
  const a = priceOf(usd || 0.01, null, null, rate, saved);
  const b = priceOf(usd || 0.01, null, null, rate, next);
  const n = (x: number) => Math.round(x).toLocaleString('en-US');
  const rows: [string, string, string?][] = [
    [`Cost $${usd.toFixed(2)} + fees ${+(next.feePct * 100).toFixed(2)}%`, `$${(usd + b.fees).toFixed(2)}`],
    [`× rate ${n(rate)} + buffer ${+(next.rateBufferPct * 100).toFixed(2)}%`, `× ${n(b.rateUsed)}`],
    ['= our cost', `${n(b.costBif)} BIF`],
    [b.usedMin ? '+ minimum profit (margin gives less)' : `+ margin ${+(next.defaultMarginPct * 100).toFixed(2)}%`, `${n(b.profit)} BIF`],
    [`Rounded up to ${n(next.roundingStep)}`, `+${n(b.final - b.beforeRound)} BIF`],
  ];
  const diff = b.final - a.final;

  return (
    <Panel p="5">
      <Flex gap="3" align="center" mb="4">
        <Flex w="9" h="9" rounded="lg" align="center" justify="center" bg="orange.50" color="orange.600" flexShrink={0}>
          <Calculator size={17} />
        </Flex>
        <Box>
          <Text fontWeight="800">How a price is built</Text>
          <Text fontSize="xs" color="gray.500">
            Example plan using the defaults, at today&apos;s rate
          </Text>
        </Box>
      </Flex>
      <HStack gap="2" mb="4">
        <Text fontSize="sm" color="gray.600" flexShrink={0}>
          Plan costing
        </Text>
        <InputGroup startElement={<Text fontSize="sm">$</Text>} maxW="110px">
          <Input size="sm" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} aria-label="Example cost in USD" />
        </InputGroup>
        {[5, 10, 20].map((v) => (
          <Button key={v} size="xs" variant={String(v) === cost ? 'solid' : 'outline'} onClick={() => setCost(String(v))} colorPalette="teal">
            ${v}
          </Button>
        ))}
      </HStack>
      <Stack gap="0" fontSize="sm">
        {rows.map(([label, value], i) => (
          <Flex key={i} justify="space-between" gap="3" py="2" borderBottomWidth="1px" borderColor="gray.100" color={i === 2 ? 'gray.900' : 'gray.600'} fontWeight={i === 2 ? 600 : 400}>
            <Text>{label}</Text>
            <Text fontVariantNumeric="tabular-nums" whiteSpace="nowrap">
              {value}
            </Text>
          </Flex>
        ))}
      </Stack>
      <Flex justify="space-between" align="end" mt="4" p="3" rounded="lg" bg={dirty && diff !== 0 ? 'orange.50' : 'gray.50'}>
        <Box>
          <Text fontSize="xs" color="gray.500">
            Customer pays
          </Text>
          <Text fontSize="2xl" fontWeight="800" lineHeight="1.1" fontVariantNumeric="tabular-nums">
            {bif(b.final)}
          </Text>
        </Box>
        <Box textAlign="end" fontSize="xs" color="gray.600">
          {dirty && diff !== 0 ? (
            <>
              <Text as="s">{bif(a.final)}</Text>
              <Text fontWeight="700" color={diff > 0 ? 'orange.700' : 'green.700'}>
                {diff > 0 ? '+' : ''}
                {n(diff)} BIF
              </Text>
            </>
          ) : (
            <Text>
              We earn <b>{bif(b.final - Math.ceil(b.costBif - 1e-9))}</b>
            </Text>
          )}
        </Box>
      </Flex>
    </Panel>
  );
}

/* ── What saving would do to the plans on the site ─────────────────────── */

function Impact({ data, saved, next }: { data: ServicesData; saved: Values; next: Values }) {
  const plans = data.services.filter((s) => s.active).flatMap((s) => s.plans.filter((p) => p.active));
  let up = 0;
  let down = 0;
  let sumPct = 0;
  for (const p of plans) {
    const a = priceOf(p.costUsd, p.marginPct, p.minProfitBif, data.rate, saved).final;
    const b = priceOf(p.costUsd, p.marginPct, p.minProfitBif, data.rate, next).final;
    if (b > a) up++;
    if (b < a) down++;
    sumPct += a > 0 ? (b - a) / a : 0;
  }
  const avg = plans.length ? (sumPct / plans.length) * 100 : 0;
  return (
    <Panel p="4" mt="4">
      <Flex gap="3" align="start">
        <Box color="orange.600" pt="0.5">
          <Coins size={17} />
        </Box>
        <Box fontSize="sm">
          {up + down === 0 ? (
            <Text color="gray.700">No price on the site changes with these values.</Text>
          ) : (
            <>
              <Text fontWeight="700" color="gray.900">
                {up + down} of {plans.length} plans change price
              </Text>
              <Text color="gray.600" mt="0.5">
                {up > 0 && `${up} go up`}
                {up > 0 && down > 0 && ', '}
                {down > 0 && `${down} go down`} · on average {avg > 0 ? '+' : ''}
                {avg.toFixed(1)}%
              </Text>
            </>
          )}
          <Link href="/admin/services" style={{ color: BRAND_TEAL, fontWeight: 600, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 6 }}>
            See every plan&apos;s price <ArrowRight size={12} />
          </Link>
        </Box>
      </Flex>
    </Panel>
  );
}

function Loading() {
  return (
    <Box maxW="1150px">
      <Skeleton h="56px" mb="5" rounded="lg" />
      <Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 380px' }} gap="5">
        <Stack gap="5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} h="190px" rounded="xl" />
          ))}
        </Stack>
        <Skeleton h="420px" rounded="xl" />
      </Grid>
    </Box>
  );
}
