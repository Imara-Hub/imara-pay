'use client';

/**
 * Joining the team: the invite link (sent by an owner) leads here.
 * Choose a password, then set up the 2-step code. No other way to create an account.
 */
import { Badge, Field, Input, Spinner, Stack, Text } from '@chakra-ui/react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { AuthFrame, authInput, FormError, PasswordInput, PrimaryButton } from '@/components/admin/AuthFrame';
import { TwoStepForm } from '@/components/admin/TwoStepForm';
import { adminApi, type AdminRole, errorText } from '@/lib/adminApi';
import { BRAND_TEAL } from '@/theme/brand';

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [invite, setInvite] = useState<{ email: string; role: AdminRole } | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [step, setStep] = useState<'PASSWORD' | 'ENROLL'>('PASSWORD');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi<{ email: string; role: AdminRole }>(`/auth/invite/${encodeURIComponent(token)}`)
      .then(setInvite)
      .catch((e) => setInvalid(errorText(e)));
  }, [token]);

  // after the account exists, a failed code step continues on the normal login page
  const toLogin = useCallback(() => router.replace('/admin/login'), [router]);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (password.length < 12) return setError('The password needs at least 12 characters.');
    if (password !== confirm) return setError('The two passwords are different.');
    setBusy(true);
    setError(null);
    try {
      await adminApi(`/auth/invite/${encodeURIComponent(token)}`, { method: 'POST', body: { password } });
      setPassword('');
      setConfirm('');
      setStep('ENROLL');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (invalid) {
    return (
      <AuthFrame step="Invitation" title="Link not valid" subtitle={invalid}>
        <Link href="/admin/login" style={{ color: BRAND_TEAL, fontSize: 14, fontWeight: 600 }}>
          Go to the login page →
        </Link>
      </AuthFrame>
    );
  }
  if (!invite) {
    return (
      <AuthFrame step="Invitation" title="Checking your invite…">
        <Spinner color={BRAND_TEAL} />
      </AuthFrame>
    );
  }
  if (step === 'ENROLL') {
    return (
      <AuthFrame progress={{ current: 2, total: 2 }} step="Last step" title="Protect your account" subtitle="Link an authenticator app once. After this, each login asks for its 6-digit code.">
        <TwoStepForm mode="ENROLL" onDone={() => router.replace('/admin')} onRestart={toLogin} />
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      progress={{ current: 1, total: 2 }}
      step="Invitation"
      title="Join the Imara Pay team"
      subtitle={
        <>
          You were invited as{' '}
          <Badge colorPalette={invite.role === 'OWNER' ? 'orange' : 'teal'} verticalAlign="baseline">
            {invite.role === 'OWNER' ? 'owner' : 'staff'}
          </Badge>
          . Choose your password.
        </>
      }
    >
      <form onSubmit={create}>
        <Stack gap="5">
          <Field.Root>
            <Field.Label fontWeight="600">Email</Field.Label>
            <Input {...authInput} value={invite.email} readOnly color="gray.600" autoComplete="username" />
          </Field.Root>
          <Field.Root required>
            <Field.Label fontWeight="600">Password</Field.Label>
            <PasswordInput autoComplete="new-password" placeholder="At least 12 characters" value={password} onChange={setPassword} />
            <Field.HelperText>At least 12 characters. A short sentence is easy to remember.</Field.HelperText>
          </Field.Root>
          <Field.Root required>
            <Field.Label fontWeight="600">Repeat the password</Field.Label>
            <PasswordInput autoComplete="new-password" value={confirm} onChange={setConfirm} />
          </Field.Root>
          <PrimaryButton mt="1" loading={busy}>
            Create my account
          </PrimaryButton>
        </Stack>
      </form>
      <FormError>{error}</FormError>
      <Text mt="5" fontSize="xs" color="gray.500" textAlign="center">
        This link works once and ends 7 days after it was made.
      </Text>
    </AuthFrame>
  );
}
