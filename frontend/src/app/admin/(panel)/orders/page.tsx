'use client';

/**
 * Orders: a work queue first ("Needs you": oldest waiting on top, with how long each has waited
 * and the next step), then views by stage, search, period and sort. Refreshes itself every 30 s.
 */
import { Badge, Box, Button, Flex, Grid, Heading, HStack, IconButton, Input, InputGroup, NativeSelect, Skeleton, Stack, Table, Text } from '@chakra-ui/react';
import {
  AlarmClock,
  ArrowDownUp,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FileQuestion,
  Inbox,
  type LucideIcon,
  PartyPopper,
  RefreshCw,
  Search,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { ServiceTile } from '@/components/public/ServiceTile';
import { adminApi, bif, errorText, methodLabel, ORDER_STATUSES, type OrderRow, type OrderStatus, type Overview, STATUS_COLOR, STATUS_LABEL, when } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

type ListResponse = { orders: OrderRow[]; total: number; page: number; pageSize: number; counts: Partial<Record<OrderStatus, number>> };

/** Stages of the work: each view is a set of statuses. */
const VIEWS = [
  { id: 'todo', label: 'Needs you', statuses: ['PAYMENT_SUBMITTED', 'PAID', 'ACTIVATING', 'QUOTE_REQUESTED'], sort: 'oldest' },
  { id: 'waiting', label: 'Waiting for customer', statuses: ['PENDING_PAYMENT'], sort: 'newest' },
  { id: 'active', label: 'Active', statuses: ['ACTIVATED'], sort: 'newest' },
  { id: 'closed', label: 'Closed', statuses: ['EXPIRED', 'FAILED', 'REFUNDED'], sort: 'newest' },
  { id: 'all', label: 'All', statuses: [...ORDER_STATUSES], sort: 'newest' },
] as const satisfies readonly { id: string; label: string; statuses: readonly OrderStatus[]; sort: 'oldest' | 'newest' }[];
type ViewId = (typeof VIEWS)[number]['id'];

const PERIODS = [
  { days: 0, label: 'Any time' },
  { days: 1, label: 'Last 24 hours' },
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
];

/** What to do next, per status. */
const NEXT: Partial<Record<OrderStatus, string>> = {
  PAYMENT_SUBMITTED: 'Check the payment',
  PAID: 'Activate it',
  ACTIVATING: 'Finish activation',
  QUOTE_REQUESTED: 'Send a price',
  PENDING_PAYMENT: 'Customer has to pay',
};
const ACTION = new Set<OrderStatus>(['PAYMENT_SUBMITTED', 'PAID', 'ACTIVATING', 'QUOTE_REQUESTED']);

function ago(iso: string, now: number) {
  const m = Math.max(0, (now - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.floor(m)} min`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} h`;
  return `${Math.floor(m / 1440)} days`;
}
/** how urgent an order that waits on us is: after 2 h it warns, after 12 h it is late */
function urgency(o: OrderRow, now: number): 'ok' | 'warn' | 'late' | null {
  if (!ACTION.has(o.status)) return null;
  const h = (now - new Date(o.updatedAt).getTime()) / 3600000;
  return h >= 12 ? 'late' : h >= 2 ? 'warn' : 'ok';
}
const URGENT_COLOR = { ok: 'gray.500', warn: 'orange.600', late: 'red.600' } as const;

function endText(o: OrderRow, now: number) {
  if (!o.expiresAt) return null;
  const d = Math.ceil((new Date(o.expiresAt).getTime() - now) / 86400000);
  if (d < 0) return { text: `Ended ${-d} day${d === -1 ? '' : 's'} ago`, soon: true };
  if (d === 0) return { text: 'Ends today', soon: true };
  return { text: `Ends in ${d} day${d === 1 ? '' : 's'}`, soon: d <= 7 };
}

export default function OrdersPage() {
  const me = useAdmin();
  // ?status=… (links from the dashboard) opens "All" filtered on that status
  const initialStatus = useMemo(() => {
    const s = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('status');
    return ORDER_STATUSES.includes(s as OrderStatus) ? (s as OrderStatus) : null;
  }, []);
  const [view, setView] = useState<ViewId>(initialStatus ? 'all' : 'todo');
  const [status, setStatus] = useState<OrderStatus | null>(initialStatus);
  const [sort, setSort] = useState<'oldest' | 'newest'>(initialStatus ? 'newest' : 'oldest');
  const [days, setDays] = useState(0);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const v = VIEWS.find((x) => x.id === view)!;
  const statuses: readonly OrderStatus[] = status ? [status] : v.statuses;

  const seq = useRef(0);
  const load = useCallback(
    (quiet = false) => {
      const params = new URLSearchParams({ page: String(page), sort });
      if (view !== 'all' || status) params.set('status', statuses.join(','));
      if (search) params.set('q', search);
      if (days) params.set('days', String(days));
      const n = ++seq.current;
      if (!quiet) setLoading(true);
      Promise.all([adminApi<ListResponse>(`/orders?${params}`), adminApi<Overview>('/orders/overview')])
        .then(([list, ov]) => {
          if (n !== seq.current) return;
          setData(list);
          setOverview(ov);
          setError(null);
          setUpdated(Date.now());
          setNow(Date.now());
        })
        .catch((e) => n === seq.current && setError(errorText(e)))
        .finally(() => n === seq.current && setLoading(false));
    },
    [page, sort, view, status, search, days],
  );

  useEffect(() => load(), [load]);

  // keep the queue fresh while the tab is open
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && load(true), 30_000);
    return () => clearInterval(t);
  }, [load]);

  // search as you type (short pause)
  useEffect(() => {
    const t = setTimeout(() => {
      if (q.trim() !== search) {
        setSearch(q.trim());
        setPage(1);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q, search]);

  function pickView(id: ViewId) {
    const next = VIEWS.find((x) => x.id === id)!;
    setView(id);
    setStatus(null);
    setSort(next.sort);
    setPage(1);
  }
  function pickStatus(s: OrderStatus | null) {
    setStatus(s);
    setPage(1);
  }

  const counts = data?.counts ?? {};
  const countOf = (list: readonly OrderStatus[]) => list.reduce((t, s) => t + (counts[s] ?? 0), 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtered = !!search || days > 0;

  return (
    <Box maxW="1200px">
      <Flex justify="space-between" align="end" mb={{ base: '4', md: '5' }} gap="3">
        <Box>
          <Heading size={{ base: 'xl', md: '2xl' }} fontWeight="800">
            Orders
          </Heading>
          <Text color="gray.600" fontSize="sm">
            {view === 'todo' ? 'Orders waiting on you, the longest wait on top.' : 'Click an order to open it.'}
          </Text>
        </Box>
        <HStack gap="2" fontSize="xs" color="gray.500">
          <Text display={{ base: 'none', md: 'block' }}>{updated ? `Updated ${ago(new Date(updated).toISOString(), now) === 'just now' ? 'just now' : ago(new Date(updated).toISOString(), now) + ' ago'} · refreshes by itself` : ''}</Text>
          <IconButton variant="outline" bg="white" size="sm" onClick={() => load()} loading={loading} aria-label="Refresh now">
            <RefreshCw size={15} />
          </IconButton>
        </HStack>
      </Flex>

      {/* Overview */}
      {/* phones: one row you swipe sideways; bigger screens: a grid */}
      <Grid
        templateColumns={{ base: 'none', md: 'repeat(3, 1fr)', xl: me.role === 'OWNER' ? 'repeat(6, 1fr)' : 'repeat(5, 1fr)' }}
        gridAutoFlow={{ base: 'column', md: 'row' }}
        gridAutoColumns={{ base: '132px', md: 'auto' }}
        overflowX={{ base: 'auto', md: 'visible' }}
        pb={{ base: '1', md: '0' }}
        css={{ scrollbarWidth: 'none', scrollSnapType: 'x proximity', '& > *': { scrollSnapAlign: 'start' } }}
        gap="3"
        mb="5"
      >
        <StatCard icon={ShoppingBag} label="New today" value={overview?.newToday} tone="teal" />
        <StatCard icon={AlarmClock} label="Waiting for payment" value={overview?.waitingPayment} tone="yellow" onClick={() => pickView('waiting')} />
        <StatCard
          icon={CheckCircle2}
          label="To activate"
          value={overview?.toActivate}
          tone="blue"
          hint="paid / activating"
          onClick={() => {
            pickView('todo');
          }}
        />
        <StatCard
          icon={FileQuestion}
          label="Quotes to answer"
          value={overview?.quotes}
          tone="purple"
          onClick={() => {
            pickView('todo');
            setStatus('QUOTE_REQUESTED');
          }}
        />
        <StatCard icon={CalendarClock} label="Ending in 7 days" value={overview?.endingSoon} tone="orange" hint="renewals to offer" onClick={() => pickView('active')} />
        {me.role === 'OWNER' && (
          <StatCard
            icon={Wallet}
            label="Profit this month"
            value={overview?.month ? bif(overview.month.profitBif) : undefined}
            tone="green"
            hint={overview?.month ? `on ${bif(overview.month.salesBif)} sales` : undefined}
          />
        )}
      </Grid>

      <Box bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" boxShadow="0 1px 2px rgba(4,32,30,0.04)" overflow="hidden">
        {/* views */}
        <Flex px={{ base: '2', md: '3' }} pt="2" gap="1" overflowX="auto" borderBottomWidth="1px" borderColor="gray.100" css={{ scrollbarWidth: 'none' }} role="tablist">
          {VIEWS.map((x) => {
            const on = view === x.id;
            const n = countOf(x.statuses);
            return (
              <Box
                as="button"
                key={x.id}
                role="tab"
                aria-selected={on}
                onClick={() => pickView(x.id)}
                px="3"
                pt="2"
                pb="2.5"
                fontSize="sm"
                fontWeight={on ? '700' : '500'}
                color={on ? 'gray.900' : 'gray.600'}
                borderBottomWidth="2px"
                borderColor={on ? BRAND_TEAL : 'transparent'}
                mb="-1px"
                whiteSpace="nowrap"
                cursor="pointer"
                display="flex"
                alignItems="center"
                gap="2"
              >
                {x.label}
                {data && (
                  <Box
                    as="span"
                    px="1.5"
                    minW="5"
                    rounded="full"
                    fontSize="xs"
                    lineHeight="1.4"
                    textAlign="center"
                    bg={x.id === 'todo' && n > 0 ? 'orange.500' : on ? 'teal.50' : 'gray.100'}
                    color={x.id === 'todo' && n > 0 ? 'white' : on ? BRAND_TEAL : 'gray.600'}
                    fontWeight="700"
                  >
                    {n}
                  </Box>
                )}
              </Box>
            );
          })}
        </Flex>

        {/* toolbar */}
        <Flex px={{ base: '3', md: '4' }} py="3" gap="2" align="center" wrap="wrap" borderBottomWidth="1px" borderColor="gray.100">
          <InputGroup
            startElement={<Search size={15} />}
            endElement={
              q ? (
                <IconButton aria-label="Clear search" size="2xs" variant="ghost" onClick={() => setQ('')}>
                  <X size={13} />
                </IconButton>
              ) : undefined
            }
            flex={{ base: '1 1 100%', md: '0 1 300px' }}
          >
            <Input size="sm" placeholder="Search code, service or note" value={q} onChange={(e) => setQ(e.target.value)} />
          </InputGroup>
          <NativeSelect.Root size="sm" w="auto">
            <NativeSelect.Field
              value={days}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Period"
            >
              {PERIODS.map((p) => (
                <option key={p.days} value={p.days}>
                  {p.label}
                </option>
              ))}
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
          <Button size="sm" variant="outline" onClick={() => (setSort(sort === 'oldest' ? 'newest' : 'oldest'), setPage(1))}>
            <ArrowDownUp size={14} /> {sort === 'oldest' ? 'Oldest first' : 'Newest first'}
          </Button>
          {v.statuses.length > 1 && (
            <HStack gap="1.5" ms={{ md: 'auto' }} overflowX="auto" css={{ scrollbarWidth: 'none' }} maxW="full">
              {v.statuses.map((s) => {
                const on = status === s;
                return (
                  <Button
                    key={s}
                    size="xs"
                    rounded="full"
                    flexShrink={0}
                    variant={on ? 'solid' : 'outline'}
                    colorPalette={on ? STATUS_COLOR[s] : 'gray'}
                    onClick={() => pickStatus(on ? null : s)}
                    fontWeight={on ? '700' : '500'}
                  >
                    {STATUS_LABEL[s]} · {counts[s] ?? 0}
                  </Button>
                );
              })}
            </HStack>
          )}
        </Flex>

        {error && (
          <Text color="red.600" px="4" py="3" fontSize="sm" role="alert">
            {error}
          </Text>
        )}

        {!data ? (
          <Stack gap="2" p="4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} h="14" rounded="lg" />
            ))}
          </Stack>
        ) : data.orders.length === 0 ? (
          <Empty view={view} filtered={filtered || !!status} onAll={() => pickView('all')} />
        ) : (
          <>
            {/* computers: table */}
            <Box display={{ base: 'none', md: 'block' }}>
              <Table.Root size="md" interactive>
                <Table.Header>
                  <Table.Row bg="gray.50">
                    <Table.ColumnHeader ps="4">Order</Table.ColumnHeader>
                    <Table.ColumnHeader>Service</Table.ColumnHeader>
                    <Table.ColumnHeader textAlign="end">Price</Table.ColumnHeader>
                    <Table.ColumnHeader>Status</Table.ColumnHeader>
                    <Table.ColumnHeader>{view === 'active' ? 'Subscription' : 'Next step'}</Table.ColumnHeader>
                    <Table.ColumnHeader w="8" />
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {data.orders.map((o) => {
                    const u = urgency(o, now);
                    const end = endText(o, now);
                    return (
                      <Table.Row key={o.code} cursor="pointer" position="relative" _hover={{ bg: 'gray.50' }}>
                        <Table.Cell ps="4" position="relative">
                          {u && u !== 'ok' && <Box position="absolute" left="0" top="2" bottom="2" w="3px" roundedRight="full" bg={u === 'late' ? 'red.500' : 'orange.400'} />}
                          <Link href={`/admin/orders/${o.code}`} style={{ position: 'absolute', inset: 0, zIndex: 1 }} aria-label={`Open ${o.code}`} />
                          <Text fontFamily="mono" fontWeight="700" color={BRAND_TEAL} fontSize="sm">
                            {o.code}
                          </Text>
                          <Text fontSize="xs" color="gray.500" title={when(o.createdAt)}>
                            {ago(o.createdAt, now)} ago · {methodLabel(o.paymentMethod)}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <HStack gap="3">
                            <ServiceTile brand={o.brand} size={34} />
                            <Box minW="0">
                              <Text fontWeight="600" fontSize="sm">
                                {o.service}
                              </Text>
                              <Text fontSize="xs" color="gray.500">
                                {o.plan ? `${o.plan}${o.quantity > 1 ? ` × ${o.quantity}` : ''}` : 'Quote request'}
                              </Text>
                            </Box>
                          </HStack>
                        </Table.Cell>
                        <Table.Cell textAlign="end" fontWeight="700" whiteSpace="nowrap" fontSize="sm" fontVariantNumeric="tabular-nums">
                          {o.priceBif === null ? (
                            <Text as="span" color="gray.400" fontWeight="500">
                              to quote
                            </Text>
                          ) : (
                            bif(o.priceBif)
                          )}
                        </Table.Cell>
                        <Table.Cell>
                          <Badge colorPalette={STATUS_COLOR[o.status]} variant="subtle" size="md">
                            {STATUS_LABEL[o.status]}
                          </Badge>
                          {u && (
                            <Text fontSize="xs" mt="0.5" color={URGENT_COLOR[u]} fontWeight={u === 'ok' ? 400 : 600}>
                              for {ago(o.updatedAt, now)}
                            </Text>
                          )}
                        </Table.Cell>
                        <Table.Cell fontSize="sm">
                          {o.status === 'ACTIVATED' && end ? (
                            <Text color={end.soon ? 'orange.700' : 'gray.600'} fontWeight={end.soon ? 600 : 400}>
                              {end.text}
                            </Text>
                          ) : NEXT[o.status] ? (
                            <Text color={ACTION.has(o.status) ? 'gray.900' : 'gray.500'} fontWeight={ACTION.has(o.status) ? 600 : 400}>
                              {NEXT[o.status]}
                            </Text>
                          ) : (
                            <Text color="gray.400">—</Text>
                          )}
                        </Table.Cell>
                        <Table.Cell color="gray.400" pe="4">
                          <ChevronRight size={16} />
                        </Table.Cell>
                      </Table.Row>
                    );
                  })}
                </Table.Body>
              </Table.Root>
            </Box>

            {/* phones: cards */}
            <Stack display={{ base: 'flex', md: 'none' }} gap="0">
              {data.orders.map((o) => {
                const u = urgency(o, now);
                const end = endText(o, now);
                const next = o.status === 'ACTIVATED' && end ? end.text : NEXT[o.status];
                return (
                  <Link key={o.code} href={`/admin/orders/${o.code}`}>
                    <Flex px="3" py="3" gap="3" align="center" borderTopWidth="1px" borderColor="gray.100" position="relative">
                      {u && u !== 'ok' && <Box position="absolute" left="0" top="3" bottom="3" w="3px" roundedRight="full" bg={u === 'late' ? 'red.500' : 'orange.400'} />}
                      <ServiceTile brand={o.brand} size={40} />
                      <Box flex="1" minW="0">
                        <Flex justify="space-between" gap="2">
                          <Text fontWeight="700" truncate fontSize="sm">
                            {o.service}
                            {o.plan ? <Text as="span" fontWeight="500" color="gray.500">{` · ${o.plan}`}</Text> : null}
                          </Text>
                          <Text fontWeight="700" whiteSpace="nowrap" fontSize="sm">
                            {o.priceBif === null ? 'quote' : bif(o.priceBif)}
                          </Text>
                        </Flex>
                        <Flex justify="space-between" align="center" gap="2" mt="1">
                          <Text fontSize="xs" color="gray.500" truncate>
                            <Text as="span" fontFamily="mono">
                              {o.code}
                            </Text>{' '}
                            · {ago(o.createdAt, now)} ago
                          </Text>
                          <Badge colorPalette={STATUS_COLOR[o.status]} size="sm" flexShrink={0}>
                            {STATUS_LABEL[o.status]}
                          </Badge>
                        </Flex>
                        {next && (
                          <Text fontSize="xs" mt="1" color={u ? URGENT_COLOR[u] : 'gray.500'} fontWeight={u && u !== 'ok' ? 600 : 400}>
                            {next}
                            {u ? ` · waiting ${ago(o.updatedAt, now)}` : ''}
                          </Text>
                        )}
                      </Box>
                    </Flex>
                  </Link>
                );
              })}
            </Stack>

            <Flex px="4" py="3" borderTopWidth="1px" borderColor="gray.100" justify="space-between" align="center" gap="3" wrap="wrap" fontSize="sm" color="gray.600">
              <Text>
                {(page - 1) * data.pageSize + 1}–{(page - 1) * data.pageSize + data.orders.length} of {data.total}
              </Text>
              {view === 'todo' && (
                <HStack gap="3" fontSize="xs" display={{ base: 'none', md: 'flex' }}>
                  <HStack gap="1.5">
                    <Box w="3px" h="3" bg="orange.400" rounded="full" /> waiting over 2 h
                  </HStack>
                  <HStack gap="1.5">
                    <Box w="3px" h="3" bg="red.500" rounded="full" /> over 12 h
                  </HStack>
                </HStack>
              )}
              {pages > 1 && (
                <HStack>
                  <Button size="xs" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                    Previous
                  </Button>
                  <Text fontSize="xs">
                    Page {page} of {pages}
                  </Text>
                  <Button size="xs" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                    Next
                  </Button>
                </HStack>
              )}
            </Flex>
          </>
        )}
      </Box>
    </Box>
  );
}

