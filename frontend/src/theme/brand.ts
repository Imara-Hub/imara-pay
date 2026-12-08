/**
 * Logo colors as plain constants (no Chakra import), safe to use in
 * server components. The Chakra theme in system.ts is built from these.
 */
export const BRAND_TEAL = '#0C5856';
export const BRAND_ORANGE = '#F7931E';
/** Same direction as the PAY badge in the logo: teal (top) → orange (bottom). */
export const SIGNATURE_GRADIENT = `linear-gradient(180deg, ${BRAND_TEAL} 0%, #5c6d3e 55%, ${BRAND_ORANGE} 100%)`;
