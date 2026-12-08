'use client';

/**
 * Chakra UI provider. Light mode only for now: no color-mode script and
 * no extra dependency, which keeps the first load small on slow phones.
 *
 * The style registry puts the CSS made during server rendering into <head>
 * (instead of <style> tags inside the page), so the page the browser builds
 * matches the server's HTML exactly (no hydration mismatch).
 */
import { ChakraProvider } from '@chakra-ui/react';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { useServerInsertedHTML } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { system } from '@/theme/system';

function StyleRegistry({ children }: { children: ReactNode }) {
  const [{ cache, flush }] = useState(() => {
    const cache = createCache({ key: 'css' });
    cache.compat = true;
    const insert = cache.insert;
    let names: string[] = [];
    cache.insert = (...args) => {
      const serialized = args[1];
      if (cache.inserted[serialized.name] === undefined) names.push(serialized.name);
      return insert(...args);
    };
    const flush = () => {
      const out = names;
      names = [];
      return out;
    };
    return { cache, flush };
  });

  useServerInsertedHTML(() => {
    const flushed = flush();
    if (flushed.length === 0) return null;
    const css = flushed.map((name) => cache.inserted[name]).filter((s) => typeof s === 'string').join('');
    return <style key={cache.key} data-emotion={`${cache.key} ${flushed.join(' ')}`} dangerouslySetInnerHTML={{ __html: css }} />;
  });

  return <CacheProvider value={cache}>{children}</CacheProvider>;
}

export function Provider({ children }: { children: ReactNode }) {
  return (
    <StyleRegistry>
      <ChakraProvider value={system}>{children}</ChakraProvider>
    </StyleRegistry>
  );
}