function Empty({ view, filtered, onAll }: { view: ViewId; filtered: boolean; onAll: () => void }) {
  const done = view === 'todo' && !filtered;
  return (
    <Flex direction="column" align="center" py="14" px="4" textAlign="center">
      <Flex w="12" h="12" rounded="full" bg={done ? 'green.50' : 'gray.50'} color={done ? 'green.600' : 'gray.400'} align="center" justify="center">
        {done ? <PartyPopper size={22} /> : <Inbox size={22} />}
      </Flex>
      <Text mt="3" fontWeight="700">
        {done ? 'Nothing needs you right now' : filtered ? 'No orders match' : 'No orders here yet'}
      </Text>
      <Text fontSize="sm" color="gray.500" mt="1">
        {done ? 'Paid orders and quote requests appear here as soon as they come in.' : filtered ? 'Try another search, period or status.' : 'Orders appear here as customers place them.'}
      </Text>
      {view !== 'all' && (
        <Button size="sm" variant="outline" mt="4" onClick={onAll}>
          See all orders
        </Button>
      )}
    </Flex>
  );
}

const TONES = {
  teal: { bg: 'teal.50', fg: 'teal.700' },
  yellow: { bg: 'yellow.50', fg: 'yellow.700' },
  blue: { bg: 'blue.50', fg: 'blue.700' },
  purple: { bg: 'purple.50', fg: 'purple.700' },
  orange: { bg: 'orange.50', fg: 'orange.700' },
  green: { bg: 'green.50', fg: 'green.700' },
} as const;

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
  hint,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string | undefined;
  tone: keyof typeof TONES;
  hint?: string;
  onClick?: () => void;
}) {
  const t = TONES[tone];
  return (
    <Box
      as={onClick ? 'button' : 'div'}
      onClick={onClick}
      textAlign="start"
      display="flex"
      flexDirection="column"
      alignItems="stretch"
      justifyContent="flex-start"
      bg="white"
      rounded="xl"
      p={{ base: '3', md: '4' }}
      borderWidth="1px"
      borderColor="gray.100"
      boxShadow="0 1px 2px rgba(4,32,30,0.04)"
      cursor={onClick ? 'pointer' : 'default'}
      transition="box-shadow 0.15s, transform 0.15s"
      _hover={onClick ? { boxShadow: 'md', transform: 'translateY(-1px)' } : undefined}
    >
      <Flex w="8" h="8" rounded="lg" bg={t.bg} color={t.fg} align="center" justify="center" mb={{ base: '2', md: '3' }}>
        <Icon size={17} />
      </Flex>
      {value === undefined ? (
        <Skeleton h="7" w="16" />
      ) : (
        <Text fontSize={typeof value === 'number' ? { base: 'xl', md: '2xl' } : { base: 'md', md: 'lg' }} fontWeight="800" lineHeight="1.2">
          {value}
        </Text>
      )}
      <Text fontSize="xs" color="gray.600" mt="0.5">
        {label}
      </Text>
      {hint && (
        <Text fontSize="2xs" color="gray.400" lineClamp={1}>
          {hint}
        </Text>
      )}
    </Box>
  );
}
