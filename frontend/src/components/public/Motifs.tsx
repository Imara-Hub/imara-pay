/**
 * Decorative shapes taken from the logo:
 * - Triangle: the orange triangle inside each "A" of IMARA.
 * - Arc: the teal swoosh above the wordmark.
 */
import { Box, type BoxProps } from '@chakra-ui/react';

export function Triangle({ size = 12, color = 'accent.500', ...rest }: { size?: number; color?: string } & BoxProps) {
  return (
    <Box
      aria-hidden
      flexShrink={0}
      w={`${size}px`}
      h={`${Math.round(size * 0.9)}px`}
      bg={color}
      css={{ clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' }}
      {...rest}
    />
  );
}

/** The logo swoosh. Color comes from `color` (currentColor). Set `animate` to draw it on load. */
export function Arc({ animate = false, ...rest }: { animate?: boolean } & BoxProps) {
  return (
    <Box aria-hidden pointerEvents="none" {...rest}>
      <svg viewBox="0 0 1000 320" width="100%" height="100%" preserveAspectRatio="none">
        <path
          d="M20 300 C 260 150, 620 50, 840 85 C 935 100, 985 150, 990 230 L 925 230 C 915 175, 870 140, 780 128 C 560 100, 280 175, 20 300 Z"
          fill="currentColor"
        />
        {animate && (
          <path
            d="M20 300 C 260 150, 620 50, 840 85 C 935 100, 985 150, 990 230"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="1400"
            style={{ animation: 'drawArc 2.2s ease-out both' }}
          />
        )}
      </svg>
    </Box>
  );
}
