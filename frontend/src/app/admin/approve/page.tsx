'use client';

/**
 * Phone side of "scan to log in": opened from the QR code on a computer
 * (/admin/approve#<id>.<key>; the key is in the #, so it never reaches a server log).
 * Shows which device asks, then the member picks the number shown on the computer.
 */
import { Box, Button, Flex, Grid, Spinner, Stack, Text } from '@chakra-ui/react';
import { CheckCircle2, Laptop, ShieldAlert, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AuthFrame, FormError } from '@/components/admin/AuthFrame';
import { AdminApiError, adminApi, errorText } from '@/lib/adminApi';
import { rememberApproveLink } from '@/lib/afterLogin';
import { BRAND_TEAL } from '@/theme/brand';

type Look = { device: string; createdAt: string; expiresAt: string; choices: number[]; you: string };
type State = 'LOADING' | 'SIGN_IN' | 'ASK' | 'APPROVED' | 'DENIED' | 'GONE';

export default function ApprovePage() {
  const [ref, setRef] = useState<{ id: string; key: string } | null>(null);
  const [look, setLook] = useState<Look | null>(null);
  const [state, setState] = useState<State>('LOADING');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | 'deny' | null>(null);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    const m = /^#([a-z0-9]{10,40})\.([A-Za-z0-9_-]{20,60})$/.exec(window.location.hash);
    if (!m) {
      setError('This page opens by scanning the QR code shown on a computer’s login page.');
      setState('GONE');
      return;
    }
    const r = { id: m[1]!, key: m[2]! };
    setRef(r);
    adminApi<Look>(`/auth/qr/${r.id}/look`, { method: 'POST', body: { key: r.key } })
      .then((l) => {
        setLook(l);
        setState('ASK');
        // the key has done its job: keep it out of the address bar and history
        history.replaceState(null, '', '/admin/approve');
      })
      .catch((e) => {
        if (e instanceof AdminApiError && e.status === 401) {
          rememberApproveLink(`/admin/approve${window.location.hash}`);
          setState('SIGN_IN');
        } else {
          setError(errorText(e));
          setState('GONE');
        }
      });
  }, []);

  useEffect(() => {
    if (state !== 'ASK' || !look) return;
    const tick = () => {
      const s = Math.max(0, Math.round((new Date(look.expiresAt).getTime() - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        setError('The code expired. Make a new one on the computer and scan again.');
        setState('GONE');
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [state, look]);

  async function approve(number: number) {
    if (!ref) return;
    setBusy(number);
    setError(null);
    try {
      await adminApi(`/auth/qr/${ref.id}/approve`, { method: 'POST', body: { key: ref.key, number } });
      setState('APPROVED');
    } catch (e) {
      setError(errorText(e));
      setState('GONE');
    } finally {
      setBusy(null);
    }
  }

  async function deny() {
    if (!ref) return;
    setBusy('deny');
    await adminApi(`/auth/qr/${ref.id}/deny`, { method: 'POST', body: { key: ref.key } }).catch(() => {});
    setBusy(null);
    setState('DENIED');
  }

  if (state === 'LOADING')
    return (
      <AuthFrame title="Log in a computer" subtitle="One moment…">
        <Spinner color={BRAND_TEAL} />
      </AuthFrame>
    );

  if (state === 'SIGN_IN')
    return (
      <AuthFrame step="Log in a computer" title="Sign in on this phone first" subtitle="Only a signed-in team member can approve a computer. After signing in you come straight back here.">
        <Button asChild w="full" h="12" bg={BRAND_TEAL} color="white" rounded="xl" fontWeight="700">
          <Link href="/admin/login">Sign in</Link>
        </Button>
        <Text fontSize="xs" color="gray.500" mt="4">
          The QR code on the computer lasts 2 minutes. If it runs out, make a new one there.
        </Text>
      </AuthFrame>
    );

  if (state === 'APPROVED' || state === 'DENIED') {
    const ok = state === 'APPROVED';
    return (
      <AuthFrame step="Log in a computer" title={ok ? 'Computer signed in' : 'Login refused'} subtitle={ok ? 'The computer opens the admin in a moment, as you.' : 'Nothing was signed in. If you didn’t try to log in yourself, tell the owner.'}>
        <Flex direction="column" align="center" py="4" gap="4">
          <Box color={ok ? 'green.500' : 'red.500'}>{ok ? <CheckCircle2 size={56} /> : <XCircle size={56} />}</Box>
          <Button asChild variant="outline" w="full" h="11" rounded="xl">
            <Link href="/admin">Back to the app</Link>
          </Button>
        </Flex>
      </AuthFrame>
    );
  }

  if (state === 'GONE' || !look)
    return (
      <AuthFrame step="Log in a computer" title="Can’t use this code" subtitle="Nothing was signed in.">
        <FormError>{error}</FormError>
        <Button asChild variant="outline" w="full" h="11" rounded="xl" mt="6">
          <Link href="/admin">Back to the app</Link>
        </Button>
      </AuthFrame>
    );

  return (
    <AuthFrame step="Log in a computer" title="Is this you?" subtitle={`A computer wants to open the admin as ${look.you}.`}>
      <Stack gap="5">
        <Flex gap="3" align="center" p="4" rounded="xl" bg="gray.50" borderWidth="1px" borderColor="gray.100">
          <Flex w="11" h="11" rounded="lg" bg="white" borderWidth="1px" borderColor="gray.200" align="center" justify="center" color={BRAND_TEAL} flexShrink={0}>
            <Laptop size={20} />
          </Flex>
          <Box minW="0">
            <Text fontWeight="700">{look.device}</Text>
            <Text fontSize="xs" color="gray.500">
              Asked just now · {left}s left
            </Text>
          </Box>
        </Flex>

        <Box>
          <Text fontWeight="700" mb="1">
            Pick the number shown on the computer
          </Text>
          <Text fontSize="sm" color="gray.600" mb="3">
            A wrong pick cancels the login.
          </Text>
          <Grid templateColumns="repeat(3, 1fr)" gap="3">
            {look.choices.map((n) => (
              <Button
                key={n}
                h="20"
                rounded="xl"
                variant="outline"
                borderWidth="2px"
                fontSize="3xl"
                fontWeight="800"
                fontVariantNumeric="tabular-nums"
                loading={busy === n}
                disabled={busy !== null}
                onClick={() => approve(n)}
                _hover={{ borderColor: BRAND_TEAL, bg: 'teal.50' }}
                aria-label={`Number ${n}`}
              >
                {n}
              </Button>
            ))}
          </Grid>
        </Box>

        <Flex gap="2.5" p="3" rounded="lg" bg="orange.50" color="orange.900" fontSize="xs">
          <Box flexShrink={0} pt="0.5">
            <ShieldAlert size={14} />
          </Box>
          <Text>Only approve if you are in front of that computer right now. Never approve a code someone sent you: they would get your access.</Text>
        </Flex>

        <Button variant="ghost" color="red.600" onClick={deny} loading={busy === 'deny'} disabled={busy !== null}>
          No, this isn’t me
        </Button>
        <FormError>{error}</FormError>
      </Stack>
    </AuthFrame>
  );
}
