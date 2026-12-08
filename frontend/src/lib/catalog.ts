/**
 * Frontend-only presentation helpers for services (logo tile colors, links).
 * The service list itself and the BIF prices come from the API (GET /services).
 */
import { BRAND_TITLES, brandColor, type BrandKey } from '@/components/public/BrandLogo';

export function isBrandKey(key: string | null | undefined): key is BrandKey {
  return !!key && key in BRAND_TITLES;
}

/** App-icon style tile colors. Featured brands use their app icon look; others a white tile. */
const TILES: Partial<Record<BrandKey, { bg: string; fg: string }>> = {
  chatgpt: { bg: '#000000', fg: '#ffffff' },
  claude: { bg: '#F4EFE6', fg: '#D97757' },
  netflix: { bg: '#000000', fg: '#E50914' },
  spotify: { bg: '#000000', fg: '#1ED760' },
  adobe: { bg: '#FA0F00', fg: '#ffffff' },
  xbox: { bg: '#107C10', fg: '#ffffff' },
  nintendo: { bg: '#E60012', fg: '#ffffff' },
  canva: { bg: '#7D2AE8', fg: '#ffffff' },
  capcut: { bg: '#000000', fg: '#ffffff' },
  microsoft365: { bg: '#ffffff', fg: '#0078D4' },
  disneyplus: { bg: '#0E1A5C', fg: '#ffffff' },
  discord: { bg: '#5865F2', fg: '#ffffff' },
  figma: { bg: '#1E1E1E', fg: '#F24E1E' },
  adobeexpress: { bg: '#FA0F00', fg: '#ffffff' },
  photoshop: { bg: '#001E36', fg: '#31A8FF' },
  illustrator: { bg: '#330000', fg: '#FF9A00' },
  premiere: { bg: '#00005B', fg: '#9999FF' },
  aftereffects: { bg: '#00005B', fg: '#9999FF' },
  lightroom: { bg: '#001E36', fg: '#31A8FF' },
  indesign: { bg: '#49021F', fg: '#FF3366' },
  higgsfield: { bg: '#D1FE17', fg: '#000000' },
  midjourney: { bg: '#0B0B0B', fg: '#ffffff' },
  runway: { bg: '#0B0B0B', fg: '#ffffff' },
  kling: { bg: '#0B0B0B', fg: '#ffffff' },
  leonardo: { bg: '#6659EC', fg: '#000000' },
  heygen: { bg: '#0B0B0B', fg: '#ffffff' },
  grok: { bg: '#0B0B0B', fg: '#ffffff' },
  lovable: { bg: '#FF4F64', fg: '#ffffff' },
};

export function tileFor(brand: string | null): { bg: string; fg: string } {
  if (!isBrandKey(brand)) return { bg: '#0C5856', fg: '#ffffff' };
  return TILES[brand] ?? { bg: '#ffffff', fg: brandColor(brand) };
}

/** WhatsApp link with an optional prefilled message. Number: digits only, e.g. 25779123456. */
export function whatsappUrl(text?: string, number?: string): string {
  const n = number || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '25700000000'; // [YOUR WHATSAPP NUMBER]
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** Contact email shown on the FAQ/contact page (NEXT_PUBLIC_CONTACT_EMAIL). Empty = the button opens a blank email. */
export const CONTACT_EMAIL = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '').trim();

/** mailto: link to the contact email, with a ready subject line. */
export function mailtoUrl(subject: string): string {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}
