/**
 * Imara Pay Chakra UI v3 theme — built from the logo.
 *
 *   brand  = logo teal   #0C5856 (brand.600)   → text, dark sections, primary UI
 *   accent = logo orange #F7931E (accent.500)  → calls to action, highlights, triangles
 *   signature gradient = the "PAY" badge: teal (top) → orange (bottom)
 *
 * Usage: colorPalette="brand" or colorPalette="accent" on Chakra components.
 */
import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

import { BRAND_ORANGE, BRAND_TEAL } from './brand';

const config = defineConfig({
  theme: {
    tokens: {
      colors: {
        brand: {
          50: { value: '#e8f3f2' },
          100: { value: '#c5e2e0' },
          200: { value: '#97cbc8' },
          300: { value: '#62ada9' },
          400: { value: '#318e8a' },
          500: { value: '#157470' },
          600: { value: BRAND_TEAL },
          700: { value: '#0a4846' },
          800: { value: '#083937' },
          900: { value: '#062b2a' },
          950: { value: '#031a19' },
        },
        accent: {
          50: { value: '#fff6eb' },
          100: { value: '#fee7c9' },
          200: { value: '#fdcf93' },
          300: { value: '#fbb45a' },
          400: { value: '#f9a136' },
          500: { value: BRAND_ORANGE },
          600: { value: '#dc7a0c' },
          700: { value: '#b35f0c' },
          800: { value: '#8c4a10' },
          900: { value: '#723e11' },
        },
      },
      fonts: {
        heading: { value: 'var(--font-jakarta), system-ui, sans-serif' },
        body: { value: 'var(--font-jakarta), system-ui, sans-serif' },
      },
    },
    semanticTokens: {
      colors: {
        brand: {
          solid: { value: '{colors.brand.600}' },
          contrast: { value: 'white' },
          fg: { value: '{colors.brand.600}' },
          muted: { value: '{colors.brand.100}' },
          subtle: { value: '{colors.brand.50}' },
          emphasized: { value: '{colors.brand.200}' },
          focusRing: { value: '{colors.brand.500}' },
        },
        // Orange buttons use dark teal text: white on orange is not readable enough.
        accent: {
          solid: { value: '{colors.accent.500}' },
          contrast: { value: '{colors.brand.950}' },
          fg: { value: '{colors.accent.700}' },
          muted: { value: '{colors.accent.100}' },
          subtle: { value: '{colors.accent.50}' },
          emphasized: { value: '{colors.accent.200}' },
          focusRing: { value: '{colors.accent.500}' },
        },
      },
    },
    keyframes: {
      float: {
        '0%, 100%': { transform: 'translateY(0)' },
        '50%': { transform: 'translateY(-10px)' },
      },
      fadeUp: {
        from: { opacity: 0, transform: 'translateY(16px)' },
        to: { opacity: 1, transform: 'translateY(0)' },
      },
      pulseRing: {
        '0%': { boxShadow: '0 0 0 0 rgba(247,147,30,0.6)' },
        '100%': { boxShadow: '0 0 0 12px rgba(247,147,30,0)' },
      },
      marquee: {
        from: { transform: 'translateX(0)' },
        to: { transform: 'translateX(-50%)' },
      },
      drawArc: {
        from: { strokeDashoffset: 1400 },
        to: { strokeDashoffset: 0 },
      },
    },
  },
  globalCss: {
    html: { scrollBehavior: 'smooth', scrollPaddingTop: '80px' },
    'html, body': { bg: 'white', color: 'brand.950', fontSmooth: 'antialiased' },
    '::selection': { bg: 'accent.200', color: 'brand.950' },
    // Respect users who turn off animations in their phone settings.
    '*, *::before, *::after': {
      '@media (prefers-reduced-motion: reduce)': { animation: 'none !important', transition: 'none !important' },
    },
  },
});

export const system = createSystem(defaultConfig, config);
