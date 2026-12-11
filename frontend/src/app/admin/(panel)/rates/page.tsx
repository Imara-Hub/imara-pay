'use client';

/**
 * Exchange rate: the rate prices use now, how it moved (chart), a "fetch now" button,
 * a manual override and the history of readings.
 */
import { Badge, Box, Button, Field, Flex, Grid, Heading, HStack, Input, Skeleton, Stack, Table, Text } from '@chakra-ui/react';
import { ArrowDownRight, ArrowUpRight, Minus, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWidth } from '@/components/admin/useWidth';
import { AdminApiError, adminApi, errorText, pct, type Settings, when } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

/* chart colours (checked for colour-blind separation and contrast on white) */
const LINE = '#12968A';
const REFUSED = '#E07800';

type Reading = { status: 'APPLIED' | 'REJECTED' | 'FAILED'; source: string; rawRate: number | null; appliedRate: number; note: string | null; at: string };
type Rates = {
  days: number;
  current: { rate: number; source: string; updatedAt: string };
  overrideBif: number | null;
  manualRateBif: number;
  maxRateChangePct: number;
  refreshHours: number;
  history: Reading[];
};

const SOURCE_LABEL: Record<string, string> = {
  BINANCE_P2P: 'Binance P2P (automatic)',
  MANUAL: 'Fallback rate (MANUAL_RATE_BIF)',
  OVERRIDE: 'Your manual rate',
};
const STATUS_COLOR = { APPLIED: 'green', REJECTED: 'orange', FAILED: 'red' } as const;
const STATUS_TEXT = { APPLIED: 'applied', REJECTED: 'refused', FAILED: 'failed' } as const;
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 2 }));
const PERIODS = [7, 30, 90] as const;

function Panel({ children, ...rest }: React.ComponentProps<typeof Box>) {
  return (
    <Box bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" boxShadow="0 1px 2px rgba(4,32,30,0.04)" p="5" {...rest}>
      {children}
    </Box>
  );
}

