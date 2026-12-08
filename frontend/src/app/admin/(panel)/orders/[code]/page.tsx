'use client';

/**
 * One order: what the customer asked for, the locked price, cost and profit,
 * status changes (with a note) and private notes.
 */
import { Badge, Box, Button, Field, Grid, Heading, HStack, Input, NativeSelect, Spinner, Stack, Text, Textarea } from '@chakra-ui/react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { Card } from '@/components/admin/Card';
import { ServiceTile } from '@/components/public/ServiceTile';
import { adminApi, bif, errorText, methodLabel, ORDER_STATUSES, type OrderDetail, type OrderStatus, STATUS_COLOR, STATUS_LABEL, usd, when } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

export default function OrderPage() {
  const { code } = useParams<{ code: string }>();
  const owner = useAdmin().role === 'OWNER';
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // form
  const [status, setStatus] = useState<OrderStatus>('PENDING_PAYMENT');
  const [statusNote, setStatusNote] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [quotePrice, setQuotePrice] = useState('');

  function fill(o: OrderDetail) {
    setOrder(o);
    setStatus(o.status);
    setStatusNote('');
    setCost(o.actualCostUsd == null ? '' : String(o.actualCostUsd));
    setNotes(o.internalNotes ?? '');
    setQuotePrice(o.priceBif === null ? '' : String(o.priceBif));
  }

  useEffect(() => {
    adminApi<OrderDetail>(`/orders/${code}`)
      .then(fill)
      .catch((e) => setError(errorText(e)));
  }, [code]);

  async function save() {
    if (!order) return;
    const body: Record<string, unknown> = {};
    if (status !== order.status) {
      body.status = status;
      if (statusNote.trim()) body.statusNote = statusNote.trim();
    }
    if (owner) {
      const costNum = cost.trim() === '' ? null : Number(cost.replace(',', '.'));
      if (costNum !== null && (!Number.isFinite(costNum) || costNum < 0)) return setError('Actual cost must be a number in USD (e.g. 20 or 19.99).');
      if (costNum !== (order.actualCostUsd ?? null)) body.actualCostUsd = costNum;
    }
    if ((notes.trim() || null) !== order.internalNotes) body.internalNotes = notes.trim() || null;
    if (!order.plan && quotePrice.trim()) {
      const p = Number(quotePrice.replace(/[\s,]/g, ''));
      if (!Number.isInteger(p) || p <= 0) return setError('Quote price must be a whole number of BIF.');
      if (p !== order.priceBif) body.priceBif = p;
    }
    if (!Object.keys(body).length) return setSaved('Nothing to save.');

    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      fill(await adminApi<OrderDetail>(`/orders/${order.code}`, { method: 'PATCH', body }));
      setSaved('Saved.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (error && !order) return <Text color="red.600">{error}</Text>;
  if (!order) return <Spinner />;

  const lockOver = order.priceValidUntil !== null && new Date(order.priceValidUntil) < new Date();

  return (
    <Box maxW="1000px">
      <Link href="/admin/orders" style={{ fontSize: 14, color: BRAND_TEAL }}>
        ← All orders
      </Link>
      <HStack mt="3" mb="6" gap="4" align="center">
        <ServiceTile brand={order.service.brand} size={52} />
        <Box>
          <HStack gap="3" wrap="wrap">
            <Heading size="2xl" fontWeight="800">
              {order.service.name}
              {order.plan ? ` · ${order.plan.name}` : ''}
            </Heading>
            <Badge colorPalette={STATUS_COLOR[order.status]} size="lg">
              {STATUS_LABEL[order.status]}
            </Badge>
          </HStack>
          <Text color="gray.600" fontSize="sm">
            <Text as="span" fontFamily="mono" fontWeight="700">
              {order.code}
            </Text>{' '}
            · ordered {when(order.createdAt)}
          </Text>
        </Box>
      </HStack>

      <Grid templateColumns={{ base: '1fr', lg: '1fr 1fr' }} gap="4">
        <Card title="Order">
          <Row label="Service">{order.service.name}</Row>
          <Row label="Plan">{order.plan ? `${order.plan.name} (${order.plan.period.toLowerCase()})` : 'Quote request (no fixed plan)'}</Row>
          <Row label="Quantity">{order.quantity}</Row>
          <Row label="Payment method">{methodLabel(order.paymentMethod)}</Row>
          <Row label="Customer language">{order.locale.toUpperCase()}</Row>
          {order.details.map((d) => (
            <Row key={d.key} label={d.label}>
              <Text as="span" wordBreak="break-word">
                {d.value}
              </Text>
            </Row>
          ))}
        </Card>

        <Card title={owner ? 'Money' : 'Price'}>
          <Row label="Price (locked)">{bif(order.priceBif)}</Row>
          {order.shownPriceBif !== null && order.shownPriceBif !== order.priceBif && (
            <Row label="Price the customer saw">
              <Text as="span" color="orange.600">
                {bif(order.shownPriceBif)}
              </Text>
            </Row>
          )}
          <Row label="Price valid until">{when(order.priceValidUntil)}{lockOver ? ' (passed)' : ''}</Row>
          {owner && (
            <>
              <Row label="Market rate at order">{order.appliedRate ? `${order.appliedRate.toLocaleString('en-US')} BIF/USD` : '—'}</Row>
              <Row label="Rate with safety buffer">{order.rateUsed ? `${order.rateUsed.toLocaleString('en-US')} BIF/USD` : '—'}</Row>
              <Row label="Plan cost">{order.plan ? `${usd(order.plan.costUsd)} × ${order.quantity}` : '—'}</Row>
              <Row label="Expected cost">{bif(order.expectedCostBif)}</Row>
              <Row label="Actual cost">{order.actualCostUsd == null ? 'not entered' : `${usd(order.actualCostUsd)} = ${bif(order.actualCostBif)}`}</Row>
              <Row label={order.actualCostUsd == null ? 'Expected profit' : 'Profit'}>
                <Text as="span" fontWeight="800" fontSize="md" color={(order.profitBif ?? 0) < 0 ? 'red.600' : 'green.700'}>
                  {bif(order.profitBif)}
                </Text>
              </Row>
            </>
          )}
          {order.activatedAt && <Row label="Activated">{when(order.activatedAt)}</Row>}
          {order.expiresAt && <Row label="Ends">{when(order.expiresAt)}</Row>}
        </Card>

        <Card title="Update">
          <Stack gap="3">
            <Field.Root>
              <Field.Label>Status</Field.Label>
              <NativeSelect.Root size="md">
                <NativeSelect.Field value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Field.Root>
            {status !== order.status && (
              <Field.Root>
                <Field.Label>Note for this change (optional)</Field.Label>
                <Input size="sm" maxLength={300} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="e.g. payment received on Lumicash" />
              </Field.Root>
            )}
            {!order.plan && (
              <Field.Root>
                <Field.Label>Quote price (BIF)</Field.Label>
                <Input size="sm" inputMode="numeric" value={quotePrice} onChange={(e) => setQuotePrice(e.target.value)} placeholder="price you gave the customer" />
              </Field.Root>
            )}
            {owner && (
            <Field.Root>
              <Field.Label>What you actually paid (USD)</Field.Label>
              <Input size="sm" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder={order.plan?.costUsd ? `e.g. ${(order.plan.costUsd * order.quantity).toFixed(2)}` : 'e.g. 20'} />
              <Field.HelperText>Total for the whole order. Used for the real profit.</Field.HelperText>
            </Field.Root>
            )}
            <Field.Root>
              <Field.Label>Private notes (never shown to the customer)</Field.Label>
              <Textarea size="sm" rows={4} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field.Root>
            <HStack>
              <Button onClick={save} loading={busy} bg={BRAND_TEAL} color="white" px="6">
                Save changes
              </Button>
              {saved && <Text color="green.700" fontSize="sm">{saved}</Text>}
            </HStack>
            {error && <Text color="red.600" fontSize="sm">{error}</Text>}
          </Stack>
        </Card>

        <Card title="History">
          <Stack gap="3">
            {order.history.map((h, i) => (
              <Box key={i} borderLeft="3px solid" borderColor="gray.200" pl="3">
                <Text fontSize="sm">
                  {h.from ? `${STATUS_LABEL[h.from as OrderStatus] ?? h.from} → ` : ''}
                  <b>{STATUS_LABEL[h.to as OrderStatus] ?? h.to}</b>
                </Text>
                <Text fontSize="xs" color="gray.600">
                  {when(h.at)} · {h.by}
                </Text>
                {h.note && <Text fontSize="sm" color="gray.700">“{h.note}”</Text>}
              </Box>
            ))}
          </Stack>
        </Card>
      </Grid>
    </Box>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <HStack justify="space-between" align="start" py="1.5" borderBottom="1px solid" borderColor="gray.100" gap="4" fontSize="sm">
      <Text color="gray.600" flexShrink={0}>
        {label}
      </Text>
      <Box textAlign="end">{children}</Box>
    </HStack>
  );
}
