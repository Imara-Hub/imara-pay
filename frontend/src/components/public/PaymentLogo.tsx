import { Box, type BoxProps } from '@chakra-ui/react';

export type PaymentMethod = 'LUMICASH' | 'ECOCASH';

const LOGOS: Record<PaymentMethod, { src: string; alt: string; bg: string; inset: number }> = {
  LUMICASH: { src: '/payments/lumicash.png', alt: 'Lumicash', bg: '#FFE100', inset: 0 },
  ECOCASH: { src: '/payments/ecocash.png', alt: 'EcoCash', bg: 'white', inset: 0.08 },
};

/** Square tile with the real Lumicash / EcoCash logo. */
export function PaymentLogo({ method, size = 40, ...rest }: { method: PaymentMethod; size?: number } & BoxProps) {
  const logo = LOGOS[method];
  const inner = Math.round(size * (1 - 2 * logo.inset));
  return (
    <Box w={`${size}px`} h={`${size}px`} flexShrink={0} rounded="md" overflow="hidden" display="flex" alignItems="center" justifyContent="center" style={{ background: logo.bg }} boxShadow="inset 0 0 0 1px rgba(12,88,86,0.08)" {...rest}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo.src} alt={logo.alt} width={inner} height={inner} style={{ display: 'block', width: inner, height: inner, objectFit: 'contain' }} />
    </Box>
  );
}

/** Logo + name, for the small "Pay with" chips. */
export const PAYMENT_METHODS: { key: PaymentMethod; name: string }[] = [
  { key: 'LUMICASH', name: 'Lumicash' },
  { key: 'ECOCASH', name: 'EcoCash' },
];