export default function RatesPage() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<Rates | null>(null);
  const [override, setOverride] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(
    () =>
      adminApi<Rates>(`/rates?days=${days}`)
        .then((r) => {
          setData(r);
          setOverride(r.overrideBif === null ? '' : String(r.overrideBif));
        })
        .catch((e) => setMsg({ ok: false, text: errorText(e) })),
    [days],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function act(name: string, fn: () => Promise<string>) {
    setBusy(name);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    } finally {
      setBusy(null);
    }
  }

  /** The override lives in Settings: read the current settings and change only that value. */
  async function saveOverride(value: number | null) {
    const s = await adminApi<Settings>('/settings');
    await adminApi('/settings', {
      method: 'PUT',
      body: { ...s.pricing, priceLockMinutes: s.priceLockMinutes, maxRateChangePct: s.maxRateChangePct, rateOverrideBif: value },
    });
  }

  if (!data) return msg ? <Text color="red.600">{msg.text}</Text> : <Skeleton h="420px" rounded="xl" maxW="1100px" />;

  return (
    <Box maxW="1100px">
      <Flex justify="space-between" align={{ base: 'start', md: 'center' }} gap="3" mb="5" direction={{ base: 'column', md: 'row' }}>
        <Box>
          <Heading size="2xl" fontWeight="800">
            Exchange rate
          </Heading>
          <Text color="gray.600" fontSize="sm">
            BIF per USD used for every price. Updated from Binance every {data.refreshHours} h.
          </Text>
        </Box>
        <Button
          size="sm"
          variant="outline"
          bg="white"
          loading={busy === 'refresh'}
          onClick={() =>
            act('refresh', async () => {
              const r = await adminApi<{ status: string; raw: number | null; error: string | null }>('/rates/refresh', { method: 'POST' });
              if (r.status === 'APPLIED') return `New Binance rate applied: ${fmt(r.raw)}.`;
              if (r.status === 'REJECTED') return `Binance gave ${fmt(r.raw)}, refused (moved too much). Prices keep the last good rate.`;
              return `Binance could not be reached (${r.error ?? 'error'}). Prices keep the last good rate.`;
            })
          }
        >
          <RefreshCw size={15} /> Fetch from Binance now
        </Button>
      </Flex>

      {msg && (
        <Box mb="4" px="4" py="3" rounded="lg" fontSize="sm" bg={msg.ok ? 'green.50' : 'red.50'} color={msg.ok ? 'green.800' : 'red.700'} role="status">
          {msg.text}
        </Box>
      )}

      <RateChart data={data} days={days} onDays={setDays} />

      <Grid templateColumns={{ base: '1fr', md: '1fr 1fr' }} gap="5" mt="5" alignItems="stretch">
        <Panel>
          <Text fontSize="sm" color="gray.600" fontWeight="500" mb="1">
            Rate used for prices now
          </Text>
          <Text fontSize="3xl" fontWeight="800" letterSpacing="-0.02em" color={BRAND_TEAL}>
            {fmt(data.current.rate)}{' '}
            <Text as="span" fontSize="md" fontWeight="500" color="gray.600">
              BIF per USD
            </Text>
          </Text>
          <Text fontSize="sm" color="gray.600">
            {SOURCE_LABEL[data.current.source] ?? data.current.source} · {when(data.current.updatedAt)}
          </Text>
          <Text fontSize="xs" color="gray.500" mt="3">
            A Binance reading that moves more than {pct(data.maxRateChangePct)} from the last good rate is refused (you get an alert) and prices keep the last good rate.
          </Text>
        </Panel>

        <Panel>
          <Text fontSize="sm" color="gray.600" fontWeight="500" mb="1">
            Manual rate
          </Text>
          <Text fontSize="xs" color="gray.500" mb="3">
            While set, it replaces the Binance rate for every price. Clear it to go back to automatic.
          </Text>
          <Field.Root>
            <Field.Label srOnly>BIF per USD</Field.Label>
            <HStack>
              <Input size="sm" inputMode="decimal" placeholder={`e.g. ${Math.round(data.current.rate)}`} value={override} onChange={(e) => setOverride(e.target.value)} />
              <Button
                size="sm"
                bg={BRAND_TEAL}
                color="white"
                loading={busy === 'override'}
                onClick={() =>
                  act('override', async () => {
                    const v = Number(override.replace(/[\s,]/g, ''));
                    if (!Number.isFinite(v) || v < 1000 || v > 100000) throw new AdminApiError(400, 'RATE_RANGE');
                    await saveOverride(v);
                    return `Manual rate set: ${fmt(v)}. All prices now use it.`;
                  })
                }
              >
                Set
              </Button>
            </HStack>
          </Field.Root>
          {data.overrideBif !== null && (
            <Button
              mt="3"
              size="sm"
              variant="outline"
              colorPalette="red"
              loading={busy === 'clear'}
              onClick={() =>
                act('clear', async () => {
                  await saveOverride(null);
                  return 'Manual rate removed. Back to the automatic rate.';
                })
              }
            >
              Remove manual rate ({fmt(data.overrideBif)})
            </Button>
          )}
        </Panel>
      </Grid>

      <History history={data.history} days={data.days} />
    </Box>
  );
}

/* ── Chart ──────────────────────────────────────────────────────────────── */

const H = 280;
const PAD = { top: 16, right: 16, bottom: 28, left: 56 };

