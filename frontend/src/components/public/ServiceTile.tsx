import { Box, type BoxProps } from '@chakra-ui/react';
import { LayoutGrid } from 'lucide-react';
import { isBrandKey, tileFor } from '@/lib/catalog';
import { BrandLogo } from './BrandLogo';

/** Square app-icon tile with the service's real logo (generic icon for "Other"). */
export function ServiceTile({ brand, size = 56, ...rest }: { brand: string | null; size?: number } & BoxProps) {
  const { bg, fg } = tileFor(brand);
  const logo = Math.round(size * 0.54);
  return (
    <Box
      w={`${size}px`}
      h={`${size}px`}
      flexShrink={0}
      rounded={size >= 48 ? 'lg' : 'md'}
      display="grid"
      placeItems="center"
      boxShadow="0 2px 6px -3px rgba(0,0,0,0.25), inset 0 0 0 1px rgba(12,88,86,0.08)"
      style={{ background: bg, color: fg }}
      {...rest}
    >
      {isBrandKey(brand) ? <BrandLogo brand={brand} size={logo} /> : <LayoutGrid size={logo} />}
    </Box>
  );
}
