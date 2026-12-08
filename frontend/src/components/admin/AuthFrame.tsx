'use client';

/**
 * Admin sign-in screens. Large screens: a dark brand side with a glimpse of the
 * order board, the form on the right. Phones: the form alone under the logo.
 */
import { Box, Button, type ButtonProps, Flex, Grid, Heading, HStack, Input, InputGroup, type InputProps, Stack, Text } from '@chakra-ui/react';
import { ArrowRight, Check, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Logo } from '@/components/public/Logo';
import { ServiceTile } from '@/components/public/ServiceTile';
import { BRAND_ORANGE, BRAND_TEAL } from '@/theme/brand';

const INK = '#04201E';

/** Shared look for the sign-in inputs. */
export const authInput: InputProps = {
  size: 'lg',
  h: '12',
  rounded: 'xl',
  bg: 'gray.50',
  borderColor: 'gray.200',
  fontSize: 'md',
  _hover: { borderColor: 'gray.300' },
  _focusVisible: { bg: 'white', borderColor: BRAND_TEAL, boxShadow: `0 0 0 4px rgba(12,88,86,0.12)`, outline: 'none' },
};

export function PrimaryButton({ children, ...rest }: ButtonProps) {
  return (
    <Button
      type="submit"
      h="12"
      rounded="xl"
      fontSize="md"
      fontWeight="700"
      color="white"
      bg={BRAND_TEAL}
      boxShadow="0 10px 24px -12px rgba(12,88,86,0.7)"
      _hover={{ bg: '#0a4846', transform: 'translateY(-1px)' }}
      _active={{ transform: 'translateY(0)' }}
      transition="all 0.15s"
      {...rest}
    >
      {children}
      <ArrowRight size={18} />
    </Button>
  );
}

export function AuthFrame({
  title,
  subtitle,
  step,
  progress,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  /** small label above the title */
  step?: string;
  /** e.g. { current: 2, total: 2 } draws the step bar */
  progress?: { current: number; total: number };
  children: ReactNode;
}) {
  return (
    <Grid minH="100dvh" templateColumns={{ base: '1fr', lg: 'minmax(0, 1.05fr) minmax(0, 1fr)' }} bg="white">
      <BrandSide />

      <Flex direction="column" minH="100dvh" position="relative">
        {/* signature stripe on phones */}
        <Box display={{ lg: 'none' }} h="1" style={{ background: `linear-gradient(90deg, ${BRAND_TEAL}, ${BRAND_ORANGE})` }} />
        <Flex display={{ lg: 'none' }} px="6" pt="6">
          <Logo height={32} eager />
        </Flex>

        <Flex flex="1" align="center" justify="center" px={{ base: '6', md: '10' }} py={{ base: '8', md: '12' }}>
          <Box w="full" maxW="400px">
            {progress && (
              <HStack gap="1.5" mb="6" aria-label={`Step ${progress.current} of ${progress.total}`}>
                {Array.from({ length: progress.total }, (_, i) => (
                  <Box
                    key={i}
                    h="1.5"
                    flex="1"
                    rounded="full"
                    bg={i < progress.current ? BRAND_TEAL : 'gray.200'}
                    transition="background 0.3s"
                  />
                ))}
              </HStack>
            )}
            {step && (
              <Text fontSize="xs" fontWeight="700" letterSpacing="0.12em" textTransform="uppercase" color="orange.500" mb="3">
                {step}
              </Text>
            )}
            <Heading as="h1" fontSize={{ base: '3xl', md: '4xl' }} lineHeight="1.1" letterSpacing="-0.02em" fontWeight="800" color={INK} mb="3">
              {title}
            </Heading>
            {subtitle && (
              <Text color="gray.600" fontSize="md" mb="8">
                {subtitle}
              </Text>
            )}
            {!subtitle && <Box mb="6" />}
            {children}
          </Box>
        </Flex>

        <Flex justify="center" align="center" gap="2" pb="6" px="6" fontSize="xs" color="gray.500">
          <LockKeyhole size={13} />
          <Text>Private area for the Imara Pay team · password + 2-step code</Text>
        </Flex>
      </Flex>
    </Grid>
  );
}

/* ── The dark brand side (large screens only) ─────────────────────────── */

const GLIMPSE = [
  { brand: 'chatgpt', name: 'ChatGPT Plus', code: 'IP-7K2M9Q', status: 'Payment sent', color: '#F7931E' },
  { brand: 'netflix', name: 'Netflix Premium', code: 'IP-3XR8DA', status: 'Activating', color: '#38BDF8' },
  { brand: 'spotify', name: 'Spotify Family', code: 'IP-Q5N2WE', status: 'Activated', color: '#4ADE80' },
];

