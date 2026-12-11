'use client';

/**
 * Dashboard: what needs doing now, how the last 30 days went (owners see money),
 * best-selling services, payment methods and the latest orders.
 */
import { Box, type BoxProps, Button, Flex, Grid, Heading, HStack, Skeleton, Stack, Text } from '@chakra-ui/react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileQuestion,
  type LucideIcon,
  Minus,
  PackageCheck,
  RefreshCw,
  Wallet,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { PaymentLogo } from '@/components/public/PaymentLogo';
import { ServiceTile } from '@/components/public/ServiceTile';
import { adminApi, bif, errorText, methodLabel, type OrderStatus, STATUS_COLOR, STATUS_LABEL, when } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

/* chart colours (checked for colour-blind separation and contrast on white) */
const SERIES = '#12968A';
const SERIES_2 = '#E07800';

type Row = { code: string; status: OrderStatus; service: string; brand: string | null; plan: string | null; priceBif: number | null; createdAt: string; expiresAt: string | null };
type Totals = { orders: number; sold: number; salesBif?: number; profitBif?: number };
type Dashboard = {
  owner: boolean;
  todo: Record<'paymentSent' | 'toActivate' | 'quotes' | 'endingSoon', { count: number; orders: Row[] }>;
  days: { day: string; orders: number; sold: number; salesBif?: number; profitBif?: number }[];
  totals: { current: Totals; previous: Totals };
  services: { name: string; brand: string | null; orders: number; salesBif?: number }[];
  methods: { method: string; count: number }[];
  recent: Row[];
};

export default function DashboardPage() {
  const me = useAdmin();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi<Dashboard>('/dashboard')
      .then(setData)
      .catch((e) => setError(errorText(e)))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const name = me.email.split('@')[0].split(/[._-]/)[0];
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Africa/Bujumbura' }).format(new Date()));
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const today = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Bujumbura' }).format(new Date());

  return (
    <Box maxW="1280px">
      <Flex justify="space-between" align="end" mb={{ base: '4', md: '6' }} gap="3">
        <Box>
          <Text fontSize="sm" color="gray.500" mb="1">
            {today}
          </Text>
          <Heading size={{ base: 'xl', md: '2xl' }} fontWeight="800" letterSpacing="-0.02em">
            {greeting}, {name.charAt(0).toUpperCase() + name.slice(1)}
          </Heading>
        </Box>
        <HStack>
          <Button variant="outline" bg="white" size="sm" onClick={load} loading={loading} aria-label="Refresh">
            <RefreshCw size={15} />
          </Button>
          <Box display={{ base: "none", md: "block" }}>
          <Link href="/admin/orders">
            <Button size="sm" bg={BRAND_TEAL} color="white" _hover={{ bg: '#0a4846' }}>
              All orders <ArrowRight size={15} />
            </Button>
          </Link>
          </Box>
        </HStack>
      </Flex>

      {error && (
        <Text color="red.600" mb="4">
          {error}
        </Text>
      )}
      {!data ? <Loading /> : <Body data={data} />}
    </Box>
  );
}

