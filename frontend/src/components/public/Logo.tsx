import Image from 'next/image';

/**
 * The official Imara Pay logo.
 * - variant "color": teal logo for light backgrounds (header).
 * - variant "white": white letters + orange triangles + PAY badge, for dark teal backgrounds.
 * Files are generated from assets/logo-original.png (see assets/generate-logo-assets.cjs).
 */
export function Logo({
  variant = 'color',
  height = 40,
  eager = false,
}: {
  variant?: 'color' | 'white';
  height?: number;
  eager?: boolean;
}) {
  const width = Math.round((height * 640) / 203);
  return (
    <Image
      src={variant === 'white' ? '/brand/logo-white.png' : '/brand/logo.png'}
      alt="Imara Pay"
      width={width}
      height={height}
      loading={eager ? 'eager' : 'lazy'}
      style={{ height, width: 'auto' }}
    />
  );
}
