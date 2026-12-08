/**
 * Public entry for shared contracts: `import { ... } from '@imara/backend/contracts'`.
 * Zod schemas and types only — safe to bundle into the browser.
 * Client components that only need helpers should import
 * '@imara/backend/contracts/helpers' instead (no Zod, smaller bundle).
 */
export * from './common';
export * from './services';
export * from './orders';