function Body({ data }: { data: Dashboard }) {
  const { owner, totals, todo } = data;
  const waiting = todo.paymentSent.count + todo.toActivate.count + todo.quotes.count;

  return (
    <Stack gap={{ base: '4', md: '5' }}>
      {/* phones and tablets: what needs doing comes first; big screens show it beside the chart */}
      <Box display={{ base: 'block', xl: 'none' }}>
        <TodoCard todo={todo} />
      </Box>

      {/* ── 30-day numbers ─────────────────────────────────── */}
      <Grid templateColumns={{ base: 'repeat(2, 1fr)', lg: `repeat(${owner ? 4 : 3}, 1fr)` }} gap={{ base: '3', md: '4' }}>
        <Kpi icon={ClipboardList} label="Orders" value={String(totals.current.orders)} now={totals.current.orders} before={totals.previous.orders} />
        <Kpi icon={PackageCheck} label="Paid orders" value={String(totals.current.sold)} now={totals.current.sold} before={totals.previous.sold} />
        {owner ? (
          <>
            <Kpi icon={Wallet} label="Sales" value={bif(totals.current.salesBif)} now={totals.current.salesBif ?? 0} before={totals.previous.salesBif ?? 0} />
            <Kpi icon={Zap} label="Profit" value={bif(totals.current.profitBif)} now={totals.current.profitBif ?? 0} before={totals.previous.profitBif ?? 0} accent />
          </>
        ) : (
          <Kpi icon={Zap} label="Waiting for you" value={String(waiting)} hint="payments, activations, quotes" />
        )}
      </Grid>

      {/* ── chart + to-do ─────────────────────────────────── */}
      <Grid templateColumns={{ base: '1fr', xl: 'minmax(0, 1fr) 380px' }} gap="5" alignItems="stretch">
        <DailyChart days={data.days} owner={owner} />
        <Box display={{ base: 'none', xl: 'block' }} minW="0">
          <TodoCard todo={todo} />
        </Box>
      </Grid>

      {/* ── services, methods, recent ─────────────────────── */}
      <Grid templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) minmax(0, 1.15fr)' }} gap="5" alignItems="stretch">
        {/* the two short cards stacked, beside the taller list */}
        <Flex direction="column" gap="5" minW="0">
          <TopServices services={data.services} owner={owner} />
          <Methods methods={data.methods} />
        </Flex>
        <Recent rows={data.recent} />
      </Grid>
    </Stack>
  );
}

/** White rounded panel (accepts style props, unlike the shared Card). */
function Panel(props: BoxProps) {
  return <Box display="flex" flexDirection="column" minW="0" bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" boxShadow="0 1px 2px rgba(4,32,30,0.04)" {...props} />;
}

/* ── KPI tile ───────────────────────────────────────────────────────────── */

function Kpi({ icon: Icon, label, value, now, before, hint, accent }: { icon: LucideIcon; label: string; value: string; now?: number; before?: number; hint?: string; accent?: boolean }) {
  return (
    <Panel p={{ base: '4', md: '5' }} position="relative" overflow="hidden">
      {accent && <Box position="absolute" inset="0" pointerEvents="none" style={{ background: 'radial-gradient(120% 80% at 100% 0%, rgba(224,120,0,0.10), transparent 60%)' }} />}
      <Flex justify="space-between" align="center" mb="3">
        <Text fontSize="sm" color="gray.600" fontWeight="500">
          {label}
        </Text>
        <Flex w="8" h="8" rounded="lg" align="center" justify="center" bg={accent ? 'orange.50' : 'teal.50'} color={accent ? 'orange.600' : BRAND_TEAL}>
          <Icon size={16} />
        </Flex>
      </Flex>
      <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" letterSpacing="-0.02em" lineHeight="1.1" color="gray.900">
        {value}
      </Text>
      <Box mt="2" fontSize="xs" color="gray.500">
        {now !== undefined && before !== undefined ? <Trend now={now} before={before} /> : hint}
      </Box>
    </Panel>
  );
}

/** Change vs the 30 days before: arrow + sign + word, so it never relies on colour alone. */
function Trend({ now, before }: { now: number; before: number }) {
  if (before === 0 && now === 0) return <Text as="span">No change · last 30 days</Text>;
  if (before === 0)
    return (
      <HStack as="span" gap="1" color="green.700" fontWeight="600" display="inline-flex">
        <ArrowUpRight size={13} /> New · <Text as="span" color="gray.500" fontWeight="400">last 30 days</Text>
      </HStack>
    );
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  const Icon = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus;
  const color = pct > 0 ? 'green.700' : pct < 0 ? 'red.600' : 'gray.600';
  return (
    <HStack as="span" gap="1" display="inline-flex">
      <HStack as="span" gap="0.5" color={color} fontWeight="700">
        <Icon size={13} />
        {pct > 0 ? '+' : ''}
        {pct}%
      </HStack>
      <Text as="span">vs previous 30 days</Text>
    </HStack>
  );
}

/* ── Daily bar chart ────────────────────────────────────────────────────── */

type Measure = 'salesBif' | 'profitBif' | 'orders';
const MEASURES: { key: Measure; label: string; money: boolean }[] = [
  { key: 'salesBif', label: 'Sales', money: true },
  { key: 'profitBif', label: 'Profit', money: true },
  { key: 'orders', label: 'Orders', money: false },
];

