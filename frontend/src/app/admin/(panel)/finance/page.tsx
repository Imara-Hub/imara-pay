'use client';

/** Money per month: sales, costs, profit and margin of paid / activated orders. */
import { Badge, Box, Flex, Grid, Heading, HStack, Skeleton, Table, Text } from '@chakra-ui/react';
import { AlertTriangle, BadgePercent, ClipboardList, type LucideIcon, Wallet, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useWidth } from '@/components/admin/useWidth';
import { adminApi, bif, errorText } from '@/lib/adminApi';

/* chart colours (checked for colour-blind separation and contrast on white) */
const SALES = '#12968A';
const PROFIT = '#E07800';

type Month = { month: string; orders: number; revenueBif: number; expectedCostBif: number; actualCostBif: number; missingActualCost: number; profitBif: number };

const monthName = (key: string, short = false) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', short ? { month: 'short' } : { month: 'long', year: 'numeric', timeZone: 'UTC' });
const margin = (profit: number, sales: number) => (sales > 0 ? (profit / sales) * 100 : null);
const pctText = (v: number | null) => (v === null ? '—' : `${v.toFixed(1)}%`);
const compact = (n: number) => (Math.abs(n) >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : Math.abs(n) >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

function Panel({ children, ...rest }: React.ComponentProps<typeof Box>) {
  return (
    <Box bg="white" rounded="xl" borderWidth="1px" borderColor="gray.100" boxShadow="0 1px 2px rgba(4,32,30,0.04)" p="5" {...rest}>
      {children}
    </Box>
  );
}

export default function FinancePage() {
  const [months, setMonths] = useState(6);
  const [data, setData] = useState<Month[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    adminApi<{ months: Month[] }>(`/finance?months=${months}`)
      .then((r) => setData(r.months))
      .catch((e) => setError(errorText(e)));
  }, [months]);

  if (error) return <Text color="red.600">{error}</Text>;

  return (
    <Box maxW="1100px">
      <Flex justify="space-between" align={{ base: 'start', md: 'center' }} mb="5" gap="3" direction={{ base: 'column', md: 'row' }}>
        <Box>
          <Heading size="2xl" fontWeight="800">
            Finance
          </Heading>
          <Text color="gray.600" fontSize="sm">
            Sales, costs and profit of paid orders, month by month.
          </Text>
        </Box>
        <HStack gap="1" p="1" bg="gray.100" rounded="lg" role="tablist" aria-label="Period">
          {[3, 6, 12].map((m) => (
            <Box
              as="button"
              key={m}
              role="tab"
              aria-selected={months === m}
              onClick={() => setMonths(m)}
              px="3"
              py="1"
              rounded="md"
              fontSize="sm"
              fontWeight="600"
              bg={months === m ? 'white' : 'transparent'}
              color={months === m ? 'gray.900' : 'gray.600'}
              boxShadow={months === m ? 'sm' : undefined}
              cursor="pointer"
            >
              {m} months
            </Box>
          ))}
        </HStack>
      </Flex>

      {!data ? <Loading /> : <Body data={data} months={months} />}
    </Box>
  );
}

