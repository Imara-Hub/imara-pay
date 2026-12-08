'use client';

/**
 * Order panel (client):
 *   1 plan → 2 duration (months / years / quantity) → 3 details → 4 pay → 5 screenshot + send.
 *
 * Sending: on phones the share sheet opens with the screenshot + the order already written
 * (the customer taps WhatsApp → our chat). Where sharing files isn't supported (most desktops),
 * WhatsApp opens with the order text and the customer attaches the screenshot.
 *
 * Order code: the order is saved on our server (POST /orders, price locked) as soon as the
 * screenshot is picked, so its code is ready when "Send" is tapped: phones only open the share
 * sheet right after a tap, without waiting for the network. If saving fails, the order still
 * goes through on WhatsApp, just without a code. The screenshot itself is never uploaded.
 * Validation uses the shared helpers (no Zod here).
 */
import { Box, Button, Grid, HStack, Input, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import type { BillingPeriod, PayTo, PublicService } from '@imara/backend/contracts';
import { formatBif, looksLikePassword } from '@imara/backend/contracts/helpers';
import { Check, CircleDashed, Copy, ImagePlus, MessageCircle, RefreshCw, ShieldCheck, Trash2, Zap } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { createOrder } from '@/lib/orderApi';
import { PaymentLogo } from './PaymentLogo';
import { ServiceTile } from './ServiceTile';
import { WHATSAPP_GREEN, WhatsAppLogo } from './WhatsAppLogo';

type Method = 'LUMICASH' | 'ECOCASH';
type Errors = Record<string, string>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BYTES = 5 * 1024 * 1024;
/** How many periods a customer can buy at once, per billing period. */
const DURATIONS: Record<BillingPeriod, number[]> = { MONTH: [1, 3, 6, 12], YEAR: [1, 2], ONE_TIME: [1, 2, 3, 5] };

/** "25779123456" → "+257 79 12 34 56" (other numbers: "+" + digits). */
function prettyNumber(digits: string): string {
  const m = /^257(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(digits);
  return m ? `+257 ${m.slice(1).join(' ')}` : `+${digits}`;
}

export function OrderPanel({ service, payTo }: { service: PublicService; payTo: PayTo }) {
  const t = useTranslations('order');
  const locale = useLocale() as 'fr' | 'en';
  const isQuote = service.plans.length === 0;
  // Paid orders need no typed details: the screenshot + WhatsApp chat say it all.
  // Only a quote request ("Other service") asks the customer to describe what they need.
  const fields = isQuote ? service.fields : [];

  const [planId, setPlanId] = useState(service.plans[0]?.id ?? '');
  const [qty, setQty] = useState(1);
  const [method, setMethod] = useState<Method>('LUMICASH');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fallbackOpened, setFallbackOpened] = useState(false);
  const [orderCode, setOrderCode] = useState<{ key: string; code: string } | null>(null);
  const pendingOrder = useRef<{ key: string; promise: Promise<string | null> } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const plan = service.plans.find((p) => p.id === planId);
  const durations = plan ? DURATIONS[plan.period] : [1];
  const total = plan ? plan.priceBif * qty : 0;
  const totalText = plan ? formatBif(total, locale) : '';
  const methodLabel = t(`methods.${method}`);
  const durationLabel = plan ? t(`duration.${plan.period}`, { count: qty }) : '';
  const waNumber = prettyNumber(payTo.whatsapp);
  /** An order is tied to what was chosen: change any of it and a new one is created. */
  const orderKey = isQuote ? `quote|${method}|${JSON.stringify(answers)}` : `${planId}|${qty}|${method}`;
  const codeForNow = orderCode?.key === orderKey ? orderCode.code : null;

  /** Saves the order once per choice (price locked on the server) and returns its code, or null. */
  const ensureOrder = useCallback((): Promise<string | null> => {
    if (pendingOrder.current?.key === orderKey) return pendingOrder.current.promise;
    const key = orderKey;
    const promise = createOrder({
      serviceSlug: service.slug,
      planId: isQuote ? null : planId,
      paymentMethod: method,
      quantity: isQuote ? 1 : qty,
      ...(isQuote ? {} : { shownPriceBif: total }),
      details: Object.fromEntries(fields.map((f) => [f.key, (answers[f.key] ?? '').trim()]).filter(([, v]) => v)),
      locale,
    }).then((order) => {
      if (!order) {
        if (pendingOrder.current?.key === key) pendingOrder.current = null; // allow a retry
        return null;
      }
      setOrderCode({ key, code: order.code });
      return order.code;
    });
    pendingOrder.current = { key, promise };
    return promise;
  }, [orderKey, service.slug, isQuote, planId, method, qty, total, fields, answers, locale]);

  // Paid orders: save the order as soon as the screenshot is there (the customer has paid),
  // and again if they change the plan / duration / method afterwards.
  useEffect(() => {
    if (!isQuote && file) void ensureOrder();
  }, [isQuote, file, ensureOrder]);

  // Free the preview URL when the image changes or the panel unmounts.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  function choosePlan(id: string) {
    setPlanId(id);
    const next = service.plans.find((p) => p.id === id);
    if (next && !DURATIONS[next.period].includes(qty)) setQty(1);
  }

  function pickFile(f: File | undefined | null) {
    if (!f) return;
    if (!f.type.startsWith('image/')) return setErrors((e) => ({ ...e, screenshot: t('errors.fileType') }));
    if (f.size > MAX_BYTES) return setErrors((e) => ({ ...e, screenshot: t('errors.fileSize') }));
    setErrors((e) => {
      const rest = { ...e };
      delete rest.screenshot;
      return rest;
    });
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setFallbackOpened(false);
  }

  function removeFile() {
    setFile(null);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = '';
  }

  function validate(): Errors {
    const e: Errors = {};
    for (const f of fields) {
      const v = (answers[f.key] ?? '').trim();
      if (!v) {
        if (f.required) e[f.key] = t('errors.required');
        continue;
      }
      if (looksLikePassword(v)) e[f.key] = t('errors.password');
      else if (v.length > 300) e[f.key] = t('errors.tooLong');
      else if (f.type === 'EMAIL' && !EMAIL_RE.test(v)) e[f.key] = t('errors.email');
      else if (f.type === 'URL' && !/^https?:\/\/\S+\.\S+/.test(v)) e[f.key] = t('errors.url');
    }
    if (!isQuote && !file) e.screenshot = t('errors.screenshotRequired');
    return e;
  }

  function buildMessage(code: string | null): string {
    const details = fields.filter((f) => (answers[f.key] ?? '').trim()).map((f) => `${f.label[locale]} : ${answers[f.key]!.trim()}`);
    return [
      t('msg.hello'),
      '',
      ...(code ? [t('msg.code', { code }), ''] : []),
      isQuote ? t('msg.quote') : t('msg.paid', { service: service.name, plan: plan!.name }),
      ...(isQuote ? [] : [t('msg.duration', { duration: durationLabel }), t('msg.amount', { amount: totalText }), t('msg.method', { method: methodLabel })]),
      ...(details.length ? ['', ...details] : []),
      ...(isQuote ? [] : ['', t('msg.screenshot')]),
    ].join('\n');
  }

  const waUrl = (text: string) => `https://wa.me/${payTo.whatsapp}?text=${encodeURIComponent(text)}`;

  function openWhatsAppText(text: string) {
    window.open(waUrl(text), '_blank', 'noopener,noreferrer');
  }

  async function send() {
    const e = validate();
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      const el = document.getElementById(`field-${first}`);
      el?.focus();
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (isQuote) {
      // Open the tab during the tap (popup blockers), then point it to WhatsApp once the order is saved.
      const tab = window.open('', '_blank');
      const text = buildMessage(await ensureOrder());
      if (tab) {
        tab.opener = null;
        tab.location.href = waUrl(text);
      } else window.location.href = waUrl(text);
      return;
    }
    // Normally saved already (see the effect above); wait for it only if it's still on its way.
    const code = codeForNow ?? (pendingOrder.current?.key === orderKey ? await pendingOrder.current.promise : null);
    const text = buildMessage(code);
    if (!file) return openWhatsAppText(text);

    // Phones: share the screenshot + the order text straight into WhatsApp.
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      void navigator.clipboard?.writeText(text).catch(() => {}); // backup if the app drops the caption
      try {
        await navigator.share({ files: [file], text });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return; // the customer closed the share menu
      }
    }
    // Desktop / no file sharing: open the chat with the order written; they attach the image there.
    openWhatsAppText(text);
    setFallbackOpened(true);
  }

  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      /* clipboard not allowed: the value is visible anyway */
    }
  }

  const detailsDone = fields.every((f) => !f.required || (answers[f.key] ?? '').trim() !== '');

  let step = 0;
  return (
    <Grid templateColumns={{ base: '1fr', lg: plan ? 'minmax(0, 1fr) 320px' : '1fr' }} gap={6} alignItems="start">
      {/* ══ Steps ══════════════════════════════════════════════════════ */}
      <Stack gap={5} minW={0}>
        {/* Plan + duration, together in one simple card */}
        {plan && (
          <Step n={++step} title={t('step1')} done doneLabel={t('stepDone')}>
            <Stack gap={6}>
              {/* Plan */}
              {service.plans.length > 1 && (
                <Box>
                  <Text mb={2.5} fontSize="sm" fontWeight="semibold" color="gray.600">
                    {t('planLabel')}
                  </Text>
                  <SimpleGrid columns={{ base: 1, sm: Math.min(service.plans.length, 3) }} gap={2.5} role="radiogroup" aria-label={t('planLabel')}>
                    {service.plans.map((p) => {
                      const on = p.id === planId;
                      return (
                        <Box
                          as="button"
                          key={p.id}
                          role="radio"
                          aria-checked={on}
                          onClick={() => choosePlan(p.id)}
                          display="flex"
                          alignItems="center"
                          justifyContent="space-between"
                          gap={3}
                          px={4}
                          py={3.5}
                          rounded="xl"
                          textAlign="left"
                          bg={on ? 'brand.600' : 'brand.50'}
                          color={on ? 'white' : 'brand.800'}
                          boxShadow={on ? '0 12px 24px -14px rgba(12,88,86,0.8)' : 'none'}
                          transition="all .2s"
                          _hover={{ bg: on ? 'brand.600' : 'brand.100' }}
                          cursor="pointer"
                        >
                          <Text fontWeight="bold">{p.name}</Text>
                          <Text fontSize="sm" fontWeight="semibold" whiteSpace="nowrap" color={on ? 'accent.300' : 'gray.600'}>
                            {formatBif(p.priceBif, locale)}
                            <Box as="span" fontWeight="normal" opacity={0.8}>
                              {' '}
                              {t(`period.${p.period}`)}
                            </Box>
                          </Text>
                        </Box>
                      );
                    })}
                  </SimpleGrid>
                </Box>
              )}

              {/* Duration: one segmented bar */}
              <Box>
                <Text mb={2.5} fontSize="sm" fontWeight="semibold" color="gray.600">
                  {plan.period === 'ONE_TIME' ? t('quantity') : t('durationLabel')}
                </Text>
                <Box display="grid" gridTemplateColumns={{ base: `repeat(${Math.min(durations.length, 2)}, 1fr)`, sm: `repeat(${durations.length}, 1fr)` }} gap={1} p={1} rounded={{ base: "lg", sm: "full" }} bg="brand.50" role="radiogroup" aria-label={t('durationLabel')}>
                  {durations.map((n) => {
                    const on = n === qty;
                    return (
                      <Box
                        as="button"
                        key={n}
                        role="radio"
                        aria-checked={on}
                        onClick={() => setQty(n)}
                        py={2.5}
                        rounded={{ base: 'xl', sm: 'full' }}
                        fontSize={{ base: 'sm', md: 'md' }}
                        fontWeight="bold"
                        whiteSpace="nowrap"
                        bg={on ? 'white' : 'transparent'}
                        color={on ? 'brand.800' : 'gray.600'}
                        boxShadow={on ? '0 4px 12px -4px rgba(12,88,86,0.35)' : 'none'}
                        transition="all .2s"
                        _hover={{ color: 'brand.800' }}
                        cursor="pointer"
                      >
                        {t(`duration.${plan.period}`, { count: n })}
                      </Box>
                    );
                  })}
                </Box>
              </Box>

              {/* Total, always visible */}
              <HStack justify="space-between" align="center" gap={4} px={5} py={4} rounded="lg" bg="accent.50">
                <Box minW={0}>
                  <Text fontSize="sm" fontWeight="bold" color="brand.800">
                    {t('total')}
                  </Text>
                  <Text fontSize="xs" color="gray.600">
                    {service.plans.length > 1 || plan.name !== service.name ? `${plan.name} · ` : ''}
                    {qty > 1 ? `${formatBif(plan.priceBif, locale)} × ${durationLabel}` : durationLabel}
                  </Text>
                </Box>
                <Text fontSize={{ base: '2xl', md: '3xl' }} fontWeight="extrabold" color="brand.700" letterSpacing="-0.03em" whiteSpace="nowrap">
                  {totalText}
                </Text>
              </HStack>
              {plan.period === 'MONTH' && qty > 1 && (
                <Text mt={-3} fontSize="xs" color="gray.600">
                  {t('durationNote', { count: qty })}
                </Text>
              )}
            </Stack>
          </Step>
        )}

        {/* Details: only the service's own fields (e.g. the account email) */}
        {fields.length > 0 && (
        <Step n={++step} title={t('step2')} done={detailsDone} doneLabel={t('stepDone')}>
          {fields.map((f, i) => (
            <Field key={f.key} id={f.key} label={f.label[locale]} help={f.help?.[locale]} error={errors[f.key]} required={f.required} mt={i ? 4 : 0}>
              <Input
                id={`field-${f.key}`}
                aria-describedby={`hint-${f.key}`}
                aria-invalid={!!errors[f.key]}
                value={answers[f.key] ?? ''}
                onChange={(e) => setAnswers((a) => ({ ...a, [f.key]: e.target.value }))}
                type={f.type === 'EMAIL' ? 'email' : f.type === 'URL' ? 'url' : 'text'}
                inputMode={f.type === 'EMAIL' ? 'email' : f.type === 'URL' ? 'url' : 'text'}
                autoComplete={f.type === 'EMAIL' ? 'email' : 'off'}
                maxLength={300}
                size="lg"
              />
            </Field>
          ))}
        </Step>
        )}

        {/* Pay */}
        {plan && (
          <Step n={++step} title={t('step3')} done={!!file} doneLabel={t('stepDone')}>
            <SimpleGrid columns={2} gap={3} mb={4} role="radiogroup" aria-label={t('method')}>
              {(['LUMICASH', 'ECOCASH'] as const).map((m) => {
                const on = method === m;
                return (
                  <Box
                    as="button"
                    key={m}
                    role="radio"
                    aria-checked={on}
                    onClick={() => setMethod(m)}
                    position="relative"
                    display="flex"
                    flexDirection={{ base: 'column', sm: 'row' }}
                    alignItems="center"
                    gap={{ base: 2.5, sm: 4 }}
                    p={{ base: 4, sm: 5 }}
                    rounded="lg"
                    bg={on ? 'brand.600' : 'brand.50'}
                    color={on ? 'white' : 'brand.800'}
                    boxShadow={on ? '0 12px 24px -14px rgba(12,88,86,0.8)' : 'none'}
                    transition="all .2s"
                    _hover={{ bg: on ? 'brand.600' : 'brand.100' }}
                    cursor="pointer"
                  >
                    <PaymentLogo method={m} size={56} />
                    <Text fontSize={{ base: 'md', sm: 'lg' }} fontWeight="bold">
                      {t(`methods.${m}`)}
                    </Text>
                    {on && (
                      <Box position="absolute" top={2.5} right={2.5} w={6} h={6} rounded="full" display="grid" placeItems="center" bg="accent.500" color="brand.950">
                        <Check size={14} strokeWidth={3} />
                      </Box>
                    )}
                  </Box>
                );
              })}
            </SimpleGrid>

            <Box rounded="lg" overflow="hidden" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)">
              <Box p={5} bg="brand.600" color="white">
                <Text fontSize="sm" color="whiteAlpha.800">
                  {t('amountToPay')}
                </Text>
                <HStack justify="space-between" align="center" gap={3}>
                  <Text fontSize={{ base: '3xl', md: '4xl' }} fontWeight="extrabold" letterSpacing="-0.03em">
                    {totalText}
                  </Text>
                  <CopyButton onClick={() => copy('amount', String(total))} done={copied === 'amount'} label={t('copy')} doneLabel={t('copied')} dark />
                </HStack>
                {qty > 1 && (
                  <Text fontSize="sm" color="whiteAlpha.800">
                    {formatBif(plan.priceBif, locale)} × {durationLabel}
                  </Text>
                )}
              </Box>
              <Box p={5} bg="white">
                <Text fontSize="sm" color="brand.800" bg="accent.50" p={3} rounded="lg">
                  {t('payNote', { method: methodLabel })}
                </Text>
              </Box>
            </Box>
          </Step>
        )}

        {/* Screenshot + send */}
        <Step n={++step} title={isQuote ? t('stepQuote') : t('stepSend')}>
          {!isQuote && (
            <Box mb={5}>
              <input
                ref={fileInput}
                id="field-screenshot"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/heic,image/heif"
                onChange={(e) => pickFile(e.target.files?.[0])}
                style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
                aria-describedby="hint-screenshot"
              />
              {preview ? (
                <HStack gap={4} p={3} rounded="lg" bg="accent.50" align="center">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, never leaves the device */}
                  <img src={preview} alt={t('uploadPreviewAlt')} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 12, flexShrink: 0 }} />
                  <Stack gap={1} flex="1" minW={0}>
                    <HStack gap={1.5} color="brand.700" fontWeight="bold" fontSize="sm">
                      <Check size={16} />
                      <Text>{t('uploadReady')}</Text>
                    </HStack>
                    <Text fontSize="xs" color="gray.600" lineClamp={1}>
                      {codeForNow ? t('orderCode', { code: codeForNow }) : file?.name}
                    </Text>
                    <HStack gap={2} mt={1}>
                      <Button size="xs" variant="outline" rounded="full" colorPalette="brand" onClick={() => fileInput.current?.click()}>
                        <RefreshCw size={12} /> {t('uploadChange')}
                      </Button>
                      <Button size="xs" variant="ghost" rounded="full" colorPalette="red" onClick={removeFile}>
                        <Trash2 size={12} /> {t('uploadRemove')}
                      </Button>
                    </HStack>
                  </Stack>
                </HStack>
              ) : (
                <Box
                  as="button"
                  w="full"
                  onClick={() => fileInput.current?.click()}
                  onDragOver={(e: DragEvent) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e: DragEvent) => {
                    e.preventDefault();
                    setDragging(false);
                    pickFile(e.dataTransfer.files?.[0]);
                  }}
                  p={{ base: 6, md: 8 }}
                  rounded="lg"
                  borderWidth="2px"
                  borderStyle="dashed"
                  borderColor={errors.screenshot ? 'red.400' : dragging ? 'accent.500' : 'brand.200'}
                  bg={dragging ? 'accent.50' : 'brand.50'}
                  textAlign="center"
                  cursor="pointer"
                  transition="border-color .2s, background .2s"
                  _hover={{ borderColor: 'accent.400', bg: 'accent.50' }}
                >
                  <Stack align="center" gap={2}>
                    <Box w={14} h={14} rounded="lg" display="grid" placeItems="center" bg="white" color="accent.600" boxShadow="0 10px 24px -14px rgba(12,88,86,0.6)">
                      <ImagePlus size={26} />
                    </Box>
                    <Text fontWeight="bold" color="brand.800">
                      {t('uploadTitle')}
                    </Text>
                    <Text fontSize="sm" color="gray.600">
                      {t('uploadHint')}
                    </Text>
                  </Stack>
                </Box>
              )}
              <Text id="hint-screenshot" mt={2} fontSize="xs" color={errors.screenshot ? 'red.600' : 'gray.500'} role={errors.screenshot ? 'alert' : undefined}>
                {errors.screenshot ?? t('uploadPrivacy')}
              </Text>
            </Box>
          )}

          {!isQuote && !file && (
            <Text mb={3} fontSize="sm" color="accent.700" textAlign="center" fontWeight="semibold">
              {t('missingScreenshot')}
            </Text>
          )}
          <Button
            onClick={send}
            size="xl"
            w="full"
            rounded="full"
            fontWeight="bold"
            whiteSpace="normal"
            h="auto"
            py={4}
            color="white"
            style={{ background: WHATSAPP_GREEN }}
            _hover={{ opacity: 0.92 }}
            boxShadow="0 14px 30px -14px rgba(37,211,102,0.9)"
          >
            <WhatsAppLogo size={22} /> {isQuote ? t('quoteButton') : t('sendButton')}
          </Button>
          <Text mt={3} fontSize="sm" color="gray.600" textAlign="center">
            {isQuote ? t('quoteHint') : t('sendHintShare', { number: waNumber })}
          </Text>

          {fallbackOpened && (
            <HStack mt={4} p={4} rounded="lg" bg="brand.50" align="flex-start" gap={3} role="status">
              <Box mt={0.5} style={{ color: WHATSAPP_GREEN }}>
                <WhatsAppLogo size={20} />
              </Box>
              <Box fontSize="sm" color="brand.800">
                <Text fontWeight="bold">{t('fallbackTitle')}</Text>
                <Text>{t('fallbackDesc')}</Text>
              </Box>
            </HStack>
          )}
        </Step>
      </Stack>

      {/* ══ Summary (large screens): what is being bought, always in view ══ */}
      {plan && (
        <Box display={{ base: 'none', lg: 'block' }} position="sticky" top="88px">
          <Box rounded="lg" bg="white" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)" overflow="hidden">
            <Box p={5} borderBottomWidth="1px" borderColor="brand.50">
              <Text fontSize="xs" fontWeight="bold" letterSpacing="0.08em" textTransform="uppercase" color="accent.600" mb={3}>
                {t('summaryTitle')}
              </Text>
              <HStack gap={3}>
                <ServiceTile brand={service.brand} size={44} />
                <Box minW={0}>
                  <Text fontWeight="extrabold" color="brand.800" lineClamp={1}>
                    {service.name}
                  </Text>
                  <Text fontSize="sm" color="gray.600">
                    {plan.name}
                  </Text>
                </Box>
              </HStack>
            </Box>
            <Stack p={5} gap={2.5} fontSize="sm">
              <SummaryRow label={t('summaryDuration')}>{durationLabel}</SummaryRow>
              <SummaryRow label={t('summaryMethod')}>
                <HStack gap={2} justify="flex-end">
                  <PaymentLogo method={method} size={20} />
                  {methodLabel}
                </HStack>
              </SummaryRow>
              <Box h="1px" bg="brand.50" my={1} />
              <HStack justify="space-between" align="baseline">
                <Text fontWeight="bold" color="brand.800">
                  {t('total')}
                </Text>
                <Text fontSize="2xl" fontWeight="extrabold" color="brand.700" letterSpacing="-0.02em">
                  {totalText}
                </Text>
              </HStack>
            </Stack>
            <Stack px={5} pb={5} gap={2}>
              <Progress done label={t('progressPlan')} />
              <Progress done={!!file} label={t('progressPaid')} />
              <Progress done={false} label={t('progressSend')} />
            </Stack>
          </Box>
          <Stack mt={4} gap={3} px={1} fontSize="sm" color="brand.800">
            <Trust icon={<ShieldCheck size={16} />}>{t('trust1')}</Trust>
            <Trust icon={<Zap size={16} />}>{t('trust2')}</Trust>
            <Trust icon={<MessageCircle size={16} />}>{t('trust3')}</Trust>
          </Stack>
        </Box>
      )}
    </Grid>
  );
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <HStack justify="space-between" gap={3}>
      <Text color="gray.600">{label}</Text>
      <Box fontWeight="semibold" color="brand.800" textAlign="end">
        {children}
      </Box>
    </HStack>
  );
}