const compact = (n: number) =>
  Math.abs(n) >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${+(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : String(n);
const dayLabel = (d: string, long = false) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', long ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });

/** Round the top of the scale up to 1, 2 or 5 × a power of ten. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

function DailyChart({ days, owner }: { days: Dashboard['days']; owner: boolean }) {
  const options = owner ? MEASURES : MEASURES.filter((m) => !m.money);
  const [measure, setMeasure] = useState<Measure>(options[0].key);
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const m = MEASURES.find((x) => x.key === measure)!;
  const values = days.map((d) => d[measure] ?? 0);
  const total = values.reduce((a, b) => a + b, 0);
  const min = Math.min(0, ...values);
  const max = niceMax(Math.max(...values, 0));
  const range = max - min || 1;
  const ticks = [max, max / 2, 0];
  const fmt = (v: number) => (m.money ? bif(v) : String(v));
  const empty = values.every((v) => v === 0);

  return (
    <Panel p="5">
      <Flex justify="space-between" align={{ base: 'start', sm: 'center' }} gap="3" mb="5" direction={{ base: 'column', sm: 'row' }}>
        <Box>
          <Text fontSize="sm" color="gray.600" fontWeight="500">
            Last 30 days · {m.label.toLowerCase()}
          </Text>
          <Text fontSize="2xl" fontWeight="800" letterSpacing="-0.02em">
            {fmt(total)}
          </Text>
        </Box>
        {options.length > 1 && (
          <HStack gap="1" p="1" bg="gray.100" rounded="lg" role="tablist" aria-label="What the chart shows">
            {options.map((o) => (
              <Box
                as="button"
                key={o.key}
                role="tab"
                aria-selected={measure === o.key}
                onClick={() => setMeasure(o.key)}
                px="3"
                py="1"
                rounded="md"
                fontSize="sm"
                fontWeight="600"
                bg={measure === o.key ? 'white' : 'transparent'}
                color={measure === o.key ? 'gray.900' : 'gray.600'}
                boxShadow={measure === o.key ? 'sm' : undefined}
                cursor="pointer"
              >
                {o.label}
              </Box>
            ))}
          </HStack>
        )}
      </Flex>

      {table ? (
        <Box maxH="260px" overflowY="auto" fontSize="sm">
          {days
            .slice()
            .reverse()
            .map((d) => (
              <Flex key={d.day} justify="space-between" py="1.5" borderBottomWidth="1px" borderColor="gray.100">
                <Text color="gray.600">{dayLabel(d.day, true)}</Text>
                <Text fontWeight="600">{fmt(d[measure] ?? 0)}</Text>
              </Flex>
            ))}
        </Box>
      ) : (
        <Flex gap="3" flex="1" minH="240px">
          {/* y axis labels */}
          <Flex direction="column" justify="space-between" pb="6" fontSize="xs" color="gray.500" textAlign="end" minW="9">
            {ticks.map((t) => (
              <Text key={t} lineHeight="1" transform="translateY(-50%)" _first={{ transform: 'none' }} _last={{ transform: 'translateY(-100%)' }}>
                {empty ? (t === 0 ? 0 : '') : m.money ? compact(t) : t % 1 === 0 ? t : ''}
              </Text>
            ))}
          </Flex>
          <Box flex="1" position="relative" minW="0">
            {/* grid */}
            <Box position="absolute" left="0" right="0" top="0" bottom="6">
              {[0, 50, 100].map((p) => (
                <Box key={p} position="absolute" left="0" right="0" top={`${p}%`} h="1px" bg={p === 100 ? 'gray.300' : 'gray.100'} />
              ))}
            </Box>
            {empty && (
              <Flex position="absolute" left="0" right="0" top="0" bottom="6" align="center" justify="center" zIndex={1} pointerEvents="none">
                <Text fontSize="sm" color="gray.500" bg="white" px="3">
                  {m.key === 'orders' ? 'No orders in the last 30 days yet.' : `No ${m.label.toLowerCase()} in the last 30 days yet: only paid orders with a price count.`}
                </Text>
              </Flex>
            )}
            {/* bars */}
            <Flex position="absolute" left="0" right="0" top="0" bottom="6" align="stretch" onMouseLeave={() => setHover(null)}>
              {days.map((d, i) => {
                const v = values[i];
                const h = (Math.max(v, 0) / range) * 100;
                const on = hover === i;
                return (
                  <Flex
                    key={d.day}
                    data-day={d.day}
                    flex="1"
                    minW="0"
                    justify="center"
                    align="end"
                    px="1px"
                    position="relative"
                    cursor="default"
                    onMouseEnter={() => setHover(i)}
                    bg={on ? 'rgba(18,150,138,0.06)' : undefined}
                  >
                    <Box
                      w="full"
                      maxW="24px"
                      h={`${h}%`}
                      minH={v > 0 ? '3px' : '0'}
                      roundedTop="4px"
                      style={{ background: SERIES, opacity: hover === null || on ? 1 : 0.55 }}
                      transition="opacity 0.12s"
                    />
                    {on && (
                      <Box
                        position="absolute"
                        bottom={`calc(${Math.min(h, 80)}% + 10px)`}
                        left="50%"
                        transform={`translateX(${i < 4 ? '-15%' : i > days.length - 5 ? '-85%' : '-50%'})`}
                        bg="gray.900"
                        color="white"
                        rounded="lg"
                        px="3"
                        py="2"
                        fontSize="xs"
                        whiteSpace="nowrap"
                        boxShadow="lg"
                        zIndex={2}
                        pointerEvents="none"
                      >
                        <Text fontWeight="700" mb="0.5">
                          {dayLabel(d.day, true)}
                        </Text>
                        <Text>
                          {d.orders} order{d.orders === 1 ? '' : 's'} · {d.sold} paid
                        </Text>
                        {owner && (
                          <Text>
                            {bif(d.salesBif ?? 0)} sales · {bif(d.profitBif ?? 0)} profit
                          </Text>
                        )}
                      </Box>
                    )}
                  </Flex>
                );
              })}
            </Flex>
            {/* x labels: every 7th day + today */}
            <Flex position="absolute" left="0" right="0" bottom="0" h="5">
              {days.map((d, i) => (
                <Box key={d.day} flex="1" minW="0" position="relative">
                  {(i % 7 === 1 || i === days.length - 1) && (
                    <Text position="absolute" left="50%" transform="translateX(-50%)" fontSize="xs" color="gray.500" whiteSpace="nowrap">
                      {i === days.length - 1 ? 'Today' : dayLabel(d.day)}
                    </Text>
                  )}
                </Box>
              ))}
            </Flex>
          </Box>
        </Flex>
      )}
      <Flex justify="space-between" align="center" mt="3">
        <Text fontSize="xs" color="gray.500">
          {m.key === 'orders' ? 'All new orders, by day (Bujumbura time).' : 'Paid orders only (paid, activating, activated), by day.'}
        </Text>
        <Button size="xs" variant="ghost" color="gray.600" onClick={() => setTable(!table)}>
          {table ? 'Show chart' : 'Show as table'}
        </Button>
      </Flex>
    </Panel>
  );
}