function Body({ data, months }: { data: Month[]; months: number }) {
  const now = data[0];
  const total = data.reduce(
    (t, m) => ({
      orders: t.orders + m.orders,
      sales: t.sales + m.revenueBif,
      profit: t.profit + m.profitBif,
      missing: t.missing + m.missingActualCost,
    }),
    { orders: 0, sales: 0, profit: 0, missing: 0 },
  );
  const avgMargin = margin(total.profit, total.sales);

  return (
    <>
      <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap="4" mb="5">
        <Tile icon={Wallet} label={`Sales · ${months} months`} value={bif(total.sales)} sub={`This month: ${bif(now.revenueBif)}`} />
        <Tile icon={Zap} label={`Profit · ${months} months`} value={bif(total.profit)} sub={`This month: ${bif(now.profitBif)}`} accent />
        <Tile icon={BadgePercent} label="Average margin" value={pctText(avgMargin)} sub={`This month: ${pctText(margin(now.profitBif, now.revenueBif))}`} />
        <Tile icon={ClipboardList} label={`Paid orders · ${months} months`} value={String(total.orders)} sub={`This month: ${now.orders}`} />
      </Grid>

      {total.missing > 0 && (
        <Flex gap="3" align="start" mb="5" px="4" py="3" rounded="lg" bg="orange.50" borderWidth="1px" borderColor="orange.100" color="orange.900" fontSize="sm">
          <Box pt="0.5" flexShrink={0}>
            <AlertTriangle size={16} />
          </Box>
          <Text>
            <b>
              {total.missing} order{total.missing > 1 ? 's have' : ' has'} no actual cost yet.
            </b>{' '}
            {total.missing > 1 ? 'Their' : 'Its'} profit uses the expected cost. Enter what you paid on each order for exact numbers.
          </Text>
        </Flex>
      )}

      <MonthChart data={data} />

      <MonthTable data={data} total={total} />

      <Text fontSize="xs" color="gray.500" mt="3">
        Counts orders marked Paid, Activating or Activated, by the month they were created. Cost = what you paid when entered on the order, otherwise the
        expected cost. Actual costs are converted with the rate of the day of the order.
      </Text>
    </>
  );
}

function Tile({ icon: Icon, label, value, sub, accent }: { icon: LucideIcon; label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <Panel position="relative" overflow="hidden">
      {accent && <Box position="absolute" inset="0" pointerEvents="none" style={{ background: 'radial-gradient(120% 80% at 100% 0%, rgba(224,120,0,0.10), transparent 60%)' }} />}
      <Flex justify="space-between" align="center" mb="3">
        <Text fontSize="sm" color="gray.600" fontWeight="500">
          {label}
        </Text>
        <Flex w="8" h="8" rounded="lg" align="center" justify="center" bg={accent ? 'orange.50' : 'teal.50'} color={accent ? 'orange.600' : '#0C5856'}>
          <Icon size={16} />
        </Flex>
      </Flex>
      <Text fontSize={{ base: 'xl', md: '2xl' }} fontWeight="800" letterSpacing="-0.02em" lineHeight="1.1">
        {value}
      </Text>
      <Text mt="2" fontSize="xs" color="gray.500">
        {sub}
      </Text>
    </Panel>
  );
}

/* ── Sales vs profit per month (grouped bars) ───────────────────────────── */

const H = 260;
const PAD = { top: 12, right: 8, bottom: 28, left: 48 };