function RateChart({ data, days, onDays }: { data: Rates; days: number; onDays: (d: number) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  // oldest first; the line follows the rate prices actually used
  const points = useMemo(() => data.history.filter((h) => h.status !== 'FAILED').slice().reverse(), [data.history]);
  const applied = points.filter((p) => p.status === 'APPLIED');
  const refused = points.filter((p) => p.status === 'REJECTED' && p.rawRate !== null);

  const first = applied[0]?.appliedRate;
  const last = applied.at(-1)?.appliedRate;
  const change = first !== undefined && last !== undefined ? last - first : null;
  const changePct = change !== null && first ? (change / first) * 100 : null;
  const values = applied.map((p) => p.appliedRate);
  const lo = values.length ? Math.min(...values) : null;
  const hi = values.length ? Math.max(...values) : null;
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

  // scales
  const t0 = Date.now() - days * 86_400_000;
  const t1 = Date.now();
  const all = [...values, ...(data.overrideBif ? [data.overrideBif] : [])];
  const minV = all.length ? Math.min(...all) : data.current.rate;
  const maxV = all.length ? Math.max(...all) : data.current.rate;
  // round steps (1, 2, 5 × 10ⁿ) with some air above and below the line
  const rough = Math.max((maxV - minV) / 4, maxV * 0.001, 1);
  const mag = 10 ** Math.floor(Math.log10(rough));
  const tickStep = ([1, 2, 5, 10].find((m) => m * mag >= rough) ?? 10) * mag;
  const y0 = Math.floor((minV - tickStep * 0.5) / tickStep) * tickStep;
  const y1 = Math.ceil((maxV + tickStep * 0.5) / tickStep) * tickStep;
  const iw = Math.max(width - PAD.left - PAD.right, 10);
  const ih = H - PAD.top - PAD.bottom;
  const x = (iso: string) => PAD.left + ((new Date(iso).getTime() - t0) / (t1 - t0)) * iw;
  const y = (v: number) => PAD.top + (1 - (v - y0) / (y1 - y0)) * ih;
  /** refused readings can be far off: keep them inside the plot, at the edge */
  const yEdge = (v: number) => Math.min(Math.max(y(v), PAD.top + 6), PAD.top + ih - 6);

  // the rate holds until the next reading: draw steps, and carry the last value to "now"
  let path = '';
  applied.forEach((p, i) => {
    const px = x(p.at);
    const py = y(p.appliedRate);
    path += i === 0 ? `M${px},${py}` : `H${px}V${py}`;
  });
  if (applied.length) path += `H${PAD.left + iw}`;
  const area = applied.length ? `${path}V${PAD.top + ih}H${x(applied[0].at)}Z` : '';

  const ticks: number[] = [];
  for (let t = y0; t <= y1 + tickStep / 1000; t += tickStep) ticks.push(Math.round(t * 1000) / 1000);
  // no more date labels than fit (about 80px each), so they never run into each other on a phone
  const dayTicks = Math.max(2, Math.min(days <= 7 ? 7 : days <= 30 ? 5 : 6, Math.floor(iw / 80)));
  const xTicks = Array.from({ length: dayTicks + 1 }, (_, i) => new Date(t0 + ((t1 - t0) * i) / dayTicks));

  function onMove(e: React.MouseEvent<SVGRectElement>) {
    if (!points.length) return;
    const box = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const mx = e.clientX - box.left + PAD.left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.at) - mx) < Math.abs(x(points[best].at) - mx)) best = i;
    });
    setHover(best);
  }
  const hp = hover !== null ? points[hover] : null;

  return (
    <Panel>
      <Flex justify="space-between" align={{ base: 'start', md: 'start' }} gap="4" mb="4" direction={{ base: 'column', md: 'row' }}>
        <Box>
          <Text fontSize="sm" color="gray.600" fontWeight="500">
            How the rate moved · last {days} days
          </Text>
          <HStack gap="3" align="baseline" wrap="wrap">
            <Text fontSize="2xl" fontWeight="800" letterSpacing="-0.02em">
              {fmt(last ?? data.current.rate)} BIF
            </Text>
            {change !== null && changePct !== null && <Change change={change} changePct={changePct} />}
          </HStack>
        </Box>
        <HStack gap="1" p="1" bg="gray.100" rounded="lg" role="tablist" aria-label="Period">
          {PERIODS.map((d) => (
            <Box
              as="button"
              key={d}
              role="tab"
              aria-selected={days === d}
              onClick={() => onDays(d)}
              px="3"
              py="1"
              rounded="md"
              fontSize="sm"
              fontWeight="600"
              bg={days === d ? 'white' : 'transparent'}
              color={days === d ? 'gray.900' : 'gray.600'}
              boxShadow={days === d ? 'sm' : undefined}
              cursor="pointer"
            >
              {d} days
            </Box>
          ))}
        </HStack>
      </Flex>

      <Grid templateColumns={{ base: 'repeat(3, 1fr)' }} gap="3" mb="4">
        <MiniStat label="Lowest" value={fmt(lo)} />
        <MiniStat label="Highest" value={fmt(hi)} />
        <MiniStat label="Average" value={avg === null ? '—' : fmt(Math.round(avg * 100) / 100)} />
      </Grid>

      <Box ref={ref} position="relative" h={`${H}px`}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label={`Exchange rate over the last ${days} days, from ${fmt(first)} to ${fmt(last)} BIF per USD`}>
            <defs>
              <linearGradient id="rate-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={LINE} stopOpacity="0.18" />
                <stop offset="100%" stopColor={LINE} stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* grid + y labels */}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={PAD.left + iw} y1={y(t)} y2={y(t)} stroke="#EDF2F1" />
                <text x={PAD.left - 10} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="#718096">
                  {fmt(t)}
                </text>
              </g>
            ))}
            {/* x labels */}
            {xTicks.map((d, i) => (
              <text
                key={i}
                x={PAD.left + (iw * i) / dayTicks}
                y={H - 8}
                textAnchor={i === 0 ? 'start' : i === dayTicks ? 'end' : 'middle'}
                fontSize="11"
                fill="#718096"
              >
                {i === dayTicks ? 'Now' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </text>
            ))}
            {/* manual rate reference */}
            {data.overrideBif !== null && (
              <g>
                <line x1={PAD.left} x2={PAD.left + iw} y1={y(data.overrideBif)} y2={y(data.overrideBif)} stroke="#4A5568" strokeDasharray="5 4" strokeWidth="1.5" />
                <text x={PAD.left + iw - 4} y={y(data.overrideBif) - 6} textAnchor="end" fontSize="11" fill="#2D3748" fontWeight="600">
                  Your manual rate {fmt(data.overrideBif)}
                </text>
              </g>
            )}
            {/* area + line */}
            {area && <path d={area} fill="url(#rate-fill)" />}
            {path && <path d={path} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
            {/* reading dots (only when few enough to read) */}
            {applied.length <= 60 &&
              applied.map((p) => <circle key={p.at} cx={x(p.at)} cy={y(p.appliedRate)} r="4" fill={LINE} stroke="white" strokeWidth="2" />)}
            {/* refused readings: where Binance was, not used */}
            {refused.map((p, i) => (
              <g key={p.at}>
                <line x1={x(p.at)} x2={x(p.at)} y1={yEdge(p.rawRate!)} y2={y(p.appliedRate)} stroke={REFUSED} strokeDasharray="2 3" />
                <rect x={x(p.at) - 5} y={yEdge(p.rawRate!) - 5} width="10" height="10" transform={`rotate(45 ${x(p.at)} ${yEdge(p.rawRate!)})`} fill={REFUSED} stroke="white" strokeWidth="2" />
                {/* value label when pinned to the edge; skipped when another refused reading sits just before it */}
                {yEdge(p.rawRate!) !== y(p.rawRate!) && (i === 0 || x(p.at) - x(refused[i - 1].at) > 70) && (
                  <text x={x(p.at) + 9} y={yEdge(p.rawRate!) + 4} fontSize="10" fill="#9C4A00" fontWeight="600">
                    {fmt(p.rawRate)}
                  </text>
                )}
              </g>
            ))}
            {/* hover */}
            {hp && (
              <g pointerEvents="none">
                <line x1={x(hp.at)} x2={x(hp.at)} y1={PAD.top} y2={PAD.top + ih} stroke="#A0AEC0" strokeDasharray="3 3" />
                <circle cx={x(hp.at)} cy={hp.status === 'REJECTED' && hp.rawRate !== null ? yEdge(hp.rawRate) : y(hp.appliedRate)} r="6" fill="none" stroke="#1A202C" strokeWidth="2" />
              </g>
            )}
            <rect x={PAD.left} y={PAD.top} width={iw} height={ih} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
          </svg>
        )}
        {applied.length === 0 && (
          <Flex position="absolute" inset="0" align="center" justify="center" pointerEvents="none">
            <Text fontSize="sm" color="gray.500" bg="white" px="3">
              No rate reading in the last {days} days.
            </Text>
          </Flex>
        )}
        {hp && (
          <Box
            position="absolute"
            top="2"
            left={`${Math.min(Math.max(x(hp.at), 120), width - 120)}px`}
            transform="translateX(-50%)"
            bg="gray.900"
            color="white"
            rounded="lg"
            px="3"
            py="2"
            fontSize="xs"
            whiteSpace="nowrap"
            boxShadow="lg"
            pointerEvents="none"
          >
            <Text fontWeight="700" mb="0.5">
              {when(hp.at)}
            </Text>
            <Text>Rate used: {fmt(hp.appliedRate)}</Text>
            {hp.rawRate !== null && <Text>Binance gave: {fmt(hp.rawRate)}</Text>}
            {hp.status === 'REJECTED' && <Text color="orange.200">Refused: moved too much</Text>}
          </Box>
        )}
      </Box>

      {/* legend */}
      <HStack gap="5" mt="3" fontSize="xs" color="gray.600" wrap="wrap">
        <HStack gap="2">
          <Box w="5" h="2px" style={{ background: LINE }} />
          Rate used for prices
        </HStack>
        {refused.length > 0 && (
          <HStack gap="2">
            <Box w="2.5" h="2.5" transform="rotate(45deg)" style={{ background: REFUSED }} />
            Refused Binance reading ({refused.length})
          </HStack>
        )}
        {data.overrideBif !== null && (
          <HStack gap="2">
            <Box w="5" borderTop="2px dashed" borderColor="gray.600" />
            Your manual rate
          </HStack>
        )}
      </HStack>
    </Panel>
  );
}

