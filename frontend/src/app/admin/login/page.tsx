'use client';

/**
 * Admin login: email + password, then the 2-step code (set up on the first login).
 * While the database has no admin at all, this page instead offers the one-time
 * "create the owner account" form. Once an account exists that form is gone for good:
 * new people join with an invite link.
 * On a computer, a team member can also log in by scanning a QR code with their signed-in phone.
 */
import { Box, Field, Flex, Input, InputGroup, Spinner, Stack, Text } from '@chakra-ui/react';
import { KeyRound, Mail, QrCode, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { AuthFrame, authInput, FormError, PasswordInput, PrimaryButton } from '@/components/admin/AuthFrame';
import { QrLogin } from '@/components/admin/QrLogin';
import { TwoStepForm } from '@/components/admin/TwoStepForm';
import { AdminApiError, adminApi, errorText } from '@/lib/adminApi';
import { takeAfterLogin } from '@/lib/afterLogin';
import { BRAND_TEAL } from '@/theme/brand';

type Step = 'LOADING' | 'SETUP' | 'PASSWORD' | 'TOTP' | 'ENROLL';

/** After login: back to a waiting "log in a computer" approval, else the dashboard. */
function goAfterLogin(router: ReturnType<typeof useRouter>) {
  const next = takeAfterLogin();
  if (next === '/admin') router.replace('/admin');
  else window.location.replace(next); // keeps the #key
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('LOADING');
  const [firstOwner, setFirstOwner] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // computers get both ways in; phones are where the QR is scanned, so they start with the password
  const [method, setMethod] = useState<'password' | 'qr'>('password');
  const done = useCallback(() => goAfterLogin(router), [router]);

  useEffect(() => {
    adminApi<{ open: boolean }>('/auth/setup')
      .then(({ open }) => setStep(open ? 'SETUP' : 'PASSWORD'))
      .catch(() => setStep('PASSWORD'));
  }, []);

  const restart = useCallback((message: string) => {
    setStep('PASSWORD');
    setError(message || null);
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function onPassword(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      const { next } = await adminApi<{ next: 'TOTP' | 'ENROLL' }>('/auth/login', { method: 'POST', body: { email, password } });
      setPassword('');
      setStep(next);
    });
  }

  function onSetup(e: FormEvent) {
    e.preventDefault();
    if (password.length < 12) return setError('The password needs at least 12 characters.');
    if (password !== confirm) return setError('The two passwords are different.');
    run(async () => {
      try {
        await adminApi('/auth/setup', { method: 'POST', body: { email, password } });
      } catch (err) {
        // someone finished the setup meanwhile: normal login from now on
        if (err instanceof AdminApiError && err.code === 'SETUP_CLOSED') setStep('PASSWORD');
        throw err;
      }
      setPassword('');
      setConfirm('');
      setFirstOwner(true);
      setStep('ENROLL');
    });
  }

  if (step === 'LOADING') {
    return (
      <AuthFrame title="Admin" subtitle="One moment…">
        <Spinner color={BRAND_TEAL} />
      </AuthFrame>
    );
  }

  if (step === 'TOTP' || step === 'ENROLL') {
    return (
      <AuthFrame
        progress={{ current: 2, total: 2 }}
        step={step === 'ENROLL' ? (firstOwner ? 'Last step · owner account' : 'Last step · first login') : 'Step 2 of 2'}
        title={step === 'ENROLL' ? 'Protect your account' : 'Enter your code'}
        subtitle={
          step === 'ENROLL' ? (
            'Link an authenticator app once. After this, each login asks for its 6-digit code.'
          ) : (
            <>
              Open your authenticator app. Logging in as{' '}
              <Text as="span" fontWeight="600" color="gray.800">
                {email}
              </Text>
            </>
          )
        }
      >
        <TwoStepForm mode={step} onDone={done} onRestart={restart} />
        <Flex justify="center" mt="6">
          <Text as="button" fontSize="sm" color="gray.600" fontWeight="500" _hover={{ color: BRAND_TEAL }} onClick={() => restart('')}>
            ← Use another account
          </Text>
        </Flex>
      </AuthFrame>
    );
  }

  const emailField = (
    <Field.Root required>
      <Field.Label fontWeight="600">Email</Field.Label>
      <InputGroup w="full" startElement={<Mail size={17} />}>
        <Input {...authInput} type="email" autoComplete="username" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </InputGroup>
    </Field.Root>
  );

  if (step === 'SETUP') {
    return (
      <AuthFrame
        progress={{ current: 1, total: 2 }}
        step="First-time setup"
        title="Create the owner account"
        subtitle="No admin exists yet. The account you create here becomes the owner, with access to everything."
      >
        <form onSubmit={onSetup}>
          <Stack gap="5">
            {emailField}
            <Field.Root required>
              <Field.Label fontWeight="600">Password</Field.Label>
              <PasswordInput autoComplete="new-password" placeholder="At least 12 characters" value={password} onChange={setPassword} />
              <StrengthBar password={password} />
            </Field.Root>
            <Field.Root required>
              <Field.Label fontWeight="600">Repeat the password</Field.Label>
              <PasswordInput autoComplete="new-password" value={confirm} onChange={setConfirm} />
            </Field.Root>
            <PrimaryButton mt="1" loading={busy}>
              Create the owner account
            </PrimaryButton>
          </Stack>
        </form>
        <FormError>{error}</FormError>
        <Flex mt="6" gap="3" p="4" rounded="xl" bg="orange.50" borderWidth="1px" borderColor="orange.100" fontSize="sm" color="orange.900">
          <Box flexShrink={0} pt="0.5">
            <Sparkles size={16} />
          </Box>
          <Text>This form shows only once. As soon as the owner account exists, it disappears: other people join with an invite link from the Team page.</Text>
        </Flex>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame step="Imara Pay admin" title="Welcome back" subtitle="Log in to manage orders, prices and your team.">
      <Flex p="1" mb="6" bg="gray.100" rounded="xl" gap="1" role="tablist" aria-label="How to log in">
        {(
          [
            ['password', 'Email & password', KeyRound],
            ['qr', 'Scan with phone', QrCode],
          ] as const
        ).map(([id, label, Icon]) => {
          const on = method === id;
          return (
            <Flex
              as="button"
              key={id}
              role="tab"
              aria-selected={on}
              onClick={() => {
                setMethod(id);
                setError(null);
              }}
              flex="1"
              align="center"
              justify="center"
              gap="2"
              py="2"
              rounded="lg"
              fontSize="sm"
              fontWeight="600"
              bg={on ? 'white' : 'transparent'}
              color={on ? 'gray.900' : 'gray.600'}
              boxShadow={on ? 'sm' : undefined}
              cursor="pointer"
            >
              <Icon size={15} /> {label}
            </Flex>
          );
        })}
      </Flex>
      {method === 'qr' ? (
        <QrLogin onDone={done} />
      ) : (
      <>
      <form onSubmit={onPassword}>
        <Stack gap="5">
          {emailField}
          <Field.Root required>
            <Field.Label fontWeight="600">Password</Field.Label>
            <PasswordInput autoComplete="current-password" placeholder="Your password" value={password} onChange={setPassword} />
          </Field.Root>
          <PrimaryButton mt="1" loading={busy}>
            Continue
          </PrimaryButton>
        </Stack>
      </form>
      <FormError>{error}</FormError>
      </>
      )}
      <Box mt="8" pt="6" borderTopWidth="1px" borderColor="gray.100">
        <Stack gap="2" fontSize="sm" color="gray.600">
          <Text>
            <Text as="span" fontWeight="600" color="gray.800">
              New to the team?
            </Text>{' '}
            Open the invite link the owner sent you.
          </Text>
          <Text>
            <Text as="span" fontWeight="600" color="gray.800">
              Forgot your password?
            </Text>{' '}
            Ask the owner to remove and re-invite you.
          </Text>
        </Stack>
      </Box>
    </AuthFrame>
  );
}

/** Simple length/variety meter: a hint, not a rule (the rule is 12+ characters). */
function StrengthBar({ password }: { password: string }) {
  if (!password) return <Field.HelperText>A short sentence is long and easy to remember.</Field.HelperText>;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  const score = password.length < 12 ? 1 : password.length >= 16 || variety >= 3 ? 3 : 2;
  const label = ['', 'Too short', 'Good', 'Strong'][score];
  const color = ['', 'red.500', 'orange.400', 'green.500'][score];
  return (
    <Flex align="center" gap="3" mt="1" w="full">
      <Flex gap="1" flex="1">
        {[1, 2, 3].map((i) => (
          <Box key={i} h="1" flex="1" rounded="full" bg={i <= score ? color : 'gray.200'} transition="background 0.2s" />
        ))}
      </Flex>
      <Text fontSize="xs" fontWeight="600" color={color} minW="16" textAlign="end">
        {label}
      </Text>
    </Flex>
  );
}