function MonthChart({ data }: { data: Month[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const rows = data.slice().reverse(); // oldest → newest, left to right
  const maxV = Math.max(1, ...rows.map((m) => Math.max(m.revenueBif, m.profitBif)));
  const minV = Math.min(0, ...rows.map((m) => m.profitBif));
  const step = 10 ** Math.floor(Math.log10(maxV));
  const top = Math.ceil(maxV / step) * step;
  const bottom = minV < 0 ? -Math.ceil(-minV / step) * step : 0;
  const iw = Math.max(width - PAD.left - PAD.right, 10);
  const ih = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + ((top - v) / (top - bottom)) * ih;
  const band = iw / rows.length;
  const bar = Math.min(24, (band - 16) / 2);
  const ticks = [top, top / 2, 0, ...(bottom < 0 ? [bottom] : [])];
  const empty = rows.every((m) => m.revenueBif === 0);

  /** bar with a 4px rounded data-end, square at the baseline */
  const barPath = (x: number, v: number) => {
    const y0 = y(0);
    const y1 = y(v);
    const h = Math.abs(y1 - y0);
    if (h < 0.5) return '';
    const r = Math.min(4, h, bar / 2);
    if (v >= 0) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + bar - r}Q${x + bar},${y1} ${x + bar},${y1 + r}V${y0}Z`;
    return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + bar - r}Q${x + bar},${y1} ${x + bar},${y1 - r}V${y0}Z`;
  };

  return (
    <Panel mb="5">
      <Flex justify="space-between" align="center" mb="4" gap="3" wrap="wrap">
        <Heading size="md" fontWeight="800">
          Sales and profit
        </Heading>
        <HStack gap="4" fontSize="xs" color="gray.600">
          <HStack gap="1.5">
            <Box w="2.5" h="2.5" rounded="sm" style={{ background: SALES }} /> Sales
          </HStack>
          <HStack gap="1.5">
            <Box w="2.5" h="2.5" rounded="sm" style={{ background: PROFIT }} /> Profit
          </HStack>
        </HStack>
      </Flex>
      <Box ref={ref} position="relative" h={`${H}px`} onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label="Sales and profit per month">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={PAD.left + iw} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#CBD5E0' : '#EDF2F1'} />
                <text x={PAD.left - 10} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill="#718096">
                  {compact(t)}
                </text>
              </g>
            ))}
            {rows.map((m, i) => {
              const cx = PAD.left + band * i + band / 2;
              const on = hover === i;
              return (
                <g key={m.month}>
                  {on && <rect x={PAD.left + band * i + 2} y={PAD.top} width={band - 4} height={ih} fill="rgba(18,150,138,0.06)" rx="6" />}
                  <g opacity={hover === null || on ? 1 : 0.45}>
                    <path d={barPath(cx - bar - 1, m.revenueBif)} fill={SALES} />
                    <path d={barPath(cx + 1, m.profitBif)} fill={PROFIT} />
                  </g>
                  <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill={i === rows.length - 1 ? '#1A202C' : '#718096'} fontWeight={i === rows.length - 1 ? 700 : 400}>
                    {monthName(m.month, true)}
                  </text>
                  <rect x={PAD.left + band * i} y={PAD.top} width={band} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
                </g>
              );
            })}
          </svg>
        )}
        {empty && (
          <Flex position="absolute" inset="0" align="center" justify="center" pointerEvents="none">
            <Text fontSize="sm" color="gray.500" bg="white" px="3">
              No paid orders with a price in this period yet.
            </Text>
          </Flex>
        )}
        {hover !== null && width > 0 && (
          <Box
            position="absolute"
            top="0"
            left={`${Math.min(Math.max(PAD.left + band * hover + band / 2, 110), width - 110)}px`}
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
              {monthName(rows[hover].month)}
            </Text>
            <Text>Sales: {bif(rows[hover].revenueBif)}</Text>
            <Text>Profit: {bif(rows[hover].profitBif)}</Text>
            <Text>
              Margin: {pctText(margin(rows[hover].profitBif, rows[hover].revenueBif))} · {rows[hover].orders} order{rows[hover].orders === 1 ? '' : 's'}
            </Text>
          </Box>
        )}
      </Box>
    </Panel>
  );
}

/* ── Table ──────────────────────────────────────────────────────────────── */