function Change({ change, changePct }: { change: number; changePct: number }) {
  const up = change > 0;
  const Icon = change === 0 ? Minus : up ? ArrowUpRight : ArrowDownRight;
  // a higher BIF/USD rate makes prices go up
  return (
    <HStack gap="1" fontSize="sm" fontWeight="700" color={change === 0 ? 'gray.600' : up ? 'red.600' : 'green.700'}>
      <Icon size={15} />
      {up ? '+' : ''}
      {fmt(Math.round(change * 100) / 100)} ({up ? '+' : ''}
      {changePct.toFixed(2)}%)
      <Text as="span" color="gray.500" fontWeight="500">
        {change === 0 ? 'no change' : up ? 'franc weaker: prices up' : 'franc stronger: prices down'}
      </Text>
    </HStack>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <Box px="3" py="2" rounded="lg" bg="gray.50">
      <Text fontSize="xs" color="gray.500">
        {label}
      </Text>
      <Text fontSize="md" fontWeight="700">
        {value}
      </Text>
    </Box>
  );
}

/* ── History table ──────────────────────────────────────────────────────── */

function History({ history, days }: { history: Reading[]; days: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? history : history.slice(0, 15);
  return (
    <Panel mt="5" p="0" overflow="hidden">
      <Flex justify="space-between" align="center" px="5" pt="5" pb="3">
        <Box>
          <Heading size="md" fontWeight="800">
            Readings
          </Heading>
          <Text fontSize="xs" color="gray.500">
            {history.length} in the last {days} days · newest first
          </Text>
        </Box>
      </Flex>
      <Box overflowX="auto">
        <Table.Root size="sm">
          <Table.Header>
            <Table.Row bg="gray.50">
              <Table.ColumnHeader ps="5">When</Table.ColumnHeader>
              <Table.ColumnHeader>Result</Table.ColumnHeader>
              <Table.ColumnHeader textAlign="end">Binance gave</Table.ColumnHeader>
              <Table.ColumnHeader textAlign="end">Rate used</Table.ColumnHeader>
              <Table.ColumnHeader textAlign="end">Change</Table.ColumnHeader>
              <Table.ColumnHeader pe="5">Note</Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {shown.map((h, i) => {
              // change vs the reading before it (the next one in this newest-first list)
              const prev = history[i + 1];
              const diff = prev ? h.appliedRate - prev.appliedRate : null;
              return (
                <Table.Row key={`${h.at}-${i}`} _hover={{ bg: 'gray.50' }}>
                  <Table.Cell ps="5" whiteSpace="nowrap">
                    {when(h.at)}
                  </Table.Cell>
                  <Table.Cell>
                    <Badge colorPalette={STATUS_COLOR[h.status]} variant="subtle">
                      {STATUS_TEXT[h.status]}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell textAlign="end" fontVariantNumeric="tabular-nums">
                    {fmt(h.rawRate)}
                  </Table.Cell>
                  <Table.Cell textAlign="end" fontWeight="600" fontVariantNumeric="tabular-nums">
                    {fmt(h.appliedRate)}
                  </Table.Cell>
                  <Table.Cell textAlign="end" whiteSpace="nowrap" fontVariantNumeric="tabular-nums">
                    {diff === null || diff === 0 ? (
                      <Text as="span" color="gray.400">
                        —
                      </Text>
                    ) : (
                      <HStack as="span" display="inline-flex" gap="0.5" color={diff > 0 ? 'red.600' : 'green.700'} fontWeight="600">
                        {diff > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                        {diff > 0 ? '+' : ''}
                        {fmt(Math.round(diff * 100) / 100)}
                      </HStack>
                    )}
                  </Table.Cell>
                  <Table.Cell pe="5" fontSize="xs" color="gray.600" maxW="320px">
                    {h.note ?? ''}
                  </Table.Cell>
                </Table.Row>
              );
            })}
            {history.length === 0 && (
              <Table.Row>
                <Table.Cell colSpan={6} textAlign="center" color="gray.500" py="6">
                  No rate reading in this period.
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>
      </Box>
      <Flex justify="space-between" align="center" px="5" py="3" borderTopWidth="1px" borderColor="gray.100" gap="3" wrap="wrap">
        <Stack gap="0" fontSize="xs" color="gray.500">
          <Text>applied = used for prices · refused = moved too much, ignored · failed = Binance unreachable</Text>
          <Text>A higher rate (franc weaker) makes prices go up.</Text>
        </Stack>
        {history.length > 15 && (
          <Button size="xs" variant="ghost" color={BRAND_TEAL} onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${history.length}`}
          </Button>
        )}
      </Flex>
    </Panel>
  );
}