function BrandSide() {
  return (
    <Flex
      display={{ base: 'none', lg: 'flex' }}
      direction="column"
      justify="space-between"
      position="sticky"
      top="0"
      h="100dvh"
      px={{ lg: '12', xl: '16' }}
      py="10"
      color="white"
      overflow="hidden"
      style={{
        background: [
          'radial-gradient(70% 55% at 15% 0%, rgba(20,150,140,0.55) 0%, transparent 70%)',
          'radial-gradient(55% 45% at 100% 100%, rgba(247,147,30,0.42) 0%, transparent 70%)',
          `linear-gradient(160deg, #0A3F3C 0%, ${INK} 100%)`,
        ].join(','),
      }}
    >
      {/* dot grid, fading out towards the bottom */}
      <Box
        position="absolute"
        inset="0"
        pointerEvents="none"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          maskImage: 'linear-gradient(180deg, black 0%, transparent 85%)',
          WebkitMaskImage: 'linear-gradient(180deg, black 0%, transparent 85%)',
        }}
      />

      <Flex position="relative" justify="space-between" align="center">
        <Logo variant="white" height={38} eager />
        <HStack gap="2" px="3" py="1.5" rounded="full" bg="whiteAlpha.100" borderWidth="1px" borderColor="whiteAlpha.200" fontSize="xs" fontWeight="600">
          <Box w="2" h="2" rounded="full" bg="#4ADE80" boxShadow="0 0 0 3px rgba(74,222,128,0.25)" />
          Admin
        </HStack>
      </Flex>

      <Box position="relative" maxW="520px">
        <Heading as="p" fontSize={{ lg: '5xl', xl: '6xl' }} lineHeight="1.02" letterSpacing="-0.03em" fontWeight="800" mb="5">
          Every order,
          <br />
          <Box as="span" style={{ background: `linear-gradient(90deg, #FFC46B, ${BRAND_ORANGE})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
            under control.
          </Box>
        </Heading>
        <Text fontSize="lg" color="whiteAlpha.800" maxW="440px" mb="10">
          Payments, activations, prices and profit — the whole of Imara Pay in one place.
        </Text>

        {/* a glimpse of the order board (illustration) */}
        <Box position="relative" aria-hidden>
          <Box
            rounded="2xl"
            p="4"
            bg="rgba(255,255,255,0.07)"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            boxShadow="0 30px 60px -30px rgba(0,0,0,0.6)"
            style={{ backdropFilter: 'blur(12px)' }}
          >
            <Flex justify="space-between" align="center" mb="3" px="1">
              <Text fontSize="sm" fontWeight="700">
                Orders
              </Text>
              <Text fontSize="xs" color="whiteAlpha.600">
                today
              </Text>
            </Flex>
            <Stack gap="2">
              {GLIMPSE.map((o) => (
                <Flex key={o.code} align="center" gap="3" p="2.5" rounded="xl" bg="rgba(255,255,255,0.06)">
                  <ServiceTile brand={o.brand} size={36} />
                  <Box flex="1" minW="0">
                    <Text fontSize="sm" fontWeight="600" truncate>
                      {o.name}
                    </Text>
                    <Text fontSize="xs" color="whiteAlpha.600" fontFamily="mono">
                      {o.code}
                    </Text>
                  </Box>
                  <HStack gap="1.5" px="2.5" py="1" rounded="full" fontSize="xs" fontWeight="600" style={{ background: `${o.color}22`, color: o.color }}>
                    <Box w="1.5" h="1.5" rounded="full" style={{ background: o.color }} />
                    {o.status}
                  </HStack>
                </Flex>
              ))}
            </Stack>
          </Box>
          {/* floating "code OK" chip */}
          <HStack
            position="absolute"
            right="-14px"
            top="-18px"
            gap="2"
            px="3"
            py="2"
            rounded="xl"
            bg="white"
            color={INK}
            fontSize="xs"
            fontWeight="700"
            boxShadow="0 16px 30px -14px rgba(0,0,0,0.55)"
            transform="rotate(3deg)"
          >
            <Flex w="5" h="5" rounded="full" bg="#16A34A" color="white" align="center" justify="center">
              <Check size={12} strokeWidth={3} />
            </Flex>
            2-step code OK
          </HStack>
        </Box>
      </Box>

      <HStack position="relative" gap="6" fontSize="sm" color="whiteAlpha.800" wrap="wrap">
        {[
          { icon: ShieldCheck, text: 'Password + 2-step code' },
          { icon: Users, text: 'Owner & staff roles' },
          { icon: KeyRound, text: 'Invite-only accounts' },
        ].map(({ icon: Icon, text }) => (
          <HStack key={text} gap="2">
            <Icon size={16} color={BRAND_ORANGE} />
            <Text>{text}</Text>
          </HStack>
        ))}
      </HStack>
    </Flex>
  );
}

/** Password input with a lock icon and a show/hide button. */
export function PasswordInput({
  value,
  onChange,
  autoComplete,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  autoComplete: 'current-password' | 'new-password';
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <InputGroup
      w="full"
      startElement={<LockKeyhole size={17} />}
      endElement={
        <Button size="xs" variant="ghost" rounded="lg" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </Button>
      }
    >
      <Input {...authInput} type={show ? 'text' : 'password'} autoComplete={autoComplete} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </InputGroup>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <Box mt="4" px="4" py="3" rounded="xl" bg="red.50" color="red.700" fontSize="sm" role="alert" borderWidth="1px" borderColor="red.100">
      {children}
    </Box>
  );
}