function MonthTable({ data, total }: { data: Month[]; total: { orders: number; sales: number; profit: number; missing: number } }) {
  const totalMargin = margin(total.profit, total.sales);
  const num = { textAlign: 'end' as const, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' as const };
  // phones: Month, Sales, Profit, Margin only
  const wide = { display: { base: 'none', md: 'table-cell' } };
  return (
    <Panel p="0" overflow="hidden">
      <Box overflowX="auto">
        <Table.Root size={{ base: 'sm', md: 'md' }} fontSize={{ base: 'xs', md: 'sm' }}>
          <Table.Header>
            <Table.Row bg="gray.50">
              <Table.ColumnHeader ps={{ base: '3', md: '5' }}>Month</Table.ColumnHeader>
              <Table.ColumnHeader {...num} {...wide}>
                Orders
              </Table.ColumnHeader>
              <Table.ColumnHeader {...num}>Sales</Table.ColumnHeader>
              <Table.ColumnHeader {...num} {...wide}>
                Cost
              </Table.ColumnHeader>
              <Table.ColumnHeader {...num}>Profit</Table.ColumnHeader>
              <Table.ColumnHeader pe={{ base: '3', md: '5' }} minW={{ md: '150px' }}>
                Margin
              </Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.map((m, i) => {
              const cost = m.revenueBif - m.profitBif;
              const mg = margin(m.profitBif, m.revenueBif);
              const quiet = m.orders === 0;
              return (
                <Table.Row key={m.month} _hover={{ bg: 'gray.50' }} color={quiet ? 'gray.400' : undefined}>
                  <Table.Cell ps={{ base: '3', md: '5' }} whiteSpace="nowrap" fontWeight="600" color={quiet ? 'gray.400' : 'gray.800'}>
                    <Box as="span" display={{ base: 'none', md: 'inline' }}>
                      {monthName(m.month)}
                    </Box>
                    <Box as="span" display={{ base: 'inline', md: 'none' }}>
                      {monthName(m.month, true)} {m.month.slice(2, 4)}
                    </Box>
                    {i === 0 && (
                      <Badge display={{ base: 'none', md: 'inline-flex' }} ms="2" size="sm" colorPalette="teal" variant="subtle">
                        this month
                      </Badge>
                    )}
                  </Table.Cell>
                  <Table.Cell {...num} {...wide}>
                    {m.orders}
                  </Table.Cell>
                  <Table.Cell {...num}>{bif(m.revenueBif)}</Table.Cell>
                  <Table.Cell {...num} {...wide}>
                    {bif(cost)}
                    {m.missingActualCost > 0 && (
                      <Text fontSize="xs" color="orange.600" title="These orders use the expected cost until you enter what you paid.">
                        {m.missingActualCost} estimated
                      </Text>
                    )}
                  </Table.Cell>
                  <Table.Cell {...num} fontWeight="700" color={quiet ? 'gray.400' : m.profitBif < 0 ? 'red.600' : 'gray.900'}>
                    {bif(m.profitBif)}
                  </Table.Cell>
                  <Table.Cell pe={{ base: '3', md: '5' }}>
                    <MarginBar value={mg} />
                  </Table.Cell>
                </Table.Row>
              );
            })}
          </Table.Body>
          <Table.Footer>
            <Table.Row bg="gray.50" fontWeight="800">
              <Table.Cell ps={{ base: '3', md: '5' }}>Total</Table.Cell>
              <Table.Cell {...num} {...wide}>
                {total.orders}
              </Table.Cell>
              <Table.Cell {...num}>{bif(total.sales)}</Table.Cell>
              <Table.Cell {...num} {...wide}>
                {bif(total.sales - total.profit)}
              </Table.Cell>
              <Table.Cell {...num} color={total.profit < 0 ? 'red.600' : 'gray.900'}>
                {bif(total.profit)}
              </Table.Cell>
              <Table.Cell pe={{ base: '3', md: '5' }}>
                <MarginBar value={totalMargin} />
              </Table.Cell>
            </Table.Row>
          </Table.Footer>
        </Table.Root>
      </Box>
    </Panel>
  );
}

/** Margin as a number plus a thin bar (0–50% scale), so rows compare at a glance. */
function MarginBar({ value }: { value: number | null }) {
  if (value === null)
    return (
      <Text color="gray.400" fontSize="sm">
        —
      </Text>
    );
  const w = Math.max(0, Math.min(100, (value / 50) * 100));
  return (
    <Flex align="center" gap="3">
      <Text fontSize="sm" fontWeight="600" minW="12" textAlign="end" fontVariantNumeric="tabular-nums" color={value < 0 ? 'red.600' : 'gray.800'}>
        {pctText(value)}
      </Text>
      <Box display={{ base: 'none', md: 'block' }} flex="1" h="6px" bg="gray.100" rounded="full" overflow="hidden" minW="60px">
        <Box h="full" w={`${w}%`} rounded="full" style={{ background: value < 0 ? '#E53E3E' : PROFIT }} />
      </Box>
    </Flex>
  );
}

function Loading() {
  return (
    <>
      <Grid templateColumns={{ base: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }} gap="4" mb="5">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} h="118px" rounded="xl" />
        ))}
      </Grid>
      <Skeleton h="320px" rounded="xl" mb="5" />
      <Skeleton h="280px" rounded="xl" />
    </>
  );
}