function Progress({ done, label }: { done: boolean; label: string }) {
  return (
    <HStack gap={2.5} fontSize="sm" color={done ? 'brand.700' : 'gray.500'}>
      {done ? (
        <Box w={5} h={5} rounded="full" bg="brand.600" color="white" display="grid" placeItems="center" flexShrink={0}>
          <Check size={12} strokeWidth={3} />
        </Box>
      ) : (
        <CircleDashed size={20} />
      )}
      <Text fontWeight={done ? 'semibold' : 'normal'}>{label}</Text>
    </HStack>
  );
}

function Trust({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <HStack gap={2.5} align="flex-start">
      <Box mt="1px" color="accent.600" flexShrink={0}>
        {icon}
      </Box>
      <Text>{children}</Text>
    </HStack>
  );
}

/* ── small building blocks ─────────────────────────────────────────────── */

function Step({ n, title, done = false, doneLabel, children }: { n: number; title: string; done?: boolean; doneLabel?: string; children: ReactNode }) {
  return (
    <Box as="section" p={{ base: 5, md: 6 }} rounded="lg" bg="white" boxShadow="0 6px 18px -10px rgba(12,88,86,0.25)">
      <HStack gap={3} mb={5}>
        {done ? (
          <Box w="30px" h="30px" flexShrink={0} rounded="full" bg="brand.600" color="white" display="grid" placeItems="center" aria-label={doneLabel} title={doneLabel}>
            <Check size={16} strokeWidth={3} />
          </Box>
        ) : (
        <Box
          w="30px"
          h="27px"
          flexShrink={0}
          bg="accent.500"
          color="brand.950"
          fontSize="sm"
          fontWeight="extrabold"
          display="flex"
          alignItems="flex-end"
          justifyContent="center"
          pb="2px"
          css={{ clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' }}
        >
          {n}
        </Box>
        )}
        <Text as="h2" fontWeight="extrabold" fontSize="lg" color="brand.700" letterSpacing="-0.01em">
          {title}
        </Text>
      </HStack>
      {children}
    </Box>
  );
}

function Field({
  id,
  label,
  help,
  error,
  required = true,
  mt,
  children,
}: {
  id: string;
  label: string;
  help?: string;
  error?: string;
  required?: boolean;
  mt?: number;
  children: ReactNode;
}) {
  return (
    <Stack gap={1.5} mt={mt}>
      <Text asChild fontSize="sm" fontWeight="semibold" color="brand.800">
        <label htmlFor={`field-${id}`}>
          {label}
          {required && (
            <Box as="span" color="accent.600">
              {' '}
              *
            </Box>
          )}
        </label>
      </Text>
      <Box
        css={{
          '& input': { borderColor: error ? 'var(--chakra-colors-red-400)' : 'var(--chakra-colors-brand-100)', background: 'var(--chakra-colors-gray-50)' },
          '& input:focus-visible': { borderColor: 'var(--chakra-colors-brand-500)', outlineColor: 'var(--chakra-colors-brand-500)' },
        }}
      >
        {children}
      </Box>
      <Text id={`hint-${id}`} fontSize="xs" color={error ? 'red.600' : 'gray.500'} role={error ? 'alert' : undefined}>
        {error ?? help}
      </Text>
    </Stack>
  );
}

function CopyButton({ onClick, done, label, doneLabel, dark = false }: { onClick: () => void; done: boolean; label: string; doneLabel: string; dark?: boolean }) {
  return (
    <Button
      onClick={onClick}
      size="sm"
      rounded="full"
      variant="outline"
      flexShrink={0}
      color={dark ? 'white' : 'brand.700'}
      borderColor={dark ? 'whiteAlpha.400' : 'brand.200'}
      _hover={{ bg: dark ? 'whiteAlpha.100' : 'brand.50' }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? doneLabel : label}
    </Button>
  );
}