/* ── To-do ──────────────────────────────────────────────────────────────── */

const TODO_SHOWN = 3;
const TODO: { key: keyof Dashboard['todo']; title: string; empty: string; icon: LucideIcon; status: OrderStatus; tone: string }[] = [
  { key: 'paymentSent', title: 'Check the payment', empty: 'No payment to check.', icon: Wallet, status: 'PAYMENT_SUBMITTED', tone: 'orange' },
  { key: 'toActivate', title: 'Activate', empty: 'Nothing to activate.', icon: Zap, status: 'PAID', tone: 'blue' },
  { key: 'quotes', title: 'Answer quotes', empty: 'No quote waiting.', icon: FileQuestion, status: 'QUOTE_REQUESTED', tone: 'purple' },
  { key: 'endingSoon', title: 'Ending in 7 days', empty: 'No subscription ends soon.', icon: CalendarClock, status: 'ACTIVATED', tone: 'teal' },
];

function TodoCard({ todo }: { todo: Dashboard['todo'] }) {
  const total = todo.paymentSent.count + todo.toActivate.count + todo.quotes.count;
  return (
    <Panel p="5">
      <Flex justify="space-between" align="center" mb="4">
        <Box>
          <Heading size="md" fontWeight="800">
            Needs you
          </Heading>
          <Text fontSize="xs" color="gray.500">
            Oldest first
          </Text>
        </Box>
        {total > 0 ? (
          <Box px="2.5" py="1" rounded="full" bg="orange.50" color="orange.700" fontSize="xs" fontWeight="700">
            {total} waiting
          </Box>
        ) : (
          <HStack gap="1" color="green.700" fontSize="xs" fontWeight="700">
            <CheckCircle2 size={14} /> All done
          </HStack>
        )}
      </Flex>
      <Grid templateColumns={{ base: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: '1fr' }} columnGap="8" rowGap="4">
        {TODO.map(({ key, title, empty, icon: Icon, status, tone }) => {
          const group = todo[key];
          return (
            <Box key={key}>
              <Flex justify="space-between" align="center" mb="1.5">
                <HStack gap="2">
                  <Flex w="6" h="6" rounded="md" align="center" justify="center" bg={`${tone}.50`} color={`${tone}.600`}>
                    <Icon size={13} />
                  </Flex>
                  <Text fontSize="sm" fontWeight="700">
                    {title}
                  </Text>
                  <Text fontSize="sm" color="gray.500">
                    {group.count}
                  </Text>
                </HStack>
                {group.count > TODO_SHOWN && (
                  <Link href={`/admin/orders?status=${status}`} style={{ fontSize: 12, color: BRAND_TEAL, fontWeight: 600 }}>
                    See all
                  </Link>
                )}
              </Flex>
              {group.count === 0 ? (
                <Text fontSize="xs" color="gray.400" pl="8">
                  {empty}
                </Text>
              ) : (
                <Stack gap="0.5">
                  {group.orders.slice(0, TODO_SHOWN).map((o) => (
                    <OrderLine key={o.code} o={o} right={key === 'endingSoon' ? `ends ${when(o.expiresAt)}` : ago(o.createdAt)} />
                  ))}
                </Stack>
              )}
            </Box>
          );
        })}
      </Grid>
    </Panel>
  );
}

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 60) return `${Math.max(min, 1)} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

function OrderLine({ o, right }: { o: Row; right: ReactNode }) {
  return (
    <Link href={`/admin/orders/${o.code}`}>
      <Flex align="center" gap="3" px="2" py="1.5" rounded="lg" _hover={{ bg: 'gray.50' }}>
        <ServiceTile brand={o.brand} size={28} />
        <Box flex="1" minW="0">
          <Text fontSize="sm" fontWeight="600" truncate>
            {o.service}
            {o.plan ? ` ${o.plan}` : ''}
          </Text>
          <Text fontSize="xs" color="gray.500" fontFamily="mono">
            {o.code}
          </Text>
        </Box>
        <Text fontSize="xs" color="gray.500" whiteSpace="nowrap">
          {right}
        </Text>
      </Flex>
    </Link>
  );
}

/* ── Top services ───────────────────────────────────────────────────────── */

function TopServices({ services, owner }: { services: Dashboard['services']; owner: boolean }) {
  const max = Math.max(1, ...services.map((s) => s.orders));
  return (
    <Panel p="5">
      <Heading size="md" fontWeight="800" mb="1">
        Top services
      </Heading>
      <Text fontSize="xs" color="gray.500" mb="4">
        Orders in the last 30 days
      </Text>
      {services.length === 0 ? (
        <Text fontSize="sm" color="gray.500">
          No orders yet.
        </Text>
      ) : (
        <Stack gap="3.5">
          {services.map((s) => (
            <Flex key={s.name} align="center" gap="3">
              <ServiceTile brand={s.brand} size={30} />
              <Box flex="1" minW="0">
                <Flex justify="space-between" gap="2" mb="1">
                  <Text fontSize="sm" fontWeight="600" truncate>
                    {s.name}
                  </Text>
                  <Text fontSize="sm" fontWeight="700" whiteSpace="nowrap">
                    {s.orders}
                    {owner && s.salesBif ? (
                      <Text as="span" color="gray.500" fontWeight="500">
                        {' '}
                        · {compact(s.salesBif)} BIF
                      </Text>
                    ) : null}
                  </Text>
                </Flex>
                <Box h="6px" bg="gray.100" rounded="full" overflow="hidden">
                  <Box h="full" rounded="full" w={`${(s.orders / max) * 100}%`} style={{ background: SERIES }} />
                </Box>
              </Box>
            </Flex>
          ))}
        </Stack>
      )}
    </Panel>
  );
}

/* ── Payment methods ────────────────────────────────────────────────────── */

function Methods({ methods }: { methods: Dashboard['methods'] }) {
  const total = methods.reduce((a, m) => a + m.count, 0);
  const colorOf = (m: string) => (m === 'LUMICASH' ? SERIES : SERIES_2);
  return (
    <Panel p="5" flex="1">
      <Heading size="md" fontWeight="800" mb="1">
        Payment methods
      </Heading>
      <Text fontSize="xs" color="gray.500" mb="5">
        Share of orders, last 30 days
      </Text>
      {total === 0 ? (
        <Text fontSize="sm" color="gray.500">
          No orders yet.
        </Text>
      ) : (
        <>
          <Flex h="10px" gap="2px" mb="5" rounded="full" overflow="hidden">
            {methods.map((m) => (
              <Box key={m.method} h="full" w={`${(m.count / total) * 100}%`} style={{ background: colorOf(m.method) }} title={`${methodLabel(m.method)}: ${m.count}`} />
            ))}
          </Flex>
          <Stack gap="3">
            {methods.map((m) => (
              <Flex key={m.method} align="center" gap="3">
                <Box w="2.5" h="2.5" rounded="sm" flexShrink={0} style={{ background: colorOf(m.method) }} />
                {(m.method === 'LUMICASH' || m.method === 'ECOCASH') && <PaymentLogo method={m.method} size={26} />}
                <Text fontSize="sm" fontWeight="600" flex="1">
                  {methodLabel(m.method)}
                </Text>
                <Text fontSize="sm" fontWeight="700">
                  {Math.round((m.count / total) * 100)}%
                </Text>
                <Text fontSize="xs" color="gray.500" minW="14" textAlign="end">
                  {m.count} order{m.count === 1 ? '' : 's'}
                </Text>
              </Flex>
            ))}
          </Stack>
          <Text mt="auto" pt="5" fontSize="xs" color="gray.500">
            Based on {total} order{total === 1 ? '' : 's'}.
          </Text>
        </>
      )}
    </Panel>
  );
}

/* ── Latest orders ──────────────────────────────────────────────────────── */

function Recent({ rows }: { rows: Row[] }) {
  return (
    // two-column screens: full width under the other two cards
    <Panel p="5">
      <Heading size="md" fontWeight="800" mb="3">
        Latest orders
      </Heading>
      {rows.length === 0 ? (
        <Text fontSize="sm" color="gray.500">
          No orders yet.
        </Text>
      ) : (
        <Stack gap="0.5">
          {rows.map((o) => (
            <OrderLine
              key={o.code}
              o={o}
              right={
                <Box as="span" px="2" py="0.5" rounded="full" fontSize="2xs" fontWeight="600" bg={`${STATUS_COLOR[o.status]}.50`} color={`${STATUS_COLOR[o.status]}.700`}>
                  {STATUS_LABEL[o.status]}
                </Box>
              }
            />
          ))}
        </Stack>
      )}
      <Flex mt="auto" pt="4" justify="space-between" align="center" fontSize="xs" color="gray.500">
        <Text>The 6 newest orders</Text>
        <Link href="/admin/orders" style={{ color: BRAND_TEAL, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          See all orders <ArrowRight size={13} />
        </Link>
      </Flex>
    </Panel>
  );
}

function Loading() {
  const tiles = useMemo(() => [0, 1, 2, 3], []);
  return (
    <Stack gap="5">
      <Grid templateColumns={{ base: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }} gap="4">
        {tiles.map((i) => (
          <Skeleton key={i} h="118px" rounded="xl" />
        ))}
      </Grid>
      <Grid templateColumns={{ base: '1fr', xl: 'minmax(0, 1fr) 380px' }} gap="5">
        <Skeleton h="340px" rounded="xl" />
        <Skeleton h="340px" rounded="xl" />
      </Grid>
    </Stack>
  );
}
