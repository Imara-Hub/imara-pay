'use client';

/**
 * The 2-step code: first time = scan a QR code then confirm a code (ENROLL),
 * afterwards = type the current code (TOTP). The six boxes send the code by
 * themselves once the last digit is in (pasting a whole code works too).
 */
import { Box, Code, Flex, PinInput, Stack, Text } from '@chakra-ui/react';
import { Smartphone } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AdminApiError, adminApi, errorText } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';
import { FormError, PrimaryButton } from './AuthFrame';

const EMPTY = ['', '', '', '', '', ''];

export function TwoStepForm({ mode, onDone, onRestart }: { mode: 'ENROLL' | 'TOTP'; onDone: () => void; onRestart: (message: string) => void }) {
  const [enroll, setEnroll] = useState<{ secret: string; qrSvg: string } | null>(null);
  const [digits, setDigits] = useState<string[]>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (mode !== 'ENROLL') return;
    adminApi<{ secret: string; qrSvg: string }>('/auth/enroll')
      .then(setEnroll)
      .catch((e) => onRestart(errorText(e)));
  }, [mode, onRestart]);

  async function send(code: string) {
    if (sending.current || code.length !== 6) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await adminApi(mode === 'ENROLL' ? '/auth/enroll' : '/auth/totp', { method: 'POST', body: { code } });
      onDone();
    } catch (err) {
      // the half-open session is gone: back to the password
      if (err instanceof AdminApiError && (err.code === 'TOO_MANY_ATTEMPTS' || err.code === 'UNAUTHORIZED')) return onRestart(errorText(err));
      setError(errorText(err));
      setDigits(EMPTY);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    send(digits.join(''));
  }

  const boxes = (
    <PinInput.Root
      otp
      type="numeric"
      autoFocus
      size="xl"
      value={digits}
      onValueChange={(e) => setDigits(e.value)}
      onValueComplete={(e) => send(e.valueAsString)}
      disabled={busy}
      invalid={!!error}
      aria-label="6-digit code"
    >
      <PinInput.HiddenInput />
      <PinInput.Control display="flex" gap={{ base: '1.5', sm: '2' }} justifyContent="space-between">
        {EMPTY.map((_, i) => (
          <PinInput.Input
            key={i}
            index={i}
            flex="1"
            minW="0"
            h={{ base: '12', sm: '14' }}
            rounded="xl"
            fontSize="2xl"
            fontWeight="700"
            bg="gray.50"
            borderColor="gray.200"
            _focusVisible={{ bg: 'white', borderColor: BRAND_TEAL, boxShadow: '0 0 0 4px rgba(12,88,86,0.12)', outline: 'none' }}
            ms={i === 3 ? { base: '2', sm: '3' } : undefined}
          />
        ))}
      </PinInput.Control>
    </PinInput.Root>
  );

  return (
    <form onSubmit={submit}>
      <Stack gap="6">
        {mode === 'ENROLL' && (
          <Stack gap="4" fontSize="sm">
            <Step n={1}>
              Install <b>Google Authenticator</b>, Authy or Microsoft Authenticator on your phone.
            </Step>
            <Step n={2}>
              Tap <b>+</b> in the app and scan this code.
            </Step>
            <Flex gap="4" align="center" p="4" rounded="2xl" bg="gray.50" borderWidth="1px" borderColor="gray.100" direction={{ base: 'column', sm: 'row' }}>
              <Box p="2" rounded="xl" bg="white" boxShadow="0 6px 20px -10px rgba(4,32,30,0.35)" flexShrink={0}>
                {enroll ? (
                  /* eslint-disable-next-line @next/next/no-img-element -- SVG made by our API; as an image it can't run scripts */
                  <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(enroll.qrSvg)}`} alt="QR code for your authenticator app" width={148} height={148} />
                ) : (
                  <Box w="148px" h="148px" bg="gray.100" rounded="md" />
                )}
              </Box>
              <Box fontSize="xs" color="gray.600" textAlign={{ base: 'center', sm: 'start' }}>
                <Flex align="center" gap="1.5" justify={{ base: 'center', sm: 'start' }} fontWeight="600" color="gray.800" mb="1">
                  <Smartphone size={14} /> Can&apos;t scan?
                </Flex>
                Enter this key by hand in the app:
                {enroll && (
                  <Code display="block" mt="2" px="2" py="1.5" fontSize="xs" wordBreak="break-all" bg="white" rounded="md">
                    {enroll.secret.match(/.{1,4}/g)?.join(' ')}
                  </Code>
                )}
              </Box>
            </Flex>
            <Step n={3}>Type the 6-digit code the app shows for Imara Pay.</Step>
          </Stack>
        )}
        {boxes}
        <PrimaryButton loading={busy} disabled={digits.join('').length !== 6}>
          {mode === 'ENROLL' ? 'Confirm and enter' : 'Enter the admin'}
        </PrimaryButton>
      </Stack>
      <FormError>{error}</FormError>
    </form>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <Flex gap="3" align="start">
      <Flex w="6" h="6" rounded="full" bg={BRAND_TEAL} color="white" fontWeight="700" fontSize="xs" align="center" justify="center" flexShrink={0}>
        {n}
      </Flex>
      <Text pt="0.5" color="gray.700">
        {children}
      </Text>
    </Flex>
  );
}
