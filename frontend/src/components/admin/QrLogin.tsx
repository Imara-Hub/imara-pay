'use client';

/**
 * Computer side of "scan to log in": shows a QR code and a number, checks every 2 s whether a
 * signed-in phone approved it, and signs in when it did. A new code is made when one expires.
 */
import { Box, Button, Flex, Spinner, Stack, Text } from '@chakra-ui/react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi, errorText } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

type Qr = { qrSvg: string; matchNumber: number; expiresAt: string };
type State = 'LOADING' | 'WAITING' | 'DENIED' | 'EXPIRED' | 'DONE' | 'ERROR';

export function QrLogin({ onDone }: { onDone: () => void }) {
  const [qr, setQr] = useState<Qr | null>(null);
  const [state, setState] = useState<State>('LOADING');
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const renewals = useRef(0);

  const create = useCallback(() => {
    setState('LOADING');
    setError(null);
    adminApi<Qr>('/auth/qr', { method: 'POST' })
      .then((r) => {
        setQr(r);
        setState('WAITING');
      })
      .catch((e) => {
        setError(errorText(e));
        setState('ERROR');
      });
  }, []);

  useEffect(() => create(), [create]);

  // ask the server every 2 s while waiting
  useEffect(() => {
    if (state !== 'WAITING') return;
    const t = setInterval(async () => {
      try {
        const { status } = await adminApi<{ status: string }>('/auth/qr/status');
        if (status === 'DONE') {
          setState('DONE');
          onDone();
        } else if (status === 'DENIED') setState('DENIED');
        else if (status === 'EXPIRED') setState('EXPIRED');
      } catch {
        /* a missed check is fine: the next one tries again */
      }
    }, 2000);
    return () => clearInterval(t);
  }, [state, onDone]);

  // countdown; a few automatic renewals, then wait for a click (no endless codes on an idle screen)
  useEffect(() => {
    if (state !== 'WAITING' || !qr) return;
    const tick = () => {
      const s = Math.max(0, Math.round((new Date(qr.expiresAt).getTime() - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        if (renewals.current < 4) {
          renewals.current++;
          create();
        } else setState('EXPIRED');
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [state, qr, create]);

  const fresh = () => {
    renewals.current = 0;
    create();
  };

  return (
    <Flex gap={{ base: '5', sm: '6' }} direction={{ base: 'column', sm: 'row' }} align={{ base: 'center', sm: 'start' }}>
      <Box position="relative" w="200px" h="200px" flexShrink={0} rounded="xl" borderWidth="1px" borderColor="gray.200" bg="white" p="2.5">
        {qr && state !== 'LOADING' && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.qrSvg)}`}
            alt="QR code to log in with your phone"
            width={178}
            height={178}
            style={{ filter: state === 'WAITING' ? undefined : 'blur(4px)', opacity: state === 'WAITING' ? 1 : 0.35 }}
          />
        )}
        {state !== 'WAITING' && (
          <Flex position="absolute" inset="0" align="center" justify="center" direction="column" gap="2" textAlign="center" px="4">
            {state === 'LOADING' || state === 'DONE' ? (
              <Spinner color={BRAND_TEAL} />
            ) : (
              <Button size="sm" bg={BRAND_TEAL} color="white" onClick={fresh}>
                <RefreshCw size={14} /> New code
              </Button>
            )}
          </Flex>
        )}
      </Box>

      <Stack gap="3" flex="1" minW="0">
        {state === 'DENIED' ? (
          <Text fontSize="sm" color="red.600" fontWeight="600" role="alert">
            The login was refused on the phone. Make a new code to try again.
          </Text>
        ) : state === 'EXPIRED' ? (
          <Text fontSize="sm" color="gray.600" role="status">
            The code expired. Make a new one when you are ready.
          </Text>
        ) : state === 'ERROR' ? (
          <Text fontSize="sm" color="red.600" role="alert">
            {error}
          </Text>
        ) : state === 'DONE' ? (
          <Text fontSize="sm" color="green.700" fontWeight="600" role="status">
            Approved. Signing you in…
          </Text>
        ) : (
          <>
            <Stack gap="2" fontSize="sm" color="gray.700">
              <Step n={1}>
                Open the <b>Imara Pay Admin</b> app on your phone (already signed in).
              </Step>
              <Step n={2}>
                Tap <b>Log in a computer</b> and scan this code.
              </Step>
              <Step n={3}>On the phone, pick this number:</Step>
            </Stack>
            <Flex align="center" gap="3">
              <Flex
                w="16"
                h="16"
                rounded="xl"
                align="center"
                justify="center"
                bg="teal.50"
                color={BRAND_TEAL}
                fontSize="3xl"
                fontWeight="800"
                fontVariantNumeric="tabular-nums"
                aria-label={`Number to pick: ${qr?.matchNumber ?? ''}`}
              >
                {qr?.matchNumber ?? '··'}
              </Flex>
              <Text fontSize="xs" color="gray.500">
                Code valid {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
              </Text>
            </Flex>
          </>
        )}
        <Flex gap="2" align="start" fontSize="xs" color="gray.500" pt="1">
          <Box pt="0.5" flexShrink={0}>
            <ShieldCheck size={13} />
          </Box>
          <Text>Only a team member already signed in on their phone can approve. Never scan a code someone sends you.</Text>
        </Flex>
      </Stack>
    </Flex>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <Flex gap="2.5" align="start">
      <Flex w="5" h="5" rounded="full" bg="gray.100" color="gray.700" fontSize="xs" fontWeight="700" align="center" justify="center" flexShrink={0} mt="0.5">
        {n}
      </Flex>
      <Text>{children}</Text>
    </Flex>
  );
}

